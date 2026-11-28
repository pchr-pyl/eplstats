'use client';

import { useMemo, useState } from 'react';
import { Check, Copy, History, Newspaper, UserRound } from 'lucide-react';
import { ClubCrest } from '@/components/LeagueHome';
import { fmt } from '@/lib/format';
import { seasonShort } from '@/lib/stats';
import type { ClubIndexEntry } from '@/lib/types';
import type { StartTag, StorylinesData } from '@/lib/storylines';

type Props = { data: StorylinesData; clubs: Map<string, ClubIndexEntry>; th: boolean };
const SITE = 'https://eplstats.pages.dev/insights/';

function useNames(clubs: Map<string, ClubIndexEntry>, th: boolean) {
  return (slug: string) => { const c = clubs.get(slug); return th && c?.nameTh ? c.nameTh : c?.shortName ?? c?.name ?? slug; };
}

const TAG_STYLE: Record<Exclude<StartTag, null>, { cls: string; en: string; th: string }> = {
  best: { cls: 'bg-success text-white', en: 'Best ever', th: 'ดีที่สุด' },
  bestEq: { cls: 'bg-success/20 text-success', en: '= Best', th: 'เท่าดีที่สุด' },
  bestSince: { cls: 'bg-success/15 text-success', en: 'Best since', th: 'ดีสุดตั้งแต่' },
  worst: { cls: 'bg-danger text-white', en: 'Worst ever', th: 'แย่ที่สุด' },
  worstEq: { cls: 'bg-danger/20 text-danger', en: '= Worst', th: 'เท่าแย่ที่สุด' },
  worstSince: { cls: 'bg-danger/15 text-danger', en: 'Worst since', th: 'แย่สุดตั้งแต่' },
};

