'use client';
/// <reference types="react/canary" />

import { ViewTransition, useEffect, useMemo, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import type { LeagueMwWeek } from '@/lib/types';
import { fmtDate, useFlip, useT } from '../lib/client';
import { toRows } from '../lib/league';
import { useSeason } from '../lib/season';
import { clubName, clubVars } from '../lib/theme';
import type { HomeData, Row, ViewKey, Zone } from '../lib/types';
import { ClubLink, Crest, MatchLink, ResultMark, Tabs } from './bits';
import { SearchBox, n2, plus } from './kit';

type Col = 'mp' | 'w' | 'd' | 'l' | 'gf' | 'ga' | 'gd' | 'pts' | 'xg' | 'xga' | 'xgd' | 'xpts' | 'luck';
const val = (r: Row, c: Col): number =>
  c === 'gd' ? r.gf - r.ga : c === 'xgd' ? (r.xg ?? 0) - (r.xga ?? 0) : c === 'luck' ? r.pts - (r.xpts ?? 0) : r[c] ?? 0;
const LOW: Col[] = ['l', 'ga', 'xga'];

export function Standings({ data, wk, setWk, weeks }: { data: HomeData; wk: number; setWk: (w: number) => void; weeks: LeagueMwWeek[] | null }) {
  const { lang, t } = useT();
  const { map } = useSeason();
  const [view, setView] = useState<ViewKey>('all');
  const [play, setPlay] = useState(false);
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<{ c: Col; dir: 1 | -1 } | null>(null);

  // During a partially completed matchweek, the latest aggregate table
  // already includes its finished matches even though `data.week` remains
  // the last fully completed week. Label that live snapshot by the upcoming
  // fixture week so it cannot look like the earlier replay snapshot.
  const currentWeek = data.next?.wk ?? data.week;
  const live = wk >= currentWeek;
  const at = live ? currentWeek : wk;
  const week = live ? null : weeks?.find((x) => x.wk === at);
  const wait = !live && !weeks;
  const xg = view === 'xg';
  const table = useMemo(() => {
    const now = week ? toRows(week.views[view]) : data.views[view];
    const before = view !== 'all' ? [] : live ? data.prev ?? weeks?.find((x) => x.wk === at - 1)?.views.all.map((r) => r.slug) ?? [] : weeks?.find((x) => x.wk === at - 1)?.views.all.map((r) => r.slug) ?? [];
    let list = now.map((r, i) => {
      const p = before.indexOf(r.s);
      return { r, rank: i + 1, move: p < 0 ? 0 : p - i };
    });
    const s = q.trim().toLowerCase();
    if (s) list = list.filter(({ r }) => [map[r.s]?.name, map[r.s]?.th, map[r.s]?.short].some((n) => n?.toLowerCase().includes(s)));
    if (sort) list.sort((a, b) => (val(b.r, sort.c) - val(a.r, sort.c)) * sort.dir || a.rank - b.rank);
    return list;
  }, [data, view, week, weeks, live, at, sort, q, map]);
  const body = useFlip<HTMLTableSectionElement>(table);

  useEffect(() => {
    if (!play || !weeks) return;
    const id = setTimeout(() => {
      if (wk >= data.week) setPlay(false);
      else setWk(wk + 1);
    }, wk >= data.week ? 0 : 750);
    return () => clearTimeout(id);
  }, [play, wk, weeks, data.week, setWk]);

  const zones: Record<string, Zone> = week ? week.zones : data.zones;
  const has = (z: Zone) => Object.values(zones).includes(z);
  const form = week ? Object.fromEntries(Object.entries(week.form).map(([k, l]) => [k, l.map((f) => ({ r: f.result as string, id: null as string | null, opp: f.opponent, gf: f.gf, ga: f.ga, at: f.venue as string }))])) : data.form;

  const head = (c: Col, short: string, full: string, wide = false) => {
    const on = sort?.c === c;
    const first: 1 | -1 = LOW.includes(c) ? -1 : 1;
    return (
      <th scope="col" className={wide ? 'dx-wide' : undefined} aria-sort={on ? (sort.dir === 1 ? 'descending' : 'ascending') : undefined}>
        <button
          type="button" title={full} aria-label={full} data-on={on || undefined}
          onClick={() => setSort(!on ? { c, dir: first } : sort.dir === first ? { c, dir: -first as 1 | -1 } : null)}
        >
          {short}
        </button>
      </th>
    );
  };
  const nextOn = live && Object.keys(data.upcoming).length > 0;

  return (
    <section id="table" className="dx-standings">
      <div className="dx-sechead">
        <h2>{t('Table', 'ตารางคะแนน')}</h2>
        <Tabs
          label={t('Matches counted', 'นัดที่นำมาคิด')} value={view} onChange={(v) => { setView(v); setSort(null); }}
          options={[
            { v: 'all', label: t('All', 'ทั้งหมด') }, { v: 'home', label: t('Home', 'เหย้า') },
            { v: 'away', label: t('Away', 'เยือน') }, { v: 'last5', label: t('Last 5', '5 นัดหลัง') },
            { v: 'xg', label: 'xG', off: !data.views.xg.length },
          ]}
        />
      </div>

      <div className="dx-replay">
        <button
          type="button" className="dx-playbtn"
          aria-label={play ? t('Pause', 'หยุด') : t('Replay the season', 'เล่นย้อนดูทั้งฤดูกาล')}
          onClick={() => {
            if (play) return setPlay(false);
            setWk(wk >= data.week ? 1 : wk);
            setSort(null);
            setPlay(true);
          }}
        >
          {play ? <Pause size={16} aria-hidden /> : <Play size={16} aria-hidden />}
          <span>{play ? t('Pause', 'หยุด') : t('Replay season', 'ย้อนดูฤดูกาล')}</span>
        </button>
        <input
          type="range" min={1} max={Math.max(1, currentWeek)} value={at}
          aria-label={t('Matchweek', 'นัดที่')}
          onChange={(e) => { setPlay(false); setWk(+e.target.value); }}
        />
        <output>{wait ? t('Loading', 'กำลังโหลด') : t(`After matchweek ${at}`, `หลังนัดที่ ${at}`)}</output>
      </div>
      <div className="dx-ctrls"><SearchBox value={q} onChange={setQ} label={t('Filter clubs', 'กรองสโมสร')} /></div>

      {!table.length ? <p className="dx-none">{q ? t('No club with that name.', 'ไม่พบสโมสรชื่อนี้') : t('No table for this matchweek.', 'ไม่มีตารางของนัดนี้')}</p> : (
        <table className="dx-table" data-xg={xg || undefined}>
          <thead>
            <tr>
              <th scope="col"><span className="dx-sr">{t('Position', 'อันดับ')}</span></th>
              <th scope="col" className="dx-l">{t('Club', 'สโมสร')}</th>
              {head('mp', t('P', 'แข่ง'), t('Played', 'แข่ง'), xg)}
              {xg ? (
                <>
                  {head('xg', 'xG', t('Expected goals', 'ประตูที่คาดหวัง'))}
                  {head('xga', 'xGA', t('Expected goals against', 'ประตูที่คาดว่าจะเสีย'))}
                  {head('xgd', 'xGD', t('Expected goal difference', 'ผลต่าง xG'), true)}
                  {head('xpts', 'xPts', t('Expected points', 'แต้มที่คาดหวัง'))}
                  {head('pts', t('Pts', 'แต้ม'), t('Points', 'คะแนน'), true)}
                  {head('luck', t('Pts−xPts', 'แต้ม−xPts'), t('Points minus expected points', 'แต้มจริงลบแต้มที่คาดหวัง'), true)}
                </>
              ) : (
                <>
                  {head('w', t('W', 'ชนะ'), t('Won', 'ชนะ'), true)}
                  {head('d', t('D', 'เสมอ'), t('Drawn', 'เสมอ'), true)}
                  {head('l', t('L', 'แพ้'), t('Lost', 'แพ้'), true)}
                  {head('gf', t('GF', 'ได้'), t('Goals for', 'ประตูได้'), true)}
                  {head('ga', t('GA', 'เสีย'), t('Goals against', 'ประตูเสีย'), true)}
                  {head('gd', t('GD', '+/-'), t('Goal difference', 'ผลต่างประตู'))}
                  {head('pts', t('Pts', 'แต้ม'), t('Points', 'คะแนน'))}
                  <th scope="col" className="dx-wide dx-formcol">{t('Form', 'ฟอร์ม')}</th>
                  {nextOn && <th scope="col" className="dx-wide">{t('Next', 'ถัดไป')}</th>}
                </>
              )}
            </tr>
          </thead>
          <tbody ref={body} data-wait={wait || undefined}>
            {table.map(({ r, rank, move }) => {
              const club = map[r.s];
              const gd = r.gf - r.ga;
              const up = data.upcoming[r.s];
              return (
                <tr key={r.s} data-flip={r.s} data-zone={view === 'all' ? zones[r.s] ?? undefined : undefined} style={clubVars(club?.color ?? '#777777')}>
                  <td className="dx-pos">
                    {rank}
                    {move !== 0 && (
                      <span className={move > 0 ? 'dx-up' : 'dx-down'}>
                        <span className="dx-sr">{move > 0 ? t(`up ${move}`, `ขึ้น ${move}`) : t(`down ${-move}`, `ลง ${-move}`)}</span>
                      </span>
                    )}
                  </td>
                  <th scope="row">
                    <ClubLink slug={r.s} className="dx-clublabel">
                      <ViewTransition name={`crest-${r.s}`} share="dx-morph" default="none">
                        <span className="dx-inl"><Crest slug={r.s} size={28} /></span>
                      </ViewTransition>
                      <span className="dx-trunc">{clubName(club, lang, true)}</span>
                    </ClubLink>
                  </th>
                  {xg ? (
                    <>
                      <td className="dx-wide">{r.mp}</td>
                      <td>{n2(r.xg)}</td>
                      <td>{n2(r.xga)}</td>
                      <td className="dx-wide">{r.xg == null || r.xga == null ? '—' : plus(r.xg - r.xga)}</td>
                      <td className="dx-pts">{n2(r.xpts)}</td>
                      <td className="dx-wide">{r.pts}</td>
                      <td className="dx-wide">{r.xpts == null ? '—' : plus(r.pts - r.xpts)}</td>
                    </>
                  ) : (
                    <>
                      <td>{r.mp}</td>
                      <td className="dx-wide">{r.w}</td>
                      <td className="dx-wide">{r.d}</td>
                      <td className="dx-wide">{r.l}</td>
                      <td className="dx-wide">{r.gf}</td>
                      <td className="dx-wide">{r.ga}</td>
                      <td>{gd > 0 ? `+${gd}` : gd}</td>
                      <td className="dx-pts">{r.pts}</td>
                      <td className="dx-wide dx-formcol">
                        <span className="dx-form">
                          {(form[r.s] ?? []).map((f, i) => {
                            const mark = <span title={`${f.gf}–${f.ga} ${clubName(map[f.opp], lang, true)}`}><ResultMark r={f.r} /></span>;
                            return f.id ? <MatchLink key={i} id={f.id}>{mark}</MatchLink> : <span key={i}>{mark}</span>;
                          })}
                        </span>
                      </td>
                      {nextOn && (
                        <td className="dx-wide">
                          {up ? <span className="dx-nextopp" title={`${clubName(map[up.opponent], lang)} ${fmtDate(up.date, lang)}`}><Crest slug={up.opponent} size={24} /><small>{up.venue === 'H' ? t('H', 'ย') : t('A', 'ยอ')}</small><span className="dx-sr">{clubName(map[up.opponent], lang)}</span></span> : '—'}
                        </td>
                      )}
                    </>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      {view === 'all' && (
        <ul className="dx-legend">
          {has('cl') && <li data-zone="cl">{t('Champions League', 'แชมเปียนส์ลีก')}</li>}
          {has('el') && <li data-zone="el">{t('Europa League', 'ยูโรปาลีก')}</li>}
          {has('ecl') && <li data-zone="ecl">{t('Conference League', 'คอนเฟอเรนซ์ลีก')}</li>}
          {has('rel') && <li data-zone="rel">{t('Relegation', 'ตกชั้น')}</li>}
          {data.projected && <li>{t('European places are a projection until the cups finish.', 'โควตายุโรปเป็นการคาดการณ์จนกว่าบอลถ้วยจะจบ')}</li>}
        </ul>
      )}
      {xg && <p className="dx-note">{t('Expected goals from Understat. xPts is what those chances would earn on average.', 'ข้อมูล xG จาก Understat ส่วน xPts คือแต้มเฉลี่ยที่ควรได้จากโอกาสเหล่านั้น')}</p>}
    </section>
  );
}
