import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Swords, Users } from 'lucide-react';
import { getSteamProfiles } from '../../api';
import { profileDisplayName, toPeopleRows } from '../../lib/account';
import { fmtInt, fmtMatches, fmtPercent, initials, plural, rankName } from '../../lib/format';
import { playerPath } from '../../lib/router';
import type { SteamProfile } from '../../types';
import type { PlayerTabProps } from './shared';
import { EmptyInline } from './shared';

type Relation = 'mates' | 'enemies';
const VISIBLE_LIMIT = 50;

export function SocialTab({ bundle, ranks }: PlayerTabProps) {
  const [relation, setRelation] = useState<Relation>('mates');
  const [profiles, setProfiles] = useState<Map<number, SteamProfile>>(new Map());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const rows = useMemo(
    () => toPeopleRows(relation === 'mates' ? bundle.mates : bundle.enemies),
    [bundle.mates, bundle.enemies, relation],
  );
  const visibleRows = useMemo(() => rows.slice(0, VISIBLE_LIMIT), [rows]);
  const idsKey = useMemo(() => visibleRows.map((row) => row.accountId).join(','), [visibleRows]);

  useEffect(() => {
    if (!idsKey) {
      setProfiles(new Map());
      setError(null);
      return;
    }
    let alive = true;
    setLoading(true);
    setError(null);
    getSteamProfiles(idsKey.split(',').map(Number))
      .then((list) => {
        if (alive) setProfiles(new Map(list.map((profile) => [profile.account_id, profile])));
      })
      .catch(() => {
        if (alive) setError('Не удалось загрузить имена и аватары. Показаны ID аккаунтов.');
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [idsKey]);

  const matesCount = bundle.mates.length;
  const enemiesCount = bundle.enemies.length;
  const isMates = relation === 'mates';

  return (
    <div className="tab-stack">
      <div className="social-toolbar">
        <div className="segmented" role="tablist" aria-label="Тип связи">
          <button
            type="button"
            role="tab"
            aria-selected={isMates}
            className={isMates ? 'is-active' : ''}
            onClick={() => setRelation('mates')}
          >
            <Users size={16} aria-hidden /> Напарники <span>{fmtInt(matesCount)}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={!isMates}
            className={!isMates ? 'is-active' : ''}
            onClick={() => setRelation('enemies')}
          >
            <Swords size={16} aria-hidden /> Противники <span>{fmtInt(enemiesCount)}</span>
          </button>
        </div>
        <p className="tab-toolbar__summary">
          {isMates
            ? 'Люди, с которыми вы чаще всего оказывались в одной команде.'
            : 'Люди, против которых вы чаще всего играли.'}
        </p>
      </div>

      {error && (
        <div className="notice notice--warning" role="status">
          <AlertTriangle size={16} aria-hidden /> {error}
        </div>
      )}

      {visibleRows.length === 0 ? (
        <div className="panel empty-panel">
          <span className="empty-panel__sigil">{isMates ? '∅' : '∅'}</span>
          <h3>{isMates ? 'Напарников пока нет' : 'Противников пока нет'}</h3>
          <p>
            {isMates
              ? 'Deadlock API не нашёл игроков, которые играли с этим аккаунтом в одной команде в учтённых матчах.'
              : 'Deadlock API не нашёл игроков из противоположной команды в учтённых матчах.'}
          </p>
        </div>
      ) : (
        <>
          <div className="people-grid">
            {visibleRows.map((row, index) => {
              const profile = profiles.get(row.accountId) ?? null;
              const name = profileDisplayName(profile, row.accountId);
              const losses = Math.max(0, row.matches - row.wins);
              const avatar = profile?.avatarmedium || profile?.avatar;
              return (
                <a
                  key={row.accountId}
                  className={`person-card ${index < 3 ? `person-card--top person-card--top-${index + 1}` : ''}`}
                  href={`#${playerPath(row.accountId)}`}
                  aria-label={`${name}: ${fmtMatches(row.matches)}, винрейт ${fmtPercent(row.winrate)}`}
                >
                  <span className="person-card__rank">{String(index + 1).padStart(2, '0')}</span>
                  {avatar ? (
                    <img className="person-card__avatar" src={avatar} alt="" loading="lazy" referrerPolicy="no-referrer" />
                  ) : (
                    <span className={`person-card__avatar person-card__avatar--fallback ${loading ? 'is-loading' : ''}`}>
                      {loading ? '' : initials(name)}
                    </span>
                  )}
                  <span className="person-card__main">
                    <strong>{name}</strong>
                    <small>
                      {row.wins} W · {losses} L {isMates ? 'вместе' : 'против'}
                      {profile?.last_team_avg_badge
                        ? ` · ср. ранг ${rankName(profile.last_team_avg_badge, ranks)}`
                        : ''}
                    </small>
                    <span className="person-card__bar" aria-hidden>
                      <i style={{ width: `${Math.round(row.winrate * 100)}%` }} />
                    </span>
                  </span>
                  <span className="person-card__stats">
                    <span>
                      <strong>{fmtInt(row.matches)}</strong>
                      <small>{plural(row.matches, ['матч', 'матча', 'матчей'])}</small>
                    </span>
                    <span>
                      <strong className={row.winrate >= 0.5 ? 'is-positive' : 'is-negative'}>
                        {fmtPercent(row.winrate)}
                      </strong>
                      <small>винрейт</small>
                    </span>
                  </span>
                </a>
              );
            })}
          </div>
          {rows.length > VISIBLE_LIMIT && (
            <EmptyInline>
              Показаны {VISIBLE_LIMIT} из {fmtInt(rows.length)} — отсортированы по числу совместных матчей.
            </EmptyInline>
          )}
        </>
      )}
    </div>
  );
}
