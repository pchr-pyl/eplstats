"""Multi-club build pipeline: data/raw -> data/built + public/data.

Usage:
  python -X utf8 scripts/build/build_all.py [--club SLUG]

Per club (seasons from data/clubs.json):
  data/built/{slug}/matches.json   MatchRow[]
  data/built/{slug}/seasons.json   SeasonRow[] + squad + All-Competitions row
  data/built/{slug}/keepers.json   KeepersData
  data/built/{slug}/players.json   PlayersData
  data/built/{slug}/teamstats.json TeamStatsBySeason
  data/built/{slug}/squad.json     SquadData
  public/data/{slug}/matchlogs-{season}.json
League-wide:
  data/built/league.json           per-PL-season table rows
  data/built/index.json            club index
  data/built/managers.json         copy of data/managers.json if present
"""

import json
import re
import sys
import unicodedata
from datetime import date, timedelta
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from common import (  # noqa: E402
    BUILT, COMP_ORDER, DATA, PUBLIC, RAW, canon_comp, colmap, first_table,
    load_clubs, load_json, num, ordinal, parse_tables, score, strip_md,
    write_json,
)
from parse_capology import parse_season  # noqa: E402

HEADER = ["Date", "Time", "Comp", "Round", "Day", "Venue", "Result", "GF",
          "GA", "Opponent", "Poss", "Attendance", "Captain", "Formation",
          "Opp Formation", "Referee", "Match Report", "Notes"]


def warn(msg):
    print(f"  WARN {msg}", file=sys.stderr)


# ---------------------------------------------------------------- matches
def schedule_rows(md):
    """Parse the Scores & Fixtures markdown table by header name."""
    for _h, header, rows in parse_tables(md):
        if not header or header[0] != "Date":
            continue
        idx = {name: k for k, name in enumerate(header)}
        for r in rows:
            if len(r) < len(header):
                continue
            yield idx, r


def opta_results(season):
    """Verified finished fixtures keyed by date and club slugs."""
    path = RAW / "league" / season / "analyst-results.json"
    if not path.exists():
        return {}
    out = {}
    for match in load_json(path).get("matches", []):
        if match.get("status") != "Played" or not match.get("ft"):
            continue
        key = (match.get("date"), match.get("homeSlug"), match.get("awaySlug"))
        if all(key):
            out[key] = match
    return out


def build_matches(club, league_xg, fotmob_details, opponent_slugs):
    """MatchRow[] + per-season xg match stats."""
    matches = []
    xg_stats = {}  # season -> (pl_matches, matched, xgf, xga)
    uname = club.get("understatName")
    for season in club["seasons"]:
        p = RAW / "clubs" / club["slug"] / season / "schedule.json"
        if not p.exists():
            warn(f"{club['slug']} {season}: no schedule.json")
            continue
        md = load_json(p)["markdown"]
        udata = league_xg.get(season, [])
        opta = opta_results(season)
        n_xg = n_pl = 0
        seen_opta = set()
        for idx, r in schedule_rows(md):
            def g(name):
                i = idx.get(name)
                return r[i] if i is not None and i < len(r) else ""
            date_ = strip_md(g("Date"))[:10]
            if not re.match(r"\d{4}-\d{2}-\d{2}", date_):
                continue
            comp = canon_comp(g("Comp"))
            gfv, gfp = score(g("GF"))
            gav, gap = score(g("GA"))
            row = {
                "season": season, "date": date_,
                "time": strip_md(g("Time")) or None,
                "competition": comp,
                "round": strip_md(g("Round")) or None,
                "venue": strip_md(g("Venue")) or None,
                "result": strip_md(g("Result")) or None,
                "gf": gfv, "ga": gav, "gfPens": gfp, "gaPens": gap,
                "opponent": strip_cc(strip_md(g("Opponent"))) or None,
                "reportUrl": (lambda m: m.group(1) if m else None)(
                    re.search(r"\((https?://[^)]+)\)", g("Match Report"))),
                "matchId": (lambda u: (lambda m: m.group(1) if m else None)(
                    re.search(r"/en/matches/([0-9a-f]{8})/", u or "")))(
                    (lambda m: m.group(1) if m else "")(
                        re.search(r"\((https?://[^)]+)\)", g("Match Report")))),
                "possession": num(g("Poss")),
                "attendance": num(g("Attendance")),
                "captain": strip_md(g("Captain")) or None,
                "formation": strip_md(g("Formation")) or None,
                "oppFormation": strip_md(g("Opp Formation")) or None,
                "referee": strip_md(g("Referee")) or None,
                "notes": strip_md(g("Notes")) or None,
                "xg": None, "xga": None,
            }
            detail = None
            if comp == "Premier League":
                opponent = opponent_slugs.get(row["opponent"])
                sides = ((club["slug"], opponent) if row["venue"] == "Home"
                         else (opponent, club["slug"]))
                verified = opta.get((date_, *sides)) if row["venue"] in ("Home", "Away") else None
                if verified:
                    seen_opta.add((date_, *sides))
                    gf, ga = ((verified["ft"]["home"], verified["ft"]["away"])
                              if row["venue"] == "Home"
                              else (verified["ft"]["away"], verified["ft"]["home"]))
                    row.update({"gf": gf, "ga": ga,
                                "result": "W" if gf > ga else "L" if gf < ga else "D",
                                "scoreSource": "Opta Analyst",
                                "scoreSourceURL": verified.get("sourceURL"),
                                "scoreSourceMatchId": verified.get("matchId")})
                if row["venue"] in ("Home", "Away") and row["gf"] is not None and row["ga"] is not None:
                    detail_key = (season, date_, *sides, row["gf"] if row["venue"] == "Home" else row["ga"],
                                  row["ga"] if row["venue"] == "Home" else row["gf"])
                    detail = fotmob_details.get(detail_key)
                    add_fotmob_detail(row, detail, row["round"])
                n_pl += 1
                hit = xg_for_date(udata, uname, date_, None)
                if hit is None:
                    for dd in (-1, 1):
                        d2 = str(date(*map(int, date_.split("-"))) +
                                 timedelta(days=dd))
                        hit = xg_for_date(udata, uname, date_, d2)
                        if hit:
                            break
                if hit:
                    row["xg"], row["xga"] = hit
                    row["xgSource"] = "Understat"
                    row["xgSourceURL"] = (load_json(RAW / "league" / season / "understat.json")
                                           .get("metadata", {}).get("sourceURL"))
                    n_xg += 1
                elif detail and detail.get("home", {}).get("xg") is not None:
                    row["xg"], row["xga"] = ((detail["home"]["xg"], detail["away"]["xg"])
                                              if row["venue"] == "Home"
                                              else (detail["away"]["xg"], detail["home"]["xg"]))
                    row["xgSource"] = "FotMob"
                    row["xgSourceURL"] = detail.get("metadata", {}).get("sourceURL")
                    n_xg += 1
            matches.append(row)
        # Schedules sometimes omit a completed fixture entirely. Add verified
        # Opta finals so standings and each club's latest/form rows still agree.
        for (result_date, home_slug, away_slug), verified in opta.items():
            if club["slug"] not in (home_slug, away_slug) or (result_date, home_slug, away_slug) in seen_opta:
                continue
            home_side = club["slug"] == home_slug
            h, a = verified["ft"]["home"], verified["ft"]["away"]
            gf, ga = (h, a) if home_side else (a, h)
            opponent = next((c["name"] for c in CLUBS.values()
                             if c["slug"] == (away_slug if home_side else home_slug)),
                            away_slug if home_side else home_slug)
            row = {"season": season, "date": result_date, "time": None,
                   "competition": "Premier League", "round": verified.get("round"),
                   "venue": "Home" if home_side else "Away",
                   "result": "W" if gf > ga else "L" if gf < ga else "D",
                   "gf": gf, "ga": ga, "gfPens": None, "gaPens": None,
                   "opponent": opponent, "reportUrl": None, "matchId": None,
                   "possession": None, "attendance": None, "captain": None,
                   "formation": None, "oppFormation": None, "referee": None,
                   "notes": None, "xg": None, "xga": None,
                   "scoreSource": "Opta Analyst",
                   "scoreSourceURL": verified.get("sourceURL"),
                   "scoreSourceMatchId": verified.get("matchId")}
            detail_key = (season, result_date, home_slug, away_slug, h, a)
            detail = fotmob_details.get(detail_key)
            add_fotmob_detail(row, detail, f'Matchweek {verified.get("round")}')
            if detail and detail.get("home", {}).get("xg") is not None:
                row["xg"], row["xga"] = ((detail["home"]["xg"], detail["away"]["xg"])
                                          if home_side else (detail["away"]["xg"], detail["home"]["xg"]))
                row["xgSource"] = "FotMob"
                row["xgSourceURL"] = detail.get("metadata", {}).get("sourceURL")
                n_xg += 1
            matches.append(row)
            n_pl += 1
        xg_stats[season] = (n_pl, n_xg)
        print(f"  {club['slug']} {season}: PL matches {n_pl}, "
              f"xg-matched {n_xg}")
    return matches, xg_stats


def xg_for_date(udata, uname, want_date, match_date):
    """Find understat row for this club on match_date (or want_date if
    match_date None) — actually tries any date when match_date None."""
    for m in udata:
        if not m.get("isResult"):
            continue
        dt = m["datetime"][:10]
        if match_date and dt != match_date:
            continue
        if not match_date and dt != want_date:
            continue
        if m["h"]["title"] == uname:
            return round(float(m["xG"]["h"]), 2), round(float(m["xG"]["a"]), 2)
        if m["a"]["title"] == uname:
            return round(float(m["xG"]["a"]), 2), round(float(m["xG"]["h"]), 2)
    return None


def load_league_xg(seasons_needed):
    out = {}
    for season in seasons_needed:
        p = RAW / "league" / season / "understat.json"
        if p.exists():
            out[season] = load_json(p).get("dates", [])
    return out


