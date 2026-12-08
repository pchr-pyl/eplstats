# -*- coding: utf-8 -*-
"""Delta job planner & raw-schedule match-report finder for weekly refreshes.

Replaces ad-hoc tmp/mw10_jobs.py with a season-generic, deduplicated,
delta-aware job builder used by both the MCP/agent flow and
scripts/scrape/firecrawl_refresh.py.

Key speedups over scraping all 123 URLs every run:
  1. Deduplicates URLs (players & keeper-squad share the same fbref page:
     123 tasks -> 103 unique URLs on a full refresh).
  2. Reuses Step 0's league table scrape (--save-table) so table is not
     scraped twice.
  3. Delta mode (default): compares per-club MP in the fresh league table
     against data/built/league.json AND scans club schedules for unplayed
     fixtures on/before today (catching FA Cup, EFL Cup, UCL/EL/UECL).
     Only dirty clubs are queued (~15-35 URLs on partial matchdays vs 103).
  4. --missing-matches scans data/raw/clubs/*/{season}/schedule.json directly
     to list missing match-report URLs WITHOUT needing a preliminary full
     build_all.py run.

Usage:
  python -X utf8 scripts/scrape/refresh_jobs.py --save-table <overflow.txt>
  python -X utf8 scripts/scrape/refresh_jobs.py [--delta | --full] [--clubs a,b]
  python -X utf8 scripts/scrape/refresh_jobs.py --missing-matches [--season YYYY-YYYY]
"""

import argparse
import json
import re
import sys
from datetime import date, datetime, timezone, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "data"
RAW = DATA / "raw"
BUILT = DATA / "built"
TMP = ROOT / "tmp"

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.path.insert(0, str(ROOT / "scripts" / "build"))

import fbref_convert as F  # noqa: E402
import matches as M  # noqa: E402
from common import colmap, parse_tables, strip_md  # noqa: E402

CLUB_TYPES = ["schedule", "shooting", "keeper", "misc", "players", "keeper-squad"]
LEAGUE_TYPES = ["table", "fixtures", "keeperadv"]
MATCH_URL_RE = re.compile(r"\((https?://[^)]+/en/matches/([0-9a-f]{8})/[^)]*)\)")


def load_clubs():
    return json.loads((DATA / "clubs.json").read_text(encoding="utf-8"))


def latest_season(clubs=None):
    clubs = clubs if clubs is not None else load_clubs()
    return max(s for c in clubs for s in c["seasons"])


def save_atomic(path: Path, payload):
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
    tmp.replace(path)


def extract_raw_html(path: Path):
    """Extract (url, rawHtml) from a firecrawl overflow/JSON file or raw HTML."""
    txt = path.read_text(encoding="utf-8")
    if "<html" in txt[:500].lower() or "<!doctype" in txt[:500].lower():
        return "", txt
    try:
        obj = json.loads(txt)
    except Exception:
        idx = txt.find("{")
        if idx < 0:
            raise ValueError(f"cannot parse JSON/HTML from {path}")
        obj = json.loads(txt[idx:])

    def walk(node):
        if isinstance(node, list):
            for x in node:
                r = walk(x)
                if r:
                    return r
        elif isinstance(node, dict):
            if node.get("rawHtml"):
                meta = node.get("metadata") or {}
                url = node.get("url") or meta.get("url") or meta.get("sourceURL") or ""
                return url, node["rawHtml"]
            for v in node.values():
                if isinstance(v, (dict, list)):
                    r = walk(v)
                    if r:
                        return r
        return None

    hit = walk(obj)
    if not hit:
        raise ValueError(f"no rawHtml found in {path}")
    return hit


def parse_table_mp(table_payload, clubs):
    """Return {slug: mp} parsed from a raw league table.json payload."""
    fid2slug = {c["fbrefId"]: c["slug"] for c in clubs}
    out = {}
    md = table_payload.get("markdown", "")
    for _h, header, rows in parse_tables(md):
        if not header or header[0] != "Rk" or "MP" not in header:
            continue
        idx = colmap(header)
        sq_i, mp_i = idx.get("Squad"), idx.get("MP")
        if sq_i is None or mp_i is None:
            continue
        for r in rows:
            if len(r) <= max(sq_i, mp_i):
                continue
            m = re.search(r"/squads/([0-9a-f]+)/", r[sq_i])
            if not m:
                continue
            slug = fid2slug.get(m.group(1))
            if not slug:
                continue
            mp_s = strip_md(r[mp_i])
            if mp_s.isdigit():
                out[slug] = int(mp_s)
        if out:
            break
    return out


def built_league_mp(season):
    """Return {slug: mp} from data/built/league.json for season."""
    p = BUILT / "league.json"
    if not p.exists():
        return {}
    d = json.loads(p.read_text(encoding="utf-8"))
    return {r["slug"]: int(r["mp"]) for r in d.get("seasons", {}).get(season, [])}


