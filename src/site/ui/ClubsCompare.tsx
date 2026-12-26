'use client';

import { useMemo, useState, type CSSProperties } from 'react';
import type { ClubShotsCompareData, LeagueData, SquadCompareData } from '@/lib/types';
import { loadSite, useFile, useMedia, useQuery, useT } from '../lib/client';
import type { ClubView } from '../lib/routes';
import { seasonName, useSeason } from '../lib/season';
import { clubName, kitSet } from '../lib/theme';
import type { Club } from '../lib/types';
import { ClubLabel, ClubLink, Crest, Notice } from './bits';
import { LineChart, type Series } from './charts';
import { ClubPicker, DASH, DataTable, Duel, Figure, HBars, Missing, Pills, RateTabs, SearchBox, ShareButton, Skeleton, gbp, n2, per, tint, useRate, type Col } from './kit';

export interface LeaguesFile { league: LeagueData; squad: SquadCompareData; shots: ClubShotsCompareData; xgN: Record<string, Record<string, number>> }
const load = () => loadSite<LeaguesFile>('leagues');
const MAX = 8;
const START = ['man-utd', 'arsenal'];
const SETS: { v: string; en: string; th: string; s: string[] }[] = [
  { v: 'big6', en: 'Big Six', th: 'บิ๊กซิกซ์', s: ['arsenal', 'chelsea', 'liverpool', 'man-city', 'man-utd', 'tottenham'] },
  { v: 'nw', en: 'Man Utd v Liverpool', th: 'ศึกแดงเดือด', s: ['man-utd', 'liverpool'] },
  { v: 'manc', en: 'Manchester v North London', th: 'แมนเชสเตอร์กับลอนดอนเหนือ', s: ['man-city', 'man-utd', 'arsenal', 'tottenham'] },
  { v: 'new', en: 'New challengers', th: 'กลุ่มท้าชิงรุ่นใหม่', s: ['aston-villa', 'newcastle-united', 'brighton', 'nottingham-forest'] },
];

export function ClubsCompare() {
  const { t } = useT();
  const [f, retry] = useFile('leagues', load);
  if (f.state === 'loading') return <div className="dx-wrap dx-stack"><h1 className="dx-sr">{t('Compare clubs', 'เทียบสโมสร')}</h1><Skeleton h={600} /></div>;
  if (f.state === 'error') return <Notice title={t('The comparison could not be loaded', 'โหลดข้อมูลเปรียบเทียบไม่ได้')} action={<button type="button" className="dx-btn dx-btn-solid" onClick={retry}>{t('Try again', 'ลองใหม่')}</button>} />;
  return <Body d={f.data} />;
}

type Field = 'rank' | 'pts' | 'gf' | 'ga' | 'sot' | 'sota' | 'gd' | 'xg' | 'xga' | 'xgd';
type Line = { c: Club; color: string } & Record<Field | 'mp' | 'w' | 'd' | 'l' | 'ppg' | 'cs' | 'players' | 'avgAge' | 'week' | 'year' | 'cost', number | null> & { star: string | null };

