export interface SteamFriend {
  account_id: number;
  friend_since: string;
}

export interface SteamProfile {
  account_id: number;
  personaname: string;
  profileurl: string;
  avatar: string;
  avatarmedium: string;
  avatarfull: string;
  realname: string | null;
  countrycode: string | null;
  last_updated: string;
  friends?: SteamFriend[];
  matches_played_last_30d: number;
  last_team_avg_badge: number | null;
}

export interface PlayerMatch {
  account_id: number;
  match_id: number;
  hero_id: number;
  hero_level: number;
  start_time: number;
  game_mode: number;
  match_mode: number;
  player_team: number;
  player_kills: number;
  player_deaths: number;
  player_assists: number;
  denies: number;
  net_worth: number;
  last_hits: number;
  abandoned_time_s: number | null;
  match_duration_s: number;
  match_result: number;
  objectives_mask_team0: number;
  objectives_mask_team1: number;
  brawl_score_team0: number | null;
  brawl_score_team1: number | null;
  brawl_avg_round_time_s: number | null;
  player_match_outcome: number;
  ranked_display_badge: number | null;
  ranked_delta: number | null;
  ranked_calibration_match: number | null;
  ranked_used_demotion_protection: boolean | null;
  low_pri_pool: boolean | null;
}

export interface LastRankedMatch {
  match_id: number;
  start_time: number;
  player_rank_initial_display_rank: number;
  player_rank_initial_flat_progress: number;
  player_rank_final_flat_progress: number;
  player_rank_desired_progress_change: number;
  player_rank_initial_calibration_games: number;
  player_rank_initial_demotion_protection_games: number;
  player_rank_consumed_demotion_protection: boolean;
  player_rank_initial_win_streak: number;
  rank_interval: number | null;
}

export interface RankResponse {
  badge: number;
  rank: number;
  subrank: number;
  last_match: LastRankedMatch | null;
}

export interface HeroStats {
  account_id: number;
  hero_id: number;
  matches_played: number;
  last_played: number;
  time_played: number;
  wins: number;
  ending_level: number;
  kills: number;
  deaths: number;
  assists: number;
  total_player_damage: number;
  total_player_damage_taken: number;
  total_boss_damage: number;
  total_creep_damage: number;
  total_neutral_damage: number;
  denies_per_match: number;
  kills_per_min: number;
  deaths_per_min: number;
  assists_per_min: number;
  denies_per_min: number;
  networth_per_min: number;
  last_hits_per_min: number;
  damage_per_min: number;
  damage_per_soul: number;
  damage_mitigated_per_min: number;
  damage_taken_per_min: number;
  damage_taken_per_soul: number;
  creeps_per_min: number;
  obj_damage_per_min: number;
  obj_damage_per_soul: number;
  accuracy: number;
  crit_shot_rate: number;
  mvp_rank_counts: number[];
  mvp_rated_matches: number;
  matches: number[];
  permanent_buffs: number;
  permanent_buff_matches: number;
  permanent_buffs_per_min: number | null;
  avg_first_permanent_buff_time_s: number | null;
}

export interface Hero {
  id: number;
  class_name: string;
  name: string;
  description?: { lore?: string; role?: string; playstyle?: string } | null;
  hero_type?: string | null;
  complexity?: number | null;
  tags?: string[];
  player_selectable?: boolean;
  disabled?: boolean;
  in_development?: boolean;
  images: Record<string, string | undefined>;
  items?: Record<string, string>;
  starting_stats?: Record<string, { value?: number; display_stat_name?: string }>;
  scaling_stats?: Record<string, unknown>;
  level_info?: Record<string, unknown>;
}

export interface HeroCounterStat {
  hero_id: number;
  enemy_hero_id: number;
  wins: number;
  matches_played: number;
}

export interface HeroSynergyStat {
  hero_id1: number;
  hero_id2: number;
  wins: number;
  matches_played: number;
}

export interface HeroLeaderboardEntry {
  account_name: string;
  possible_account_ids: number[];
  rank: number;
  top_hero_ids: number[];
}

export interface HeroAssetItem {
  id: number;
  class_name: string;
  type: string;
  name: string;
  image?: string;
  image_webp?: string;
  description?: string | { desc?: string; quip?: string; t1_desc?: string; t2_desc?: string; t3_desc?: string } | null;
  properties?: Record<string, { value?: number | string; label?: string; postfix?: string; postvalue_label?: string; prefix?: string }>;
  weapon_info?: {
    bullet_damage?: number;
    bullets?: number;
    burst_shot_count?: number;
    cycle_time?: number;
    clip_size?: number;
    reload_duration?: number;
  } | null;
}

