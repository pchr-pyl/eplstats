'use client';

import { useMemo } from 'react';
import type { ManagerSpell, StartHistory, StorylinesData } from '@/lib/storylines';
import { loadDemo, useFile, useQuery, useT } from '../_lib/client';
import { seasonName, useSeason } from '../_lib/season';
import { clubName, clubVars } from '../_lib/theme';
import { ClubLabel } from './bits';
import { BarChart } from './charts';
import { DataTable, Figure, HBars, Missing, Select, Skeleton, n2, type Col } from './kit';

const get = () => loadDemo<StorylinesData | null>('storylines');
const good = (s: StartHistory) => s.tag?.startsWith('best');

function useTag() {
  const { t } = useT();
  return (s: StartHistory) => {
    const y = s.since ? seasonName(s.since) : '';
    switch (s.tag) {
      case 'best': return t('Best start yet', 'ออกสตาร์ตดีที่สุด');
      case 'bestEq': return t('Equals the best start', 'เท่ากับที่ดีที่สุด');
      case 'bestSince': return t(`Best since ${y}`, `ดีที่สุดตั้งแต่ ${y}`);
      case 'worst': return t('Worst start yet', 'ออกสตาร์ตแย่ที่สุด');
      case 'worstEq': return t('Equals the worst start', 'เท่ากับที่แย่ที่สุด');
      case 'worstSince': return t(`Worst since ${y}`, `แย่ที่สุดตั้งแต่ ${y}`);
      default: return null;
    }
  };
}

export function StartsThen() {
  const { lang, t } = useT();
  const { map } = useSeason();
  const [f] = useFile('storylines', get);
  const [pick, setClub] = useQuery('start', '');
  const tag = useTag();
  const nm = (s: string) => clubName(map[s], lang, true) || s;
  const d = f.state === 'ok' ? f.data : null;
  const rows = useMemo(() => {
    const o = (s: StartHistory) => (s.tag === 'worst' || s.tag === 'best' ? 0 : s.tag === 'worstEq' || s.tag === 'bestEq' ? 1 : s.tag ? 2 : 3);
    return [...(d?.starts ?? [])].sort((a, b) => o(a) - o(b) || a.slug.localeCompare(b.slug));
  }, [d]);
  if (f.state === 'loading') return <Skeleton h={480} />;
  const s = d?.starts.find((x) => x.slug === (pick || d.headlines.find((h) => h.type === 'start')?.slug)) ?? d?.starts[0];
  if (!d || !s) return <Missing>{t('The history could not be loaded.', 'โหลดข้อมูลอดีตไม่ได้')}</Missing>;
  const x = s.history.map((h) => seasonName(h.season));
  const cur = s.history.map((h) => h.season === s.current.season);
  const cols: Col<StartHistory>[] = [
    { k: 'pts', h: t('Points', 'แต้ม'), v: (r) => r.current.pts }, { k: 'rank', h: t('Among own starts', 'เทียบสตาร์ตของตัวเอง'), v: (r) => r.rank / r.seasons, f: (r) => t(`${r.rank} of ${r.seasons}`, `${r.rank} จาก ${r.seasons}`), low: true },
    { k: 'tag', h: t('Note', 'หมายเหตุ'), left: true, v: tag, f: (r) => <span className={good(r) ? 'dx-tone-up' : r.tag ? 'dx-tone-down' : ''}>{tag(r) ?? ''}</span> },
  ];
  return (
    <section>
      <Figure level={2} labels title={t(`The first ${s.n} matches, season by season`, `${s.n} นัดแรกของทุกฤดูกาล`)} file={`start-${s.slug}`}
        lede={t(`${nm(s.slug)} have ${s.current.pts} points, number ${s.rank} of their ${s.seasons} Premier League starts.${tag(s) ? ` ${tag(s)}.` : ''}`, `${nm(s.slug)} มี ${s.current.pts} แต้ม เป็นอันดับ ${s.rank} จาก ${s.seasons} ฤดูกาลในพรีเมียร์ลีก ${tag(s) ?? ''}`)}
        side={<Select hideLabel label={t('Club', 'สโมสร')} value={s.slug} onChange={setClub} options={d.starts.map((r) => ({ v: r.slug, label: nm(r.slug) })).sort((a, b) => a.label.localeCompare(b.label))} />}>
        {(l) => <BarChart stack name={t('Points after the same number of matches', 'แต้มหลังจำนวนนัดเท่ากัน')} labels={l} x={x} xFull={(i) => { const h = s.history[i]; return t(`${x[i]}: won ${h.w}, drew ${h.d}, lost ${h.l}, goals ${h.gf}–${h.ga}`, `${x[i]}: ชนะ ${h.w} เสมอ ${h.d} แพ้ ${h.l} ประตู ${h.gf}–${h.ga}`); }}
          series={[{ k: 'now', name: t('This season', 'ฤดูกาลนี้'), color: map[s.slug]?.color ?? '#777777', v: s.history.map((h, i) => (cur[i] ? h.pts : null)) }, { k: 'then', name: t('Earlier seasons', 'ฤดูกาลก่อน'), color: map[s.slug]?.color ?? '#777777', faint: true, v: s.history.map((h, i) => (cur[i] ? null : h.pts)) }]} />}
      </Figure>
      <Figure title={t('All clubs against their own past', 'ทุกสโมสรเทียบอดีตของตัวเอง')} file="starts">
        <DataTable rows={rows} cols={cols} id={(r) => r.slug} head={t('Club', 'สโมสร')} rowAttr={(r) => ({ 'data-me': r.slug === s.slug ? '' : undefined })} name={(r) => <button type="button" className="dx-dt-x" onClick={() => setClub(r.slug)}><ClubLabel club={map[r.slug]} size={22} /></button>} />
      </Figure>
      <p className="dx-note">{t(`Compared with every Premier League season since ${d.coverageFrom}/${String(+d.coverageFrom + 1).slice(2)}. Best and worst need at least three earlier seasons.`, `เทียบทุกฤดูกาลพรีเมียร์ลีกตั้งแต่ ${d.coverageFrom}/${String(+d.coverageFrom + 1).slice(2)} จะระบุดีที่สุดหรือแย่ที่สุดเมื่อมีฤดูกาลก่อนหน้าอย่างน้อย 3 ฤดูกาล`)}</p>
    </section>
  );
}