# ---------------------------------------------------------------- seasons
def league_table_row(club, season):
    """PL table row for this club from league table.json (match by squad id)."""
    p = RAW / "league" / season / "table.json"
    if not p.exists():
        return None, None
    d = load_json(p)
    fid = club["fbrefId"]
    squads = {s["id"]: s["name"] for s in d.get("squads", [])}
    disp = squads.get(fid)
    for _h, header, rows in parse_tables(d["markdown"]):
        if not header or header[0] != "Rk":
            continue
        idx = colmap(header)
        for r in rows:
            if len(r) < len(header) or f"/squads/{fid}/" not in r[idx["Squad"]]:
                continue
            return {"idx": idx, "row": r, "squad": disp}, disp
    return None, disp


def history_overlay(season):
    """man-utd only: history.json rows for non-PL comps."""
    p = RAW / "clubs" / "man-utd" / "history.json"
    if not p.exists():
        return {}
    sections = {
        "Domestic Leagues Results", "International Cup Results",
        "Domestic Cup Results", "International Super Cup Results",
        "Domestic Super Cup Results",
    }
    out = {}
    for heading, header, rows in parse_tables(load_json(p)["markdown"]):
        if heading not in sections or not header or header[0] != "Season":
            continue
        idx = colmap(header)
        for r in rows:
            if len(r) < 5 or strip_md(r[idx["Season"]]) != season:
                continue
            comp = canon_comp(r[idx["Comp"]])
            g = lambda n: strip_md(r[idx[n]]) if idx.get(n) is not None and idx[n] < len(r) else ""
            out[comp] = {"rank": g("LgRank") or None,
                         "attendance": num(r[idx["Attendance"]]) if idx.get("Attendance") is not None else None,
                         "topScorer": g("Top Team Scorer") or None,
                         "goalkeeper": g("Goalkeeper") or None,
                         "notes": g("Notes") or None}
    return out


def build_seasons(club, matches, xg_stats, mismatches):
    rows = []
    agg = {}
    for m in matches:
        if m["result"] not in ("W", "D", "L") or m["gf"] is None or m["ga"] is None:
            continue
        a = agg.setdefault((m["season"], m["competition"]),
                           dict(mp=0, w=0, d=0, l=0, gf=0, ga=0, cs=0))
        a["mp"] += 1
        a[m["result"].lower()] += 1
        a["gf"] += int(m["gf"])
        a["ga"] += int(m["ga"])
        a["cs"] += 1 if m["ga"] == 0 else 0
    hist = {s: history_overlay(s) for s in club["seasons"]} \
        if club["slug"] == "man-utd" else {}

    for season in club["seasons"]:
        comps = {c for (s, c) in agg if s == season}
        for comp in sorted(comps, key=lambda c: COMP_ORDER.index(c) if c in COMP_ORDER else 99):
            a = agg[(season, comp)]
            row = {"season": season, "competition": comp, "squad": None,
                   "rank": None, "mp": a["mp"], "w": a["w"], "d": a["d"],
                   "l": a["l"], "gf": a["gf"], "ga": a["ga"],
                   "gd": a["gf"] - a["ga"], "pts": 3 * a["w"] + a["d"],
                   "attendance": None, "topScorer": None, "goalkeeper": None,
                   "notes": None, "cs": a["cs"],
                   "ptsPerMp": round((3 * a["w"] + a["d"]) / a["mp"], 2) if a["mp"] else None,
                   "xg": None, "xga": None, "xgd": None, "sota": None}
            if comp == "Premier League":
                tr, disp = league_table_row(club, season)
                if tr:
                    idx, r = tr["idx"], tr["row"]
                    g = lambda n: strip_md(r[idx[n]]) if idx.get(n) is not None and idx[n] < len(r) else ""
                    row["squad"] = tr["squad"]
                    rk = g("Rk")
                    row["rank"] = ordinal(int(float(rk))) if rk else None
                    row["attendance"] = num(r[idx["Attendance"]]) if idx.get("Attendance") is not None else None
                    row["topScorer"] = g("Top Team Scorer") or None
                    row["goalkeeper"] = g("Goalkeeper") or None
                    row["notes"] = g("Notes") or None
                    tpts = num(r[idx["Pts"]]) if idx.get("Pts") is not None else None
                    if tpts is not None and int(tpts) != row["pts"]:
                        mismatches.append((season, comp, "pts", int(tpts), row["pts"]))
                    tmp = num(r[idx["MP"]]) if idx.get("MP") is not None else None
                    if tmp is not None and int(tmp) != row["mp"]:
                        mismatches.append((season, comp, "mp", int(tmp), row["mp"]))
                n_pl, n_xg = xg_stats.get(season, (0, 0))
                all_plm = [m for m in matches if m["season"] == season
                           and m["competition"] == "Premier League"
                           and m["xg"] is not None and m["xga"] is not None]
                # Season totals and rates must use one model. Understat remains
                # canonical when it has any coverage; FotMob fills an entirely
                # Understat-free season, never a silent partial-season blend.
                provider = ("Understat" if any(m.get("xgSource", "Understat") == "Understat"
                                                for m in all_plm) else
                            "FotMob" if any(m.get("xgSource") == "FotMob" for m in all_plm)
                            else None)
                plm = [m for m in all_plm
                       if (m.get("xgSource", "Understat") == provider)] if provider else []
                if plm:
                    xf = round(sum(m["xg"] for m in plm), 2)
                    xa = round(sum(m["xga"] for m in plm), 2)
                    row["xg"], row["xga"], row["xgd"] = xf, xa, round(xf - xa, 2)
                    row["xgN"], row["xgProvider"] = len(plm), provider
            else:
                h = hist.get(season, {}).get(comp)
                if h:
                    row.update({k: v for k, v in h.items() if v is not None})
            rows.append(row)
        # All Competitions
        comp_rows = [r for r in rows if r["season"] == season]
        if comp_rows:
            mp = sum(r["mp"] for r in comp_rows)
            w = sum(r["w"] for r in comp_rows)
            d = sum(r["d"] for r in comp_rows)
            l = sum(r["l"] for r in comp_rows)
            gf = sum(r["gf"] for r in comp_rows)
            ga = sum(r["ga"] for r in comp_rows)
            pts = 3 * w + d
            csvv = [r["cs"] for r in comp_rows if r["cs"] is not None]
            rows.append({"season": season, "competition": "All Competitions",
                         "squad": None, "rank": None, "mp": mp, "w": w, "d": d,
                         "l": l, "gf": gf, "ga": ga, "gd": gf - ga, "pts": pts,
                         "attendance": None, "topScorer": None,
                         "goalkeeper": None, "notes": None,
                         "cs": sum(csvv) if csvv else None,
                         "ptsPerMp": round(pts / mp, 2) if mp else None,
                         "xg": None, "xga": None, "xgd": None, "sota": None})
    rows.sort(key=lambda r: (r["season"], COMP_ORDER.index(r["competition"])
                             if r["competition"] in COMP_ORDER else 99))
    return rows


# ---------------------------------------------------------------- keepers
def keeper_matchlog(club):
    out = []
    for season in club["seasons"]:
        p = RAW / "clubs" / club["slug"] / season / "keeper.json"
        if not p.exists():
            warn(f"{club['slug']} {season}: no keeper.json")
            continue
        for t in load_json(p).get("tables", []):
            if not t.get("label", "").startswith("For"):
                continue
            cols = t["columns"]
            idx = colmap(cols)
            ga_i = [i for i, c in enumerate(cols) if c == "GA"]
            for r in t["rows"]:
                if len(r) < len(cols):
                    continue
                gfv, gfp = score(r[idx["GF"]])
                gav, gap = score(r[ga_i[0]]) if ga_i else (None, None)
                out.append({
                    "season": season,
                    "date": strip_md(r[idx["Date"]]) or None,
                    "time": strip_md(r[idx.get("Time", 1)]) or None,
                    "comp": canon_comp(r[idx["Comp"]]),
                    "round": strip_md(r[idx.get("Round", 3)]) or None,
                    "venue": strip_md(r[idx.get("Venue", 5)]) or None,
                    "result": strip_md(r[idx["Result"]]) or None,
                    "gf": gfv, "ga": gav, "gfPens": gfp, "gaPens": gap,
                    "opponent": strip_cc(strip_md(r[idx["Opponent"]])) or None,
                    "sota": num(r[idx["SoTA"]]),
                    "saves": num(r[idx["Saves"]]),
                    "savePct": num(r[idx["Save%"]]),
                    "cs": num(r[idx["CS"]]),
                    "pkatt": num(r[idx["PKatt"]]),
                    "pka": num(r[idx["PKA"]]),
                    "pksv": num(r[idx["PKsv"]]),
                    "pkm": num(r[idx["PKm"]]),
                })
    return out


def gk_squad_rows(md, season):
    """Squad goalkeeping markdown -> GkSeasonRow list."""
    out = []
    for _h, header, rows in parse_tables(md):
        if not header or header[0] != "Player":
            continue
        idx = colmap(header)
        sav = [i for i, c in enumerate(header) if c == "Save%"]
        for r in rows:
            if len(r) < 23:
                continue
            g = lambda n: r[idx[n]] if idx.get(n) is not None and idx[n] < len(r) else ""
            out.append({
                "season": season,
                "player": strip_md(g("Player")) or None,
                "nation": strip_md(g("Nation")) or None,
                "age": num(g("Age")), "mp": num(g("MP")),
                "starts": num(g("Starts")), "min": num(g("Min")),
                "nineties": num(g("90s")), "ga": num(g("GA")),
                "ga90": num(g("GA90")), "sota": num(g("SoTA")),
                "saves": num(g("Saves")), "savePct": num(g("Save%")),
                "w": num(g("W")), "d": num(g("D")), "l": num(g("L")),
                "cs": num(g("CS")), "csPct": num(g("CS%")),
                "pkatt": num(g("PKatt")), "pka": num(g("PKA")),
                "pksv": num(g("PKsv")), "pkm": num(g("PKm")),
                "pkSavePct": num(r[sav[-1]]) if sav else None,
            })
    return out


def keeper_squad(club):
    out = []
    for season in club["seasons"]:
        p = RAW / "clubs" / club["slug"] / season / "keeper-squad.json"
        if not p.exists():
            warn(f"{club['slug']} {season}: no keeper-squad.json")
            continue
        out.extend(gk_squad_rows(load_json(p)["markdown"], season))
    return out