export interface Rank {
  tier: number;
  name: string;
  color: string;
  images: Record<string, string | undefined>;
}

export interface MateStats {
  mate_id: number;
  wins: number;
  matches_played: number;
  matches: number[];
}

export interface EnemyStats {
  enemy_id: number;
  wins: number;
  matches_played: number;
  matches: number[];
}

export interface RegionHistoryEntry {
  month: number;
  cluster_id: number;
  region: string | null;
  datacenter: string | null;
  matches: number;
}

export interface PlayerRegion {
  account_id: number;
  region: string | null;
  region_month: number | null;
  history: RegionHistoryEntry[];
}

export interface ActiveTeamPlayer {
  account_id: number;
  team: number;
  hero_id: number;
  team_parsed?: string;
  abandoned?: number | null;
}

export interface ActiveTeamStats {
  team: number;
  team_parsed?: string;
  net_worth: number;
  objectives_mask?: number;
  brawl_score?: number;
}

export interface ActiveMatch {
  match_id: number;
  start_time: number | null;
  duration_s: number | null;
  game_mode: number | null;
  game_mode_parsed: string | null;
  match_mode: number | null;
  match_mode_parsed: string | null;
  match_score: number | null;
  net_worth_team_0: number | null;
  net_worth_team_1: number | null;
  objectives_mask_team0?: number | null;
  objectives_mask_team1?: number | null;
  region_mode_parsed: string | null;
  spectators?: number | null;
  open_spectator_slots?: number | null;
  lobby_id?: number | null;
  winning_team?: number | null;
  team_stats?: ActiveTeamStats[];
  players: ActiveTeamPlayer[];
}

export interface LiveUrl {
  match_id: number;
  broadcast_url: string;
  lobby_id?: number | null;
  started_at?: number | null;
  updated_at?: number | null;
}

export interface AnalyticsHeroStats {
  hero_id: number;
  bucket?: number;
  wins: number;
  losses: number;
  matches: number;
  matches_per_bucket: number;
  total_kills: number;
  total_deaths: number;
  total_assists: number;
  total_net_worth: number;
  total_last_hits: number;
  total_denies: number;
  total_player_damage: number;
  total_player_damage_taken: number;
  total_boss_damage: number;
  total_creep_damage: number;
  total_neutral_damage: number;
  total_max_health: number;
  total_shots_hit: number;
  total_shots_missed: number;
  bucket_matches_since_first_day: number;
}

export interface RankDistributionEntry {
  badge: number;
  rank: number;
  subrank: number;
  players: number;
}

export interface ItemMeta {
  n: string;
  i: string;
  t: number;
  s: string;
  c: number;
  d?: string;
  p?: string[];
  a?: number;
  sh?: number;
  cl?: string;
  /** class_name предметов, из которых собирается этот предмет. */
  comp?: string[];
}

export interface ItemStat {
  item_id: number;
  bucket: number;
  wins: number;
  losses: number;
  matches: number;
  players: number;
  avg_buy_time_s: number;
  avg_sell_time_s: number;
  avg_buy_time_relative?: number;
  avg_sell_time_relative?: number;
  sold: number;
}

export interface PatchNote {
  title: string;
  pub_date: string;
  link: string;
  guid?: { text?: string; is_perma_link?: boolean } | string;
  author?: string;
  dc_creator?: string;
  content_encoded?: string;
  /** Полный HTML патча из /v2/patches. */
  content?: string;
  source?: string;
}

export interface ItemCatalog {
  [itemId: string]: ItemMeta;
}

export interface HeroBuildStat {
  hero_id: number;
  hero_build_id: number;
  bucket: number;
  wins: number;
  losses: number;
  matches: number;
  players: number;
  avg_average_badge?: number | null;
}

export interface BuildMod {
  ability_id: number;
  annotation?: string | null;
  sell_priority?: number | null;
  imbue_target_ability_id?: number | null;
}

export interface BuildCategory {
  name: string;
  description?: string | null;
  optional?: boolean | null;
  mods: BuildMod[];
}

export interface HeroBuildDetails {
  mod_categories: BuildCategory[];
  ability_order?: unknown;
}

