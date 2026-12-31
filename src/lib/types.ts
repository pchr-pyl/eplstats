export interface SeasonRow {
  season: string;
  competition: string;
  rank: string | null;
  mp: number | null;
  w: number | null;
  d: number | null;
  l: number | null;
  gf: number | null;
  ga: number | null;
  gd: number | null;
  pts: number | null;
  ptsPerMp: number | null;
  xg: number | null;
  xga: number | null;
  xgd: number | null;
  xgN?: number;
  xgProvider?: string | null;
  sota: number | null;
  cs: number | null;
  attendance: number | null;
  topScorer: string | null;
  goalkeeper: string | null;
  notes: string | null;
}

export type CompGroup =
  | 'all'
  | 'premier-league'
  | 'fa-cup'
  | 'efl-cup'
  | 'europe';

export interface MatchRow {
  season: string;
  date: string;
  time: string | null;
  competition: string;
  round: string | null;
  venue: string | null;
  result: string | null;
  gf: number | null;
  ga: number | null;
  gfPens: number | null;
  gaPens: number | null;
  opponent: string | null;
  possession: number | null;
  attendance: number | null;
  captain: string | null;
  formation: string | null;
  oppFormation: string | null;
  referee: string | null;
  notes: string | null;
  reportUrl?: string | null;
  matchId?: string | null;
  /** Source-qualified detail file when the FBref report is unavailable. */
  detailId?: string;
  xg: number | null;
  xga: number | null;
  /** Provider label for per-match xG (Understat or FotMob). */
  xgSource?: string | null;
  xgSourceURL?: string | null;
}

export type MatchlogType = 'shooting' | 'keeper' | 'misc';

export interface MatchlogTable {
  columns: string[];
  rows: string[][];
}

export interface MatchlogSides {
  for?: MatchlogTable;
  against?: MatchlogTable;
}

export type SeasonMatchlogs = Partial<Record<MatchlogType, MatchlogSides>>;

export interface TeamCompRow {
  mp: number;
  gls: number | null;
  ga: number | null;
  sh: number | null;
  sot: number | null;
  pk: number | null;
  pkatt: number | null;
  shN: number;
  shA: number | null;
  shAN: number;
  sota: number | null;
  saves: number | null;
  cs: number | null;
  kN: number;
}

export type TeamStatsBySeason = Record<string, Record<string, TeamCompRow>>;

export interface TeamGroupRow {
  season: string;
  mp: number;
  gls: number | null;
  ga: number | null;
  sh: number | null;
  sot: number | null;
  pk: number | null;
  pkatt: number | null;
  shN: number;
  shA: number | null;
  shAN: number;
  sota: number | null;
  saves: number | null;
  cs: number | null;
  kN: number;
}

export interface KeeperMatchRow {
  season: string;
  date: string;
  time: string | null;
  comp: string;
  round: string | null;
  venue: string | null;
  result: string | null;
  gf: number | null;
  ga: number | null;
  gfPens: number | null;
  gaPens: number | null;
  opponent: string | null;
  sota: number | null;
  saves: number | null;
  savePct: number | null;
  cs: number | null;
  pkatt: number | null;
  pka: number | null;
  pksv: number | null;
  pkm: number | null;
}

export interface GkSeasonRow {
  season: string;
  player: string;
  nation: string | null;
  age: number | null;
  mp: number | null;
  starts: number | null;
  min: number | null;
  nineties: number | null;
  ga: number | null;
  ga90: number | null;
  sota: number | null;
  saves: number | null;
  savePct: number | null;
  w: number | null;
  d: number | null;
  l: number | null;
  cs: number | null;
  csPct: number | null;
  pkatt: number | null;
  pka: number | null;
  pksv: number | null;
  pkm: number | null;
  pkSavePct: number | null;
}

