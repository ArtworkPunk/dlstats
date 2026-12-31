import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Crosshair,
  Eye,
  Info,
  ScanSearch,
  Shield,
  TrendingUp,
  UserRound,
  Users,
} from 'lucide-react';
import { getHeroMetaStats, getSamePartyMates, getSteamCommunityInfo, getSteamProfiles } from '../../api';
import { HeroAvatar, heroImage } from '../../components/MatchBits';
import {
  accountIdToSteam64,
  buildRatingSeries,
  currentStreak,
  heroPool,
  profileDisplayName,
  recentForm,
  regionLabel,
  summarizeMatches,
  toPeopleRows,
} from '../../lib/account';
import {
  averageAccuracy,
  buildArchetype,
  buildHeroSkillRows,
  buildObservations,
  formatBadge,
  summarizeActivity,
  summarizeRankProgress,
  type HeroSkillRow,
  type SteamCommunityInfo,
} from '../../lib/dossier';
import {
  fmtDateTime,
  fmtInt,
  fmtKda,
  fmtLongDate,
  fmtMatches,
  fmtPercent,
  fmtRelative,
  fmtSigned,
  initials,
  plural,
  rankEmblem,
  rankName,
} from '../../lib/format';
import type { FighterCardData } from '../../lib/fighterCard';
import { matchPath, playerPath } from '../../lib/router';
import type { AnalyticsHeroStats, MateStats, SteamProfile } from '../../types';
import { FighterCardModal } from './FighterCardModal';
import { EmptyInline, heroName, type PlayerTabProps } from './shared';

interface DossierExtra {
  loading: boolean;
  steam: SteamCommunityInfo | null;
  steamDone: boolean;
  heroMeta: AnalyticsHeroStats[];
  metaError: boolean;
  sameParty: MateStats[];
  partyDone: boolean;
  partyError: boolean;
  partyProfiles: Map<number, SteamProfile>;
}

const EMPTY_EXTRA: DossierExtra = {
  loading: true,
  steam: null,
  steamDone: false,
  heroMeta: [],
  metaError: false,
  sameParty: [],
  partyDone: false,
  partyError: false,
  partyProfiles: new Map(),
};

let countryNames: Intl.DisplayNames | null = null;
try {
  countryNames = new Intl.DisplayNames(['ru'], { type: 'region' });
} catch {
  countryNames = null;
}

function countryLabel(code: string | null | undefined): string {
  if (!code) return '—';
  try {
    return countryNames?.of(code.toUpperCase()) ?? code;
  } catch {
    return code;
  }
}

function fmtIso(iso: string | null | undefined): string {
  if (!iso) return '—';
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? iso : fmtLongDate(Math.floor(ms / 1000));
}

const VERDICT_LABEL: Record<HeroSkillRow['verdict'], string> = {
  above: 'Выше среднего',
  near: 'В пределах среднего',
  below: 'Ниже среднего',
  unknown: 'Мало данных',
};

function SkillMetric({ label, value, base }: { label: string; value: string; base: string | null }) {
  return (
    <div className="skill-metric">
      <small>{label}</small>
      <strong>{value}</strong>
      <span>среднее {base ?? '—'}</span>
    </div>
  );
}

