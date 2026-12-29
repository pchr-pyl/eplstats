'use client';

import { useState, type CSSProperties } from 'react';
import { useMedia, useT } from '../lib/client';
import type { MatchFile, Side } from '../lib/types';
import { Tabs, shirtName } from './bits';

export interface Shot { minute: number; side: Side; player: string; x: number; y: number; xg: number | null; goal: boolean; own: boolean; result?: string; situation?: string | null; body?: string | null }
/** All shots of a match in one frame: x 0-100 towards goal, y 0 on the attacker's left. */
export function shotsOf(m: MatchFile): Shot[] {
  if (m.shots?.length) {
    // Understat (seasons before 2026/27) counts y from the attacker's right
    const flip = m.season < '2026';
    return m.shots.map((s) => ({ minute: s.minute, side: s.side, player: s.player, x: s.x * 100, y: flip ? 100 - s.y * 100 : s.y * 100, xg: s.xg, goal: s.result === 'Goal', own: s.result === 'OwnGoal', result: s.result, situation: s.situation, body: s.shotType }));
  }
  return (m.tactical?.shots ?? []).map((s) => ({ ...s, goal: s.isGoal, own: s.result === 'OwnGoal' }));
}

export type Pt = [number, number];
/** Full-pitch point (0-100 both ways, home attacks right) to screen; portrait turns it so home attacks up. */
const turn = (p: Pt, portrait: boolean): Pt => (portrait ? [p[1], 100 - p[0]] : p);
/** Attack-frame point of either side to the shared full pitch. */
const shared = (side: Side, x: number, y: number): Pt => (side === 'home' ? [x, y] : [100 - x, 100 - y]);

export function PitchLines({ portrait }: { portrait: boolean }) {
  return (
    <svg className="dx-pitch-lines" viewBox={portrait ? '0 0 680 1050' : '0 0 1050 680'} aria-hidden>
      <g transform={portrait ? 'rotate(-90) translate(-1050 0)' : undefined} fill="none" stroke="currentColor" strokeWidth="2.5">
        <rect x="1.5" y="1.5" width="1047" height="677" />
        <path d="M525 0V680M0 138.5H165V541.5H0M0 248.5H55V431.5H0M165 267A91.5 91.5 0 0 1 165 413M1050 138.5H885V541.5H1050M1050 248.5H995V431.5H1050M885 267A91.5 91.5 0 0 0 885 413" />
        <circle cx="525" cy="340" r="91.5" />
      </g>
      <g fill="currentColor">
        {[110, 525, 940].map((x) => {
          const [cx, cy] = portrait ? [340, 1050 - x] : [x, 340];
          return <circle key={x} cx={cx} cy={cy} r="5" />;
        })}
      </g>
    </svg>
  );
}

type Layer = 'lineup' | 'passing' | 'shots' | 'territory';

