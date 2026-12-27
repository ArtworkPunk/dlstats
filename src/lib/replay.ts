import type { MatchInfo, MatchPath, MatchPlayer, MatchStatSnapshot } from '../types';

export interface ReplayPoint {
  left: number;
  top: number;
  health: number;
}

export interface ReplayTrack {
  playerSlot: number;
  accountId: number;
  team: number;
  heroId: number;
  intervalS: number;
  points: (ReplayPoint | null)[];
}

export interface ReplayKill {
  time: number;
  victimSlot: number;
  killerSlot: number | null;
}

export interface ReplayMark {
  type: 'objective' | 'core' | 'titan';
  key: string;
  team: number;
  left: number;
  top: number;
  destroyedAt: number | null;
}

export type ReplayObjectiveKind =
  | 'tier1'
  | 'tier2'
  | 'titan'
  | 'core'
  | 'shrine'
  | 'baseGuardian'
  | 'midBoss';

export interface ReplayObjectiveEvent {
  time: number;
  team: number;
  kind: ReplayObjectiveKind;
  lane: number | null;
  key: string | null;
}

export interface ReplayFightEvent {
  startS: number;
  endS: number;
  slotA: number;
  slotB: number;
  damageAtoB: number;
  damageBtoA: number;
  totalDamage: number;
  kills: number;
}

function classifyObjectiveId(id: number): { kind: ReplayObjectiveKind; lane: number | null; suffix: string | null } | null {
  if (id === 0) return { kind: 'core', lane: null, suffix: 'core' };
  if (id >= 1 && id <= 4) return { kind: 'tier1', lane: id, suffix: `tier1_${id}` };
  if (id >= 5 && id <= 8) return { kind: 'tier2', lane: id - 4, suffix: `tier2_${id - 4}` };
  if (id === 9) return { kind: 'titan', lane: null, suffix: 'titan' };
  if (id === 10 || id === 11) return { kind: 'shrine', lane: id - 9, suffix: null };
  if (id >= 12 && id <= 15) return { kind: 'baseGuardian', lane: id - 11, suffix: null };
  return null;
}

export function worldToMap(x: number, y: number, radius: number): { left: number; top: number } {
  const size = Math.max(1, radius * 2);
  return {
    left: (x + radius) / size,
    top: (radius - y) / size,
  };
}

export function buildReplayTracks(info: MatchInfo, radius: number): ReplayTrack[] {
  const paths = info.match_paths?.paths ?? [];
  const intervalS = info.match_paths?.interval_s || 1;
  const xRes = info.match_paths?.x_resolution || 1;
  const yRes = info.match_paths?.y_resolution || 1;
  const playersBySlot = new Map(info.players.map((player) => [player.player_slot, player]));

  return paths
    .map((path: MatchPath): ReplayTrack | null => {
      const player = playersBySlot.get(path.player_slot);
      if (!player) return null;
      const points = path.x_pos.map((rawX, index) => {
        const health = path.health?.[index] ?? 0;
        if (health <= 0) return null;
        const worldX = path.x_min + (rawX / xRes) * (path.x_max - path.x_min);
        const worldY = path.y_min + ((path.y_pos[index] ?? 0) / yRes) * (path.y_max - path.y_min);
        const point = worldToMap(worldX, worldY, radius);
        return { ...point, health };
      });
      return {
        playerSlot: path.player_slot,
        accountId: player.account_id,
        team: player.team,
        heroId: player.hero_id,
        intervalS,
        points,
      };
    })
    .filter((track): track is ReplayTrack => track !== null);
}

export function sampleReplayTrack(track: ReplayTrack, timeS: number): ReplayPoint | null {
  const raw = timeS / track.intervalS;
  const index = Math.floor(raw);
  if (index < 0 || index >= track.points.length) return null;
  const current = track.points[index];
  if (!current) return null;
  const next = track.points[index + 1];
  if (!next) return current;
  const frac = Math.max(0, Math.min(1, raw - index));
  return {
    left: current.left + (next.left - current.left) * frac,
    top: current.top + (next.top - current.top) * frac,
    health: current.health,
  };
}

export function collectReplayKills(players: MatchPlayer[]): ReplayKill[] {
  const bySlot = new Map(players.map((player) => [player.player_slot, player]));
  const kills: ReplayKill[] = [];
  for (const victim of players) {
    for (const death of victim.death_details ?? []) {
      if (!Number.isFinite(death.game_time_s)) continue;
      const killerSlot =
        death.killer_player_slot != null && bySlot.has(death.killer_player_slot)
          ? death.killer_player_slot
          : null;
      kills.push({ time: death.game_time_s, victimSlot: victim.player_slot, killerSlot });
    }
  }
  return kills.sort((a, b) => a.time - b.time);
}

export function buildReplayMarks(
  positions: Record<string, { left_relative: number; top_relative: number }>,
  objectives?: MatchInfo['objectives'],
): ReplayMark[] {
  const destroyedAt = new Map<string, number>();
  for (const objective of objectives ?? []) {
    const info = classifyObjectiveId(objective.team_objective_id);
    if (!info?.suffix || !(objective.destroyed_time_s > 0)) continue;
    destroyedAt.set(`team${objective.team}_${info.suffix}`, objective.destroyed_time_s);
  }

  return Object.entries(positions)
    .map(([key, pos]): ReplayMark | null => {
      const match = /^team(\d+)_(core|titan|tier1|tier2)/.exec(key);
      if (!match) return null;
      const isCore = match[2] === 'core';
      const type = isCore ? 'core' : match[2] === 'titan' ? 'titan' : 'objective';
      return {
        type,
        key,
        team: Number(match[1]),
        // API отдаёт левый верхний угол маркера (Core 30%×8%, Icon 10%×10%), а не его центр.
        left: pos.left_relative + (isCore ? 0.15 : 0.05),
        top: pos.top_relative + (isCore ? 0.04 : 0.05),
        destroyedAt: destroyedAt.get(key) ?? null,
      };
    })
    .filter((mark): mark is ReplayMark => mark !== null);
}