export function ManagersThen() {
  const { lang, t } = useT();
  const { map } = useSeason();
  const [f] = useFile('storylines', get);
  const [pick, setClub] = useQuery('manager', '');
  if (f.state !== 'ok' || !f.data) return null;
  const d = f.data;
  const list = d.managers.filter((m) => m.previous.length);
  const s = list.find((m) => m.slug === pick) ?? list[0];
  if (!s) return null;
  const nm = (x: string) => clubName(map[x], lang, true) || x;
  const who = (m: ManagerSpell) => (lang === 'th' && m.nameTh ? m.nameTh : m.name);
  const time = (m: ManagerSpell) => `${m.from.slice(0, 4)}–${m.to ? m.to.slice(0, 4) : t('now', 'ปัจจุบัน')}`;
  const rows = [s.current, ...s.previous].map((m, i) => ({ m, i }));
  const color = map[s.slug]?.color ?? '#777777';
  const cols: Col<(typeof rows)[number]>[] = [
    { k: 'n', h: t('Matches', 'นัด'), v: (r) => r.m.n }, { k: 'w', h: t('Won', 'ชนะ'), v: (r) => r.m.w }, { k: 'd', h: t('Drew', 'เสมอ'), v: (r) => r.m.d }, { k: 'l', h: t('Lost', 'แพ้'), v: (r) => r.m.l },
    { k: 'pts', h: t('Points', 'แต้ม'), v: (r) => r.m.pts, best: true }, { k: 'ppg', h: t('A match', 'ต่อนัด'), full: t('Points a match', 'แต้มต่อนัด'), v: (r) => r.m.ppg, dec: 2, best: true }, { k: 'from', h: t('In charge', 'ช่วงเวลา'), left: true, v: (r) => r.m.from, f: (r) => time(r.m) },
  ];
  const short = rows.some((r) => r.i && r.m.n < s.n);
  return (
    <section style={clubVars(color)}>
      <Figure level={2} title={t(`The first ${s.n} league matches in charge`, `${s.n} นัดแรกในลีกของแต่ละกุนซือ`)} file={`managers-${s.slug}`} lede={t(`${who(s.current)} at ${nm(s.slug)}, against the managers before them.`, `${who(s.current)} ที่ ${nm(s.slug)} เทียบกับคนก่อนหน้า`)}
        side={<Select hideLabel label={t('Club and manager', 'สโมสรและกุนซือ')} value={s.slug} onChange={setClub} options={list.map((m) => ({ v: m.slug, label: `${nm(m.slug)}, ${who(m.current)}` })).sort((a, b) => a.label.localeCompare(b.label))} />}>
        <HBars wide max={3} items={rows.map((r) => ({ k: `${r.m.name}${r.m.from}`, name: <>{who(r.m)}{r.m.interim ? t(' (interim)', ' (ชั่วคราว)') : ''}</>, sub: `${time(r.m)}${r.i && r.m.n < s.n ? t(`, only ${r.m.n} matches`, ` คุมแค่ ${r.m.n} นัด`) : ''}`, v: r.m.ppg, color: r.i ? 'var(--ink-2)' : color, show: n2(r.m.ppg) }))} />
        <DataTable rows={rows} cols={cols} id={(r) => `${r.m.name}${r.m.from}`} head={t('Manager', 'กุนซือ')} name={(r) => who(r.m)} rowAttr={(r) => ({ 'data-me': r.i ? undefined : '' })} />
      </Figure>
      <p className="dx-note">{t(`Bars show points a match out of three. ${short ? 'Shorter spells are shown in full. ' : ''}Interim spells and spells that began before ${d.coverageFrom} are left out.`, `แท่งคือแต้มต่อนัดจากเต็ม 3 ${short ? 'ช่วงที่สั้นกว่าแสดงทั้งหมด ' : ''}ไม่รวมกุนซือชั่วคราวและช่วงที่เริ่มก่อนปี ${d.coverageFrom}`)}</p>
    </section>
  );
}
