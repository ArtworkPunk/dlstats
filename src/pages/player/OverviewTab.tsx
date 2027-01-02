import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Crosshair, Flame, Skull, Swords, TrendingUp, Wallet } from 'lucide-react';
import { getSteamProfiles } from '../../api';
import { LineChart } from '../../components/LineChart';
import { CompactMatchRow, HeroAvatar } from '../../components/MatchBits';
import {
  activityMonth,
  buildRatingSeries,
  currentStreak,
  heroPool,
  kdaRatio,
  lastDaysActivity,
  outcomeKind,
  profileDisplayName,
  recentForm,
  sortByNewest,
  summarizeMatches,
  toPeopleRows,
  WEEKDAYS_SHORT,
  type OutcomeKind,
} from '../../lib/account';
import { playerPath } from '../../lib/router';
import type { SteamProfile } from '../../types';
import {
  fmtCompact,
  fmtDate,
  fmtDecimal,
  fmtDuration,
  fmtInt,
  fmtKda,
  fmtMatches,
  fmtMonth,
  fmtPercent,
  fmtSigned,
  initials,
  plural,
} from '../../lib/format';
import { PercentilePanel } from './PercentilePanel';
import type { PlayerTabProps } from './shared';
import { EmptyInline } from './shared';

interface OverviewTabProps extends PlayerTabProps {
  onShowAllHeroes: () => void;
  onShowAllMatches: () => void;
  onShowHeroMatches: (heroId: number) => void;
  onShowSocial: () => void;
}

const FORM_LABEL: Record<OutcomeKind, string> = { win: 'W', loss: 'L', neutral: '–' };

