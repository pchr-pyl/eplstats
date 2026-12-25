import { allClubs, getClubData, plClubs } from '../../_lib/data';
import { Club } from '../../_ui/club/Club';

export const dynamicParams = false;

export function generateStaticParams() {
  return allClubs().map((c) => ({ slug: c.slug }));
}

export default async function DemoClub({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <Club slug={slug} data={plClubs().some((c) => c.slug === slug) ? getClubData(slug) : null} />;
}