def keeper_comps(club):
    """perGkComp: GkSeasonRow + comp from players-comps.json keeper tables."""
    out = []
    for season in club["seasons"]:
        p = RAW / "clubs" / club["slug"] / season / "players-comps.json"
        if not p.exists():
            continue
        for c in load_json(p).get("comps", []):
            rows = gk_squad_rows(c.get("markdown_keeper") or "", season)
            for r in rows:
                r["comp"] = c["name"]
            out.extend(rows)
    return out


def psxg_rows(club):
    """League keeperadv filtered by this club's fbref display name."""
    psxg, per_gk = [], []
    for season in club["seasons"]:
        tp = RAW / "league" / season / "table.json"
        kp = RAW / "league" / season / "keeperadv.json"
        if not kp.exists():
            warn(f"league {season}: no keeperadv.json")
            continue
        disp = None
        if tp.exists():
            for s in load_json(tp).get("squads", []):
                if s["id"] == club["fbrefId"]:
                    disp = s["name"]
        if not disp:
            warn(f"{club['slug']} {season}: no fbref display name")
            continue
        d = load_json(kp)
        for _h, header, rows in parse_tables(d["markdown_squads"]):
            if not header or header[0] != "Squad":
                continue
            for r in rows:
                if len(r) < len(header) or strip_md(r[0]) != disp:
                    continue
                psxg.append({"season": season, "nineties": num(r[2]),
                             "ga": num(r[3]), "pka": num(r[4]),
                             "psxg": num(r[8]), "psxgPerSot": num(r[9]),
                             "psxgPlusMinus": num(r[10]), "psxgPer90": num(r[11]),
                             "opa": num(r[25]), "opaPer90": num(r[26]),
                             "avgDistance": num(r[27])})
        for _h, header, rows in parse_tables(d["markdown_players"]):
            if not header or header[0] != "Rk":
                continue
            for r in rows:
                if len(r) < len(header) or strip_md(r[4]) != disp:
                    continue
                per_gk.append({"season": season,
                               "player": strip_md(r[1]) or None,
                               "nation": strip_md(r[2]) or None,
                               "age": num(r[5]), "nineties": num(r[7]),
                               "ga": num(r[8]), "psxg": num(r[13]),
                               "psxgPerSot": num(r[14]),
                               "psxgPlusMinus": num(r[15])})
    return psxg, per_gk


def build_keepers(club):
    data = {"matchLog": keeper_matchlog(club),
            "perGkSeason": keeper_squad(club),
            "perGkComp": keeper_comps(club)}
    psxg, per_gk = psxg_rows(club)
    if club["slug"] == "man-utd":
        legacy_path = DATA / "man-utd-psxg-legacy.json"
        if legacy_path.exists():
            legacy = load_json(legacy_path)
            legacy_seasons = {s["season"]: s for s in legacy.get("seasons", [])}
            for row in psxg:
                seed = legacy_seasons.get(row["season"])
                if not seed:
                    continue
                row["psxg"] = seed["psxg"]
                row["ga"] = seed["ga"]
                row["pka"] = seed["pka"]
                row["psxgPlusMinus"] = round(
                    seed["psxg"] - (row["ga"] - (row["pka"] or 0)), 1)
                row["psxgSource"] = "legacy"
            for entry in legacy.get("perGk", []):
                per_gk.append(dict(entry))
    data["psxg"], data["psxgPerGk"] = psxg, per_gk
    return data


# ---------------------------------------------------------------- players
def _norm_name(name):
    return (unicodedata.normalize("NFKD", name)
            .encode("ascii", "ignore").decode().lower().strip())


def _is_player_name(name):
    return bool(name) and not re.search(r"\b(squad|total|opponent)\b", name, re.I)


def player_rows(std_md, shoot_md, time_md):
    """standard/shooting/playingTime markdown -> player rows (None if no
    standard table)."""
    std_h, std_r = first_table(std_md or "")
    shoot_h, shoot_r = first_table(shoot_md or "")
    time_h, time_r = first_table(time_md or "")
    if not std_h or std_h[0] != "Player":
        return None
    std_i, shoot_i, time_i = colmap(std_h), colmap(shoot_h), colmap(time_h)

    def cell(row, i):
        return row[i] if row is not None and i is not None and i < len(row) else ""

    def nint(row, i):
        v = num(cell(row, i))
        return None if v is None else int(v)

    shoot_by = {_norm_name(strip_md(r[0])): r for r in shoot_r
                if len(r) >= len(shoot_h) and r[0].strip()}
    time_by = {_norm_name(strip_md(r[0])): r for r in time_r
               if len(r) >= len(time_h) and r[0].strip()}
    players = []
    for r in std_r:
        if len(r) < len(std_h):
            continue
        name = strip_md(r[0])
        pos = strip_md(cell(r, std_i.get("Pos")))
        if not _is_player_name(name) or not pos:
            continue
        age = num(cell(r, std_i.get("Age")))
        shoot = shoot_by.get(_norm_name(name))
        tim = time_by.get(_norm_name(name))
        players.append({
            "player": name,
            "nation": strip_md(cell(r, std_i.get("Nation"))) or None,
            "pos": pos, "age": int(age) if age is not None else None,
            "mp": nint(r, std_i.get("MP")),
            "starts": nint(r, std_i.get("Starts")),
            "min": nint(r, std_i.get("Min")),
            "nineties": num(cell(r, std_i.get("90s"))),
            "gls": nint(r, std_i.get("Gls")),
            "ast": nint(r, std_i.get("Ast")),
            "gPlusA": nint(r, std_i.get("G+A")),
            "gMinusPk": nint(r, std_i.get("G-PK")),
            "pk": nint(r, std_i.get("PK")),
            "pkatt": nint(r, std_i.get("PKatt")),
            "crdY": nint(r, std_i.get("CrdY")),
            "crdR": nint(r, std_i.get("CrdR")),
            "sh": nint(shoot, shoot_i.get("Sh")),
            "sot": nint(shoot, shoot_i.get("SoT")),
            "sotPct": num(cell(shoot, shoot_i.get("SoT%"))),
            "gPerSh": num(cell(shoot, shoot_i.get("G/Sh"))),
            "gPerSot": num(cell(shoot, shoot_i.get("G/SoT"))),
            "minsPerStart": num(cell(tim, time_i.get("Mn/Start"))),
            "ppm": num(cell(tim, time_i.get("PPM"))),
        })
    return players


PLAYER_COMP_NAMES = set()


def build_players(club):
    out = {"seasons": {}, "latest": ""}
    for season in club["seasons"]:
        p = RAW / "clubs" / club["slug"] / season / "players.json"
        if not p.exists():
            warn(f"{club['slug']} {season}: no players.json")
            continue
        raw = load_json(p)
        players = player_rows(raw.get("markdown_standard", ""),
                              raw.get("markdown_shooting", ""),
                              raw.get("markdown_playingTime", ""))
        if players is None:
            warn(f"{club['slug']} {season}: no standard table")
            continue
        entry = {"players": players,
                 "sourceURL": raw.get("metadata", {}).get("sourceURL")}
        pc = RAW / "clubs" / club["slug"] / season / "players-comps.json"
        if pc.exists():
            by_comp = {}
            for c in load_json(pc).get("comps", []):
                PLAYER_COMP_NAMES.add(c["name"])
                rows = player_rows(c.get("markdown_standard"),
                                   c.get("markdown_shooting"),
                                   c.get("markdown_playingTime"))
                if rows is not None:
                    by_comp[c["name"]] = rows
            if by_comp:
                entry["byComp"] = by_comp
        out["seasons"][season] = entry
    if out["seasons"]:
        out["latest"] = sorted(out["seasons"])[-1]
    return out


# fbref prefixes European opponents with a flag alt-text like "es " / "az ".
# Strip a leading lowercase 2-3 letter code only when followed by an
# uppercase/non-ASCII letter ("es Atlético Madrid" -> "Atlético Madrid").
CC_PREFIX = re.compile(r"^([a-z]{2,3}) (?=[A-ZÀ-ɏ])")
STRIPPED_CC = set()


def strip_cc(name):
    if not name:
        return name
    m = CC_PREFIX.match(name)
    if m:
        STRIPPED_CC.add(m.group(1))
        return name[m.end():]
    return name


# ---------------------------------------------------------------- attack/matchlogs/squad
def build_matchlogs(club):
    seasons = {}
    for season in club["seasons"]:
        types = {}
        for typ in ("shooting", "keeper", "misc"):
            p = RAW / "clubs" / club["slug"] / season / f"{typ}.json"
            if not p.exists():
                warn(f"{club['slug']} {season}: no {typ}.json")
                continue
            sides = {}
            for t in load_json(p).get("tables", []):
                lab = t.get("label", "")
                side = "for" if lab.startswith("For") else \
                    "against" if lab.startswith("Against") else None
                if side:
                    cols, rows = t["columns"], t["rows"]
                    if "Opponent" in cols:
                        oi = cols.index("Opponent")
                        rows = [
                            [strip_cc(c) if i == oi else c
                             for i, c in enumerate(r)]
                            for r in rows
                        ]
                    sides[side] = {"columns": cols, "rows": rows}
            types[typ] = sides
        seasons[season] = types
        write_json(PUBLIC / club["slug"] / f"matchlogs-{season}.json", types)
    return seasons


