import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Check,
  ExternalLink,
  Globe2,
  History,
  LayoutDashboard,
  Radio,
  RefreshCw,
  ScanSearch,
  Search,
  Share2,
  Swords,
  Users,
} from 'lucide-react';
import { getPlayerBundle, loadHeroes, loadRanks } from '../api';
import { ErrorState, MoreTools, PageShell } from '../components/Layout';
import { heroImage } from '../components/MatchBits';
import {
  activeForAccount,
  heroPool,
  regionLabel,
} from '../lib/account';
import {
  findRank,
  fmtInt,
  fmtRelative,
  fmtSigned,
  initials,
  rankEmblem,
  rankName,
  subrankRoman,
} from '../lib/format';
import { matchPath, playerPath, replaceRoute } from '../lib/router';
import { recordRecent } from '../lib/recent';
import type { Hero, PlayerBundle, Rank } from '../types';
import { DossierTab } from './player/DossierTab';
import { HeroesTab } from './player/HeroesTab';
import { MatchesTab } from './player/MatchesTab';
import { OverviewTab } from './player/OverviewTab';
import { RegionTab } from './player/RegionTab';
import { SocialTab } from './player/SocialTab';
import { heroName } from './player/shared';

type TabName = 'overview' | 'dossier' | 'matches' | 'heroes' | 'social' | 'region';

const TABS: { id: TabName; label: string; icon: typeof History }[] = [
  { id: 'overview', label: 'Обзор', icon: LayoutDashboard },
  { id: 'dossier', label: 'Досье', icon: ScanSearch },
  { id: 'matches', label: 'Матчи', icon: History },
  { id: 'heroes', label: 'Герои', icon: Swords },
  { id: 'social', label: 'Напарники и враги', icon: Users },
  { id: 'region', label: 'Регион и активность', icon: Globe2 },
];

const TAB_IDS = TABS.map((tab) => tab.id);

function toTab(value: string | null): TabName | null {
  return value && (TAB_IDS as string[]).includes(value) ? (value as TabName) : null;
}

let regionNames: Intl.DisplayNames | null = null;
try {
  regionNames = new Intl.DisplayNames(['ru'], { type: 'region' });
} catch {
  regionNames = null;
}

function countryLabel(code: string | null | undefined): string | null {
  if (!code) return null;
  try {
    return regionNames?.of(code.toUpperCase()) ?? code;
  } catch {
    return code;
  }
}

function countryFlag(code: string | null | undefined): string {
  if (!code || !/^[A-Za-z]{2}$/.test(code)) return '';
  return String.fromCodePoint(...[...code.toUpperCase()].map((char) => 127397 + char.charCodeAt(0)));
}

interface PlayerPageProps {
  accountId: number;
  initialTab: string | null;
}

