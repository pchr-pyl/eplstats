'use client';

import type { ComponentType } from 'react';
import type { ClubData } from '../../_lib/types';
import { Attack } from './Attack';
import { Defence } from './Defence';
import { GamesView } from './Games';
import { History } from './History';
import { Managers } from './Managers';
import { SeasonView } from './Season';
import { SeasonsCompare } from './SeasonsCompare';
import { Squad } from './Squad';

export interface ViewProps { slug: string; data: ClubData | null; there: boolean }
export interface View {
  k: string; en: string; th: string;
  /** only makes sense in a season the club played */
  bound?: boolean;
  body: ComponentType<ViewProps>;
}
export const LINEUP: View[] = [
  { k: 'season', en: 'Season', th: 'ฤดูกาล', bound: true, body: SeasonView },
  { k: 'matches', en: 'Matches', th: 'การแข่งขัน', bound: true, body: GamesView },
  { k: 'attack', en: 'Attack', th: 'เกมรุก', body: Attack },
  { k: 'defence', en: 'Defence', th: 'เกมรับ', body: Defence },
  { k: 'squad', en: 'Squad and wages', th: 'นักเตะและค่าเหนื่อย', bound: true, body: Squad },
  { k: 'managers', en: 'Managers', th: 'ผู้จัดการทีม', body: Managers },
  { k: 'history', en: 'All seasons', th: 'ทุกฤดูกาล', body: History },
  { k: 'compare', en: 'Compare seasons', th: 'เทียบฤดูกาล', body: SeasonsCompare },
];
