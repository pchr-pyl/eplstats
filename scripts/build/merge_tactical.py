"""Merge tactical match data (Passing Network, Momentum, Territory, Shots, Leaders)
from `data/raw/tactical/{matchId}.json` (or `{season}/{matchId}.json`) into
`public/data/match/{matchId}.json`.

Used both as a helper imported by `build_all.py` and as a fast standalone CLI:
    python -X utf8 scripts/build/merge_tactical.py
    python -X utf8 scripts/build/merge_tactical.py --match 46387c7d
    python -X utf8 scripts/build/merge_tactical.py --validate
"""
from __future__ import annotations

import argparse
import json
import math
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[2]
TACTICAL_DIR = ROOT / "data" / "raw" / "tactical"
PUBLIC_MATCH_DIR = ROOT / "public" / "data" / "match"


def _num(v: Any) -> float | None:
    if v is None or isinstance(v, bool):
        return None
    try:
        n = float(v)
        return n if math.isfinite(n) else None
    except (TypeError, ValueError):
        return None


def _r(v: Any, nd: int = 2) -> float | None:
    n = _num(v)
    return round(n, nd) if n is not None else None


def _norm_coord(v: Any) -> float | None:
    """Normalize a pitch coordinate into 0..100 (accepts 0..1 or 0..100)."""
    n = _num(v)
    if n is None:
        return None
    if 0.0 <= n <= 1.0:
        n *= 100.0
    return round(max(0.0, min(100.0, n)), 2)


def find_tactical_file(mid: str, season: str | None = None) -> Path | None:
    if not TACTICAL_DIR.exists():
        return None
    direct = TACTICAL_DIR / f"{mid}.json"
    if direct.exists():
        return direct
    if season:
        nested = TACTICAL_DIR / season / f"{mid}.json"
        if nested.exists():
            return nested
    for hit in TACTICAL_DIR.glob(f"*/{mid}.json"):
        if not hit.parent.name.startswith("_"):
            return hit
    return None


def _clean_pass_side(raw_side: dict[str, Any] | None) -> dict[str, Any] | None:
    if not isinstance(raw_side, dict):
        return None
    nodes_in = raw_side.get("nodes") or []
    nodes = []
    for n in nodes_in:
        if not isinstance(n, dict):
            continue
        x = _norm_coord(n.get("x"))
        y = _norm_coord(n.get("y"))
        if x is None or y is None:
            continue
        node = {
            "player": str(n.get("player") or n.get("fullName") or "").strip(),
            "number": n.get("number", ""),
            "x": x,
            "y": y,
            "passes": int(round(_num(n.get("passes")) or 0)),
        }
        if n.get("fullName"):
            node["fullName"] = str(n["fullName"]).strip()
        if _num(n.get("touches")) is not None:
            node["touches"] = int(round(float(n["touches"])))
        nodes.append(node)

    edges_in = raw_side.get("edges") or []
    edges = []
    for e in edges_in:
        if not isinstance(e, dict):
            continue
        cnt = _num(e.get("count"))
        if cnt is None or cnt <= 0:
            continue
        edges.append({
            "from": e.get("from"),
            "to": e.get("to"),
            "count": int(round(cnt)),
        })

    out: dict[str, Any] = {"nodes": nodes, "edges": edges}
    if raw_side.get("cutoffMinute") is not None:
        out["cutoffMinute"] = _num(raw_side.get("cutoffMinute"))
    if raw_side.get("cutoffLabel"):
        out["cutoffLabel"] = str(raw_side["cutoffLabel"])
    if raw_side.get("directed") is not None:
        out["directed"] = bool(raw_side["directed"])
    return out


def _clean_momentum(raw_mom: Any) -> list[dict[str, Any]] | None:
    if not isinstance(raw_mom, list) or not raw_mom:
        return None
    out = []
    for pt in raw_mom:
        if not isinstance(pt, dict):
            continue
        m = _num(pt.get("minute"))
        v = _num(pt.get("value"))
        if m is None or v is None:
            continue
        out.append({"minute": round(m, 2) if m % 1 else int(m), "value": round(v, 2)})
    out.sort(key=lambda p: p["minute"])
    return out or None


