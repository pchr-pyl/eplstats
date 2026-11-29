#!/usr/bin/env python
"""Build Match Tactical Dashboard JSON per fbref match.

Sources:
  - WhoScored matchCentreData (embedded in /matches/{id}/live page, fetched via
    Firecrawl rawHtml + node extract_ws_args.js): pass network, territory,
    defensive actions.
  - FotMob /api/data/matchDetails: shotmap (xG), momentum, team stats, xG/xA.

Coordinate conventions (verified against FotMob shotmap + zone qualifiers):
  - WhoScored events are attack-normalised per team: x 0->100 runs from the
    team's OWN goal to the OPPONENT goal; y has the attacker's LEFT at ~81
    (Right zone ~20). Both axes are rotated 180deg for the away team relative
    to a shared pitch frame.
  - Output passNetwork/shots use per-team attack frame with
    x: 0 own goal -> 100 opp goal, y: 0 attacker-left -> 100 attacker-right
    (y_out = 100 - y_ws).
  - territory.grid is unified in the HOME attack frame: col 0 = home goal line,
    col 11 = away goal line; row 0 = left touchline (y_spec 0), row 7 = right.
    cell value = (home-away)/(home+away) in [-1, +1]; + means home territory.

Usage:
  python -X utf8 scripts/tactical/build_tactical.py <fbrefMatchId> --ws-id <whoscoredMatchId>
  python -X utf8 scripts/tactical/build_tactical.py 755eeddc --ws-id 1983831
"""
import argparse
import json
import math
import os
import re
import subprocess
import sys
import time
from pathlib import Path

import requests

ROOT = Path(__file__).resolve().parents[2]
RAW_TACTICAL = ROOT / "data" / "raw" / "tactical"
SRC_DIR = RAW_TACTICAL / "_src"
BUILT = ROOT / "data" / "built"
EXTRACT_JS = Path(__file__).resolve().parent / "extract_ws_args.js"

FM_UA = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
                     "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36"}

# WhoScored event display names used for touches / defensive actions
TOUCH_TYPES = {
    "Pass", "BallTouch", "TakeOn", "Challenge", "Aerial", "Tackle",
    "Interception", "Clearance", "BallRecovery", "SavedShot", "MissedShots",
    "Goal", "ShotOnPost", "Save", "KeeperPickup", "Dispossessed",
    "BlockedPass", "ShieldBallOpp", "OffsidePass", "Error",
}
DEF_ACTION_TYPES = {"Tackle", "Interception", "Clearance", "BallRecovery", "Aerial"}
POSSESSION_TYPES = TOUCH_TYPES - {"Save", "KeeperPickup", "OffsidePass", "Error"}
SKIP_TYPES = {"Foul", "Card", "SubstitutionOn", "SubstitutionOff", "Start",
              "End", "FormationSet", "FormationChange", "CornerAwarded",
              "OffsideGiven", "OffsideProvoked"}


def log(*a):
    print(*a, flush=True)


def norm_name(s: str) -> str:
    s = s.lower()
    s = re.sub(r"[^a-z0-9 ]", " ", s)
    toks = [t for t in s.split()
            if t not in {"fc", "afc", "cf", "sc", "rc", "the", "cfd"}]
    toks = ["united" if t == "utd" else t for t in toks]
    return " ".join(toks)


def name_match(a: str, b: str) -> bool:
    na, nb = norm_name(a), norm_name(b)
    if not na or not nb:
        return False
    if na == nb:
        return True
    ta, tb = na.split(), nb.split()
    # last token equal and first tokens equal or prefix-related
    # (covers "man utd"/"manchester united", "spurs"/"tottenham")
    if ta[-1] == tb[-1] and (ta[0] == tb[0] or ta[0] in tb[0] or tb[0] in ta[0]):
        return True
    if ta[-1] == tb[-1] and len(ta) == 2 and len(tb) == 2 and \
            (ta[0] in tb[0] or tb[0] in ta[0]):
        return True
    return False


# ---------------------------------------------------------------- fbref side

