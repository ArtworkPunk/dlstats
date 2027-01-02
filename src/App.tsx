import { useEffect } from 'react';
import { ErrorState, PageShell, SiteFooter, SiteHeader } from './components/Layout';
import { useRoute } from './lib/router';
import { BuildsPage } from './pages/BuildsPage';
import { CrosshairPage } from './pages/CrosshairPage';
import { HeroPage } from './pages/HeroPage';
import { HeroesPage } from './pages/HeroesPage';
import { HomePage } from './pages/HomePage';
import { ItemsPage } from './pages/ItemsPage';
import { LiveArenaPage } from './pages/LivePage';
import { MatchPage } from './pages/MatchPage';
import { MetaPage } from './pages/MetaPage';
import { PatchesPage } from './pages/PatchesPage';
import { PlayerPage } from './pages/PlayerPage';
import backWall from './assets/back.webp';
import backRooftop from './assets/back1.webp';
import backStreet from './assets/back2.webp';

export default function App() {
  const route = useRoute();

  useEffect(() => {
    if (route.name === 'home') document.title = 'DLSTATS — статистика Deadlock';
    else if (route.name === 'player') document.title = `Досье #${route.accountId} — DLSTATS`;
    else if (route.name === 'match') document.title = `Матч #${route.matchId} — DLSTATS`;
    else if (route.name === 'live') document.title = 'Пульс Арены — DLSTATS';
    else if (route.name === 'meta') document.title = 'Мета Арены — DLSTATS';
    else if (route.name === 'heroes') document.title = 'Герои — DLSTATS';
    else if (route.name === 'hero') document.title = `Герой: ${route.slug} — DLSTATS`;
    else if (route.name === 'crosshair') document.title = 'Прицелы Deadlock — DLSTATS';
    else if (route.name === 'items') document.title = 'Предметы — DLSTATS';
    else if (route.name === 'builds') document.title = 'Сборки — DLSTATS';
    else if (route.name === 'patches') document.title = 'Патчи Deadlock — DLSTATS';
    else if (route.name === 'patch') document.title = `Патч — DLSTATS`;
    else document.title = 'Страница не найдена — DLSTATS';
  }, [route]);

  const showHeaderSearch = route.name === 'player' || route.name === 'match';

  return (
    <>
      <div className="zine-bg" aria-hidden>
        <figure className="zine-bg__poster zine-bg__poster--one">
          <img src={backRooftop} alt="" draggable={false} />
        </figure>
        <figure className="zine-bg__poster zine-bg__poster--two">
          <img src={backStreet} alt="" draggable={false} />
        </figure>
        <figure className="zine-bg__poster zine-bg__poster--three">
          <img src={backWall} alt="" draggable={false} />
        </figure>
      </div>
      <SiteHeader showSearch={showHeaderSearch} />
      {route.name === 'home' && <HomePage />}
      {route.name === 'player' && (
        <PlayerPage key={route.accountId} accountId={route.accountId} initialTab={route.tab} />
      )}
      {route.name === 'match' && (
        <MatchPage key={`${route.matchId}-${route.playerId ?? 'none'}`} matchId={route.matchId} playerId={route.playerId} />
      )}
      {route.name === 'live' && <LiveArenaPage />}
      {route.name === 'meta' && <MetaPage />}
      {route.name === 'heroes' && <HeroesPage />}
      {route.name === 'hero' && <HeroPage key={route.slug} slug={route.slug} />}
      {route.name === 'crosshair' && <CrosshairPage />}
      {route.name === 'items' && <ItemsPage />}
      {route.name === 'builds' && <BuildsPage />}
      {route.name === 'patches' && <PatchesPage patchKey={null} />}
      {route.name === 'patch' && <PatchesPage key={route.id} patchKey={route.id} />}
      {route.name === 'notFound' && (
        <PageShell>
          <div className="container page-container">
            <ErrorState
              title="Страница не найдена"
              message="Такого раздела нет. Возможно, ссылка устарела или в адресе опечатка."
              action={
                <a className="btn btn--primary" href="#/">
                  На главную
                </a>
              }
            />
          </div>
        </PageShell>
      )}
      <SiteFooter />
    </>
  );
}
