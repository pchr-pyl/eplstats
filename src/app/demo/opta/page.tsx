import { Suspense } from 'react';
import { Opta } from '@/app/demo/_ui/Opta';
import { getAnalystIndex } from '@/lib/data';

export default function Page() {
  return <Suspense><Opta seasons={getAnalystIndex().seasons.map((s) => s.season).sort()} /></Suspense>;
}
