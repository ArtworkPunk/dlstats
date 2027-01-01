import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ChevronRight,
  ExternalLink,
  RefreshCw,
} from 'lucide-react';
import { getActiveMatches, getMatchMetadata, getSteamProfiles, loadHeroes } from '../api';
import itemsJson from '../data/items.json';
import { ErrorState, MoreTools, PageShell } from '../components/Layout';
import { LineChart } from '../components/LineChart';
import { HeroAvatar, ResultPill } from '../components/MatchBits';
import { Replay2D } from '../components/Replay2D';
import {
  finalBuild,
  modeLabel,
  profileDisplayName,
  TEAM_NAMES,
  teamAverageNetWorthSeries,
  teamTotals,
} from '../lib/account';
import {
  fmtCompact,
  fmtDuration,
  fmtInt,
  fmtLongDate,
  fmtSigned,
  fmtTime,
} from '../lib/format';
import { matchPath, playerPath } from '../lib/router';
import { recordRecent } from '../lib/recent';
import type {
  ActiveMatch,
  Hero,
  ItemCatalog,
  ItemMeta,
  MatchMetadata,
  MatchPlayer,
  SteamProfile,
} from '../types';
import { LiveMatchView } from './LiveMatchView';
import { EmptyInline, heroName } from './player/shared';

const ITEMS = itemsJson as ItemCatalog;
const TEAM_COLORS = ['#e3aa4b', '#58b8c9'];
const TEAM_NAME_CLASSES = ['gold', 'blue'];
const SLOT_LABELS: Record<string, string> = {
  weapon: 'Оружие',
  vitality: 'Живучесть',
  spirit: 'Дух',
};

function matchErrorMessage(caught: unknown): string {
  const message = caught instanceof Error ? caught.message : 'Не удалось загрузить разбор матча.';
  if (/match salts|Failed to fetch match/i.test(message)) {
    return 'Deadlock API пока не отдал метаданные этого матча. Если игра ещё идёт, откройте её из «Пульса Арены» или обновите позже.';
  }
  return message;
}

interface MatchPageProps {
  matchId: number;
  playerId: number | null;
}