export function collectObjectiveEvents(info: MatchInfo): ReplayObjectiveEvent[] {
  const events: ReplayObjectiveEvent[] = [];
  for (const objective of info.objectives ?? []) {
    if (objective.team !== 0 && objective.team !== 1) continue;
    const classified = classifyObjectiveId(objective.team_objective_id);
    if (!classified || !(objective.destroyed_time_s > 0)) continue;
    events.push({
      time: objective.destroyed_time_s,
      team: objective.team,
      kind: classified.kind,
      lane: classified.lane,
      key: classified.suffix ? `team${objective.team}_${classified.suffix}` : null,
    });
  }
  for (const boss of info.mid_boss ?? []) {
    if (!(boss.destroyed_time_s && boss.destroyed_time_s > 0)) continue;
    if (boss.team_claimed !== 0 && boss.team_claimed !== 1) continue;
    events.push({
      time: boss.destroyed_time_s,
      team: boss.team_claimed,
      kind: 'midBoss',
      lane: null,
      key: null,
    });
  }
  return events.sort((a, b) => a.time - b.time);
}

const DAMAGE_GROUP_NAMES = new Set(['Bullet', 'Ability', 'Melee', 'Misc', 'UnknownAbility']);

export function collectReplayFights(
  info: MatchInfo,
  kills: ReplayKill[] = collectReplayKills(info.players),
  maxPerWindow = 3,
  minTotalDamage = 100,
): ReplayFightEvent[] {
  const matrix = info.damage_matrix;
  const times = matrix?.sample_time_s ?? [];
  const totalSamples = times.length;
  if (!matrix || !totalSamples) return [];

  const playersBySlot = new Map(info.players.map((player) => [player.player_slot, player]));
  const windows = Array.from({ length: totalSamples }, () => new Map<string, {
    slotA: number;
    slotB: number;
    aToB: number;
    bToA: number;
  }>());

  for (const dealer of matrix.damage_dealers ?? []) {
    const from = playersBySlot.get(dealer.dealer_player_slot);
    if (!from) continue;
    for (const source of dealer.damage_sources ?? []) {
      const idx = source.source_details_index;
      if (matrix.source_details?.stat_type?.[idx] !== 0) continue;
      if (!DAMAGE_GROUP_NAMES.has(matrix.source_details?.source_name?.[idx] ?? '')) continue;
      for (const target of source.damage_to_players ?? []) {
        const to = playersBySlot.get(target.target_player_slot);
        if (!to || to.team === from.team) continue;
        const values = target.damage ?? [];
        if (!values.length) continue;
        const offset = totalSamples - values.length;
        const valueAt = (index: number) => (index < offset ? 0 : values[index - offset] ?? 0);
        const slotA = Math.min(from.player_slot, to.player_slot);
        const slotB = Math.max(from.player_slot, to.player_slot);
        const key = `${slotA}|${slotB}`;
        for (let w = 0; w < totalSamples; w += 1) {
          const delta = valueAt(w) - (w === 0 ? 0 : valueAt(w - 1));
          if (delta <= 0) continue;
          let pair = windows[w].get(key);
          if (!pair) {
            pair = { slotA, slotB, aToB: 0, bToA: 0 };
            windows[w].set(key, pair);
          }
          if (from.player_slot === slotA) pair.aToB += delta;
          else pair.bToA += delta;
        }
      }
    }
  }

  const result: ReplayFightEvent[] = [];
  for (let w = 0; w < totalSamples; w += 1) {
    const startS = w === 0 ? 0 : times[w - 1];
    const endS = times[w];
    const leaders = [...windows[w].values()]
      .filter((pair) => pair.aToB > 0 && pair.bToA > 0 && pair.aToB + pair.bToA >= minTotalDamage)
      .sort((a, b) => b.aToB + b.bToA - (a.aToB + a.bToA))
      .slice(0, maxPerWindow);
    for (const pair of leaders) {
      const pairKills = kills.filter(
        (kill) =>
          kill.time >= startS &&
          kill.time <= endS &&
          ((kill.killerSlot === pair.slotA && kill.victimSlot === pair.slotB) ||
            (kill.killerSlot === pair.slotB && kill.victimSlot === pair.slotA)),
      ).length;
      result.push({
        startS,
        endS,
        slotA: pair.slotA,
        slotB: pair.slotB,
        damageAtoB: Math.round(pair.aToB),
        damageBtoA: Math.round(pair.bToA),
        totalDamage: Math.round(pair.aToB + pair.bToA),
        kills: pairKills,
      });
    }
  }
  return result;
}

export function statSnapshotAt(player: MatchPlayer, timeS: number): MatchStatSnapshot | null {
  const stats = player.stats ?? [];
  if (!stats.length) return null;
  let found = stats[0];
  for (const stat of stats) {
    if (stat.time_stamp_s > timeS) break;
    found = stat;
  }
  return found;
}