def build_team_stats(matchlog_seasons):
    """{season: {rawComp: TeamCompRow}} — per-competition team stats.

    Each matchlog table's rows are grouped by their own raw Comp cell
    (e.g. "Premier League", "Champions Lg"); the client canonicalizes.
    No row joins across tables.
    """
    def s(vals):
        vals = [v for v in vals if v is not None]
        return round(sum(vals), 2) if vals else None

    def groups(table):
        """comp -> row list for one matchlog table."""
        out = {}
        if not table:
            return None, out
        cols = table["columns"]
        ci = cols.index("Comp") if "Comp" in cols else -1
        for r in table["rows"]:
            comp = strip_md(r[ci]) if 0 <= ci < len(r) else ""
            out.setdefault(comp, []).append(r)
        return cols, out

    out = {}
    for season, types in matchlog_seasons.items():
        sf_cols, sh_for = groups(types.get("shooting", {}).get("for"))
        sa_cols, sh_ag = groups(types.get("shooting", {}).get("against"))
        kf_cols, kp_for = groups(types.get("keeper", {}).get("for"))
        if not (sh_for or sh_ag or kp_for):
            continue

        def col(rows, cols, name):
            i = cols.index(name) if cols and name in cols else None
            return [num(r[i]) if i is not None and i < len(r) else None
                    for r in rows]

        def n_nonnull(vals):
            return sum(1 for v in vals if v is not None)

        ga_i = sf_cols.index("GA") if sf_cols and "GA" in sf_cols else None
        season_out = {}
        for comp in set(sh_for) | set(sh_ag) | set(kp_for):
            fr = sh_for.get(comp, [])
            ar = sh_ag.get(comp, [])
            kr = kp_for.get(comp, [])
            ga = [score(r[ga_i])[0] if ga_i is not None and ga_i < len(r)
                  else None for r in fr]
            sh = col(fr, sf_cols, "Sh")
            sha = col(ar, sa_cols, "Sh")
            sota = col(kr, kf_cols, "SoTA")
            season_out[comp] = {
                "mp": max(len(fr), len(ar), len(kr)),
                "gls": s(col(fr, sf_cols, "Gls")),
                "ga": s(ga),
                "sh": s(sh),
                "sot": s(col(fr, sf_cols, "SoT")),
                "pk": s(col(fr, sf_cols, "PK")),
                "pkatt": s(col(fr, sf_cols, "PKatt")),
                "shN": n_nonnull(sh),
                "shA": s(sha),
                "shAN": n_nonnull(sha),
                "sota": s(sota),
                "saves": s(col(kr, kf_cols, "Saves")),
                "cs": s(col(kr, kf_cols, "CS")),
                "kN": n_nonnull(sota),
            }
        out[season] = season_out
    return out


def _to_squad_player(p):
    pos = {"K": "G"}.get(p.get("pos") or "", p.get("pos"))
    detail = p.get("posDetail")
    sub = detail if detail and len(detail) <= 3 else None
    exp = p.get("expires")
    m = re.search(r"((?:19|20)\d{2})", exp or "")
    status = p.get("status")
    return {"name": p.get("name"), "pos": pos, "subPos": sub,
            "age": p.get("age"), "status": status,
            "country": p.get("country"), "weeklyGross": p.get("weeklyGross"),
            "yearlyGross": p.get("yearlyGross"), "bonusYearly": p.get("bonusYearly"),
            "weeklyNet": None, "yearlyNet": None, "signed": p.get("signed"),
            "expires": m.group(1) if m else None,
            "grossRemaining": p.get("grossRemaining"),
            "onLoan": status == "Loan"}


def build_squad(club):
    if club["slug"] == "man-utd":
        src = DATA / "man-utd-squad.json"
        return load_json(src) if src.exists() else \
            {"updated": None, "players": [], "seasons": {}}
    base = f"https://www.capology.com/club/{club.get('capologySlug')}/salaries"
    seasons = {}
    for season in club["seasons"]:
        p = RAW / "clubs" / club["slug"] / season / "capology.json"
        if not p.exists():
            continue
        raw = load_json(p)
        if "json" in raw and "markdown" not in raw:
            j = raw["json"]
            players = [_to_squad_player(x) for x in j.get("players", [])]
            seasons[season] = {"summary": {
                "grossWeekly": j.get("grossWeekly"),
                "grossYearly": j.get("grossYearly"),
                "grossTotalYearly": j.get("grossTotalYearly"),
                "avgTotalYearly": None, "players": len(players),
                "withSalary": len(players)}, "players": players}
            continue
        parsed = parse_season(raw.get("markdown", ""))
        seasons[season] = {"summary": parsed["summary"],
                           "players": [_to_squad_player(x)
                                       for x in parsed["players"]]}
    if not seasons:
        return {"updated": None, "players": [], "seasons": {}}
    latest = sorted(seasons)[-1]
    return {"updated": latest, "source": base + "/",
            "players": seasons[latest]["players"], "seasons": seasons}


# ---------------------------------------------------------------- sota for PL row
def pl_sota(club, season):
    p = RAW / "clubs" / club["slug"] / season / "keeper.json"
    if not p.exists():
        return None
    tot = 0.0
    n = 0
    for t in load_json(p).get("tables", []):
        if not t.get("label", "").startswith("For"):
            continue
        idx = colmap(t["columns"])
        for r in t["rows"]:
            if len(r) < len(t["columns"]):
                continue
            if canon_comp(r[idx["Comp"]]) != "Premier League":
                continue
            v = num(r[idx["SoTA"]])
            if v is not None:
                tot += v
                n += 1
    return tot if n else None


# ---------------------------------------------------------------- league.json
def league_rows(all_club_matches):
    """season -> sorted PL table per club."""
    out = {}
    for slug, (club, matches) in all_club_matches.items():
        for season in club["seasons"]:
            pl = [m for m in matches if m["season"] == season
                  and m["competition"] == "Premier League"
                  and m["result"] in ("W", "D", "L")]
            if not pl:
                continue
            w = sum(1 for m in pl if m["result"] == "W")
            d = sum(1 for m in pl if m["result"] == "D")
            l = sum(1 for m in pl if m["result"] == "L")
            gf = sum(m["gf"] for m in pl)
            ga = sum(m["ga"] for m in pl)
            xg = [m["xg"] for m in pl if m["xg"] is not None]
            xga = [m["xga"] for m in pl if m["xga"] is not None]
            cs = sum(1 for m in pl if m["ga"] == 0)
            out.setdefault(season, {})[slug] = {
                "slug": slug, "name": club["name"], "color": club["color"],
                "mp": len(pl), "w": w, "d": d, "l": l, "gf": gf, "ga": ga,
                "gd": gf - ga, "pts": 3 * w + d,
                "xg": round(sum(xg), 2) if xg else None,
                "xga": round(sum(xga), 2) if xga else None,
                "xgd": round(sum(xg) - sum(xga), 2) if xg and xga else None,
                "cs": cs, "rank": None}
    # rank from league table.json where available; in-progress season uses
    # matchlog aggregates (table.json may be stale relative to schedules)
    in_prog = max((s for s, cd in out.items()
                   if any(r["mp"] < 38 for r in cd.values())), default=None)
    for season, clubs_d in out.items():
        tp = RAW / "league" / season / "table.json"
        order = []
        if season == in_prog:
            order = sorted(clubs_d, key=lambda s: (
                -clubs_d[s]["pts"], -clubs_d[s]["gd"],
                -clubs_d[s]["gf"], clubs_d[s]["name"]))
        elif tp.exists():
            d = load_json(tp)
            fid2slug = {c["fbrefId"]: c["slug"] for c in CLUBS.values()}
            for _h, header, rows in parse_tables(d["markdown"]):
                if not header or header[0] != "Rk":
                    continue
                idx = colmap(header)
                if idx.get("Squad") is None:
                    continue
                for r in rows:
                    if len(r) <= idx["Squad"]:
                        continue
                    m = re.search(r"/squads/([0-9a-f]+)/", r[idx["Squad"]])
                    if (m and fid2slug.get(m.group(1)) in clubs_d
                            and fid2slug[m.group(1)] not in order):
                        order.append(fid2slug[m.group(1)])
        for rank, slug in enumerate(order, 1):
            clubs_d[slug]["rank"] = rank
        rest = sorted((s for s in clubs_d if clubs_d[s]["rank"] is None),
                      key=lambda s: (-clubs_d[s]["pts"], -clubs_d[s]["gd"]))
        for rank, slug in enumerate(rest, len(order) + 1):
            clubs_d[slug]["rank"] = rank
        out[season] = sorted(clubs_d.values(), key=lambda r: r["rank"])
    return out


# ---------------------------------------------------------------- brand colors
LIGHT_SURFACE = "#ffffff"   # globals.css light --surface
DARK_SURFACE = "#181314"    # globals.css dark --surface


def _hex2rgb(h):
    h = h.lstrip("#")
    return tuple(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))


def _rgb2hex(rgb):
    return "#{:02x}{:02x}{:02x}".format(
        *[max(0, min(255, round(c * 255))) for c in rgb])


def _lum(rgb):
    def f(c):
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    r, g, b = rgb
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)


def _contrast(a, b):
    la, lb = _lum(a), _lum(b)
    lo, hi = min(la, lb), max(la, lb)
    return (hi + 0.05) / (lo + 0.05)


def _blend(c1, c2, t):
    return tuple(a + (b - a) * t for a, b in zip(c1, c2))


def brand_colors(color):
    """brandLight: darken until >=3:1 vs light surface.
    brandDark: lighten until >=3:1 vs dark surface."""
    base = _hex2rgb(color)
    light_s, dark_s = _hex2rgb(LIGHT_SURFACE), _hex2rgb(DARK_SURFACE)
    bl, bd = base, base
    if _contrast(bl, light_s) < 3.0:
        for i in range(1, 21):
            bl = _blend(base, (0, 0, 0), i / 20)
            if _contrast(bl, light_s) >= 3.0:
                break
    if _contrast(bd, dark_s) < 3.0:
        for i in range(1, 21):
            bd = _blend(base, (1, 1, 1), i / 20)
            if _contrast(bd, dark_s) >= 3.0:
                break
    return _rgb2hex(bl), _rgb2hex(bd)


def short_name(club):
    """fbref display name from the club's latest league table season."""
    for season in reversed(club["seasons"]):
        tp = RAW / "league" / season / "table.json"
        if not tp.exists():
            continue
        for s in load_json(tp).get("squads", []):
            if s["id"] == club["fbrefId"]:
                return s["name"]
    return club["name"]


# ---------------------------------------------------------------- main
CLUBS = {}


