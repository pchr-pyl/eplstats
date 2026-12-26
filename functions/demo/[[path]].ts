// The redesign was first published under /demo. Its pages now live at the main
// addresses, so links shared from there are sent on with their query intact.
const PAGES: Record<string, string> = {
  'compare/clubs': 'clubs-compare',
  'compare/players': 'players-compare',
  opta: 'analyst',
  board: 'tactical-board',
};
const VIEWS = new Set(['matches', 'attack', 'defence', 'squad', 'managers', 'history', 'compare']);

export const onRequest: PagesFunction = ({ request }) => {
  const url = new URL(request.url);
  const path = url.pathname.split('/').filter(Boolean).slice(1).join('/');
  const club = /^club\/([a-z-]+)$/.exec(path)?.[1];
  let to = PAGES[path] ?? path;
  if (club) {
    const view = url.searchParams.get('view') ?? '';
    url.searchParams.delete('view');
    to = !VIEWS.has(view) ? club : `${club}/${view === 'defence' ? 'defense' : view}`;
  } else if (path.startsWith('data/')) {
    to = path.replace('data/', 'data/app/');
  }
  url.pathname = !to ? '/' : /\.[a-z]+$/.test(to) ? `/${to}` : `/${to}/`;
  return Response.redirect(url.toString(), 301);
};
