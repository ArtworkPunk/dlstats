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
): ReplayMark[] {
  return Object.entries(positions)
    .map(([key, pos]): ReplayMark | null => {
      const match = /^team(\d+)_(core|titan|tier1|tier2)/.exec(key);
      if (!match) return null;
      const type = match[2] === 'core' ? 'core' : match[2] === 'titan' ? 'titan' : 'objective';
      return {
        type,
        key,
        team: Number(match[1]),
        left: pos.left_relative,
        top: pos.top_relative,
      };
    })
    .filter((mark): mark is ReplayMark => mark !== null);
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
