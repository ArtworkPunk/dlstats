import { useState, type ReactNode } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { SearchBox } from './SearchBox';
import { getTheme, setTheme, THEMES } from '../lib/theme';

export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <a className={`brand ${compact ? 'brand--compact' : ''}`} href="#/" aria-label="DLSTATS — на главную">
      <span className="brand__mark" aria-hidden>
        <svg viewBox="0 0 40 40" width="34" height="34">
          <path d="M20 2 38 20 20 38 2 20Z" fill="none" stroke="currentColor" strokeWidth="1.6" />
          <path d="M20 7.5 32.5 20 20 32.5 7.5 20Z" fill="none" stroke="currentColor" strokeWidth="0.8" opacity="0.45" />
          <g className="brand__glyph brand__glyph--d">
            <path d="M14.5 13h6.2c4.7 0 8 2.8 8 7s-3.3 7-8 7h-6.2Zm4 3.6v6.8h2.1c2.3 0 4-1.2 4-3.4s-1.7-3.4-4-3.4Z" fill="currentColor" />
          </g>
          {/* Клыки нарисованы вверх ногами: при повороте марки на 180° встают ровно. */}
          <g className="brand__glyph brand__glyph--fangs" transform="rotate(180 20 20)">
            <path d="M11.5 13.5Q20 17 28.5 13.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            <path d="M13.2 14.4 18.6 15.4 15.6 28Z" fill="currentColor" />
            <path d="M21.4 15.4 26.8 14.4 24.4 28Z" fill="currentColor" />
          </g>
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
          <a className="nav-link" href="#/heroes">
            Герои
          </a>
          <a className="nav-link" href="#/crosshair">
            Прицелы
          </a>
          <a className="nav-link" href="#/items">
            Предметы
          </a>
          <a className="nav-link" href="#/builds">
            Билды
          </a>
          <a className="nav-link" href="#/patches">
            Патчи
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
          <ThemeSwitcher />
        </div>
      </div>
    </footer>
  );
}

function ThemeSwitcher() {
  const [theme, setLocalTheme] = useState(getTheme);
  return (
    <span className="theme-switch" role="group" aria-label="Тема оформления">
      <small>Тема</small>
      {THEMES.map((option) => (
        <button
          key={option.id}
          type="button"
          className={`theme-switch__btn ${theme === option.id ? 'is-active' : ''}`}
          aria-pressed={theme === option.id}
          title={option.hint}
          onClick={() => {
            setTheme(option.id);
            setLocalTheme(option.id);
          }}
        >
          {option.label}
        </button>
      ))}
    </span>
  );
}

export interface PageHeadProps {
  eyebrow: ReactNode;
  title: ReactNode;
  lead?: ReactNode;
  className?: string;
  back?: { href: string; label: string } | null;
  updated?: ReactNode;
  actions?: ReactNode;
  kpi?: ReactNode;
  children?: ReactNode;
}

/** Единый заголовок страницы: метка раздела, крупный заголовок, лид, чип назад и действия справа. */
export function PageHead({
  eyebrow,
  title,
  lead,
  className = '',
  back = { href: '#/', label: 'На главную' },
  updated,
  actions,
  kpi,
  children,
}: PageHeadProps) {
  return (
    <section className={`arena-hero ${className}`.trim()}>
      <div className="container">
        <div className="arena-hero__bar">
          {back ? (
            <a className="crumb" href={back.href}>
              {back.label}
            </a>
          ) : (
            <span />
          )}
          <div className="arena-hero__actions">
            {updated && <span className="live-updated">{updated}</span>}
            {actions}
          </div>
        </div>
        <p className="eyebrow">
          <span className="eyebrow__line" aria-hidden />
          {eyebrow}
        </p>
        <div className="arena-hero__title">
          <div>
            <h1>{title}</h1>
            {lead && <p className="arena-hero__lead">{lead}</p>}
          </div>
          {kpi}
        </div>
        {children}
      </div>
    </section>
  );
}

const TOOL_LINKS: { href: string; label: string }[] = [
  { href: '#/', label: 'Поиск игрока' },
  { href: '#/items', label: 'Предметы' },
  { href: '#/builds', label: 'Сборки' },
  { href: '#/meta', label: 'Мета Арены' },
  { href: '#/heroes', label: 'Герои' },
  { href: '#/crosshair', label: 'Прицелы' },
  { href: '#/live', label: 'Пульс Арены' },
  { href: '#/patches', label: 'Патчи' },
];

export function MoreTools({ current }: { current?: string }) {
  return (
    <section className="more-tools" aria-label="Другие разделы">
      <div className="container more-tools__inner">
        <p className="more-tools__title">Другие разделы</p>
        <nav className="more-tools__links">
          {TOOL_LINKS.filter((link) => link.href !== current).map((link) => (
            <a key={link.href} className="more-tools__link" href={link.href}>
              {link.label}
            </a>
          ))}
        </nav>
      </div>
    </section>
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
