import { getClubIndex, getClubShotsCompare, getLeague, getSquadCompare } from '@/lib/data';
import { getEuropeData } from '@/lib/europe';
import { getInsightsExtended } from '@/lib/insightsExtended';
import { getQuadrantData } from '@/lib/quadrants';
import { getStorylines } from '@/lib/storylines';
import { getTacticalBootstrapData } from '@/lib/tactical/serverData';
import {
  allSeasons, getClubFile, getGamesFile, getPlayerFile, getPlayerLog, getPlayerShots, getSeason, plClubs, shotSeasons,
} from '../../_lib/data';

export const dynamic = 'force-static';
export const dynamicParams = false;

/** Files shared by one page each; the current site embeds the same data in its HTML. */
const single: Record<string, () => unknown> = {
  insights: getInsightsExtended,
  quadrants: getQuadrantData,
  storylines: getStorylines,
  europe: getEuropeData,
  leagues: () => ({ league: getLeague(), squad: getSquadCompare(), shots: getClubShotsCompare() }),
  board: getTacticalBootstrapData,
};
const keyed: Record<string, { keys: () => string[]; get: (key: string) => unknown }> = {
  players: { keys: () => plClubs().map((c) => c.slug), get: getPlayerFile },
  club: { keys: () => getClubIndex().map((c) => c.slug), get: getClubFile },
  games: { keys: () => getClubIndex().map((c) => c.slug), get: getGamesFile },
  plog: { keys: () => allSeasons().filter((s) => s < getSeason()), get: getPlayerLog },
  pshots: { keys: shotSeasons, get: getPlayerShots },
};

export function generateStaticParams() {
  return [
    ...Object.keys(single),
    ...Object.entries(keyed).flatMap(([kind, k]) => k.keys().map((x) => `${kind}-${x}`)),
  ].map((f) => ({ file: `${f}.json` }));
}

export async function GET(_req: Request, { params }: { params: Promise<{ file: string }> }) {
  const name = (await params).file.replace(/\.json$/, '');
  if (single[name]) return Response.json(single[name]());
  const kind = name.slice(0, name.indexOf('-'));
  return Response.json(keyed[kind].get(name.slice(kind.length + 1)));
}
