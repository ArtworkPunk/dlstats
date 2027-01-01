import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { ArrowLeft, ArrowUpRight, ChevronRight, RefreshCw, Search } from 'lucide-react';
import { getPatches, loadHeroes } from '../api';
import { ErrorState, MoreTools, PageHead, PageShell } from '../components/Layout';
import { fmtInt } from '../lib/format';
import { ITEM_CATALOG } from '../lib/items';
import {
  classifyPatchSubject,
  filterParsedPatch,
  matchPatchSearch,
  parsePatchContent,
  patchId,
  patchRawContent,
  sortPatches,
  type ParsedPatch,
  type PatchKind,
  type PatchTone,
} from '../lib/patches';
import type { Hero, PatchNote } from '../types';

type ToneFilter = 'all' | PatchTone;
type KindFilter = 'all' | PatchKind;

const KIND_FILTERS: { id: KindFilter; label: string }[] = [
  { id: 'all', label: 'Все изменения' },
  { id: 'hero', label: 'Герои' },
  { id: 'item', label: 'Предметы' },
];

const TONE_FILTERS: { id: ToneFilter; label: string }[] = [
  { id: 'all', label: 'Все' },
  { id: 'buff', label: 'Усиления' },
  { id: 'nerf', label: 'Ослабления' },
  { id: 'neutral', label: 'Прочее' },
];

const MONTHS_RU = ['ЯНВ', 'ФЕВ', 'МАР', 'АПР', 'МАЙ', 'ИЮН', 'ИЮЛ', 'АВГ', 'СЕН', 'ОКТ', 'НОЯ', 'ДЕК'];
const TONE_LABEL: Record<PatchTone, string> = { buff: 'усиление', nerf: 'ослабление', neutral: 'изменение' };

