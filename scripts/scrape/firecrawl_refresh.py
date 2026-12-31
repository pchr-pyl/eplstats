# -*- coding: utf-8 -*-
"""Fast end-to-end EPL data refresh via Firecrawl REST API (no agent loop).

Replaces manual/agent batch-by-batch MCP scraping with a single Python script:
  Step 0: Scrape fbref league table (1 request, maxAge:0, rawHtml), save it,
          and detect dirty clubs (PL MP changed OR due unplayed fixture <= today).
          Exits immediately with "nothing new" if 0 dirty clubs & 0 missing reports.
  Step 1: Scrape ONLY deduplicated dirty-club URLs + league fixtures/keeperadv
          via Firecrawl API (paced token-bucket worker pool OR --batch API).
          Converts via fbref_convert and saves atomically to data/raw/.
  Step 2: Scan raw schedules for missing match reports (NO first build_all run),
          scrape & save them to data/raw/matches/{season}/{matchId}.json.
  Step 3: Run ONE incremental build_all.py (--season + --clubs), check_matches,
          fail-fast understat probe, and refresh.py --validate-only.

FBref scraping uses Firecrawl API v2 when FIRECRAWL_API_KEY is available in
the environment or .env.local/.env (gitignored). Without a key, the script
still refreshes verified Opta results and builds/validates them. Never prints
or writes API keys.

Usage:
  python -X utf8 scripts/scrape/firecrawl_refresh.py                # delta refresh + build + validate
  python -X utf8 scripts/scrape/firecrawl_refresh.py --full         # all 20 clubs
  python -X utf8 scripts/scrape/firecrawl_refresh.py --dry-run      # local check only (0 API calls)
  python -X utf8 scripts/scrape/firecrawl_refresh.py --check-only   # Step 0 only (1 API call)
  python -X utf8 scripts/scrape/firecrawl_refresh.py --batch        # use Firecrawl /v2/batch/scrape
  python -X utf8 scripts/scrape/firecrawl_refresh.py --clubs arsenal,chelsea
"""

import argparse
import concurrent.futures
import json
import os
import subprocess
import sys
import threading
import time
from pathlib import Path

import requests

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "data"
RAW = DATA / "raw"
TMP = ROOT / "tmp"
PY = [sys.executable, "-X", "utf8"]

sys.path.insert(0, str(Path(__file__).resolve().parent))
import fbref_convert as F  # noqa: E402
import firecrawl_save as FS  # noqa: E402
import refresh_jobs as RJ  # noqa: E402


def load_api_key():
    key = os.environ.get("FIRECRAWL_API_KEY", "").strip()
    if key:
        return key
    for fname in (".env.local", ".env"):
        p = ROOT / fname
        if not p.exists():
            continue
        for line in p.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            if k.strip() == "FIRECRAWL_API_KEY":
                return v.strip().strip('"').strip("'")
    return ""


class RateLimiter:
    """Thread-safe steady pacer targeting `rpm` requests per minute."""

    def __init__(self, rpm: float):
        self.interval = 60.0 / max(rpm, 1.0)
        self._lock = threading.Lock()
        self._next_t = 0.0

    def wait(self):
        with self._lock:
            now = time.monotonic()
            if now < self._next_t:
                sleep_s = self._next_t - now
                self._next_t += self.interval
            else:
                sleep_s = 0.0
                self._next_t = now + self.interval
        if sleep_s > 0:
            time.sleep(sleep_s)

    def backoff(self, seconds: float):
        with self._lock:
            target = time.monotonic() + seconds
            if target > self._next_t:
                self._next_t = target