export function DossierTab({ bundle, heroMap, ranks }: PlayerTabProps) {
  const [extra, setExtra] = useState<DossierExtra>(EMPTY_EXTRA);
  const [cardOpen, setCardOpen] = useState(false);

  useEffect(() => {
    let alive = true;
    const accountId = bundle.accountId;
    setExtra(EMPTY_EXTRA);
    (async () => {
      const [steamResult, metaResult, partyResult] = await Promise.allSettled([
        getSteamCommunityInfo(accountId),
        getHeroMetaStats(),
        getSamePartyMates(accountId),
      ]);
      if (!alive) return;
      const steam = steamResult.status === 'fulfilled' ? steamResult.value : null;
      const heroMeta = metaResult.status === 'fulfilled' ? metaResult.value : [];
      const sameParty = partyResult.status === 'fulfilled' ? partyResult.value : [];
      let partyProfiles = new Map<number, SteamProfile>();
      if (sameParty.length) {
        const topIds = toPeopleRows(sameParty)
          .slice(0, 8)
          .map((row) => row.accountId);
        try {
          const profiles = await getSteamProfiles(topIds);
          if (!alive) return;
          partyProfiles = new Map(profiles.map((profile) => [profile.account_id, profile]));
        } catch {
          // Профили напарников необязательны — покажем ники-заглушки.
        }
      }
      if (!alive) return;
      setExtra({
        loading: false,
        steam,
        steamDone: true,
        heroMeta,
        metaError: metaResult.status === 'rejected',
        sameParty,
        partyDone: true,
        partyError: partyResult.status === 'rejected',
        partyProfiles,
      });
    })();
    return () => {
      alive = false;
    };
  }, [bundle.accountId]);

  const profile = bundle.profile;
  const displayName = profileDisplayName(profile, bundle.accountId);
  const badge = bundle.rank?.badge ?? 0;
  const emblem = rankEmblem(badge, ranks);
  const summary = useMemo(() => summarizeMatches(bundle.history), [bundle.history]);
  const activity = useMemo(() => summarizeActivity(bundle.history), [bundle.history]);
  const rankProgress = useMemo(() => summarizeRankProgress(bundle.history), [bundle.history]);
  const streak = useMemo(() => currentStreak(bundle.history), [bundle.history]);
  const form = useMemo(() => recentForm(bundle.history, 14), [bundle.history]);
  const rating = useMemo(() => buildRatingSeries(bundle.history, 40), [bundle.history]);
  const accuracyAllHeroes = useMemo(() => averageAccuracy(bundle.heroStats), [bundle.heroStats]);
  const archetype = useMemo(() => buildArchetype(bundle.heroStats), [bundle.heroStats]);
  const streakText = streak.kind ? `${streak.kind === 'win' ? 'W' : 'L'}${streak.count}` : '—';
  const streakHint = streak.kind
    ? `${streak.count} ${plural(
        streak.count,
        streak.kind === 'win' ? ['победа', 'победы', 'побед'] : ['поражение', 'поражения', 'поражений'],
      )} подряд`
    : 'Нет данных';

  const skillRows = useMemo(
    () => buildHeroSkillRows(bundle.heroStats, extra.heroMeta, 6, (heroId) => heroName(heroMap, heroId)),
    [bundle.heroStats, extra.heroMeta, heroMap],
  );

  const partyRows = useMemo(
    () =>
      toPeopleRows(extra.sameParty)
        .slice(0, 8)
        .map((row) => ({ ...row, profile: extra.partyProfiles.get(row.accountId) ?? null })),
    [extra.sameParty, extra.partyProfiles],
  );
  const partyTop = partyRows[0]
    ? { name: profileDisplayName(partyRows[0].profile, partyRows[0].accountId), matches: partyRows[0].matches }
    : null;

  const observations = useMemo(
    () =>
      buildObservations({
        profile,
        steam: extra.steam,
        history: bundle.history,
        rank: bundle.rank,
        ranks,
        heroStats: bundle.heroStats,
        skillRows,
        partyTop,
      }),
    [profile, extra.steam, bundle.history, bundle.rank, ranks, bundle.heroStats, skillRows, partyTop],
  );
  const visibleObservations = extra.loading
    ? observations.filter((item) => item.id !== 'clean')
    : observations;
  const attentionCount = observations.filter((item) => item.tone === 'attention').length;

  const friendsById = useMemo(
    () => new Map((profile?.friends ?? []).map((friend) => [friend.account_id, friend.friend_since])),
    [profile],
  );

  const topHeroStat = heroPool(bundle.heroStats, 1)[0];
  const topHero = topHeroStat ? heroMap.get(topHeroStat.hero_id) : undefined;

  const cardData = useMemo<FighterCardData>(
    () => ({
      accountId: bundle.accountId,
      name: displayName,
      avatarUrl: profile?.avatarfull ?? null,
      heroName: topHero?.name ?? (topHeroStat ? heroName(heroMap, topHeroStat.hero_id) : '—'),
      heroImageUrl: heroImage(topHero, 'vertical') || heroImage(topHero, 'card') || null,
      rankName: rankName(badge, ranks),
      rankColor: emblem.color,
      rankImageUrl: badge > 0 ? emblem.url || null : null,
      archetypeTitle: archetype?.title ?? 'Боец',
      archetypeDescription:
        archetype?.description ?? 'В статистике героев недостаточно данных, чтобы собрать архетип.',
      matches: summary.total,
      wins: summary.wins,
      losses: summary.losses,
      winrate: summary.winrate,
      kda: summary.total ? summary.kda : null,
      avgKills: summary.avgKills,
      avgDeaths: summary.avgDeaths,
      avgAssists: summary.avgAssists,
      avgNetWorth: summary.total ? summary.avgNetWorth : null,
      avgLastHits: summary.total ? summary.avgLastHits : null,
      avgDenies: summary.total ? summary.avgDenies : null,
      streakText,
      streakHint,
      accuracyAllHeroes,
      avgLevel: summary.total ? summary.avgLevel : null,
      avgDuration: summary.total ? summary.avgDuration : null,
      damagePerMin: archetype?.damagePerMin ?? null,
      form,
      ratingValue: rating.length ? rating[rating.length - 1].value : null,
      ratingGames: rating.length,
    }),
    [
      bundle.accountId,
      displayName,
      profile,
      topHero,
      topHeroStat,
      heroMap,
      badge,
      ranks,
      emblem.color,
      archetype,
      summary,
      streakText,
      streakHint,
      accuracyAllHeroes,
      form,
      rating,
    ],
  );

  const rawData = useMemo(
    () => ({
      account_id: bundle.accountId,
      steam_profile: profile
        ? { ...profile, friends: undefined, friends_count: profile.friends?.length ?? null }
        : null,
      steam_community: extra.steam,
      rank: bundle.rank,
      region: bundle.region,
      hero_stats: bundle.heroStats,
      same_party_mates: partyRows,
      history_matches: bundle.history.length,
      history_summary: summary,
    }),
    [bundle, profile, extra.steam, partyRows, summary],
  );

  const steamFact = (pick: (info: SteamCommunityInfo) => string): string => {
    if (!extra.steamDone) return 'Загружаем…';
    if (!extra.steam) return 'Нет данных';
    return pick(extra.steam);
  };

  const facts: { label: string; value: string; accent?: boolean }[] = [
    { label: 'Ник в Steam', value: profile?.personaname?.trim() || '—' },
    { label: 'Настоящее имя', value: profile?.realname?.trim() || '—' },
    { label: 'Страна', value: countryLabel(profile?.countrycode) },
    { label: 'SteamID3', value: String(bundle.accountId) },
    { label: 'SteamID64', value: accountIdToSteam64(bundle.accountId) },
    {
      label: 'В Steam с',
      value: steamFact((info) => info.memberSince ?? '—'),
    },
    {
      label: 'VAC-бан',
      value: steamFact((info) => (info.vacBanned ? 'Есть отметка' : 'Отметки нет')),
      accent: extra.steam?.vacBanned,
    },
    {
      label: 'Торговый бан',
      value: steamFact((info) => info.tradeBanState ?? 'Нет'),
      accent: Boolean(extra.steam?.tradeBanState),
    },
    {
      label: 'Ограниченный аккаунт',
      value: steamFact((info) => (info.limitedAccount ? 'Да' : 'Нет')),
      accent: extra.steam?.limitedAccount,
    },
    {
      label: 'Друзья в Steam',
      value: profile?.friends ? fmtInt(profile.friends.length) : 'Нет данных',
    },
    {
      label: 'Матчей за 30 дней',
      value: fmtInt(profile?.matches_played_last_30d ?? 0),
    },
    {
      label: 'Профиль обновлён',
      value: fmtIso(profile?.last_updated),
    },
    { label: 'Регион', value: bundle.region?.region ? regionLabel(bundle.region.region) : '—' },
    {
      label: 'Средний ранг команды',
      value: profile?.last_team_avg_badge ? formatBadge(profile.last_team_avg_badge, ranks) : '—',
    },
  ];

  return (
    <div className="tab-stack">
      <section className="panel dossier-intro">
        <div className="dossier-intro__text">
          <p className="panel__eyebrow">Досье · только факты</p>
          <h3>Спокойный разбор аккаунта</h3>
          <p className="panel__note">
            Собрали доступные данные Deadlock API и публичного профиля Steam в одном месте. Ниже — факты и
            нейтральные «поводы присмотреться», а не автоматический приговор: решение остаётся за вами.
          </p>
        </div>
        <div className="dossier-intro__actions">
          <button type="button" className="btn btn--primary" onClick={() => setCardOpen(true)}>
            <ScanSearch size={16} aria-hidden /> Карточка бойца
          </button>
          {archetype && <small className="dossier-intro__hint">Архетип: {archetype.title}</small>}
        </div>
      </section>

      <section className="panel dossier-observations">
        <div className="panel__head">
          <div>
            <p className="panel__eyebrow">На что посмотреть</p>
            <h3>Поводы присмотреться</h3>
            <p className="panel__note">
              Подсвечиваем то, что выделяется на фоне остальных данных. Это не обвинение: у каждого повода может
              быть обычное объяснение.
            </p>
          </div>
          {attentionCount > 0 ? (
            <span className="dossier-count dossier-count--attention">
              <Eye size={14} aria-hidden /> {fmtInt(attentionCount)}{' '}
              {attentionCount === 1 ? 'повод' : attentionCount < 5 ? 'повода' : 'поводов'}
            </span>
          ) : (
            <span className="dossier-count">
              <Shield size={14} aria-hidden /> Спокойно
            </span>
          )}
        </div>

        {visibleObservations.length === 0 ? (
          <EmptyInline>Проверяем Steam-флаги и последние матчи…</EmptyInline>
        ) : (
          <div className="observation-list">
            {visibleObservations.map((item) => (
              <article key={item.id} className={`observation observation--${item.tone}`}>
                <span className="observation__icon" aria-hidden>
                  {item.tone === 'attention' ? <AlertTriangle size={17} /> : <Info size={17} />}
                </span>
                <div>
                  <strong>{item.title}</strong>
                  <p>{item.detail}</p>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <div className="dossier-grid">
        <section className="panel">
          <div className="panel__head">
            <div>
              <p className="panel__eyebrow">Паспорт аккаунта</p>
              <h3>Кто перед нами</h3>
              <p className="panel__note">
                Steam XML отдаёт дату регистрации без года, а флаги VAC и торговли — только текущие.
              </p>
            </div>
            <UserRound size={20} className="panel__icon" aria-hidden />
          </div>
          <dl className="dossier-facts">
            {facts.map((fact) => (
              <div key={fact.label} className={`dossier-fact ${fact.accent ? 'is-accent' : ''}`}>
                <dt>{fact.label}</dt>
                <dd>{fact.value}</dd>
              </div>
            ))}
          </dl>
          {extra.steamDone && !extra.steam && (
            <p className="dossier-hint">
              Публичный XML Steam не ответил через прокси — поля Steam Community скрыты, остальные данные
              доступны.
            </p>
          )}
          {profile?.profileurl && (
            <a className="btn btn--ghost btn--sm dossier-fact__link" href={profile.profileurl} target="_blank" rel="noreferrer">
              Открыть профиль в Steam
            </a>
          )}
        </section>

        <section className="panel">
          <div className="panel__head">
            <div>
              <p className="panel__eyebrow">Рейтинг и прогресс</p>
              <h3>Как двигается рейтинг</h3>
              <p className="panel__note">Только рейтинговые матчи (Ranked) из доступной истории.</p>
            </div>
            <TrendingUp size={20} className="panel__icon" aria-hidden />
          </div>

          <div className="dossier-metrics">
            <div className="dossier-metric">
              <small>Текущий ранг</small>
              <strong style={{ color: badge ? emblem.color : undefined }}>{rankName(badge, ranks)}</strong>
            </div>
            <div className="dossier-metric">
              <small>Последний матч</small>
              <strong className={bundle.rank?.last_match ? (bundle.rank.last_match.player_rank_desired_progress_change >= 0 ? 'is-positive' : 'is-negative') : ''}>
                {bundle.rank?.last_match
                  ? `${fmtSigned(bundle.rank.last_match.player_rank_desired_progress_change)} очков`
                  : '—'}
              </strong>
            </div>
            <div className="dossier-metric">
              <small>За 20 рейтинговых</small>
              <strong className={rankProgress.delta20 >= 0 ? 'is-positive' : 'is-negative'}>
                {rankProgress.ratedInWindow ? `${fmtSigned(rankProgress.delta20)} очков` : '—'}
              </strong>
            </div>
            <div className="dossier-metric">
              <small>Винрейт Ranked</small>
              <strong>
                {fmtPercent(rankProgress.rankedWinrate)} <em>{fmtMatches(rankProgress.rankedMatches)}</em>
              </strong>
            </div>
            <div className="dossier-metric">
              <small>Текущая серия</small>
              <strong>
                {streak.kind ? `${streak.count} ${streak.kind === 'win' ? 'побед' : 'поражений'} подряд` : '—'}
              </strong>
            </div>
            <div className="dossier-metric">
              <small>Калибровка</small>
              <strong>
                {bundle.rank?.last_match?.player_rank_initial_calibration_games
                  ? `${bundle.rank.last_match.player_rank_initial_calibration_games} матчей`
                  : 'Не идёт'}
              </strong>
            </div>
          </div>

          {rankProgress.recent.length > 0 && (
            <div className="dossier-mini-list">
              {rankProgress.recent.map((match) => (
                <a
                  key={match.match_id}
                  className="dossier-mini-row"
                  href={`#${matchPath(match.match_id, bundle.accountId)}`}
                >
                  <span>{heroName(heroMap, match.hero_id)}</span>
                  <small>{fmtDateTime(match.start_time)}</small>
                  <strong className={(match.ranked_delta ?? 0) >= 0 ? 'is-positive' : 'is-negative'}>
                    {fmtSigned(match.ranked_delta)}
                  </strong>
                </a>
              ))}
            </div>
          )}
        </section>

        <section className="panel">
          <div className="panel__head">
            <div>
              <p className="panel__eyebrow">Активность</p>
              <h3>Когда и сколько играет</h3>
              <p className="panel__note">По доступной истории матчей и полю «матчей за 30 дней».</p>
            </div>
            <Activity size={20} className="panel__icon" aria-hidden />
          </div>
          <div className="dossier-metrics">
            <div className="dossier-metric">
              <small>Последний матч</small>
              <strong>{activity.lastPlayed ? fmtRelative(activity.lastPlayed) : '—'}</strong>
            </div>
            <div className="dossier-metric">
              <small>За 30 дней (Steam)</small>
              <strong>{fmtInt(profile?.matches_played_last_30d ?? 0)}</strong>
            </div>
            <div className="dossier-metric">
              <small>За 30 дней (история)</small>
              <strong>
                {fmtInt(activity.last30)} <em>{fmtInt(activity.activeDays30)} активных дней</em>
              </strong>
            </div>
            <div className="dossier-metric">
              <small>За 7 дней</small>
              <strong>{fmtInt(activity.last7)}</strong>
            </div>
            <div className="dossier-metric">
              <small>Любимый день</small>
              <strong>{activity.favoriteWeekday ?? '—'}</strong>
            </div>
            <div className="dossier-metric">
              <small>Любимое время</small>
              <strong>{activity.favoriteTimeBucket ?? '—'}</strong>
            </div>
            <div className="dossier-metric dossier-metric--wide">
              <small>Частый режим</small>
              <strong>
                {activity.favoriteMode
                  ? `${activity.favoriteMode.label} · ${fmtMatches(activity.favoriteMode.count)}`
                  : '—'}
              </strong>
            </div>
          </div>
        </section>

        <section className="panel">
          <div className="panel__head">
            <div>
              <p className="panel__eyebrow">Круг общения</p>
              <h3>Кто реально играет с аккаунтом</h3>
              <p className="panel__note">
                Только напарники из <code>same_party=true</code> — регулярные совместные матчи. Все Steam-друзья и
                их XML через прокси не запрашиваются.
              </p>
            </div>
            <Users size={20} className="panel__icon" aria-hidden />
          </div>

          {!extra.partyDone ? (
            <EmptyInline>Ищем постоянных напарников…</EmptyInline>
          ) : extra.partyError ? (
            <EmptyInline>Не удалось загрузить постоянных напарников. Остальные данные доступны.</EmptyInline>
          ) : partyRows.length === 0 ? (
            <EmptyInline>Постоянных напарников (same_party) не нашлось.</EmptyInline>
          ) : (
            <div className="party-grid">
              {partyRows.map((row) => {
                const friendSince = friendsById.get(row.accountId);
                const name = profileDisplayName(row.profile, row.accountId);
                return (
                  <a key={row.accountId} className="party-card" href={`#${playerPath(row.accountId)}`}>
                    {row.profile?.avatarfull ? (
                      <img
                        className="party-card__avatar"
                        src={row.profile.avatarfull}
                        alt=""
                        loading="lazy"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <span className="party-card__avatar party-card__avatar--fallback">{initials(name)}</span>
                    )}
                    <span className="party-card__main">
                      <strong>{name}</strong>
                      <small>
                        {fmtMatches(row.matches)} вместе · винрейт {fmtPercent(row.winrate)}
                      </small>
                      {friendSince && <em>В друзьях Steam с {fmtIso(friendSince)}</em>}
                    </span>
                  </a>
                );
              })}
            </div>
          )}
        </section>
      </div>

      <section className="panel">
        <div className="panel__head">
          <div>
            <p className="panel__eyebrow">Скилл против ранга</p>
            <h3>Статистика на героях против среднего</h3>
            <p className="panel__note">
              Сравниваем ваши средние на герое со средними по всем игрокам (без разбивки по рангам): винрейт, KDA,
              урон, точность, души и добивания. «Выше среднего» — не приговор, а повод посмотреть матчи.
            </p>
          </div>
          <Crosshair size={20} className="panel__icon" aria-hidden />
        </div>

        {extra.loading && skillRows.length === 0 ? (
          <EmptyInline>Считаем средние по героям…</EmptyInline>
        ) : extra.metaError && extra.heroMeta.length === 0 ? (
          <EmptyInline>Средние по героям не загрузились — сравнение временно недоступно.</EmptyInline>
        ) : skillRows.length === 0 ? (
          <EmptyInline>Нет статистики по героям для сравнения.</EmptyInline>
        ) : (
          <div className="skill-list">
            {skillRows.map((row) => (
              <div key={row.heroId} className="skill-row">
                <div className="skill-row__hero">
                  <HeroAvatar hero={heroMap.get(row.heroId)} heroId={row.heroId} />
                  <div>
                    <strong>{row.heroName}</strong>
                    <small>{fmtMatches(row.matches)}</small>
                  </div>
                </div>
                <div className="skill-row__metrics">
                  <SkillMetric
                    label="Винрейт"
                    value={fmtPercent(row.winrate)}
                    base={fmtPercent(row.baselineWinrate)}
                  />
                  <SkillMetric label="KDA" value={fmtKda(row.kda)} base={fmtKda(row.baselineKda)} />
                  <SkillMetric
                    label="Урон за матч"
                    value={fmtInt(row.damagePerMatch)}
                    base={row.baselineDamagePerMatch != null ? fmtInt(row.baselineDamagePerMatch) : null}
                  />
                  <SkillMetric
                    label="Точность"
                    value={fmtPercent(row.accuracy, 1)}
                    base={row.baselineAccuracy != null ? fmtPercent(row.baselineAccuracy, 1) : null}
                  />
                  <SkillMetric
                    label="Души за матч"
                    value={fmtInt(row.networthPerMatch)}
                    base={row.baselineNetworthPerMatch != null ? fmtInt(row.baselineNetworthPerMatch) : null}
                  />
                  <SkillMetric
                    label="Добивания за матч"
                    value={fmtInt(row.lastHitsPerMatch)}
                    base={row.baselineLastHitsPerMatch != null ? fmtInt(row.baselineLastHitsPerMatch) : null}
                  />
                </div>
                <span className={`skill-verdict skill-verdict--${row.verdict}`}>{VERDICT_LABEL[row.verdict]}</span>
              </div>
            ))}
          </div>
        )}
      </section>

      <details className="panel dossier-raw">
        <summary>
          <span>
            <strong>Все данные API</strong>
            <small>Сырые поля, на которых построено досье — без списка друзей Steam.</small>
          </span>
          <Eye size={18} aria-hidden />
        </summary>
        <pre>{JSON.stringify(rawData, null, 2)}</pre>
      </details>

      {cardOpen && <FighterCardModal data={cardData} onClose={() => setCardOpen(false)} />}
    </div>
  );
}