def _today_iso():
    # Default cutoff: UTC time minus 14 hours so morning runs in Asia/Bangkok
    # (e.g. 08:30 ICT = 01:30 UTC) pick up last night's European matches without
    # prematurely queuing tonight's unplayed fixtures.
    return (datetime.now(timezone.utc) - timedelta(hours=14)).date().isoformat()


def _is_fixture_due(dt: str, kick_time: str, cutoff_date: str, use_clock: bool):
    if not dt or not re.match(r"\d{4}-\d{2}-\d{2}", dt):
        return False
    if not use_clock:
        return dt <= cutoff_date
    now_utc = datetime.now(timezone.utc)
    if dt < now_utc.date().isoformat():
        return True
    if dt > now_utc.date().isoformat():
        return False
    # Same UTC date: only due if kickoff + 2.5h has passed (approximate UTC/UK/CET)
    m = re.match(r"(\d{1,2}):(\d{2})", kick_time or "")
    if not m:
        return dt <= cutoff_date
    hh, mm = int(m.group(1)), int(m.group(2))
    # Conservatively treat listed local time as at most UTC+1; require kickoff+3h in UTC
    ko = datetime(int(dt[:4]), int(dt[5:7]), int(dt[8:10]),
                  min(hh, 23), min(mm, 59), tzinfo=timezone.utc)
    return now_utc >= ko + timedelta(hours=3)


def due_unplayed_fixtures(slug, season, cutoff_date, use_clock=True):
    """Return list of (date, comp) for unplayed matches in season that should be finished."""
    due = []
    mp = BUILT / slug / "matches.json"
    if mp.exists():
        rows = json.loads(mp.read_text(encoding="utf-8"))
        for r in rows:
            if r.get("season") != season:
                continue
            dt = r.get("date") or ""
            if _is_fixture_due(dt, r.get("time") or "", cutoff_date, use_clock) and not r.get("result"):
                due.append((dt, r.get("competition") or "?"))
        return due

    sp = RAW / "clubs" / slug / season / "schedule.json"
    if sp.exists():
        md = json.loads(sp.read_text(encoding="utf-8")).get("markdown", "")
        for _h, header, rows in parse_tables(md):
            if not header or header[0] != "Date":
                continue
            idx = colmap(header)
            for r in rows:
                if len(r) < len(header):
                    continue
                dt = strip_md(r[idx["Date"]])[:10]
                tm = strip_md(r[idx["Time"]]) if "Time" in idx else ""
                res = strip_md(r[idx["Result"]]) if "Result" in idx else ""
                comp = strip_md(r[idx["Comp"]]) if "Comp" in idx else "?"
                if _is_fixture_due(dt, tm, cutoff_date, use_clock) and not res:
                    due.append((dt, comp))
    return due


def fixtures_need_refresh(season, clubs=None, cutoff_date=None):
    """True when league fixtures.json still shows past-due matches with no
    score. fbref posts club schedule pages before the league fixtures page,
    so a stale fixtures.json must trigger a league re-scrape even when no
    club is dirty — otherwise played MW scores vanish from the league
    rounds view until the next dirty club happens to queue the league URLs.
    """
    del clubs  # fixtures.json is league-wide; club list not needed
    fp = RAW / "league" / season / "fixtures.json"
    if not fp.exists():
        return False
    cutoff = cutoff_date or _today_iso()
    use_clock = cutoff_date is None
    md = json.loads(fp.read_text(encoding="utf-8")).get("markdown", "")
    for _h, header, rows in parse_tables(md):
        if not header or header[0] != "Wk":
            continue
        idx = colmap(header)
        if "Date" not in idx or "Score" not in idx:
            continue
        ti = idx.get("Time")
        widest = max(idx["Date"], idx["Score"], ti if ti is not None else 0)
        for r in rows:
            if len(r) <= widest:
                continue
            dt = strip_md(r[idx["Date"]])[:10]
            tm = strip_md(r[ti]) if ti is not None else ""
            sc = strip_md(r[idx["Score"]])
            if _is_fixture_due(dt, tm, cutoff, use_clock) and sc in ("", "—"):
                return True
    return False


