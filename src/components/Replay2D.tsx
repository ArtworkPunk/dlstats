import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { getMapMeta } from '../api';
import { profileDisplayName, TEAM_NAMES } from '../lib/account';
import { fmtCompact, fmtDuration, fmtInt } from '../lib/format';
import {
  buildReplayMarks,
  buildReplayTracks,
  collectObjectiveEvents,
  collectReplayFights,
  collectReplayKills,
  sampleReplayTrack,
  statSnapshotAt,
  type ReplayFightEvent,
  type ReplayKill,
  type ReplayObjectiveEvent,
  type ReplayTrack,
} from '../lib/replay';
import type { Hero, MapMeta, MatchInfo, MatchPlayer, SteamProfile } from '../types';
import { heroImage } from './MatchBits';

const CANVAS_SIZE = 1024;
const TEAM_COLORS = ['#e3aa4b', '#58b8c9'];

type EventFilter = 'all' | 'kills' | 'fights' | 'objectives';

type TimelineEvent =
  | { kind: 'kill'; time: number; key: string; kill: ReplayKill }
  | { kind: 'fight'; time: number; key: string; fight: ReplayFightEvent }
  | { kind: 'objective'; time: number; key: string; objective: ReplayObjectiveEvent };

const LANE_NAMES: Record<number, string> = {
  1: 'жёлтая',
  2: 'центральная',
  3: 'синяя',
  4: 'фиолетовая',
};

function objectiveLabel(event: ReplayObjectiveEvent): string {
  switch (event.kind) {
    case 'tier1':
      return `Башня 1 ур. (${LANE_NAMES[event.lane ?? 0] ?? event.lane} линия)`;
    case 'tier2':
      return `Башня 2 ур. (${LANE_NAMES[event.lane ?? 0] ?? event.lane} линия)`;
    case 'titan':
      return 'Титан';
    case 'core':
      return 'Ядро';
    case 'shrine':
      return 'Святилище';
    case 'baseGuardian':
      return `Базовый страж (${LANE_NAMES[event.lane ?? 0] ?? event.lane} линия)`;
    case 'midBoss':
      return 'Серединный босс';
  }
}

interface Replay2DProps {
  info: MatchInfo;
  heroMap: Map<number, Hero>;
  profiles: Map<number, SteamProfile>;
  subjectId: number | null;
}

function drawRoundedCircle(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number) {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.closePath();
}

function drawDiamond(ctx: CanvasRenderingContext2D, x: number, y: number, size: number) {
  ctx.beginPath();
  ctx.moveTo(x, y - size);
  ctx.lineTo(x + size, y);
  ctx.lineTo(x, y + size);
  ctx.lineTo(x - size, y);
  ctx.closePath();
}

function HeroMini({ hero, team }: { hero?: Hero; team: number }) {
  const src = heroImage(hero, 'icon');
  return (
    <span className={`replay-mini replay-mini--${team}`}>
      {src ? <img src={src} alt="" loading="lazy" referrerPolicy="no-referrer" /> : <i>{(hero?.name ?? '?').slice(0, 1)}</i>}
    </span>
  );
}