def find_fbref_match(match_id: str):
    """Locate matchId across all built club match files."""
    index = json.load(open(BUILT / "index.json", encoding="utf-8"))
    club_names = {c["slug"]: c["name"] for c in index}
    for club_file in BUILT.glob("*/matches.json"):
        slug = club_file.parent.name
        for m in json.load(open(club_file, encoding="utf-8")):
            if m.get("matchId") == match_id:
                home = club_names.get(slug, slug) if m["venue"] == "Home" else m["opponent"]
                away = m["opponent"] if m["venue"] == "Home" else club_names.get(slug, slug)
                return {**m, "homeTeam": home, "awayTeam": away, "club": slug}
    raise SystemExit(f"matchId {match_id} not found in data/built/*/matches.json")


# ---------------------------------------------------------------- fotmob side

def fm_get(path: str, params: dict):
    r = requests.get(f"https://www.fotmob.com/api/data/{path}",
                     params=params, headers=FM_UA, timeout=30)
    r.raise_for_status()
    return r.json()


def find_fotmob_match(date_iso: str, home: str, away: str):
    ymd = date_iso.replace("-", "")
    data = fm_get("matches", {"date": ymd})
    cands = []
    for lg in data.get("leagues", []):
        for m in lg.get("matches", []):
            hn, an = m.get("home", {}).get("name", ""), m.get("away", {}).get("name", "")
            if (name_match(hn, home) and name_match(an, away)) or \
               (name_match(hn, away) and name_match(an, home)):
                cands.append((lg.get("name"), m))
    if not cands:
        raise SystemExit(f"no FotMob match for {home} vs {away} on {date_iso}")
    # prefer Premier League
    cands.sort(key=lambda c: 0 if c[0] == "Premier League" else 1)
    lg_name, m = cands[0]
    log(f"  fotmob: {m['id']} ({lg_name}) {m['home']['name']} vs {m['away']['name']}")
    return m["id"]


def get_fotmob(fbref_id: str, fm_id: int):
    cache = SRC_DIR / f"{fbref_id}.fotmob.json"
    if cache.exists():
        return json.load(open(cache, encoding="utf-8"))
    d = fm_get("matchDetails", {"matchId": fm_id})
    SRC_DIR.mkdir(parents=True, exist_ok=True)
    json.dump(d, open(cache, "w", encoding="utf-8"), ensure_ascii=False)
    return d


# ---------------------------------------------------------------- whoscored side

# WhoScored season page -> all PL fixtures with match ids (verified 2026-11).
# Other seasons/competitions need their own WS season URL (same pattern:
# /Regions/{regionId}/Tournaments/{tid}/Seasons/{seasonId}/{Slug}).
WS_PL_2026_27_URL = ("https://www.whoscored.com/Regions/252/Tournaments/2/"
                     "Seasons/13177/England-Premier-League-2026-2027")
WS_FIXTURE_LINK = re.compile(
    r"/matches/(\d+)/(?:live|show|preview)/([a-z0-9-]+)")


def slugify(name: str) -> str:
    return re.sub(r"-+", "-", re.sub(r"[^a-z0-9]+", "-",
                                     name.lower())).strip("-")


def load_clubs():
    return {c["name"]: c for c in json.load(open(ROOT / "data/clubs.json",
                                               encoding="utf-8"))}


def ws_fixtures_map(api_key: str, season_url: str = WS_PL_2026_27_URL):
    """{ 'home-slug-vs-away-slug' : whoscoredMatchId } from a WS season page."""
    cache = SRC_DIR / "ws-fixtures.json"
    SRC_DIR.mkdir(parents=True, exist_ok=True)
    if cache.exists():
        return json.load(open(cache, encoding="utf-8"))
    html_path = SRC_DIR / "ws-season.html"
    if not (html_path.exists() and html_path.stat().st_size > 100_000):
        endpoint = "https://api.firecrawl.dev/v1/scrape"
        payload = {"url": season_url, "formats": ["rawHtml"],
                   "onlyMainContent": False, "maxAge": 0, "timeout": 120000}
        for attempt in range(3):
            r = requests.post(endpoint, json=payload, timeout=180,
                              headers={"Authorization": f"Bearer {api_key}",
                                       "Content-Type": "application/json"})
            if r.status_code == 200:
                html = (r.json().get("data") or {}).get("rawHtml") or ""
                if html:
                    html_path.write_text(html, encoding="utf-8")
                    break
            time.sleep(5 * (attempt + 1))
        else:
            raise SystemExit("WS season page scrape failed")
    html = html_path.read_text(encoding="utf-8", errors="replace")
    out = {}
    clubs = load_clubs()
    club_slugs = sorted({slugify(c["fbrefSlug"]) for c in clubs.values()} |
                        {slugify(c["name"]) for c in clubs.values()},
                       key=len, reverse=True)
    comp_marker = "premier-league-2026-2027-"
    for mid, slug in WS_FIXTURE_LINK.findall(html):
        if comp_marker not in slug:
            continue
        teams_slug = slug.split(comp_marker, 1)[1]
        # teams_slug = '{home}-{away}' ; split by known club slugs
        home_slug = next((s for s in club_slugs
                          if teams_slug.startswith(s + "-")), None)
        if not home_slug:
            continue
        away_slug = teams_slug[len(home_slug) + 1:]
        if away_slug not in club_slugs:
            continue
        out[f"{home_slug}-{away_slug}"] = int(mid)
    json.dump(out, open(cache, "w", encoding="utf-8"), indent=1)
    return out