def detect_dirty_clubs(season, clubs=None, table_payload=None, cutoff_date=None):
    """Identify clubs needing re-scrape in `season`.

    Checks:
      1. Fresh league table MP != built league.json MP (catches all PL games).
      2. Unplayed fixture in built/raw schedule that should already have finished
         (catches FA Cup, EFL Cup, UCL, EL, UECL and postponed games).
      3. Any required raw club file missing for `season`.
      4. Built club files missing.
    """
    clubs = clubs if clubs is not None else load_clubs()
    pl_clubs = [c for c in clubs if season in c["seasons"]]
    use_clock = cutoff_date is None
    cutoff = cutoff_date or _today_iso()

    if table_payload is None:
        tp = RAW / "league" / season / "table.json"
        if tp.exists():
            table_payload = json.loads(tp.read_text(encoding="utf-8"))

    table_mp = parse_table_mp(table_payload, pl_clubs) if table_payload else {}
    built_mp = built_league_mp(season)

    dirty = {}  # slug -> [reasons]
    for c in pl_clubs:
        slug = c["slug"]
        reasons = []
        t_mp = table_mp.get(slug)
        b_mp = built_mp.get(slug)
        if t_mp is not None and b_mp is not None and t_mp != b_mp:
            reasons.append(f"PL MP {b_mp}->{t_mp}")
        elif t_mp is not None and b_mp is None:
            reasons.append(f"not in built league.json (table MP={t_mp})")

        due = due_unplayed_fixtures(slug, season, cutoff, use_clock=use_clock)
        if due:
            sample = ", ".join(f"{dt} {comp}" for dt, comp in due[:3])
            extra = f" (+{len(due) - 3})" if len(due) > 3 else ""
            reasons.append(f"due fixture: {sample}{extra}")

        missing_raw = [
            t for t in CLUB_TYPES
            if not (RAW / "clubs" / slug / season / f"{t}.json").exists()
        ]
        if missing_raw:
            reasons.append(f"missing raw: {','.join(missing_raw)}")

        if not (BUILT / slug / "matches.json").exists():
            reasons.append("missing built matches.json")

        if reasons:
            dirty[slug] = reasons

    return {
        "season": season,
        "cutoffDate": cutoff,
        "tableMpSum": sum(table_mp.values()) if table_mp else None,
        "builtMpSum": sum(built_mp.values()) if built_mp else None,
        "tableMp": table_mp,
        "builtMp": built_mp,
        "dirty": dirty,
        "allClubs": [c["slug"] for c in pl_clubs],
    }


def build_jobs(season, clubs=None, target_slugs=None, full=False, include_table=True,
               include_league=None):
    """Build deduplicated {urls, map, clubs, season, mode} job spec."""
    clubs = clubs if clubs is not None else load_clubs()
    pl_clubs = [c for c in clubs if season in c["seasons"]]
    if not full and target_slugs is not None:
        wanted = set(target_slugs)
        selected = [c for c in pl_clubs if c["slug"] in wanted]
    else:
        selected = pl_clubs

    urls_seen = {}
    jobmap = {}

    for c in selected:
        for t in CLUB_TYPES:
            u = F.club_url(c, season, t)
            urls_seen.setdefault(u, None)
            jobmap.setdefault(u, []).append(["club", c["slug"], season, t])

    if include_league is None:
        include_league = bool(selected) or full
    if include_league:
        for t in LEAGUE_TYPES:
            if t == "table" and not include_table:
                continue
            u = F.league_url(season, t)
            urls_seen.setdefault(u, None)
            jobmap.setdefault(u, []).append(["league", None, season, t])

    return {
        "season": season,
        "mode": "full" if full else "delta",
        "clubs": [c["slug"] for c in selected],
        "urls": list(urls_seen.keys()),
        "map": jobmap,
    }


def find_missing_match_reports(season, clubs=None):
    """Scan raw club schedules (+ league fixtures) for played matches missing
    valid data/raw/matches/{season}/{matchId}.json — no prior build needed."""
    clubs = clubs if clubs is not None else load_clubs()
    pl_clubs = [c for c in clubs if season in c["seasons"]]
    found = {}  # mid -> url

    for c in pl_clubs:
        sp = RAW / "clubs" / c["slug"] / season / "schedule.json"
        if not sp.exists():
            continue
        md = json.loads(sp.read_text(encoding="utf-8")).get("markdown", "")
        for _h, header, rows in parse_tables(md):
            if not header or header[0] != "Date":
                continue
            idx = colmap(header)
            mr_i = idx.get("Match Report")
            if mr_i is None:
                continue
            for r in rows:
                if len(r) <= mr_i:
                    continue
                m = MATCH_URL_RE.search(r[mr_i])
                if m:
                    url, mid = m.group(1), m.group(2)
                    found.setdefault(mid, url)

    fp = RAW / "league" / season / "fixtures.json"
    if fp.exists():
        md = json.loads(fp.read_text(encoding="utf-8")).get("markdown", "")
        for _h, header, rows in parse_tables(md):
            if not header or "Match Report" not in header or "Wk" not in header:
                continue
            idx = colmap(header)
            mr_i = idx["Match Report"]
            for r in rows:
                if len(r) <= mr_i:
                    continue
                m = MATCH_URL_RE.search(r[mr_i])
                if m:
                    url, mid = m.group(1), m.group(2)
                    found.setdefault(mid, url)

    missing = {}
    for mid, url in sorted(found.items()):
        out = RAW / "matches" / season / f"{mid}.json"
        if not M.valid(out):
            missing[mid] = (season, url)
    return missing