export interface HeroBuild {
  hero_id: number;
  hero_build_id: number;
  author_account_id: number;
  last_updated_timestamp?: number | null;
  publish_timestamp?: number | null;
  name: string;
  description?: string | null;
  version?: number;
  details: HeroBuildDetails;
}

export interface BuildSearchResult {
  hero_build: HeroBuild;
  num_favorites?: number | null;
  num_weekly_favorites?: number | null;
}

export interface PlayerBundle {
  accountId: number;
  profile: SteamProfile | null;
  history: PlayerMatch[];
  rank: RankResponse | null;
  region: PlayerRegion | null;
  heroStats: HeroStats[];
  mates: MateStats[];
  enemies: EnemyStats[];
  active: ActiveMatch | null;
  failed: string[];
}

/* ---------- Разбор матча ---------- */

export interface MatchItemEvent {
  game_time_s: number;
  item_id: number;
  upgrade_id: number;
  sold_time_s: number;
  flags: number;
  imbued_ability_id: number;
  upgrade_info: number;
}

export interface MatchStatSnapshot {
  time_stamp_s: number;
  net_worth: number;
  kills: number;
  deaths: number;
  assists: number;
  creep_kills: number;
  neutral_kills: number;
  denies: number;
  creep_damage: number;
  player_damage: number;
  neutral_damage: number;
  boss_damage: number;
  player_healing: number;
  self_healing: number;
  player_damage_taken: number;
  max_health: number;
  weapon_power: number;
  tech_power: number;
  shots_hit: number;
  shots_missed: number;
  damage_absorbed: number;
  absorption_provided: number;
  hero_bullets_hit: number;
  hero_bullets_hit_crit: number;
  heal_prevented: number;
}

export interface MatchDeathPos {
  x: number;
  y: number;
  z?: number;
}

export interface MatchDeathDetail {
  game_time_s: number;
  time_to_kill_s?: number;
  killer_player_slot?: number | null;
  death_pos?: MatchDeathPos | null;
  killer_pos?: MatchDeathPos | null;
  death_duration_s?: number;
}

export interface MatchPath {
  player_slot: number;
  x_min: number;
  y_min: number;
  x_max: number;
  y_max: number;
  x_pos: number[];
  y_pos: number[];
  health: number[];
  combat_type?: number[];
  move_type?: number[];
}

export interface MatchPaths {
  version?: number;
  interval_s: number;
  x_resolution: number;
  y_resolution: number;
  paths: MatchPath[];
}

export interface MapMeta {
  radius: number;
  images: Record<string, string | undefined>;
  objective_positions: Record<string, { left_relative: number; top_relative: number }>;
}

export interface MatchPlayer {
  account_id: number;
  player_slot: number;
  death_details?: MatchDeathDetail[] | null;
  items: MatchItemEvent[];
  stats: MatchStatSnapshot[];
  team: number;
  kills: number;
  deaths: number;
  assists: number;
  net_worth: number;
  hero_id: number;
  last_hits: number;
  denies: number;
  ability_points: number;
  assigned_lane: number;
  level: number;
  mvp_rank: number | null;
  player_match_outcome: number;
  abandoned_match_time_s?: number | null;
}

export interface MatchObjective {
  team: number;
  team_objective_id: number;
  destroyed_time_s: number;
  first_damage_time_s?: number | null;
}

export interface MatchMidBoss {
  team_claimed?: number | null;
  destroyed_time_s?: number | null;
}

export interface MatchDamageToPlayer {
  target_player_slot: number;
  damage: number[];
}

export interface MatchDamageSource {
  damage_to_players: MatchDamageToPlayer[];
  source_details_index: number;
}

export interface MatchDamageDealer {
  dealer_player_slot: number;
  damage_sources: MatchDamageSource[];
}

export interface MatchDamageMatrix {
  sample_time_s: number[];
  damage_dealers: MatchDamageDealer[];
  source_details: {
    stat_type: number[];
    source_name: string[];
  };
}

export interface MatchInfo {
  duration_s: number;
  winning_team: number;
  start_time: number;
  match_id: number;
  game_mode: number;
  match_mode: number;
  average_badge_team0: number;
  average_badge_team1: number;
  low_pri_pool: boolean;
  match_paths?: MatchPaths | null;
  objectives?: MatchObjective[] | null;
  mid_boss?: MatchMidBoss[] | null;
  damage_matrix?: MatchDamageMatrix | null;
  players: MatchPlayer[];
}

