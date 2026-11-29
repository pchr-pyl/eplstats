# -*- coding: utf-8 -*-
"""Unified saver for Firecrawl scrape overflow/JSON results.

Replaces both tmp/mw11_save.py and manual matches_save.py calls:
  - Season-generic URL normalization (no hard-coded season string).
  - Handles BOTH club/league pages (via tmp/fc_jobs.json) AND match report
    pages (/en/matches/{id}/ via matches.parse_report) in a single pass.
  - Atomic writes + failure logging to scripts/scrape/failures.jsonl.

Usage:
  python -X utf8 scripts/scrape/firecrawl_save.py --scan [--season YYYY-YYYY]
  python -X utf8 scripts/scrape/firecrawl_save.py --reset-marker
  python -X utf8 scripts/scrape/firecrawl_save.py file1.txt [file2.txt ...]
"""

import argparse
import json
import re
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "data"
RAW = DATA / "raw"
TMP = ROOT / "tmp"
FAIL = Path(__file__).resolve().parent / "failures.jsonl"

sys.path.insert(0, str(Path(__file__).resolve().parent))
import fbref_convert as F  # noqa: E402
import matches as M  # noqa: E402
import refresh_jobs as RJ  # noqa: E402

DEFAULT_OVERFLOW_DIRS = [
    Path(r"C:\Users\DELL\AppData\Local\Temp\devin.exe-overflows"),
]
MARK = TMP / "fc_save_marker.txt"
DONE = TMP / "fc_save_done.txt"


def log_failure(kind, target, err):
    rec = {"ts": time.strftime("%Y-%m-%dT%H:%M:%S"), "kind": kind,
           "target": target, "error": str(err)[:500]}
    with FAIL.open("a", encoding="utf-8") as f:
        f.write(json.dumps(rec, ensure_ascii=False) + "\n")


def normalize_url_variants(url: str):
    """Return URL + season-stripped /comps/9/ variants fbref redirects to."""
    variants = [url]
    # fbref drops the season segment for the current season on /comps/9/ pages
    v1 = re.sub(r"/comps/9/(\d{4}-\d{4})/\1-", "/comps/9/", url)
    v2 = re.sub(r"/comps/9/(\d{4}-\d{4})/schedule/\1-", "/comps/9/schedule/", url)
    v3 = re.sub(r"/comps/9/(\d{4}-\d{4})/keepersadv/", "/comps/9/keepersadv/", url)
    for v in (v1, v2, v3):
        if v not in variants:
            variants.append(v)
    return variants


def load_urlmap(jobs_path: Path):
    if not jobs_path.exists():
        return {}
    fc = json.loads(jobs_path.read_text(encoding="utf-8"))
    urlmap = {}
    for u, targets in (fc.get("map") or {}).items():
        for v in normalize_url_variants(u):
            urlmap.setdefault(v, targets)
    return urlmap


def iter_pages(obj):
    """Yield (url, rawHtml) from firecrawl_scrape / batch / agent result shapes."""
    if isinstance(obj, list):
        for x in obj:
            yield from iter_pages(x)
    elif isinstance(obj, dict):
        html = obj.get("rawHtml")
        if html:
            meta = obj.get("metadata") or {}
            url = obj.get("url") or meta.get("url") or meta.get("sourceURL") or ""
            yield url, html
        for v in obj.values():
            if isinstance(v, (dict, list)):
                yield from iter_pages(v)


def load_pages(path: Path):
    txt = path.read_text(encoding="utf-8")
    try:
        obj = json.loads(txt)
    except Exception:
        idx = txt.find("{")
        if idx < 0:
            return []
        try:
            obj = json.loads(txt[idx:])
        except Exception:
            return []
    return list(iter_pages(obj))


def out_path(kind, slug, season, typ):
    if kind == "club":
        return RAW / "clubs" / slug / season / f"{typ}.json"
    return RAW / "league" / season / f"{typ}.json"


def save_match_html(url, html, season):
    mm = M.MATCH_ID.search(url)
    if not mm:
        return "unmatched"
    mid = mm.group(1)
    out = RAW / "matches" / season / f"{mid}.json"
    if M.valid(out):
        return "skipped"
    try:
        payload = M.parse_report(html, url)
        hb = payload["scorebox"]
        gh = sum(1 for e in payload["events"]
                 if e["side"] == "home"
                 and e["type"] in ("goal", "pen_goal", "own_goal"))
        ga = sum(1 for e in payload["events"]
                 if e["side"] == "away"
                 and e["type"] in ("goal", "pen_goal", "own_goal"))
        try:
            sh, sa = int(hb["home"]["score"]), int(hb["away"]["score"])
            if (gh, ga) != (sh, sa):
                log_failure("match-validate", f"{season}/{mid}",
                            f"events {gh}-{ga} != score {sh}-{sa}")
        except (TypeError, ValueError):
            pass
        M.save_atomic(out, payload)
        return "saved"
    except Exception as e:
        log_failure("match", f"{season}/{mid}", e)
        print(f"  FAIL match {mid}: {e}")
        return "failed"


