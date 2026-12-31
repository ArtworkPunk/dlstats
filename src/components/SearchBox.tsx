import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowUpRight, LoaderCircle, Search, X } from 'lucide-react';
import { matchExists, resolveSteamVanity, searchSteam } from '../api';
import { parseAccountInput, parseMatchIdInput } from '../lib/account';
import { fmtInt, initials } from '../lib/format';
import { matchPath, navigate, playerPath } from '../lib/router';
import type { SteamProfile } from '../types';

interface SearchBoxProps {
  variant?: 'hero' | 'compact';
  autoFocus?: boolean;
}

export function SearchBox({ variant = 'hero', autoFocus = false }: SearchBoxProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SteamProfile[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const requestRef = useRef(0);
  const lastLiveQuery = useRef('');

  const choose = useCallback((profile: SteamProfile) => {
    requestRef.current += 1;
    setQuery('');
    setResults([]);
    setOpen(false);
    setError(null);
    setLoading(false);
    lastLiveQuery.current = '';
    inputRef.current?.blur();
    navigate(playerPath(profile.account_id));
  }, []);

  const runSearch = useCallback(
    async (raw: string, live: boolean) => {
      const matchId = parseMatchIdInput(raw);
      if (matchId != null) {
        const requestId = ++requestRef.current;
        setLoading(true);
        setError(null);
        const found = await matchExists(matchId);
        if (requestId !== requestRef.current) return;
        setLoading(false);
        if (found) {
          requestRef.current += 1;
          setResults([]);
          setOpen(false);
          setQuery('');
          lastLiveQuery.current = '';
          inputRef.current?.blur();
          navigate(matchPath(matchId));
          return;
        }
        // При вводе не уводим в профиль: числовой ID может быть и ID аккаунта.
        if (live) return;
      }

      const parsed = parseAccountInput(raw);
      if (!parsed) {
        if (!live) {
          setError('Введите ник, SteamID, ссылку на профиль Steam или ID матча.');
          setOpen(false);
        }
        return;
      }

      if (parsed.kind === 'id') {
        requestRef.current += 1;
        setLoading(false);
        setError(null);
        setResults([]);
        setOpen(false);
        setQuery('');
        lastLiveQuery.current = '';
        navigate(playerPath(parsed.id));
        return;
      }

      if (parsed.kind === 'vanity') {
        // В подсказках по вводу ссылку /id/... не резолвим, чтобы не дёргать CORS-прокси на каждую букву.
        if (live) return;
        const requestId = ++requestRef.current;
        setLoading(true);
        setError(null);
        setResults([]);
        setOpen(false);
        try {
          const accountId = await resolveSteamVanity(parsed.vanity);
          if (requestId !== requestRef.current) return;
          setQuery('');
          lastLiveQuery.current = '';
          navigate(playerPath(accountId));
        } catch (caught) {
          if (requestId === requestRef.current) {
            setError(caught instanceof Error ? caught.message : 'Не удалось открыть профиль Steam по ссылке.');
          }
        } finally {
          if (requestId === requestRef.current) setLoading(false);
        }
        return;
      }

      const requestId = ++requestRef.current;
      setLoading(true);
      setError(null);
      try {
        let list = await searchSteam(parsed.name, 8, false);
        if (!list.length) list = await searchSteam(parsed.name, 8, true);
        if (requestId !== requestRef.current) return;

        if (!list.length) {
          setResults([]);
          setOpen(false);
          if (!live) setError('Никого не нашли. Проверьте ник или вставьте SteamID / ссылку на профиль.');
          return;
        }
        if (!live && list.length === 1) {
          choose(list[0]);
          return;
        }
        setResults(list);
        setOpen(true);
      } catch (caught) {
        if (requestId !== requestRef.current) return;
        if (!live) {
          setResults([]);
          setOpen(false);
          setError(caught instanceof Error ? caught.message : 'Не удалось выполнить поиск.');
        }
      } finally {
        if (requestId === requestRef.current) setLoading(false);
      }
    },
    [choose],
  );

  // Подсказки по мере ввода. Для id и ссылок /id/... поиск не нужен — Enter открывает профиль.
  useEffect(() => {
    const raw = query.trim();
    const parsed = parseAccountInput(raw);
    const matchCandidate = parseMatchIdInput(raw) != null;
    if (raw.length < 2 || (parsed && parsed.kind !== 'name' && !matchCandidate)) {
      lastLiveQuery.current = '';
      setResults([]);
      setOpen(false);
      setError(null);
      return;
    }
    if (raw === lastLiveQuery.current) return;
    lastLiveQuery.current = raw;
    const timer = window.setTimeout(() => void runSearch(raw, true), 550);
    return () => window.clearTimeout(timer);
  }, [query, runSearch]);

  useEffect(() => {
    if (variant !== 'compact') return;
    const onPointerDown = (event: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [variant]);

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!loading) void runSearch(query, false);
  };

  const clear = () => {
    requestRef.current += 1;
    lastLiveQuery.current = '';
    setQuery('');
    setResults([]);
    setOpen(false);
    setError(null);
    setLoading(false);
    inputRef.current?.focus();
  };

  return (
    <div className={`search search--${variant} ${open ? 'is-open' : ''}`} ref={wrapRef}>
      <form className="search__bar" onSubmit={handleSubmit} role="search">
        <Search className="search__icon" size={20} aria-hidden />
        <input
          ref={inputRef}
          className="search__input"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onFocus={() => results.length > 0 && setOpen(true)}
          onKeyDown={(event) => {
            if (event.key === 'Escape') setOpen(false);
          }}
          placeholder={variant === 'hero' ? 'Ник, SteamID, ссылка на Steam или ID матча' : 'Найти аккаунт или матч…'}
          aria-label="Поиск игрока или матча Deadlock"
          autoComplete="off"
          spellCheck={false}
          autoFocus={autoFocus}
          enterKeyHint="search"
        />
        {query && (
          <button type="button" className="search__clear" onClick={clear} aria-label="Очистить поле">
            <X size={16} />
          </button>
        )}
        <button
          type="submit"
          className="search__submit"
          disabled={loading || !query.trim()}
          aria-label={variant === 'compact' ? 'Найти' : undefined}
        >
          {loading ? (
            <LoaderCircle className="spin" size={18} aria-hidden />
          ) : variant === 'compact' ? (
            <Search size={16} aria-hidden />
          ) : null}
          <span>{variant === 'hero' ? 'Найти' : 'OK'}</span>
        </button>
      </form>

      {error && (
        <p className="search__message" role="alert">
          {error}
        </p>
      )}

      {open && results.length > 0 && (
        <div className="search__results" role="listbox" aria-label="Найденные профили">
          <div className="search__results-head">
            <span>Найденные профили</span>
            <span>{results.length}</span>
          </div>
          {results.map((profile) => (
            <button
              key={profile.account_id}
              type="button"
              className="search-result"
              role="option"
              aria-selected={false}
              onClick={() => choose(profile)}
            >
              {profile.avatar ? (
                <img
                  className="search-result__avatar"
                  src={profile.avatar}
                  alt=""
                  loading="lazy"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <span className="search-result__avatar search-result__avatar--fallback">
                  {initials(profile.personaname)}
                </span>
              )}
              <span className="search-result__main">
                <strong>{profile.personaname}</strong>
                {profile.realname && <small>{profile.realname}</small>}
              </span>
              <span className="search-result__meta">
                <small>за 30 дней</small>
                <strong>{fmtInt(profile.matches_played_last_30d)}</strong>
              </span>
              <ArrowUpRight className="search-result__arrow" size={18} aria-hidden />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