function Body({ d }: { d: LeaguesFile }) {
  const { lang, t } = useT();
  const { season, map, clubs } = useSeason();
  const [raw, setRaw] = useQuery('clubs', '');
  const [per1, setPer] = useRate();
  const [xk, setXk] = useState<'xg' | 'xga' | 'xgd'>('xg');
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const narrow = useMedia('(max-width: 760px)');
  const picked = raw === 'none' ? [] : (raw ? raw.split(',').filter((s) => map[s]).slice(0, MAX) : START);
  const put = (l: string[]) => setRaw(l.length ? l.join(',') : 'none');
  const toggle = (s: string) => put(picked.includes(s) ? picked.filter((x) => x !== s) : [...picked, s].slice(0, MAX));
  const seasons = useMemo(() => Object.keys(d.league).sort(), [d]);
  const at = useMemo(() => Object.fromEntries(seasons.map((s) => [s, new Map(d.league[s].map((r) => [r.slug, r]))])), [d, seasons]);
  const kits = kitSet(picked.map((s) => map[s]));
  const nm = (s: string) => clubName(map[s], lang, true);
  const now = d.league[season] ?? [];
  const top4 = [...now].sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99)).slice(0, 4).map((r) => r.slug);
  const sets = [...(top4.length ? [{ v: 'top4', label: t(`Top four, ${seasonName(season)}`, `ท็อปโฟร์ ${seasonName(season)}`), s: top4 }] : []), ...SETS.map((x) => ({ v: x.v, label: t(x.en, x.th), s: x.s.filter((s) => map[s]) }))];
  const active = sets.find((x) => x.s.length === picked.length && x.s.every((s) => picked.includes(s)))?.v ?? '';

  const value = (s: string, slug: string, k: Field): number | null => {
    const r = at[s]?.get(slug);
    if (!r) return null;
    const sh = d.shots[s]?.[slug];
    // a season without the club's own shots only has a stray match or two of shots faced
    const v = k === 'sot' || k === 'sota' ? (sh?.sot == null ? null : sh[k] ?? null) : r[k] ?? null;
    if (!per1 || k === 'rank' || v == null) return v;
    // xG is not in for every match yet, so it is divided by the matches that have it
    return per(v, k === 'xg' || k === 'xga' || k === 'xgd' ? d.xgN[s]?.[slug] ?? null : r.mp);
  };
  const lines: Line[] = picked.map((slug, i) => {
    const r = at[season]?.get(slug), s = d.squad[season]?.[slug];
    const f = (k: Field) => value(season, slug, k);
    return {
      c: map[slug], color: kits[i], rank: r?.rank ?? null, mp: r?.mp ?? null, w: r?.w ?? null, d: r?.d ?? null, l: r?.l ?? null, gf: f('gf'), ga: f('ga'), gd: f('gd'), sot: f('sot'), sota: f('sota'),
      pts: r?.pts ?? null, ppg: per(r?.pts, r?.mp), xg: f('xg'), xga: f('xga'), xgd: f('xgd'), cs: r?.cs ?? null,
      players: s?.players ?? null, avgAge: s?.avgAge ?? null, week: s?.weeklyBill ?? null, year: s?.yearlyBill ?? null, cost: s?.yearlyBill != null && r?.pts ? s.yearlyBill / r.pts / 1e6 : null, star: s?.topEarner ?? null,
    };
  });
  const charts: { k: Field; en: string; th: string }[] = [
    { k: 'rank', en: 'League position', th: 'อันดับในลีก' }, { k: 'pts', en: 'Points', th: 'แต้ม' }, { k: 'gf', en: 'Goals', th: 'ประตูที่ยิง' }, { k: 'ga', en: 'Goals conceded', th: 'ประตูที่เสีย' },
    { k: 'sot', en: 'Shots on target', th: 'ยิงตรงกรอบ' }, { k: 'sota', en: 'Shots on target faced', th: 'โดนยิงตรงกรอบ' }, { k: 'gd', en: 'Goal difference', th: 'ผลต่างประตู' }, { k: xk, en: { xg: 'xG', xga: 'xGA', xgd: 'xG difference' }[xk], th: { xg: 'xG', xga: 'xGA', xgd: 'ผลต่าง xG' }[xk] },
  ];
  const span = seasons.filter((s) => picked.some((c) => at[s].has(c)));
  const id = (l: Line) => l.c.slug;
  const club = (view?: ClubView) => {
    const Cell = (l: Line) => <ClubLink slug={l.c.slug} view={view}><ClubLabel club={l.c} size={24} /></ClubLink>;
    return Cell;
  };
  const dec = per1 ? 2 : 0;
  const cols: Col<Line>[] = [
    { k: 'rank', h: t('Place', 'อันดับ'), v: (l) => l.rank, low: true, best: true }, { k: 'mp', h: t('Played', 'แข่ง'), v: (l) => l.mp }, { k: 'w', h: t('Won', 'ชนะ'), v: (l) => l.w }, { k: 'd', h: t('Drew', 'เสมอ'), v: (l) => l.d }, { k: 'l', h: t('Lost', 'แพ้'), v: (l) => l.l },
    { k: 'gf', h: t('Goals', 'ยิง'), v: (l) => l.gf, dec, best: true }, { k: 'ga', h: t('Conceded', 'เสีย'), v: (l) => l.ga, dec, low: true, best: true }, { k: 'gd', h: '+/−', full: t('Goal difference', 'ผลต่างประตู'), v: (l) => l.gd, dec, sign: true, best: true },
    { k: 'sot', h: t('On target', 'ตรงกรอบ'), v: (l) => l.sot, dec, best: true }, { k: 'sota', h: t('On target faced', 'โดนยิงตรงกรอบ'), v: (l) => l.sota, dec, low: true, best: true }, { k: 'cs', h: t('Clean sheets', 'คลีนชีต'), v: (l) => l.cs, best: true },
    { k: 'pts', h: t('Points', 'แต้ม'), v: (l) => l.pts, best: true }, { k: 'ppg', h: t('A match', 'ต่อนัด'), full: t('Points a match', 'แต้มต่อนัด'), v: (l) => l.ppg, dec: 2, best: true },
    { k: 'xg', h: 'xG', v: (l) => l.xg, dec: 2, best: true }, { k: 'xga', h: 'xGA', v: (l) => l.xga, dec: 2, low: true, best: true }, { k: 'xgd', h: t('xG difference', 'ผลต่าง xG'), v: (l) => l.xgd, dec: 2, sign: true, best: true },
  ];
  const sq: Col<Line>[] = [
    { k: 'n', h: t('Players', 'นักเตะ'), v: (l) => l.players }, { k: 'age', h: t('Average age', 'อายุเฉลี่ย'), v: (l) => l.avgAge, dec: 2 },
    { k: 'week', h: t('Wages a week', 'ค่าเหนื่อยต่อสัปดาห์'), v: (l) => l.week, f: (l) => gbp(l.week) }, { k: 'year', h: t('Wages a year', 'ค่าเหนื่อยต่อปี'), v: (l) => l.year, f: (l) => gbp(l.year) },
    { k: 'cost', h: t('Wages for each point', 'ค่าเหนื่อยต่อแต้ม'), v: (l) => l.cost, f: (l) => (l.cost == null ? DASH : `£${n2(l.cost)}M`), low: true, best: true }, { k: 'star', h: t('Highest paid', 'ค่าเหนื่อยสูงสุด'), left: true, v: (l) => l.star },
  ];
  const value4 = lines.filter((l) => l.cost != null).sort((a, b) => a.cost! - b.cost!);
  const bars = (k: 'avgAge' | 'week' | 'cost', show: (v: number) => string) => lines.filter((l) => l[k] != null).sort((a, b) => b[k]! - a[k]!).map((l) => ({ k: l.c.slug, name: <ClubLabel club={l.c} size={20} />, v: l[k], color: l.color, show: show(l[k]!) }));
  const found = clubs.filter((c) => [c.name, c.short, c.th].some((x) => x.toLowerCase().includes(q.trim().toLowerCase())));
  const inNow = new Set(now.map((r) => r.slug));
  const xgGap = picked.some((s) => { const r = at[season]?.get(s); return r && r.xg != null && (d.xgN[season]?.[s] ?? 0) < (r.mp ?? 0); });

  return (
    <>
      <section className="dx-lineup" data-n={picked.length}>
        <h1>{t('Compare clubs', 'เทียบสโมสร')}</h1>
        <div className="dx-lineup-row">
          {picked.map((s, i) => (
            <div key={s} style={{ ...tint(kits[i]), '--k': i } as CSSProperties}>
              <ClubLink slug={s}><Crest slug={s} size={narrow ? 52 : 92} /><b>{nm(s)}</b></ClubLink>
              <span>{at[season]?.get(s)?.rank != null ? t(`${at[season].get(s)!.pts} pts, position ${at[season].get(s)!.rank}`, `${at[season].get(s)!.pts} แต้ม อันดับ ${at[season].get(s)!.rank}`) : t(`Not in the league in ${seasonName(season)}`, `ไม่ได้อยู่ในลีก ${seasonName(season)}`)}</span>
              <button type="button" onClick={() => toggle(s)} aria-label={t(`Remove ${nm(s)}`, `เอา ${nm(s)} ออก`)}>{t('Remove', 'เอาออก')}</button>
            </div>
          ))}
          {!picked.length && <p>{t('Choose at least one club below.', 'เลือกอย่างน้อย 1 สโมสรด้านล่าง')}</p>}
        </div>
      </section>
      <div className="dx-wrap dx-stack">
        <section>
          <div className="dx-ctrls">
            <Pills label={t('Ready-made groups', 'ชุดแนะนำ')} value={active} onChange={(v) => put(sets.find((x) => x.v === v)!.s)} options={sets} />
            <button type="button" className="dx-btn" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? t('Close the club list', 'ปิดรายชื่อสโมสร') : t(`Choose clubs, ${picked.length} of ${MAX}`, `เลือกสโมสร ${picked.length} จาก ${MAX}`)}</button>
            {picked.length > 0 && <button type="button" className="dx-btn" onClick={() => put([])}>{t('Clear', 'ล้าง')}</button>}
            <ShareButton />
          </div>
          {open && (
            <div className="dx-viewin dx-gap-s">
              <SearchBox value={q} onChange={setQ} label={t('Find a club', 'ค้นหาสโมสร')} />
              <h3 className="dx-gap-s">{t(`In the league in ${seasonName(season)}`, `อยู่ในลีก ${seasonName(season)}`)}</h3>
              <ClubPicker clubs={found.filter((c) => inNow.has(c.slug))} picked={picked} onToggle={toggle} max={MAX} label={t('Clubs in the league', 'สโมสรในลีก')} />
              <h3 className="dx-gap-s">{t('Other Premier League clubs since 1992', 'สโมสรอื่นตั้งแต่ปี 1992')}</h3>
              <ClubPicker clubs={found.filter((c) => !inNow.has(c.slug))} picked={picked} onToggle={toggle} max={MAX} label={t('Other clubs', 'สโมสรอื่น')} />
              {!found.length && <Missing>{t('No club matches that name.', 'ไม่พบสโมสรชื่อนี้')}</Missing>}
            </div>
          )}
        </section>
        {picked.length === 2 && <Two a={picked[0]} b={picked[1]} kits={kits} at={at} seasons={seasons} />}
        {picked.length > 0 && (
          <>
            <section>
              <div className="dx-sechead"><h2>{t('Season by season', 'ทีละฤดูกาล')}</h2><RateTabs per={per1} onChange={setPer} /></div>
              <p className="dx-lede">{t('Gaps are seasons outside the Premier League or without that figure.', 'ช่วงที่เว้นว่างคือฤดูกาลที่ไม่ได้อยู่ในลีกหรือไม่มีข้อมูล')}</p>
              <div className="dx-grid2 dx-gap-s">
                {charts.map((c, i) => {
                  const series: Series[] = picked.map((s, n) => ({ k: s, name: nm(s), color: kits[n], v: span.map((x) => value(x, s, c.k)) }));
                  return (
                    <Figure key={i} labels title={`${t(c.en, c.th)}${per1 && c.k !== 'rank' ? t(' a match', ' ต่อนัด') : ''}`} file={`clubs-${c.k}`}
                      side={i === 7 ? <Pills<'xg' | 'xga' | 'xgd'> label={t('xG measure', 'ตัวชี้วัด xG')} value={xk} onChange={setXk} options={[{ v: 'xg', label: 'xG' }, { v: 'xga', label: 'xGA' }, { v: 'xgd', label: t('Difference', 'ผลต่าง') }]} /> : undefined}>
                      {(l) => series.some((s) => s.v.some((v) => v != null))
                        ? <LineChart x={span.map(seasonName)} labels={l} series={series} name={t(c.en, c.th)} invert={c.k === 'rank'} min={c.k === 'rank' ? 1 : undefined} max={c.k === 'rank' ? 22 : undefined} zero={c.k === 'gd' || c.k === 'xgd'} dec={c.k === 'rank' ? 0 : per1 || c.k.startsWith('x') ? 2 : 0} />
                        : <Missing>{t('Not recorded for these clubs.', 'ไม่มีข้อมูลของสโมสรเหล่านี้')}</Missing>}
                    </Figure>
                  );
                })}
              </div>
            </section>
            <Figure level={2} title={t(`The ${seasonName(season)} season`, `ฤดูกาล ${seasonName(season)}`)} file={`clubs-${season}`} lede={t('The best of the clubs chosen is underlined.', 'ขีดเส้นใต้คือดีที่สุดในกลุ่มที่เลือก')}>
              {lines.some((l) => l.mp != null) ? <DataTable rows={lines} cols={cols} id={id} head={t('Club', 'สโมสร')} name={club()} initial={{ k: 'pts', dir: 1 }} /> : <Missing>{t('None of these clubs played in the league that season.', 'ไม่มีสโมสรที่เลือกอยู่ในลีกฤดูกาลนั้น')}</Missing>}
              {xgGap && <p className="dx-note">{t('xG has not been published for every match this season.', 'ฤดูกาลนี้ยังมี xG ไม่ครบทุกนัด')}</p>}
            </Figure>
            <section>
              <h2>{t('Squad and wages', 'นักเตะและค่าเหนื่อย')}</h2>
              {!lines.some((l) => l.week != null) ? <Missing>{t('Wage estimates start in 2014/15.', 'มีข้อมูลค่าเหนื่อยตั้งแต่ 2014/15')}</Missing> : (
                <>
                  {value4.length > 1 && <p className="dx-lede">{t(`${nm(value4[0].c.slug)} paid the least for each point: £${n2(value4[0].cost)}M.`, `${nm(value4[0].c.slug)} จ่ายต่อแต้มน้อยที่สุด £${n2(value4[0].cost)}M`)}</p>}
                  <div className="dx-grid3 dx-gap-s">
                    <Figure title={t('Average age', 'อายุเฉลี่ย')} file="clubs-age"><HBars items={bars('avgAge', n2)} /></Figure>
                    <Figure title={t('Wages a week', 'ค่าเหนื่อยต่อสัปดาห์')} file="clubs-week"><HBars items={bars('week', (v) => gbp(v, true))} /></Figure>
                    <Figure title={t('Wages for each point', 'ค่าเหนื่อยต่อแต้ม')} file="clubs-cost"><HBars items={bars('cost', (v) => `£${n2(v)}M`)} /></Figure>
                  </div>
                  <Figure title={t('All squad figures', 'ตัวเลขทั้งหมด')} file={`clubs-squad-${season}`}><DataTable rows={lines} cols={sq} id={id} head={t('Club', 'สโมสร')} name={club('squad')} initial={{ k: 'week', dir: 1 }} /></Figure>
                  <p className="dx-note">{t('Wages are Capology estimates before tax, not official figures.', 'ค่าเหนื่อยเป็นค่าประมาณก่อนภาษีจาก Capology ไม่ใช่ตัวเลขทางการ')}</p>
                </>
              )}
            </section>
          </>
        )}
      </div>
    </>
  );
}