export function MatchPage({ matchId, playerId }: MatchPageProps) {
  const [meta, setMeta] = useState<MatchMetadata | null>(null);
  const [live, setLive] = useState<ActiveMatch | null>(null);
  const [updatedAt, setUpdatedAt] = useState(0);
  const [liveStale, setLiveStale] = useState(false);
  const [heroes, setHeroes] = useState<Hero[]>([]);
  const [profiles, setProfiles] = useState<Map<number, SteamProfile>>(new Map());
  const [selectedId, setSelectedId] = useState<number | null>(playerId);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [matchId]);

  useEffect(() => {
    if (playerId != null) setSelectedId(playerId);
  }, [playerId, matchId]);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError(null);
    setMeta(null);
    setLive(null);
    setUpdatedAt(0);
    setLiveStale(false);
    setProfiles(new Map());
    getMatchMetadata(matchId)
      .then((metadata) => {
        if (!alive) return;
        if (!metadata?.match_info?.players?.length) {
          setError('Deadlock API вернул матч без состава игроков.');
          return;
        }
        setMeta(metadata);
        setSelectedId((current) => {
          if (current != null && metadata.match_info.players.some((player) => player.account_id === current)) {
            return current;
          }
          if (playerId != null && metadata.match_info.players.some((player) => player.account_id === playerId)) {
            return playerId;
          }
          return metadata.match_info.players[0].account_id;
        });
        loadHeroes()
          .then((list) => {
            if (alive) setHeroes(list);
          })
          .catch(() => undefined);
      })
      .catch(async (caught: unknown) => {
        if (!alive) return;
        // Метаданные есть только у завершённых матчей; для идущего ищем его в ленте активных.
        let matches: ActiveMatch[] = [];
        try {
          matches = await getActiveMatches();
        } catch {
          // Лента активных тоже недоступна — покажем исходную ошибку метаданных.
        }
        if (!alive) return;
        const active = matches.find((match) => match.match_id === matchId) ?? null;
        if (active) {
          setLive(active);
          setUpdatedAt(Date.now());
          loadHeroes()
            .then((list) => {
              if (alive) setHeroes(list);
            })
            .catch(() => undefined);
          return;
        }
        setError(matchErrorMessage(caught));
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [matchId, playerId, refreshKey]);

  const liveMatchId = live?.match_id ?? null;

  useEffect(() => {
    if (meta) recordRecent('match', matchId, `Матч #${matchId}`);
  }, [meta, matchId]);

  useEffect(() => {
    if (liveMatchId == null) return;
    let alive = true;
    let busy = false;
    const timer = window.setInterval(() => {
      if (busy) return;
      busy = true;
      getActiveMatches()
        .then(async (matches) => {
          if (!alive) return;
          const found = matches.find((match) => match.match_id === liveMatchId) ?? null;
          if (found) {
            setLive(found);
            setUpdatedAt(Date.now());
            setLiveStale(false);
            return;
          }
          // Матч завершился — если API уже собрал метаданные, сами переключаемся на полный разбор.
          try {
            const metadata = await getMatchMetadata(liveMatchId);
            if (!alive) return;
            if (!metadata?.match_info?.players?.length) return;
            setMeta(metadata);
            setLive(null);
            setSelectedId((current) => {
              if (current != null && metadata.match_info.players.some((player) => player.account_id === current)) {
                return current;
              }
              return metadata.match_info.players[0].account_id;
            });
          } catch {
            if (alive) setLiveStale(true);
          }
        })
        .catch(() => undefined)
        .finally(() => {
          busy = false;
        });
    }, 12000);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [liveMatchId]);

  const playerIds = useMemo(
    () => [...new Set((meta?.match_info.players ?? live?.players ?? []).map((player) => player.account_id))],
    [meta, live],
  );

  useEffect(() => {
    if (!playerIds.length) return;
    let alive = true;
    getSteamProfiles(playerIds)
      .then((list) => {
        if (alive) setProfiles(new Map(list.map((profile) => [profile.account_id, profile])));
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [playerIds]);

  const heroMap = useMemo(() => new Map(heroes.map((hero) => [hero.id, hero])), [heroes]);
  const backHref = playerId ? `#${playerPath(playerId)}` : '#/';

  if (loading && !meta && !live) {
    return (
      <PageShell>
        <MatchSkeleton />
      </PageShell>
    );
  }

  if (live && !meta) {
    return (
      <PageShell>
        <LiveMatchView
          match={live}
          playerId={playerId}
          heroes={heroes}
          profiles={profiles}
          updatedAt={updatedAt}
          stale={liveStale}
          loading={loading}
          onRefresh={() => setRefreshKey((key) => key + 1)}
        />
      </PageShell>
    );
  }

  if (error || !meta) {
    return (
      <PageShell>
        <div className="container page-container">
          <ErrorState
            title="Разбор матча недоступен"
            message={error ?? 'Deadlock API не вернул метаданные этого матча.'}
            action={
              <div className="state-card__actions">
                <button type="button" className="btn btn--primary" onClick={() => setRefreshKey((key) => key + 1)}>
                  <RefreshCw size={16} aria-hidden /> Повторить
                </button>
                <a className="btn btn--ghost" href={backHref}>
                  <ArrowLeft size={16} aria-hidden /> Назад
                </a>
              </div>
            }
          />
        </div>
      </PageShell>
    );
  }

  const info = meta.match_info;
  const players = info.players;
  const subject = playerId != null ? players.find((player) => player.account_id === playerId) ?? null : null;
  const selected = players.find((player) => player.account_id === selectedId) ?? subject ?? players[0];
  const winner = info.winning_team === 0 || info.winning_team === 1 ? info.winning_team : null;
  const subjectWon = subject && winner != null ? subject.team === winner : null;
  const totals = [teamTotals(players, 0), teamTotals(players, 1)];
  const combinedSouls = Math.max(1, totals[0].netWorth + totals[1].netWorth);
  const share0 = totals[0].netWorth / combinedSouls;
  const leadTeam = totals[0].netWorth >= totals[1].netWorth ? 0 : 1;

  const title = subjectWon === true ? 'Победа' : subjectWon === false ? 'Поражение' : 'Разбор матча';
  const titleClass = subjectWon === true ? 'is-positive' : subjectWon === false ? 'is-negative' : '';
  const subtitle = subject
    ? `${heroName(heroMap, subject.hero_id)} · ${TEAM_NAMES[subject.team] ?? 'Команда'}`
    : winner != null
      ? `Победа: ${TEAM_NAMES[winner]}`
      : 'Завершённый матч';

  const selectedBuild = finalBuild(selected, ITEMS);
  const selectedFinal = selected.stats.at(-1);
  const teamAverage = teamAverageNetWorthSeries(players, selected.team);
  const averageByTime = new Map(teamAverage.map((point) => [point.t, point.value]));
  const teamColor = TEAM_COLORS[selected.team] ?? TEAM_COLORS[0];

  const soulPoints = selected.stats.map((stat) => {
    const avg = averageByTime.get(stat.time_stamp_s);
    return {
      label: fmtDuration(stat.time_stamp_s),
      value: stat.net_worth,
      tooltip: (
        <span className="chart-tip">
          <strong>{fmtInt(stat.net_worth)} душ</strong>
          <span>
            {avg != null ? `Среднее по команде: ${fmtInt(avg)}` : 'Нет среднего по команде'}
          </span>
          <small>{fmtDuration(stat.time_stamp_s)} от начала матча</small>
        </span>
      ),
    };
  });

  const detailStats = [
    { label: 'Урон героям', value: selectedFinal?.player_damage ?? 0 },
    { label: 'Получено урона', value: selectedFinal?.player_damage_taken ?? 0 },
    { label: 'Лечение', value: selectedFinal?.player_healing ?? 0 },
    { label: 'Урон строениям', value: selectedFinal?.boss_damage ?? 0 },
    { label: 'Урон крипам', value: selectedFinal?.creep_damage ?? 0 },
    { label: 'Урон нейтралам', value: selectedFinal?.neutral_damage ?? 0 },
    { label: 'Поглощено урона', value: (selectedFinal?.damage_absorbed ?? 0) + (selectedFinal?.absorption_provided ?? 0) },
    { label: 'Макс. здоровье', value: selectedFinal?.max_health ?? 0 },
  ];

  const selectedName = profileDisplayName(profiles.get(selected.account_id), selected.account_id);
  const selectedIsSubject = subject?.account_id === selected.account_id;

  return (
    <PageShell>
      <section className="match-hero">
        <div className="container">
          <div className="match-hero__bar">
            <nav className="breadcrumbs" aria-label="Навигация по странице">
              <a className="crumb" href="#/">
                <ArrowLeft size={15} aria-hidden /> Главная
              </a>
              {playerId != null && (
                <>
                  <i aria-hidden>/</i>
                  <a className="crumb" href={`#${playerPath(playerId)}`}>
                    {profileDisplayName(profiles.get(playerId), playerId)}
                  </a>
                </>
              )}
              <i aria-hidden>/</i>
              <span className="breadcrumbs__current">Матч #{matchId}</span>
            </nav>
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={() => setRefreshKey((key) => key + 1)}
              disabled={loading}
            >
              <RefreshCw size={14} className={loading ? 'spin' : ''} aria-hidden /> Обновить
            </button>
          </div>

          <div className="match-hero__title">
            <div>
              <p className="eyebrow">
                <span className="eyebrow__line" aria-hidden />
                Разбор матча · #{matchId}
              </p>
              <h1 className={titleClass}>{title}</h1>
              <p className="match-hero__sub">{subtitle}</p>
              <p className="match-hero__meta">
                <span>{fmtLongDate(info.start_time)}</span>
                <i aria-hidden>◆</i>
                <span>{fmtTime(info.start_time)}</span>
                <i aria-hidden>◆</i>
                <span>{fmtDuration(info.duration_s)}</span>
                <i aria-hidden>◆</i>
                <span>{modeLabel(info)}</span>
              </p>
            </div>

            <div className="match-score" aria-label="Счёт по убийствам">
              <div className={`match-score__team match-score__team--0 ${winner === 0 ? 'is-winner' : ''}`}>
                <small className={`team-name team-name--${TEAM_NAME_CLASSES[0]}`}>{TEAM_NAMES[0]}</small>
                <strong>{totals[0].kills}</strong>
                <span>убийств</span>
              </div>
              <span className="match-score__sep" aria-hidden>
                :
              </span>
              <div className={`match-score__team match-score__team--1 ${winner === 1 ? 'is-winner' : ''}`}>
                <small className={`team-name team-name--${TEAM_NAME_CLASSES[1]}`}>{TEAM_NAMES[1]}</small>
                <strong>{totals[1].kills}</strong>
                <span>убийств</span>
              </div>
            </div>
          </div>

          <div className="soul-balance">
            <div className="soul-balance__labels">
              <span>
                <strong>{fmtCompact(totals[0].netWorth)}</strong> душ ·{' '}
                <span className={`team-name team-name--${TEAM_NAME_CLASSES[0]}`}>{TEAM_NAMES[0]}</span>
              </span>
              <span>
                <span className={`team-name team-name--${TEAM_NAME_CLASSES[1]}`}>{TEAM_NAMES[1]}</span> ·{' '}
                <strong>{fmtCompact(totals[1].netWorth)}</strong> душ
              </span>
            </div>
            <div className="soul-balance__bar" aria-hidden>
              <i style={{ width: `${share0 * 100}%` }} />
              <i style={{ width: `${(1 - share0) * 100}%` }} />
            </div>
            <p className="soul-balance__note">
              {winner == null
                ? 'Победитель не определён'
                : `Победа: ${TEAM_NAMES[winner]} · перевес по душам: ${TEAM_NAMES[leadTeam].toLowerCase()} (${fmtSigned(totals[leadTeam].netWorth - totals[1 - leadTeam].netWorth)})`}
            </p>
          </div>
        </div>
      </section>

      <div className="container page-container match-content">
        <Replay2D info={info} heroMap={heroMap} profiles={profiles} subjectId={playerId} />

        <div className="teams-grid">
          {[0, 1].map((team) => {
            const roster = players
              .filter((player) => player.team === team)
              .sort((a, b) => b.net_worth - a.net_worth);
            return (
              <section className={`team-panel team-panel--${team} ${winner === team ? 'is-winner' : ''}`} key={team}>
                <header className="team-panel__head">
                  <div className="team-panel__name">
                    <span className="team-panel__sigil" aria-hidden>
                      {team === 0 ? 'A' : 'S'}
                    </span>
                    <div>
                      <h2 className={`team-name team-name--${TEAM_NAME_CLASSES[team]}`}>{TEAM_NAMES[team]}</h2>
                      <p>
                        {winner === team ? 'Победитель матча' : winner == null ? 'Участник матча' : 'Поражение в матче'}
                      </p>
                    </div>
                  </div>
                  <div className="team-panel__totals">
                    <span>
                      <small>Убийства</small>
                      <strong>{totals[team].kills}</strong>
                    </span>
                    <span>
                      <small>Души</small>
                      <strong>{fmtCompact(totals[team].netWorth)}</strong>
                    </span>
                  </div>
                </header>

                <div className="team-roster">
                  {roster.map((player) => (
                    <RosterRow
                      key={player.account_id}
                      player={player}
                      hero={heroMap.get(player.hero_id)}
                      name={profileDisplayName(profiles.get(player.account_id), player.account_id)}
                      isSelected={player.account_id === selected.account_id}
                      isSubject={player.account_id === playerId}
                      build={finalBuild(player, ITEMS)}
                      onSelect={() => setSelectedId(player.account_id)}
                    />
                  ))}
                </div>
              </section>
            );
          })}
        </div>

        {!profiles.size && (
          <p className="match-note">
            <AlertTriangle size={14} aria-hidden /> Имена игроков ещё не загрузились или скрыты — показаны ID аккаунтов.
          </p>
        )}

        <section className="panel match-player-panel">
          <div className="match-player-panel__head">
            <div className="match-player-panel__id">
              <HeroAvatar hero={heroMap.get(selected.hero_id)} heroId={selected.hero_id} size="lg" />
              <div>
                <p className="panel__eyebrow">
                  {selectedIsSubject ? 'Выбранный вами игрок' : 'Игрок матча'} · {TEAM_NAMES[selected.team]}
                </p>
                <h2>{selectedName}</h2>
                <p>
                  {heroName(heroMap, selected.hero_id)} · уровень {selected.level} · {selected.kills} /{' '}
                  {selected.deaths} / {selected.assists} · {fmtInt(selected.net_worth)} душ
                </p>
              </div>
            </div>
            <div className="match-player-panel__actions">
              <ResultPill outcome={selected.team === winner ? 'win' : winner == null ? 'neutral' : 'loss'} large />
              <a className="btn btn--ghost btn--sm" href={`#${playerPath(selected.account_id)}`}>
                <ExternalLink size={14} aria-hidden /> Досье игрока
              </a>
            </div>
          </div>

          <div className="match-player-grid">
            <div className="match-player-col">
              <h3 className="subhead">
                Финальная сборка <small>{selectedBuild.length} предметов</small>
              </h3>
              {selectedBuild.length ? (
                <div className="match-build-grid">
                  {selectedBuild.map(({ event, meta: item }) => (
                    <BuildItem key={event.item_id} meta={item} boughtAt={event.game_time_s} />
                  ))}
                </div>
              ) : (
                <EmptyInline>Сборка недоступна: в метаданных матча нет предметов этого игрока.</EmptyInline>
              )}

              <h3 className="subhead">
                Урон и выживаемость <small>за весь матч</small>
              </h3>
              <dl className="detail-stats">
                {detailStats.map((stat) => (
                  <div key={stat.label}>
                    <dt>{stat.label}</dt>
                    <dd>{fmtInt(stat.value)}</dd>
                  </div>
                ))}
              </dl>
            </div>

            <div className="match-player-col">
              <div className="match-chart-head">
                <h3 className="subhead">
                  Души по минутам <small>наведите на график, чтобы сравнить с командой</small>
                </h3>
                {/* shortcut: среднее по команде считается и показывается только в подсказке; вторая линия — когда понадобится на глаз. */}
                <span className="match-chart-legend">
                  <i style={{ background: teamColor }} /> {selectedName}
                </span>
              </div>
              <LineChart
                points={soulPoints}
                color={teamColor}
                height={278}
                formatY={(value) => fmtCompact(value)}
                ariaLabel={`График душ игрока ${selectedName} по ходу матча`}
                empty="В метаданных матча нет графиков душ."
              />
              <p className="panel__fine">
                {selected.account_id === playerId
                  ? 'Ваш график поможет заметить провалы по темпу. В подсказке — средние души вашей команды в тот же момент.'
                  : 'Нажмите на любого игрока в таблице выше, чтобы посмотреть его сборку и график душ. В подсказке — среднее по его команде.'}
              </p>
            </div>
          </div>
        </section>

        <div className="match-footer-links">
          <a className="link-btn" href={`#${matchPath(matchId, playerId)}`}>
            Ссылка на этот разбор
          </a>
          <a
            className="link-btn"
            href={`https://api.deadlock-api.com/v1/matches/${matchId}/metadata`}
            target="_blank"
            rel="noreferrer"
          >
            Сырые метаданные матча <ExternalLink size={13} aria-hidden />
          </a>
        </div>
      </div>
      <MoreTools />
    </PageShell>
  );
}

function RosterRow({
  player,
  hero,
  name,
  isSelected,
  isSubject,
  build,
  onSelect,
}: {
  player: MatchPlayer;
  hero?: Hero;
  name: string;
  isSelected: boolean;
  isSubject: boolean;
  build: { event: { item_id: number }; meta: ItemMeta }[];
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      className={`roster-row ${isSelected ? 'is-selected' : ''} ${isSubject ? 'is-subject' : ''}`}
      onClick={onSelect}
      aria-pressed={isSelected}
      title={`Открыть разбор игрока ${name}`}
    >
      <HeroAvatar hero={hero} heroId={player.hero_id} />
      <span className="roster-row__who">
        <strong>
          {name}
          {isSubject && <em>вы</em>}
        </strong>
        <small>
          {hero?.name ?? `Герой #${player.hero_id}`} · ур. {player.level}
        </small>
      </span>
      <span className="roster-row__kda">
        <strong>
          {player.kills} / {player.deaths} / {player.assists}
        </strong>
        <small>K / D / A</small>
      </span>
      <span className="roster-row__souls">
        <strong>{fmtCompact(player.net_worth)}</strong>
        <small>души</small>
      </span>
      <span className="roster-row__build" aria-hidden>
        {build.slice(0, 4).map(({ event, meta }) =>
          meta.i ? (
            <img key={event.item_id} src={meta.i} alt="" loading="lazy" referrerPolicy="no-referrer" title={meta.n} />
          ) : (
            <i key={event.item_id}>{meta.t}</i>
          ),
        )}
        {build.length > 4 && <small>+{build.length - 4}</small>}
      </span>
      <ChevronRight className="roster-row__chevron" size={17} aria-hidden />
    </button>
  );
}

function BuildItem({ meta, boughtAt }: { meta: ItemMeta; boughtAt: number }) {
  return (
    <div
      className={`match-build-item match-build-item--${meta.s ?? 'weapon'}`}
      title={`${meta.n} · ${SLOT_LABELS[meta.s] ?? meta.s ?? 'Предмет'} · ${fmtInt(meta.c)} душ · куплено на ${fmtDuration(boughtAt)}`}
    >
      <span className="match-build-item__icon">
        {meta.i ? <img src={meta.i} alt="" loading="lazy" referrerPolicy="no-referrer" /> : <i>{meta.t}</i>}
      </span>
      <span className="match-build-item__name">{meta.n}</span>
    </div>
  );
}

function MatchSkeleton() {
  return (
    <div className="match-skeleton" aria-busy="true" aria-label="Загрузка разбора матча">
      <div className="container">
        <div className="skeleton skeleton--line skeleton--w120" />
        <div className="skeleton skeleton--title skeleton--title-lg" />
        <div className="skeleton skeleton--line skeleton--w240" />
        <div className="match-skeleton__teams">
          <div className="skeleton skeleton--team" />
          <div className="skeleton skeleton--team" />
        </div>
        <div className="skeleton skeleton--panel-lg" />
        <p className="player-skeleton__caption">
          <span className="loader-dot" aria-hidden /> Загружаем метаданные матча…
        </p>
      </div>
    </div>
  );
}
