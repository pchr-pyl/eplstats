"""Auto storylines for /insights: season start vs club history, manager tracker,
and ready-to-post headlines (EN/TH) + a Thai Facebook caption file.

Reads data/built/{league,index,managers}.json and data/built/{slug}/matches.json.
Writes data/built/storylines.json (read by src/lib/storylines.ts) and
data/built/storylines-fb.md (copy-paste captions for the Facebook page).

Run standalone (`python -X utf8 scripts/build/build_storylines.py`) or via build_all.py.
Only Premier League matches are used; the database covers 2014-15 onward, so every
"best/worst" claim is scoped to the club's PL seasons in that window.
"""
import json
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
BUILT = ROOT / "data" / "built"
PL = "Premier League"
MIN_HISTORY = 3          # prior seasons needed before a best/worst claim
MIN_MANAGER_GAMES = 5    # current manager games needed before a manager headline


def load(p):
    return json.loads(Path(p).read_text(encoding="utf8"))


def short(season):  # 2014-2015 -> 2014-15
    return f"{season[:4]}-{season[7:9]}"


def pts_of(r):
    return 3 if r == "W" else 1 if r == "D" else 0


def record(ms):
    w = sum(m["result"] == "W" for m in ms)
    d = sum(m["result"] == "D" for m in ms)
    l = sum(m["result"] == "L" for m in ms)
    gf = sum(m.get("gf") or 0 for m in ms)
    ga = sum(m.get("ga") or 0 for m in ms)
    pts = 3 * w + d
    return {"n": len(ms), "w": w, "d": d, "l": l, "gf": gf, "ga": ga,
            "pts": pts, "ppg": round(pts / len(ms), 2) if ms else None}


def pl_matches(slug):
    ms = [m for m in load(BUILT / slug / "matches.json")
          if m.get("competition") == PL and m.get("result") in ("W", "D", "L")]
    return sorted(ms, key=lambda m: (m["date"], m.get("time") or ""))


def start_history(slug, ms, season):
    by = {}
    for m in ms:
        by.setdefault(m["season"], []).append(m)
    cur = by.get(season, [])
    n = len(cur)
    if not n:
        return None
    rows = []
    for s in sorted(by):
        games = by[s][:n]
        if len(games) == n:
            rows.append({"season": s, **record(games)})
    me = next(r for r in rows if r["season"] == season)
    prev = [r for r in rows if r["season"] != season]
    out = {"slug": slug, "n": n, "current": me, "history": rows,
           "seasons": len(rows), "rank": 1 + sum(r["pts"] > me["pts"] for r in prev),
           "tag": None, "since": None}
    if len(prev) >= MIN_HISTORY:
        hi, lo = max(r["pts"] for r in prev), min(r["pts"] for r in prev)
        if me["pts"] > hi:
            out["tag"] = "best"
        elif me["pts"] == hi:
            out["tag"] = "bestEq"
        elif me["pts"] < lo:
            out["tag"] = "worst"
        elif me["pts"] == lo:
            out["tag"] = "worstEq"
        elif len(prev) >= 4:
            # "worst/best since X": most recent prior season at least as extreme
            as_bad = [r["season"] for r in prev if r["pts"] <= me["pts"]]
            as_good = [r["season"] for r in prev if r["pts"] >= me["pts"]]
            if as_bad and max(as_bad) <= prev[-4]["season"]:
                out["tag"], out["since"] = "worstSince", max(as_bad)
            elif as_good and max(as_good) <= prev[-4]["season"]:
                out["tag"], out["since"] = "bestSince", max(as_good)
    if out["tag"] in ("bestEq", "worstEq"):
        same = [r["season"] for r in prev if r["pts"] == me["pts"]]
        out["since"] = max(same)
    return out


