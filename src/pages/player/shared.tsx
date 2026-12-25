import type { ReactNode } from 'react';
import type { Hero, PlayerBundle, Rank } from '../../types';

export interface PlayerTabProps {
  bundle: PlayerBundle;
  heroMap: Map<number, Hero>;
  ranks: Rank[];
}

export const heroName = (heroMap: Map<number, Hero>, heroId: number): string =>
  heroMap.get(heroId)?.name ?? `Герой #${heroId}`;

export function EmptyInline({ children }: { children: ReactNode }) {
  return <div className="empty-inline">{children}</div>;
}