export interface PsxgSeasonRow {
  season: string;
  nineties: number | null;
  ga: number | null;
  pka: number | null;
  psxg: number | null;
  psxgPerSot: number | null;
  psxgPlusMinus: number | null;
  psxgPer90: number | null;
  opa: number | null;
  opaPer90: number | null;
  avgDistance: number | null;
  psxgSource?: string | null;
}

export interface PsxgGkRow {
  season: string;
  player: string;
  nation?: string | null;
  age?: number | null;
  mp?: number | null;
  nineties?: number | null;
  ga: number | null;
  sota?: number | null;
  saves?: number | null;
  cs?: number | null;
  psxg: number | null;
  psxgPerSot?: number | null;
  psxgPlusMinus: number | null;
  partial?: boolean | null;
}

export interface KeepersData {
  matchLog: KeeperMatchRow[];
  perGkSeason: GkSeasonRow[];
  psxg: PsxgSeasonRow[];
  psxgPerGk: PsxgGkRow[];
  perGkComp?: (GkSeasonRow & { comp: string })[];
}

export interface SquadPlayer {
  name: string;
  pos: string;
  subPos: string | null;
  age: number | null;
  status: string | null;
  country: string | null;
  weeklyGross: number | null;
  yearlyGross: number | null;
  bonusYearly: number | null;
  weeklyNet: number | null;
  yearlyNet: number | null;
  signed: string | null;
  expires: string | null;
  grossRemaining: number | null;
  onLoan: boolean;
}

export interface SquadSummary {
  grossWeekly: number | null;
  grossYearly: number | null;
  grossTotalYearly: number | null;
  avgTotalYearly: number | null;
  players: number | null;
  withSalary: number | null;
}

export interface SquadSeason {
  summary: SquadSummary;
  players: SquadPlayer[];
}

export interface SquadData {
  updated: string | null;
  source?: string | null;
  players: SquadPlayer[];
  seasons?: Record<string, SquadSeason>;
  availableSeasons?: string[];
}

export interface SquadCompareRow {
  players: number;
  avgAge: number | null;
  weeklyBill: number | null;
  yearlyBill: number | null;
  topEarner: string | null;
}

/** season -> club slug -> squad summary */
export type SquadCompareData = Record<string, Record<string, SquadCompareRow>>;

export interface ClubShotsCompareRow {
  sh: number | null;
  sot: number | null;
  shA: number | null;
  sota: number | null;
}

/** season -> club slug -> Premier League shooting & faced-shots totals */
export type ClubShotsCompareData = Record<string, Record<string, ClubShotsCompareRow>>;

export interface PlayerSeasonStats {
  player: string;
  nation: string | null;
  pos: string;
  age: number | null;
  mp: number | null;
  starts: number | null;
  min: number | null;
  nineties: number | null;
  gls: number | null;
  ast: number | null;
  gPlusA: number | null;
  gMinusPk: number | null;
  pk: number | null;
  pkatt: number | null;
  crdY: number | null;
  crdR: number | null;
  sh: number | null;
  sot: number | null;
  sotPct: number | null;
  gPerSh: number | null;
  gPerSot: number | null;
  minsPerStart: number | null;
  ppm: number | null;
}

export interface PlayersSeason {
  players: PlayerSeasonStats[];
  byComp?: Record<string, PlayerSeasonStats[]>;
  sourceURL: string | null;
}

export interface PlayersData {
  seasons: Record<string, PlayersSeason>;
  latest: string;
}

export interface ManagerStint {
  name: string;
  nameTh?: string | null;
  coName?: string;
  from: string;
  to: string | null;
  interim?: boolean;
}

export interface ClubIndexEntry {
  slug: string;
  name: string;
  color: string;
  shortName: string | null;
  nameTh: string | null;
  brandLight: string | null;
  brandDark: string | null;
  logo?: string | null;
  seasons: string[];
  latest: string;
}

export interface LeagueSeasonRow {
  slug: string;
  name: string;
  color: string;
  rank: number | null;
  mp: number;
  w: number;
  d: number;
  l: number;
  gf: number;
  ga: number;
  gd: number;
  pts: number;
  xg: number | null;
  xga: number | null;
  xgd: number | null;
  cs: number;
}