export function PlayerPage({ accountId, initialTab }: PlayerPageProps) {
  const [bundle, setBundle] = useState<PlayerBundle | null>(null);
  const [heroes, setHeroes] = useState<Hero[]>([]);
  const [ranks, setRanks] = useState<Rank[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [loadedAt, setLoadedAt] = useState(0);
  const [tab, setTab] = useState<TabName>(() => toTab(initialTab) ?? 'overview');
  const [matchSeed, setMatchSeed] = useState<{ heroId: number; nonce: number } | null>(null);
  const [shareState, setShareState] = useState<'idle' | 'ok' | 'fail'>('idle');

  useEffect(() => {
    if (shareState === 'idle') return;
    const timer = window.setTimeout(() => setShareState('idle'), 2000);
    return () => window.clearTimeout(timer);
  }, [shareState]);

  const shareProfile = async () => {
    const url = `${window.location.origin}${window.location.pathname}#${playerPath(accountId)}${tab === 'overview' ? '' : `?tab=${tab}`}`;
    try {
      await navigator.clipboard.writeText(url);
      setShareState('ok');
      return;
    } catch {
      // Clipboard API может быть недоступен (не HTTPS/старый браузер).
    }
    try {
      const area = document.createElement('textarea');
      area.value = url;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      setShareState(document.execCommand('copy') ? 'ok' : 'fail');
      area.remove();
    } catch {
      setShareState('fail');
    }
  };

  useEffect(() => {
    let alive = true;
    Promise.all([loadHeroes().catch(() => [] as Hero[]), loadRanks().catch(() => [] as Rank[])]).then(
      ([heroList, rankList]) => {
        if (!alive) return;
        setHeroes(heroList);
        setRanks(rankList);
      },
    );
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [accountId]);

  useEffect(() => {
    setTab(toTab(initialTab) ?? 'overview');
    setMatchSeed(null);
  }, [accountId, initialTab]);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError(null);
    setBundle(null);
    getPlayerBundle(accountId)
      .then((result) => {
        if (!alive) return;
        setBundle(result);
        setLoadedAt(Date.now());
        recordRecent('player', accountId, result.profile?.personaname?.trim() || `Игрок #${accountId}`);
      })
      .catch((caught: unknown) => {
        if (!alive) return;
        setError(caught instanceof Error ? caught.message : 'Не удалось загрузить данные игрока.');
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [accountId, refreshKey]);

  const heroMap = useMemo(() => new Map(heroes.map((hero) => [hero.id, hero])), [heroes]);

  const changeTab = (next: TabName, seed: { heroId: number; nonce: number } | null = null) => {
    setTab(next);
    setMatchSeed(seed);
    replaceRoute(next === 'overview' ? playerPath(accountId) : `${playerPath(accountId)}?tab=${next}`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (loading && !bundle) {
    return (
      <PageShell>
        <PlayerSkeleton />
      </PageShell>
    );
  }

  if (error || !bundle) {
    return (
      <PageShell>
        <div className="container page-container">
          <ErrorState
            title="Не удалось открыть досье"
            message={error ?? 'Deadlock API не вернул данные. Попробуйте повторить запрос.'}
            action={
              <div className="state-card__actions">
                <button type="button" className="btn btn--primary" onClick={() => setRefreshKey((key) => key + 1)}>
                  <RefreshCw size={16} aria-hidden /> Повторить
                </button>
                <a className="btn btn--ghost" href="#/">
                  <Search size={16} aria-hidden /> К поиску
                </a>
              </div>
            }
          />
        </div>
      </PageShell>
    );
  }

  const isEmptyAccount =
    !bundle.profile && bundle.history.length === 0 && bundle.heroStats.length === 0 && !(bundle.rank?.badge ?? 0);

  if (isEmptyAccount) {
    return (
      <PageShell>
        <div className="container page-container">
          <ErrorState
            title="Игрок не найден"
            message={`Deadlock API не знает аккаунт #${accountId}. Проверьте SteamID или найдите игрока по нику.`}
            action={
              <a className="btn btn--primary" href="#/">
                <Search size={16} aria-hidden /> Найти игрока
              </a>
            }
          />
        </div>
      </PageShell>
    );
  }

  const profile = bundle.profile;
  const displayName = profile?.personaname?.trim() || `Игрок #${accountId}`;
  const rank = bundle.rank;
  const badge = rank?.badge ?? 0;
  const lastRanked = rank?.last_match ?? null;
  const emblem = rankEmblem(badge, ranks);
  const emblemText = rankName(badge, ranks);
  const live = activeForAccount(bundle.active, accountId);

  const topHeroStats = heroPool(bundle.heroStats, 1)[0];
  const heroCount = new Map<number, number>();
  for (const match of bundle.history) heroCount.set(match.hero_id, (heroCount.get(match.hero_id) ?? 0) + 1);
  const fallbackHeroId = [...heroCount.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  const coverHero = heroMap.get(topHeroStats?.hero_id ?? fallbackHeroId ?? -1);
  const coverImage = heroImage(coverHero, 'background');
  const coverCard = heroImage(coverHero, 'vertical') || heroImage(coverHero, 'card');

  const country = profile?.countrycode ? countryLabel(profile.countrycode) : null;
  const flag = countryFlag(profile?.countrycode);
  const teamBadge = profile?.last_team_avg_badge ?? 0;
  const teamRank = teamBadge ? findRank(teamBadge, ranks) : null;
  const updatedLabel = loadedAt ? fmtRelative(Math.floor(loadedAt / 1000)) : 'только что';

  const tabCounts: Partial<Record<TabName, number>> = {
    matches: bundle.history.length,
    heroes: bundle.heroStats.length,
  };

  return (
    <PageShell>
      <section className="profile-hero">
        {coverImage && (
          <div className="profile-hero__cover" style={{ backgroundImage: `url(${coverImage})` }} aria-hidden />
        )}
        <div className="profile-hero__veil" aria-hidden />
        <div className="container profile-hero__inner">
          <div className="profile-hero__bar">
            <span className="profile-crumb">
              <a className="crumb" href="#/">
                <ArrowLeft size={15} aria-hidden /> Поиск игрока
              </a>
              <i aria-hidden>/</i>
              <span>{displayName}</span>
            </span>
            <div className="profile-hero__actions">
              <span className="profile-updated">Досье обновлено {updatedLabel}</span>
              <button
                type="button"
                className={`btn btn--ghost btn--sm ${shareState === 'ok' ? 'is-shared' : ''}`}
                onClick={shareProfile}
                title="Скопировать ссылку на профиль"
              >
                {shareState === 'ok' ? <Check size={14} aria-hidden /> : <Share2 size={14} aria-hidden />}
                {shareState === 'ok' ? 'Ссылка скопирована' : shareState === 'fail' ? 'Не удалось' : 'Поделиться'}
              </button>
              {profile?.profileurl && (
                <a className="btn btn--ghost btn--sm" href={profile.profileurl} target="_blank" rel="noreferrer">
                  <ExternalLink size={14} aria-hidden /> Steam
                </a>
              )}
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => setRefreshKey((key) => key + 1)}
                disabled={loading}
              >
                <RefreshCw size={14} className={loading ? 'spin' : ''} aria-hidden /> Обновить
              </button>
            </div>
          </div>

          <div className="profile-hero__main">
            <div className="profile-id">
              <div className="profile-avatar-wrap">
                {profile?.avatarfull ? (
                  <img
                    className="profile-avatar"
                    src={profile.avatarfull}
                    alt={`Аватар ${displayName}`}
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <span className="profile-avatar profile-avatar--fallback">{initials(displayName)}</span>
                )}
                {coverCard && <img className="profile-hero__mini-card" src={coverCard} alt="" aria-hidden />}
              </div>

              <div className="profile-id__text">
                <p className="eyebrow">
                  <span className="eyebrow__line" aria-hidden />
                  Досье игрока
                </p>
                <h1>{displayName}</h1>
                <p className="profile-id__sub">
                  {profile?.realname && <span>{profile.realname}</span>}
                  {country && (
                    <span>
                      {flag} {country}
                    </span>
                  )}
                  <span className="mono">SteamID3 · {accountId}</span>
                </p>

                <div className="profile-tags">
                  {live && live.match.match_id && (
                    <a
                      className="chip chip--live"
                      href={`#${matchPath(live.match.match_id, accountId)}`}
                      title="Открыть текущий матч"
                    >
                      <Radio size={14} aria-hidden /> В игре · {heroName(heroMap, live.player.hero_id)}
                    </a>
                  )}
                  <span className="chip">
                    <Activity size={14} aria-hidden /> {fmtInt(profile?.matches_played_last_30d ?? 0)} матчей за 30 дней
                  </span>
                  {bundle.region?.region && (
                    <span className="chip">
                      <Globe2 size={14} aria-hidden /> {regionLabel(bundle.region.region)}
                    </span>
                  )}
                  {teamRank && (
                    <span className="chip">
                      Средний ранг команды: {teamRank.name}
                      {teamBadge % 10 ? ` ${subrankRoman(teamBadge % 10)}` : ''}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="rank-card" style={{ '--rank-color': emblem.color } as CSSProperties}>
              <span className="rank-card__glow" aria-hidden />
              {emblem.url ? (
                <img className="rank-card__emblem" src={emblem.url} alt="" referrerPolicy="no-referrer" />
              ) : (
                <span className="rank-card__emblem rank-card__emblem--fallback">◆</span>
              )}
              <div className="rank-card__text">
                <small>Текущий ранг</small>
                <strong style={{ color: badge ? emblem.color : undefined }}>{emblemText}</strong>
                {lastRanked ? (
                  <span className={`rank-card__delta ${lastRanked.player_rank_desired_progress_change >= 0 ? 'is-positive' : 'is-negative'}`}>
                    Последний матч: {fmtSigned(lastRanked.player_rank_desired_progress_change)} очков
                  </span>
                ) : (
                  <span className="rank-card__delta">Нет данных о рейтинговом матче</span>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="profile-tabs">
        <div className="container profile-tabs__inner" role="tablist" aria-label="Разделы досье">
          {TABS.map((item) => {
            const Icon = item.icon;
            const count = tabCounts[item.id];
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={tab === item.id}
                className={`profile-tab ${tab === item.id ? 'is-active' : ''}`}
                onClick={() => changeTab(item.id)}
              >
                <Icon size={16} aria-hidden />
                <span>{item.label}</span>
                {count != null && count > 0 && <em>{fmtInt(count)}</em>}
              </button>
            );
          })}
        </div>
      </div>

      <div className="container page-container player-content" role="tabpanel">
        {bundle.failed.length > 0 && (
          <div className="notice notice--warning" role="status">
            <AlertTriangle size={16} aria-hidden />
            <span>
              Часть данных не загрузилась: {bundle.failed.join(', ')}. Остальные разделы доступны — попробуйте
              обновить досье чуть позже.
            </span>
          </div>
        )}

        {tab === 'overview' && (
          <OverviewTab
            bundle={bundle}
            heroMap={heroMap}
            ranks={ranks}
            onShowAllHeroes={() => changeTab('heroes')}
            onShowAllMatches={() => changeTab('matches')}
            onShowHeroMatches={(heroId) => changeTab('matches', { heroId, nonce: Date.now() })}
            onShowSocial={() => changeTab('social')}
          />
        )}
        {tab === 'dossier' && <DossierTab bundle={bundle} heroMap={heroMap} ranks={ranks} />}
        {tab === 'matches' && (
          <MatchesTab
            key={matchSeed ? `${matchSeed.heroId}-${matchSeed.nonce}` : 'all-matches'}
            bundle={bundle}
            heroMap={heroMap}
            ranks={ranks}
            initialHeroId={matchSeed?.heroId}
          />
        )}
        {tab === 'heroes' && (
          <HeroesTab
            bundle={bundle}
            heroMap={heroMap}
            ranks={ranks}
            onShowMatches={(heroId) => changeTab('matches', { heroId, nonce: Date.now() })}
          />
        )}
        {tab === 'social' && <SocialTab bundle={bundle} heroMap={heroMap} ranks={ranks} />}
        {tab === 'region' && <RegionTab bundle={bundle} heroMap={heroMap} ranks={ranks} />}
      </div>
      <MoreTools />
    </PageShell>
  );
}

function PlayerSkeleton() {
  return (
    <div className="player-skeleton" aria-busy="true" aria-label="Загрузка досье игрока">
      <div className="player-skeleton__hero">
        <div className="container">
          <div className="skeleton skeleton--line skeleton--w120" />
          <div className="player-skeleton__id">
            <div className="skeleton skeleton--avatar" />
            <div className="player-skeleton__text">
              <div className="skeleton skeleton--line skeleton--w80" />
              <div className="skeleton skeleton--title" />
              <div className="skeleton skeleton--line skeleton--w240" />
            </div>
            <div className="skeleton skeleton--rank" />
          </div>
        </div>
      </div>
      <div className="container page-container">
        <div className="player-skeleton__tabs">
          {TABS.map((item) => (
            <div className="skeleton skeleton--tab" key={item.id} />
          ))}
        </div>
        <div className="kpi-grid">
          {Array.from({ length: 6 }, (_, index) => (
            <div className="skeleton skeleton--kpi" key={index} />
          ))}
        </div>
        <p className="player-skeleton__caption">
          <span className="loader-dot" aria-hidden /> Собираем досье из Deadlock API…
        </p>
      </div>
    </div>
  );
}
