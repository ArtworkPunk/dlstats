import { describe, expect, it } from 'vitest';
import type { MatchInfo, MatchPath, MatchPlayer, MatchStatSnapshot } from '../types';
import {
  buildReplayMarks,
  buildReplayTracks,
  collectReplayKills,
  sampleReplayTrack,
  statSnapshotAt,
  worldToMap,
} from './replay';

function player(overrides: Partial<MatchPlayer> = {}): MatchPlayer {
  return {
    account_id: 1,
    player_slot: 0,
    team: 0,
    hero_id: 7,
    items: [],
    stats: [],
    ...overrides,
  } as MatchPlayer;
}

function path(overrides: Partial<MatchPath> = {}): MatchPath {
  return {
    player_slot: 0,
    x_min: -100,
    y_min: -100,
    x_max: 100,
    y_max: 100,
    x_pos: [0, 50, 100],
    y_pos: [50, 100, 0],
    health: [100, 100, 0],
    ...overrides,
  };
}

function info(matchPaths: MatchPath[]): MatchInfo {
  return {
    players: [player()],
    match_paths: {
      interval_s: 1,
      x_resolution: 100,
      y_resolution: 100,
      paths: matchPaths,
    },
  } as unknown as MatchInfo;
}

describe('worldToMap', () => {
  it('переводит мир в относительные координаты карты с переворотом Y', () => {
    expect(worldToMap(0, 0, 100)).toEqual({ left: 0.5, top: 0.5 });
    expect(worldToMap(100, -100, 100)).toEqual({ left: 1, top: 1 });
    expect(worldToMap(-100, 100, 100)).toEqual({ left: 0, top: 0 });
  });
});

describe('buildReplayTracks и sampleReplayTrack', () => {
  it('строит трек и скрывает мёртвые сэмплы', () => {
    const tracks = buildReplayTracks(info([path()]), 100);
    expect(tracks).toHaveLength(1);
    const track = tracks[0];
    // x_pos=0 при x_min=-100,x_max=100 => мир -100..-100? нет: 0/100*200-100 = -100; y=50/100*200-100=0
    expect(track.points[0]).toEqual({ left: 0, top: 0.5, health: 100 });
    expect(track.points[2]).toBeNull();
  });

  it('интерполирует позицию между секундами', () => {
    const track = buildReplayTracks(info([path()]), 100)[0];
    const mid = sampleReplayTrack(track, 0.5);
    // первая точка: world (-100, 0) => left 0, top 0.5; вторая: world (0, 100) => left 0.5, top 0
    expect(mid?.left).toBeCloseTo(0.25);
    expect(mid?.top).toBeCloseTo(0.25);
    expect(sampleReplayTrack(track, 5)).toBeNull();
  });

  it('пропускает пути без игрока', () => {
    const tracks = buildReplayTracks(info([path({ player_slot: 9 })]), 100);
    expect(tracks).toHaveLength(0);
  });
});

describe('collectReplayKills', () => {
  it('собирает смерти по времени и находит убийцу по слоту', () => {
    const killer = player({ account_id: 2, player_slot: 1 });
    const victim = player({
      player_slot: 0,
      death_details: [
        { game_time_s: 30, killer_player_slot: 1 },
        { game_time_s: 10, killer_player_slot: 99 },
      ],
    });
    const kills = collectReplayKills([killer, victim]);
    expect(kills.map((kill) => [kill.time, kill.killerSlot])).toEqual([
      [10, null],
      [30, 1],
    ]);
  });
});

describe('buildReplayMarks', () => {
  it('размечает типы объективов и команду', () => {
    const marks = buildReplayMarks({
      team0_core: { left_relative: 0.2, top_relative: 0.9 },
      team1_tier2_3: { left_relative: 0.5, top_relative: 0.3 },
      unknown: { left_relative: 0, top_relative: 0 },
    });
    expect(marks).toHaveLength(2);
    expect(marks[0]).toMatchObject({ key: 'team0_core', type: 'core', team: 0 });
    expect(marks[1]).toMatchObject({ key: 'team1_tier2_3', type: 'objective', team: 1 });
  });
});

describe('statSnapshotAt', () => {
  it('берёт последний снимок не позже времени', () => {
    const snap = (time_stamp_s: number) => ({ time_stamp_s }) as MatchStatSnapshot;
    const p = player({ stats: [snap(0), snap(60), snap(120)] });
    expect(statSnapshotAt(p, 90)?.time_stamp_s).toBe(60);
    expect(statSnapshotAt(p, 0)?.time_stamp_s).toBe(0);
    expect(statSnapshotAt(player(), 10)).toBeNull();
  });
});