def _clean_territory(raw_terr: Any) -> dict[str, Any] | None:
    if not isinstance(raw_terr, dict):
        return None
    grid_in = raw_terr.get("grid")
    grid = None
    if isinstance(grid_in, list) and grid_in:
        if isinstance(grid_in[0], list):
            grid = [
                [round(max(-1.0, min(1.0, _num(c) or 0.0)), 3) for c in row]
                for row in grid_in
            ]
        else:
            r_cnt = int(raw_terr.get("rows") or 0)
            c_cnt = int(raw_terr.get("cols") or 0)
            if r_cnt > 0 and c_cnt > 0 and len(grid_in) == r_cnt * c_cnt:
                flat = [round(max(-1.0, min(1.0, _num(c) or 0.0)), 3) for c in grid_in]
                grid = [flat[r * c_cnt:(r + 1) * c_cnt] for r in range(r_cnt)]
    ft_in = raw_terr.get("fieldTilt")
    ft = None
    if isinstance(ft_in, dict):
        fh, fa = _r(ft_in.get("home"), 1), _r(ft_in.get("away"), 1)
        if fh is not None and fa is not None:
            ft = {"home": fh, "away": fa}
    if not grid and not ft:
        return None
    out: dict[str, Any] = {}
    if grid:
        out["rows"] = len(grid)
        out["cols"] = len(grid[0])
        out["grid"] = grid
    else:
        out["rows"] = int(raw_terr.get("rows") or 0)
        out["cols"] = int(raw_terr.get("cols") or 0)
        out["grid"] = []
    if ft:
        out["fieldTilt"] = ft
    return out


def _clean_team_stats(raw_ts: Any) -> dict[str, Any] | None:
    if not isinstance(raw_ts, dict):
        return None
    keys = (
        "possession",
        "totalShots",
        "shotsOnTarget",
        "passAccuracy",
        "successfulDribbles",
        "touchesInOppBox",
        "duelsWon",
    )
    out = {}
    for k in keys:
        pair = raw_ts.get(k)
        if isinstance(pair, dict):
            h = _r(pair.get("home"), 2)
            a = _r(pair.get("away"), 2)
            if h is not None or a is not None:
                out[k] = {"home": h, "away": a}
    return out or None


def _clean_shots(raw_shots: Any) -> list[dict[str, Any]] | None:
    if not isinstance(raw_shots, list) or not raw_shots:
        return None
    out = []
    for sh in raw_shots:
        if not isinstance(sh, dict):
            continue
        side = sh.get("side")
        if side not in ("home", "away"):
            continue
        x = _norm_coord(sh.get("x"))
        y = _norm_coord(sh.get("y"))
        xg = _num(sh.get("xg"))
        if x is None or y is None or xg is None:
            continue
        is_goal = bool(sh.get("isGoal") or sh.get("result") == "Goal")
        item: dict[str, Any] = {
            "minute": int(round(_num(sh.get("minute")) or 0)),
            "side": side,
            "player": str(sh.get("player") or "").strip(),
            "x": x,
            "y": y,
            "xg": round(xg, 3),
            "isGoal": is_goal,
        }
        if sh.get("result"):
            item["result"] = str(sh["result"])
        if sh.get("situation"):
            item["situation"] = str(sh["situation"])
        if sh.get("shotType"):
            item["shotType"] = str(sh["shotType"])
        out.append(item)
    out.sort(key=lambda s: s["minute"])
    return out or None


def _clean_leaders(raw_leaders: Any) -> dict[str, Any] | None:
    if not isinstance(raw_leaders, dict):
        return None
    out: dict[str, Any] = {}
    for side in ("home", "away"):
        s_in = raw_leaders.get(side)
        if not isinstance(s_in, dict):
            continue
        s_out: dict[str, Any] = {}
        for cat in ("xg", "xa", "defActions"):
            arr = s_in.get(cat)
            if not isinstance(arr, list):
                continue
            rows = []
            for item in arr[:5]:
                if not isinstance(item, dict):
                    continue
                val = _num(item.get("value"))
                if val is None:
                    continue
                rows.append({
                    "player": str(item.get("player") or "").strip(),
                    "value": round(val, 2) if cat != "defActions" else int(round(val)),
                })
            if rows:
                s_out[cat] = rows
        if s_out:
            out[side] = s_out
    return out or None


