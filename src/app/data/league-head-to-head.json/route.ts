import { getLeague, getLeagueMatchweeks } from '@/lib/data';
import type { LeagueMeeting } from '@/lib/types';

export const dynamic = 'force-static';

export function GET() {
  const meetings: Record<string, LeagueMeeting[]> = {};
  for (const season of Object.keys(getLeague())) {
    const weeks = getLeagueMatchweeks(season)?.weeks ?? [];
    for (const { matches } of weeks) {
      for (const { date, home, away, score } of matches) {
        if (!date || !home || !away || !score || !/^\d+\s*[–-]\s*\d+$/.test(score)) continue;
        const pair = [home, away].sort().join('/');
        (meetings[pair] ??= []).push({ date, home, away, score });
      }
    }
  }
  for (const pair of Object.values(meetings)) {
    pair.sort((a, b) => b.date.localeCompare(a.date));
  }
  return Response.json(meetings);
}
