export type Side = 'home' | 'away';

export interface Club {
  slug: string;
  name: string;
  short: string;
  th: string;
  color: string;
}
export type ClubMap = Record<string, Club>;

export type Zone = 'cl' | 'el' | 'ecl' | 'rel' | null;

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
  /** only in the xG table */
  xg?: number | null;
  xga?: number | null;
  xpts?: number | null;
}
export type ViewKey = 'all' | 'home' | 'away' | 'last5' | 'xg';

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
  referee: string | null;
  h2h: string | null;
  /** null until the match file is read */
  goals: Goal[] | null;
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

type Mark = { slug: string; value: number } | null | undefined;
export interface HomeData {
  season: string;
  week: number;
  views: Record<ViewKey, Row[]>;
  /** order one matchweek earlier, for the up and down marks */
  prev: string[] | null;
  zones: Record<string, Zone>;
  projected: boolean;
  form: Record<string, { r: string; id: string | null; opp: string; gf: number; ga: number; at: string }[]>;
  upcoming: Record<string, { opponent: string; venue: string; date: string }>;
  summary: {
    leader?: Mark; bestAttack?: Mark; bestDefence?: Mark; mostXg?: Mark; overPerformer?: Mark; underPerformer?: Mark; cleanSheets?: Mark;
    topScorer?: { slug: string; player: string; goals: number } | null;
  };
  last: RoundMatch[];
  next: { wk: number; matches: RoundMatch[] } | null;
  /** Opta leaders, current season only */
  leaders: Record<LeaderKey, Leader[]> | null;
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

/** The subset of public/data/match/{id}.json that the pages read. */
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
  playerStats: Record<Side, StatSheet | null> | null;
  keepers?: Record<Side, StatSheet | null> | null;
  lineups?: Record<Side, { xi: LineupMan[]; bench: LineupMan[] }> | null;
  shots?: { minute: number; side: Side; player: string; x: number; y: number; xg: number | null; result: string; situation?: string | null; shotType?: string | null }[] | null;
  xgFlow?: { minute: number; home: number; away: number; goal: boolean; side: Side; player: string }[] | null;
  /** goals are from the view of this match's home side */
  h2h?: { date: string; venue: string; gf: number | null; ga: number | null; home: string; competition: string | null; matchId: string | null }[] | null;
  reportUrl?: string | null;
  h2hUrl?: string | null;
  source?: string | null;
  /** only the result is known: no events, line-ups or stats */
  basic?: boolean;
  tactical?: {
    sources?: Record<string, string | null> | null;
    leaders?: Record<Side, Partial<Record<'xg' | 'xa' | 'defActions', { player: string; value: number }[]>>> | null;
    teamStats?: Record<string, { home: number | null; away: number | null } | null> | null;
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
    shots?: { minute: number; side: Side; player: string; x: number; y: number; xg: number | null; isGoal: boolean; result?: string }[] | null;
  } | null;
}
export interface StatSheet { columns: { stat: string; label: string }[]; rows: Record<string, string>[] }
export interface LineupMan { name: string; number: string | null; pos?: string | null; min?: string | number | null; gls?: number | null; ast?: number | null; crdY?: number | null; crdR?: number | null }
export interface MatchTeam {
  xg?: number | null;
  slug: string | null;
  name: string;
  score: number;
  manager: string | null;
  captain: string | null;
  formation: string | null;
  pens: number | null;
}

/* ---------- history files (client-loaded) ---------- */

/** Club entry for every Premier League era club. */
export interface ClubInfo extends Club {
  seasons: string[];
  /** seasons with player rows / wage rows */
  mgr: boolean;
}

export interface WageSeason {
  season: string;
  weekly: number | null;
  yearly: number | null;
  players: number;
}

/** /data/app/club-{slug}.json: everything about a club that is one row per season. */
export interface ClubFile {
  slug: string;
  rows: import('@/lib/types').SeasonRow[];
  team: import('@/lib/types').TeamStatsBySeason;
  stints: import('@/lib/types').ManagerStint[];
  gk: import('@/lib/types').GkSeasonRow[];
  gkComp: (import('@/lib/types').GkSeasonRow & { comp: string })[];
  psxg: import('@/lib/types').PsxgSeasonRow[];
  psxgGk: import('@/lib/types').PsxgGkRow[];
  wages: WageSeason[];
  /** league matches with xG per season, and the goals in exactly those matches */
  xgIn: Record<string, { n: number; gf: number; ga: number; provider: string }>;
  /** seasons with a published players / squad file */
  has: { players: string[]; squad: string[] };
}

/** A club match from /data/app/games-{slug}.json, columns expanded. */
export interface Game extends Omit<import('@/lib/types').MatchRow, 'reportUrl' | 'matchId' | 'detailId'> {
  /** id of the match file, when one is published */
  id: string | null;
  oppSlug: string | null;
}
export interface GamesFile {
  cols: string[];
  rows: (string | number | null)[][];
}

/** /data/app/plog-{season}.json: who played in which match. */
export interface PlayerLogFile {
  season: string;
  /** club slug -> player key -> [match index, minutes, goals, assists][] */
  log: Record<string, Record<string, [number, number, number, number][]>>;
  num: Record<string, Record<string, number>>;
  matches: [id: string, date: string, comp: string, home: string | null, away: string | null, homeName: string, awayName: string, hs: number, as: number][];
}
/** /data/app/pshots-{season}.json: shot locations by club and player (Understat, league only). */
export interface PlayerShotFile {
  /** [match id, minute, x 0-1, y 0-1, xG, goal 0|1] */
  shots: Record<string, Record<string, [string, number, number, number, number, 0 | 1][]>>;
  matches: Record<string, number>;
}