class FirecrawlClient:
    def __init__(self, api_key: str, base_url: str = "https://api.firecrawl.dev",
                 rpm: float = 13.0, timeout: int = 90):
        self.base_url = base_url.rstrip("/")
        self.timeout = timeout
        self.limiter = RateLimiter(rpm)
        self.headers = {
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
        }

    def scrape_one(self, url: str, max_retries: int = 2):
        """POST /v2/scrape -> (resolved_url, rawHtml)."""
        endpoint = f"{self.base_url}/v2/scrape"
        payload = {"url": url, "formats": ["rawHtml"], "maxAge": 0}
        last_err = None
        for attempt in range(max_retries + 1):
            self.limiter.wait()
            try:
                resp = requests.post(endpoint, headers=self.headers,
                                     json=payload, timeout=self.timeout)
            except requests.RequestException as e:
                last_err = e
                time.sleep(5 * (attempt + 1))
                continue

            if resp.status_code == 429:
                retry_after = resp.headers.get("Retry-After")
                wait_s = float(retry_after) if retry_after and retry_after.isdigit() else 20.0 * (attempt + 1)
                wait_s = min(max(wait_s, 10.0), 65.0)
                print(f"  [429] rate limit on {url[-55:]} -> pausing {wait_s:.0f}s", flush=True)
                self.limiter.backoff(wait_s)
                time.sleep(wait_s)
                last_err = RuntimeError("HTTP 429 rate limit")
                continue

            if resp.status_code >= 500:
                last_err = RuntimeError(f"HTTP {resp.status_code}: {resp.text[:200]}")
                time.sleep(5 * (attempt + 1))
                continue

            if resp.status_code != 200:
                raise RuntimeError(f"HTTP {resp.status_code}: {resp.text[:300]}")

            body = resp.json()
            data = body.get("data") if isinstance(body, dict) else None
            if not isinstance(data, dict) or not data.get("rawHtml"):
                last_err = RuntimeError(f"empty rawHtml: {str(body)[:200]}")
                time.sleep(4 * (attempt + 1))
                continue

            meta = data.get("metadata") or {}
            resolved = meta.get("url") or meta.get("sourceURL") or url
            return resolved, data["rawHtml"]

        raise RuntimeError(f"failed after {max_retries + 1} attempts: {last_err}")

    def batch_scrape(self, urls, poll_interval: float = 4.0, max_wait: int = 900):
        """POST /v2/batch/scrape and yield (resolved_url, rawHtml) for all pages."""
        endpoint = f"{self.base_url}/v2/batch/scrape"
        payload = {"urls": list(urls), "formats": ["rawHtml"], "maxAge": 0}
        resp = requests.post(endpoint, headers=self.headers, json=payload,
                             timeout=self.timeout)
        if resp.status_code != 200:
            raise RuntimeError(f"batch start HTTP {resp.status_code}: {resp.text[:300]}")
        body = resp.json()
        job_id = body.get("id")
        if not job_id:
            raise RuntimeError(f"batch missing id: {str(body)[:200]}")
        status_url = body.get("url") or f"{self.base_url}/v2/batch/scrape/{job_id}"
        print(f"  batch job {job_id} queued ({len(urls)} urls)", flush=True)

        deadline = time.monotonic() + max_wait
        seen_urls = set()
        pages = []
        while time.monotonic() < deadline:
            r = requests.get(status_url, headers=self.headers, timeout=self.timeout)
            if r.status_code == 429:
                time.sleep(15)
                continue
            if r.status_code != 200:
                raise RuntimeError(f"batch poll HTTP {r.status_code}: {r.text[:200]}")
            st = r.json()
            state = st.get("status")
            done_n = st.get("completed", 0)
            total_n = st.get("total", len(urls))
            print(f"  batch {state}: {done_n}/{total_n}", flush=True)
            if state in ("completed", "failed", "cancelled"):
                # Collect all pages following pagination (`next`)
                cur = st
                while True:
                    for item in cur.get("data") or []:
                        html = item.get("rawHtml")
                        if not html:
                            continue
                        meta = item.get("metadata") or {}
                        u = item.get("url") or meta.get("url") or meta.get("sourceURL") or ""
                        if u and u not in seen_urls:
                            seen_urls.add(u)
                            pages.append((u, html))
                    nxt = cur.get("next")
                    if not nxt:
                        break
                    nr = requests.get(nxt, headers=self.headers, timeout=self.timeout)
                    nr.raise_for_status()
                    cur = nr.json()
                if state != "completed":
                    print(f"  WARN batch ended with status={state}", flush=True)
                return pages
            time.sleep(poll_interval)
        raise TimeoutError(f"batch job {job_id} timed out after {max_wait}s")