function Two({ a, b, kits, at, seasons }: { a: string; b: string; kits: string[]; at: Record<string, Map<string, LeagueData[string][number]>>; seasons: string[] }) {
  const { lang, t } = useT();
  const { map } = useSeason();
  const of = (s: string) => {
    const l = seasons.flatMap((x) => at[x].get(s) ?? []);
    const ranks = l.map((r) => r.rank).filter((r): r is number => r != null);
    return { n: l.length, avg: per(l.reduce((p, r) => p + (r.pts ?? 0), 0), l.length), best: ranks.length ? Math.min(...ranks) : null };
  };
  const both = seasons.filter((s) => at[s].get(a)?.rank != null && at[s].get(b)?.rank != null);
  const up = both.filter((s) => at[s].get(a)!.rank! < at[s].get(b)!.rank!).length;
  const x = of(a), y = of(b);
  const nm = (s: string) => clubName(map[s], lang, true);
  return (
    <section className="dx-narrow">
      <h2>{t('Since 1992', 'ตั้งแต่ปี 1992')}</h2>
      <Duel a={nm(a)} b={nm(b)} colors={[kits[0], kits[1]]} rows={[
        { k: 'up', l: t('Finished higher', 'จบอันดับเหนือกว่า'), a: up, b: both.length - up, sub: t(`${both.length} seasons together`, `อยู่ลีกด้วยกัน ${both.length} ฤดูกาล`) },
        { k: 'n', l: t('Premier League seasons', 'จำนวนฤดูกาลในลีก'), a: x.n, b: y.n }, { k: 'avg', l: t('Average points', 'แต้มเฉลี่ย'), a: x.avg, b: y.avg, show: (v) => n2(v) }, { k: 'best', l: t('Best finish', 'อันดับดีที่สุด'), a: x.best, b: y.best, low: true },
      ]} />
    </section>
  );
}