def find_ws_match_id(home_name: str, away_name: str, venue_home: bool,
                     api_key: str):
    """Auto-map via WS fixtures slug. Returns ws match id or None."""
    clubs = load_clubs()
    def slug_of(name):
        for c in clubs.values():
            if name_match(c["name"], name) or name_match(c["fbrefSlug"], name):
                return slugify(c["fbrefSlug"])
        return slugify(name)
    fmap = ws_fixtures_map(api_key)
    h, a = slug_of(home_name), slug_of(away_name)
    return fmap.get(f"{h}-{a}")


def load_api_key():
    key = os.environ.get("FIRECRAWL_API_KEY", "").strip()
    if key:
        return key
    for env in (ROOT / ".env.local", ROOT / ".env"):
        if env.exists():
            for line in env.read_text(encoding="utf-8", errors="replace").splitlines():
                if line.strip().startswith("FIRECRAWL_API_KEY"):
                    return line.split("=", 1)[1].strip().strip('"').strip("'")
    # fallback: devin/claude MCP config
    claude_json = Path.home() / ".claude.json"
    if claude_json.exists():
        try:
            cfg = json.load(open(claude_json, encoding="utf-8"))
            srv = (cfg.get("mcpServers") or {}).get("firecrawl") or {}
            key = ((srv.get("env") or {}).get("FIRECRAWL_API_KEY") or "").strip()
            if key:
                return key
        except Exception:
            pass
    raise SystemExit("FIRECRAWL_API_KEY not found")


def scrape_whoscored_page(ws_id: int, api_key: str) -> str:
    """Fetch /matches/{id}/live rawHtml via Firecrawl; returns path to saved html."""
    html_path = SRC_DIR / f"{ws_id}.whoscored.html"
    if html_path.exists() and html_path.stat().st_size > 100_000:
        return str(html_path)
    url = f"https://www.whoscored.com/matches/{ws_id}/live"
    endpoint = "https://api.firecrawl.dev/v1/scrape"
    payload = {"url": url, "formats": ["rawHtml"], "onlyMainContent": False,
               "maxAge": 0, "timeout": 120000}
    last = None
    for attempt in range(3):
        try:
            r = requests.post(endpoint, json=payload, timeout=180,
                              headers={"Authorization": f"Bearer {api_key}",
                                       "Content-Type": "application/json"})
            if r.status_code == 200:
                data = r.json().get("data") or {}
                html = data.get("rawHtml")
                if html and "matchCentreData" in html:
                    SRC_DIR.mkdir(parents=True, exist_ok=True)
                    html_path.write_text(html, encoding="utf-8")
                    return str(html_path)
                last = RuntimeError(f"no matchCentreData in page ({len(html or '')} chars)")
            else:
                last = RuntimeError(f"HTTP {r.status_code}: {r.text[:200]}")
        except requests.RequestException as e:
            last = e
        time.sleep(5 * (attempt + 1))
    raise SystemExit(f"WhoScored scrape failed: {last}")


def get_whoscored(ws_id: int, api_key: str):
    """Return parsed args object {matchCentreData, matchCentreEventTypeJson,...}."""
    js_path = SRC_DIR / f"{ws_id}.whoscored.json"
    if not js_path.exists():
        html_path = scrape_whoscored_page(ws_id, api_key)
        out = subprocess.run(["node", str(EXTRACT_JS), html_path, str(js_path)],
                             capture_output=True, text=True)
        if out.returncode != 0:
            raise SystemExit(f"extract_ws_args failed: {out.stderr[:500]}")
    return json.load(open(js_path, encoding="utf-8"))


