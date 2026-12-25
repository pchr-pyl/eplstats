import { Suspense } from 'react';
import { MatchView } from '../_ui/MatchView';

export default function DemoMatch() {
  return (
    <Suspense>
      <MatchView />
    </Suspense>
  );
}