def normalize_tactical(raw: dict[str, Any]) -> dict[str, Any]:
    out: dict[str, Any] = {}
    for meta_k in ("matchId", "date", "homeTeam", "awayTeam", "sources"):
        if raw.get(meta_k) is not None:
            out[meta_k] = raw[meta_k]
    pn = raw.get("passNetwork")
    if isinstance(pn, dict):
        h = _clean_pass_side(pn.get("home"))
        a = _clean_pass_side(pn.get("away"))
        if h or a:
            out["passNetwork"] = {"home": h, "away": a}
    mom = _clean_momentum(raw.get("momentum"))
    if mom:
        out["momentum"] = mom
    terr = _clean_territory(raw.get("territory"))
    if terr:
        out["territory"] = terr
    ts = _clean_team_stats(raw.get("teamStats"))
    if ts:
        out["teamStats"] = ts
    shots = _clean_shots(raw.get("shots"))
    if shots:
        out["shots"] = shots
    leaders = _clean_leaders(raw.get("leaders"))
    if leaders:
        out["leaders"] = leaders
    return out


def apply_tactical(match_obj: dict[str, Any], raw_tactical: dict[str, Any] | None) -> dict[str, Any]:
    """Attach normalized tactical payload to a built match detail object.
    Also backfills `shots`, `xgFlow`, and `home.xg`/`away.xg` if absent.
    """
    if not raw_tactical:
        return match_obj
    tact = normalize_tactical(raw_tactical)
    existing = match_obj.get("tactical") or {}
    merged = {**existing, **tact}
    # WhoScored supplies pass networks and territory; an explicitly requested
    # WhoScored-only backfill has no FotMob momentum, team stats, shots or xG
    # leaders. Keep those fields from the existing FotMob match payload.
    for key in ("sources", "teamStats"):
        old, new = existing.get(key), tact.get(key)
        if isinstance(old, dict) or isinstance(new, dict):
            old = old if isinstance(old, dict) else {}
            new = new if isinstance(new, dict) else {}
            if key == "sources":
                old = {k: v for k, v in old.items() if v is not None}
                new = {k: v for k, v in new.items() if v is not None}
            merged[key] = {**old, **new}
    old_pn, new_pn = existing.get("passNetwork"), tact.get("passNetwork")
    if isinstance(old_pn, dict) or isinstance(new_pn, dict):
        sides = {}
        for side in ("home", "away"):
            old_side = old_pn.get(side) if isinstance(old_pn, dict) else None
            new_side = new_pn.get(side) if isinstance(new_pn, dict) else None
            sides[side] = new_side if new_side and new_side.get("nodes") else old_side or new_side
        merged["passNetwork"] = sides
    old_leaders, new_leaders = existing.get("leaders"), tact.get("leaders")
    if isinstance(old_leaders, dict) or isinstance(new_leaders, dict):
        leaders = {}
        for side in ("home", "away"):
            old_side = old_leaders.get(side) if isinstance(old_leaders, dict) else None
            new_side = new_leaders.get(side) if isinstance(new_leaders, dict) else None
            if isinstance(old_side, dict) or isinstance(new_side, dict):
                leaders[side] = {**(old_side if isinstance(old_side, dict) else {}),
                                 **(new_side if isinstance(new_side, dict) else {})}
        merged["leaders"] = leaders
    match_obj["tactical"] = merged

    # Backfill top-level shots & xG when Understat wasn't available (e.g. 2026-27 / UCL)
    t_shots = tact.get("shots")
    if t_shots and not match_obj.get("shots"):
        match_obj["shots"] = [
            {
                "minute": s["minute"],
                "side": s["side"],
                "player": s["player"],
                "x": round(s["x"] / 100.0, 4),
                "y": round(s["y"] / 100.0, 4),
                "xg": s["xg"],
                "result": s.get("result") or ("Goal" if s["isGoal"] else "Shot"),
                "situation": s.get("situation") or "OpenPlay",
                **({"shotType": s["shotType"]} if s.get("shotType") else {}),
            }
            for s in t_shots
        ]
        cum = {"home": 0.0, "away": 0.0}
        xgflow = []
        for s in t_shots:
            cum[s["side"]] += s["xg"]
            xgflow.append({
                "minute": s["minute"],
                "home": round(cum["home"], 2),
                "away": round(cum["away"], 2),
                "goal": s["isGoal"],
                "side": s["side"],
                "player": s["player"],
            })
        if not match_obj.get("xgFlow"):
            match_obj["xgFlow"] = xgflow
        for sk in ("home", "away"):
            if match_obj.get(sk, {}).get("xg") is None:
                match_obj[sk]["xg"] = round(cum[sk], 2)
        if isinstance(match_obj.get("teamStats"), dict) and not match_obj["teamStats"].get("xg"):
            match_obj["teamStats"]["xg"] = {
                "home": round(cum["home"], 2),
                "away": round(cum["away"], 2),
            }
    return match_obj