# ---------------------------------------------------------------- builders

def qval(e, name):
    for q in e.get("qualifiers", []):
        if q["type"]["displayName"] == name:
            return q.get("value")
    return None


def pass_receiver(events, idx, team_id, end_x, end_y):
    """Find receiver: next same-team touch event near pass end coords,
    falling back to immediate next same-team touch event within 4s.
    """
    if end_x is None or end_y is None:
        return None
    src_e = events[idx]
    src_t = (src_e.get("expandedMinute") or 0) * 60 + (src_e.get("second") or 0)
    checked = 0
    first_candidate = None
    for j in range(idx + 1, min(idx + 12, len(events))):
        e2 = events[j]
        t2 = e2["type"]["displayName"]
        if t2 in SKIP_TYPES:
            continue
        # Stop if possession clearly moved to the other team first
        if e2.get("teamId") != team_id:
            if t2 in TOUCH_TYPES:
                break
            continue
        x2, y2 = e2.get("x"), e2.get("y")
        pid2 = e2.get("playerId")
        if x2 is None or y2 is None or pid2 is None:
            continue
        checked += 1
        if abs(x2 - end_x) <= 6.0 and abs(y2 - end_y) <= 6.0:
            return pid2
        if first_candidate is None:
            t2_sec = (e2.get("expandedMinute") or 0) * 60 + (e2.get("second") or 0)
            if 0 <= t2_sec - src_t <= 4 and abs(x2 - end_x) <= 18.0 and abs(y2 - end_y) <= 18.0:
                first_candidate = pid2
        if checked >= 4:
            break
    return first_candidate


def build_pass_network(mcd, team_id, is_home):
    events = mcd["events"]
    ht_end = int((mcd.get("periodEndMinutes") or {}).get("1", 45))

    # cutoff: team's first substitution minute (any half), else HT.
    cutoff_min, cutoff_exp = None, None
    for e in events:
        if e.get("teamId") == team_id and \
                e["type"]["displayName"] in ("SubstitutionOn", "SubstitutionOff"):
            cutoff_min, cutoff_exp = e["minute"], e.get("expandedMinute")
            break
    if cutoff_min is None:
        cutoff_min, cutoff_exp = "HT", ht_end
        label = "Minutes 0' to HT'"
    else:
        label = f"Minutes 0' to {cutoff_min}'"
    # include events strictly before the substitution (or through HT end)
    def in_window(e):
        em = e.get("expandedMinute")
        if em is None:
            return False
        return em <= cutoff_exp if cutoff_min == "HT" else em < cutoff_exp

    players = {p["playerId"]: p for side in ("home", "away")
               for p in mcd[side]["players"]}
    names = {int(k): v for k, v in mcd["playerIdNameDictionary"].items()}

    nodes, edges = [], {}
    touch_count = {}
    pass_count = {}
    pos_sum = {}

    for i, e in enumerate(events):
        if e.get("teamId") != team_id:
            continue
        if not in_window(e):
            continue
        t = e["type"]["displayName"]
        pid = e.get("playerId")
        if pid is None:
            continue
        pinfo = players.get(pid, {})
        x, y = e.get("x"), e.get("y")
        if t in TOUCH_TYPES and x is not None and y is not None:
            touch_count[pid] = touch_count.get(pid, 0) + 1
            sx, sy = pos_sum.get(pid, (0.0, 0.0))
            pos_sum[pid] = (sx + x, sy + (100 - y))  # y_out: attacker-left -> 0
        if t == "Pass":
            ok = e.get("outcomeType", {}).get("displayName") == "Successful"
            if ok:
                pass_count[pid] = pass_count.get(pid, 0) + 1
                ex = e.get("endX")
                ey = e.get("endY")
                if ex is None:
                    ex = qval(e, "PassEndX")
                    ey = qval(e, "PassEndY")
                try:
                    ex = float(ex) if ex is not None else None
                    ey = float(ey) if ey is not None else None
                except (TypeError, ValueError):
                    ex = ey = None
                rid = pass_receiver(events, i, team_id, ex, ey)
                if rid and rid != pid and rid in players:
                    key = (pid, rid)
                    edges[key] = edges.get(key, 0) + 1

    for pid, npass in pass_count.items():
        if npass < 1:
            continue
        pinfo = players.get(pid, {})
        sx, sy = pos_sum.get(pid, (0.0, 0.0))
        nt = touch_count.get(pid, 0) or 1
        nodes.append({
            "player": names.get(pid, pinfo.get("name", str(pid))),
            "fullName": pinfo.get("name") or names.get(pid, str(pid)),
            "number": pinfo.get("shirtNo"),
            "x": round(sx / nt, 1),
            "y": round(sy / nt, 1),
            "passes": npass,
            "touches": touch_count.get(pid, 0),
        })

    node_ids = {n["number"]: n for n in nodes}
    # nodes keyed by playerId for edge resolution
    pid_to_num = {pid: players[pid].get("shirtNo") for pid in pass_count
                  if pid in players}
    out_edges = []
    for (a, b), c in edges.items():
        if c < 3:
            continue
        na, nb = pid_to_num.get(a), pid_to_num.get(b)
        if na is None or nb is None or na not in node_ids or nb not in node_ids:
            continue
        out_edges.append({"from": na, "to": nb, "count": c})
    out_edges.sort(key=lambda e: -e["count"])

    return {
        "cutoffMinute": cutoff_min if cutoff_min != "HT" else 45,
        "cutoffLabel": label,
        "nodes": sorted(nodes, key=lambda n: -n["passes"]),
        "edges": out_edges,
        "edgeMode": "directed passer->receiver",
    }


