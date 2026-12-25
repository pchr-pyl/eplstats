import { getClubData, plClubs } from '../../_lib/data';
import { ClubView } from '../../_ui/ClubView';

export const dynamicParams = false;

export function generateStaticParams() {
  return plClubs().map((c) => ({ slug: c.slug }));
}

export default async function DemoClub({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <ClubView data={getClubData(slug)} />;
}