/* ------------------------------------------------------------------ Headlines */
export function StorylineHeadlines({ data, clubs, th }: Props) {
  const tx = (en: string, t: string) => (th ? t : en);
  const name = useNames(clubs, th);
  const [copied, setCopied] = useState<number | null>(null);
  if (!data.headlines.length) return null;
  const copy = async (i: number, text: string) => {
    try { await navigator.clipboard.writeText(`${text}\n${SITE}`); setCopied(i); setTimeout(() => setCopied(null), 1500); } catch { /* clipboard blocked */ }
  };
  return (
    <section id="storylines" className="scroll-mt-24 rounded-2xl border border-border bg-surface p-5 sm:p-6">
      <div className="flex flex-wrap items-end justify-between gap-2 border-b border-border pb-4">
        <div>
          <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-muted"><Newspaper size={13} />{tx('Auto storylines', 'ประเด็นข่าวอัตโนมัติ')} · MW{data.mw}</p>
          <h2 className="mt-0.5 font-display text-lg font-bold text-primary sm:text-xl">{tx('Records & talking points this week', 'สถิติที่เป็นข่าวได้สัปดาห์นี้')}</h2>
        </div>
        <p className="text-xs text-muted">{tx(`Premier League data since ${data.coverageFrom}-${String(+data.coverageFrom + 1).slice(2)}`, `ข้อมูลพรีเมียร์ลีกตั้งแต่ ${data.coverageFrom}-${String(+data.coverageFrom + 1).slice(2)}`)}</p>
      </div>
      <ul className="mt-4 grid gap-3 md:grid-cols-2">
        {data.headlines.map((h, i) => {
          const text = th ? h.th : h.en;
          const hot = h.score >= 80;
          return (
            <li key={i} className={`flex items-start gap-3 rounded-xl border p-3.5 ${hot ? 'border-brand/40 bg-brand-soft/40' : 'border-border bg-bg-secondary/50'}`}>
              <ClubCrest slug={h.slug} size={28} />
              <div className="min-w-0 flex-1">
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted">
                  {h.type === 'start' ? tx('Season start', 'สตาร์ตฤดูกาล') : tx('Manager', 'กุนซือ')} · {name(h.slug)}
                </p>
                <p className="mt-0.5 text-sm font-semibold leading-snug text-primary">{text}</p>
              </div>
              <button type="button" onClick={() => copy(i, text)} title={tx('Copy text + link', 'คัดลอกข้อความ + ลิงก์')} className="shrink-0 rounded-md p-1.5 text-muted hover:bg-surface hover:text-brand">
                {copied === i ? <Check size={15} className="text-success" /> : <Copy size={15} />}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/* --------------------------------------------------------- Start vs history */
export function StartVsHistory({ data, clubs, th }: Props) {
  const tx = (en: string, t: string) => (th ? t : en);
  const name = useNames(clubs, th);
  const firstTagged = data.headlines.find(h => h.type === 'start')?.slug;
  const [club, setClub] = useState(firstTagged ?? data.starts[0]?.slug ?? '');
  const sel = data.starts.find(s => s.slug === club) ?? data.starts[0];
  const rows = useMemo(() => [...data.starts].sort((a, b) => {
    const order = (t: StartTag) => (t === 'worst' || t === 'best' ? 0 : t === 'worstEq' || t === 'bestEq' ? 1 : t ? 2 : 3);
    return order(a.tag) - order(b.tag) || a.slug.localeCompare(b.slug);
  }), [data.starts]);
  if (!sel) return null;
  const maxPts = Math.max(...sel.history.map(h => h.pts), 1);
  const tagLabel = (t: StartTag, since: string | null) => {
    if (!t) return null;
    const s = TAG_STYLE[t];
    return <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${s.cls}`}>{tx(s.en, s.th)}{(t === 'bestSince' || t === 'worstSince') && since ? ` ${seasonShort(since)}` : ''}</span>;
  };
  return (
    <section id="start-history" className="scroll-mt-24 rounded-2xl border border-border bg-surface p-5 sm:p-6">
      <div className="border-b border-border pb-4">
        <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-muted"><History size={13} />{tx('Season start vs history', 'สตาร์ตฤดูกาลเทียบอดีต')}</p>
        <h2 className="mt-0.5 font-display text-lg font-bold text-primary sm:text-xl">{tx('Points after the same number of games, every season', 'แต้มหลังลงเตะจำนวนนัดเท่ากัน ทุกฤดูกาล')}</h2>
        <p className="mt-1 text-xs text-secondary">{tx('Each club’s first N Premier League games this season vs its first N in every PL season since ', 'เทียบ N นัดแรกฤดูกาลนี้ กับ N นัดแรกของทุกฤดูกาลพรีเมียร์ลีกของทีมนั้นตั้งแต่ ')}{data.coverageFrom}-{String(+data.coverageFrom + 1).slice(2)}</p>
      </div>
      <div className="mt-4 grid gap-5 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <div className="flex flex-wrap items-center gap-2">
            <ClubCrest slug={sel.slug} size={24} />
            <select value={sel.slug} onChange={e => setClub(e.target.value)} className="rounded-lg border border-border bg-bg-secondary px-2 py-1.5 text-sm text-primary">
              {[...data.starts].sort((a, b) => name(a.slug).localeCompare(name(b.slug))).map(s => <option key={s.slug} value={s.slug}>{name(s.slug)}</option>)}
            </select>
            {tagLabel(sel.tag, sel.since)}
            <span className="text-xs text-muted">{tx(`after ${sel.n} games · ranks ${sel.rank}/${sel.seasons}`, `หลัง ${sel.n} นัด · อันดับ ${sel.rank}/${sel.seasons} ฤดูกาล`)}</span>
          </div>
          <ul className="mt-4 space-y-1.5">
            {[...sel.history].reverse().map(h => {
              const cur = h.season === sel.current.season;
              return (
                <li key={h.season} className="grid grid-cols-[64px_1fr_120px] items-center gap-2 text-xs tabular-nums">
                  <span className={cur ? 'font-bold text-brand' : 'text-muted'}>{seasonShort(h.season)}</span>
                  <div className="h-5 rounded bg-bg-secondary">
                    <div className={`flex h-5 items-center justify-end rounded pr-1.5 text-[10px] font-bold ${cur ? 'bg-brand text-white' : 'bg-border text-secondary'}`} style={{ width: `${Math.max((h.pts / maxPts) * 100, 6)}%` }}>{h.pts}</div>
                  </div>
                  <span className="text-muted">{h.w}-{h.d}-{h.l} · {h.gf}:{h.ga}</span>
                </li>
              );
            })}
          </ul>
          <p className="mt-2 text-[11px] text-muted">{tx('Bar = points, right = W-D-L · goals for:against. Only seasons the club spent in the Premier League.', 'แท่ง = แต้ม ด้านขวา = ชนะ-เสมอ-แพ้ · ได้:เสีย เฉพาะฤดูกาลที่อยู่ในพรีเมียร์ลีก')}</p>
        </div>
        <div className="lg:col-span-5">
          <div className="max-h-[440px] overflow-y-auto rounded-xl border border-border">
            <table className="w-full text-xs tabular-nums">
              <thead className="sticky top-0 bg-bg-secondary text-[10px] font-bold uppercase tracking-wider text-muted">
                <tr><th className="px-2 py-1.5 text-left">{tx('Club', 'สโมสร')}</th><th className="px-2 py-1.5">{tx('Pts', 'แต้ม')}</th><th className="px-2 py-1.5">{tx('Rank', 'อันดับ')}</th><th className="px-2 py-1.5 text-left">{tx('Flag', 'สถานะ')}</th></tr>
              </thead>
              <tbody>
                {rows.map(s => (
                  <tr key={s.slug} onClick={() => setClub(s.slug)} className={`cursor-pointer border-t border-border hover:bg-bg-secondary/60 ${s.slug === sel.slug ? 'bg-brand-soft/40' : ''}`}>
                    <td className="px-2 py-1.5"><span className="flex items-center gap-1.5 whitespace-nowrap font-semibold text-primary"><ClubCrest slug={s.slug} size={16} />{name(s.slug)}</span></td>
                    <td className="px-2 py-1.5 text-center">{s.current.pts}</td>
                    <td className="px-2 py-1.5 text-center text-muted">{s.rank}/{s.seasons}</td>
                    <td className="px-2 py-1.5">{tagLabel(s.tag, s.since)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-[11px] text-muted">{tx('Rank 1 = best start of all seasons compared. Best/worst flags need at least 3 earlier seasons.', 'อันดับ 1 = สตาร์ตดีที่สุดในทุกฤดูกาลที่เทียบ ป้ายดีสุด/แย่สุดต้องมีข้อมูลก่อนหน้าอย่างน้อย 3 ฤดูกาล')}</p>
        </div>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------- Manager tracker */
export function ManagerTracker({ data, clubs, th }: Props) {
  const tx = (en: string, t: string) => (th ? t : en);
  const name = useNames(clubs, th);
  const list = data.managers.filter(m => m.previous.length > 0);
  const [club, setClub] = useState(list[0]?.slug ?? '');
  const sel = list.find(m => m.slug === club) ?? list[0];
  if (!sel) return null;
  const spells = [{ ...sel.current, isCur: true }, ...sel.previous.map(p => ({ ...p, isCur: false }))];
  const maxPpg = Math.max(...spells.map(s => s.ppg ?? 0), 0.01);
  const mName = (s: { name: string; nameTh: string | null }) => (th && s.nameTh ? s.nameTh : s.name);
  const period = (from: string, to: string | null) => `${from.slice(0, 7)} → ${to ? to.slice(0, 7) : tx('now', 'ปัจจุบัน')}`;
  return (
    <section id="manager-tracker" className="scroll-mt-24 rounded-2xl border border-border bg-surface p-5 sm:p-6">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-border pb-4">
        <div>
          <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-muted"><UserRound size={13} />{tx('Manager tracker', 'เทียบกุนซือ')}</p>
          <h2 className="mt-0.5 font-display text-lg font-bold text-primary sm:text-xl">{tx('Current manager vs predecessors after the same number of PL games', 'กุนซือปัจจุบันเทียบคนก่อนหน้า ที่จำนวนนัดพรีเมียร์ลีกเท่ากัน')}</h2>
        </div>
        <label className="flex items-center gap-2 text-xs font-bold text-muted">
          <ClubCrest slug={sel.slug} size={20} />
          <select value={sel.slug} onChange={e => setClub(e.target.value)} className="rounded-lg border border-border bg-bg-secondary px-2 py-1.5 text-sm text-primary">
            {list.map(m => <option key={m.slug} value={m.slug}>{name(m.slug)} · {mName(m.current)} ({m.n})</option>)}
          </select>
        </label>
      </div>
      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[640px] text-sm tabular-nums">
          <thead className="text-[10px] font-bold uppercase tracking-wider text-muted">
            <tr><th className="px-2 py-1.5 text-left">{tx('Manager', 'กุนซือ')}</th><th className="px-2 py-1.5 text-left">{tx('Spell', 'ช่วงคุมทีม')}</th><th className="px-2 py-1.5">{tx('Games', 'นัด')}</th><th className="px-2 py-1.5">W-D-L</th><th className="px-2 py-1.5">{tx('Pts', 'แต้ม')}</th><th className="w-[34%] px-2 py-1.5 text-left">PPG</th></tr>
          </thead>
          <tbody>
            {spells.map((s, i) => {
              const partial = !s.isCur && s.n < sel.n;
              return (
                <tr key={i} className={`border-t border-border ${s.isCur ? 'bg-brand-soft/40 font-semibold' : ''}`}>
                  <td className="px-2 py-2 text-primary">{mName(s)}{s.interim ? <span className="ml-1 text-[10px] text-muted">({tx('interim', 'ชั่วคราว')})</span> : null}</td>
                  <td className="px-2 py-2 text-xs text-muted">{period(s.from, s.to)}</td>
                  <td className="px-2 py-2 text-center">{s.n}{partial ? <span className="text-[10px] text-warning"> *</span> : null}</td>
                  <td className="px-2 py-2 text-center text-secondary">{s.w}-{s.d}-{s.l}</td>
                  <td className="px-2 py-2 text-center">{s.pts}</td>
                  <td className="px-2 py-2">
                    <div className="flex items-center gap-2">
                      <div className="h-2 flex-1 rounded bg-bg-secondary"><div className={`h-2 rounded ${s.isCur ? 'bg-brand' : 'bg-secondary/50'}`} style={{ width: `${((s.ppg ?? 0) / maxPpg) * 100}%` }} /></div>
                      <span className="w-9 text-right text-xs">{fmt(s.ppg, 2)}</span>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-[11px] text-muted">
        {tx(`Each predecessor is measured over his first ${sel.n} Premier League games in charge. `, `กุนซือแต่ละคนวัดจาก ${sel.n} นัดพรีเมียร์ลีกแรกที่คุมทีม `)}
        {spells.some(s => !s.isCur && s.n < sel.n) && tx('* fewer PL games than the current manager, shown in full. ', '* คุมพรีเมียร์ลีกน้อยกว่ากุนซือปัจจุบัน แสดงทั้งหมดที่มี ')}
        {tx(`Interim spells and spells before ${data.coverageFrom}-${String(+data.coverageFrom + 1).slice(2)} are excluded.`, `ไม่รวมกุนซือชั่วคราว และช่วงคุมทีมก่อน ${data.coverageFrom}-${String(+data.coverageFrom + 1).slice(2)}`)}
      </p>
    </section>
  );
}
