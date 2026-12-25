'use client';

import { fmtDate, load, useFile, useQuery, useT, writeQuery } from '../_lib/client';
import { playerKey } from '../_lib/key';
import { seasonName, useSeason } from '../_lib/season';
import { clubName } from '../_lib/theme';
import { ClubLabel, ClubLink, Crest, Notice, PlayerLink, Tabs } from './bits';
import { DASH, DataTable, Figure, HBars, Missing, Pills, RateTabs, Reset, SearchBox, Select, Skeleton, n2, useRate, type Col } from './kit';
import { OPTA, OPTA_LOW } from './optaNames';

type Row = Record<string, string | number | null | undefined>;
type Payload = Record<string, Record<string, Row[]>> & { lastUpdated?: string };
interface Cat { v: string; en: string; th: string; subs: string[] }

const TEAMS: Cat[] = [
  { v: 'attack', en: 'Attack', th: 'เกมรุก', subs: ['overall', 'non_pen', 'set_piece', 'misc'] }, { v: 'defending', en: 'Defence', th: 'เกมรับ', subs: ['overall', 'non_pen', 'set_piece', 'misc'] },
  { v: 'possession', en: 'Possession', th: 'การครองบอล', subs: ['overall'] }, { v: 'sequences', en: 'Build-up and pressing', th: 'จังหวะบุกและเพรส', subs: ['overall'] }, { v: 'misc', en: 'Fouls and cards', th: 'ฟาวล์และใบ', subs: ['overall'] },
];
const PLAYERS: Cat[] = [
  { v: 'attack', en: 'Attack', th: 'เกมรุก', subs: ['overall', 'nonPenalty'] }, { v: 'possession', en: 'Possession', th: 'การครองบอล', subs: ['chanceCreation', 'passing'] }, { v: 'carries', en: 'Carries', th: 'การพาบอล', subs: ['overall'] },
  { v: 'defending', en: 'Defence', th: 'เกมรับ', subs: ['overall', 'discipline'] }, { v: 'goalkeeping', en: 'Goalkeeping', th: 'ผู้รักษาประตู', subs: ['overall'] },
];
const SUBS: Record<string, [string, string]> = {
  overall: ['Overall', 'ภาพรวม'], non_pen: ['Without penalties', 'ไม่รวมจุดโทษ'], nonPenalty: ['Without penalties', 'ไม่รวมจุดโทษ'], set_piece: ['Set pieces', 'ลูกตั้งเตะ'], misc: ['Other', 'อื่น ๆ'],
  chanceCreation: ['Chance creation', 'การสร้างโอกาส'], passing: ['Passing', 'การจ่าย'], discipline: ['Discipline', 'วินัย'],
};
const SKIP = new Set(['player_id', 'team_id', 'player_uuid', 'team_uuid', 'contestantName', 'contestantClubName', 'contestantShortName', 'contestantCode', 'first_name', 'last_name', 'date_of_birth', 'player', 'team', 'squad_position', 'squad_position_detailed']);
/** Shown as they are: context, percentages and figures that are already an average. */
const CONTEXT = new Set(['played', 'apps', 'mins_played', 'age', 'shirt_number', 'team_mins']);
const MEANS = new Set(['chances_per_100_pass', 'goals_prevented_rate', 'xg_per_shot', 'xg_per_shot_against', 'np_xg_per_shot', 'dist_per_carry', 'dist_per_progressive_carry', 'ppda', 'start_distance', 'direct_speed_for', 'passes_for', 'seq_time_for']);
const NONE: Row[] = [];
const isPc = (k: string) => /_perc(_against)?$/.test(k) || ['accuracy', 'shot_conv', 'shot_conv_against', 'np_shot_conv', 'chances_sp_op_ratio'].includes(k);
const fixed = (k: string) => CONTEXT.has(k) || MEANS.has(k) || isPc(k) || k.includes('vs_xg');
const POS = { GK: 'Goalkeeper', DEF: 'Defender', MID: 'Midfielder', FWD: 'Forward' } as const;
const DETAIL: Record<string, string> = { 'Attacking Midfielder': 'กลางรุก', 'Wing Back': 'วิงแบ็ก', 'Central Defender': 'เซ็นเตอร์', 'Full Back': 'แบ็ก', Winger: 'ปีก', Striker: 'กองหน้า', 'Defensive Midfielder': 'กลางรับ', 'Central Midfielder': 'กลาง', 'Second Striker': 'หน้าต่ำ', Goalkeeper: 'ผู้รักษาประตู', Defender: 'กองหลัง', Midfielder: 'กองกลาง', Forward: 'กองหน้า' };
const DEFAULT: Record<string, string> = { attack: 'goals', possession: 'pos_perc', sequences: 'high_turnovers', misc: 'fouls_won', carries: 'progressive_carries', goalkeeping: 'saves_made' };

