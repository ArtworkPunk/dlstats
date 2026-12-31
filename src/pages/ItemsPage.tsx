import { useEffect, useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import { PageShell } from '../components/Layout';
import { fmtInt } from '../lib/format';
import {
  ITEM_SLOTS,
  filterShopItems,
  groupItemsByTier,
  shopItems,
  SLOT_LABELS,
  type ItemSlot,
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

function ItemDetail({ item, onClose }: { item: ShopItem; onClose: () => void }) {
  const { meta } = item;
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
      </div>
    </div>
  );
}

export function ItemsPage() {
  const [query, setQuery] = useState('');
  const [slot, setSlot] = useState<ItemSlot | 'all'>('all');
  const [selected, setSelected] = useState<ShopItem | null>(null);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  const allItems = useMemo(() => shopItems(), []);
  const filtered = useMemo(() => filterShopItems(allItems, query, slot), [allItems, query, slot]);
  const groups = useMemo(() => groupItemsByTier(filtered), [filtered]);

  const slotCounts = useMemo(() => {
    const counts: Record<string, number> = { all: allItems.length };
    for (const item of allItems) counts[item.meta.s] = (counts[item.meta.s] ?? 0) + 1;
    return counts;
  }, [allItems]);

  return (
    <PageShell>
      <section className="arena-hero items-hero">
        <div className="container">
          <div className="arena-hero__bar">
            <a className="crumb" href="#/">
              На главную
            </a>
            <span className="live-updated">Каталог Deadlock API · {fmtInt(allItems.length)} предметов магазина</span>
          </div>
          <p className="eyebrow">
            <span className="eyebrow__line" aria-hidden />
            Магазин Арены
          </p>
          <div className="arena-hero__title">
            <div>
              <h1>
                Предме<span>ты</span>
              </h1>
              <p className="arena-hero__lead">
                Все предметы магазина в духе игровой витрины: выбирайте категорию, ищите по названию и нажимайте на
                карточку, чтобы прочитать, что предмет делает и какие цифры даёт. Сезонные рождественские предметы не
                показаны.
              </p>
            </div>
          </div>
        </div>
      </section>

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

        {groups.length === 0 ? (
          <div className="panel empty-panel">
            <span className="empty-panel__sigil">∅</span>
            <h3>Ничего не нашлось</h3>
            <p>Попробуйте другое название или сбросьте категорию.</p>
          </div>
        ) : (
          groups.map((group) => (
            <section className={`shop-tier shop-tier--t${group.tier}`} key={group.tier}>
              <header className="shop-tier__head">
                <span className="shop-tier__cost">{fmtInt(group.cost)}</span>
                <span className="shop-tier__label">Тир {group.tier}</span>
                <span className="shop-tier__count">{group.items.length} шт.</span>
              </header>
              <div className="shop-grid">
                {group.items.map((item) => (
                  <button
                    type="button"
                    key={item.id}
                    className={`shop-item shop-item--${SLOT_CLASS[item.meta.s] ?? 'weapon'}`}
                    onClick={() => setSelected(item)}
                    title={item.meta.n}
                  >
                    <ItemArt item={item} />
                    <span className="shop-item__name">{item.meta.n}</span>
                    {item.meta.a ? <span className="shop-item__badge">Активный</span> : null}
                  </button>
                ))}
              </div>
            </section>
          ))
        )}
      </div>

      {selected && <ItemDetail item={selected} onClose={() => setSelected(null)} />}
    </PageShell>
  );
}
