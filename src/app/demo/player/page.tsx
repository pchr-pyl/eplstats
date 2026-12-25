import { Suspense } from 'react';
import { PlayerView } from '../_ui/PlayerView';

export default function DemoPlayer() {
  return (
    <Suspense>
      <PlayerView />
    </Suspense>
  );
}