def _opponent_map(clubs):
    """display name -> slug: club names, understatNames, fbref squad names."""
    m = {}
    for c in clubs.values():
        m[c["name"]] = c["slug"]
        if c.get("understatName"):
            m[c["understatName"]] = c["slug"]
    for season_dir in (RAW / "league").iterdir():
        tp = season_dir / "table.json"
        if not tp.exists():
            continue
        fid2slug = {c["fbrefId"]: c["slug"] for c in clubs.values()}
        for s in load_json(tp).get("squads", []):
            if s["id"] in fid2slug:
                m[s["name"]] = fid2slug[s["id"]]
    return m


def _table_notes_zones(season, clubs):
    """zones from league table.json Notes column (completed seasons)."""
    tp = RAW / "league" / season / "table.json"
    zones = {}
    if not tp.exists():
        return zones
    fid2slug = {c["fbrefId"]: c["slug"] for c in clubs.values()}
    md = load_json(tp)["markdown"]
    for line in md.split("\n"):
        if "/squads/" not in line or "|" not in line:
            continue
        sm = re.search(r"/squads/([0-9a-f]+)/", line)
        slug = fid2slug.get(sm.group(1)) if sm else None
        if not slug or slug in zones:
            continue
        tail = line.rsplit("|", 2)[-2] if line.count("|") > 2 else line
        if "Relegat" in tail:
            zones[slug] = "rel"
        elif "Champions League" in tail:
            zones[slug] = "cl"
        elif "Europa League" in tail:
            zones[slug] = "el"
        elif "Conference League" in tail:
            zones[slug] = "ecl"
    return zones


def _understat_name2slug(clubs):
    """understat team title -> slug (re-uses club name / understatName)."""
    m = {}
    for c in clubs.values():
        if c.get("understatName"):
            m[c["understatName"]] = c["slug"]
        m[c["name"]] = c["slug"]
    return m


def _understat_season(season, clubs, name2slug=None):
    """per-club {mp,xg,xga,xpts,ptsSide} from league understat.json."""
    up = RAW / "league" / season / "understat.json"
    out = {}
    if not up.exists():
        return out
    if name2slug is None:
        name2slug = _understat_name2slug(clubs)
    # fbref-ish names understat uses ("Manchester United", "Tottenham")
    for m in load_json(up)["dates"]:
        if not m.get("isResult"):
            continue
        for side, mine, opp, fkey in (
                ("h", "h", "a", "w"), ("a", "a", "h", "l")):
            slug = name2slug.get(m[side]["title"])
            if not slug:
                continue
            e = out.setdefault(slug, {"mp": 0, "xg": 0.0, "xga": 0.0,
                                      "xpts": 0.0})
            e["mp"] += 1
            e["xg"] += float(m["xG"][mine])
            e["xga"] += float(m["xG"][opp])
            f = m.get("forecast") or {}
            e["xpts"] += 3 * float(f.get(fkey, 0)) + float(f.get("d", 0))
    return out


def _understat_match_map(season, name2slug):
    """{(date, home_slug, away_slug): {xgH,xgA,xptsH,xptsA}}."""
    up = RAW / "league" / season / "understat.json"
    out = {}
    if not up.exists():
        return out
    for m in load_json(up)["dates"]:
        if not m.get("isResult"):
            continue
        h = name2slug.get(m["h"]["title"])
        a = name2slug.get(m["a"]["title"])
        if not h or not a:
            continue
        f = m.get("forecast") or {}
        xg_h = float(m["xG"]["h"])
        xg_a = float(m["xG"]["a"])
        xpts_h = 3 * float(f.get("w", 0)) + float(f.get("d", 0))
        xpts_a = 3 * float(f.get("l", 0)) + float(f.get("d", 0))
        out[(m["datetime"][:10], h, a)] = {
            "xgH": xg_h, "xgA": xg_a,
            "xptsH": xpts_h, "xptsA": xpts_a}
    return out


def load_fotmob_details():
    details = {}
    for path in sorted((RAW / "fotmob-matches").glob("*/*.json")):
        detail = load_json(path)
        home, away = detail["home"], detail["away"]
        key = (detail["season"], detail["date"], home["slug"], away["slug"], home["score"], away["score"])
        if key in details:
            raise ValueError(f"Duplicate FotMob detail for {key}")
        details[key] = detail
    return details


def add_fotmob_detail(row, detail, round_name):
    if not detail or detail["round"] != round_name:
        return
    row["time"] = detail["kickoff"]
    # Keep the FBref report ID for report provenance, and publish the richer
    # FotMob detail ID alongside it even when both sources have a match row.
    row["detailId"] = f"fotmob-{detail['metadata']['fotmobMatchId']}"
    row["detailSource"] = "FotMob"
    row["detailSourceURL"] = detail["metadata"].get("sourceURL")


def _fixture_weeks(season, clubs, name2slug, fotmob_details):
    """{wk: [LeagueRoundMatch]} from league fixtures.json markdown."""
    fp = RAW / "league" / season / "fixtures.json"
    if not fp.exists():
        return {}
    # FBref's fixtures page can remain scoreless after a match has finished.
    # The durable independent Opta snapshot survives later FBref refreshes.
    opta = opta_results(season)
    weeks = {}
    fid2slug = {c["fbrefId"]: c["slug"] for c in clubs.values()}
    for _h, header, rows in parse_tables(load_json(fp)["markdown"]):
        if not header or header[0] != "Wk":
            continue
        idx = colmap(header)
        for r in rows:
            wk = r[idx.get("Wk", 0)] if len(r) > idx.get("Wk", 0) else ""
            if not wk or not wk.strip().isdigit():
                continue
            def squad_slug(cell):
                m = re.search(r"/squads/([0-9a-f]+)/", cell or "")
                if m:
                    return fid2slug.get(m.group(1))
                txt = re.sub(r"[\[\]\(\)\*]", "", cell or "")
                return name2slug.get(txt.strip())
            home = squad_slug(r[idx["Home"]]) if "Home" in idx else None
            away = squad_slug(r[idx["Away"]]) if "Away" in idx else None
            score = strip_md(r[idx["Score"]]) if "Score" in idx else ""
            date = strip_md(r[idx["Date"]]) if "Date" in idx else ""
            rep = r[idx["Match Report"]] if "Match Report" in idx and \
                idx["Match Report"] < len(r) else ""
            notes = r[idx["Notes"]] if "Notes" in idx and \
                idx["Notes"] < len(r) else ""
            mid_m = re.search(r"/en/matches/([0-9a-f]{8})", rep or "")
            h2h_m = re.search(r"\((https://fbref\.com/en/stathead/matchup/[^)\s]+)",
                              f"{rep or ''} {notes or ''}")
            cell = lambda name: (strip_md(r[idx[name]])
                                 if name in idx and idx[name] < len(r) else "")
            wk_int = int(wk.strip())
            fixture = {
                "date": date,
                "time": strip_md(r[idx["Time"]]) if "Time" in idx else "",
                "home": home, "away": away,
                "score": score if score and score != "—" else None,
                "matchId": mid_m.group(1) if mid_m else None,
                "stadium": cell("Venue") or None,
                "referee": cell("Referee") or None,
                "h2h": h2h_m.group(1) if h2h_m else None}
            result = opta.get((date, home, away))
            if result:
                fixture["score"] = f'{result["ft"]["home"]}–{result["ft"]["away"]}'
                fixture["scoreSource"] = "Opta Analyst"
                fixture["scoreSourceURL"] = result.get("sourceURL")
                fixture["scoreSourceMatchId"] = result.get("matchId")
            score_match = re.fullmatch(r"(\d+)\s*[–-]\s*(\d+)", fixture["score"] or "")
            if score_match:
                key = (season, date, home, away, *map(int, score_match.groups()))
                add_fotmob_detail(fixture, fotmob_details.get(key), f"Matchweek {wk_int}")
            weeks.setdefault(wk_int, []).append(fixture)
    return weeks


def _rounds(weeks):
    """latest completed MW + next MW from league fixtures.json markdown."""
    if not weeks:
        return {}
    played_wk = [w for w, ms in weeks.items() if all(m["score"] for m in ms)]
    last = max(played_wk) if played_wk else None
    nxt = min((w for w in weeks if last is None or w > last), default=None)
    return {
        "last": {"wk": last, "matches": weeks[last]} if last else None,
        "next": {"wk": nxt, "matches": weeks[nxt]} if nxt else None}


