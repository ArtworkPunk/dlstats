import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  Crosshair,
  Globe2,
  History,
  Radio,
  ScanSearch,
  Sparkles,
  Swords,
  TrendingUp,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { getActiveMatches, getHeroMetaStats, getPatches, loadHeroes } from '../api';
import { SearchBox } from '../components/SearchBox';
import { PageShell } from '../components/Layout';
import { buildHeroMeta, liveMatchKind, liveModeLabel, livePulse } from '../lib/arena';
import { fmtInt, fmtMatches, fmtPercent } from '../lib/format';
import { parsePatchContent, patchId, patchRawContent, sortPatches } from '../lib/patches';
import { getRecent, type RecentEntry } from '../lib/recent';
import { matchPath, navigate, playerPath } from '../lib/router';
import type { ActiveMatch, Hero } from '../types';

const DEMO_ACCOUNT_ID = 693993005;

const FEATURES: { icon: LucideIcon; title: string; text: string; href?: string }[] = [
  {
    icon: History,
    title: 'История матчей',
    text: 'Каждая игра с фильтрами по режиму, герою и результату. K/D/A, души, добивания и дельта рейтинга.',
  },
  {
    icon: TrendingUp,
    title: 'Рейтинг и форма',
    text: 'Текущий ранг, динамика очков за последние рейтинговые матчи, серия побед или поражений.',
  },
  {
    icon: Swords,
    title: 'Герои',
    text: 'Винрейт, KDA, урон в минуту, точность и MVP-награды по каждому герою из вашего пула.',
  },
  {
    icon: Users,
    title: 'Напарники и враги',
    text: 'С кем вы чаще играете и выигрываете, а кому чаще уступаете — с переходом в их профиль.',
  },
  {
    icon: Globe2,
    title: 'Регион и активность',
    text: 'Серверы и дата-центры по месяцам, распределение режимов и тепловая карта по дням недели.',
  },
  {
    icon: ScanSearch,
    title: 'Разбор матча',
    text: 'Все 12 игроков, финальные сборки, урон, график душ по минутам и средний темп команды.',
  },
  {
    icon: Radio,
    title: 'Пульс Арены',
    text: 'Живые матчи в реальном времени: накал пары, души, составы и переход к трансляции.',
    href: '#/live',
  },
  {
    icon: BarChart3,
    title: 'Мета Арены',
    text: 'Глобальный винрейт и популярность героев, распределение игроков по рангам.',
    href: '#/meta',
  },
  {
    icon: Crosshair,
    title: 'Прицелы',
    text: 'Конструктор прицела с живым предпросмотром, импортом кода и скачиванием PNG.',
    href: '#/crosshair',
  },
];

interface DashboardPatch {
  id: string;
  title: string;
  date: string;
  buffs: number;
  nerfs: number;
  neutral: number;
}

interface DashboardHero {
  heroId: number;
  winrate: number;
  matches: number;
}