export function Replay2D({ info, heroMap, profiles, subjectId }: Replay2DProps) {
  const duration = Math.max(1, Math.floor(info.duration_s || 0));
  const [mapMeta, setMapMeta] = useState<MapMeta | null>(null);
  const [mapError, setMapError] = useState(false);
  const [bgVersion, setBgVersion] = useState(0);
  const [iconVersion, setIconVersion] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [timeUi, setTimeUi] = useState(0);
  const [eventFilter, setEventFilter] = useState<EventFilter>('all');

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const bgRef = useRef<HTMLImageElement | null>(null);
  const iconsRef = useRef<Map<number, HTMLImageElement>>(new Map());
  const timeRef = useRef(0);
  const speedRef = useRef(1);
  const lastUiTickRef = useRef(0);

  useEffect(() => {
    speedRef.current = speed;
  }, [speed]);

  useEffect(() => {
    let alive = true;
    getMapMeta()
      .then((meta) => {
        if (!alive) return;
        setMapMeta(meta);
        const url = meta.images.minimap ?? meta.images.plain ?? meta.images.mid;
        if (!url) return;
        const image = new Image();
        image.crossOrigin = 'anonymous';
        image.onload = () => {
          if (!alive) return;
          bgRef.current = image;
          setBgVersion((v) => v + 1);
        };
        image.src = url;
      })
      .catch(() => {
        if (alive) setMapError(true);
      });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    let alive = true;
    const icons = iconsRef.current;
    for (const hero of heroMap.values()) {
      const src = heroImage(hero, 'icon');
      if (!src || icons.has(hero.id)) continue;
      const image = new Image();
      image.crossOrigin = 'anonymous';
      image.onload = () => {
        if (!alive) return;
        icons.set(hero.id, image);
        setIconVersion((v) => v + 1);
      };
      image.src = src;
    }
    return () => {
      alive = false;
    };
  }, [heroMap]);

  const tracks = useMemo(
    () => (mapMeta ? buildReplayTracks(info, mapMeta.radius) : []),
    [info, mapMeta],
  );
  const kills = useMemo(() => collectReplayKills(info.players), [info.players]);
  const fights = useMemo(() => collectReplayFights(info, kills), [info, kills]);
  const objectives = useMemo(() => collectObjectiveEvents(info), [info]);
  const marks = useMemo(
    () => (mapMeta ? buildReplayMarks(mapMeta.objective_positions, info.objectives) : []),
    [mapMeta, info.objectives],
  );
  const hasPaths = Boolean(info.match_paths?.paths?.length);

  const timeline = useMemo<TimelineEvent[]>(() => {
    const items: TimelineEvent[] = [
      ...kills.map((kill, index): TimelineEvent => ({
        kind: 'kill',
        time: kill.time,
        key: `kill-${kill.time}-${kill.victimSlot}-${index}`,
        kill,
      })),
      ...fights.map((fight, index): TimelineEvent => ({
        kind: 'fight',
        time: fight.startS,
        key: `fight-${fight.startS}-${fight.slotA}-${fight.slotB}-${index}`,
        fight,
      })),
      ...objectives.map((objective, index): TimelineEvent => ({
        kind: 'objective',
        time: objective.time,
        key: `objective-${objective.time}-${objective.kind}-${objective.team}-${index}`,
        objective,
      })),
    ];
    return items.sort((a, b) => a.time - b.time);
  }, [kills, fights, objectives]);

  const visibleTimeline = useMemo(() => {
    if (eventFilter === 'kills') return timeline.filter((item) => item.kind === 'kill');
    if (eventFilter === 'fights') return timeline.filter((item) => item.kind === 'fight');
    if (eventFilter === 'objectives') return timeline.filter((item) => item.kind === 'objective');
    return timeline;
  }, [timeline, eventFilter]);

  useEffect(() => {
    timeRef.current = 0;
    lastUiTickRef.current = 0;
    setTimeUi(0);
    setPlaying(false);
  }, [info.match_id]);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const time = timeRef.current;
    const size = CANVAS_SIZE;

    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = '#0c0f14';
    ctx.fillRect(0, 0, size, size);

    const bg = bgRef.current;
    if (bg) {
      ctx.drawImage(bg, 0, 0, size, size);
      ctx.fillStyle = 'rgba(8, 10, 14, 0.22)';
      ctx.fillRect(0, 0, size, size);
    } else {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
      ctx.lineWidth = 1;
      for (let i = 1; i < 10; i += 1) {
        const pos = (size / 10) * i;
        ctx.beginPath();
        ctx.moveTo(pos, 0);
        ctx.lineTo(pos, size);
        ctx.moveTo(0, pos);
        ctx.lineTo(size, pos);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(154, 147, 133, 0.7)';
      ctx.font = '500 22px Onest, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Мини-карта не загрузилась · показаны только координаты', size / 2, size - 22);
      ctx.textAlign = 'start';
    }

    for (const mark of marks) {
      const x = mark.left * size;
      const y = mark.top * size;
      const color = TEAM_COLORS[mark.team] ?? TEAM_COLORS[0];
      const radius = mark.type === 'objective' ? 9 : 15;
      const destroyed = mark.destroyedAt != null && time >= mark.destroyedAt;
      ctx.save();
      ctx.globalAlpha = destroyed ? 0.35 : 1;
      drawDiamond(ctx, x, y, radius);
      ctx.fillStyle = `${color}66`;
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.lineWidth = mark.type === 'objective' ? 2 : 3;
      ctx.stroke();
      if (mark.type !== 'objective' && !destroyed) {
        ctx.beginPath();
        ctx.arc(x, y, radius * 1.9, 0, Math.PI * 2);
        ctx.strokeStyle = `${color}55`;
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      ctx.restore();
      if (destroyed) {
        ctx.strokeStyle = 'rgba(224, 101, 70, 0.95)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(x - radius * 0.55, y - radius * 0.55);
        ctx.lineTo(x + radius * 0.55, y + radius * 0.55);
        ctx.moveTo(x + radius * 0.55, y - radius * 0.55);
        ctx.lineTo(x - radius * 0.55, y + radius * 0.55);
        ctx.stroke();
      }
    }

    const trackBySlot = new Map(tracks.map((track) => [track.playerSlot, track]));
    for (const kill of kills) {
      if (kill.time > time || time - kill.time > 20) continue;
      const track = trackBySlot.get(kill.victimSlot);
      if (!track) continue;
      let point = sampleReplayTrack(track, kill.time);
      for (let back = 1; !point && back <= 4; back += 1) {
        point = sampleReplayTrack(track, kill.time - back);
      }
      if (!point) continue;
      const alpha = 1 - (time - kill.time) / 20;
      const x = point.left * size;
      const y = point.top * size;
      ctx.strokeStyle = `rgba(236, 94, 94, ${alpha.toFixed(3)})`;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(x - 13, y - 13);
      ctx.lineTo(x + 13, y + 13);
      ctx.moveTo(x + 13, y - 13);
      ctx.lineTo(x - 13, y + 13);
      ctx.stroke();
    }

    const sortedTracks = [...tracks].sort((a, b) => {
      const aSubject = a.accountId === subjectId ? 1 : 0;
      const bSubject = b.accountId === subjectId ? 1 : 0;
      return aSubject - bSubject;
    });

    for (const track of sortedTracks) {
      const point = sampleReplayTrack(track, time);
      if (!point) continue;
      drawHeroMarker(ctx, track, point.left * size, point.top * size, track.accountId === subjectId);
    }

    function drawHeroMarker(
      c: CanvasRenderingContext2D,
      track: ReplayTrack,
      x: number,
      y: number,
      isSubject: boolean,
    ) {
      const hero = heroMap.get(track.heroId);
      const color = TEAM_COLORS[track.team] ?? TEAM_COLORS[0];
      const radius = isSubject ? 26 : 21;
      const icon = iconsRef.current.get(track.heroId);

      c.save();
      c.shadowColor = 'rgba(0, 0, 0, 0.65)';
      c.shadowBlur = 12;
      c.shadowOffsetY = 3;
      drawRoundedCircle(c, x, y, radius + 4);
      c.fillStyle = '#0b0b0e';
      c.fill();
      c.restore();

      if (icon) {
        c.save();
        drawRoundedCircle(c, x, y, radius);
        c.clip();
        c.drawImage(icon, x - radius, y - radius, radius * 2, radius * 2);
        c.restore();
      } else {
        drawRoundedCircle(c, x, y, radius);
        c.fillStyle = `${color}cc`;
        c.fill();
        c.fillStyle = '#0b0b0e';
        c.font = `800 ${Math.round(radius * 0.95)}px Unbounded, sans-serif`;
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText((hero?.name ?? '?').slice(0, 1), x, y + 1);
        c.textAlign = 'start';
        c.textBaseline = 'alphabetic';
      }

      drawRoundedCircle(c, x, y, radius);
      c.strokeStyle = isSubject ? '#f6f1e7' : color;
      c.lineWidth = isSubject ? 5 : 4;
      c.stroke();
    }
  }, [heroMap, kills, marks, subjectId, tracks]);

  useEffect(() => {
    draw();
  }, [draw, bgVersion, iconVersion, timeUi]);

  useEffect(() => {
    if (!playing) {
      draw();
      return;
    }
    let raf = 0;
    let previous = performance.now();
    const step = (now: number) => {
      const delta = Math.min(0.15, (now - previous) / 1000);
      previous = now;
      let next = timeRef.current + delta * speedRef.current;
      if (next >= duration) {
        next = duration;
        timeRef.current = next;
        lastUiTickRef.current = Math.floor(next * 4);
        setTimeUi(next);
        setPlaying(false);
        draw();
        return;
      }
      timeRef.current = next;
      const uiTick = Math.floor(next * 4);
      if (uiTick !== lastUiTickRef.current) {
        lastUiTickRef.current = uiTick;
        setTimeUi(next);
      }
      draw();
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [playing, draw, duration]);

  const seek = (next: number) => {
    const clamped = Math.max(0, Math.min(duration, next));
    timeRef.current = clamped;
    lastUiTickRef.current = Math.floor(clamped * 4);
    setTimeUi(clamped);
    draw();
  };

  const togglePlay = () => {
    if (!playing && timeRef.current >= duration) {
      seek(0);
    }
    setPlaying((value) => !value);
  };

  const nameOf = (accountId: number) => profileDisplayName(profiles.get(accountId), accountId);
  const slotToPlayer = useMemo(
    () => new Map(info.players.map((player) => [player.player_slot, player])),
    [info.players],
  );

  const heroNameOf = (player: MatchPlayer) => heroMap.get(player.hero_id)?.name ?? `Герой #${player.hero_id}`;

  if (!hasPaths) {
    return (
      <section className="panel replay-panel">
        <h2 className="replay-panel__title">2D-реплей по мини-карте</h2>
        <p className="replay-note">
          В метаданных этого матча нет координат игроков — Deadlock API не сохранил пути для этой игры.
        </p>
      </section>
    );
  }

  if (mapError) {
    return (
      <section className="panel replay-panel">
        <h2 className="replay-panel__title">2D-реплей по мини-карте</h2>
        <p className="replay-note">Не удалось загрузить карту и позиции объективов из Deadlock API. Обновите страницу позже.</p>
      </section>
    );
  }

  const filterTabs: { id: EventFilter; label: string; count: number }[] = [
    { id: 'all', label: 'Все', count: timeline.length },
    { id: 'kills', label: 'Убийства', count: kills.length },
    { id: 'fights', label: 'Драки', count: fights.length },
    { id: 'objectives', label: 'Объективы', count: objectives.length },
  ];

  const renderActor = (slot: number) => {
    const player = slotToPlayer.get(slot);
    if (!player) return null;
    return (
      <span className="replay-actor">
        <HeroMini hero={heroMap.get(player.hero_id)} team={player.team} />
        <span className="replay-actor__text">
          <strong>{heroNameOf(player)}</strong>
          <small>{nameOf(player.account_id)}</small>
        </span>
      </span>
    );
  };

  return (
    <section className="panel replay-panel">
      <header className="replay-head">
        <div>
          <p className="panel__eyebrow">Новый взгляд на матч</p>
          <h2 className="replay-panel__title">2D-реплей по мини-карте</h2>
        </div>
        <p className="replay-head__hint">
          Точки — позиции героев раз в секунду. Крестики — недавние смерти. Алмазы — башни и базы; перечёркнутые уже
          разрушены к этому моменту.
        </p>
      </header>

      <div className="replay-layout">
        <div className="replay-stage">
          <div className="replay-canvas-wrap">
            <canvas
              ref={canvasRef}
              width={CANVAS_SIZE}
              height={CANVAS_SIZE}
              className="replay-canvas"
              aria-label={`2D-реплей матча ${info.match_id} на мини-карте`}
            />
            {!mapMeta && <span className="replay-loading">Загружаем карту…</span>}
          </div>

          <div className="replay-controls">
            <button type="button" className="replay-play" onClick={togglePlay} aria-label={playing ? 'Пауза' : 'Воспроизвести'}>
              {playing ? <Pause size={18} aria-hidden /> : <Play size={18} aria-hidden />}
            </button>
            <span className="replay-time">
              {fmtDuration(Math.floor(timeUi))} <small>/ {fmtDuration(duration)}</small>
            </span>
            <input
              type="range"
              className="replay-slider"
              min={0}
              max={duration}
              step={0.5}
              value={Math.min(duration, timeUi)}
              onChange={(event) => seek(Number(event.target.value))}
              aria-label="Время реплея"
            />
            <div className="replay-speeds" role="group" aria-label="Скорость воспроизведения">
              {[1, 2, 4, 8].map((value) => (
                <button
                  key={value}
                  type="button"
                  className={`replay-speed ${speed === value ? 'is-active' : ''}`}
                  onClick={() => setSpeed(value)}
                  aria-pressed={speed === value}
                >
                  ×{value}
                </button>
              ))}
            </div>
          </div>
        </div>

        <aside className="replay-side">
          <div className="replay-teams">
            {[0, 1].map((team) => (
              <div className={`replay-team replay-team--${team}`} key={team}>
                <h3 className={`team-name team-name--${team === 0 ? 'gold' : 'blue'}`}>{TEAM_NAMES[team]}</h3>
                <ul>
                  {info.players
                    .filter((player) => player.team === team)
                    .sort((a, b) => b.net_worth - a.net_worth)
                    .map((player) => {
                      const snapshot = statSnapshotAt(player, timeUi);
                      const hero = heroMap.get(player.hero_id);
                      const isSubject = player.account_id === subjectId;
                      return (
                        <li key={player.account_id} className={isSubject ? 'is-subject' : ''}>
                          <span className="replay-team__hero">
                            {heroImage(hero, 'icon') ? (
                              <img src={heroImage(hero, 'icon')} alt="" loading="lazy" referrerPolicy="no-referrer" />
                            ) : (
                              <i>{(hero?.name ?? '?').slice(0, 1)}</i>
                            )}
                          </span>
                          <span className="replay-team__name">
                            <strong>{nameOf(player.account_id)}</strong>
                            <small>{hero?.name ?? `Герой #${player.hero_id}`}</small>
                          </span>
                          <span className="replay-team__stats">
                            <strong>{snapshot ? fmtCompact(snapshot.net_worth) : '—'}</strong>
                            <small>
                              {snapshot ? `${snapshot.kills}/${snapshot.deaths}/${snapshot.assists}` : '—'}
                            </small>
                          </span>
                        </li>
                      );
                    })}
                </ul>
              </div>
            ))}
          </div>

          <div className="replay-events">
            <div className="replay-events__head">
              <h3>События</h3>
              <small>клик — перемотка</small>
            </div>
            <div className="replay-event-tabs" role="tablist" aria-label="Фильтр событий">
              {filterTabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={eventFilter === tab.id}
                  className={`replay-event-tab ${eventFilter === tab.id ? 'is-active' : ''}`}
                  onClick={() => setEventFilter(tab.id)}
                >
                  {tab.label} <i>{tab.count}</i>
                </button>
              ))}
            </div>
            {eventFilter === 'fights' && (
              <p className="replay-events__hint">
                Пары врагов, которые обменивались уроном по героям за 3-минутный отрезок (по damage_matrix).
              </p>
            )}
            {visibleTimeline.length ? (
              <ul>
                {visibleTimeline.map((item) => {
                  if (item.kind === 'kill') {
                    const { kill } = item;
                    const killer = kill.killerSlot != null ? slotToPlayer.get(kill.killerSlot) : undefined;
                    const victim = slotToPlayer.get(kill.victimSlot);
                    const near = Math.abs(kill.time - timeUi) <= 3;
                    return (
                      <li key={item.key}>
                        <button
                          type="button"
                          className={`replay-event replay-event--kill ${near ? 'is-near' : ''}`}
                          onClick={() => {
                            setPlaying(false);
                            seek(kill.time);
                          }}
                        >
                          <span className="replay-event__head">
                            <span className="replay-event__time">{fmtDuration(kill.time)}</span>
                            <span className="replay-event__badge replay-event__badge--kill">Убийство</span>
                          </span>
                          <span className="replay-event__actors">
                            {killer && renderActor(killer.player_slot)}
                            <span className="replay-event__verb">{killer ? 'убил' : 'погиб'}</span>
                            {victim && renderActor(victim.player_slot)}
                          </span>
                        </button>
                      </li>
                    );
                  }
                  if (item.kind === 'fight') {
                    const { fight } = item;
                    const near = timeUi >= fight.startS && timeUi <= fight.endS;
                    return (
                      <li key={item.key}>
                        <button
                          type="button"
                          className={`replay-event replay-event--fight ${near ? 'is-near' : ''}`}
                          onClick={() => {
                            setPlaying(false);
                            seek(fight.startS);
                          }}
                        >
                          <span className="replay-event__head">
                            <span className="replay-event__time">
                              {fmtDuration(fight.startS)}–{fmtDuration(fight.endS)}
                            </span>
                            <span className="replay-event__badge replay-event__badge--fight">Драка</span>
                          </span>
                          <span className="replay-event__actors">
                            {renderActor(fight.slotA)}
                            <span className="replay-event__verb">⇄</span>
                            {renderActor(fight.slotB)}
                          </span>
                          <span className="replay-event__numbers">
                            урон {fmtInt(fight.damageAtoB)} ↔ {fmtInt(fight.damageBtoA)} · всего {fmtInt(fight.totalDamage)}
                            {fight.kills > 0 ? ` · убийств: ${fight.kills}` : ''}
                          </span>
                        </button>
                      </li>
                    );
                  }
                  const { objective } = item;
                  const near = Math.abs(objective.time - timeUi) <= 3;
                  return (
                    <li key={item.key}>
                      <button
                        type="button"
                        className={`replay-event replay-event--objective ${near ? 'is-near' : ''}`}
                        onClick={() => {
                          setPlaying(false);
                          seek(objective.time);
                        }}
                      >
                        <span className="replay-event__head">
                          <span className="replay-event__time">{fmtDuration(objective.time)}</span>
                          <span className="replay-event__badge replay-event__badge--objective">Объектив</span>
                        </span>
                        <span className="replay-event__objective">
                          <i className={`replay-mark-dot replay-mark-dot--${objective.team}`} aria-hidden />
                          <span>
                            {objectiveLabel(objective)} ·{' '}
                            <em className={`replay-team-ref replay-team-ref--${objective.team}`}>
                              {TEAM_NAMES[objective.team]}
                            </em>
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="replay-note">
                {eventFilter === 'fights'
                  ? 'В метаданных нет обмена уроном между врагами для этого матча.'
                  : 'В выбранной категории событий нет.'}
              </p>
            )}
          </div>
        </aside>
      </div>

      <p className="replay-note replay-note--legend">
        <i className="replay-dot replay-dot--0" /> {TEAM_NAMES[0]} <i className="replay-dot replay-dot--1" /> {TEAM_NAMES[1]} · координаты
        округлены до 1 секунды, без направления взгляда и снарядов
      </p>
    </section>
  );
}