export function TacticalPitch({ m, colors, names }: {
  m: MatchFile; colors: Record<Side, CSSProperties>; names: Record<Side, string>;
}) {
  const { t } = useT();
  const portrait = useMedia('(max-width: 700px)');
  const [side, setSide] = useState<Side>('home');
  const [pick, setPick] = useState<number | null>(null);
  const tac = m.tactical;
  const net = tac?.passNetwork;
  const shots = shotsOf(m);
  const terr = tac?.territory;
  const [picked, setLayer] = useState<Layer | null>(null);
  const some = (['home', 'away'] as Side[]).some((s) => m.pitch?.[s]?.length);
  const layer: Layer = picked ?? (some ? 'lineup' : shots.length ? 'shots' : terr ? 'territory' : 'lineup');
  const at = (p: Pt) => {
    const [x, y] = turn(p, portrait);
    return { '--x': x, '--y': y } as CSSProperties;
  };

  const dots = (['home', 'away'] as Side[]).flatMap((s) =>
    (m.pitch?.[s] ?? []).map((p) => {
      const node = net?.[s]?.nodes.find((n) => String(n.number) === p.number);
      // keepers sit on the goal line in the source; pull them in so their names fit
      const line: Pt = s === 'home' ? [Math.max(8, p.left ?? 0), p.top] : [100 - Math.max(8, p.right ?? 0), p.top];
      const avg = node ? shared(s, node.x, node.y) : null;
      return { s, p, line, avg, passes: node?.passes ?? 0 };
    }));
  const maxPass = Math.max(1, ...dots.map((d) => d.passes));

  const edges = net?.[side]?.edges ?? [];
  const nodeAt = new Map((net?.[side]?.nodes ?? []).map((n) => [n.number, turn(shared(side, n.x, n.y), portrait)]));
  const maxEdge = Math.max(1, ...edges.map((e) => e.count));
  const evs = marksOf(m);
  const best = [...edges].sort((a, b) => b.count - a.count)[0];
  const nm = (num?: number) => shirtName(net?.[side]?.nodes.find((n) => n.number === num)?.fullName ?? net?.[side]?.nodes.find((n) => n.number === num)?.player ?? '');
  const sel = pick != null ? shots[pick] : null;
  const xg = (s: Side) => shots.filter((x) => x.side === s).reduce((a, x) => a + (x.xg ?? 0), 0);

  if (!some && !shots.length && !terr && !net)
    return (
      <section>
        <h2>{t('On the pitch', 'บนสนาม')}</h2>
        <p className="dx-none">{t('Positions and shots were not recorded for this match.', 'นัดนี้ไม่มีข้อมูลตำแหน่งและการยิง')}</p>
      </section>
    );
  return (
    <section className="dx-tac">
      <div className="dx-sechead">
        <h2>{t('On the pitch', 'บนสนาม')}</h2>
        <Tabs<Layer>
          label={t('Pitch view', 'มุมมองสนาม')} value={layer} onChange={(v) => { setLayer(v); setPick(null); }}
          options={[
            { v: 'lineup', label: t('Line-ups', 'ตัวจริง'), off: !dots.length },
            { v: 'passing', label: t('Passing', 'การจ่ายบอล'), off: !net },
            { v: 'shots', label: t('Shots', 'การยิง'), off: !shots.length },
            { v: 'territory', label: t('Territory', 'พื้นที่'), off: !terr },
          ]}
        />
      </div>

      <div className="dx-pitch" data-layer={layer} data-portrait={portrait || undefined}>
        {terr && (
          <div className="dx-terr" aria-hidden style={{ '--cols': portrait ? terr.rows : terr.cols } as CSSProperties}>
            {(portrait
              ? Array.from({ length: terr.cols }, (_, c) => terr.grid.map((r) => r[terr.cols - 1 - c])).flat()
              : terr.grid.flat()
            ).map((v, i) => (
              <i key={i} style={{ ...colors[v >= 0 ? 'home' : 'away'], '--o': Math.min(1, Math.abs(v)) } as CSSProperties} />
            ))}
          </div>
        )}
        <PitchLines portrait={portrait} />
        <svg className="dx-edges" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden style={colors[side]}>
          {layer === 'passing' && edges.map((e, i) => {
            const a = nodeAt.get(e.from), b = nodeAt.get(e.to);
            if (!a || !b) return null;
            const w = e.count / maxEdge;
            return <line key={`${side}${i}`} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} strokeWidth={1 + w * 7} strokeOpacity={0.18 + w * 0.7} />;
          })}
        </svg>
        <div className="dx-dots">
          {dots.map(({ s, p, line, avg, passes }) => {
            const passing = layer === 'passing';
            const off = layer === 'shots' || layer === 'territory' || (passing && (s !== side || !avg));
            return (
              <span
                key={`${s}${p.number}${p.name}`} className="dx-man" data-off={off || undefined} aria-hidden={off || undefined}
                style={{ ...colors[s], ...at(passing && avg ? avg : line), '--s': passing ? 0.8 + (passes / maxPass) * 0.55 : 1 } as CSSProperties}
              >
                <b>{p.number}</b><small>{shirtName(p.name)}</small>
                {layer === 'lineup' && <Marks e={evs[s].get(p.name)} />}
              </span>
            );
          })}
        </div>
        {layer === 'shots' && (
          <div className="dx-shots">
            {shots.map((s, i) => (
              <button
                key={i} type="button" className="dx-shot" data-goal={s.goal || s.own || undefined} aria-pressed={pick === i}
                style={{ ...colors[s.side], ...at(shared(s.side, s.x, s.y)), '--r': Math.sqrt(s.xg ?? 0.02), '--k': Math.min(i, 20) } as CSSProperties}
                onClick={() => setPick(pick === i ? null : i)}
                onPointerEnter={(e) => e.pointerType === 'mouse' && setPick(i)}
                onFocus={() => setPick(i)}
                aria-label={`${s.minute}' ${s.player}${s.goal ? t(', goal', ' ประตู') : ''}${s.xg != null ? `, xG ${s.xg.toFixed(2)}` : ''}`}
              />
            ))}
          </div>
        )}
      </div>

      <div className="dx-tac-cap" aria-live="polite">
        {layer === 'lineup' && (
          <p>
            <Key style={colors.home}>{names.home} {m.home.formation ?? ''}</Key>
            <Key style={colors.away}>{names.away} {m.away.formation ?? ''}</Key>
          </p>
        )}
        {layer === 'passing' && net && (
          <>
            <Tabs<Side> label={t('Team', 'ทีม')} value={side} onChange={setSide} options={[{ v: 'home', label: names.home }, { v: 'away', label: names.away }]} />
            <p>
              {t('Average positions', 'ตำแหน่งเฉลี่ย')}{net[side]?.cutoffMinute != null ? t(` up to minute ${net[side].cutoffMinute}`, ` ถึงนาทีที่ ${net[side].cutoffMinute}`) : ''}.{' '}
              {best && t(`Most used pass: ${nm(best.from)} to ${nm(best.to)}, ${best.count} times.`, `คู่ที่จ่ายหากันมากสุด: ${nm(best.from)} ไป ${nm(best.to)} ${best.count} ครั้ง`)}
            </p>
          </>
        )}
        {layer === 'shots' && (
          <p>
            {sel ? (
              <><b>{sel.minute}&apos; {sel.player}</b> {shotWords(sel, t)}</>
            ) : (
              <>
                <Key style={colors.home}>{names.home} xG {xg('home').toFixed(2)}</Key>
                <Key style={colors.away}>{names.away} xG {xg('away').toFixed(2)}</Key>
                <span>{t('Bigger means a better chance. Filled means a goal.', 'วงใหญ่คือโอกาสดีกว่า วงทึบคือประตู')}</span>
              </>
            )}
          </p>
        )}
        {layer === 'territory' && terr && (
          <p>
            <Key style={colors.home}>{names.home}{terr.fieldTilt ? ` ${terr.fieldTilt.home.toFixed(2)}%` : ''}</Key>
            <Key style={colors.away}>{names.away}{terr.fieldTilt ? ` ${terr.fieldTilt.away.toFixed(2)}%` : ''}</Key>
            <span>{t('Colour shows who had more of the ball in each zone. The percentage is field tilt.', 'สีบอกว่าใครเล่นบอลในโซนนั้นมากกว่า ตัวเลขคือ field tilt')}</span>
          </p>
        )}
        {!shots.length && <p className="dx-note">{t('Shot locations are not available for this match.', 'นัดนี้ยังไม่มีข้อมูลตำแหน่งการยิง')}</p>}
      </div>
    </section>
  );
}