export function HomePage() {
  const [heroes, setHeroes] = useState<Hero[]>([]);
  const [recent] = useState<RecentEntry[]>(() => getRecent());
  const [patch, setPatch] = useState<DashboardPatch | null>(null);
  const [topHeroes, setTopHeroes] = useState<DashboardHero[]>([]);
  const [liveMatches, setLiveMatches] = useState<ActiveMatch[]>([]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, []);

  useEffect(() => {
    let alive = true;
    loadHeroes()
      .then((list) => {
        if (alive) setHeroes(list);
      })
      .catch(() => undefined);
    Promise.allSettled([getPatches(), getHeroMetaStats(), getActiveMatches()]).then(
      ([patchesResult, metaResult, liveResult]) => {
        if (!alive) return;
        if (liveResult.status === 'fulfilled') {
          setLiveMatches(
            liveResult.value
              .filter((match) => liveMatchKind(match) === 'ranked')
              .sort((a, b) => livePulse(b) - livePulse(a))
              .slice(0, 3),
          );
        }
      if (patchesResult.status === 'fulfilled') {
        const latest = sortPatches(patchesResult.value)[0];
        if (latest) {
          const parsed = parsePatchContent(patchRawContent(latest));
          setPatch({
            id: patchId(latest),
            title: latest.title,
            date: latest.pub_date,
            buffs: parsed.buffs,
            nerfs: parsed.nerfs,
            neutral: parsed.neutral,
          });
        }
      }
      if (metaResult.status === 'fulfilled') {
        setTopHeroes(
          buildHeroMeta(metaResult.value)
            .sort((a, b) => b.winrate - a.winrate || b.matches - a.matches)
            .slice(0, 6)
            .map((row) => ({ heroId: row.heroId, winrate: row.winrate, matches: row.matches })),
        );
      }
    });
    return () => {
      alive = false;
    };
  }, []);

  const heroMap = useMemo(() => new Map(heroes.map((hero) => [hero.id, hero])), [heroes]);

  const showcase = useMemo(() => {
    const preferredIds = [3, 13, 1, 7, 64];
    const active = heroes.filter(
      (hero) =>
        hero.player_selectable &&
        !hero.disabled &&
        !hero.in_development &&
        (hero.images?.icon_hero_card_webp || hero.images?.icon_hero_card || hero.images?.top_bar_vertical_image_webp),
    );
    const preferred = preferredIds
      .map((id) => active.find((hero) => hero.id === id))
      .filter((hero): hero is Hero => Boolean(hero));
    const rest = active.filter((hero) => !preferredIds.includes(hero.id));
    return [...preferred, ...rest].slice(0, 3);
  }, [heroes]);

  return (
    <PageShell>
      <section className="home-hero">
        <div className="home-hero__glow" aria-hidden />
        <div className="container home-hero__grid">
          <div className="home-hero__copy">
            <p className="eyebrow">
              <span className="eyebrow__line" aria-hidden />
              Аналитика Deadlock
            </p>
            <h1 className="home-title">
              Твой след
              <br />
              <span>в матчах</span>
            </h1>
            <p className="home-lead">
              DLSTATS собирает историю матчей, рейтинг, героев, напарников, серверы и живые матчи в одно досье. Без
              установки, регистрации и лишних кликов.
            </p>

            <SearchBox variant="hero" />

            <div className="home-hints">
              <button
                type="button"
                className="text-link"
                onClick={() => navigate(playerPath(DEMO_ACCOUNT_ID))}
              >
                Открыть демо-профиль <ArrowRight size={15} aria-hidden />
              </button>
              <span className="home-hints__sep" aria-hidden>
                /
              </span>
              <span>ник, SteamID64, SteamID3 или ссылка на Steam</span>
            </div>
          </div>

          <div className="home-hero__art" aria-hidden={showcase.length === 0}>
            <div className="hero-collage">
              {showcase.map((hero, index) => {
                // Вертикальная картинка всего 120×200, карточка героя — 280×380.
                const art =
                  hero.images.icon_hero_card_webp ??
                  hero.images.icon_hero_card ??
                  hero.images.top_bar_vertical_image_webp ??
                  hero.images.top_bar_vertical_image;
                return (
                  <figure key={hero.id} className={`hero-collage__card hero-collage__card--${index + 1}`}>
                    {art && (
                      <img
                        className="hero-collage__art"
                        src={art}
                        alt=""
                        loading={index === 0 ? 'eager' : 'lazy'}
                        referrerPolicy="no-referrer"
                      />
                    )}
                    <div className="hero-collage__shade" />
                    <figcaption>
                      <span className="hero-collage__index">0{index + 1}</span>
                      <span className="hero-collage__name">{hero.name}</span>
                      <span className="hero-collage__role">{hero.description?.role ?? hero.class_name}</span>
                    </figcaption>
                  </figure>
                );
              })}
              {showcase.length === 0 && (
                <>
                  <div className="hero-collage__card hero-collage__card--1 hero-collage__card--skeleton" />
                  <div className="hero-collage__card hero-collage__card--2 hero-collage__card--skeleton" />
                  <div className="hero-collage__card hero-collage__card--3 hero-collage__card--skeleton" />
                </>
              )}
            </div>
            <div className="hero-collage__stamp">
              <Sparkles size={15} />
              <span>12 игроков · 1 история</span>
            </div>
            <span className="hero-collage__ring hero-collage__ring--one" />
            <span className="hero-collage__ring hero-collage__ring--two" />
          </div>
        </div>

        <div className="container">
          <div className="home-marquee" aria-hidden>
            <span>Ranked</span>
            <i>◆</i>
            <span>Street Brawl</span>
            <i>◆</i>
            <span>История матчей</span>
            <i>◆</i>
            <span>Сборки</span>
            <i>◆</i>
            <span>Рейтинг</span>
            <i>◆</i>
            <span>Напарники</span>
            <i>◆</i>
            <span>Регион</span>
          </div>
        </div>
      </section>

      {(recent.length > 0 || patch || topHeroes.length > 0 || liveMatches.length > 0) && (
        <section className="home-dash container" aria-label="Свежая сводка">
          <div className="home-dash__grid">
            {liveMatches.length > 0 && (
              <div className="panel home-dash__card">
                <p className="panel__eyebrow">Сейчас в игре</p>
                <strong className="home-dash__title">{fmtMatches(liveMatches.length)} на Арене</strong>
                <div className="home-dash__links">
                  {liveMatches.map((match) => (
                    <a
                      key={match.match_id}
                      className="home-dash__link"
                      href={`#${matchPath(match.match_id)}`}
                    >
                      <span>{liveModeLabel(match)}</span>
                      <small>накал {livePulse(match)}</small>
                    </a>
                  ))}
                </div>
                <a className="home-dash__hint" href="#/live">
                  Все живые матчи →
                </a>
              </div>
            )}
            {recent.length > 0 && (
              <div className="panel home-dash__card">
                <p className="panel__eyebrow">Вы недавно смотрели</p>
                <div className="home-dash__links">
                  {recent.map((entry) => (
                    <a
                      key={`${entry.kind}-${entry.id}`}
                      className="home-dash__link"
                      href={`#${entry.kind === 'player' ? playerPath(entry.id) : matchPath(entry.id)}`}
                    >
                      <span>{entry.label}</span>
                      <small>{entry.kind === 'player' ? 'Игрок' : 'Матч'}</small>
                    </a>
                  ))}
                </div>
              </div>
            )}

            {patch && (
              <a className="panel home-dash__card home-dash__card--link" href={`#/patches/${patch.id}`}>
                <p className="panel__eyebrow">Свежий патч</p>
                <strong className="home-dash__title">{patch.title}</strong>
                <span className="home-dash__meta">
                  <span>▲ {fmtInt(patch.buffs)}</span>
                  <span>▼ {fmtInt(patch.nerfs)}</span>
                  <span>● {fmtInt(patch.neutral)}</span>
                </span>
                <small className="home-dash__hint">Все изменения по героям и предметам →</small>
              </a>
            )}

            {topHeroes.length > 0 && (
              <div className="panel home-dash__card">
                <p className="panel__eyebrow">Топ винрейта · мета</p>
                <div className="home-dash__links">
                  {topHeroes.map((row, index) => (
                    <a key={row.heroId} className="home-dash__link" href="#/meta">
                      <span>
                        {index + 1}. {heroMap.get(row.heroId)?.name ?? `Герой #${row.heroId}`}
                      </span>
                      <small>{fmtPercent(row.winrate, 1)}</small>
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      <section className="home-features container" id="about">
        <div className="section-head">
          <div>
            <p className="eyebrow">
              <span className="eyebrow__line" aria-hidden />
              Что внутри
            </p>
            <h2 className="section-title">Одно досье — вся игра</h2>
          </div>
          <p className="section-note">
            Данные приходят напрямую из Deadlock API. Мы только складываем их в понятную картину и добавляем контекст.
          </p>
        </div>

        <div className="feature-grid">
          {FEATURES.map((feature, index) => {
            const Icon = feature.icon;
            const content = (
              <>
                <div className="feature-card__top">
                  <span className="feature-card__icon">
                    <Icon size={22} strokeWidth={1.7} aria-hidden />
                  </span>
                  <span className="feature-card__num">{String(index + 1).padStart(2, '0')}</span>
                </div>
                <h3>{feature.title}</h3>
                <p>{feature.text}</p>
              </>
            );
            return feature.href ? (
              <a className="feature-card feature-card--link" href={feature.href} key={feature.title}>
                {content}
              </a>
            ) : (
              <article className="feature-card" key={feature.title}>
                {content}
              </article>
            );
          })}
        </div>
      </section>

      <section className="home-cta">
        <div className="container home-cta__inner">
          <div>
            <p className="eyebrow">
              <span className="eyebrow__line" aria-hidden />
              Без аккаунта и API-ключей
            </p>
            <h2 className="section-title">Введите ник — остальное покажем мы</h2>
          </div>
          <div className="home-cta__actions">
            <button type="button" className="btn btn--primary" onClick={() => navigate(playerPath(DEMO_ACCOUNT_ID))}>
              Смотреть демо <ArrowRight size={17} aria-hidden />
            </button>
            <a className="btn btn--ghost" href="https://api.deadlock-api.com/" target="_blank" rel="noreferrer">
              Документация API <ArrowUpRight size={16} aria-hidden />
            </a>
          </div>
        </div>
      </section>
    </PageShell>
  );
}