function parseDate(date: string): Date | null {
  const parsed = new Date(date);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function dateParts(date: string): { day: string; month: string; year: string } {
  const value = parseDate(date);
  if (!value) return { day: '—', month: '', year: '' };
  return {
    day: String(value.getUTCDate()),
    month: MONTHS_RU[value.getUTCMonth()] ?? '',
    year: String(value.getUTCFullYear()),
  };
}

function ToneBar({ parsed }: { parsed: ParsedPatch }) {
  const total = Math.max(1, parsed.changes.length);
  return (
    <div className="patch-bar" aria-hidden>
      {parsed.nerfs > 0 && <i className="is-nerf" style={{ width: `${(parsed.nerfs / total) * 100}%` }} />}
      {parsed.neutral > 0 && <i className="is-neutral" style={{ width: `${(parsed.neutral / total) * 100}%` }} />}
      {parsed.buffs > 0 && <i className="is-buff" style={{ width: `${(parsed.buffs / total) * 100}%` }} />}
    </div>
  );
}

function ToneCounts({ parsed }: { parsed: ParsedPatch }) {
  return (
    <span className="patch-counts">
      {parsed.buffs > 0 && <span className="is-buff">▲ {parsed.buffs}</span>}
      {parsed.nerfs > 0 && <span className="is-nerf">▼ {parsed.nerfs}</span>}
      {parsed.neutral > 0 && <span className="is-neutral">● {parsed.neutral}</span>}
    </span>
  );
}

interface PatchesPageProps {
  patchKey: string | null;
}

export function PatchesPage({ patchKey }: PatchesPageProps) {
  const [patches, setPatches] = useState<PatchNote[]>([]);
  const [heroes, setHeroes] = useState<Hero[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [tone, setTone] = useState<ToneFilter>('all');
  const [kind, setKind] = useState<KindFilter>('all');
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [patchKey]);

  useEffect(() => {
    let alive = true;
    loadHeroes()
      .then((list) => {
        if (alive) setHeroes(list);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  const heroNames = useMemo(() => new Set(heroes.map((hero) => hero.name.trim().toLowerCase())), [heroes]);
  const itemNames = useMemo(
    () => new Set(Object.values(ITEM_CATALOG).map((meta) => meta.n.trim().toLowerCase())),
    [],
  );

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError(null);
    getPatches()
      .then((list) => {
        if (alive) setPatches(sortPatches(list));
      })
      .catch((caught: unknown) => {
        if (alive) setError(caught instanceof Error ? caught.message : 'Не удалось загрузить патчи.');
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [refreshKey]);

  const parsedList = useMemo(
    () => patches.map((patch) => ({ patch, parsed: parsePatchContent(patchRawContent(patch)), id: patchId(patch) })),
    [patches],
  );

  const active = patchKey ? parsedList.find((item) => item.id === patchKey) ?? null : null;

  const visible = useMemo(
    () =>
      parsedList
        .map((item) => ({
          ...item,
          parsed: filterParsedPatch(item.parsed, kind, heroNames, itemNames),
        }))
        .filter(({ patch, parsed }) => {
          if (kind !== 'all' && parsed.changes.length === 0) return false;
          if (!matchPatchSearch(patch, parsed, query)) return false;
          if (tone === 'buff') return parsed.buffs > 0;
          if (tone === 'nerf') return parsed.nerfs > 0;
          if (tone === 'neutral') return parsed.neutral > 0;
          return true;
        }),
    [parsedList, query, tone, kind, heroNames, itemNames],
  );

  if (patchKey) {
    if (loading && !patches.length) {
      return (
        <PageShell>
          <div className="container page-container">
            <div className="arena-loading" role="status">
              <span className="loader-dot" aria-hidden /> Загружаем патч…
            </div>
          </div>
        </PageShell>
      );
    }

    if (!active) {
      return (
        <PageShell>
          <div className="container page-container">
            <ErrorState
              title="Патч не найден"
              message="Возможно, ссылка устарела или патч ещё не загрузился."
              action={
                <a className="btn btn--primary" href="#/patches">
                  <ArrowLeft size={16} aria-hidden /> Все патчи
                </a>
              }
            />
          </div>
        </PageShell>
      );
    }

    const { patch, parsed } = active;
    const date = parseDate(patch.pub_date);
    const updated = date ? `${date.getUTCDate()}.${String(date.getUTCMonth() + 1).padStart(2, '0')}.${date.getUTCFullYear()}` : '—';

    return (
      <PageShell>
        <PageHead
          className="patches-hero"
          back={{ href: '#/patches', label: 'Все патчи' }}
          eyebrow="Патч Deadlock"
          title={<span className="patch-detail__title">{patch.title}</span>}
          updated={`Опубликовано ${updated}`}
        >
          <div className="patch-detail__summary">
            <ToneCounts parsed={parsed} />
            <span className="patch-detail__total">{fmtInt(parsed.changes.length)} изменений</span>
            <a className="link-btn" href={patch.link} target="_blank" rel="noreferrer">
              Официальный пост <ArrowUpRight size={15} aria-hidden />
            </a>
          </div>
          {parsed.changes.length > 0 && <ToneBar parsed={parsed} />}
        </PageHead>

        <div className="container page-container patches-content">
          {parsed.groups.length === 0 ? (
            <div className="panel empty-panel">
              <span className="empty-panel__sigil">∅</span>
              <h3>Краткая сводка недоступна</h3>
              <p>В API для этого патча нет списка изменений — откройте официальный пост по ссылке выше.</p>
            </div>
          ) : (
            <div className="patch-groups">
              {parsed.groups.map((group) => (
                <section className="panel patch-group" key={group.subject}>
                  <div className="panel__head">
                    <div>
                      <p className="panel__eyebrow">
                        Изменения
                        {(() => {
                          const groupKind = classifyPatchSubject(group.subject, heroNames, itemNames);
                          return groupKind === 'hero' ? ' · герой' : groupKind === 'item' ? ' · предмет' : '';
                        })()}
                      </p>
                      <h3>{group.subject}</h3>
                    </div>
                    <ToneCounts parsed={{ ...parsed, buffs: group.buffs, nerfs: group.nerfs, neutral: group.neutral }} />
                  </div>
                  <ul className="patch-changes">
                    {group.changes.map((change, index) => (
                      <li key={`${change.text}-${index}`} className={`patch-change patch-change--${change.tone}`}>
                        <span className="patch-change__dot" aria-hidden />
                        <span className="patch-change__text">{change.text}</span>
                        <span className="patch-change__tone">{TONE_LABEL[change.tone]}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          )}
        </div>
        <MoreTools current="#/patches" />
      </PageShell>
    );
  }

  return (
    <PageShell>
      <PageHead
        className="patches-hero"
        eyebrow="Патчи и обновления"
        title={
          <>
            Патчи <span>Deadlock</span>
          </>
        }
        lead="Все обновления игры в одной ленте: дата, число усилений и ослаблений и главная тема патча. Нажмите на карточку, чтобы прочитать изменения по героям и предметам."
        updated={loading ? 'загружаем…' : `${fmtInt(patches.length)} патчей · Deadlock API`}
        actions={
          <button
            type="button"
            className="btn btn--ghost btn--sm"
            onClick={() => setRefreshKey((key) => key + 1)}
            disabled={loading}
          >
            <RefreshCw size={14} className={loading ? 'spin' : ''} aria-hidden /> Обновить
          </button>
        }
      />

      <div className="container page-container patches-content">
        <div className="patches-toolbar">
          <div className="arena-filters" role="tablist" aria-label="Что показывать в патчах">
            {KIND_FILTERS.map((option) => (
              <button
                key={option.id}
                type="button"
                role="tab"
                aria-selected={kind === option.id}
                className={`arena-filter ${kind === option.id ? 'is-active' : ''}`}
                onClick={() => setKind(option.id)}
              >
                {option.label}
              </button>
            ))}
          </div>
          <div className="arena-filters" role="tablist" aria-label="Фильтр по тональности изменений">
            {TONE_FILTERS.map((option) => (
              <button
                key={option.id}
                type="button"
                role="tab"
                aria-selected={tone === option.id}
                className={`arena-filter ${tone === option.id ? 'is-active' : ''}`}
                onClick={() => setTone(option.id)}
              >
                {option.label}
              </button>
            ))}
          </div>
          <label className="items-search">
            <Search size={16} aria-hidden />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Герой, предмет или фраза…"
              aria-label="Поиск по патчам"
            />
          </label>
        </div>

        {loading && patches.length === 0 ? (
          <div className="arena-loading" role="status">
            <span className="loader-dot" aria-hidden /> Загружаем патчи…
          </div>
        ) : error && patches.length === 0 ? (
          <ErrorState
            title="Патчи недоступны"
            message={error}
            action={
              <div className="state-card__actions">
                <button type="button" className="btn btn--primary" onClick={() => setRefreshKey((key) => key + 1)}>
                  <RefreshCw size={16} aria-hidden /> Повторить
                </button>
                <a className="btn btn--ghost" href="#/">
                  На главную
                </a>
              </div>
            }
          />
        ) : error ? (
          <div className="notice notice--warning" role="status">
            <span>Не удалось обновить патчи: {error}</span>
          </div>
        ) : visible.length === 0 ? (
          <div className="panel empty-panel">
            <span className="empty-panel__sigil">∅</span>
            <h3>Ничего не нашлось</h3>
            <p>Попробуйте другое слово или сбросьте фильтр по типу изменений.</p>
          </div>
        ) : (
          <div className="patch-list">
            {visible.map(({ patch, parsed, id }) => {
              const parts = dateParts(patch.pub_date);
              return (
                <a
                  key={id}
                  className="patch-card"
                  href={`#/patches/${id}`}
                  style={{ '--tone': parsed.buffs >= parsed.nerfs ? '#73c58f' : '#e06a52' } as CSSProperties}
                >
                  <span className="patch-card__date" aria-hidden>
                    <small>{parts.month}</small>
                    <strong>{parts.day}</strong>
                    <small>{parts.year}</small>
                  </span>
                  <span className="patch-card__main">
                    <strong className="patch-card__title">{patch.title}</strong>
                    <span className="patch-card__meta">
                      <ToneBar parsed={parsed} />
                      <ToneCounts parsed={parsed} />
                    </span>
                    <small className="patch-card__sub">
                      {fmtInt(parsed.changes.length)} изменений
                      {parsed.topSubject ? ` · главная тема: ${parsed.topSubject}` : ''}
                    </small>
                  </span>
                  <ChevronRight className="patch-card__chevron" size={18} aria-hidden />
                </a>
              );
            })}
          </div>
        )}
      </div>
      <MoreTools current="#/patches" />
    </PageShell>
  );
}