type T = (en: string, th: string) => string;
const RESULT: Record<string, [string, string]> = {
  Goal: ['Goal', 'ประตู'], OwnGoal: ['Own goal', 'ทำเข้าประตูตัวเอง'], SavedShot: ['Saved', 'โดนเซฟ'], AttemptSaved: ['Saved', 'โดนเซฟ'], BlockedShot: ['Blocked', 'โดนบล็อก'],
  MissedShots: ['Off target', 'หลุดกรอบ'], Miss: ['Off target', 'หลุดกรอบ'], ShotOnPost: ['Hit the woodwork', 'ชนเสาหรือคาน'], Post: ['Hit the woodwork', 'ชนเสาหรือคาน'], Shot: ['No goal', 'ไม่เป็นประตู'],
};
const FROM: Record<string, [string, string]> = {
  OpenPlay: ['open play', 'จังหวะเปิดเกม'], RegularPlay: ['open play', 'จังหวะเปิดเกม'], FromCorner: ['corner', 'ลูกเตะมุม'], SetPiece: ['set piece', 'ลูกตั้งเตะ'], ThrowInSetPiece: ['throw-in', 'ลูกทุ่ม'],
  DirectFreekick: ['direct free kick', 'ฟรีคิกโดยตรง'], FreeKick: ['free kick', 'ฟรีคิก'], Penalty: ['penalty', 'จุดโทษ'], FastBreak: ['counter-attack', 'สวนกลับ'],
};
const BODY: Record<string, [string, string]> = { RightFoot: ['right foot', 'เท้าขวา'], LeftFoot: ['left foot', 'เท้าซ้าย'], Head: ['header', 'โหม่ง'], Header: ['header', 'โหม่ง'], OtherBodyPart: ['other body part', 'ส่วนอื่นของร่างกาย'], OtherBodyParts: ['other body part', 'ส่วนอื่นของร่างกาย'] };
export const shotResult = (s: Shot, t: T) => (s.goal ? t('Goal', 'ประตู') : s.result && RESULT[s.result] ? t(...RESULT[s.result]) : t('No goal', 'ไม่เป็นประตู'));
export const shotFrom = (s: Shot, t: T) => (s.situation && FROM[s.situation] ? t(...FROM[s.situation]) : null);
export const shotBody = (s: Shot, t: T) => (s.body && BODY[s.body] ? t(...BODY[s.body]) : null);
const shotWords = (s: Shot, t: T) => [shotResult(s, t), shotFrom(s, t), shotBody(s, t), s.xg != null ? `xG ${s.xg.toFixed(2)}` : null].filter(Boolean).join(', ');

