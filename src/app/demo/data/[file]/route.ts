import { getPlayerFile, plClubs } from '../../_lib/data';

export const dynamic = 'force-static';
export const dynamicParams = false;

export function generateStaticParams() {
  return plClubs().map((c) => ({ file: `players-${c.slug}.json` }));
}

export async function GET(_req: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  return Response.json(getPlayerFile(file.replace(/^players-|\.json$/g, '')));
}