export interface MatchMetadata {
  match_info: MatchInfo;
  hero_build_ids?: Record<string, number>;
  pregame_hero_ids?: Record<string, number>;
  banned_hero_ids?: number[];
}

/** Игрок из лёгкого bulk-ответа /v1/matches/metadata (без статистики, только предметы). */
export interface MatchSnapshotPlayer {
  account_id: number;
  hero_id: number;
  player_slot?: number;
  team: number | string;
  items: MatchItemEvent[];
}

export interface MatchSnapshot {
  match_id: number;
  start_time: number;
  winning_team: number;
  duration_s: number;
  game_mode?: number;
  match_mode?: number;
  players: MatchSnapshotPlayer[];
}

/* ---------- Прицелы ---------- */

export interface CrosshairSettings {
  themed: boolean;
  pip_gap_static: boolean;
  pip_width: number;
  pip_height: number;
  pip_gap: number;
  pip_opacity: number;
  pip_outline_border: number;
  pip_outline_gap: number;
  pip_outline_opacity: number;
  dot_size: number;
  dot_opacity: number;
  dot_outline_border: number;
  dot_outline_gap: number;
  dot_outline_opacity: number;
  color_r: number;
  color_g: number;
  color_b: number;
  outline_color_r: number;
  outline_color_g: number;
  outline_color_b: number;
}

/* ---------- Аналитика: герои, мета, предметы, перцентили ---------- */

export interface AbilityMaxFirstStats {
  ability_id: number | null;
  wins: number;
  losses: number;
  matches: number;
  players: number;
}

export interface HeroBanStats {
  hero_id: number;
  bucket: number;
  bans: number;
  matches: number;
}

export interface HeroSwapStats {
  hero_id: number;
  bucket: number;
  matches: number;
  swapped_in: number;
  swapped_in_wins: number;
  pregame_picks: number;
  swapped_away: number;
}

export interface AnalyticsGameStats {
  bucket: number;
  total_matches: number;
  total_players: number;
  avg_duration_s: number;
  avg_kills: number;
  avg_deaths: number;
  avg_assists: number;
  avg_kd_ratio: number;
  avg_net_worth: number;
  avg_last_hits: number;
  avg_denies: number;
  avg_player_damage: number;
  avg_player_damage_taken: number;
  avg_boss_damage: number;
  avg_player_healing: number;
  avg_accuracy: number;
  avg_crit_rate: number;
  avg_ending_level: number;
  avg_creep_kills: number;
  avg_neutral_kills: number;
  avg_max_health: number;
  avg_weapon_power: number;
  avg_tech_power: number;
  avg_first_mid_boss_time_s: number;
  avg_first_objective_destroyed_time_s: number;
  mid_boss_kill_rate: number;
  abandon_rate: number;
  team0_wins: number;
  team1_wins: number;
  avg_permanent_buffs: number;
  avg_permanent_buffs_per_min: number;
  avg_first_permanent_buff_time_s: number;
}

export interface HeroScoreboardEntry {
  rank: number;
  hero_id: number;
  value: number;
  matches: number;
}

export interface BadgeDistributionEntry {
  badge_level: number;
  total_matches: number;
  unique_players: number;
}

export type WpaGrade = 'clearly_better' | 'better' | 'unclear' | 'worse' | 'clearly_worse';

export interface ItemWpaStat {
  item_id: number;
  bucket: number;
  wpa: number;
  wpa_low: number;
  wpa_high: number;
  standard_error: number;
  grade: WpaGrade;
  purchases: number;
  effective_purchases: number;
  hero_wpa_raw?: number | null;
  hero_weight?: number | null;
}

export interface MetricValues {
  avg: number | null;
  std: number | null;
  percentile1: number | null;
  percentile5: number | null;
  percentile10: number | null;
  percentile25: number | null;
  percentile50: number | null;
  percentile75: number | null;
  percentile90: number | null;
  percentile95: number | null;
  percentile99: number | null;
}

export interface PlayerMetricsBucket {
  bucket: number;
  kills?: MetricValues;
  deaths?: MetricValues;
  assists?: MetricValues;
  kda?: MetricValues;
  player_damage?: MetricValues;
  player_damage_per_min?: MetricValues;
  net_worth_per_min?: MetricValues;
  player_damage_taken_per_min?: MetricValues;
  accuracy?: MetricValues;
  crit_shot_rate?: MetricValues;
  last_hits?: MetricValues;
  denies?: MetricValues;
}
