import { getHomeData } from './_lib/data';
import { Home } from './_ui/Home';

export default function DemoHome() {
  return <Home data={getHomeData()} />;
}