export type LeagueData = Record<string, LeagueSeasonRow[]>;

// ---- home league summary (public/data/league/{season}.json) ----

export type Zone = 'cl' | 'el' | 'ecl' | 'rel' | null;

export interface LeagueTableViewRow {
  slug: string;
  rank: number | null;
  mp: number;
  w?: number;
  d?: number;
  l?: number;
  gf?: number;
  ga?: number;
  gd?: number;
  pts?: number;
  xg?: number | null;
  xga?: number | null;
  xgd?: number | null;
  xpts?: number;
  ptsMinusXpts?: number | null;
}

export interface LeagueFormMatch {
  result: 'W' | 'D' | 'L';
  gf: number;
  ga: number;
  opponent: string;
  venue: 'H' | 'A';
  date: string;
}

export interface LeagueNextMatch {
  opponent: string;
  venue: 'H' | 'A';
  date: string;
}

export interface LeagueRoundMatch {
  date: string;
  time: string;
  home: string | null;
  away: string | null;
  score: string | null;
  matchId?: string | null;
  detailId?: string;
  stadium?: string | null;
  referee?: string | null;
  h2h?: string | null;
}

export interface LeagueMeeting {
  date: string;
  home: string;
  away: string;
  score: string;
}

export interface LeagueSeasonData {
  season: string;
  views: {
    all: LeagueSeasonRow[];
    home: LeagueTableViewRow[];
    away: LeagueTableViewRow[];
    last5: LeagueTableViewRow[];
    xg: LeagueTableViewRow[];
  };
  form: Record<string, LeagueFormMatch[]>;
  next: Record<string, LeagueNextMatch>;
  zones: Record<string, Zone>;
  zonesProjected: boolean;
  summary: {
    leader?: { slug: string; value: number } | null;
    bestAttack?: { slug: string; value: number } | null;
    bestDefence?: { slug: string; value: number } | null;
    mostXg?: { slug: string; value: number } | null;
    overPerformer?: { slug: string; value: number } | null;
    underPerformer?: { slug: string; value: number } | null;
    topScorer?: { slug: string; player: string; goals: number } | null;
  };
  rounds: {
    last?: { wk: number; matches: LeagueRoundMatch[] } | null;
    next?: { wk: number; matches: LeagueRoundMatch[] } | null;
  };
}

export interface LeagueMwWeek {
  wk: number;
  views: {
    all: LeagueTableViewRow[];
    home: LeagueTableViewRow[];
    away: LeagueTableViewRow[];
    last5: LeagueTableViewRow[];
    xg: LeagueTableViewRow[];
  };
  form: Record<string, LeagueFormMatch[]>;
  zones: Record<string, Zone>;
  matches: LeagueRoundMatch[];
}

export interface LeagueMwData {
  season: string;
  weeks: LeagueMwWeek[];
}