export function OverviewTab({
  bundle,
  heroMap,
  onShowAllHeroes,
  onShowAllMatches,
  onShowHeroMatches,
  onShowSocial,
}: OverviewTabProps) {
  const [socialProfiles, setSocialProfiles] = useState<Map<number, SteamProfile>>(new Map());
  const history = useMemo(() => sortByNewest(bundle.history), [bundle.history]);
  const summary = useMemo(() => summarizeMatches(history), [history]);
  const streak = useMemo(() => currentStreak(history), [history]);
  const form = useMemo(() => recentForm(history, 14), [history]);
  const rating = useMemo(() => buildRatingSeries(history, 40), [history]);
  const heroes = useMemo(() => heroPool(bundle.heroStats, 5), [bundle.heroStats]);
  const recentMatches = useMemo(() => history.slice(0, 6), [history]);
  const trail = useMemo(() => history.slice(0, 12), [history]);
  const week = useMemo(() => lastDaysActivity(history, 7), [history]);
  const month = useMemo(() => activityMonth(history), [history]);
  const monthLabel = fmtMonth(month.monthStart);
  const topMates = useMemo(() => toPeopleRows(bundle.mates).slice(0, 3), [bundle.mates]);
  const topEnemies = useMemo(() => toPeopleRows(bundle.enemies).slice(0, 3), [bundle.enemies]);
  const socialIdsKey = useMemo(
    () => [...topMates, ...topEnemies].map((row) => row.accountId).join(','),
    [topMates, topEnemies],
  );

  useEffect(() => {
    if (!socialIdsKey) return;
    let alive = true;
    getSteamProfiles(socialIdsKey.split(',').map(Number))
      .then((list) => {
        if (alive) setSocialProfiles(new Map(list.map((profile) => [profile.account_id, profile])));
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [socialIdsKey]);

  if (!history.length) {
    return (
      <div className="panel empty-panel">
        <span className="empty-panel__sigil">∅</span>
        <h3>Матчей пока нет</h3>
        <p>
          Deadlock API не нашёл завершённых матчей для этого аккаунта. Если вы только начали играть, статистика
          появится после первых игр. Также данные могут быть недоступны для скрытых профилей.
        </p>
      </div>
    );
  }

  const winratePct = summary.winrate == null ? 0 : Math.round(summary.winrate * 100);
  const lastRating = rating.at(-1)?.value ?? 0;
  const ratingColor = lastRating >= 0 ? 'var(--brass)' : '#e35d3f';
  const streakText = streak.kind ? `${streak.kind === 'win' ? 'W' : 'L'}${streak.count}` : '—';
  const streakClass = streak.kind === 'win' ? 'is-positive' : streak.kind === 'loss' ? 'is-negative' : '';
  const streakHint = streak.kind
    ? `${streak.count} ${plural(
        streak.count,
        streak.kind === 'win' ? ['победа', 'победы', 'побед'] : ['поражение', 'поражения', 'поражений'],
      )} подряд`
    : 'Нет данных';

  const kpis = [
    {
      icon: Swords,
      label: 'Матчи',
      value: fmtInt(summary.total),
      sub: `${summary.wins} побед · ${summary.losses} поражений`,
      tone: 'brass',
    },
    {
      icon: TrendingUp,
      label: 'Винрейт',
      value: fmtPercent(summary.winrate, 1),
      sub: `${summary.wins + summary.losses} учтённых матчей`,
      tone: 'teal',
      ring: winratePct,
    },
    {
      icon: Crosshair,
      label: 'Средний KDA',
      value: fmtKda(summary.kda),
      sub: `${fmtDecimal(summary.avgKills)} / ${fmtDecimal(summary.avgDeaths)} / ${fmtDecimal(summary.avgAssists)}`,
      tone: 'rust',
    },
    {
      icon: Wallet,
      label: 'Средние души',
      value: fmtCompact(summary.avgNetWorth),
      sub: 'за матч',
      tone: 'brass',
    },
    {
      icon: Skull,
      label: 'Добивания',
      value: fmtInt(summary.avgLastHits + summary.avgDenies),
      sub: `${fmtInt(summary.avgLastHits)} крипов · ${fmtDecimal(summary.avgDenies)} отнято`,
      tone: 'teal',
    },
    {
      icon: Flame,
      label: 'Серия',
      value: streakText,
      sub: streakHint,
      tone: streak.kind === 'loss' ? 'rust' : 'brass',
      className: streakClass,
    },
  ];

  const chartPoints = rating.map((point) => ({
    label: fmtDate(point.startTime),
    value: point.value,
    tooltip: (
      <span className="chart-tip">
        <strong className={point.delta >= 0 ? 'is-positive' : 'is-negative'}>
          {point.delta >= 0 ? 'Победа' : 'Поражение'} · {fmtSigned(point.delta)} очков
        </strong>
        <span>
          {heroMap.get(point.heroId)?.name ?? `Герой #${point.heroId}`} · {fmtDate(point.startTime)}
        </span>
        <small>Сумма за отрезок: {fmtSigned(point.value)}</small>
      </span>
    ),
  }));

  return (
    <div className="tab-stack">
      <div className="kpi-grid">
        {kpis.map((item) => {
          const Icon = item.icon;
          return (
            <article className={`kpi-card kpi-card--${item.tone}`} key={item.label}>
              <div className="kpi-card__head">
                <span className="kpi-card__label">{item.label}</span>
                <Icon size={18} strokeWidth={1.8} aria-hidden />
              </div>
              <div className="kpi-card__body">
                <strong className={`kpi-card__value ${item.className ?? ''}`}>{item.value}</strong>
                {item.ring != null && (
                  <span
                    className="kpi-ring"
                    aria-hidden
                    style={{ background: `conic-gradient(var(--teal) ${item.ring}%, rgba(255,255,255,.08) 0)` }}
                  >
                    <i />
                  </span>
                )}
              </div>
              <small className="kpi-card__sub">{item.sub}</small>
            </article>
          );
        })}
      </div>

      <PercentilePanel bundle={bundle} heroMap={heroMap} />

      <div className="overview-grid overview-grid--top">
        <section className="panel rating-panel">
          <div className="panel__head">
            <div>
              <p className="panel__eyebrow">Рейтинг</p>
              <h3>Динамика очков</h3>
            </div>
            {rating.length > 0 && (
              <div className="rating-total">
                <small>за {fmtMatches(rating.length)}</small>
                <strong className={lastRating >= 0 ? 'is-positive' : 'is-negative'}>{fmtSigned(lastRating)}</strong>
              </div>
            )}
          </div>
          <p className="panel__note">
            Сумма рейтинговых дельт за последние матчи. Наведите на график, чтобы увидеть игру.
          </p>
          <LineChart
            points={chartPoints}
            color={ratingColor}
            includeZero
            formatY={(value) => fmtSigned(value)}
            ariaLabel="График изменения рейтинга по матчам"
            empty="В истории пока нет рейтинговых матчей с известной дельтой очков."
          />
        </section>

        <section className="panel form-panel">
          <div className="panel__head">
            <div>
              <p className="panel__eyebrow">Форма</p>
              <h3>Последние {form.length || 14} матчей</h3>
            </div>
            <span className="panel__stamp">свежие слева</span>
          </div>

          <div className="form-pills" aria-label="Результаты последних матчей">
            {form.map((outcome, index) => (
              <span
                key={`${outcome}-${index}`}
                className={`form-pill form-pill--${outcome}`}
                title={
                  outcome === 'win' ? 'Победа' : outcome === 'loss' ? 'Поражение' : 'Без оценки'
                }
              >
                {FORM_LABEL[outcome]}
              </span>
            ))}
          </div>

          <div className="form-stats">
            <div className="form-stat">
              <small>Текущая серия</small>
              <strong className={streakClass}>{streakText}</strong>
              <span>{streakHint}</span>
            </div>
            <div className="form-stat">
              <small>Винрейт</small>
              <strong>{fmtPercent(summary.winrate)}</strong>
              <span>
                {summary.wins} W · {summary.losses} L
                {summary.neutral > 0 ? ` · ${summary.neutral} без оценки` : ''}
              </span>
            </div>
          </div>

          <div className="form-meta">
            <span>
              <small>Средняя длительность</small>
              <strong>{fmtDuration(summary.avgDuration)}</strong>
            </span>
            <span>
              <small>Средний уровень</small>
              <strong>{fmtDecimal(summary.avgLevel)}</strong>
            </span>
          </div>

          {trail.length > 0 && (
            <div className="trail">
              <div className="trail__head">
                <small>Траектория последних {trail.length} матчей</small>
                <span>свежие слева</span>
              </div>
              <div className="trail__dots" aria-label="Результаты последних матчей">
                {trail.map((match) => {
                  const outcome = outcomeKind(match);
                  const delta = match.ranked_delta;
                  return (
                    <a
                      key={match.match_id}
                      className={`trail__dot trail__dot--${outcome}`}
                      href={`#/match/${match.match_id}?player=${match.account_id}`}
                      title={`${outcome === 'win' ? 'Победа' : outcome === 'loss' ? 'Поражение' : 'Без оценки'} · ${heroMap.get(match.hero_id)?.name ?? `Герой #${match.hero_id}`}${typeof delta === 'number' && delta !== 0 ? ` · ${fmtSigned(delta)} очков` : ''}`}
                    >
                      {outcome === 'win' ? 'W' : outcome === 'loss' ? 'L' : '–'}
                    </a>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      </div>

      <div className="overview-grid overview-grid--activity">
        <section className="panel activity-panel">
          <div className="panel__head">
            <div>
              <p className="panel__eyebrow">Активность</p>
              <h3>{monthLabel}</h3>
            </div>
            <span className="panel__stamp">{fmtInt(month.total)} матчей</span>
          </div>
          <div className="activity-calendar" aria-label={`Календарь активности за ${monthLabel}`}>
            <div className="activity-calendar__weekdays" aria-hidden>
              {WEEKDAYS_SHORT.map((weekday) => (
                <span key={weekday}>{weekday}</span>
              ))}
            </div>
            <div className="activity-grid">
              {month.weeks.flat().map((day, index) =>
                day ? (
                  <span
                    key={day.dayStart}
                    className={`activity-day ${day.wins > 0 && day.losses > 0 ? 'is-mixed' : day.wins > 0 ? 'is-win' : day.losses > 0 ? 'is-loss' : ''}`}
                    title={`${fmtDate(day.dayStart)}: ${day.wins} W · ${day.losses} L`}
                    aria-label={`${fmtDate(day.dayStart)}: ${day.wins} побед, ${day.losses} поражений`}
                  >
                    <b>{new Date(day.dayStart * 1000).getDate()}</b>
                    {day.total > 0 && <small>{day.wins}W {day.losses}L</small>}
                  </span>
                ) : (
                  <span key={`pad-${index}`} className="activity-day activity-day--pad" aria-hidden />
                ),
              )}
            </div>
          </div>
          <div className="activity-legend">
            <span><i className="is-win" /> победа</span>
            <span><i className="is-loss" /> поражение</span>
            <span><i className="is-mixed" /> вперемешку</span>
          </div>
        </section>

        <section className="panel week-panel">
          <div className="panel__head">
            <div>
              <p className="panel__eyebrow">Неделя</p>
              <h3>Винрейт за 7 дней</h3>
            </div>
            <span className="panel__stamp">
              {fmtInt(week.reduce((sum, day) => sum + day.wins, 0))} W ·{' '}
              {fmtInt(week.reduce((sum, day) => sum + day.losses, 0))} L
            </span>
          </div>
          <div className="week-bars" aria-label="Результаты по дням за последнюю неделю">
            {week.map((day) => {
              const date = new Date(day.dayStart * 1000);
              const label = date.toLocaleDateString('ru-RU', { weekday: 'short' });
              const total = day.wins + day.losses;
              const rate = total ? day.wins / total : 0;
              const height = total ? Math.max(18, Math.round(rate * 100)) : 8;
              return (
                <div className="week-bar" key={day.dayStart} title={`${label}: ${day.wins} W · ${day.losses} L`}>
                  <span className="week-bar__track">
                    <i
                      className={total === 0 ? 'is-empty' : rate >= 0.5 ? 'is-win' : 'is-loss'}
                      style={{ height: `${total === 0 ? 8 : height}%` }}
                    />
                  </span>
                  <small>{total ? fmtPercent(rate) : '—'}</small>
                  <span>{label}</span>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      <div className="overview-grid overview-grid--bottom">
        <section className="panel">
          <div className="panel__head">
            <div>
              <p className="panel__eyebrow">Пул героев</p>
              <h3>Любимые герои</h3>
            </div>
            <button type="button" className="link-btn" onClick={onShowAllHeroes}>
              Все герои <ArrowRight size={15} aria-hidden />
            </button>
          </div>

          {heroes.length === 0 ? (
            <EmptyInline>Нет статистики по героям.</EmptyInline>
          ) : (
            <div className="hero-mini-list">
              {heroes.map((heroStat) => {
                const hero = heroMap.get(heroStat.hero_id);
                const name = hero?.name ?? `Герой #${heroStat.hero_id}`;
                const winrate = heroStat.matches_played ? heroStat.wins / heroStat.matches_played : 0;
                return (
                  <button
                    type="button"
                    key={heroStat.hero_id}
                    className="hero-mini"
                    onClick={() => onShowHeroMatches(heroStat.hero_id)}
                    title={`Показать матчи на герое ${name}`}
                  >
                    {hero ? (
                      <HeroAvatar hero={hero} size="md" />
                    ) : (
                      <span className="hero-avatar hero-avatar--md" aria-hidden>
                        <span className="hero-avatar__fallback">{name.slice(0, 1)}</span>
                      </span>
                    )}
                    <span className="hero-mini__main">
                      <span className="hero-mini__title">
                        <strong>{name}</strong>
                        <small>{fmtMatches(heroStat.matches_played)}</small>
                      </span>
                      <span className="hero-mini__bar" aria-hidden>
                        <i style={{ width: `${Math.round(winrate * 100)}%` }} />
                      </span>
                      <small className="hero-mini__meta">
                        KDA {fmtKda(kdaRatio(heroStat.kills, heroStat.deaths, heroStat.assists))} ·{' '}
                        {fmtInt(heroStat.damage_per_min)} урона/мин
                      </small>
                    </span>
                    <span className="hero-mini__wr">
                      <strong>{fmtPercent(winrate)}</strong>
                      <small>винрейт</small>
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        <section className="panel">
          <div className="panel__head">
            <div>
              <p className="panel__eyebrow">Лента</p>
              <h3>Последние матчи</h3>
            </div>
            <button type="button" className="link-btn" onClick={onShowAllMatches}>
              Вся история <ArrowRight size={15} aria-hidden />
            </button>
          </div>
          <div className="compact-list">
            {recentMatches.map((match) => (
              <CompactMatchRow key={match.match_id} match={match} hero={heroMap.get(match.hero_id)} />
            ))}
          </div>
        </section>
      </div>

      {(topMates.length > 0 || topEnemies.length > 0) && (
        <div className="overview-grid overview-grid--social">
          {[
            { key: 'mates', eyebrow: 'Напарники', title: 'Чаще всего в команде', rows: topMates },
            { key: 'enemies', eyebrow: 'Соперники', title: 'Чаще всего против', rows: topEnemies },
          ].map((block) => (
            <section className="panel social-mini-panel" key={block.key}>
              <div className="panel__head">
                <div>
                  <p className="panel__eyebrow">{block.eyebrow}</p>
                  <h3>{block.title}</h3>
                </div>
                <button type="button" className="link-btn" onClick={onShowSocial}>
                  Все <ArrowRight size={15} aria-hidden />
                </button>
              </div>
              {block.rows.length === 0 ? (
                <EmptyInline>Нет данных о совместных матчах.</EmptyInline>
              ) : (
                <div className="social-mini-list">
                  {block.rows.map((row) => {
                    const profile = socialProfiles.get(row.accountId);
                    const name = profileDisplayName(profile, row.accountId);
                    const avatar = profile?.avatarmedium || profile?.avatar;
                    return (
                      <a key={row.accountId} className="social-mini" href={`#${playerPath(row.accountId)}`}>
                        {avatar ? (
                          <img className="social-mini__avatar" src={avatar} alt="" loading="lazy" referrerPolicy="no-referrer" />
                        ) : (
                          <span className="social-mini__avatar social-mini__avatar--fallback">
                            {initials(name)}
                          </span>
                        )}
                        <span className="social-mini__main">
                          <strong>{name}</strong>
                          <small>
                            {fmtInt(row.matches)} {plural(row.matches, ['матч', 'матча', 'матчей'])} ·{' '}
                            {fmtPercent(row.winrate)} винрейт
                          </small>
                        </span>
                        <strong className={row.winrate >= 0.5 ? 'is-positive' : 'is-negative'}>
                          {fmtInt(row.wins)} W
                        </strong>
                      </a>
                    );
                  })}
                </div>
              )}
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
