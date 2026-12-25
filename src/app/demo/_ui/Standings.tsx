'use client';
/// <reference types="react/canary" />

import { ViewTransition, useEffect, useMemo, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { useFlip, useT } from '../_lib/client';
import { clubName, clubVars } from '../_lib/theme';
import type { HomeData, Row, ViewKey } from '../_lib/types';
import { ClubLink, Crest, MatchLink, ResultMark, Tabs } from './bits';

type Col = 'mp' | 'w' | 'd' | 'l' | 'gf' | 'ga' | 'gd' | 'pts';
const val = (r: Row, c: Col) => (c === 'gd' ? r.gf - r.ga : r[c]);
const LOW: Col[] = ['l', 'ga'];

export function Standings({ data }: { data: HomeData }) {
  const { lang, t } = useT();
  const [view, setView] = useState<ViewKey>('all');
  const [wk, setWk] = useState(data.week);
  const [play, setPlay] = useState(false);
  const [sort, setSort] = useState<{ c: Col; dir: 1 | -1 } | null>(null);

  const live = wk === data.week;
  const table = useMemo(() => {
    const at = (w: number) => (w === data.week ? data.views[view] : data.weeks.find((x) => x.wk === w)?.views[view]) ?? [];
    const now = at(wk);
    const before = wk > 1 && view === 'all' ? at(wk - 1) : [];
    const list = now.map((r, i) => {
      const p = before.findIndex((x) => x.s === r.s);
      return { r, rank: i + 1, move: p < 0 ? 0 : p - i };
    });
    if (sort) list.sort((a, b) => (val(b.r, sort.c) - val(a.r, sort.c)) * sort.dir || a.rank - b.rank);
    return list;
  }, [data, view, wk, sort]);
  const body = useFlip<HTMLTableSectionElement>(table);

  useEffect(() => {
    if (!play) return;
    const id = setTimeout(() => {
      if (wk >= data.week) setPlay(false);
      else setWk(wk + 1);
    }, wk >= data.week ? 0 : 750);
    return () => clearTimeout(id);
  }, [play, wk, data.week]);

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

  return (
    <section id="table" className="dx-standings">
      <div className="dx-sechead">
        <h2>{t('Table', 'ตารางคะแนน')}</h2>
        <Tabs
          label={t('Matches counted', 'นัดที่นำมาคิด')} value={view} onChange={setView}
          options={[
            { v: 'all', label: t('All', 'ทั้งหมด') }, { v: 'home', label: t('Home', 'เหย้า') },
            { v: 'away', label: t('Away', 'เยือน') }, { v: 'last5', label: t('Last 5', '5 นัดหลัง') },
          ]}
        />
      </div>

      <div className="dx-replay">
        <button
          type="button" className="dx-playbtn"
          aria-label={play ? t('Pause', 'หยุด') : t('Replay the season', 'เล่นย้อนดูทั้งฤดูกาล')}
          onClick={() => {
            if (play) return setPlay(false);
            if (wk >= data.week) setWk(data.weeks[0]?.wk ?? data.week);
            setSort(null);
            setPlay(true);
          }}
        >
          {play ? <Pause size={16} aria-hidden /> : <Play size={16} aria-hidden />}
          <span>{play ? t('Pause', 'หยุด') : t('Replay season', 'ย้อนดูฤดูกาล')}</span>
        </button>
        <input
          type="range" min={data.weeks[0]?.wk ?? data.week} max={data.week} value={wk}
          aria-label={t('Matchweek', 'นัดที่')}
          onChange={(e) => { setPlay(false); setWk(+e.target.value); }}
        />
        <output>{t(`After matchweek ${wk}`, `หลังนัดที่ ${wk}`)}</output>
      </div>

      <table className="dx-table">
        <thead>
          <tr>
            <th scope="col"><span className="dx-sr">{t('Position', 'อันดับ')}</span></th>
            <th scope="col" className="dx-l">{t('Club', 'สโมสร')}</th>
            {head('mp', t('P', 'แข่ง'), t('Played', 'แข่ง'))}
            {head('w', t('W', 'ชนะ'), t('Won', 'ชนะ'), true)}
            {head('d', t('D', 'เสมอ'), t('Drawn', 'เสมอ'), true)}
            {head('l', t('L', 'แพ้'), t('Lost', 'แพ้'), true)}
            {head('gf', t('GF', 'ได้'), t('Goals for', 'ประตูได้'), true)}
            {head('ga', t('GA', 'เสีย'), t('Goals against', 'ประตูเสีย'), true)}
            {head('gd', t('GD', '+/-'), t('Goal difference', 'ผลต่างประตู'))}
            {head('pts', t('Pts', 'แต้ม'), t('Points', 'คะแนน'))}
            <th scope="col" className="dx-wide dx-formcol">{t('Form', 'ฟอร์ม')}</th>
          </tr>
        </thead>
        <tbody ref={body}>
          {table.map(({ r, rank, move }) => {
            const club = data.clubs[r.s];
            const gd = r.gf - r.ga;
            return (
              <tr key={r.s} data-flip={r.s} data-zone={view === 'all' && live ? data.zones[r.s] ?? undefined : undefined} style={clubVars(club.color)}>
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
                <td>{r.mp}</td>
                <td className="dx-wide">{r.w}</td>
                <td className="dx-wide">{r.d}</td>
                <td className="dx-wide">{r.l}</td>
                <td className="dx-wide">{r.gf}</td>
                <td className="dx-wide">{r.ga}</td>
                <td>{gd > 0 ? `+${gd}` : gd}</td>
                <td className="dx-pts">{r.pts}</td>
                <td className="dx-wide dx-formcol">
                  {live && (
                    <span className="dx-form">
                      {(data.form[r.s] ?? []).map((f, i) =>
                        f.id ? <MatchLink key={i} id={f.id}><ResultMark r={f.r} /></MatchLink> : <ResultMark key={i} r={f.r} />)}
                    </span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {view === 'all' && live && (
        <ul className="dx-legend">
          <li data-zone="cl">{t('Champions League', 'แชมเปียนส์ลีก')}</li>
          <li data-zone="el">{t('Europa League', 'ยูโรปาลีก')}</li>
          <li data-zone="rel">{t('Relegation', 'ตกชั้น')}</li>
        </ul>
      )}
    </section>
  );
}