def build_def_actions(mcd, team_id):
    """Per-player defensive action counts (all match)."""
    counts = {}
    for e in mcd["events"]:
        if e.get("teamId") != team_id:
            continue
        t = e["type"]["displayName"]
        ok = e.get("outcomeType", {}).get("displayName") == "Successful"
        if t in ("Tackle", "Aerial") and not ok:
            continue
        if t in DEF_ACTION_TYPES:
            pid = e.get("playerId")
            if pid is not None:
                counts[pid] = counts.get(pid, 0) + 1
    players = {p["playerId"]: p for side in ("home", "away")
               for p in mcd[side]["players"]}
    names = {int(k): v for k, v in mcd["playerIdNameDictionary"].items()}
    rows = []
    for pid, c in counts.items():
        pinfo = players.get(pid, {})
        rows.append({
            "playerId": pid,
            "player": names.get(pid, pinfo.get("name", str(pid))),
            "value": c,
        })
    rows.sort(key=lambda r: -r["value"])
    return rows


def build_territory(mcd, home_tid, away_tid):
    COLS, ROWS = 12, 8
    grid = [[0, 0] for _ in range(COLS * ROWS)]  # [home, away] counts
    att = {"home": 0, "away": 0}
    for e in mcd["events"]:
        t = e["type"]["displayName"]
        if t in SKIP_TYPES or t not in POSSESSION_TYPES:
            continue
        x, y = e.get("x"), e.get("y")
        if x is None or y is None or (x == 0 and y == 0):
            continue
        tid = e.get("teamId")
        if tid == home_tid:
            xh, yh = x, y
        elif tid == away_tid:
            xh, yh = 100 - x, 100 - y
        else:
            continue
        col = min(COLS - 1, max(0, int(xh / 100 * COLS)))
        yspec = 100 - yh  # y_spec 0 = left touchline
        row = min(ROWS - 1, max(0, int(yspec / 100 * ROWS)))
        idx = row * COLS + col
        if tid == home_tid:
            grid[idx][0] += 1
            if t == "Pass" and x > 66.67:
                att["home"] += 1
        else:
            grid[idx][1] += 1
            if t == "Pass" and x > 66.67:
                att["away"] += 1
    cells = []
    for h, a in grid:
        tot = h + a
        cells.append(round((h - a) / tot, 2) if tot else 0)
    grid_2d = [cells[r * COLS:(r + 1) * COLS] for r in range(ROWS)]
    tilt_den = att["home"] + att["away"]
    tilt_home = round(100 * att["home"] / tilt_den) if tilt_den else 50
    return {
        "cols": COLS,
        "rows": ROWS,
        "fieldTilt": {"home": tilt_home, "away": 100 - tilt_home},
        "grid": grid_2d,
    }