def manager_tracker(slug, ms, stints, coverage_start):
    stints = sorted(stints, key=lambda s: s["from"])
    if not stints or stints[-1].get("to") is not None:
        return None
    def games(st):
        to = st.get("to") or "9999-12-31"
        return [m for m in ms if st["from"] <= m["date"] <= to]
    cur = stints[-1]
    cur_games = games(cur)
    n = len(cur_games)
    if not n:
        return None
    def entry(st, gs):
        return {"name": st["name"], "nameTh": st.get("nameTh"), "from": st["from"],
                "to": st.get("to"), "interim": bool(st.get("interim")),
                "total": len(gs), **record(gs[:n])}
    prev = []
    for st in reversed(stints[:-1]):
        if st["from"] < coverage_start or st.get("interim"):
            continue
        gs = games(st)
        if gs:
            prev.append(entry(st, gs))
        if len(prev) == 4:
            break
    current = entry(cur, cur_games)
    full = [p for p in prev if p["n"] == n]
    rank = 1 + sum(p["pts"] > current["pts"] for p in full)
    # strict extremes only: a tie with a predecessor is not "best"/"worst"
    best = bool(full) and all(current["pts"] > p["pts"] for p in full)
    worst = bool(full) and all(current["pts"] < p["pts"] for p in full)
    return {"slug": slug, "n": n, "current": current, "previous": prev,
            "rankAmongFull": rank, "fullCompared": len(full),
            "extreme": "best" if best else "worst" if worst else None}


def headlines(starts, managers, names):
    out = []
    for s in starts:
        t, n, me, nm = s["tag"], s["n"], s["current"], names[s["slug"]]
        span_en = f"their {s['seasons']} PL seasons since 2014-15"
        span_th = f"{s['seasons']} ฤดูกาลพรีเมียร์ลีกที่มีข้อมูล (ตั้งแต่ 2014-15)"
        if t == "worst":
            out.append((100, s["slug"], "start",
                        f"{nm['en']} have their worst start in {span_en}: {me['pts']} pts from {n} games",
                        f"{nm['th']} ออกสตาร์ตแย่ที่สุดใน {span_th}: {me['pts']} แต้มจาก {n} นัด"))
        elif t == "best":
            out.append((95, s["slug"], "start",
                        f"{nm['en']} have their best start in {span_en}: {me['pts']} pts from {n} games",
                        f"{nm['th']} ออกสตาร์ตดีที่สุดใน {span_th}: {me['pts']} แต้มจาก {n} นัด"))
        elif t == "worstEq":
            out.append((70, s["slug"], "start",
                        f"{nm['en']}: {me['pts']} pts from {n} games, level with their worst start ({short(s['since'])})",
                        f"{nm['th']}: {me['pts']} แต้มจาก {n} นัด เท่ากับสตาร์ตที่แย่ที่สุด (ฤดูกาล {short(s['since'])})"))
        elif t == "bestEq":
            out.append((65, s["slug"], "start",
                        f"{nm['en']}: {me['pts']} pts from {n} games, matching their best start ({short(s['since'])})",
                        f"{nm['th']}: {me['pts']} แต้มจาก {n} นัด เท่ากับสตาร์ตที่ดีที่สุด (ฤดูกาล {short(s['since'])})"))
        elif t == "worstSince":
            out.append((60, s["slug"], "start",
                        f"{nm['en']}: worst start after {n} games since {short(s['since'])} ({me['pts']} pts)",
                        f"{nm['th']}: สตาร์ต {n} นัดแรกแย่ที่สุดตั้งแต่ฤดูกาล {short(s['since'])} ({me['pts']} แต้ม)"))
        elif t == "bestSince":
            out.append((55, s["slug"], "start",
                        f"{nm['en']}: best start after {n} games since {short(s['since'])} ({me['pts']} pts)",
                        f"{nm['th']}: สตาร์ต {n} นัดแรกดีที่สุดตั้งแต่ฤดูกาล {short(s['since'])} ({me['pts']} แต้ม)"))
    for m in managers:
        c, n = m["current"], m["n"]
        if n < MIN_MANAGER_GAMES or m["fullCompared"] < 2 or c["interim"]:
            continue
        nm = names[m["slug"]]
        mth = c.get("nameTh") or c["name"]
        k = m["fullCompared"] + 1
        if m["extreme"] == "best":
            out.append((80, m["slug"], "manager",
                        f"{c['name']} ({nm['en']}): best first {n} PL games among the club's last {k} permanent managerial spells ({c['pts']} pts, {c['ppg']:.2f} PPG)",
                        f"{mth} ({nm['th']}): {n} นัดแรกในพรีเมียร์ลีกดีที่สุดเมื่อเทียบ {k} ยุคกุนซือถาวรล่าสุดของทีม ({c['pts']} แต้ม เฉลี่ย {c['ppg']:.2f} แต้ม/นัด)"))
        elif m["extreme"] == "worst":
            out.append((85, m["slug"], "manager",
                        f"{c['name']} ({nm['en']}): worst first {n} PL games among the club's last {k} permanent managerial spells ({c['pts']} pts, {c['ppg']:.2f} PPG)",
                        f"{mth} ({nm['th']}): {n} นัดแรกในพรีเมียร์ลีกแย่ที่สุดเมื่อเทียบ {k} ยุคกุนซือถาวรล่าสุดของทีม ({c['pts']} แต้ม เฉลี่ย {c['ppg']:.2f} แต้ม/นัด)"))
    out.sort(key=lambda h: -h[0])
    return [{"score": s, "slug": slug, "type": t, "en": en, "th": th} for s, slug, t, en, th in out]