def validate_tactical(path: Path) -> list[str]:
    issues: list[str] = []
    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
    except Exception as exc:
        return [f"JSON parse error: {exc}"]
    if not isinstance(raw, dict):
        return ["Root must be a JSON object"]

    pn = raw.get("passNetwork") or {}
    for side in ("home", "away"):
        s = pn.get(side)
        if not s:
            issues.append(f"passNetwork.{side} missing")
            continue
        nodes = s.get("nodes") or []
        edges = s.get("edges") or []
        if len(nodes) < 8:
            issues.append(f"passNetwork.{side}.nodes has only {len(nodes)} players")
        ids = {str(n.get("number")) for n in nodes} | {str(n.get("player")) for n in nodes}
        orphan_edges = [
            e for e in edges
            if str(e.get("from")) not in ids or str(e.get("to")) not in ids
        ]
        if orphan_edges:
            issues.append(f"passNetwork.{side} has {len(orphan_edges)} edges referencing unknown players")

    terr = raw.get("territory")
    if terr and terr.get("grid"):
        g = terr["grid"]
        if isinstance(g[0], list):
            rows, cols = len(g), len(g[0])
        else:
            rows, cols = int(terr.get("rows") or 0), int(terr.get("cols") or 0)
        if rows < 3 or cols < 3:
            issues.append(f"territory.grid too coarse ({rows}x{cols})")
    return issues


def main() -> None:
    ap = argparse.ArgumentParser(description="Merge tactical JSONs into public/data/match/*.json")
    ap.add_argument("--match", help="Single fbref matchId to merge/validate")
    ap.add_argument("--validate", action="store_true", help="Validate raw tactical files without writing")
    args = ap.parse_args()

    if not TACTICAL_DIR.exists():
        print(f"No tactical directory yet at {TACTICAL_DIR}")
        return

    if args.match:
        fp = find_tactical_file(args.match)
        files = [fp] if fp else []
    else:
        files = sorted(
            p for p in TACTICAL_DIR.rglob("*.json")
            if p.is_file() and not any(part.startswith("_") for part in p.relative_to(TACTICAL_DIR).parts)
        )

    if not files:
        print("No tactical JSON files found.")
        return

    merged, missing_target, invalid = 0, 0, 0
    for fp in files:
        mid = fp.stem
        issues = validate_tactical(fp)
        if issues:
            invalid += 1
            print(f"[WARN] {fp.relative_to(ROOT)}: {'; '.join(issues)}")
        if args.validate:
            continue
        target = PUBLIC_MATCH_DIR / f"{mid}.json"
        if not target.exists():
            missing_target += 1
            print(f"[SKIP] {mid}: {target.relative_to(ROOT)} not found")
            continue
        match_obj = json.loads(target.read_text(encoding="utf-8"))
        raw_tact = json.loads(fp.read_text(encoding="utf-8"))
        apply_tactical(match_obj, raw_tact)
        target.write_text(
            json.dumps(match_obj, ensure_ascii=False, separators=(",", ":")),
            encoding="utf-8",
        )
        merged += 1

    if args.validate:
        print(f"Validated {len(files)} file(s): {len(files) - invalid} clean, {invalid} with warnings.")
    else:
        print(f"Merged {merged}/{len(files)} tactical file(s) (missing match file: {missing_target}, warnings: {invalid}).")


if __name__ == "__main__":
    main()