/* ------------------------------------------------- match detail (public) */
export interface MatchEvent {
  minute: string | null;
  sort: number | null;
  type: string;
  side: 'home' | 'away';
  score: string | null;
  player: string | null;
  assist?: string;
  playerIn?: string;
  playerOut?: string;
}
export interface MatchPlayer {
  name: string; number: string; pos?: string | null; min?: string | null;
  gls?: string | null; ast?: string | null; crdY?: string | null; crdR?: string | null;
  subInMin?: string; subOutMin?: string; goals?: string[];
}
export interface MatchSide {
  slug: string | null; name: string | null; score: number | null;
  pens: number | null; formation: string | null; xg?: number;
  manager?: string | null; captain?: string | null;
}
export interface MatchShot {
  minute: number; side: 'home' | 'away'; player: string;
  x: number; y: number; xg: number;
  result: string; situation: string; shotType?: string;
}
export interface PassNetworkNode {
  player: string;
  fullName?: string;
  number: number | string;
  x: number; // 0..100 own goal -> opp goal
  y: number; // 0..100 left touchline -> right touchline
  passes: number;
  touches?: number;
}
export interface PassNetworkEdge {
  from: number | string; // shirt number (preferred) or player name
  to: number | string;
  count: number;
}
export interface PassNetworkSide {
  cutoffMinute?: number | null;
  cutoffLabel?: string | null;
  directed?: boolean;
  nodes: PassNetworkNode[];
  edges: PassNetworkEdge[];
}
export interface MomentumPoint {
  minute: number;
  value: number; // positive = home, negative = away
}
export interface TerritoryData {
  cols: number;
  rows: number;
  fieldTilt?: { home: number; away: number } | null;
  /** rows x cols matrix, values -1.0 (away) .. +1.0 (home); home attacks left -> right */
  grid: number[][];
}
export interface TacticalTeamStats {
  possession?: { home: number | null; away: number | null } | null;
  totalShots?: { home: number | null; away: number | null } | null;
  shotsOnTarget?: { home: number | null; away: number | null } | null;
  passAccuracy?: { home: number | null; away: number | null } | null;
  successfulDribbles?: { home: number | null; away: number | null } | null;
  touchesInOppBox?: { home: number | null; away: number | null } | null;
  duelsWon?: { home: number | null; away: number | null } | null;
}
export interface TacticalShot {
  minute: number;
  side: 'home' | 'away';
  player: string;
  x: number; // 0..100 (or 0..1 auto-normalized in UI)
  y: number; // 0..100 (or 0..1 auto-normalized in UI)
  xg: number;
  isGoal: boolean;
  result?: string;
  situation?: string;
  shotType?: string;
}
export interface TacticalLeader {
  player: string;
  value: number;
}
export interface TacticalLeadersSide {
  xg?: TacticalLeader[];
  xa?: TacticalLeader[];
  defActions?: TacticalLeader[];
}
export interface MatchTacticalData {
  matchId?: string;
  date?: string;
  homeTeam?: string;
  awayTeam?: string;
  sources?: Record<string, string | null>;
  passNetwork?: {
    home?: PassNetworkSide | null;
    away?: PassNetworkSide | null;
  } | null;
  momentum?: MomentumPoint[] | null;
  territory?: TerritoryData | null;
  teamStats?: TacticalTeamStats | null;
  shots?: TacticalShot[] | null;
  leaders?: {
    home?: TacticalLeadersSide | null;
    away?: TacticalLeadersSide | null;
  } | null;
}
export interface MatchDetailData {
  id: string; season: string; date: string | null; kickoff: string | null;
  kickoffUTC?: string;
  competition: string | null; round: string | null; venue: string | null;
  attendance: string | number | null; referee: string | null;
  home: MatchSide; away: MatchSide;
  events: MatchEvent[];
  lineups: { home: { xi: MatchPlayer[]; bench: MatchPlayer[] };
             away: { xi: MatchPlayer[]; bench: MatchPlayer[] } };
  teamStats: Record<string, { home: number | string | null; away: number | string | null } | null>;
  shots: MatchShot[] | null;
  xgFlow: { minute: number; home: number; away: number; goal?: boolean; side?: string; player?: string }[] | null;
  playerStats: { home: { columns: { stat: string; label: string }[]; rows: Record<string, string>[] } | null;
                 away: { columns: { stat: string; label: string }[]; rows: Record<string, string>[] } | null } | null;
  keepers: { home: unknown; away: unknown } | null;
  pitch?: { home: { name: string; number: string; top: number | null; left: number | null; right: number | null }[];
            away: { name: string; number: string; top: number | null; left: number | null; right: number | null }[] };
  tactical?: MatchTacticalData | null;
  h2h: { date: string; venue: string | null; gf: number | null; ga: number | null;
         home: string | null; competition: string; matchId?: string | null }[];
  reportUrl?: string;
  source?: 'fotmob';
  h2hUrl?: string;
}
