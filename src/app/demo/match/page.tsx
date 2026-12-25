import { Suspense } from 'react';
import { clubMap } from '../_lib/data';
import { MatchView } from '../_ui/MatchView';

export default function DemoMatch() {
  return (
    <Suspense>
      <MatchView clubs={clubMap()} />
    </Suspense>
  );
}
