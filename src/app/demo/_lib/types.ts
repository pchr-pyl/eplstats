export type Side = 'home' | 'away';

export interface Club {
  slug: string;
  name: string;
  short: string;
  th: string;
  color: string;
}
export type ClubMap = Record<string, Club>;

export type Zone = 'cl' | 'el' | 'conf' | 'rel' | null;

/** Compact standings row. */
export interface Row {
  s: string;
  mp: number;
  w: number;
  d: number;
  l: number;
  gf: number;
  ga: number;
  pts: number;
}
export type ViewKey = 'all' | 'home' | 'away' | 'last5';

export interface Goal {
  side: Side;
  min: string;
  player: string;
  kind: 'goal' | 'pen' | 'own';
}

export interface RoundMatch {
  id: string | null;
  date: string;
  time: string | null;
  home: string;
  away: string;
  hs: number | null;
  as: number | null;
  venue: string | null;
  goals: Goal[];
  hasPage: boolean;
}

export interface Leader {
  name: string;
  key: string;
  club: string;
  num: number | null;
  v: number;
  apps: number;
}
export type LeaderKey = 'goals' | 'assists' | 'xg' | 'chances';

export interface HomeData {
  season: string;
  week: number;
  clubs: ClubMap;
  views: Record<ViewKey, Row[]>;
  weeks: { wk: number; views: Partial<Record<ViewKey, Row[]>> }[];
  zones: Record<string, Zone>;
  form: Record<string, { r: string; id: string | null }[]>;
  last: RoundMatch[];
  next: { wk: number; matches: RoundMatch[] } | null;
  leaders: Record<LeaderKey, Leader[]>;
  leadersUpdated: string | null;
}

export interface ClubMatch {
  id: string | null;
  date: string;
  time: string | null;
  comp: string;
  round: string | null;
  venue: string;
  opp: string;
  oppSlug: string | null;
  gf: number | null;
  ga: number | null;
  res: 'W' | 'D' | 'L' | null;
  pens: [number, number] | null;
  hasPage: boolean;
}

export interface ClubPlayer {
  key: string;
  name: string;
  num: number | null;
  pos: string;
  mp: number;
  min: number;
  gls: number;
  ast: number;
}

export interface MetricStrip {
  key: string;
  /** club slug -> value */
  vals: Record<string, number>;
  /** true when a low value is good */
  low?: boolean;
  /** percentage value */
  pct?: boolean;
}

export interface ClubData {
  season: string;
  week: number;
  slug: string;
  clubs: ClubMap;
  row: Row;
  rank: number;
  zone: Zone;
  run: { wk: number; rank: number; pts: number }[];
  matches: ClubMatch[];
  players: ClubPlayer[];
  metrics: MetricStrip[];
  metricsUpdated: string | null;
}

export interface PlayerTotals {
  mp: number;
  starts: number;
  min: number;
  gls: number;
  ast: number;
  sh: number | null;
  sot: number | null;
  y: number;
  r: number;
}

export interface PlayerShot {
  id: string;
  min: number;
  x: number;
  y: number;
  xg: number | null;
  goal: boolean;
}

export interface PlayerLog {
  id: string;
  date: string;
  comp: string;
  ha: Side;
  opp: string;
  oppSlug: string | null;
  gf: number;
  ga: number;
  min: number;
  g: number;
  a: number;
}

export interface PctMetric {
  key: string;
  v: number;
  /** 0-100 percentile among same-position players */
  p: number;
  pct?: boolean;
}

export interface Player {
  key: string;
  name: string;
  num: number | null;
  pos: string;
  nation: string | null;
  age: number | null;
  all: PlayerTotals;
  /** Premier League only, from Opta. */
  pl: { apps: number; min: number; gls: number; ast: number; sh: number; sot: number; xg: number; xa: number } | null;
  pct: PctMetric[];
  /** number of players in the percentile pool */
  pool: number;
  group: string | null;
  log: PlayerLog[];
  shots: PlayerShot[];
  /** matches played which have shot locations */
  shotMatches: number;
}

export interface PlayerFile {
  season: string;
  club: string;
  updated: string | null;
  clubs: ClubMap;
  players: Player[];
}

/** The subset of public/data/match/{id}.json that the demo reads. */
export interface MatchFile {
  id: string;
  season: string;
  date: string;
  kickoff: string | null;
  competition: string;
  round: string | null;
  venue: string | null;
  attendance: string | null;
  referee: string | null;
  home: MatchTeam;
  away: MatchTeam;
  events: {
    minute: string;
    sort: number;
    type: string;
    side: Side;
    score: string;
    player?: string;
    assist?: string;
    playerIn?: string;
    playerOut?: string;
  }[];
  pitch: Record<Side, { name: string; number: string; top: number; left: number | null; right: number | null }[]> | null;
  teamStats: Record<string, { home: string | number | null; away: string | number | null } | null> | null;
  playerStats: Record<Side, { rows: Record<string, string>[] }> | null;
  tactical?: {
    passNetwork?: Record<
      Side,
      {
        nodes: { player: string; fullName?: string; number: number; x: number; y: number; passes: number; touches: number }[];
        edges: { from: number; to: number; count: number }[];
        cutoffLabel?: string;
        cutoffMinute?: number;
      }
    > | null;
    momentum?: { minute: number; value: number }[] | null;
    territory?: { rows: number; cols: number; grid: number[][]; fieldTilt?: { home: number; away: number } } | null;
    shots?: { minute: number; side: Side; player: string; x: number; y: number; xg: number | null; isGoal: boolean }[] | null;
  } | null;
}
export interface MatchTeam {
  slug: string | null;
  name: string;
  score: number;
  manager: string | null;
  captain: string | null;
  formation: string | null;
  pens: number | null;
}
