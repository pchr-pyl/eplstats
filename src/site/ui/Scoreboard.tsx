'use client';
/// <reference types="react/canary" />

import { ViewTransition, type ReactNode } from 'react';
import { fmtDate, kickoff, useT } from '../lib/client';
import { clubName, matchColors } from '../lib/theme';
import type { ClubMap, Goal, Side } from '../lib/types';
import { ClubLink, Crest, Roll, Words, clubOf } from './bits';

export interface BoardTeam {
  slug: string | null;
  name: string;
  score: number | null;
  pens?: number | null;
}

/** Pitch markings drawn over the two club-colour halves. */
function Markings() {
  return (
    <svg className="dx-marks" viewBox="0 0 1050 680" preserveAspectRatio="xMidYMid slice" aria-hidden>
      <g fill="none" stroke="currentColor" strokeWidth="3">
        <path d="M525 -400V1080" />
        <path d="M0 138.5H165V541.5H0M0 248.5H55V431.5H0M165 267A91.5 91.5 0 0 1 165 413" />
        <path d="M1050 138.5H885V541.5H1050M1050 248.5H995V431.5H1050M885 267A91.5 91.5 0 0 0 885 413" />
      </g>
    </svg>
  );
}

function groupGoals(goals: Goal[], side: Side) {
  const out: { player: string; mins: string[] }[] = [];
  for (const g of goals) {
    if (g.side !== side) continue;
    const m = `${g.min}'${g.kind === 'pen' ? ' (P)' : g.kind === 'own' ? ' (OG)' : ''}`;
    const e = out.find((x) => x.player === g.player);
    if (e) e.mins.push(m);
    else out.push({ player: g.player, mins: [m] });
  }
  return out;
}

export function Scoreboard({ id, home, away, date, time, line, goals, clubs, level = 2, action }: {
  id: string;
  home: BoardTeam;
  away: BoardTeam;
  date: string;
  time: string | null;
  line: string[];
  goals: Goal[];
  clubs: ClubMap;
  level?: 1 | 2;
  action?: ReactNode;
}) {
  const { lang, t } = useT();
  const colors = matchColors(home.slug, away.slug, clubs);
  const H = level === 1 ? 'h1' : 'h2';
  const played = home.score != null && away.score != null;
  const k = kickoff(date, time);

  const half = (side: Side, team: BoardTeam) => {
    const club = clubOf(clubs, team.slug);
    const name = club ? clubName(club, lang, true) : team.name;
    const won = played && (home.score! - away.score! || (home.pens ?? 0) - (away.pens ?? 0)) * (side === 'home' ? 1 : -1) > 0;
    return (
      <div className={`dx-half dx-half-${side}`} style={colors[side]}>
        <div className="dx-half-in">
          <Crest slug={club?.slug ?? null} name={team.name} size={120} className="dx-half-crest" />
          <span className="dx-half-name" data-won={won || undefined}>
            {club ? <ClubLink slug={club.slug}><Words text={name} /></ClubLink> : name}
          </span>
          {goals.length > 0 && (
            <ul className="dx-scorers">
              {groupGoals(goals, side).map((g) => (
                <li key={g.player}><span>{g.player}</span> <b>{g.mins.join(', ')}</b></li>
              ))}
            </ul>
          )}
        </div>
      </div>
    );
  };

  return (
    <ViewTransition name={`board-${id}`} share="dx-morph" default="none">
      <section className="dx-board">
        <H className="dx-sr">
          {`${clubOf(clubs, home.slug) ? clubName(clubs[home.slug!], lang) : home.name} ${played ? `${home.score}–${away.score}` : t('v', 'พบ')} ${clubOf(clubs, away.slug) ? clubName(clubs[away.slug!], lang) : away.name}`}
        </H>
        {/* re-keyed per match so the halves meet on the halfway line again */}
        <div className="dx-field" key={id}>
          {half('home', home)}
          {half('away', away)}
          <Markings />
          <div className="dx-spot">
            {played ? (
              <span className="dx-spot-score" aria-hidden>
                <Roll value={home.score!} /><i>–</i><Roll value={away.score!} />
              </span>
            ) : (
              <span className="dx-spot-score dx-spot-time" aria-hidden>{k.time ?? '–'}</span>
            )}
            {home.pens != null && away.pens != null && (
              <span className="dx-spot-pens">{t(`${home.pens}–${away.pens} on penalties`, `จุดโทษ ${home.pens}–${away.pens}`)}</span>
            )}
          </div>
        </div>
        <div className="dx-board-line">
          <p>
            {[fmtDate(k.date, lang, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }), ...line].map((x) => (
              <span key={x}>{x}</span>
            ))}
          </p>
          {action}
        </div>
      </section>
    </ViewTransition>
  );
}