def league_season_files(all_club_matches, league, clubs, name2slug, fotmob_details, seasons_filter=None):
    """public/data/league/{season}.json — home page summary payload."""
    us_name2slug = _understat_name2slug(clubs)
    for season, rows in league.items():
        if seasons_filter and season not in seasons_filter:
            continue
        clubs_s = {r["slug"] for r in rows}
        views = {"all": [dict(r) for r in rows], "home": [], "away": [],
                 "last5": [], "xg": []}
        form, nxt = {}, {}
        for slug in clubs_s:
            pl = [m for m in all_club_matches[slug][1]
                  if m["season"] == season
                  and m["competition"] == "Premier League"]
            played = [m for m in pl if m["result"] in ("W", "D", "L")]
            unplayed = sorted(
                (m for m in pl if m["result"] not in ("W", "D", "L")),
                key=lambda m: m["date"])

            def agg(ms):
                w = sum(1 for m in ms if m["result"] == "W")
                d = sum(1 for m in ms if m["result"] == "D")
                l = sum(1 for m in ms if m["result"] == "L")
                gf = sum(m["gf"] for m in ms)
                ga = sum(m["ga"] for m in ms)
                return {"slug": slug, "rank": None, "mp": len(ms),
                        "w": w, "d": d, "l": l, "gf": gf, "ga": ga,
                        "gd": gf - ga, "pts": 3 * w + d}
            views["home"].append(
                agg([m for m in played if m["venue"] == "Home"]))
            views["away"].append(
                agg([m for m in played if m["venue"] == "Away"]))
            last5 = sorted(played, key=lambda m: m["date"])[-5:]
            views["last5"].append(agg(last5))
            form[slug] = [{
                "result": m["result"], "gf": m["gf"], "ga": m["ga"],
                "opponent": name2slug.get(m["opponent"], m["opponent"]),
                "venue": "H" if m["venue"] == "Home" else "A",
                "date": m["date"]} for m in last5]
            if unplayed:
                m = unplayed[0]
                nxt[slug] = {
                    "opponent": name2slug.get(m["opponent"], m["opponent"]),
                    "venue": "H" if m["venue"] == "Home" else "A",
                    "date": m["date"]}
        key = lambda v: (-v["pts"], -v["gd"], -v["gf"], v["slug"])
        for view in ("home", "away", "last5"):
            views[view].sort(key=key)
            for i, v in enumerate(views[view], 1):
                v["rank"] = i
        # xg view
        xg_d = _understat_season(season, clubs, us_name2slug)
        pts_of = {r["slug"]: r["pts"] for r in rows}
        for slug, e in xg_d.items():
            if slug not in clubs_s:
                continue
            xpts = round(e["xpts"], 2)
            views["xg"].append({
                "slug": slug, "rank": None, "mp": e["mp"],
                "xg": round(e["xg"], 2), "xga": round(e["xga"], 2),
                "xgd": round(e["xg"] - e["xga"], 2), "xpts": xpts,
                "pts": pts_of.get(slug),
                "ptsMinusXpts": (round(pts_of[slug] - xpts, 2)
                                 if slug in pts_of else None)})
        views["xg"].sort(key=lambda v: (-v["xpts"], v["slug"]))
        for i, v in enumerate(views["xg"], 1):
            v["rank"] = i
        # zones
        completed = all(r["mp"] >= 38 for r in rows)
        zones_projected = not completed
        if completed:
            zones = {s: _table_notes_zones(season, clubs).get(s)
                     for s in clubs_s}
        else:
            zones = {r["slug"]: ("cl" if r["rank"] <= 4 else
                                 "el" if r["rank"] == 5 else
                                 "rel" if r["rank"] >= 18 else None)
                     for r in rows}
        # summary
        def best(fn, vals=rows):
            r = max(vals, key=fn)
            return {"slug": r["slug"], "value": fn(r)}
        xg_of = {v["slug"]: v for v in views["xg"]}
        over = max(rows,
                   key=lambda r: r["gf"] - (xg_of.get(r["slug"], {})
                                            .get("xg") or r["gf"]))
        under = min(rows,
                    key=lambda r: r["gf"] - (xg_of.get(r["slug"], {})
                                             .get("xg") or r["gf"]))
        top_scorer = None
        for slug in clubs_s:
            pj = BUILT / slug / "players.json"
            if not pj.exists():
                continue
            ps = (load_json(pj).get("seasons", {})
                  .get(season, {}).get("players", []))
            for p in ps:
                g = p.get("gls")
                if (g is not None and (top_scorer is None
                                       or g > top_scorer["goals"])):
                    top_scorer = {"slug": slug, "player": p.get("player"),
                                  "goals": g}
        summary = {
            "leader": best(lambda r: r["pts"]),
            "bestAttack": best(lambda r: r["gf"]),
            "bestDefence": min(rows, key=lambda r: r["ga"]) and {
                "slug": min(rows, key=lambda r: r["ga"])["slug"],
                "value": min(rows, key=lambda r: r["ga"])["ga"]},
            "mostXg": ({"slug": views["xg"][0]["slug"],
                        "value": views["xg"][0]["xg"]}
                       if views["xg"] else None),
            "overPerformer": {"slug": over["slug"],
                              "value": round(
                                  over["gf"] - (xg_of.get(over["slug"], {})
                                                .get("xg") or over["gf"]), 2)},
            "underPerformer": {"slug": under["slug"],
                               "value": round(
                                   under["gf"] - (xg_of.get(under["slug"], {})
                                                  .get("xg") or under["gf"]),
                                   2)},
            "topScorer": top_scorer}
        fixture_weeks = _fixture_weeks(season, clubs, name2slug, fotmob_details)
        write_json(PUBLIC / "league" / f"{season}.json", {
            "season": season, "views": views, "form": form, "next": nxt,
            "zones": zones, "zonesProjected": zones_projected,
            "summary": summary,
            "rounds": _rounds(fixture_weeks)})

        # matchweek time-slider snapshots
        max_wk = 0
        club_pl = {}
        for slug in clubs_s:
            pl = [m for m in all_club_matches[slug][1]
                  if m["season"] == season
                  and m["competition"] == "Premier League"]
            wms = []
            for m in pl:
                if m.get("round"):
                    mm = re.search(r"Matchweek (\d+)", m["round"])
                    if mm:
                        wk = int(mm.group(1))
                        if m["result"] in ("W", "D", "L"):
                            wms.append((wk, m))
                            if wk > max_wk:
                                max_wk = wk
            wms.sort(key=lambda x: x[1]["date"])
            club_pl[slug] = wms

        if max_wk > 0:
            match_xg = _understat_match_map(season, us_name2slug)
            mw_weeks = []

            def _agg(slug, ms):
                w = sum(1 for m in ms if m["result"] == "W")
                d = sum(1 for m in ms if m["result"] == "D")
                l = sum(1 for m in ms if m["result"] == "L")
                gf = sum(m["gf"] for m in ms)
                ga = sum(m["ga"] for m in ms)
                return {"slug": slug, "rank": None, "mp": len(ms),
                        "w": w, "d": d, "l": l, "gf": gf, "ga": ga,
                        "gd": gf - ga, "pts": 3 * w + d}

            for w in range(1, max_wk + 1):
                wviews = {"all": [], "home": [], "away": [], "last5": [],
                          "xg": []}
                wform = {}
                pts_of_w = {}
                for slug in clubs_s:
                    wms = club_pl.get(slug, [])
                    cumulative = [m for wk, m in wms if wk <= w]
                    home_ms = [m for m in cumulative if m["venue"] == "Home"]
                    away_ms = [m for m in cumulative if m["venue"] == "Away"]
                    last5 = cumulative[-5:]
                    wviews["all"].append(_agg(slug, cumulative))
                    wviews["home"].append(_agg(slug, home_ms))
                    wviews["away"].append(_agg(slug, away_ms))
                    wviews["last5"].append(_agg(slug, last5))
                    wform[slug] = [{
                        "result": m["result"], "gf": m["gf"], "ga": m["ga"],
                        "opponent": name2slug.get(m["opponent"],
                                                  m["opponent"]),
                        "venue": "H" if m["venue"] == "Home" else "A",
                        "date": m["date"]} for m in last5]
                    pts_of_w[slug] = _agg(slug, cumulative)["pts"]
                key = lambda v: (-v["pts"], -v["gd"], -v["gf"], v["slug"])
                for view in ("all", "home", "away", "last5"):
                    wviews[view].sort(key=key)
                    for i, v in enumerate(wviews[view], 1):
                        v["rank"] = i
                # xg view
                for slug in clubs_s:
                    xg_sum = 0.0
                    xga_sum = 0.0
                    xpts_sum = 0.0
                    n = 0
                    for wk, m in club_pl.get(slug, []):
                        if wk > w:
                            continue
                        if m["xg"] is None:
                            continue
                        opp = name2slug.get(m["opponent"], m["opponent"])
                        home = slug if m["venue"] == "Home" else opp
                        away = opp if m["venue"] == "Home" else slug
                        hit = match_xg.get((m["date"], home, away))
                        if not hit:
                            continue
                        xg_sum += m["xg"]
                        xga_sum += m["xga"]
                        xpts_sum += (hit["xptsH"] if m["venue"] == "Home"
                                     else hit["xptsA"])
                        n += 1
                    if n == 0:
                        continue
                    xpts = round(xpts_sum, 2)
                    wviews["xg"].append({
                        "slug": slug, "rank": None, "mp": n,
                        "xg": round(xg_sum, 2), "xga": round(xga_sum, 2),
                        "xgd": round(xg_sum - xga_sum, 2), "xpts": xpts,
                        "pts": pts_of_w.get(slug),
                        "ptsMinusXpts": (round(pts_of_w[slug] - xpts, 2)
                                         if slug in pts_of_w else None)})
                wviews["xg"].sort(key=lambda v: (-v["xpts"], v["slug"]))
                for i, v in enumerate(wviews["xg"], 1):
                    v["rank"] = i
                zones = {r["slug"]: ("cl" if r["rank"] <= 4 else
                                     "el" if r["rank"] == 5 else
                                     "rel" if r["rank"] >= 18 else None)
                         for r in wviews["all"]}
                mw_weeks.append({"wk": w, "views": wviews, "form": wform,
                                 "zones": zones,
                                 "matches": fixture_weeks.get(w, [])})
            write_json(PUBLIC / "league-mw" / f"{season}.json",
                       {"season": season, "weeks": mw_weeks})


def keepers_by_season(keepers):
    """Split KeepersData into per-season payloads for lazy loading."""
    seasons = sorted({r["season"] for r in keepers.get("matchLog", [])})
    out = {}
    for s in seasons:
        out[s] = {
            "matchLog": [r for r in keepers["matchLog"] if r["season"] == s],
            "perGkSeason": [r for r in keepers.get("perGkSeason", [])
                            if r["season"] == s],
            "psxg": [r for r in keepers.get("psxg", []) if r["season"] == s],
            "psxgPerGk": [r for r in keepers.get("psxgPerGk", [])
                          if r["season"] == s],
            "perGkComp": [r for r in keepers.get("perGkComp", [])
                          if r["season"] == s],
        }
    return out


def build_club(club, league_xg, fotmob_details, opponent_slugs):
    slug = club["slug"]
    print(f"== {slug} ({len(club['seasons'])} seasons)")
    matches, xg_stats = build_matches(club, league_xg, fotmob_details, opponent_slugs)
    mismatches = []
    seasons = build_seasons(club, matches, xg_stats, mismatches)
    for r in seasons:
        if r["competition"] == "Premier League":
            r["sota"] = pl_sota(club, r["season"])
    keepers = build_keepers(club)
    players = build_players(club)
    ml_seasons = build_matchlogs(club)
    teamstats = build_team_stats(ml_seasons)
    squad = build_squad(club)
    out = BUILT / slug
    write_json(out / "matches.json", matches)
    write_json(out / "seasons.json", seasons)
    write_json(out / "keepers.json", keepers)
    write_json(out / "players.json", players)
    write_json(out / "teamstats.json", teamstats)
    write_json(out / "squad.json", squad)
    # per-season public files for lazy loading (squad/keepers/players)
    for s, rows in keepers_by_season(keepers).items():
        write_json(PUBLIC / slug / f"keepers-{s}.json", rows)
    for s, ss in (squad.get("seasons") or {}).items():
        write_json(PUBLIC / slug / f"squad-{s}.json", ss)
    for s, ps in (players.get("seasons") or {}).items():
        write_json(PUBLIC / slug / f"players-{s}.json", ps)
    if mismatches:
        print("  matchlog-vs-table mismatches:", *mismatches, sep="\n   ")
    return matches


