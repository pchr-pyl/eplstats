'use client';

import { useId, useMemo, useState } from 'react';
import { useI18n } from '@/i18n/I18nContext';
import { fmt } from '@/lib/format';
import { inkFor, type TeamColors, type TeamSide } from './teamColors';
import type {
  MatchDetailData,
  MomentumPoint,
  PassNetworkNode,
  TacticalLeader,
  TacticalShot,
  TerritoryData,
} from '@/lib/types';

type Side = TeamSide;

/** Optional pass links between two players of one side (kept exported for compatibility). */
export interface PassEdge { side: Side; from: string; to: string; count: number }

// Vertical pitch (68m x 105m), attacking UPWARD.
const W = 68;
const H = 105;

function num(v: string | number | null | undefined): number | null {
  if (v == null) return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  const m = String(v).match(/-?\d+(?:\.\d+)?/);
  if (!m) return null;
  const n = parseFloat(m[0]);
  return Number.isFinite(n) ? n : null;
}

function shortName(name: string): string {
  const clean = name.trim();
  if (!clean) return '';
  if (/^[A-Z]\.\s/.test(clean)) return clean;
  const parts = clean.split(/\s+/);
  if (parts.length === 1) return clean;
  return `${parts[0][0]}. ${parts.slice(1).join(' ')}`;
}

function formatCutoff(
  cutoffLabel: string | null | undefined,
  cutoffMinute: number | null | undefined,
  th: boolean,
): string | null {
  if (cutoffLabel) {
    if (!th) return cutoffLabel;
    if (/HT/i.test(cutoffLabel)) return "นาที 0' ถึงพักครึ่ง";
    const m = cutoffLabel.match(/(\d+)/g);
    if (m && m.length >= 2) return `นาที ${m[0]}' ถึง ${m[1]}'`;
    return cutoffLabel;
  }
  if (cutoffMinute != null) {
    if (cutoffMinute === 45) return th ? "นาที 0' ถึงพักครึ่ง" : "Minutes 0' to HT'";
    return th ? `นาที 0' ถึง ${cutoffMinute}'` : `Minutes 0' to ${cutoffMinute}'`;
  }
  return null;
}

/* ----------------------------------------------------- Pass Network Pitch */
interface RenderedNode {
  key: string;
  player: string;
  fullName: string;
  number: string;
  px: number;
  py: number;
  x100: number;
  y100: number;
  passes: number;
  touches: number;
  goals: number;
  card?: string;
}

interface RenderedEdge {
  aKey: string;
  bKey: string;
  aName: string;
  bName: string;
  count: number;
}