def fb_caption(season, mw, items, names):
    lines = [f"# Facebook captions · {short(season)} · MW{mw}", "",
             "## โพสต์รวม", "",
             f"📊 สถิติร้อน พรีเมียร์ลีก หลังจบ {mw} นัด! ทีมไหนสตาร์ตดีสุด/แย่สุดในประวัติศาสตร์ยุคใหม่? 👇", ""]
    emoji = {"start": "📈", "manager": "🧠"}
    for h in items[:6]:
        lines.append(f"{emoji.get(h['type'], '⚡')} {h['th']}")
    lines += ["", "ดูตารางเต็มทุกทีม 👉 https://eplstats.pages.dev/insights/",
              "#พรีเมียร์ลีก #PremierLeague #EPLStats", "", "## โพสต์เดี่ยว", ""]
    for h in items:
        tag = names[h["slug"]]["th"].replace(" ", "")
        hook = "🚨 สถิติที่แฟนบอลต้องรู้!" if h["score"] >= 80 else "👀 รู้หรือไม่?"
        lines += [f"### {names[h['slug']]['th']}", "",
                  f"{hook} {h['th']} {emoji.get(h['type'], '⚡')}",
                  "เทียบครบทุกฤดูกาลได้ที่ 👉 https://eplstats.pages.dev/insights/",
                  f"#{tag} #พรีเมียร์ลีก #EPLStats", ""]
    return "\n".join(lines)


def main(season=None):
    league = load(BUILT / "league.json")["seasons"]
    season = season or max(league)
    table = league[season]
    index = {c["slug"]: c for c in load(BUILT / "index.json")}
    mgrs = load(BUILT / "managers.json")
    names = {s: {"en": c.get("shortName") or c["name"], "th": c.get("nameTh") or c["name"]}
             for s, c in index.items()}
    coverage_start = min(index[r["slug"]]["seasons"][0] for r in table)[:4] + "-07-01"
    starts, managers = [], []
    for r in table:
        ms = pl_matches(r["slug"])
        st = start_history(r["slug"], ms, season)
        if st:
            starts.append(st)
        mt = manager_tracker(r["slug"], ms, (mgrs.get(r["slug"]) or {}).get("stints", []), coverage_start)
        if mt:
            managers.append(mt)
    managers.sort(key=lambda m: (m["n"], m["slug"]))
    items = headlines(starts, managers, names)
    mw = max(r["mp"] for r in table)
    out = {"season": season, "mw": mw, "generated": date.today().isoformat(),
           "coverageFrom": coverage_start[:4], "headlines": items,
           "starts": starts, "managers": managers}
    (BUILT / "storylines.json").write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf8")
    (BUILT / "storylines-fb.md").write_text(fb_caption(season, mw, items, names), encoding="utf8")
    print(f"storylines: {len(items)} headlines, {len(starts)} start histories, {len(managers)} manager trackers")
    return out


if __name__ == "__main__":
    main()