def save_page(url, html, urlmap, season, match_season_map=None):
    """Convert & save one (url, rawHtml). Returns (saved, skipped, failed, unmatched)."""
    saved = skipped = failed = unmatched = 0
    targets = None
    for v in normalize_url_variants(url):
        if v in urlmap:
            targets = urlmap[v]
            break

    if targets:
        for kind, slug, s, typ in targets:
            out = out_path(kind, slug, s, typ)
            try:
                payload = F.convert(html, typ, url)
                RJ.save_atomic(out, payload)
                saved += 1
            except Exception as e:
                failed += 1
                log_failure("firecrawl-save", f"{kind}:{slug}:{s}:{typ}", e)
                print(f"  FAIL {kind}:{slug}:{s}:{typ}: {e}")
        return saved, skipped, failed, unmatched

    # Match report URL?
    mm = M.MATCH_ID.search(url)
    if mm:
        mid = mm.group(1)
        mseason = (match_season_map or {}).get(mid, season)
        status = save_match_html(url, html, mseason)
        if status == "saved":
            saved += 1
        elif status == "skipped":
            skipped += 1
        elif status == "failed":
            failed += 1
        else:
            unmatched += 1
        return saved, skipped, failed, unmatched

    return 0, 0, 0, 1


def process_file(path: Path, urlmap, season, match_season_map=None):
    saved = skipped = failed = unmatched = 0
    for url, html in load_pages(path):
        s, sk, f, u = save_page(url, html, urlmap, season, match_season_map)
        saved += s
        skipped += sk
        failed += f
        unmatched += u
    print(f"{path.parent.name}/{path.name}: saved={saved} skipped={skipped} "
          f"failed={failed} unmatched={unmatched}")
    return saved, skipped, failed, unmatched


def main():
    ap = argparse.ArgumentParser(description=__doc__,
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--scan", action="store_true", help="Scan overflow dir for new rawHtml files")
    ap.add_argument("--reset-marker", action="store_true",
                    help="Set scan marker to now (ignore older overflow files)")
    ap.add_argument("--jobs", default=str(TMP / "fc_jobs.json"),
                    help="Path to fc_jobs.json")
    ap.add_argument("--season", help="Default season for match reports (default: latest)")
    ap.add_argument("--overflow-dir", help="Override overflow directory to scan")
    ap.add_argument("files", nargs="*", help="Explicit files to process")
    args = ap.parse_args()

    TMP.mkdir(parents=True, exist_ok=True)
    if args.reset_marker:
        MARK.write_text(str(time.time()), encoding="utf-8")
        print(f"marker reset -> {MARK}")
        return 0

    season = args.season or RJ.latest_season()
    urlmap = load_urlmap(Path(args.jobs))
    match_jobs_path = TMP / "fc_match_jobs.json"
    match_season_map = {}
    if match_jobs_path.exists():
        mj = json.loads(match_jobs_path.read_text(encoding="utf-8"))
        for mid, info in (mj.get("matches") or {}).items():
            match_season_map[mid] = info.get("season", season)

    if args.scan:
        ov_dirs = [Path(args.overflow_dir)] if args.overflow_dir else DEFAULT_OVERFLOW_DIRS
        done = set(DONE.read_text(encoding="utf-8").split()) if DONE.exists() else set()
        marker = float(MARK.read_text(encoding="utf-8")) if MARK.exists() else 0.0
        files = []
        for ov in ov_dirs:
            if not ov.exists():
                continue
            for x in ov.iterdir():
                p = x / "content.txt" if x.is_dir() else x
                if not p.exists() or not p.is_file():
                    continue
                key = x.name
                if key in done:
                    continue
                try:
                    st = p.stat()
                    if st.st_mtime < marker - 5:
                        continue
                    head = p.open("rb").read(4096)
                except OSError:
                    continue
                if b'"rawHtml"' not in head:
                    continue
                files.append((st.st_mtime, key, p))
        files.sort()
        if not files:
            print("no new files")
            return 0
        ts = tsk = tf = tu = 0
        for _, key, p in files:
            s, sk, f, u = process_file(p, urlmap, season, match_season_map)
            ts += s
            tsk += sk
            tf += f
            tu += u
            with DONE.open("a", encoding="utf-8") as fh:
                fh.write(key + "\n")
        MARK.write_text(str(time.time()), encoding="utf-8")
        print(f"TOTAL saved={ts} skipped={tsk} failed={tf} unmatched={tu} files={len(files)}")
        return 1 if tf else 0

    if not args.files:
        ap.print_help()
        return 1

    ts = tsk = tf = tu = 0
    for fpath in args.files:
        s, sk, f, u = process_file(Path(fpath), urlmap, season, match_season_map)
        ts += s
        tsk += sk
        tf += f
        tu += u
    print(f"TOTAL saved={ts} skipped={tsk} failed={tf} unmatched={tu} files={len(args.files)}")
    return 1 if tf else 0


if __name__ == "__main__":
    sys.exit(main())