export function Opta({ seasons }: { seasons: string[] }) {
  const { lang, t } = useT();
  const { season: picked } = useSeason();
  const season = seasons.includes(picked) ? picked : seasons.at(-1) ?? '';
  const [who, setWho] = useQuery('who', '');
  const kind = who === 'players' ? 'players' : 'teams';
  const [f, retry] = useFile(season ? `${kind}-${season}` : null, loadOpta);
  const at = f.state === 'ok' ? f.data.lastUpdated : undefined;
  return (
    <>
      <header className="dx-pagehead">
        <div className="dx-wrap dx-pagehead-in">
          <h1>{t('Opta stats', 'สถิติ Opta')}</h1>
          <p>
            {t(`Every pass, duel and shot counted by Opta in the Premier League, ${seasonName(season)}.`, `ทุกจังหวะจ่าย ดวล และยิงที่ Opta บันทึกในพรีเมียร์ลีก ${seasonName(season)}`)}
            {at && ` ${t(`Updated ${fmtDate(at, lang, { day: 'numeric', month: 'long' })}.`, `อัปเดต ${fmtDate(at, lang, { day: 'numeric', month: 'long' })}`)}`}
            {season !== picked && ` ${t(`These figures do not exist for ${seasonName(picked)}, so the page stays on ${seasonName(season)}.`, `ไม่มีข้อมูลนี้ของ ${seasonName(picked)} จึงแสดง ${seasonName(season)}`)}`}
          </p>
          <Tabs label={t('Teams or players', 'ทีมหรือนักเตะ')} value={kind} onChange={(v) => { setWho(v === 'players' ? v : ''); writeQuery({ cat: null, part: null, by: null, team: null, pos: null, apps: null, q: null }); }} options={[{ v: 'teams', label: t('Teams', 'ทีม') }, { v: 'players', label: t('Players', 'นักเตะ') }]} />
        </div>
      </header>
      {f.state === 'loading' ? <div className="dx-wrap dx-stack"><Skeleton h={560} /></div>
        : f.state === 'error' ? <Notice title={t('Opta figures could not be loaded', 'โหลดสถิติ Opta ไม่ได้')} action={<button type="button" className="dx-btn dx-btn-solid" onClick={retry}>{t('Try again', 'ลองใหม่')}</button>} />
          : <Board key={kind} d={f.data} kind={kind} season={season} />}
    </>
  );
}
const loadOpta = (k: string) => load<Payload>(`/data/analyst/${k}.json`);