def scrape_and_save_urls(client: FirecrawlClient, urls, urlmap, season,
                         match_season_map=None, use_batch=False, workers=3):
    """Scrape a list of URLs and save converted outputs immediately."""
    if not urls:
        return {"saved": 0, "skipped": 0, "failed": 0, "unmatched": 0, "failed_urls": []}

    saved = skipped = failed = unmatched = 0
    failed_urls = []
    t0 = time.monotonic()

    if use_batch:
        pages = client.batch_scrape(urls)
        got = set()
        for resolved, html in pages:
            s, sk, f, u = FS.save_page(resolved, html, urlmap, season, match_season_map)
            saved += s
            skipped += sk
            failed += f
            unmatched += u
            got.add(resolved)
        print(f"  batch saved={saved} skipped={skipped} failed={failed} "
              f"unmatched={unmatched} in {time.monotonic() - t0:.1f}s", flush=True)
        return {"saved": saved, "skipped": skipped, "failed": failed,
                "unmatched": unmatched, "failed_urls": failed_urls}

    lock = threading.Lock()
    completed = 0
    total = len(urls)

    def task(u):
        resolved, html = client.scrape_one(u)
        # Prefer matching against requested URL first if resolved redirected oddly
        s, sk, f, un = FS.save_page(u, html, urlmap, season, match_season_map)
        if un and resolved and resolved != u:
            s, sk, f, un = FS.save_page(resolved, html, urlmap, season, match_season_map)
        return u, s, sk, f, un

    with concurrent.futures.ThreadPoolExecutor(max_workers=max(1, workers)) as ex:
        futs = {ex.submit(task, u): u for u in urls}
        for fut in concurrent.futures.as_completed(futs):
            u = futs[fut]
            with lock:
                completed += 1
            try:
                _, s, sk, f, un = fut.result()
                saved += s
                skipped += sk
                failed += f
                unmatched += un
                if f or un:
                    failed_urls.append(u)
                if completed % 5 == 0 or completed == total:
                    print(f"  [{completed}/{total}] saved={saved} failed={failed} "
                          f"({time.monotonic() - t0:.0f}s)", flush=True)
            except Exception as e:
                failed += 1
                failed_urls.append(u)
                FS.log_failure("firecrawl-api", u, e)
                print(f"  [{completed}/{total}] ERROR {u[-60:]}: {e}", flush=True)

    return {"saved": saved, "skipped": skipped, "failed": failed,
            "unmatched": unmatched, "failed_urls": failed_urls}


def run_cmd(label, cmd):
    print(f"\n==> {label}: {' '.join(cmd)}", flush=True)
    t0 = time.monotonic()
    rc = subprocess.run(cmd, cwd=ROOT).returncode
    print(f"  -> exit {rc} in {time.monotonic() - t0:.1f}s", flush=True)
    return rc


def write_report(lines):
    TMP.mkdir(parents=True, exist_ok=True)
    p = TMP / "refresh-last-report.md"
    p.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"report written -> {p.relative_to(ROOT)}")