function PassNetworkPitch({
  teamName,
  formation,
  nodes,
  edges,
  cutoffText,
  isRealAvgPos,
  th,
  color,
  ink,
}: {
  teamName: string;
  formation?: string | null;
  nodes: RenderedNode[];
  edges: RenderedEdge[];
  cutoffText: string | null;
  isRealAvgPos: boolean;
  th: boolean;
  color: string;
  ink: string;
}) {
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);

  const byKey = useMemo(() => new Map(nodes.map(n => [n.key, n])), [nodes]);
  const maxVol = useMemo(
    () => Math.max(1, ...nodes.map(n => n.passes || n.touches || 1)),
    [nodes],
  );
  const maxEdge = useMemo(
    () => Math.max(1, ...edges.map(e => e.count)),
    [edges],
  );

  // Compute sleeker radii + gentle collision separation so co-located players never hide each other,
  // followed by a bounding-box-aware 2D label placement pass (rendered in a top layer).
  const layout = useMemo(() => {
    const items = nodes.map(n => {
      const vol = n.passes || n.touches || 1;
      const r = isRealAvgPos ? 2.1 + 1.65 * Math.sqrt(vol / maxVol) : 2.85;
      return {
        node: n,
        r,
        x: Math.max(r + 1.5, Math.min(W - r - 1.5, n.px)),
        y: Math.max(r + 1.5, Math.min(H - r - 1.5, n.py)),
        ox: n.px,
        oy: n.py,
      };
    });

    // Gentle iterative repulsion between overlapping circles (keeps players anchored to real avg pos)
    for (let iter = 0; iter < 24; iter++) {
      for (let i = 0; i < items.length; i++) {
        for (let j = i + 1; j < items.length; j++) {
          const a = items[i];
          const b = items[j];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const dist = Math.hypot(dx, dy) || 0.01;
          const minDist = a.r + b.r + 1.05;
          if (dist < minDist) {
            const push = (minDist - dist) * 0.52;
            const ux = dx / dist;
            const uy = dy / dist;
            a.x -= ux * push;
            a.y -= uy * push;
            b.x += ux * push;
            b.y += uy * push;
          }
        }
      }
      // Soft spring back toward true average coordinate + pitch bounds
      for (const it of items) {
        it.x += (it.ox - it.x) * 0.08;
        it.y += (it.oy - it.y) * 0.08;
        it.x = Math.max(it.r + 1.2, Math.min(W - it.r - 1.2, it.x));
        it.y = Math.max(it.r + 1.2, Math.min(H - it.r - 1.2, it.y));
      }
    }

    // Team centroid (outfield) to bias labels slightly outward into open space
    const outfield = items.filter(it => it.y < H - 18);
    const cxTeam = outfield.length ? outfield.reduce((s, it) => s + it.x, 0) / outfield.length : W / 2;
    const cyTeam = outfield.length ? outfield.reduce((s, it) => s + it.y, 0) / outfield.length : H / 2;

    // Place labels greedily (most crowded / inner players first so they claim clean pockets)
    const placedBoxes: { x1: number; y1: number; x2: number; y2: number }[] = [];
    const labelMap = new Map<string, { x: number; y: number; anchor: 'start' | 'middle' | 'end'; text: string; dist: number }>();

    const order = [...items].sort((a, b) => {
      const da = Math.hypot(a.x - cxTeam, a.y - cyTeam);
      const db = Math.hypot(b.x - cxTeam, b.y - cyTeam);
      return da - db;
    });

    for (const it of order) {
      const text = shortName(it.node.player);
      const lw = Math.max(9, text.length * 1.48);
      const lh = 3.2;
      const isGk = it.y > H - 18;

      const cands: { x: number; y: number; anchor: 'start' | 'middle' | 'end'; bias: number }[] = isGk
        ? [
            { x: it.x, y: it.y + it.r + 3.1, anchor: 'middle', bias: 0 },
            { x: it.x, y: it.y - it.r - 1.6, anchor: 'middle', bias: 1 },
          ]
        : [
            // Direct vertical
            { x: it.x, y: it.y - it.r - 1.8, anchor: 'middle', bias: 0.0 },
            { x: it.x, y: it.y + it.r + 3.2, anchor: 'middle', bias: 0.05 },
            // Left / Right side
            { x: it.x - it.r - 1.4, y: it.y + 0.8, anchor: 'end', bias: 0.2 },
            { x: it.x + it.r + 1.4, y: it.y + 0.8, anchor: 'start', bias: 0.2 },
            // Diagonal close
            { x: it.x - it.r - 1.0, y: it.y - it.r - 0.8, anchor: 'end', bias: 0.35 },
            { x: it.x + it.r + 1.0, y: it.y - it.r - 0.8, anchor: 'start', bias: 0.35 },
            { x: it.x - it.r - 1.0, y: it.y + it.r + 2.6, anchor: 'end', bias: 0.35 },
            { x: it.x + it.r + 1.0, y: it.y + it.r + 2.6, anchor: 'start', bias: 0.35 },
            // Slightly farther pockets (for dense midfield clusters)
            { x: it.x, y: it.y - it.r - 5.2, anchor: 'middle', bias: 1.2 },
            { x: it.x, y: it.y + it.r + 6.8, anchor: 'middle', bias: 1.2 },
            { x: it.x - it.r - 4.2, y: it.y - 2.2, anchor: 'end', bias: 1.3 },
            { x: it.x + it.r + 4.2, y: it.y - 2.2, anchor: 'start', bias: 1.3 },
            { x: it.x - it.r - 4.2, y: it.y + 4.2, anchor: 'end', bias: 1.3 },
            { x: it.x + it.r + 4.2, y: it.y + 4.2, anchor: 'start', bias: 1.3 },
            { x: it.x, y: it.y - it.r - 8.6, anchor: 'middle', bias: 2.2 },
            { x: it.x, y: it.y + it.r + 10.2, anchor: 'middle', bias: 2.2 },
          ];

      let best = cands[0];
      let bestCost = Infinity;
      let bestBox = { x1: 0, y1: 0, x2: 0, y2: 0 };

      for (const c of cands) {
        let x1 = c.anchor === 'middle' ? c.x - lw / 2 : c.anchor === 'start' ? c.x : c.x - lw;
        let x2 = x1 + lw;
        let adjX = c.x;
        // Clamp horizontally inside pitch margins (-2 .. W+2)
        if (x1 < -1.5) {
          const shift = -1.5 - x1;
          x1 += shift; x2 += shift; adjX += shift;
        } else if (x2 > W + 1.5) {
          const shift = W + 1.5 - x2;
          x1 += shift; x2 += shift; adjX += shift;
        }
        const y1 = c.y - lh + 0.5;
        const y2 = c.y + 0.7;

        let cost = c.bias;
        // Out of vertical pitch bounds penalty
        if (y1 < 0.5 || y2 > H - 0.5) cost += 60;

        // Slight preference for moving outward from team centroid
        const mx = (x1 + x2) / 2;
        const my = (y1 + y2) / 2;
        const outward = (mx - it.x) * (it.x - cxTeam) + (my - it.y) * (it.y - cyTeam);
        if (outward > 0) cost -= 0.18;

        // Overlap with ANY player circle
        for (const o of items) {
          const nearX = Math.max(x1, Math.min(o.x, x2));
          const nearY = Math.max(y1, Math.min(o.y, y2));
          const d = Math.hypot(o.x - nearX, o.y - nearY);
          const pad = o.r + 1.05;
          if (d < pad) cost += 40 + (pad - d) * 18;
        }

        // Overlap with any previously placed label
        for (const b of placedBoxes) {
          const ox = Math.min(x2 + 0.8, b.x2 + 0.8) - Math.max(x1 - 0.8, b.x1 - 0.8);
          const oy = Math.min(y2 + 0.5, b.y2 + 0.5) - Math.max(y1 - 0.5, b.y1 - 0.5);
          if (ox > 0 && oy > 0) cost += 55 + ox * oy * 4;
        }

        if (cost < bestCost) {
          bestCost = cost;
          best = { ...c, x: adjX };
          bestBox = { x1, y1, x2, y2 };
        }
      }

      placedBoxes.push(bestBox);
      const midX = (bestBox.x1 + bestBox.x2) / 2;
      const midY = (bestBox.y1 + bestBox.y2) / 2;
      labelMap.set(it.node.key, {
        x: best.x,
        y: best.y,
        anchor: best.anchor,
        text,
        dist: Math.hypot(midX - it.x, midY - it.y),
      });
    }

    const posMap = new Map(items.map(it => [it.node.key, it]));
    return { items, posMap, labelMap };
  }, [nodes, maxVol, isRealAvgPos]);

  const hoveredNode = hoveredKey ? byKey.get(hoveredKey) : null;
  const hoveredLinks = useMemo(() => {
    if (!hoveredKey) return [];
    return edges
      .filter(e => e.aKey === hoveredKey || e.bKey === hoveredKey)
      .map(e => ({
        partner: e.aKey === hoveredKey ? e.bName : e.aName,
        count: e.count,
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 3);
  }, [hoveredKey, edges]);

  return (
    <div className="flex flex-col">
      {/* Team Pill Header */}
      <div
        className="mb-2.5 flex items-center justify-center gap-2 rounded-full px-3 py-1.5 text-center text-xs font-bold tracking-wide shadow-xs"
        style={{ backgroundColor: color, color: ink }}
      >
        <span className="truncate">{teamName}</span>
        {formation && (
          <span className="rounded-full bg-black/20 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums">
            {formation}
          </span>
        )}
      </div>

      {/* Vertical Pitch */}
      <div className="relative overflow-hidden rounded-xl border border-border bg-bg-secondary/60 p-2">
        <svg
          viewBox={`-3 -3 ${W + 6} ${H + 6}`}
          className="mx-auto block h-auto w-full max-w-[360px] select-none"
          role="img"
          aria-label={`${teamName} ${th ? 'แผนผังการจ่ายบอล' : 'passing network'}`}
          onMouseLeave={() => setHoveredKey(null)}
        >
          {/* Crisp authentic pitch lines */}
          <g fill="none" className="stroke-border" strokeWidth="0.4">
            <rect x="0" y="0" width={W} height={H} />
            {/* Halfway line + center circle + spot */}
            <line x1="0" y1={H / 2} x2={W} y2={H / 2} />
            <circle cx={W / 2} cy={H / 2} r="9.15" />
            <circle cx={W / 2} cy={H / 2} r="0.45" className="fill-border" />
            {/* Top penalty area (attacking goal) */}
            <rect x={W / 2 - 20.16} y="0" width="40.32" height="16.5" />
            <rect x={W / 2 - 9.16} y="0" width="18.32" height="5.5" />
            <circle cx={W / 2} cy="11" r="0.4" className="fill-border" />
            <path d={`M ${W / 2 - 7.31} 16.5 A 9.15 9.15 0 0 0 ${W / 2 + 7.31} 16.5`} />
            {/* Bottom penalty area (own goal) */}
            <rect x={W / 2 - 20.16} y={H - 16.5} width="40.32" height="16.5" />
            <rect x={W / 2 - 9.16} y={H - 5.5} width="18.32" height="5.5" />
            <circle cx={W / 2} cy={H - 11} r="0.4" className="fill-border" />
            <path d={`M ${W / 2 - 7.31} ${H - 16.5} A 9.15 9.15 0 0 1 ${W / 2 + 7.31} ${H - 16.5}`} />
          </g>

          {/* Layer 1: Pass Links */}
          <g>
            {edges.map((e, i) => {
              const a = layout.posMap.get(e.aKey);
              const b = layout.posMap.get(e.bKey);
              if (!a || !b) return null;
              const ratio = e.count / maxEdge;
              const isLinked = !hoveredKey || e.aKey === hoveredKey || e.bKey === hoveredKey;
              const opacity = hoveredKey
                ? (isLinked ? Math.min(0.95, 0.45 + 0.5 * ratio) : 0.08)
                : 0.2 + 0.65 * ratio;
              const width = 0.4 + 2.1 * Math.pow(ratio, 0.9);
              return (
                <line
                  key={`${e.aKey}-${e.bKey}-${i}`}
                  x1={a.x}
                  y1={a.y}
                  x2={b.x}
                  y2={b.y}
                  stroke={color}
                  strokeOpacity={opacity}
                  strokeWidth={width}
                  strokeLinecap="round"
                  className="transition-opacity duration-150"
                >
                  <title>{`${e.aName} ↔ ${e.bName}: ${e.count} ${th ? 'ครั้ง' : 'passes'}`}</title>
                </line>
              );
            })}
          </g>

          {/* Layer 2: Player Circles */}
          <g>
            {layout.items.map(({ node: n, r, x, y }) => {
              const isFocused = hoveredKey === n.key;
              const isConnected =
                !hoveredKey ||
                isFocused ||
                edges.some(
                  e =>
                    (e.aKey === hoveredKey && e.bKey === n.key) ||
                    (e.bKey === hoveredKey && e.aKey === n.key),
                );
              return (
                <g
                  key={n.key}
                  className="cursor-pointer transition-opacity duration-150"
                  style={{ opacity: isConnected ? 1 : 0.28 }}
                  onMouseEnter={() => setHoveredKey(n.key)}
                  onClick={() => setHoveredKey(prev => (prev === n.key ? null : n.key))}
                >
                  <title>
                    {`${n.number ? `#${n.number} ` : ''}${n.fullName}${n.passes ? ` · ${n.passes} ${th ? 'จ่ายบอล' : 'passes'}` : ''}${n.touches ? ` · ${n.touches} ${th ? 'สัมผัสบอล' : 'touches'}` : ''}`}
                  </title>
                  <circle
                    cx={x}
                    cy={y}
                    r={isFocused ? r + 0.45 : r}
                    fill={color}
                    fillOpacity={0.94}
                    stroke="var(--surface)"
                    strokeWidth={isFocused ? 0.75 : 0.45}
                  />
                  {n.number && (
                    <text
                      x={x}
                      y={y + 0.95}
                      textAnchor="middle"
                      fill={ink}
                      style={{ fontSize: r >= 3.2 ? 2.8 : 2.45, fontWeight: 700 }}
                    >
                      {n.number}
                    </text>
                  )}
                  {n.goals > 0 && (
                    <circle cx={x + r * 0.74} cy={y - r * 0.74} r="1.05" fill="#16a34a" stroke="var(--surface)" strokeWidth="0.32" />
                  )}
                  {n.card && (
                    <rect
                      x={x - r * 0.92}
                      y={y - r * 0.92}
                      width="1.25"
                      height="1.7"
                      rx="0.2"
                      fill={n.card === 'yellow' ? '#facc15' : '#dc2626'}
                      stroke="var(--surface)"
                      strokeWidth="0.22"
                    />
                  )}
                </g>
              );
            })}
          </g>

          {/* Layer 3: Non-overlapping Labels on top of all circles */}
          <g className="pointer-events-none">
            {layout.items.map(({ node: n, r, x, y }) => {
              const lbl = layout.labelMap.get(n.key);
              if (!lbl) return null;
              const isFocused = hoveredKey === n.key;
              const isConnected =
                !hoveredKey ||
                isFocused ||
                edges.some(
                  e =>
                    (e.aKey === hoveredKey && e.bKey === n.key) ||
                    (e.bKey === hoveredKey && e.aKey === n.key),
                );
              const showLeader = lbl.dist > r + 4.8;
              return (
                <g key={`lbl-${n.key}`} style={{ opacity: isConnected ? 1 : 0.25 }}>
                  {showLeader && (
                    <line
                      x1={x}
                      y1={y}
                      x2={lbl.x}
                      y2={lbl.y - 1.0}
                      className="stroke-muted"
                      strokeWidth="0.3"
                      strokeOpacity="0.45"
                    />
                  )}
                  <text
                    x={lbl.x}
                    y={lbl.y}
                    textAnchor={lbl.anchor}
                    className="fill-primary"
                    stroke="var(--bg-secondary)"
                    strokeWidth="1.35"
                    strokeLinejoin="round"
                    paintOrder="stroke"
                    style={{ fontSize: 2.35, fontWeight: 600 }}
                  >
                    {lbl.text}
                  </text>
                </g>
              );
            })}
          </g>
        </svg>

        {/* Interactive Node Inspector Pill */}
        {hoveredNode && (
          <div className="mt-1.5 rounded-lg border border-border bg-surface/95 px-2.5 py-1.5 text-[11px] text-primary shadow-xs">
            <div className="flex items-center justify-between gap-2 font-semibold">
              <span className="truncate">
                {hoveredNode.number ? `#${hoveredNode.number} ` : ''}{hoveredNode.fullName}
              </span>
              {hoveredNode.passes > 0 && (
                <span className="shrink-0 tabular-nums" style={{ color }}>
                  {hoveredNode.passes} {th ? 'จ่าย' : 'passes'}
                </span>
              )}
            </div>
            {hoveredLinks.length > 0 && (
              <div className="mt-0.5 truncate text-[10px] text-muted">
                {th ? 'ส่งบ่อยสุด: ' : 'Top links: '}
                {hoveredLinks.map(l => `${shortName(l.partner)} (${l.count})`).join(', ')}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Cutoff caption */}
      <div className="mt-1.5 flex items-center justify-between px-0.5 text-[10px] text-muted">
        <span>
          {cutoffText ?? (isRealAvgPos
            ? (th ? 'ตำแหน่งเฉลี่ยจริงในเกม' : 'Average match positions')
            : (th ? 'ตำแหน่งตามแผนเริ่มต้น' : 'Starting formation positions'))}
        </span>
        {edges.length > 0 && (
          <span className="tabular-nums">
            {edges.length} {th ? 'คู่ส่งบอล' : 'links'}
          </span>
        )}
      </div>
    </div>
  );
}

/* ----------------------------------------------------- Leaderboards (Top 3) */
function Leaderboards({
  xg,
  xa,
  defActions,
  fallbackShots,
  fallbackCrosses,
  th,
  color,
  ink,
}: {
  xg: TacticalLeader[];
  xa: TacticalLeader[];
  defActions: TacticalLeader[];
  fallbackShots?: TacticalLeader[];
  fallbackCrosses?: TacticalLeader[];
  th: boolean;
  color: string;
  ink: string;
}) {
  const useFallback = !xg.length && !xa.length && ((fallbackShots?.length ?? 0) > 0 || (fallbackCrosses?.length ?? 0) > 0);

  const cards: { title: string; rows: TacticalLeader[]; dec: number }[] = useFallback
    ? [
        { title: th ? 'โอกาสยิง' : 'Shots', rows: (fallbackShots ?? []).slice(0, 3), dec: 0 },
        { title: th ? 'ครอส' : 'Crosses', rows: (fallbackCrosses ?? []).slice(0, 3), dec: 0 },
        { title: th ? 'เกมรับ' : 'Defensive Actions', rows: defActions.slice(0, 3), dec: 0 },
      ]
    : [
        { title: th ? 'Expected Goals (xG)' : 'Expected Goals', rows: xg.slice(0, 3), dec: 2 },
        { title: th ? 'Expected Assists (xA)' : 'Expected Assists', rows: xa.slice(0, 3), dec: 2 },
        { title: th ? 'เกมรับ (Defensive Actions)' : 'Defensive Actions', rows: defActions.slice(0, 3), dec: 0 },
      ];

  const hasAny = cards.some(c => c.rows.length > 0);
  if (!hasAny) return null;

  return (
    <div className="mt-3 space-y-2.5">
      {cards.map(card => (
        <div key={card.title}>
          <div
            className="rounded-full px-3 py-0.5 text-center text-[10px] font-bold tracking-wide"
            style={{ backgroundColor: color, color: ink }}
          >
            {card.title}
          </div>
          <ol className="mt-1 space-y-0.5 px-1 text-[11px]">
            {card.rows.length > 0 ? (
              card.rows.map((r, i) => (
                <li key={`${r.player}-${i}`} className="flex items-center justify-between gap-2 py-0.5">
                  <span className="flex min-w-0 items-center gap-1.5 text-primary">
                    <span className="w-3 shrink-0 text-[10px] font-semibold tabular-nums text-muted">{i + 1}</span>
                    <span className="truncate font-medium">{r.player}</span>
                  </span>
                  <span className="shrink-0 font-bold tabular-nums" style={{ color }}>
                    {card.dec > 0 ? fmt(r.value, card.dec) : Math.round(r.value)}
                  </span>
                </li>
              ))
            ) : (
              <li className="py-0.5 text-center text-[10px] text-muted">—</li>
            )}
          </ol>
        </div>
      ))}
    </div>
  );
}

/* --------------------------------------------------- Match Momentum Wave */
function smoothAreaPath(pts: { x: number; y: number }[], baseY: number): string {
  if (!pts.length) return '';
  if (pts.length === 1) return `M ${pts[0].x} ${baseY} L ${pts[0].x} ${pts[0].y} L ${pts[0].x} ${baseY} Z`;
  let d = `M ${pts[0].x.toFixed(1)} ${baseY.toFixed(1)} L ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  d += ` L ${pts[pts.length - 1].x.toFixed(1)} ${baseY.toFixed(1)} Z`;
  return d;
}

function MomentumChart({
  momentum,
  goals,
  th,
  colors,
}: {
  momentum: MomentumPoint[] | null | undefined;
  goals: { minute: number; label: string; side: Side; score: string | null }[];
  th: boolean;
  colors: TeamColors;
}) {
  const uid = useId().replace(/:/g, '');
  if (!momentum?.length) return null;

  const VW = 360;
  const VH = 78;
  const MID = VH / 2;
  const maxMin = Math.max(90, ...momentum.map(p => p.minute), ...goals.map(g => g.minute));
  const maxAbs = Math.max(10, ...momentum.map(p => Math.abs(p.value)));

  const pts = momentum.map(p => ({
    x: (Math.max(0, p.minute) / maxMin) * VW,
    y: MID - (p.value / maxAbs) * (MID - 5),
  }));
  const area = smoothAreaPath(pts, MID);

  return (
    <div className="mb-3">
      <div className="mb-1 flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-muted">
        <span>{th ? 'โมเมนตัมเกม' : 'Match Momentum'}</span>
        <span className="tabular-nums">0&prime; – {maxMin > 90 ? "90'+" : `${Math.round(maxMin)}'`}</span>
      </div>
      <div className="rounded-xl border border-border/70 bg-bg-secondary/40 px-2 pt-2 pb-1.5">
        <svg viewBox={`0 0 ${VW} ${VH}`} className="block h-16 w-full overflow-visible" role="img" aria-label="Match momentum">
          <defs>
            <linearGradient id={`momH-${uid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={colors.home} stopOpacity="0.82" />
              <stop offset="100%" stopColor={colors.home} stopOpacity="0.16" />
            </linearGradient>
            <linearGradient id={`momA-${uid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={colors.away} stopOpacity="0.18" />
              <stop offset="100%" stopColor={colors.away} stopOpacity="0.85" />
            </linearGradient>
            <clipPath id={`clipH-${uid}`}>
              <rect x="0" y="0" width={VW} height={MID} />
            </clipPath>
            <clipPath id={`clipA-${uid}`}>
              <rect x="0" y={MID} width={VW} height={VH - MID} />
            </clipPath>
          </defs>
          {/* Half-time guide */}
          <line x1={(45 / maxMin) * VW} y1="4" x2={(45 / maxMin) * VW} y2={VH - 4} className="stroke-border" strokeWidth="0.8" strokeDasharray="2 2" />
          {/* Baseline */}
          <line x1="0" y1={MID} x2={VW} y2={MID} className="stroke-border" strokeWidth="1" />
          {/* Home wave (above) */}
          <path d={area} fill={`url(#momH-${uid})`} clipPath={`url(#clipH-${uid})`} />
          {/* Away wave (below) */}
          <path d={area} fill={`url(#momA-${uid})`} clipPath={`url(#clipA-${uid})`} />
        </svg>

        {/* Goal Markers underneath */}
        {goals.length > 0 && (
          <div className="mt-1 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 border-t border-border/50 pt-1.5 text-[10px] font-semibold tabular-nums text-secondary">
            {goals.map((g, i) => (
              <span key={i} className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: colors[g.side] }} />
                <span>{g.label}&prime;</span>
                {g.score && <span className="text-muted">· {g.score.replace(':', '–')}</span>}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------- Territory + Possession / Tilt */
function VerticalShareBar({
  label,
  homeVal,
  awayVal,
  sideLabelPos,
  colors,
}: {
  label: string;
  homeVal: number | null;
  awayVal: number | null;
  sideLabelPos: 'left' | 'right';
  colors: TeamColors;
}) {
  const has = homeVal != null && awayVal != null && homeVal + awayVal > 0;
  const hPct = has ? Math.round((homeVal! / (homeVal! + awayVal!)) * 100) : 50;

  const labelEl = (
    <span
      className="shrink-0 text-[9px] font-bold uppercase tracking-wider text-muted select-none"
      style={{ writingMode: 'vertical-rl', transform: sideLabelPos === 'left' ? 'rotate(180deg)' : undefined }}
    >
      {label}
    </span>
  );

  return (
    <div className="flex items-center gap-1 self-stretch">
      {sideLabelPos === 'left' && labelEl}
      <div className="flex h-full min-h-[126px] w-6 flex-col overflow-hidden rounded-full border border-border/60 bg-bg-secondary sm:w-7">
        {has ? (
          <>
            <div
              className="flex items-center justify-center text-[10px] font-bold tabular-nums transition-all"
              style={{ height: `${Math.max(18, Math.min(82, hPct))}%`, backgroundColor: colors.home, color: inkFor(colors.home) }}
            >
              {Math.round(homeVal!)}
            </div>
            <div
              className="flex flex-1 items-center justify-center text-[10px] font-bold tabular-nums transition-all"
              style={{ backgroundColor: colors.away, color: inkFor(colors.away) }}
            >
              {Math.round(awayVal!)}
            </div>
          </>
        ) : (
          <div className="flex flex-1 items-center justify-center text-[9px] text-muted">—</div>
        )}
      </div>
      {sideLabelPos === 'right' && labelEl}
    </div>
  );
}

function TerritorySection({
  territory,
  possession,
  th,
  colors,
}: {
  territory: TerritoryData | null | undefined;
  possession: { home: number | null; away: number | null } | null;
  th: boolean;
  colors: TeamColors;
}) {
  const uid = useId().replace(/:/g, '');
  const grid = territory?.grid ?? [];
  const hasGrid = grid.length > 0 && grid[0].length > 0;
  const fieldTilt = territory?.fieldTilt ?? null;

  const PW = 105;
  const PH = 68;
  const rows = grid.length;
  const cols = hasGrid ? grid[0].length : 0;

  return (
    <div className="mb-3.5 flex items-stretch gap-2">
      <VerticalShareBar
        label={th ? 'ครองบอล' : 'Possession'}
        homeVal={possession?.home ?? null}
        awayVal={possession?.away ?? null}
        sideLabelPos="left"
        colors={colors}
      />

      <div className="relative min-w-0 flex-1 overflow-hidden rounded-xl border border-border bg-bg-secondary/60 p-1.5">
        <svg viewBox={`0 0 ${PW} ${PH}`} className="block h-full w-full" role="img" aria-label={th ? 'แผนที่ครองพื้นที่' : 'Territory dominance heatmap'}>
          <defs>
            <filter id={`tblur-${uid}`} x="-15%" y="-15%" width="130%" height="130%">
              <feGaussianBlur stdDeviation="4.8" />
            </filter>
            <clipPath id={`tclip-${uid}`}>
              <rect x="0" y="0" width={PW} height={PH} rx="2" />
            </clipPath>
          </defs>

          {/* Blurred territorial clouds */}
          {hasGrid && (
            <g clipPath={`url(#tclip-${uid})`} filter={`url(#tblur-${uid})`}>
              {grid.map((row, r) =>
                row.map((val, c) => {
                  const clamped = Math.max(-1, Math.min(1, val));
                  const mag = Math.abs(clamped);
                  if (mag < 0.04) return null;
                  const cellW = PW / cols;
                  const cellH = PH / rows;
                  return (
                    <rect
                      key={`${r}-${c}`}
                      x={c * cellW - 0.6}
                      y={r * cellH - 0.6}
                      width={cellW + 1.2}
                      height={cellH + 1.2}
                      fill={clamped >= 0 ? colors.home : colors.away}
                      fillOpacity={0.12 + mag * 0.68}
                    />
                  );
                }),
              )}
            </g>
          )}

          {/* Horizontal pitch markings on top */}
          <g fill="none" className="stroke-border" strokeWidth="0.55" strokeOpacity="0.9">
            <rect x="0.3" y="0.3" width={PW - 0.6} height={PH - 0.6} />
            <line x1={PW / 2} y1="0" x2={PW / 2} y2={PH} />
            <circle cx={PW / 2} cy={PH / 2} r="9.15" />
            <circle cx={PW / 2} cy={PH / 2} r="0.55" className="fill-border" />
            {/* Left penalty box (Home defends) */}
            <rect x="0.3" y={PH / 2 - 20.16} width="16.5" height="40.32" />
            <rect x="0.3" y={PH / 2 - 9.16} width="5.5" height="18.32" />
            <circle cx="11" cy={PH / 2} r="0.45" className="fill-border" />
            <path d={`M 16.5 ${PH / 2 - 7.31} A 9.15 9.15 0 0 1 16.5 ${PH / 2 + 7.31}`} />
            {/* Right penalty box (Away defends) */}
            <rect x={PW - 16.8} y={PH / 2 - 20.16} width="16.5" height="40.32" />
            <rect x={PW - 5.8} y={PH / 2 - 9.16} width="5.5" height="18.32" />
            <circle cx={PW - 11} cy={PH / 2} r="0.45" className="fill-border" />
            <path d={`M ${PW - 16.5} ${PH / 2 - 7.31} A 9.15 9.15 0 0 0 ${PW - 16.5} ${PH / 2 + 7.31}`} />
          </g>

          {!hasGrid && (
            <text x={PW / 2} y={PH / 2 + 1.5} textAnchor="middle" className="fill-muted" style={{ fontSize: 3.8, fontWeight: 600 }}>
              {th ? 'รอข้อมูล Territory Heatmap' : 'Territory heatmap awaits event data'}
            </text>
          )}
        </svg>
      </div>

      <VerticalShareBar
        label={th ? 'บุกแดนสุดท้าย' : 'Field Tilt'}
        homeVal={fieldTilt?.home ?? null}
        awayVal={fieldTilt?.away ?? null}
        sideLabelPos="right"
        colors={colors}
      />
    </div>
  );
}

/* ------------------------------------------------- Team Comparison Stats */
interface StatCompareRow {
  label: string;
  home: string;
  away: string;
}

function TeamStatsCompare({ rows, colors }: { rows: StatCompareRow[]; colors: TeamColors }) {
  if (!rows.length) return null;
  return (
    <div className="mb-4 divide-y divide-border/50 px-1">
      {rows.map(r => (
        <div key={r.label} className="grid grid-cols-[3.5rem_1fr_3.5rem] items-center py-1.5 text-xs">
          <span className="text-left font-bold tabular-nums" style={{ color: colors.home }}>
            {r.home}
          </span>
          <span className="truncate text-center text-[11px] font-medium text-secondary">
            {r.label}
          </span>
          <span className="text-right font-bold tabular-nums" style={{ color: colors.away }}>
            {r.away}
          </span>
        </div>
      ))}
    </div>
  );
}

/* -------------------------------------------------- Twin Half-Pitch Shots */
function ShotMapPair({
  shots,
  homeXg,
  awayXg,
  homeName,
  awayName,
  th,
  colors,
  inks,
}: {
  shots: TacticalShot[];
  homeXg: number | null;
  awayXg: number | null;
  homeName: string;
  awayName: string;
  th: boolean;
  colors: Record<Side, string>;
  inks: Record<Side, string>;
}) {
  const [activeShot, setActiveShot] = useState<TacticalShot | null>(null);

  const bySide = useMemo(() => ({
    home: shots.filter(s => s.side === 'home'),
    away: shots.filter(s => s.side === 'away'),
  }), [shots]);

  const calcXg = (side: Side, fallback: number | null) => {
    if (fallback != null) return fallback;
    const list = bySide[side];
    if (!list.length) return null;
    return list.reduce((acc, s) => acc + s.xg, 0);
  };

  const hXg = calcXg('home', homeXg);
  const aXg = calcXg('away', awayXg);

  if (!shots.length && hXg == null && aXg == null) return null;

  const SW = 68;
  const SH = 42; // top 42m of pitch (goal at y=0, 18yd box at y=16.5)

  return (
    <div>
      <div className="grid grid-cols-2 gap-3">
        {(['home', 'away'] as Side[]).map(side => {
          const color = colors[side];
          const ink = inks[side];
          const list = bySide[side];
          const totalXg = side === 'home' ? hXg : aXg;
          return (
            <div key={side} className="flex flex-col items-center">
              <div className="w-full overflow-hidden rounded-lg border border-border/70 bg-bg-secondary/50 p-1">
                <svg
                  viewBox={`-1 -1 ${SW + 2} ${SH + 2}`}
                  className="block h-auto w-full"
                  role="img"
                  aria-label={`${side === 'home' ? homeName : awayName} shot map`}
                  onMouseLeave={() => setActiveShot(null)}
                >
                  {/* Attacking half-pitch facing UP */}
                  <g fill="none" className="stroke-border" strokeWidth="0.5">
                    <line x1="0" y1="0" x2={SW} y2="0" />
                    <rect x={SW / 2 - 20.16} y="0" width="40.32" height="16.5" />
                    <rect x={SW / 2 - 9.16} y="0" width="18.32" height="5.5" />
                    <circle cx={SW / 2} cy="11" r="0.5" className="fill-border" />
                    <path d={`M ${SW / 2 - 7.31} 16.5 A 9.15 9.15 0 0 0 ${SW / 2 + 7.31} 16.5`} />
                  </g>

                  {/* Shots */}
                  {list.map((s, i) => {
                    const x100 = s.x <= 1 ? s.x * 100 : s.x;
                    const y100 = s.y <= 1 ? s.y * 100 : s.y;
                    const cx = Math.max(2, Math.min(SW - 2, (y100 / 100) * SW));
                    const cy = Math.max(1.2, Math.min(SH - 1.5, ((100 - x100) / 100) * H));
                    const r = 1.4 + 3.4 * Math.sqrt(Math.max(0.01, Math.min(1, s.xg)));
                    const isActive = activeShot === s;
                    return (
                      <circle
                        key={i}
                        cx={cx}
                        cy={cy}
                        r={isActive ? r + 0.5 : r}
                        fill={s.isGoal ? color : color}
                        fillOpacity={s.isGoal ? 0.92 : 0.14}
                        stroke={s.isGoal ? 'var(--surface)' : color}
                        strokeWidth={s.isGoal ? 0.65 : isActive ? 1.15 : 0.85}
                        className="cursor-pointer transition-all duration-100"
                        onMouseEnter={() => setActiveShot(s)}
                      >
                        <title>{`${s.minute}' ${s.player} · ${fmt(s.xg, 2)} xG${s.isGoal ? ' (GOAL)' : ''}`}</title>
                      </circle>
                    );
                  })}
                </svg>
              </div>

              {/* Total xG Pill */}
              {totalXg != null && (
                <div
                  className="mt-2 rounded-full px-4 py-1 text-[11px] font-bold tabular-nums shadow-xs"
                  style={{ backgroundColor: color, color: ink }}
                >
                  {fmt(totalXg, 2)} xG
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Shot legend / active shot readout */}
      <div className="mt-1.5 min-h-[16px] text-center text-[10px] text-muted">
        {activeShot ? (
          <span className="font-semibold text-primary">
            {activeShot.minute}&prime; {activeShot.player} · {fmt(activeShot.xg, 2)} xG
            {activeShot.isGoal ? (th ? ' · ประตู' : ' · Goal') : ''}
          </span>
        ) : (
          <span>
            {th
              ? 'วงกลมทึบ = ประตู · วงกลมโปร่ง = ไม่เข้าประตู · ขนาด = ค่า xG'
              : 'Filled = Goal · Hollow = Non-goal · Size = Shot xG'}
          </span>
        )}
      </div>
    </div>
  );
}

/* ----------------------------------------------------------- Main Dashboard */
export function PlayerMap({ d, edges = [], colors }: { d: MatchDetailData; edges?: PassEdge[]; colors: TeamColors }) {
  const { lang } = useI18n();
  const th = lang === 'th';
  const tact = d.tactical ?? null;

  // Build Pass Network nodes + edges per side (preferring tactical event data, falling back to d.pitch)
  const networks = useMemo(() => {
    return (['home', 'away'] as Side[]).map(side => {
      const evs = d.events.filter(e => e.side === side);
      const goalsByName = new Map<string, number>();
      evs
        .filter(e => e.type === 'goal' || e.type === 'pen_goal')
        .forEach(e => {
          const p = (e.player ?? '').toLowerCase();
          if (p) goalsByName.set(p, (goalsByName.get(p) ?? 0) + 1);
        });
      const cardsByName = new Map<string, string>();
      evs
        .filter(e => ['yellow', 'second_yellow', 'red'].includes(e.type))
        .forEach(e => {
          const p = (e.player ?? '').toLowerCase();
          if (p) cardsByName.set(p, e.type);
        });

      const tSide = tact?.passNetwork?.[side];
      if (tSide && tSide.nodes?.length) {
        const nodes: RenderedNode[] = tSide.nodes.map((n: PassNetworkNode, idx) => {
          const x100 = n.x <= 1 ? n.x * 100 : n.x;
          const y100 = n.y <= 1 ? n.y * 100 : n.y;
          const full = n.fullName || n.player;
          const numStr = n.number != null ? String(n.number) : '';
          return {
            key: numStr || `${n.player}-${idx}`,
            player: n.player,
            fullName: full,
            number: numStr,
            x100,
            y100,
            px: (y100 / 100) * W,
            py: H - (x100 / 100) * H,
            passes: n.passes ?? 0,
            touches: n.touches ?? n.passes ?? 0,
            goals: goalsByName.get(full.toLowerCase()) ?? goalsByName.get(n.player.toLowerCase()) ?? 0,
            card: cardsByName.get(full.toLowerCase()) ?? cardsByName.get(n.player.toLowerCase()),
          };
        });

        // Resolve edge endpoints by shirt number, short player name, or full name
        const lookup = new Map<string, RenderedNode>();
        for (const n of nodes) {
          if (n.number) lookup.set(n.number, n);
          lookup.set(n.player.toLowerCase(), n);
          lookup.set(n.fullName.toLowerCase(), n);
        }
        const pairMap = new Map<string, RenderedEdge>();
        for (const e of tSide.edges ?? []) {
          const a = lookup.get(String(e.from)) ?? lookup.get(String(e.from).toLowerCase());
          const b = lookup.get(String(e.to)) ?? lookup.get(String(e.to).toLowerCase());
          if (!a || !b || a.key === b.key || e.count <= 0) continue;
          const [first, second] = a.key < b.key ? [a, b] : [b, a];
          const pk = `${first.key}::${second.key}`;
          const prev = pairMap.get(pk);
          if (prev) prev.count += e.count;
          else pairMap.set(pk, { aKey: first.key, bKey: second.key, aName: first.player, bName: second.player, count: e.count });
        }

        return {
          side,
          isRealAvgPos: true,
          cutoffText: formatCutoff(tSide.cutoffLabel, tSide.cutoffMinute, th),
          nodes,
          edges: [...pairMap.values()],
        };
      }

      // Fallback: static starting formation from d.pitch
      const pos = new Map((d.pitch?.[side] ?? []).map(p => [p.name, p]));
      const rows = new Map((d.playerStats?.[side]?.rows ?? []).map(r => [r.player, r]));
      const nodes: RenderedNode[] = d.lineups[side].xi.flatMap((p, idx) => {
        const dot = pos.get(p.name);
        if (!dot) return [];
        const depth = side === 'home' ? (dot.left ?? 5) : (dot.right ?? 5);
        const lat = dot.top ?? 50;
        const x100 = depth * 1.7 + 5;
        const y100 = side === 'home' ? lat : 100 - lat;
        const row = rows.get(p.name);
        const defV = (num(row?.tackles_won) ?? 0) + (num(row?.interceptions) ?? 0);
        return [{
          key: p.number || `${p.name}-${idx}`,
          player: p.name,
          fullName: p.name,
          number: p.number,
          x100,
          y100,
          px: (y100 / 100) * W,
          py: H - (x100 / 100) * H,
          passes: 0,
          touches: defV,
          goals: goalsByName.get(p.name.toLowerCase()) ?? 0,
          card: cardsByName.get(p.name.toLowerCase()),
        }];
      });

      const byName = new Map(nodes.map(n => [n.fullName, n]));
      const fallbackEdges: RenderedEdge[] = edges
        .filter(e => e.side === side && byName.has(e.from) && byName.has(e.to))
        .map(e => {
          const a = byName.get(e.from)!;
          const b = byName.get(e.to)!;
          return { aKey: a.key, bKey: b.key, aName: a.player, bName: b.player, count: e.count };
        });

      return {
        side,
        isRealAvgPos: false,
        cutoffText: null,
        nodes,
        edges: fallbackEdges,
      };
    });
  }, [d, tact, edges, th]);

  // Goals for momentum timeline markers
  const goals = useMemo(() => {
    return d.events
      .filter(e => e.type === 'goal' || e.type === 'pen_goal' || e.type === 'own_goal')
      .map(e => ({
        minute: num(e.minute) ?? 0,
        label: e.minute ?? '0',
        side: e.side,
        score: e.score,
      }))
      .sort((a, b) => a.minute - b.minute);
  }, [d.events]);

  // Possession
  const possession = useMemo(() => {
    const tp = tact?.teamStats?.possession;
    if (tp && tp.home != null && tp.away != null) return tp;
    const dp = d.teamStats?.possession;
    const h = num(dp?.home);
    const a = num(dp?.away);
    return h != null && a != null ? { home: h, away: a } : null;
  }, [tact, d.teamStats]);

  // Center Team Comparison Stats (exact 6 rows from reference, with graceful fallback)
  const statRows = useMemo<StatCompareRow[]>(() => {
    const ts = tact?.teamStats;
    const dts = d.teamStats;
    const out: StatCompareRow[] = [];
    const push = (
      label: string,
      h: number | null,
      a: number | null,
      suffix = '',
    ) => {
      if (h == null && a == null) return;
      out.push({
        label,
        home: h != null ? `${Math.round(h)}${suffix}` : '—',
        away: a != null ? `${Math.round(a)}${suffix}` : '—',
      });
    };

    push(
      th ? 'โอกาสยิงทั้งหมด' : 'Total shots',
      ts?.totalShots?.home ?? num(dts?.shots?.home),
      ts?.totalShots?.away ?? num(dts?.shots?.away),
    );
    push(
      th ? 'ยิงเข้ากรอบ' : 'Shots on target',
      ts?.shotsOnTarget?.home ?? num(dts?.sot?.home),
      ts?.shotsOnTarget?.away ?? num(dts?.sot?.away),
    );
    push(
      th ? 'ความแม่นยำการจ่ายบอล' : 'Pass accuracy',
      ts?.passAccuracy?.home ?? null,
      ts?.passAccuracy?.away ?? null,
      '%',
    );
    push(
      th ? 'เลี้ยงผ่านสำเร็จ' : 'Successful Dribbles',
      ts?.successfulDribbles?.home ?? null,
      ts?.successfulDribbles?.away ?? null,
    );
    push(
      th ? 'สัมผัสบอลในกรอบเขตโทษ' : 'Touches in opposition box',
      ts?.touchesInOppBox?.home ?? null,
      ts?.touchesInOppBox?.away ?? null,
    );
    push(
      th ? 'ชนะการดวล' : 'Duels won',
      ts?.duelsWon?.home ?? null,
      ts?.duelsWon?.away ?? null,
    );

    // If tactical stats aren't loaded yet, add available fbref stats so center isn't sparse
    if (!ts) {
      push(th ? 'เตะมุม' : 'Corners', num(dts?.corners?.home), num(dts?.corners?.away));
      push(th ? 'ครอส' : 'Crosses', num(dts?.crosses?.home), num(dts?.crosses?.away));
      push(th ? 'แท็กเกิล' : 'Tackles', num(dts?.tackles?.home), num(dts?.tackles?.away));
      push(th ? 'ตัดบอล' : 'Interceptions', num(dts?.interceptions?.home), num(dts?.interceptions?.away));
    }
    return out;
  }, [tact, d.teamStats, th]);

  // Shots (prefer tactical.shots, fallback to d.shots from Understat)
  const unifiedShots = useMemo<TacticalShot[]>(() => {
    if (tact?.shots?.length) return tact.shots;
    if (!d.shots?.length) return [];
    return d.shots.map(s => ({
      minute: s.minute,
      side: s.side,
      player: s.player,
      x: s.x <= 1 ? s.x * 100 : s.x,
      // Understat Y has 0 = right, 1 = left when attacking upward -> mirror to 0 = left, 100 = right
      y: s.y <= 1 ? (1 - s.y) * 100 : s.y,
      xg: s.xg,
      isGoal: s.result === 'Goal' || s.result === 'OwnGoal',
      result: s.result,
      situation: s.situation,
      shotType: s.shotType,
    }));
  }, [tact, d.shots]);

  // Top 3 Player Leaders per side (prefer tactical.leaders, fallback to d.playerStats)
  const leaders = useMemo(() => {
    const build = (side: Side) => {
      const tl = tact?.leaders?.[side];
      const rows = d.playerStats?.[side]?.rows ?? [];
      const topFromRows = (getter: (r: Record<string, string>) => number) =>
        rows
          .map(r => ({ player: r.player, value: getter(r) }))
          .filter(x => x.value > 0)
          .sort((a, b) => b.value - a.value)
          .slice(0, 3);

      return {
        xg: tl?.xg?.length ? tl.xg : topFromRows(r => num(r.xg) ?? 0),
        xa: tl?.xa?.length ? tl.xa : topFromRows(r => num(r.xa) ?? 0),
        defActions: tl?.defActions?.length
          ? tl.defActions
          : topFromRows(r => (num(r.tackles_won) ?? 0) + (num(r.interceptions) ?? 0)),
        fallbackShots: topFromRows(r => num(r.shots) ?? 0),
        fallbackCrosses: topFromRows(r => num(r.crosses) ?? 0),
      };
    };
    return { home: build('home'), away: build('away') };
  }, [tact, d.playerStats]);

  const homeNet = networks[0];
  const awayNet = networks[1];
  const hasFullTactical = !!(tact && (homeNet.isRealAvgPos || tact.momentum?.length || tact.territory?.grid?.length));

  return (
    <div className="py-4">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.22fr)_minmax(0,1fr)] lg:items-start lg:gap-5">
        {/* LEFT COLUMN — Home Pass Network + Top 3 */}
        <section className="min-w-0">
          <PassNetworkPitch
            teamName={d.home.name ?? 'Home'}
            formation={d.home.formation}
            nodes={homeNet.nodes}
            edges={homeNet.edges}
            cutoffText={homeNet.cutoffText}
            isRealAvgPos={homeNet.isRealAvgPos}
            th={th}
            color={colors.home}
            ink={colors.inks.home}
          />
          <Leaderboards
            xg={leaders.home.xg}
            xa={leaders.home.xa}
            defActions={leaders.home.defActions}
            fallbackShots={leaders.home.fallbackShots}
            fallbackCrosses={leaders.home.fallbackCrosses}
            th={th}
            color={colors.home}
            ink={colors.inks.home}
          />
        </section>

        {/* CENTER COLUMN — Momentum + Territory + Team Stats + Shot Maps */}
        <section className="min-w-0 rounded-2xl border border-border/70 bg-surface p-3 sm:p-4">
          <MomentumChart momentum={tact?.momentum} goals={goals} th={th} colors={colors} />
          <TerritorySection territory={tact?.territory} possession={possession} th={th} colors={colors} />
          <TeamStatsCompare rows={statRows} colors={colors} />
          <ShotMapPair
            shots={unifiedShots}
            homeXg={d.home.xg ?? null}
            awayXg={d.away.xg ?? null}
            homeName={d.home.name ?? 'Home'}
            awayName={d.away.name ?? 'Away'}
            th={th}
            colors={colors}
            inks={colors.inks}
          />
        </section>

        {/* RIGHT COLUMN — Away Pass Network + Top 3 */}
        <section className="min-w-0">
          <PassNetworkPitch
            teamName={d.away.name ?? 'Away'}
            formation={d.away.formation}
            nodes={awayNet.nodes}
            edges={awayNet.edges}
            cutoffText={awayNet.cutoffText}
            isRealAvgPos={awayNet.isRealAvgPos}
            th={th}
            color={colors.away}
            ink={colors.inks.away}
          />
          <Leaderboards
            xg={leaders.away.xg}
            xa={leaders.away.xa}
            defActions={leaders.away.defActions}
            fallbackShots={leaders.away.fallbackShots}
            fallbackCrosses={leaders.away.fallbackCrosses}
            th={th}
            color={colors.away}
            ink={colors.inks.away}
          />
        </section>
      </div>

      {/* Footer note */}
      <p className="mt-4 border-t border-border/60 pt-2.5 text-[11px] leading-relaxed text-muted">
        {d.source === 'fotmob'
          ? (th
              ? 'ตำแหน่งบนสนามแสดงตามแผนเริ่มต้น โมเมนตัม แผนที่การยิง และสถิติผู้เล่นมาจาก FotMob'
              : 'Positions show the starting formations. Momentum, shots, and player leaders come from FotMob.')
          : hasFullTactical
          ? (th
              ? 'เกมรับ (Defensive actions) = แท็กเกิล + ตัดบอล + สกัดเคลียร์ + เก็บบอลคืน + ชนะการดวล · ขนาดวงกลมแทนจำนวนการจ่ายบอล และความหนาเส้นแทนจำนวนการส่งบอลสำเร็จระหว่างคู่ผู้เล่น'
              : 'Defensive actions = tackles + interceptions + clearances + recoveries + duels won · Node size reflects pass volume; edge thickness reflects completed passes between teammates.')
          : (th
              ? 'ยังไม่มีข้อมูล event รายละเอียดสำหรับแมตช์นี้ — ตำแหน่งด้านบนแสดงตามแผนเริ่มต้น และเกมรับนับเฉพาะแท็กเกิลสำเร็จ + ตัดบอล เมื่อเพิ่มไฟล์ data/raw/tactical/{matchId}.json แล้ว แผนที่การส่งบอล โมเมนตัม และ Territory Heatmap จะแสดงให้อัตโนมัติ'
              : 'Event-level tactical data is not yet loaded for this match — showing starting formation positions and available stats. Once data/raw/tactical/{matchId}.json is merged, passing links, momentum, field tilt, and territory heatmap will appear automatically.')}
      </p>
    </div>
  );
}