function Board({ d, kind, season }: { d: Payload; kind: 'teams' | 'players'; season: string }) {
  const { lang, t } = useT();
  const { map } = useSeason();
  const cats = kind === 'teams' ? TEAMS : PLAYERS;
  const [c] = useQuery('cat', cats[0].v);
  const cat = cats.find((x) => x.v === c) ?? cats[0];
  const subs = cat.subs.filter((s) => d[cat.v]?.[s]?.length);
  const [p, setPart] = useQuery('part', '');
  const part = subs.includes(p) ? p : subs[0] ?? '';
  const [rate, setRate] = useRate();
  const [by, setBy] = useQuery('by', '');
  const [team, setTeam] = useQuery('team', '');
  const [pos, setPos] = useQuery('pos', '');
  const [apps, setApps] = useQuery('apps', '');
  const [q, setQ] = useQuery('q', '');
  const all = d[cat.v]?.[part] ?? NONE;
  const slugs = Object.fromEntries(Object.values(map).flatMap((x) => [[x.name, x.slug], [x.short, x.slug]]));
  const slug = (r: Row) => slugs[String(r.contestantClubName)] ?? slugs[String(r.contestantShortName)] ?? '';
  const clubText = (r: Row) => clubName(map[slug(r)], lang, true) || String(r.contestantShortName ?? '');
  const min = Math.max(0, parseInt(apps, 10) || 0);
  const has = q.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const rows = kind === 'teams' ? all : all.filter((r) =>
    (!pos || r.squad_position === POS[pos as keyof typeof POS]) && (!team || slug(r) === team) && Number(r.apps ?? 0) >= min
    && (!has || String(r.player).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().includes(has)));
  const keys = [...new Set(all.flatMap((r) => Object.keys(r)))].filter((k) => !SKIP.has(k));
  const stats = keys.filter((k) => !CONTEXT.has(k));
  const start = stats.includes(DEFAULT[cat.v]) ? DEFAULT[cat.v] : stats[0];
  const key = stats.includes(by) ? by : start;
  const say = (k: string) => { const l = OPTA[k]; return l ? t(l[0], l[1]) : k.replace(/_/g, ' '); };
  const val = (r: Row, k: string): number | null => {
    const v = r[k];
    if (typeof v !== 'number' || !Number.isFinite(v)) return null;
    if (!rate || fixed(k)) return v;
    const by = kind === 'teams' ? Number(r.played) : Number(r.mins_played) / 90;
    return by ? v / by : null;
  };
  // a column shows whole numbers only when every value in it is whole
  const whole = Object.fromEntries(keys.map((k) => [k, !isPc(k) && all.every((r) => { const v = val(r, k); return v == null || Number.isInteger(v); })]));
  const show = (r: Row, k: string) => { const v = val(r, k); return v == null ? DASH : whole[k] ? v.toLocaleString('en-GB') : isPc(k) ? `${n2(v)}%` : n2(v); };
  const id = (r: Row) => String(kind === 'teams' ? r.team_id : r.player_id);
  const low = OPTA_LOW.test(key);
  // a rate over a few minutes would top every ranking
  const enough = kind === 'players' && (rate || isPc(key) || MEANS.has(key)) ? Math.max(...all.map((r) => Number(r.mins_played ?? 0))) * 0.3 : 0;
  const ranked = rows.filter((r) => val(r, key) != null && Number(r.mins_played ?? 1e9) >= enough).sort((a, b) => (val(b, key)! - val(a, key)!) * (low && kind === 'teams' ? -1 : 1));
  const top = kind === 'teams' ? ranked : ranked.slice(0, 15);
  const playerCell = (r: Row) => {
    const s = slug(r), name = String(r.player ?? DASH);
    const body = <span className="dx-opta-p"><Crest slug={s || null} size={24} /><span>{name}<small>{clubText(r)}{r.shirt_number != null && t(`, number ${r.shirt_number}`, ` เบอร์ ${r.shirt_number}`)}</small></span></span>;
    return s ? <PlayerLink club={s} k={playerKey(name)} season={season}>{body}</PlayerLink> : body;
  };
  const cols: Col<Row>[] = [
    ...(kind === 'players' ? [{ k: 'pos', h: t('Position', 'ตำแหน่ง'), left: true, v: (r: Row) => { const s = String(r.squad_position_detailed || r.squad_position || ''); return lang === 'th' ? DETAIL[s] ?? s : s; } }] : []),
    ...keys.filter((k) => k !== 'shirt_number').map((k): Col<Row> => ({ k, h: say(k), low: OPTA_LOW.test(k), v: (r) => val(r, k), f: (r) => show(r, k), heat: kind === 'teams' && !CONTEXT.has(k) })),
  ];
  const unit = !rate || fixed(key) ? '' : kind === 'teams' ? t(' a match', ' ต่อนัด') : t(' per 90 minutes', ' ต่อ 90 นาที');
  const lead = top[0];
  const teams = [...new Set(all.map(slug).filter(Boolean))].map((s) => ({ v: s, label: clubName(map[s], lang, true) })).sort((a, b) => a.label.localeCompare(b.label));

  return (
    <div className="dx-wrap dx-stack">
      <section>
        <Pills label={t('Topic', 'หมวด')} value={cat.v} onChange={(v) => writeQuery({ cat: v === cats[0].v ? null : v, part: null, by: null })} options={cats.map((x) => ({ v: x.v, label: t(x.en, x.th) }))} />
        <div className="dx-ctrls">
          {subs.length > 1 && <Tabs label={t('Part', 'ส่วนย่อย')} value={part} onChange={(v) => { setPart(v); setBy(''); }} options={subs.map((s) => ({ v: s, label: t(...(SUBS[s] ?? [s, s])) }))} />}
          <RateTabs per={rate} onChange={setRate} unit={kind === 'teams' ? t('Per match', 'ต่อนัด') : t('Per 90 minutes', 'ต่อ 90 นาที')} />
        </div>
        {kind === 'players' && (
          <div className="dx-ctrls">
            <SearchBox value={q} onChange={setQ} label={t('Player name', 'ชื่อนักเตะ')} />
            {cat.v !== 'goalkeeping' && <Select label={t('Position', 'ตำแหน่ง')} value={pos} onChange={setPos} options={[{ v: '', label: t('All positions', 'ทุกตำแหน่ง') }, { v: 'GK', label: t('Goalkeepers', 'ผู้รักษาประตู') }, { v: 'DEF', label: t('Defenders', 'กองหลัง') }, { v: 'MID', label: t('Midfielders', 'กองกลาง') }, { v: 'FWD', label: t('Forwards', 'กองหน้า') }].filter((o) => o.v !== 'GK' || all.some((r) => r.squad_position === 'Goalkeeper'))} />}
            <Select label={t('Club', 'สโมสร')} value={team} onChange={setTeam} options={[{ v: '', label: t('All clubs', 'ทุกสโมสร') }, ...teams]} />
            <label className="dx-field-l"><span>{t('Appearances, at least', 'ลงเล่นอย่างน้อย (นัด)')}</span><input className="dx-input dx-opta-n" type="number" inputMode="numeric" min={0} max={38} value={apps} placeholder="0" onChange={(e) => setApps(e.target.value)} /></label>
            <Reset keys={['q', 'pos', 'team', 'apps']} show={!!(q || pos || team || apps)} />
          </div>
        )}
      </section>
      <Figure level={2} file={`opta-${kind}-${key}`} title={`${say(key)}${unit}`}
        side={<Select hideLabel label={t('Measure to rank', 'เลือกตัวชี้วัด')} value={key} onChange={(v) => setBy(v === start ? '' : v)} options={stats.map((k) => ({ v: k, label: say(k) }))} />}
        lede={lead && (kind === 'teams' ? t(`${clubText(lead)} lead with ${show(lead, key)}.${low ? ' Lowest first.' : ''}`, `${clubText(lead)} นำที่ ${show(lead, key)}${low ? ' เรียงจากน้อยไปมาก' : ''}`)
          : t(`${lead.player} leads with ${show(lead, key)}.${enough ? ` Only players with at least ${Math.round(enough)} minutes are ranked here.` : ''}`, `${lead.player} นำที่ ${show(lead, key)}${enough ? ` จัดอันดับเฉพาะคนที่เล่นอย่างน้อย ${Math.round(enough)} นาที` : ''}`))}>
        {top.length ? <HBars wide={kind === 'players'} items={top.map((r) => ({
          k: id(r), v: val(r, key), color: map[slug(r)]?.color ?? '#777777', show: show(r, key),
          name: kind === 'teams' ? <ClubLink slug={slug(r)} view="season" season={season}><ClubLabel club={map[slug(r)]} size={22} /></ClubLink> : playerCell(r),
        }))} /> : <Missing>{t('Nobody matches these filters.', 'ไม่มีนักเตะตามตัวกรองนี้')}</Missing>}
      </Figure>
      <Figure level={2} file={`opta-${kind}-${cat.v}-${part}`} title={t('All figures', 'ตัวเลขทั้งหมด')} lede={kind === 'teams' ? t('Green is near the best in the league, red near the worst. Press a column to sort.', 'เขียวใกล้ดีที่สุดในลีก แดงใกล้ท้ายสุด กดหัวคอลัมน์เพื่อเรียง') : t(`${rows.length} players. Press a column to sort.`, `${rows.length} คน กดหัวคอลัมน์เพื่อเรียง`)}>
        <DataTable key={`${cat.v}${part}`} rows={rows} cols={cols} id={id} limit={kind === 'players' ? 40 : undefined} head={kind === 'teams' ? t('Club', 'สโมสร') : t('Player', 'นักเตะ')} initial={{ k: kind === 'teams' ? key : 'apps', dir: kind === 'teams' && low ? -1 : 1 }}
          name={(r) => (kind === 'teams' ? <ClubLink slug={slug(r)} view="season" season={season}><ClubLabel club={map[slug(r)]} size={22} /></ClubLink> : playerCell(r))} />
      </Figure>
      <p className="dx-note">{t('Source: The Analyst (Opta), league matches only. Percentages and figures that are already averages stay the same in both views.', 'ที่มา The Analyst (Opta) เฉพาะเกมลีก ค่าร้อยละและค่าเฉลี่ยอยู่แล้วจะไม่ถูกหารซ้ำ')}</p>
    </div>
  );
}