def main():
    global CLUBS
    import argparse
    ap = argparse.ArgumentParser()
    ap.add_argument("--club", help="Rebuild a single club slug")
    ap.add_argument("--clubs", help="Rebuild comma-separated club slugs (e.g. arsenal,chelsea)")
    ap.add_argument("--season", help="Incremental mode: rebuild only this season's league/match/compare files (and its 20 clubs unless --club/--clubs is set)")
    args = ap.parse_args()
    CLUBS = load_clubs()
    opponent_slugs = _opponent_map(CLUBS)
    fotmob_details = load_fotmob_details()
    if args.club:
        targets = [CLUBS[args.club]]
    elif args.clubs:
        slugs = [s.strip() for s in args.clubs.split(",") if s.strip()]
        targets = [CLUBS[s] for s in slugs]
    elif args.season:
        targets = [c for c in CLUBS.values() if args.season in c["seasons"]]
    else:
        targets = list(CLUBS.values())
    needed = {s for c in targets for s in c["seasons"]}
    league_xg = load_league_xg(needed)
    all_matches = {}
    for club in targets:
        all_matches[club["slug"]] = (club, build_club(club, league_xg, fotmob_details, opponent_slugs))
    # league.json across all clubs that have built matches
    lm = {}
    for slug, c in CLUBS.items():
        if slug in all_matches:
            lm[slug] = all_matches[slug]
        elif (BUILT / slug / "matches.json").exists():
            lm[slug] = (c, load_json(BUILT / slug / "matches.json"))
    league = league_rows(lm)
    write_json(BUILT / "league.json", {"seasons": league})
    seasons_filter = {args.season} if args.season else None
    league_season_files(lm, league, CLUBS, opponent_slugs, fotmob_details, seasons_filter=seasons_filter)
    # in-progress season: sync each club's seasons.json PL rank with the
    # aggregate-derived league rank (table.json may be stale)
    in_prog = max((s for s, rows in league.items()
                   if any(r["mp"] < 38 for r in rows)), default=None)
    if in_prog:
        rank_of = {r["slug"]: r["rank"] for r in league[in_prog]}
        for slug, rk in rank_of.items():
            sp = BUILT / slug / "seasons.json"
            if not sp.exists():
                continue
            srows = load_json(sp)
            changed = False
            for r in srows:
                if (r["season"] == in_prog
                        and r["competition"] == "Premier League"):
                    r["rank"] = ordinal(rk)
                    changed = True
            if changed:
                write_json(sp, srows)
    index = []
    for slug, c in CLUBS.items():
        sp = BUILT / slug / "seasons.json"
        built = sorted({r["season"] for r in load_json(sp)}) if sp.exists() else []
        if built:
            bl, bd = brand_colors(c["color"])
            index.append({"slug": slug, "name": c["name"],
                          "color": c["color"], "seasons": built,
                          "latest": built[-1],
                          "shortName": short_name(c),
                          "nameTh": c.get("nameTh"),
                          "logo": f"/logos/{slug}.png",
                          "brandLight": bl, "brandDark": bd})
    write_json(BUILT / "index.json", index, compact=False)
    mgr = DATA / "managers.json"
    if mgr.exists():
        write_json(BUILT / "managers.json", load_json(mgr), compact=False)
    build_match_files(lm, CLUBS, season_filter=args.season)
    build_fotmob_files(lm, CLUBS, fotmob_details, season_filter=args.season)
    build_analyst_files()
    # Keep a durable per-fixture list of missing verified FT fields. This is
    # rebuilt from source snapshots so a normal data rebuild cannot erase gaps.
    if in_prog:
        from post_match_completeness import write_audit
        write_audit(in_prog)
    print(f"done: {len(index)} clubs in index")
    if PLAYER_COMP_NAMES:
        print(f"player comp names: {sorted(PLAYER_COMP_NAMES)}")
    if STRIPPED_CC:
        print(f"opponent cc-prefixes stripped: {sorted(STRIPPED_CC)}")
    return args.season


# ------------------------------------------------------- analyst files
def build_analyst_files():
    """public/data/analyst/{teams,players}-{season}.json — The Analyst (Opta)
    PL season-to-date stats, scraped by scripts/scrape/analyst_stats.py."""
    index = []
    ldir = RAW / "league"
    if not ldir.exists():
        return
    for sdir in sorted(ldir.iterdir()):
        tp, pp = sdir / "analyst-team.json", sdir / "analyst-player.json"
        if not (tp.exists() and pp.exists()):
            continue
        t, p = load_json(tp), load_json(pp)
        season = sdir.name
        write_json(PUBLIC / "analyst" / f"teams-{season}.json", t)
        write_json(PUBLIC / "analyst" / f"players-{season}.json", p)
        index.append({"season": season,
                      "lastUpdated": t.get("metadata", {}).get("lastUpdated")})
    write_json(BUILT / "analyst.json", {"seasons": index}, compact=False)
    if index:
        print(f"analyst: {len(index)} season(s) -> {', '.join(i['season'] for i in index)}")


# ------------------------------------------------------- match detail files
def _norm_name(s):
    return "".join(c for c in unicodedata.normalize("NFKD", s or "")
                   if not unicodedata.combining(c)).lower()


def _num_or_none(v):
    m = re.search(r"-?\d+(?:\.\d+)?", v or "")
    return float(m.group(0)) if m else None


def match_h2h(lm, clubs, home_slug, away_slug, match_date):
    if not home_slug or not away_slug or not match_date:
        return []
    opp_names = {clubs[away_slug]["name"], clubs[away_slug].get("understatName"),
                 short_name(clubs[away_slug])}
    seen, h2h = set(), []
    for m in lm.get(home_slug, ({}, []))[1]:
        if not m.get("date") or m["date"] >= match_date or m.get("opponent") not in opp_names:
            continue
        key = (m["date"], m["gf"], m["ga"])
        if key in seen:
            continue
        seen.add(key)
        h2h.append({"date": m["date"], "venue": m["venue"], "gf": m["gf"], "ga": m["ga"],
                    "home": home_slug if m["venue"] == "Home" else away_slug,
                    "competition": m["competition"], "matchId": m.get("matchId")})
    return h2h[-5:][::-1]


def build_fotmob_files(lm, clubs, details, season_filter=None):
    from merge_tactical import apply_tactical

    for (season, date_, home, away, gf, ga), detail in details.items():
        if season_filter and season_filter != season:
            continue
        meta = detail["metadata"]
        mid = f"fotmob-{meta['fotmobMatchId']}"
        out = {k: v for k, v in detail.items() if k not in ("metadata", "tactical")}
        out.update(id=mid, source="fotmob", reportUrl=meta["sourceURL"], kickoffUTC=meta["kickoffUTC"])
        out["h2h"] = match_h2h(lm, clubs, home, away, date_)
        for m in lm.get(home, ({}, []))[1]:
            if m.get("detailId") != mid:
                continue
            url = m.get("reportUrl") or ""
            if url.startswith("https://fbref.com/en/stathead/matchup/"):
                out["h2hUrl"] = url
            break
        apply_tactical(out, detail["tactical"])
        # FotMob detail imports do not carry WhoScored passing or territory
        # data. Keep a separately backfilled tactical file attached on rebuild.
        tactical_path = RAW / "tactical" / f"{mid}.json"
        if tactical_path.is_file():
            apply_tactical(out, load_json(tactical_path))
        write_json(PUBLIC / "match" / f"{mid}.json", out)


