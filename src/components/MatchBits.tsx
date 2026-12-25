import { ChevronRight } from 'lucide-react';
import { outcomeKind, modeLabel, type OutcomeKind } from '../lib/account';
import { fmtCompact, fmtDateTime, fmtSigned } from '../lib/format';
import { matchPath } from '../lib/router';
import type { Hero, PlayerMatch } from '../types';

export function ResultPill({ outcome, large = false }: { outcome: OutcomeKind; large?: boolean }) {
  const label = outcome === 'win' ? 'W' : outcome === 'loss' ? 'L' : '–';
  const title = outcome === 'win' ? 'Победа' : outcome === 'loss' ? 'Поражение' : 'Без оценки';
  return (
    <span className={`result-pill result-pill--${outcome} ${large ? 'result-pill--large' : ''}`} title={title} aria-label={title}>
      {label}
    </span>
  );
}

export function heroImage(hero: Hero | undefined, variant: 'icon' | 'card' | 'vertical' | 'background' = 'icon'): string {
  if (!hero) return '';
  const images = hero.images ?? {};
  if (variant === 'card') return images.icon_hero_card_webp ?? images.icon_hero_card ?? '';
  if (variant === 'vertical') return images.top_bar_vertical_image_webp ?? images.top_bar_vertical_image ?? '';
  if (variant === 'background') return images.background_image_webp ?? images.background_image ?? '';
  return images.icon_image_small_webp ?? images.icon_image_small ?? images.icon_hero_card_webp ?? '';
}

export function HeroAvatar({
  hero,
  heroId,
  size = 'md',
}: {
  hero?: Hero;
  heroId?: number;
  size?: 'sm' | 'md' | 'lg';
}) {
  const src = heroImage(hero);
  return (
    <span className={`hero-avatar hero-avatar--${size}`} aria-hidden>
      {src ? (
        <img src={src} alt="" loading="lazy" referrerPolicy="no-referrer" />
      ) : (
        <span className="hero-avatar__fallback">{(hero?.name ?? `H${heroId ?? ''}`).slice(0, 1)}</span>
      )}
    </span>
  );
}

export function CompactMatchRow({ match, hero }: { match: PlayerMatch; hero?: Hero }) {
  const outcome = outcomeKind(match);
  const heroName = hero?.name ?? `Герой #${match.hero_id}`;
  const hasDelta = typeof match.ranked_delta === 'number' && match.ranked_delta !== 0;
  const extraValue = hasDelta ? fmtSigned(match.ranked_delta) : fmtCompact(match.net_worth);
  const extraLabel = hasDelta ? 'рейтинг' : 'души';
  const extraClass = hasDelta ? (match.ranked_delta! > 0 ? 'is-positive' : 'is-negative') : '';

  return (
    <a
      className={`match-compact match-compact--${outcome}`}
      href={`#${matchPath(match.match_id, match.account_id)}`}
      aria-label={`${heroName}, ${modeLabel(match)}, ${outcome === 'win' ? 'победа' : outcome === 'loss' ? 'поражение' : 'без оценки'}`}
    >
      <ResultPill outcome={outcome} />
      <HeroAvatar hero={hero} heroId={match.hero_id} />
      <span className="match-compact__who">
        <strong>{heroName}</strong>
        <small>
          {modeLabel(match)} · {fmtDateTime(match.start_time)}
        </small>
      </span>
      <span className="match-compact__kda">
        <strong>
          {match.player_kills}/{match.player_deaths}/{match.player_assists}
        </strong>
        <small>K/D/A</small>
      </span>
      <span className={`match-compact__extra ${extraClass}`}>
        <strong>{extraValue}</strong>
        <small>{extraLabel}</small>
      </span>
      <ChevronRight className="match-compact__chevron" size={18} aria-hidden />
    </a>
  );
}
