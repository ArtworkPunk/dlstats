import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { ArrowLeft, ChevronRight, ExternalLink, Radio, RefreshCw, Users } from 'lucide-react';
import { HeroAvatar } from '../components/MatchBits';
import { profileDisplayName, TEAM_NAMES } from '../lib/account';
import {
  brawlScore,
  isStreetBrawl,
  liveModeLabel,
  liveNetWorth,
  livePulse,
  liveRegionLabel,
  matchElapsedSeconds,
  spectateLink,
} from '../lib/arena';
import {
  fmtCompact,
  fmtDuration,
  fmtInt,
  fmtLongDate,
  fmtRelative,
  fmtSigned,
  fmtTime,
} from '../lib/format';
import { playerPath } from '../lib/router';
import type { ActiveMatch, Hero, LiveUrl, SteamProfile } from '../types';
import { heroName } from './player/shared';

interface LiveMatchViewProps {
  match: ActiveMatch;
  liveUrl: LiveUrl | null;
  playerId: number | null;
  heroes: Hero[];
  profiles: Map<number, SteamProfile>;
  updatedAt: number;
  stale: boolean;
  loading: boolean;
  onRefresh: () => void;
}

export function LiveMatchView({
  match,
  liveUrl,
  playerId,
  heroes,
  profiles,
  updatedAt,
  stale,
  loading,
  onRefresh,
}: LiveMatchViewProps) {
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Math.floor(Date.now() / 1000)), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const heroMap = useMemo(() => new Map(heroes.map((hero) => [hero.id, hero])), [heroes]);
  const [netWorth0, netWorth1] = liveNetWorth(match);
  const total = Math.max(1, netWorth0 + netWorth1);
  const share0 = netWorth0 / total;
  const pulse = livePulse(match);
  const elapsed = matchElapsedSeconds(match, now);
  const brawl = isStreetBrawl(match);
  const spectate = spectateLink(match, liveUrl);
  const updated = updatedAt ? fmtRelative(Math.floor(updatedAt / 1000), Date.now()) : 'только что';
  const backHref = playerId ? `#${playerPath(playerId)}` : '#/';

  return (
    <>
      <section className="match-hero live-hero">
        <div className="container">
          <div className="match-hero__bar">
            <a className="crumb" href={backHref}>
              <ArrowLeft size={15} aria-hidden /> {playerId ? 'К досье игрока' : 'На главную'}
            </a>
            <div className="live-hero__actions">
              <span className="live-badge">
                <i aria-hidden /> LIVE
              </span>
              <span className="live-updated">обновлено {updated}</span>
              <button type="button" className="btn btn--ghost btn--sm" onClick={onRefresh} disabled={loading}>
                <RefreshCw size={14} className={loading ? 'spin' : ''} aria-hidden /> Обновить
              </button>
            </div>
          </div>

          <div className="match-hero__title">
            <div>
              <p className="eyebrow">
                <span className="eyebrow__line" aria-hidden />
                Пульс Арены · матч #{match.match_id}
              </p>
              <h1 className="live-title">
                <Radio size={34} aria-hidden /> Матч идёт
              </h1>
              <p className="match-hero__sub">
                <span className="team-name team-name--gold">{TEAM_NAMES[0]}</span> против{' '}
                <span className="team-name team-name--blue">{TEAM_NAMES[1]}</span>
              </p>
              <p className="match-hero__meta">
                <span>{fmtLongDate(match.start_time)}</span>
                <i aria-hidden>◆</i>
                <span>{fmtTime(match.start_time)}</span>
                <i aria-hidden>◆</i>
                <span>идёт {fmtDuration(elapsed)}</span>
                <i aria-hidden>◆</i>
                <span>{liveModeLabel(match)}</span>
                <i aria-hidden>◆</i>
                <span>{liveRegionLabel(match.region_mode_parsed)}</span>
                {match.spectators != null && (
                  <>
                    <i aria-hidden>◆</i>
                    <span>
                      <Users size={13} aria-hidden /> {fmtInt(match.spectators)} зрителей
                    </span>
                  </>
                )}
              </p>
            </div>

            <div className="live-pulse" style={{ '--pulse': pulse } as CSSProperties} aria-label={`Накал матча ${pulse} из 100`}>
              <strong>{pulse}</strong>
              <small>накал</small>
            </div>
          </div>

          <div className="soul-balance">
            <div className="soul-balance__labels">
              <span>
                <strong>{fmtCompact(netWorth0)}</strong> душ ·{' '}
                <span className="team-name team-name--gold">{TEAM_NAMES[0]}</span>
              </span>
              <span>
                <span className="team-name team-name--blue">{TEAM_NAMES[1]}</span> ·{' '}
                <strong>{fmtCompact(netWorth1)}</strong> душ
              </span>
            </div>
            <div className="soul-balance__bar" aria-hidden>
              <i style={{ width: `${share0 * 100}%` }} />
              <i style={{ width: `${(1 - share0) * 100}%` }} />
            </div>
            <p className="soul-balance__note">
              {netWorth0 === netWorth1
                ? 'Полное равенство по душам'
                : `Впереди ${TEAM_NAMES[netWorth0 > netWorth1 ? 0 : 1]} · ${fmtSigned(Math.abs(netWorth0 - netWorth1))} душ`}
              {brawl && ` · счёт бравла ${brawlScore(match, 0) ?? 0}:${brawlScore(match, 1) ?? 0}`}
            </p>
          </div>
        </div>
      </section>

      <div className="container page-container live-content">
        {stale && (
          <div className="notice notice--warning" role="status">
            <Radio size={16} aria-hidden />
            <span>
              Матч пропал из списка активных — возможно, он только что завершился. Ждём, пока Deadlock API соберёт
              метаданные, и сами переключимся на полный разбор.
            </span>
          </div>
        )}

        <div className="teams-grid">
          {[0, 1].map((team) => {
            const roster = match.players.filter((player) => player.team === team);
            const score = brawlScore(match, team);
            return (
              <section className={`team-panel team-panel--${team} live-team-panel`} key={team}>
                <header className="team-panel__head">
                  <div className="team-panel__name">
                    <span className="team-panel__sigil" aria-hidden>
                      {team === 0 ? '♛' : '✦'}
                    </span>
                    <div>
                      <h2 className={`team-name team-name--${team === 0 ? 'gold' : 'blue'}`}>{TEAM_NAMES[team]}</h2>
                      <p>
                        {roster.length} игроков · {brawl && score != null ? `очки бравла ${score}` : 'в игре'}
                      </p>
                    </div>
                  </div>
                  <div className="team-panel__totals">
                    <span>
                      <small>Души</small>
                      <strong>{fmtCompact(team === 0 ? netWorth0 : netWorth1)}</strong>
                    </span>
                    {brawl && score != null && (
                      <span>
                        <small>Бравл</small>
                        <strong>{score}</strong>
                      </span>
                    )}
                  </div>
                </header>

                <div className="live-roster">
                  {roster.map((player) => {
                    const name = profileDisplayName(profiles.get(player.account_id), player.account_id);
                    const isSubject = player.account_id === playerId;
                    return (
                      <a
                        key={player.account_id}
                        className={`live-player ${isSubject ? 'is-subject' : ''}`}
                        href={`#${playerPath(player.account_id)}`}
                        title={`Открыть досье игрока ${name}`}
                      >
                        <HeroAvatar hero={heroMap.get(player.hero_id)} heroId={player.hero_id} size="sm" />
                        <span className="live-player__who">
                          <strong>
                            {name}
                            {isSubject && <em>вы</em>}
                          </strong>
                          <small>{heroName(heroMap, player.hero_id)}</small>
                        </span>
                        <ChevronRight size={16} aria-hidden />
                      </a>
                    );
                  })}
                  {!roster.length && <p className="panel__fine">Состав команды ещё не появился в ленте активных матчей.</p>}
                </div>
              </section>
            );
          })}
        </div>

        <div className="live-cta">
          <div>
            <p className="eyebrow">
              <span className="eyebrow__line" aria-hidden />
              Матч ещё не попал в метаданные
            </p>
            <p className="live-cta__text">
              Полный разбор со сборками и графиками появится автоматически, как только матч завершится. А пока можно
              смотреть игру в реальном времени.
            </p>
          </div>
          <div className="live-cta__actions">
            {spectate && (
              <a className="btn btn--primary" href={spectate.url} target="_blank" rel="noreferrer">
                {spectate.label} <ExternalLink size={15} aria-hidden />
              </a>
            )}
            <a className="btn btn--ghost" href="#/live">
              <Radio size={15} aria-hidden /> Все живые матчи
            </a>
          </div>
        </div>
      </div>
    </>
  );
}