def write_jobs_file(jobs, path=None):
    out = Path(path) if path else (TMP / "fc_jobs.json")
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(jobs, ensure_ascii=False, indent=1), encoding="utf-8")
    return out


def main():
    ap = argparse.ArgumentParser(description=__doc__,
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--season", help="YYYY-YYYY (default: latest in clubs.json)")
    ap.add_argument("--save-table", metavar="FILE",
                    help="Convert & save Step 0 league table overflow/HTML file, then plan delta jobs")
    ap.add_argument("--full", action="store_true", help="Queue all 20 clubs in season")
    ap.add_argument("--delta", action="store_true", help="Queue only dirty clubs (default)")
    ap.add_argument("--clubs", help="Explicit comma-separated club slugs to queue")
    ap.add_argument("--include-table", action="store_true",
                    help="Include league table URL in job list even after --save-table")
    ap.add_argument("--cutoff-date", help="Override YYYY-MM-DD cutoff for due fixtures (default: UTC today)")
    ap.add_argument("--missing-matches", action="store_true",
                    help="Scan raw schedules for missing match reports and write tmp/fc_match_jobs.json")
    ap.add_argument("--out", help="Output JSON path (default: tmp/fc_jobs.json or tmp/fc_match_jobs.json)")
    args = ap.parse_args()

    clubs = load_clubs()
    season = args.season or latest_season(clubs)

    if args.missing_matches:
        missing = find_missing_match_reports(season, clubs)
        urls = [u for _, u in missing.values()]
        payload = {
            "season": season,
            "count": len(urls),
            "urls": urls,
            "matches": {mid: {"season": s, "url": u} for mid, (s, u) in missing.items()},
        }
        out = write_jobs_file(payload, args.out or (TMP / "fc_match_jobs.json"))
        print(f"season={season} missing_match_reports={len(urls)} -> {out}")
        for mid, (_, u) in missing.items():
            print(f"  {mid}  {u}")
        return 0

    table_payload = None
    include_table = True
    if args.save_table:
        url, html = extract_raw_html(Path(args.save_table))
        if not url:
            url = F.league_url(season, "table")
        table_payload = F.convert(html, "table", url)
        tpath = RAW / "league" / season / "table.json"
        save_atomic(tpath, table_payload)
        print(f"saved table -> {tpath.relative_to(ROOT)}")
        include_table = args.include_table

    if args.clubs:
        slugs = [s.strip() for s in args.clubs.split(",") if s.strip()]
        valid_slugs = {c["slug"] for c in clubs if season in c["seasons"]}
        bad = [s for s in slugs if s not in valid_slugs]
        if bad:
            print(f"ERROR unknown clubs for {season}: {bad}", file=sys.stderr)
            return 1
        jobs = build_jobs(season, clubs, target_slugs=slugs, full=False,
                          include_table=include_table)
        out = write_jobs_file(jobs, args.out)
        print(f"STATUS: REFRESH_NEEDED (explicit clubs={len(slugs)}, urls={len(jobs['urls'])}) -> {out}")
        return 0

    info = detect_dirty_clubs(season, clubs, table_payload=table_payload,
                              cutoff_date=args.cutoff_date)
    dirty = info["dirty"]
    print(f"season={season} cutoff={info['cutoffDate']} "
          f"table_mp_sum={info['tableMpSum']} built_mp_sum={info['builtMpSum']} "
          f"dirty_clubs={len(dirty)}/{len(info['allClubs'])}")
    for slug, reasons in sorted(dirty.items()):
        print(f"  * {slug}: {'; '.join(reasons)}")

    if args.full:
        jobs = build_jobs(season, clubs, full=True, include_table=include_table)
    else:
        jobs = build_jobs(season, clubs, target_slugs=list(dirty.keys()),
                          full=False, include_table=include_table)

    if (not jobs["urls"]
            and fixtures_need_refresh(season, clubs, cutoff_date=args.cutoff_date)):
        # League fixtures page lagging club schedules: queue league files only.
        jobs = build_jobs(season, clubs, target_slugs=[], full=False,
                          include_table=include_table, include_league=True)
        print("  league fixtures stale (past-due rows without scores) "
              "-> queueing league files only")

    out = write_jobs_file(jobs, args.out)
    missing_mr = find_missing_match_reports(season, clubs)
    if not jobs["urls"] and not missing_mr:
        print(f"STATUS: NOTHING_NEW (0 urls, 0 missing match reports) -> {out}")
    else:
        print(f"STATUS: REFRESH_NEEDED (clubs={len(jobs['clubs'])}, "
              f"urls={len(jobs['urls'])}, missing_match_reports={len(missing_mr)}) -> {out}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