# ---------------------------------------------------------------- fotmob builders

def fm_stat(stats_groups, key, group_key=None):
    for grp in stats_groups:
        if group_key and grp.get("key") != group_key:
            continue
        for s in grp.get("stats", []):
            if s.get("key") == key:
                return s
    return None


def fm_stat_value(stats_groups, key, idx, group_key=None):
    s = fm_stat(stats_groups, key, group_key)
    if not s:
        return None
    rs = s.get("rawStats") or []
    if idx < len(rs) and isinstance(rs[idx], dict):
        return rs[idx].get("value")
    v = s.get("stats")
    if isinstance(v, list) and idx < len(v):
        try:
            return float(str(v[idx]).split("(")[0].strip())
        except ValueError:
            return None
    return None


def build_team_stats(fm):
    groups = fm["content"]["stats"]["Periods"]["All"]["stats"]

    def pct(key, idx):
        s = fm_stat(groups, key)
        rs = (s or {}).get("rawStats") or []
        if idx < len(rs) and rs[idx].get("total"):
            return round(100 * rs[idx]["value"] / rs[idx]["total"])
        return None

    return {
        "possession": {"home": fm_stat_value(groups, "BallPossesion", 0),
                       "away": fm_stat_value(groups, "BallPossesion", 1)},
        "totalShots": {"home": fm_stat_value(groups, "total_shots", 0),
                       "away": fm_stat_value(groups, "total_shots", 1)},
        "shotsOnTarget": {"home": fm_stat_value(groups, "ShotsOnTarget", 0),
                          "away": fm_stat_value(groups, "ShotsOnTarget", 1)},
        "passAccuracy": {"home": pct("accurate_passes", 0),
                         "away": pct("accurate_passes", 1)},
        "successfulDribbles": {"home": fm_stat_value(groups, "dribbles_succeeded", 0, "duels"),
                               "away": fm_stat_value(groups, "dribbles_succeeded", 1, "duels")},
        "touchesInOppBox": {"home": fm_stat_value(groups, "touches_opp_box", 0),
                            "away": fm_stat_value(groups, "touches_opp_box", 1)},
        "duelsWon": {"home": fm_stat_value(groups, "duel_won", 0, "duels"),
                     "away": fm_stat_value(groups, "duel_won", 1, "duels")},
    }


def build_shots(fm):
    gen = fm.get("general", {})
    home_id = (gen.get("homeTeam") or {}).get("id")
    out = []
    for s in (fm["content"].get("shotmap") or {}).get("shots", []):
        minute = s.get("min") or 0
        if s.get("minAdded"):
            minute += s["minAdded"]
        # FotMob shot coords are in meters (105 x 68, y=0 right, y=68 left).
        # Normalize to 0..100 with y=0 attacker-left, y=100 attacker-right.
        x_norm = round(min(100.0, max(0.0, (s["x"] / 105.0) * 100.0)), 1)
        y_norm = round(min(100.0, max(0.0, ((68.0 - s["y"]) / 68.0) * 100.0)), 1)
        out.append({
            "minute": minute,
            "side": "home" if s.get("teamId") == home_id else "away",
            "player": s.get("fullName") or s.get("playerName"),
            "x": x_norm,
            "y": y_norm,
            "xg": round(s.get("expectedGoals") or 0, 2),
            "isGoal": s.get("eventType") == "Goal",
        })
    out.sort(key=lambda s: (s["minute"], s["side"]))
    return out


def player_stat_map(fm, stat_key):
    """{teamId: [(value, name), ...]} for a top_stats key."""
    res = {"home": [], "away": []}
    home_id = (fm.get("general", {}).get("homeTeam") or {}).get("id")
    for pid, p in (fm["content"].get("playerStats") or {}).items():
        val = None
        for grp in p.get("stats", []):
            for entry in (grp.get("stats") or {}).values():
                if isinstance(entry, dict) and entry.get("key") == stat_key \
                        and isinstance(entry.get("stat"), dict):
                    val = entry["stat"].get("value")
                    break
            if val is not None:
                break
        if val is None:
            continue
        side = "home" if p.get("teamId") == home_id else "away"
        res[side].append({"player": p.get("name"), "value": round(val, 2)})
    for side in res:
        res[side].sort(key=lambda r: -r["value"])
    return res


