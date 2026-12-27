import { describe, expect, it } from 'vitest';
import type { MatchInfo, MatchPath, MatchPlayer, MatchStatSnapshot } from '../types';
import {
  buildReplayMarks,
  buildReplayTracks,
  collectObjectiveEvents,
  collectReplayFights,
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
  it('ставит метку в центр маркера, а не в его левый верхний угол', () => {
    const marks = buildReplayMarks({
      team0_core: { left_relative: 0.2905, top_relative: 0.92 },
      team1_tier2_3: { left_relative: 0.5, top_relative: 0.3 },
      unknown: { left_relative: 0, top_relative: 0 },
    });
    expect(marks).toHaveLength(2);
    expect(marks[0]).toMatchObject({ key: 'team0_core', type: 'core', team: 0 });
    expect(marks[0].left).toBeCloseTo(0.4405);
    expect(marks[0].top).toBeCloseTo(0.96);
    expect(marks[1]).toMatchObject({ key: 'team1_tier2_3', type: 'objective', team: 1 });
    expect(marks[1].left).toBeCloseTo(0.55);
    expect(marks[1].top).toBeCloseTo(0.35);
  });

  it('привязывает время разрушения объектива к метке', () => {
    const marks = buildReplayMarks(
      {
        team0_core: { left_relative: 0.2905, top_relative: 0.92 },
        team1_tier2_3: { left_relative: 0.5, top_relative: 0.3 },
      },
      [
        { team: 0, team_objective_id: 0, destroyed_time_s: 1800 },
        { team: 1, team_objective_id: 7, destroyed_time_s: 500 },
        { team: 1, team_objective_id: 14, destroyed_time_s: 900 },
      ],
    );
    expect(marks.find((mark) => mark.key === 'team0_core')?.destroyedAt).toBe(1800);
    expect(marks.find((mark) => mark.key === 'team1_tier2_3')?.destroyedAt).toBe(500);
  });
});

describe('collectObjectiveEvents', () => {
  it('расшифровывает id объективов, отбрасывает неразрушенные и сортирует по времени', () => {
    const events = collectObjectiveEvents({
      duration_s: 2000,
      players: [],
      objectives: [
        { team: 0, team_objective_id: 0, destroyed_time_s: 2018 },
        { team: 1, team_objective_id: 7, destroyed_time_s: 500 },
        { team: 0, team_objective_id: 14, destroyed_time_s: 1381 },
        { team: 1, team_objective_id: 12, destroyed_time_s: 0 },
        { team: 1, team_objective_id: 15, destroyed_time_s: 1600 },
      ],
      mid_boss: [{ team_claimed: 1, destroyed_time_s: 1200 }],
    } as unknown as MatchInfo);
    expect(events.map((event) => [event.time, event.team, event.kind, event.lane, event.key])).toEqual([
      [500, 1, 'tier2', 3, 'team1_tier2_3'],
      [1200, 1, 'midBoss', null, null],
      [1381, 0, 'baseGuardian', 3, null],
      [1600, 1, 'baseGuardian', 4, null],
      [2018, 0, 'core', null, 'team0_core'],
    ]);
  });
});

describe('collectReplayFights', () => {
  it('считает обмен уроном между врагами по 3-минутным окнам с выравниванием массивов вправо', () => {
    const slot1 = player({ account_id: 10, player_slot: 1, team: 0 });
    const slot2 = player({ account_id: 20, player_slot: 2, team: 1 });
    const matrix = {
      sample_time_s: [60, 120, 180],
      source_details: {
        stat_type: [0, 0, 3],
        source_name: ['Ability', 'Bullet', 'Healing'],
      },
      damage_dealers: [
        {
          dealer_player_slot: 1,
          damage_sources: [
            { source_details_index: 0, damage_to_players: [{ target_player_slot: 2, damage: [100, 300] }] },
            { source_details_index: 2, damage_to_players: [{ target_player_slot: 2, damage: [999, 999] }] },
          ],
        },
        {
          dealer_player_slot: 2,
          damage_sources: [
            { source_details_index: 1, damage_to_players: [{ target_player_slot: 1, damage: [50, 400] }] },
          ],
        },
      ],
    };
    const fights = collectReplayFights(
      {
        players: [slot1, slot2],
        damage_matrix: matrix,
      } as unknown as MatchInfo,
      [{ time: 90, killerSlot: 1, victimSlot: 2 }],
    );
    expect(fights).toEqual([
      {
        startS: 60,
        endS: 120,
        slotA: 1,
        slotB: 2,
        damageAtoB: 100,
        damageBtoA: 50,
        totalDamage: 150,
        kills: 1,
      },
      {
        startS: 120,
        endS: 180,
        slotA: 1,
        slotB: 2,
        damageAtoB: 200,
        damageBtoA: 350,
        totalDamage: 550,
        kills: 0,
      },
    ]);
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
