import { useEffect, useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import { getItemStats, getItemWpaStats } from '../api';
import { MoreTools, PageHead, PageShell } from '../components/Layout';
import { LoadingBanner } from '../components/LoadingBanner';
import { fmtDecimal, fmtInt, fmtPercent } from '../lib/format';
import {
  ITEM_SORTS,
  ITEM_SLOTS,
  buildUpgradeTree,
  filterShopItems,
  groupItemsByTier,
  shopItems,
  SLOT_LABELS,
  sortShopItems,
  summarizeItemStats,
  summarizeItemWpa,
  type ItemSort,
  type ItemStatSummary,
  type ItemSlot,
  type ItemWpaSummary,
  type ShopItem,
} from '../lib/items';

const SLOT_CLASS: Record<string, string> = {
  weapon: 'weapon',
  spirit: 'spirit',
  vitality: 'vitality',
};

function ItemArt({ item, large = false }: { item: ShopItem; large?: boolean }) {
  const { meta } = item;
  return (
    <span className={`shop-art shop-art--${SLOT_CLASS[meta.s] ?? 'weapon'} ${large ? 'shop-art--lg' : ''}`}>
      {meta.i ? (
        <img src={meta.i} alt="" loading="lazy" referrerPolicy="no-referrer" />
      ) : (
        <i>{(meta.n || '?').slice(0, 1)}</i>
      )}
    </span>
  );
}

function UpgradeLinks({
  label,
  refs,
  onSelect,
}: {
  label: string;
  refs: { id: number; name: string; shopable: boolean }[];
  onSelect: (id: number) => void;
}) {
  if (refs.length === 0) return null;
  return (
    <div className="item-tree__row">
      <span className="item-tree__label">{label}</span>
      <span className="item-tree__refs">
        {refs.map((ref) =>
          ref.shopable ? (
            <button type="button" key={ref.id} className="item-tree__ref" onClick={() => onSelect(ref.id)}>
              {ref.name}
            </button>
          ) : (
            <span key={ref.id} className="item-tree__ref is-static">
              {ref.name}
            </span>
          ),
        )}
      </span>
    </div>
  );
}

function ItemDetail({
  item,
  stats,
  wpa,
  wpaStatus,
  onRetryWpa,
  onClose,
  onSelect,
}: {
  item: ShopItem;
  stats?: ItemStatSummary;
  wpa?: ItemWpaSummary;
  wpaStatus: 'idle' | 'loading' | 'ready' | 'error';
  onRetryWpa: () => void;
  onClose: () => void;
  onSelect: (id: number) => void;
}) {
  const { meta } = item;
  const tree = useMemo(() => buildUpgradeTree(item), [item]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="item-modal" role="dialog" aria-modal="true" aria-label={meta.n} onClick={onClose}>
      <div
        className={`item-modal__sheet item-modal__sheet--${SLOT_CLASS[meta.s] ?? 'weapon'}`}
        onClick={(event) => event.stopPropagation()}
      >
        <button type="button" className="item-modal__close" onClick={onClose} aria-label="Закрыть">
          <X size={18} aria-hidden />
        </button>
        <div className="item-modal__head">
          <ItemArt item={item} large />
          <div>
            <p className="item-modal__eyebrow">
              {SLOT_LABELS[meta.s] ?? meta.s} · Тир {meta.t} · {fmtInt(meta.c)} душ
            </p>
            <h2>{meta.n}</h2>
            <div className="item-modal__tags">
              {meta.a ? <span className="item-tag item-tag--active">Активный</span> : <span className="item-tag">Пассивный</span>}
            </div>
          </div>
        </div>
        {meta.d && <p className="item-modal__desc">{meta.d}</p>}
        {meta.p && meta.p.length > 0 && (
          <ul className="item-modal__stats">
            {meta.p.map((line) => {
              const [label, ...rest] = line.split(': ');
              const value = rest.join(': ');
              return (
                <li key={line}>
                  <span>{label}</span>
                  <strong>{value}</strong>
                </li>
              );
            })}
          </ul>
        )}
        {!meta.d && (!meta.p || meta.p.length === 0) && (
          <p className="item-modal__desc">В Deadlock API для этого предмета нет описания — только характеристики.</p>
        )}
        {stats && (
          <section className="item-stats-block" aria-label="Статистика предмета">
            <p className="item-modal__eyebrow">Статистика Deadlock API</p>
            <div className="item-kpis">
              <div>
                <small>Винрейт владения</small>
                <strong className={stats.winrate >= 0.5 ? 'is-positive' : 'is-negative'}>
                  {fmtPercent(stats.winrate, 1)}
                </strong>
              </div>
              <div>
                <small>Матчей</small>
                <strong>{fmtInt(stats.matches)}</strong>
              </div>
              <div>
                <small>Средняя покупка</small>
                <strong>{fmtDecimal(stats.avgBuyRelative)}% матча</strong>
              </div>
            </div>
          </section>
        )}
        <section className="item-stats-block item-wpa-block" aria-label="WPA предмета">
          <p className="item-modal__eyebrow">WPA · экспериментально</p>
          {wpaStatus === 'loading' || wpaStatus === 'idle' ? (
            <LoadingBanner compact label="Считаем WPA предмета…" />
          ) : wpaStatus === 'error' ? (
            <div className="item-wpa__error">
              <span>WPA временно недоступен.</span>
              <button type="button" className="btn btn--ghost btn--sm" onClick={onRetryWpa}>
                Повторить
              </button>
            </div>
          ) : wpa ? (
            <>
              <div className="item-kpis">
                <div>
                  <small>Оценка</small>
                  <strong className={`item-wpa-grade item-wpa-grade--${wpa.grade}`}>{wpa.gradeLabel}</strong>
                </div>
                <div>
                  <small>WPA</small>
                  <strong className={wpa.wpa > 0 ? 'is-positive' : wpa.wpa < 0 ? 'is-negative' : ''}>
                    {wpa.wpa > 0 ? '+' : ''}
                    {fmtDecimal(wpa.wpa, 1)} п.п.
                  </strong>
                </div>
                <div>
                  <small>Интервал</small>
                  <strong>
                    {fmtDecimal(wpa.wpaLow, 1)}…{fmtDecimal(wpa.wpaHigh, 1)}
                  </strong>
                </div>
              </div>
              <p className="panel__note">
                На сколько процентных пунктов предмет повышает шанс победы в сопоставимых ситуациях. Покупок:{' '}
                {fmtInt(wpa.purchases)}. Экспериментальная метрика Deadlock API, может измениться.
              </p>
            </>
          ) : (
            <p className="panel__note">
              Для этого предмета пока нет WPA-статистики: нужно не менее 20 покупок в выборке.
            </p>
          )}
        </section>
        {(tree.components.length > 0 || tree.upgradesTo.length > 0) && (
          <section className="item-tree" aria-label="Дерево апгрейдов">
            <p className="item-modal__eyebrow">Дерево апгрейдов</p>
            <UpgradeLinks label="Нужно до" refs={tree.components} onSelect={onSelect} />
            <UpgradeLinks label="Улучшается в" refs={tree.upgradesTo} onSelect={onSelect} />
          </section>
        )}
      </div>
    </div>
  );
}

export function ItemsPage() {
  const [query, setQuery] = useState('');
  const [slot, setSlot] = useState<ItemSlot | 'all'>('all');
  const [tier, setTier] = useState<number | 'all'>('all');
  const [sort, setSort] = useState<ItemSort>('tier');
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [stats, setStats] = useState<Map<number, ItemStatSummary>>(new Map());
  const [statsFailed, setStatsFailed] = useState(false);
  const [wpa, setWpa] = useState<Map<number, ItemWpaSummary>>(new Map());
  const [wpaStatus, setWpaStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    let alive = true;
    getItemStats()
      .then((list) => {
        if (alive) setStats(summarizeItemStats(list));
      })
      .catch(() => {
        if (alive) setStatsFailed(true);
      });
    return () => {
      alive = false;
    };
  }, []);

  const needWpa = sort === 'wpa' || selectedId != null;
  useEffect(() => {
    if (!needWpa || wpaStatus !== 'idle') return;
    setWpaStatus('loading');
    getItemWpaStats()
      .then((list) => {
        setWpa(summarizeItemWpa(list));
        setWpaStatus('ready');
      })
      .catch(() => setWpaStatus('error'));
  }, [needWpa, wpaStatus]);

  const allItems = useMemo(() => shopItems(), []);
  const selected = useMemo(
    () => (selectedId == null ? null : allItems.find((item) => item.id === selectedId) ?? null),
    [allItems, selectedId],
  );
  const tiers = useMemo(() => {
    const map = new Map<number, { tier: number; cost: number; count: number }>();
    for (const item of allItems) {
      const entry = map.get(item.meta.t) ?? { tier: item.meta.t, cost: item.meta.c, count: 0 };
      entry.count += 1;
      map.set(item.meta.t, entry);
    }
    return [...map.values()].sort((a, b) => a.tier - b.tier);
  }, [allItems]);

  const filtered = useMemo(
    () => filterShopItems(allItems, query, slot, tier),
    [allItems, query, slot, tier],
  );
  const sorted = useMemo(() => sortShopItems(filtered, sort, stats, wpa), [filtered, sort, stats, wpa]);
  const groups = useMemo(() => groupItemsByTier(sorted), [sorted]);

  const slotCounts = useMemo(() => {
    const counts: Record<string, number> = { all: allItems.length };
    for (const item of allItems) counts[item.meta.s] = (counts[item.meta.s] ?? 0) + 1;
    return counts;
  }, [allItems]);

  return (
    <PageShell>
      <PageHead
        className="items-hero"
        eyebrow="Магазин Арены"
        title={
          <>
            Предме<span>ты</span>
          </>
        }
        lead="Все предметы магазина в духе игровой витрины: выбирайте категорию, тир и сортировку, ищите по названию и нажимайте на карточку, чтобы прочитать эффект, статистику владения и дерево улучшений. Сезонные рождественские предметы не показаны."
        updated={`Каталог Deadlock API · ${fmtInt(allItems.length)} предметов магазина`}
      />

      <div className="container page-container items-content">
        <div className="items-toolbar">
          <div className="arena-filters" role="tablist" aria-label="Категории предметов">
            <button
              type="button"
              role="tab"
              aria-selected={slot === 'all'}
              className={`arena-filter ${slot === 'all' ? 'is-active' : ''}`}
              onClick={() => setSlot('all')}
            >
              Все <em>{slotCounts.all}</em>
            </button>
            {ITEM_SLOTS.map((option) => (
              <button
                key={option.id}
                type="button"
                role="tab"
                aria-selected={slot === option.id}
                className={`arena-filter arena-filter--${option.id} ${slot === option.id ? 'is-active' : ''}`}
                onClick={() => setSlot(option.id)}
              >
                {option.label} <em>{slotCounts[option.id] ?? 0}</em>
              </button>
            ))}
          </div>
          <label className="items-search">
            <Search size={16} aria-hidden />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Название или upgrade_имя…"
              aria-label="Поиск по предметам"
            />
          </label>
        </div>

        <div className="items-subtoolbar">
          <div className="arena-filters" role="tablist" aria-label="Тир предметов">
            <button
              type="button"
              role="tab"
              aria-selected={tier === 'all'}
              className={`arena-filter ${tier === 'all' ? 'is-active' : ''}`}
              onClick={() => setTier('all')}
            >
              Все тиры
            </button>
            {tiers.map((option) => (
              <button
                key={option.tier}
                type="button"
                role="tab"
                aria-selected={tier === option.tier}
                className={`arena-filter arena-filter--tier arena-filter--t${option.tier} ${tier === option.tier ? 'is-active' : ''}`}
                onClick={() => setTier(option.tier)}
                title={`Тир ${option.tier} · ${fmtInt(option.cost)} душ`}
              >
                {fmtInt(option.cost)} <em>{option.count}</em>
              </button>
            ))}
          </div>
          <label className="items-sort">
            <span>Сортировка</span>
            <select value={sort} onChange={(event) => setSort(event.target.value as ItemSort)} aria-label="Сортировка предметов">
              {ITEM_SORTS.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        {statsFailed && (
          <p className="notice notice--warning" role="status">
            Статистика предметов временно недоступна — сортировка по винрейту и популярности покажет предметы без неё.
          </p>
        )}

        {sort === 'wpa' && wpaStatus === 'loading' && (
          <LoadingBanner compact label="Считаем WPA предметов…" />
        )}
        {sort === 'wpa' && wpaStatus === 'error' && (
          <div className="notice notice--warning" role="status">
            <span>WPA временно недоступен — предметы показаны без сортировки по WPA.</span>
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => setWpaStatus('idle')}>
              Повторить
            </button>
          </div>
        )}

        {sorted.length === 0 ? (
          <div className="panel empty-panel">
            <span className="empty-panel__sigil">∅</span>
            <h3>Ничего не нашлось</h3>
            <p>Попробуйте другое название или сбросьте категорию и тир.</p>
          </div>
        ) : sort === 'tier' ? (
          groups.map((group) => (
            <section className={`shop-tier shop-tier--t${group.tier}`} key={group.tier}>
              <header className="shop-tier__head">
                <span className="shop-tier__cost">{fmtInt(group.cost)}</span>
                <span className="shop-tier__label">Тир {group.tier}</span>
                <span className="shop-tier__count">{group.items.length} шт.</span>
              </header>
              <div className="shop-grid">
                {group.items.map((item) => (
                  <ShopCard key={item.id} item={item} stat={stats.get(item.id)} onSelect={setSelectedId} />
                ))}
              </div>
            </section>
          ))
        ) : (
          <section className="shop-tier shop-tier--flat">
            <header className="shop-tier__head">
              <span className="shop-tier__label">
                {ITEM_SORTS.find((option) => option.id === sort)?.label ?? 'Сортировка'}
              </span>
              <span className="shop-tier__count">{sorted.length} шт.</span>
            </header>
            <div className="shop-grid">
              {sorted.map((item) => (
                <ShopCard key={item.id} item={item} stat={stats.get(item.id)} onSelect={setSelectedId} />
              ))}
            </div>
          </section>
        )}
      </div>

      {selected && (
        <ItemDetail
          item={selected}
          stats={stats.get(selected.id)}
          wpa={wpa.get(selected.id)}
          wpaStatus={wpaStatus}
          onRetryWpa={() => setWpaStatus('idle')}
          onClose={() => setSelectedId(null)}
          onSelect={setSelectedId}
        />
      )}
      <MoreTools current="#/items" />
    </PageShell>
  );
}

function ShopCard({
  item,
  stat,
  onSelect,
}: {
  item: ShopItem;
  stat?: ItemStatSummary;
  onSelect: (id: number) => void;
}) {
  return (
    <button
      type="button"
      className={`shop-item shop-item--${SLOT_CLASS[item.meta.s] ?? 'weapon'}`}
      onClick={() => onSelect(item.id)}
      title={stat ? `${item.meta.n} · винрейт ${fmtPercent(stat.winrate, 1)} · ${fmtInt(stat.matches)} матчей` : item.meta.n}
    >
      <ItemArt item={item} />
      <span className="shop-item__name">{item.meta.n}</span>
      {item.meta.a ? <span className="shop-item__badge">Активный</span> : null}
      {stat && (
        <span className={`shop-item__stat ${stat.winrate >= 0.5 ? 'is-positive' : 'is-negative'}`}>
          {fmtPercent(stat.winrate, 1)}
        </span>
      )}
    </button>
  );
}