def main():
    ap = argparse.ArgumentParser(description=__doc__,
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--season", help="YYYY-YYYY (default: latest in clubs.json)")
    ap.add_argument("--full", action="store_true", help="Scrape all 20 clubs in season")
    ap.add_argument("--clubs", help="Explicit comma-separated club slugs to scrape")
    ap.add_argument("--dry-run", action="store_true",
                    help="Local delta check only (0 Firecrawl API calls)")
    ap.add_argument("--check-only", action="store_true",
                    help="Run Step 0 league table fetch + delta report, then exit")
    ap.add_argument("--rpm", type=float, default=13.0,
                    help="Target Firecrawl requests/min (default: 13)")
    ap.add_argument("--workers", type=int, default=3,
                    help="Concurrent Firecrawl scrape threads (default: 3)")
    ap.add_argument("--batch", action="store_true",
                    help="Use Firecrawl /v2/batch/scrape endpoint")
    ap.add_argument("--no-build", action="store_true",
                    help="Skip build_all.py, check_matches.py, and validation")
    ap.add_argument("--skip-understat", action="store_true",
                    help="Skip understat_matches.py probe")
    ap.add_argument("--cutoff-date", help="Override YYYY-MM-DD cutoff for due fixtures")
    args = ap.parse_args()

    t_start = time.monotonic()
    clubs = RJ.load_clubs()
    season = args.season or RJ.latest_season(clubs)

    if args.dry_run:
        info = RJ.detect_dirty_clubs(season, clubs, cutoff_date=args.cutoff_date)
        dirty = info["dirty"]
        missing_mr = RJ.find_missing_match_reports(season, clubs)
        if args.clubs:
            slugs = [s.strip() for s in args.clubs.split(",") if s.strip()]
            jobs = RJ.build_jobs(season, clubs, target_slugs=slugs, full=False, include_table=False)
        else:
            jobs = RJ.build_jobs(season, clubs, target_slugs=list(dirty.keys()),
                                 full=args.full, include_table=False)
        print(f"DRY RUN season={season} mode={'full' if args.full else 'delta'} "
              f"table_mp={info['tableMpSum']} built_mp={info['builtMpSum']}")
        print(f"  dirty_clubs={len(dirty)}: {sorted(dirty.keys())}")
        for slug, reasons in sorted(dirty.items()):
            print(f"    * {slug}: {'; '.join(reasons)}")
        print(f"  queued_urls={len(jobs['urls'])} (plus 1 Step-0 table request)")
        print(f"  currently_missing_match_reports={len(missing_mr)}")
        est_min = (len(jobs["urls"]) + len(missing_mr) + 1) / max(args.rpm, 1.0)
        print(f"  estimated_scrape_time={est_min:.1f} min at {args.rpm:.0f} rpm")
        return 0

    api_key = load_api_key()
    if not api_key:
        print("Firecrawl key unavailable; running public Opta results fallback.", flush=True)
        rc = run_cmd("Opta Analyst results", PY + ["scripts/scrape/refresh_opta_results.py", "--season", season])
        if rc:
            return rc
        run_cmd("Retry recent FotMob details/xG", PY + ["scripts/scrape/refresh_fotmob_details.py", season])
        if args.check_only or args.no_build:
            print("FBref stats not refreshed (no Firecrawl API key); confirmed Opta scores are preserved.")
            return 0
        rc = run_cmd("Build verified results", PY + ["scripts/build/build_all.py", "--season", season])
        if rc:
            return rc
        rc_tactical = run_cmd("Post-match tactical completeness retry",
                              PY + ["scripts/tactical/backfill_missing.py", "--season", season])
        if rc_tactical:
            return rc_tactical
        rc_merge = run_cmd("Merge tactical details", PY + ["scripts/build/merge_tactical.py"])
        if rc_merge:
            return rc_merge
        rc_check = run_cmd("Match consistency check",
                           PY + ["scripts/build/check_matches.py", "--season", season])
        if rc_check:
            return rc_check
        return run_cmd("Validation gate", PY + ["scripts/refresh.py", "--validate-only", "--season", season])

    base_url = os.environ.get("FIRECRAWL_BASE_URL", "https://api.firecrawl.dev")
    client = FirecrawlClient(api_key, base_url=base_url, rpm=args.rpm)

    # Step 0: fetch fresh league table (1 request)
    print(f"[Step 0] Fetching league table for {season}...", flush=True)
    table_url = F.league_url(season, "table")
    resolved, html = client.scrape_one(table_url)
    table_payload = F.convert(html, "table", resolved or table_url)
    RJ.save_atomic(RAW / "league" / season / "table.json", table_payload)
    print(f"  saved data/raw/league/{season}/table.json", flush=True)

    info = RJ.detect_dirty_clubs(season, clubs, table_payload=table_payload,
                                 cutoff_date=args.cutoff_date)
    dirty = info["dirty"]
    print(f"  table_mp_sum={info['tableMpSum']} built_mp_sum={info['builtMpSum']} "
          f"dirty_clubs={len(dirty)}/{len(info['allClubs'])}", flush=True)
    for slug, reasons in sorted(dirty.items()):
        print(f"    * {slug}: {'; '.join(reasons)}", flush=True)

    if args.clubs:
        target_slugs = [s.strip() for s in args.clubs.split(",") if s.strip()]
        jobs = RJ.build_jobs(season, clubs, target_slugs=target_slugs,
                             full=False, include_table=False)
    else:
        jobs = RJ.build_jobs(season, clubs, target_slugs=list(dirty.keys()),
                             full=args.full, include_table=False)

    if (not jobs["urls"]
            and RJ.fixtures_need_refresh(season, clubs,
                                         cutoff_date=args.cutoff_date)):
        # League fixtures page lagging club schedules (fbref posts club pages
        # first): queue league files only so stale unplayed rows refresh.
        jobs = RJ.build_jobs(season, clubs, target_slugs=[], full=False,
                             include_table=False, include_league=True)
        print("  league fixtures stale (past-due rows without scores) "
              "-> queueing league files only", flush=True)
    RJ.write_jobs_file(jobs)

    missing_before = RJ.find_missing_match_reports(season, clubs)
    if args.check_only:
        print(f"CHECK ONLY: queued_urls={len(jobs['urls'])}, "
              f"missing_match_reports={len(missing_before)}")
        return 0

    if not jobs["urls"] and not missing_before:
        print("No FBref changes or missing reports; verified results and missing details still get reconciled.")

    # Step 1: scrape dirty clubs + league fixtures/keeperadv
    print(f"\n[Step 1] Scraping {len(jobs['urls'])} unique URLs "
          f"({len(jobs['clubs'])} clubs, mode={jobs['mode']})...", flush=True)
    urlmap = FS.load_urlmap(TMP / "fc_jobs.json")
    s1 = scrape_and_save_urls(client, jobs["urls"], urlmap, season,
                              use_batch=args.batch, workers=args.workers)

    # A refreshed FBref fixtures file may have replaced the prior metadata;
    # restore current verified finals from the independent Opta feed each run.
    rc_opta = run_cmd("Opta Analyst result refresh",
                      PY + ["scripts/scrape/refresh_opta_results.py", "--season", season])
    if rc_opta:
        return rc_opta
    run_cmd("Retry recent FotMob details/xG",
            PY + ["scripts/scrape/refresh_fotmob_details.py", season])

    # Step 2: find & scrape missing match reports straight from raw schedules
    missing_mr = RJ.find_missing_match_reports(season, clubs)
    mr_urls = [u for _, u in missing_mr.values()]
    match_season_map = {mid: s for mid, (s, _) in missing_mr.items()}
    print(f"\n[Step 2] Missing match reports in {season}: {len(mr_urls)}", flush=True)
    s2 = scrape_and_save_urls(client, mr_urls, {}, season,
                              match_season_map=match_season_map,
                              use_batch=args.batch, workers=args.workers)

    report_lines = [
        f"# EPL refresh {season} — report",
        "",
        f"- Mode: `{jobs['mode']}` ({len(jobs['clubs'])} clubs scraped: {', '.join(jobs['clubs']) or 'none'})",
        f"- Trigger: table MP sum {info['tableMpSum']} vs built {info['builtMpSum']}",
        f"- Step 1 (club/league): {len(jobs['urls'])} URLs -> saved={s1['saved']} failed={s1['failed']}",
        f"- Step 2 (match reports): {len(mr_urls)} URLs -> saved={s2['saved']} failed={s2['failed']}",
    ]

    if args.no_build:
        report_lines.append(f"- Build: skipped (--no-build), elapsed {time.monotonic() - t_start:.1f}s")
        write_report(report_lines)
        return 1 if (s1["failed"] or s2["failed"]) else 0

    # Step 3: single incremental build + checks + validation
    build_cmd = PY + ["scripts/build/build_all.py", "--season", season]
    if not args.full and jobs["clubs"]:
        build_cmd += ["--clubs", ",".join(jobs["clubs"])]
    rc_build = run_cmd("Incremental build", build_cmd)
    if rc_build != 0:
        report_lines.append(f"- Build: FAILED (exit {rc_build})")
        write_report(report_lines)
        return rc_build

    # Direct Fast path A is a complete refresh too: repair missing/incomplete
    # passing/territory payloads, then merge them before its validation gate.
    rc_tactical = run_cmd("Post-match tactical completeness retry",
                          PY + ["scripts/tactical/backfill_missing.py", "--season", season])
    if rc_tactical != 0:
        report_lines.append(f"- Tactical completeness retry: FAILED (exit {rc_tactical})")
        write_report(report_lines)
        return rc_tactical
    rc_merge = run_cmd("Merge tactical details",
                       PY + ["scripts/build/merge_tactical.py"])
    if rc_merge != 0:
        report_lines.append(f"- Tactical merge: FAILED (exit {rc_merge})")
        write_report(report_lines)
        return rc_merge

    rc_check = run_cmd("Match consistency check",
                       PY + ["scripts/build/check_matches.py", "--season", season])

    if not args.skip_understat:
        run_cmd("Understat probe (fail-fast)",
                PY + ["scripts/scrape/understat_matches.py",
                      "--season", season, "--fail-fast", "1"])

    rc_val = run_cmd("Validation gate",
                     PY + ["scripts/refresh.py", "--validate-only", "--season", season])

    elapsed = time.monotonic() - t_start
    report_lines += [
        f"- Build: OK (single incremental run for `{season}`)",
        f"- Tactical completeness retry + merge: OK (exit {rc_tactical}/{rc_merge})",
        f"- check_matches ({season}): exit {rc_check}",
        f"- Validation: {'OK' if rc_val == 0 else 'FAILED'}",
        f"- Total elapsed: {elapsed:.1f}s",
    ]
    write_report(report_lines)

    if rc_val != 0:
        print("\nSTOPPED: validation failed. Do NOT commit/push.", file=sys.stderr)
        return 1
    if s1["failed"] or s2["failed"]:
        print(f"\nWARN: {s1['failed'] + s2['failed']} scrape failure(s) logged in scripts/scrape/failures.jsonl",
              file=sys.stderr)
    print(f"\nALL DONE in {elapsed:.1f}s. Ready to inspect `git diff --stat` and push.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