def build_leaders(fm, def_home, def_away):
    xg = player_stat_map(fm, "expected_goals")
    xa = player_stat_map(fm, "expected_assists")

    def top3(rows):
        return [{"player": r["player"], "value": r["value"]} for r in rows[:3]]

    def top3_def(rows):
        return [{"player": r["player"], "value": r["value"]} for r in rows[:3]]

    return {
        "home": {
            "xg": top3(xg["home"]),
            "xa": top3(xa["home"]),
            "defActions": top3_def(def_home),
        },
        "away": {
            "xg": top3(xg["away"]),
            "xa": top3(xa["away"]),
            "defActions": top3_def(def_away),
        },
    }


# ---------------------------------------------------------------- main

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("fbref_match_id")
    ap.add_argument("--ws-id", type=int, default=None,
                    help="WhoScored match id (auto-detected for PL 2026-27 "
                         "via WS fixtures page if omitted)")
    ap.add_argument("--fm-id", type=int, default=None,
                    help="FotMob match id (auto-detected from date if omitted)")
    args = ap.parse_args()

    fbref_id = args.fbref_match_id
    match = find_fbref_match(fbref_id)
    log(f"fbref {fbref_id}: {match['date']} {match['homeTeam']} vs {match['awayTeam']}")

    fm_id = args.fm_id or find_fotmob_match(match["date"], match["homeTeam"],
                                            match["awayTeam"])
    fm = get_fotmob(fbref_id, fm_id)
    gen = fm["general"]
    fm_home_name = (gen.get("homeTeam") or {}).get("name", "")
    log(f"  fotmob teams: {fm_home_name} vs {(gen.get('awayTeam') or {}).get('name')}")

    api_key = load_api_key()
    ws_id = args.ws_id
    if ws_id is None:
        ws_id = find_ws_match_id(match["homeTeam"], match["awayTeam"],
                                 match["venue"] == "Home", api_key)
        if ws_id is None:
            raise SystemExit("WhoScored id not found — pass --ws-id "
                             "(auto-map currently covers PL 2026-27 only)")
        log(f"  whoscored id auto: {ws_id}")
    ws = get_whoscored(ws_id, api_key)
    mcd = ws["matchCentreData"]
    ws_home_tid = mcd["home"]["teamId"]
    ws_away_tid = mcd["away"]["teamId"]
    log(f"  whoscored {ws_id}: {mcd['home']['name']} vs {mcd['away']['name']}")

    # sanity: WS home should correspond to fbref home
    if not (name_match(mcd["home"]["name"], match["homeTeam"]) or
            name_match(mcd["home"]["name"], fm_home_name)):
        log(f"  WARNING: WS home '{mcd['home']['name']}' != fbref home "
            f"'{match['homeTeam']}' — check --ws-id")

    pn_home = build_pass_network(mcd, ws_home_tid, True)
    pn_away = build_pass_network(mcd, ws_away_tid, False)
    terr = build_territory(mcd, ws_home_tid, ws_away_tid)
    def_home = build_def_actions(mcd, ws_home_tid)
    def_away = build_def_actions(mcd, ws_away_tid)

    mom = (fm["content"].get("momentum") or {}).get("main", {}).get("data", [])
    momentum = [{"minute": p["minute"], "value": p["value"]} for p in mom]

    out = {
        "matchId": fbref_id,
        "date": match["date"],
        "homeTeam": fm_home_name or match["homeTeam"],
        "awayTeam": (gen.get("awayTeam") or {}).get("name") or match["awayTeam"],
        "sources": {
            "events": f"whoscored:{ws_id}",
            "xg": f"fotmob:{fm_id}",
        },
        "passNetwork": {"home": pn_home, "away": pn_away},
        "momentum": momentum,
        "territory": terr,
        "teamStats": build_team_stats(fm),
        "shots": build_shots(fm),
        "leaders": build_leaders(fm, def_home, def_away),
    }

    dest = RAW_TACTICAL / f"{fbref_id}.json"
    json.dump(out, open(dest, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    log(f"wrote {dest} "
        f"(nodes h={len(pn_home['nodes'])} a={len(pn_away['nodes'])}, "
        f"edges h={len(pn_home['edges'])} a={len(pn_away['edges'])}, "
        f"shots={len(out['shots'])}, momentum={len(momentum)})")


if __name__ == "__main__":
    main()
