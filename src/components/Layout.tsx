import type { ReactNode } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { SearchBox } from './SearchBox';

export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <a className={`brand ${compact ? 'brand--compact' : ''}`} href="#/" aria-label="DLSTATS — на главную">
      <span className="brand__mark" aria-hidden>
        <svg viewBox="0 0 40 40" width="34" height="34">
          <path d="M20 2 38 20 20 38 2 20Z" fill="none" stroke="currentColor" strokeWidth="1.6" />
          <path d="M20 7.5 32.5 20 20 32.5 7.5 20Z" fill="none" stroke="currentColor" strokeWidth="0.8" opacity="0.45" />
          <path d="M14.5 13h6.2c4.7 0 8 2.8 8 7s-3.3 7-8 7h-6.2Zm4 3.6v6.8h2.1c2.3 0 4-1.2 4-3.4s-1.7-3.4-4-3.4Z" fill="currentColor" />
        </svg>
      </span>
      <span className="brand__text">
        <span className="brand__name">
          DL<span>STATS</span>
        </span>
        {!compact && <span className="brand__tag">Deadlock analytics</span>}
      </span>
    </a>
  );
}

export function SiteHeader({ showSearch }: { showSearch: boolean }) {
  return (
    <header className="site-header">
      <div className="container site-header__inner">
        <Brand />
        {showSearch && (
          <div className="site-header__search">
            <SearchBox variant="compact" />
          </div>
        )}
        <nav className="site-header__nav" aria-label="Основная навигация">
          <a className="nav-link" href="#/">
            Поиск
          </a>
          <a className="nav-link" href="#/live">
            Пульс
          </a>
          <a className="nav-link" href="#/meta">
            Мета
          </a>
          <a className="nav-link nav-link--external" href="https://api.deadlock-api.com/" target="_blank" rel="noreferrer">
            Deadlock API <ArrowUpRight size={14} aria-hidden />
          </a>
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="container site-footer__inner">
        <div className="site-footer__brand">
          <Brand compact />
          <p>
            Неофициальный фанатский проект. Не связан с Valve Corporation. Данные —{' '}
            <a href="https://deadlock-api.com/" target="_blank" rel="noreferrer">
              Deadlock API
            </a>
            , изображения героев и рангов принадлежат их правообладателям.
          </p>
        </div>
        <div className="site-footer__meta">
          <span>DLSTATS / 2026</span>
          <span className="site-footer__rule" aria-hidden />
          <span>Сделано для тех, кто считает каждую душу</span>
        </div>
      </div>
    </footer>
  );
}

export function PageShell({ children }: { children: ReactNode }) {
  return <main className="page">{children}</main>;
}

export function ErrorState({
  title,
  message,
  action,
}: {
  title: string;
  message: string;
  action?: ReactNode;
}) {
  return (
    <section className="state-card state-card--error" role="alert">
      <span className="state-card__sigil" aria-hidden>
        !
      </span>
      <h1>{title}</h1>
      <p>{message}</p>
      {action}
    </section>
  );
}