export interface Mark { goals: number; card: 'yellow' | 'red' | null; off: string | null; on: string | null }
/** Goals, cards and substitutions per player. */
export function marksOf(m: MatchFile): Record<Side, Map<string, Mark>> {
  const out = { home: new Map<string, Mark>(), away: new Map<string, Mark>() };
  const at = (s: Side, n?: string) => { if (!n) return null; const e = out[s].get(n) ?? { goals: 0, card: null, off: null, on: null }; out[s].set(n, e); return e; };
  for (const e of m.events) {
    const p = at(e.side, e.player);
    if (p && (e.type === 'goal' || e.type === 'pen_goal')) p.goals++;
    if (p && e.type === 'yellow' && !p.card) p.card = 'yellow';
    if (p && (e.type === 'red' || e.type === 'second_yellow')) p.card = 'red';
    if (e.type === 'sub') { const a = at(e.side, e.playerOut), b = at(e.side, e.playerIn); if (a) a.off = e.minute; if (b) b.on = e.minute; }
  }
  return out;
}
export function Marks({ e }: { e: Mark | undefined }) {
  const { t } = useT();
  if (!e) return null;
  return (
    <span className="dx-marks-m">
      {e.goals > 0 && <i className="dx-mk-goal" role="img" aria-label={t(`${e.goals} goals`, `${e.goals} ประตู`)}>{e.goals > 1 ? e.goals : ''}</i>}
      {e.card && <i className={`dx-mk-${e.card}`} role="img" aria-label={e.card === 'red' ? t('red card', 'ใบแดง') : t('yellow card', 'ใบเหลือง')} />}
      {e.on && <em>{t('on', 'เข้า')} {e.on}&apos;</em>}
      {e.off && <em>{t('off', 'ออก')} {e.off}&apos;</em>}
    </span>
  );
}

export function Key({ style, children }: { style: CSSProperties; children: React.ReactNode }) {
  return <span className="dx-key"><i style={style} aria-hidden />{children}</span>;
}
