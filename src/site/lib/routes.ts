/** Addresses of the club sections. `misc` and `season` keep their own older addresses. */
export type ClubView = 'season' | 'matches' | 'attack' | 'defence' | 'squad' | 'managers' | 'history' | 'compare';

export const CLUB_VIEWS: { k: ClubView; path: string; en: string; th: string; /** only makes sense in a season the club played */ bound?: boolean }[] = [
  { k: 'season', path: '', en: 'Season', th: 'ฤดูกาล', bound: true },
  { k: 'matches', path: 'matches', en: 'Matches', th: 'การแข่งขัน', bound: true },
  { k: 'attack', path: 'attack', en: 'Attack', th: 'เกมรุก' },
  { k: 'defence', path: 'defense', en: 'Defence', th: 'เกมรับ' },
  { k: 'squad', path: 'squad', en: 'Squad and wages', th: 'นักเตะและค่าเหนื่อย', bound: true },
  { k: 'managers', path: 'managers', en: 'Managers', th: 'ผู้จัดการทีม' },
  { k: 'history', path: 'history', en: 'All seasons', th: 'ทุกฤดูกาล' },
  { k: 'compare', path: 'compare', en: 'Compare seasons', th: 'เทียบฤดูกาล' },
];

export function clubPath(slug: string, view?: ClubView): string {
  const path = CLUB_VIEWS.find((v) => v.k === view)?.path;
  return path ? `/${slug}/${path}/` : `/${slug}/`;
}

/** Club section shown at an address. */
export function viewAt(pathname: string): ClubView {
  const seg = pathname.split('/').filter(Boolean)[1] ?? '';
  if (seg === 'misc') return 'matches';
  return CLUB_VIEWS.find((v) => v.path === seg)?.k ?? 'season';
}