def build_match_files(lm, clubs, season_filter=None):
    """public/data/match/{matchId}.json — merged fbref report + understat."""
    rawm = RAW / "matches"
    if not rawm.exists():
        return
    fid2slug = {c["fbrefId"]: c["slug"] for c in clubs.values()}
    name2slug = {}
    for c in clubs.values():
        name2slug[c["name"]] = c["slug"]
        if c.get("understatName"):
            name2slug[c["understatName"]] = c["slug"]

    registry = {}  # matchId -> [(slug, MatchRow)]
    for slug, (c, matches) in lm.items():
        for m in matches:
            if m.get("matchId"):
                registry.setdefault(m["matchId"], []).append((slug, m))

    uindex = {}  # (date, hUname, aUname) -> (season, understatId)
    for sf in (RAW / "league").glob("*/understat.json"):
        season = sf.parent.name
        for d in load_json(sf).get("dates", []):
            if d.get("isResult"):
                uindex[(d["datetime"][:10], d["h"]["title"],
                        d["a"]["title"])] = (season, str(d["id"]))

    sizes, unmatched = [], 0
    glob_pat = f"{season_filter}/*.json" if season_filter else "*/*.json"
    for fp in sorted(rawm.glob(glob_pat)):
        season, mid = fp.parent.name, fp.stem
        raw = load_json(fp)
        rows = registry.get(mid, [])
        row = rows[0][1] if rows else {}
        sb = raw.get("scorebox", {})
        comps = {r["competition"] for _, r in rows}
        comp = row.get("competition") or sb.get("competition")
        is_pl = comp == "Premier League" or "Premier League" in comps

        def side(key):
            t = sb.get(key, {})
            return {
                "slug": fid2slug.get(t.get("fbrefId")),
                "name": t.get("name"), "score": t.get("score"),
                "manager": t.get("manager"), "captain": t.get("captain"),
            }

        home, away = side("home"), side("away")
        home["score"] = _num_or_none(str(home["score"] or ""))
        away["score"] = _num_or_none(str(away["score"] or ""))
        home["formation"] = raw["lineups"]["home"]["formation"]
        away["formation"] = raw["lineups"]["away"]["formation"]
        home["pens"] = away["pens"] = None
        if sb.get("pens"):
            pm = re.match(r"(\d+)-(\d+)", sb["pens"])
            if pm:
                home["pens"], away["pens"] = int(pm.group(1)), int(pm.group(2))

        # understat join (PL only)
        udata = None
        if is_pl and home["slug"] and away["slug"]:
            hu = next((c.get("understatName") for c in clubs.values()
                       if c["slug"] == home["slug"]), home["name"])
            au = next((c.get("understatName") for c in clubs.values()
                       if c["slug"] == away["slug"]), away["name"])
            d0 = sb.get("date") or row.get("date")
            for dd in (0, 1, -1):
                d1 = str(date(*map(int, d0.split("-"))) + timedelta(days=dd)) \
                    if d0 else None
                hit = d1 and uindex.get((d1, hu, au))
                if hit:
                    up = RAW / "understat-matches" / hit[0] / f"{hit[1]}.json"
                    if up.exists():
                        udata = load_json(up)
                    break
            if udata is None:
                unmatched += 1

        mi = (udata or {}).get("match_info") or {}
        if udata:
            home["xg"] = round(float(mi.get("h_xg", 0) or 0), 2)
            away["xg"] = round(float(mi.get("a_xg", 0) or 0), 2)

        # events
        events = sorted(raw.get("events", []),
                        key=lambda e: e.get("sort") or 0)
        for e in events:
            e.pop("icon", None)

        # lineups: XI = first 11, bench = rest; enrich from player stats+events
        def lineup(side_key):
            lu = raw["lineups"][side_key]["players"]
            stats = {p["player"]: p for p in
                     (raw["players"].get(side_key) or {}).get("rows", [])}
            subs_in = {e.get("playerIn"): e["minute"] for e in events
                       if e["type"] == "sub" and e["side"] == side_key}
            subs_out = {e.get("playerOut"): e["minute"] for e in events
                        if e["type"] == "sub" and e["side"] == side_key}
            cards = {}
            for e in events:
                if e["side"] != side_key:
                    continue
                p = e.get("player") or e.get("playerOut")
                if p and e["type"] in ("yellow", "second_yellow", "red"):
                    cards[p] = max(cards.get(p, 0),
                                   1 if e["type"] == "yellow" else 2)
            goals = {}
            for e in events:
                if e["side"] == side_key and e.get("player") and \
                        e["type"] in ("goal", "pen_goal", "own_goal"):
                    goals.setdefault(e["player"], []).append(
                        e["minute"] + ("" if e["type"] == "goal" else
                                       " (P)" if e["type"] == "pen_goal"
                                       else " (OG)"))

            def player(i, p):
                st = stats.get(p["name"], {})
                out = {"name": p["name"], "number": p["number"],
                       "pos": st.get("position"), "min": st.get("minutes"),
                       "gls": st.get("goals"), "ast": st.get("assists"),
                       "crdY": st.get("cards_yellow"),
                       "crdR": st.get("cards_red")}
                if p["name"] in subs_out:
                    out["subOutMin"] = subs_out[p["name"]]
                if p["name"] in subs_in:
                    out["subInMin"] = subs_in[p["name"]]
                if p["name"] in goals:
                    out["goals"] = goals[p["name"]]
                return out

            return {"xi": [player(i, p) for i, p in enumerate(lu[:11])],
                    "bench": [player(i, p) for i, p in enumerate(lu[11:])]}

        # team stats pairs
        ts = raw.get("teamStats", {})
        tx = raw.get("teamStatsExtra", {})

        def pair(src, key, num="first"):
            v = (src or {}).get(key)
            if not v:
                return None
            return v

        def sot_pair():
            v = ts.get("Shots on Target")
            if not v:
                return None, None
            mh = re.match(r"(\d+) of (\d+)", v["home"])
            ma = re.search(r"(\d+) of (\d+)", v["away"])
            shots = {"home": int(mh.group(2)) if mh else None,
                     "away": int(ma.group(2)) if ma else None}
            sots = {"home": int(mh.group(1)) if mh else None,
                    "away": int(ma.group(1)) if ma else None}
            return shots, sots

        def of_pair(key):
            """'2 of 3 — 66%' / '60% — 3 of 5' -> {home,away} counts."""
            v = ts.get(key)
            if not v:
                return None
            out = {}
            for sk in ("home", "away"):
                m = re.search(r"(\d+)\s+of\s+(\d+)", v.get(sk) or "")
                out[sk] = int(m.group(1)) if m else \
                    _num_or_none(v.get(sk))
            return out

        shots_t, sot_t = sot_pair()
        cards_y = {"home": 0, "away": 0}
        cards_r = {"home": 0, "away": 0}
        for e in events:
            if e["type"] in ("yellow", "second_yellow"):
                cards_y[e["side"]] += 1
            elif e["type"] == "red":
                cards_r[e["side"]] += 1
        team_stats = {
            "possession": pair(ts, "Possession"),
            "shots": shots_t, "sot": sot_t,
            "saves": of_pair("Saves"),
            "fouls": pair(tx, "Fouls"), "corners": pair(tx, "Corners"),
            "crosses": pair(tx, "Crosses"),
            "interceptions": pair(tx, "Interceptions"),
            "offsides": pair(tx, "Offsides"),
            "tackles": pair(tx, "Tackles"), "aerials": pair(tx, "Aerials Won"),
            "clearances": pair(tx, "Clearances"),
            "touches": pair(tx, "Touches"),
            "yellow": {"home": cards_y["home"], "away": cards_y["away"]},
            "red": {"home": cards_r["home"], "away": cards_r["away"]},
        }
        if udata:
            team_stats["xg"] = {"home": home["xg"], "away": away["xg"]}
            team_stats["deep"] = {"home": _num_or_none(mi.get("h_deep")),
                                  "away": _num_or_none(mi.get("a_deep"))}
            team_stats["ppda"] = {"home": _num_or_none(mi.get("h_ppda")),
                                  "away": _num_or_none(mi.get("a_ppda"))}
            team_stats["sot"] = {"home": _num_or_none(mi.get("h_shotOnTarget")),
                                 "away": _num_or_none(mi.get("a_shotOnTarget"))}
            team_stats["shots"] = {"home": _num_or_none(mi.get("h_shot")),
                                   "away": _num_or_none(mi.get("a_shot"))}

        # understat shots + xgFlow
        shots = xgflow = None
        if udata and udata.get("shotsData"):
            shots = []
            for side_key, skey in (("home", "h"), ("away", "a")):
                for sh in udata["shotsData"].get(skey, []):
                    shots.append({
                        "minute": int(sh["minute"]), "side": side_key,
                        "player": sh["player"], "x": float(sh["X"]),
                        "y": float(sh["Y"]), "xg": round(float(sh["xG"]), 3),
                        "result": sh["result"], "situation": sh["situation"],
                        "shotType": sh.get("shotType")})
            shots.sort(key=lambda s: s["minute"])
            cum = {"home": 0.0, "away": 0.0}
            xgflow = []
            for sh in shots:
                cum[sh["side"]] += sh["xg"]
                xgflow.append({"minute": sh["minute"],
                               "home": round(cum["home"], 2),
                               "away": round(cum["away"], 2),
                               "goal": sh["result"] == "Goal",
                               "side": sh["side"], "player": sh["player"]})

        # player stats + understat join
        player_stats = raw.get("players")
        if udata and player_stats:
            rost = {}
            for skey in ("h", "a"):
                for pid, pr in (udata.get("rostersData", {})
                                .get(skey, {}).items()):
                    rost[_norm_name(pr["player"])] = {
                        "xg": round(float(pr.get("xG") or 0), 2),
                        "xa": round(float(pr.get("xA") or 0), 2),
                        "keyPasses": pr.get("key_passes")}
            for sk in ("home", "away"):
                ps = player_stats.get(sk)
                if not ps:
                    continue
                ps["columns"] = list(ps["columns"]) + [
                    {"stat": "xg", "label": "xG"},
                    {"stat": "xa", "label": "xA"},
                    {"stat": "key_passes", "label": "KP"}]
                for r in ps["rows"]:
                    hit = rost.get(_norm_name(r.get("player", "")))
                    r["xg"] = str(hit["xg"]) if hit else ""
                    r["xa"] = str(hit["xa"]) if hit else ""
                    r["key_passes"] = str(hit["keyPasses"]) if hit else ""

        h2h = match_h2h(lm, clubs, home["slug"], away["slug"], sb.get("date") or row.get("date"))

        referee = None
        for o in sb.get("officials", []):
            if "(Referee)" in o:
                referee = o.replace("(Referee)", "").strip()

        out = {
            "id": mid, "season": season,
            "date": sb.get("date") or row.get("date"),
            "kickoff": sb.get("kickoff") or row.get("time"),
            "competition": comp,
            "round": sb.get("round") or row.get("round"),
            "venue": sb.get("venue") or row.get("venue"),
            "attendance": sb.get("attendance") or row.get("attendance"),
            "referee": referee or row.get("referee"),
            "home": home, "away": away, "events": events,
            "pitch": raw.get("pitch"),
            "lineups": {"home": lineup("home"), "away": lineup("away")},
            "teamStats": team_stats, "shots": shots, "xgFlow": xgflow,
            "playerStats": player_stats, "keepers": raw.get("keepers"),
            "h2h": h2h, "reportUrl": raw["metadata"]["sourceURL"],
        }
        from merge_tactical import apply_tactical, find_tactical_file
        tact_fp = find_tactical_file(mid, season)
        if tact_fp:
            apply_tactical(out, load_json(tact_fp))
        outp = PUBLIC / "match" / f"{mid}.json"
        write_json(outp, out)
        sizes.append(outp.stat().st_size)
    if sizes:
        print(f"match files: {len(sizes)} written, "
              f"total {sum(sizes)//1024} KB, avg {sum(sizes)//len(sizes)//1024} KB, "
              f"max {max(sizes)//1024} KB, understat-unmatched {unmatched}")


if __name__ == "__main__":
    _season = main()
    import build_players_compare
    build_players_compare.main(season=_season)
    import build_storylines
    build_storylines.main(season=_season)
