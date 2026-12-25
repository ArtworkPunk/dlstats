import { useMemo, useState } from 'react';
import { ChevronDown, Clock3, Globe2, MapPin, Server } from 'lucide-react';
import {
  TIME_BUCKETS,
  WEEKDAYS_SHORT,
  buildActivity,
  groupRegionHistory,
  regionLabel,
} from '../../lib/account';
import { fmtInt, fmtMonth, fmtPercent } from '../../lib/format';
import type { PlayerTabProps } from './shared';
import { EmptyInline } from './shared';

export function RegionTab({ bundle }: PlayerTabProps) {
  const months = useMemo(() => groupRegionHistory(bundle.region?.history ?? []), [bundle.region]);
  const [selectedMonth, setSelectedMonth] = useState<number | null>(() => months[0]?.month ?? null);
  const activity = useMemo(() => buildActivity(bundle.history), [bundle.history]);

  const currentMonth = months.find((item) => item.month === selectedMonth) ?? months[0] ?? null;
  const latestMonth = months[0] ?? null;
  const currentRegion = bundle.region?.region ?? null;
  const currentRegionMatches =
    latestMonth?.regions.find((region) => region.region === currentRegion)?.matches ?? 0;

  const datacenters = useMemo(() => {
    if (!currentMonth) return [];
    return currentMonth.regions.flatMap((region) =>
      region.datacenters.map((dc) => ({
        region: regionLabel(region.region),
        name: dc.name,
        clusters: dc.clusters,
        matches: dc.matches,
      })),
    );
  }, [currentMonth]);

  const activityMax = Math.max(1, ...activity.cells.flat());
  const busiest = useMemo(() => {
    let best = { weekday: 0, bucket: 0, count: 0 };
    activity.cells.forEach((row, weekday) =>
      row.forEach((count, bucket) => {
        if (count > best.count) best = { weekday, bucket, count };
      }),
    );
    return best;
  }, [activity]);

  if (!months.length && !bundle.history.length) {
    return (
      <div className="panel empty-panel">
        <span className="empty-panel__sigil">∅</span>
        <h3>Нет данных о регионе и активности</h3>
        <p>Deadlock API ещё не собрал информацию о серверах для этого аккаунта.</p>
      </div>
    );
  }

  return (
    <div className="tab-stack">
      <div className="region-grid region-grid--top">
        <section className="panel region-spotlight">
          <p className="panel__eyebrow">Домашний сервер</p>
          <div className="region-spotlight__main">
            <span className="region-spotlight__icon">
              <Globe2 size={28} strokeWidth={1.5} aria-hidden />
            </span>
            <div>
              <h3>{regionLabel(currentRegion)}</h3>
              <p>
                {currentRegion
                  ? `Основной сервер по итогам месяца: ${fmtMonth(bundle.region?.region_month ?? latestMonth?.month).replace(/\.$/, '').toLowerCase()}.`
                  : 'Deadlock API пока не определил основной регион аккаунта.'}
              </p>
            </div>
          </div>
          <dl className="region-spotlight__stats">
            <div>
              <dt>Матчей в домашнем регионе</dt>
              <dd>{fmtInt(currentRegionMatches)}</dd>
            </div>
            <div>
              <dt>Регионов за месяц</dt>
              <dd>{fmtInt(latestMonth?.regions.length ?? 0)}</dd>
            </div>
            <div>
              <dt>Дата-центров за месяц</dt>
              <dd>{fmtInt(datacenters.length)}</dd>
            </div>
          </dl>
        </section>

        <section className="panel">
          <div className="panel__head">
            <div>
              <p className="panel__eyebrow">География</p>
              <h3>Распределение по регионам</h3>
            </div>
            {months.length > 1 && (
              <div className="select-wrap select-wrap--small">
                <select
                  aria-label="Месяц"
                  value={currentMonth?.month ?? ''}
                  onChange={(event) => setSelectedMonth(Number(event.target.value))}
                >
                  {months.map((month) => (
                    <option key={month.month} value={month.month}>
                      {fmtMonth(month.month)}
                    </option>
                  ))}
                </select>
                <ChevronDown size={14} aria-hidden />
              </div>
            )}
          </div>

          {currentMonth ? (
            <div className="region-bars">
              {currentMonth.regions.map((region, index) => {
                const share = currentMonth.total ? region.matches / currentMonth.total : 0;
                return (
                  <div className="region-bar" key={region.region}>
                    <div className="region-bar__label">
                      <span>
                        <i>{String(index + 1).padStart(2, '0')}</i>
                        {regionLabel(region.region)}
                        {region.region === currentRegion && <em>дом</em>}
                      </span>
                      <strong>
                        {fmtInt(region.matches)} <small>{fmtPercent(share)}</small>
                      </strong>
                    </div>
                    <div className="region-bar__track" aria-hidden>
                      <i style={{ width: `${Math.max(2, share * 100)}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <EmptyInline>Deadlock API пока не сообщает, на каких серверах вы играли.</EmptyInline>
          )}
        </section>
      </div>

      <div className="region-grid region-grid--middle">
        <section className="panel">
          <div className="panel__head">
            <div>
              <p className="panel__eyebrow">Ритм</p>
              <h3>Когда вы играете</h3>
            </div>
            <span className="panel__stamp">по истории матчей</span>
          </div>
          <p className="panel__note">Число матчей по дням недели и четырёхчасовым интервалам (ваше местное время).</p>

          {bundle.history.length ? (
            <>
              <div className="heatmap-wrap">
                <div className="heatmap" role="img" aria-label="Тепловая карта активности по дням недели и времени суток">
                  <span />
                  {TIME_BUCKETS.map((bucket) => (
                    <span className="heatmap__col-label" key={bucket}>
                      {bucket}
                    </span>
                  ))}
                  {WEEKDAYS_SHORT.map((day, weekday) => (
                    <div className="heatmap__row" key={day}>
                      <span className="heatmap__row-label">{day}</span>
                      {activity.cells[weekday].map((count, bucket) => {
                        const strength = count / activityMax;
                        return (
                          <span
                            key={bucket}
                            className={`heatmap__cell ${count === 0 ? 'is-empty' : ''}`}
                            style={
                              count
                                ? {
                                    background: `rgba(227, 170, 75, ${0.14 + strength * 0.82})`,
                                    color: strength > 0.55 ? '#171208' : 'var(--ink)',
                                  }
                                : undefined
                            }
                            title={`${day}, ${TIME_BUCKETS[bucket]}: ${count} матчей`}
                          >
                            {count || ''}
                          </span>
                        );
                      })}
                    </div>
                  ))}
                </div>
                <div className="heatmap__legend" aria-hidden>
                  <span>реже</span>
                  <i style={{ background: 'rgba(227, 170, 75, 0.14)' }} />
                  <i style={{ background: 'rgba(227, 170, 75, 0.38)' }} />
                  <i style={{ background: 'rgba(227, 170, 75, 0.62)' }} />
                  <i style={{ background: 'rgba(227, 170, 75, 0.9)' }} />
                  <span>чаще</span>
                </div>
              </div>

              <div className="peak-note">
                <Clock3 size={16} aria-hidden />
                <span>
                  Пик активности: <strong>{WEEKDAYS_SHORT[busiest.weekday]}, {TIME_BUCKETS[busiest.bucket]}</strong> —{' '}
                  {fmtInt(busiest.count)} матчей.
                </span>
              </div>
              <p className="panel__fine">
                Часовой пояс — устройства, на котором открыт сайт. Если вы сменили регион, пик может смещаться.
              </p>
            </>
          ) : (
            <EmptyInline>Нет матчей для расчёта активности.</EmptyInline>
          )}
        </section>

        <section className="panel">
          <div className="panel__head">
            <div>
              <p className="panel__eyebrow">Предпочтения</p>
              <h3>Режимы</h3>
            </div>
          </div>
          {activity.byMode.length ? (
            <div className="mode-bars">
              {activity.byMode.map((mode) => {
                const share = bundle.history.length ? mode.count / bundle.history.length : 0;
                return (
                  <div className={`mode-bar mode-bar--${mode.category}`} key={mode.category}>
                    <div className="mode-bar__label">
                      <span>{mode.label}</span>
                      <strong>
                        {fmtInt(mode.count)} <small>{fmtPercent(share)}</small>
                      </strong>
                    </div>
                    <div className="mode-bar__track" aria-hidden>
                      <i style={{ width: `${Math.max(2, share * 100)}%` }} />
                    </div>
                  </div>
                );
              })}
              <div className="mode-bars__total">
                <span>Всего в истории</span>
                <strong>{fmtInt(bundle.history.length)}</strong>
              </div>
            </div>
          ) : (
            <EmptyInline>Нет данных о режимах.</EmptyInline>
          )}
        </section>
      </div>

      <section className="panel">
        <div className="panel__head">
          <div>
            <p className="panel__eyebrow">Инфраструктура</p>
            <h3>Дата-центры за {currentMonth ? fmtMonth(currentMonth.month).toLowerCase() : 'месяц'}</h3>
          </div>
          <Server size={20} strokeWidth={1.6} className="panel__icon" aria-hidden />
        </div>
        {datacenters.length ? (
          <div className="dc-table-wrap">
            <table className="dc-table">
              <thead>
                <tr>
                  <th>Дата-центр</th>
                  <th>Регион</th>
                  <th>Кластеры</th>
                  <th>Матчи</th>
                  <th>Доля</th>
                </tr>
              </thead>
              <tbody>
                {datacenters.map((dc, index) => {
                  const share = currentMonth?.total ? dc.matches / currentMonth.total : 0;
                  return (
                    <tr key={`${dc.name}-${dc.region}-${index}`}>
                      <td>
                        <MapPin size={14} aria-hidden /> <strong>{dc.name}</strong>
                      </td>
                      <td>{dc.region}</td>
                      <td className="cell-dim">{dc.clusters.join(', ')}</td>
                      <td>
                        <strong>{fmtInt(dc.matches)}</strong>
                      </td>
                      <td>
                        <div className="dc-share">
                          <span className="dc-share__track" aria-hidden>
                            <i style={{ width: `${Math.max(2, share * 100)}%` }} />
                          </span>
                          <span>{fmtPercent(share)}</span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyInline>Нет данных о дата-центрах.</EmptyInline>
        )}
      </section>
    </div>
  );
}
