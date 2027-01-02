# Deadlock API — полный обзор и что можно добавить в DLSTATS

Проверено: 2 января 2027. Источники: `https://api.deadlock-api.com/openapi.json` (OpenAPI 3.1), сайт `https://deadlock-api.com` и его sitemap, живые запросы к API. В спецификации **127 путей, 130 операций, 31 тег**.

Статус: это исследование и план, код сайта в этом шаге не менялся.

---

## 1. Как устроен API

- База: `https://api.deadlock-api.com`; лицензия MIT, исходники и авто-клиенты — `github.com/deadlock-api`.
- Авторизация не обязательна. API-ключ (`X-API-KEY` или `?api_key=`) только увеличивает квоты и долю в очереди.
- CORS работает из браузера — DLSTATS уже ходит в API напрямую, бэкенд не нужен.
- Ассеты лежат на `https://assets-bucket.deadlock-api.com/assets-api-res/...`; индексы — `/v1/assets/icons`, `/images`, `/fonts`, `/models`, `/sounds`.

### Лимиты и поведение под нагрузкой

| Что | Лимит / поведение |
|---|---|
| Обычные лёгкие маршруты | до 100 запросов/с с IP |
| ClickHouse-бюджет (аналитика, hero/player stats, match-history, metadata, GraphQL и др.) | IP: 26 000 МБ/мин и 65 000 МБ/ч; с ключом — 104 000 МБ/мин и 520 000 МБ/ч. Считается по сжатым МБ прочитанного (`X-CH-Read-Compressed-Bytes`), обычный запрос — 1 unit, `GET /v1/matches/metadata` — 2.7, `POST /v1/graphql` — 1.5 |
| Параллельные тяжёлые запросы | до 16 одновременно на сервер, дальше `429` с `Retry-After: 1` |
| Очередь БД | `503 Service Unavailable` + `Retry-After`; не слать много некэшируемых запросов параллельно |
| Таймаут тяжёлого запроса | `504 Gateway Timeout` + `Retry-After`; тот же запрос какое-то время сразу отклоняется |
| Кэш | Аналитика кэшируется на **1 час** по комбинации параметров; ответы из кэша почти бесплатны |

Практические выводы для фронтенда:

- Аналитика без `min_unix_timestamp` использует «30 дней назад» — дефолт сдвигается со временем, и кэш может не попадать. Лучше явно передавать выровненный timestamp (например, начало UTC-суток/недели), если нужен стабильный кэш.
- Кэшировать ответы в памяти сессии (как уже сделано для `hero-stats`, `hero-counter-stats`, `hero-synergy-stats`).
- Не запускать тяжёлые запросы пачкой; панели грузить независимо через `Promise.allSettled`.
- Ответы с пометкой **Subject to Change** (`lane-matchup-stats`, `lane-soul-curve`) и **Experimental** (`item-wpa-stats`) изолировать в отдельные панели с fallback.

### Значения по умолчанию

- `game_mode`: `normal` (ещё есть `street_brawl`).
- `match_mode`: `ranked,unranked`; также `private_lobby`, `coop_bot`, `server_test`, `tutorial`, `hero_labs`.
- `min_unix_timestamp`: по умолчанию 30 дней назад (на момент проверки в спеке `1796169600`).
- `language`: для ассетов доступен `russian` (DLSTATS уже использует).
- Бейдж ранга — целое число (тир = первые цифры, подтир = последняя), диапазон 0..116.
- `bucket` у аналитики: обычно `no_bucket`, `avg_badge`, `start_time_hour/day/week/month`, у отдельных маршрутов ещё `hero`, `duration`, `game_time_min`, `net_worth_by_*` и т. п.

### Другие интерфейсы Deadlock API

- **GraphQL**: playground `GET /v1/graphql`, запросы `POST /v1/graphql` с `{ "query": "...", "variables": {...} }`. Может заменить несколько REST-запросов, но для наших задач REST достаточен.
- **MCP и data lake**: `https://api.deadlock-api.com/v1/mcp` и `https://data.deadlock-api.com/v2/manifest.json` — часовые срезы матчей/игроков/лидербордов в DuckDB/Vortex для офлайн-аналитики. Полезно, если захотим заранее считать тяжёлые срезы (lane, item-flow) скриптом.
- **SQL** `/v1/sql*` — deprecated, не использовать.
- **Patron/ingest** (`/v1/patron/*`, `/v1/players/{id}/ingest-status`) — платное ускорение загрузки матчей, для публичного сайта не нужно.
- **Custom Matches / Demo / Commands** — создание кастомных лобби, SQL-запросы к демкам и интеграция со Streamkit; для нашего сайта не нужны.

---

## 2. Прицелы (Crosshair)

На сайте Deadlock API есть страница `https://deadlock-api.com/crosshair`: импорт/дизайн прицела, живые настройки как в игре, превью в истинном размере и с увеличением 2×/4×/8×, выбор экрана 1080p/1440p/4K, фон Game/Light/Dark, копирование кода и картинки, скачивание PNG, опция «прицел героя» (themed).

В API для этого есть 4 лёгких эндпоинта:

| Эндпоинт | Что делает | Замер |
|---|---|---|
| `GET /v1/crosshair/code/settings?code=DL...` | Декодирует код прицела или консольные команды `citadel_crosshair_*` в настройки; недостающие поля = дефолты игры | 370 Б, ~280 мс |
| `GET /v1/crosshair/settings/code?...` | Кодирует настройки в игровой share-код `DL.…`; переданные не все поля сохраняют дефолты | 382 Б, ~80 мс |
| `GET /v1/crosshair/settings/image?...&screen_height=1080&scale=4` | Рисует прицел по настройкам в прозрачный PNG, пиксель в пиксель как в игре; `scale` увеличивает пиксели | PNG ~1.8 КБ, ~180 мс |
| `GET /v1/crosshair/code/image?code=DL...&screen_height=1080&scale=4` | То же по готовому коду | PNG |

Настройки прицела (`Settings`):

| Поле | Дефолт | Смысл |
|---|---|---|
| `themed` | `false` | Использовать прицел героя вместо своих настроек |
| `pip_gap_static` | `false` | Фиксированный зазор между полосками вместо разлёта по разбросу |
| `pip_width` | `2` | Толщина полосок |
| `pip_height` | `16` | Длина полосок |
| `pip_gap` | `4` | Зазор от центра до полосок |
| `pip_opacity` | `0.5` | Прозрачность полосок (0..1) |
| `pip_outline_border` | `1` | Толщина обводки полосок |
| `pip_outline_gap` | `0` | Зазор обводки полосок |
| `pip_outline_opacity` | `0.7` | Прозрачность обводки полосок |
| `dot_size` | `4` | Размер точки |
| `dot_opacity` | `0.7` | Прозрачность точки |
| `dot_outline_border` | `2` | Толщина обводки точки |
| `dot_outline_gap` | `0` | Зазор обводки точки |
| `dot_outline_opacity` | `0.7` | Прозрачность обводки точки |
| `color_r/g/b` | `255/255/255` | Цвет прицела, каналы 0..255 |
| `outline_color_r/g/b` | `0/0/0` | Цвет обводки, каналы 0..255 |

Пример рабочего кода со страницы:

```text
DL.AQDAdYkfAQK4NAKGAgIOAQWik5vGAgIFZmFsc2UCDgEFxvj3.gYCBWZhbHNlAgoBBe2f6qYGAgEyAgsBBbTE1vMMAgIxNgIKAQXLpNHpBwIBNAIMAQXl3ZnSBAIDMC41AgoBBfOHp7YDAgExAgoBBffx1KAFAgEwAgwBBdbB3b4MAgMwLjcCCgEFksLJ8AkCATQCCwEE1eWHeQIDMC43AgoBBZ26.vcPAgEyAgoBBdzgptAPAgEwAgwBBdmyhakIAgMwLjcCDAEFnMH9hgECAzI1NQIMAQWBiICZBwIDMjU1AgwBBbOa8uMEAgMyNTUCCgEFmajT9wcCATACCgEF29DgoQMCATACCgEF7M.L6AUCATA=
```

**Что можно сделать в DLSTATS:** отдельная страница `#/crosshair` в нашем зин-стиле:

- ползунки/числа для всех 20 настроек, цвета через `<input type="color">` или RGB;
- превью: можно рисовать локально на canvas/CSS (быстро, без сети) или брать PNG из `/crosshair/settings/image` / `/crosshair/code/image`; для истинного размера и 1080p/1440p/4K удобно использовать `screen_height`; для увеличения 2×/4×/8× — `scale`;
- импорт кода через `/crosshair/code/settings`, экспорт через `/crosshair/settings/code` с дебаунсом (иначе каждый сдвиг ползунка шлёт запрос);
- кнопки «Копировать код», «Копировать ссылку на картинку», «Скачать PNG» (готовые URL API), подсказка «Настройки → Игра → Прицел → Вставить код»;
- пресеты, сброс к дефолту, сохранение в `localStorage`, шаринг через hash-параметры (роутер уже умеет читать query после `?`);
- переключатель `themed` — но проверить на реальном коде, как API выбирает героя для themed-прицела; вероятно, для страницы героя логичнее отдельная кнопка/вкладка.

---

## 3. Общие параметры аналитики

Чтобы не повторять их в каждой строке каталога:

| Параметр | Назначение |
|---|---|
| `hero_id`, `hero_ids` | Фильтр по героям (в `hero-counter-stats` и `hero-synergy-stats` серверный `hero_ids` игнорируется — фильтровать на клиенте) |
| `enemy_hero_ids` | Фильтр по вражеским героям (в `item-stats` и др.) |
| `game_mode`, `match_mode` | Режим игры и тип матчей |
| `min_unix_timestamp`, `max_unix_timestamp` | Время начала матчей |
| `min_duration_s`, `max_duration_s` | Длительность матча |
| `min_networth`, `max_networth` | Финальный нетворс игрока |
| `min_average_badge`, `max_average_badge` | Средний бейдж матча |
| `min_match_id`, `max_match_id` | Диапазон ID матчей |
| `account_id`, `account_ids` | Аккаунт(ы) игроков |
| `include_item_ids`, `exclude_item_ids` | Купленные / не купленные предметы |
| `ability_order_prefix`, `ability_unlock_order_prefix` | Префикс порядка прокачки способностей |
| `min_matches`, `max_matches` | Порог выборки |
| `bucket` | Группировка (`no_bucket`, `avg_badge`, `start_time_week`, `hero` и т. д.) |
| `min_ability_upgrades`, `max_ability_upgrades`, `min_hero_matches*`, `include_performance`, `hero_build_id`, `same_lane_filter` | Специальные фильтры конкретных маршрутов |

---

## 4. Полный каталог эндпоинтов (130)

Обозначение ✅ — маршрут уже используется в DLSTATS. Общие параметры аналитики (см. раздел 3) в колонке параметров не дублируются.

### Game Data

#### Players (11)

| DLSTATS | Метод и путь | Что возвращает | Параметры (кроме общих) |
|---|---|---|---|
| ✅ | `GET /v1/players/hero-stats` | Hero Stats | account_ids* |
|  | `GET /v1/players/rank` | Batch Rank | account_ids* |
| ✅ | `GET /v1/players/rank/distribution` | Rank Distribution | is_high_skill_range_parties, is_low_pri_pool, is_new_player_pool |
|  | `GET /v1/players/rank/image` | Rank Avg Image | account_ids*, format |
|  | `GET /v1/players/region` | Batch Region | account_ids* |
| ✅ | `GET /v1/players/{account_id}/enemy-stats` | Enemy Stats | account_id*, min_matches_played, max_matches_played |
| ✅ | `GET /v1/players/{account_id}/match-history` | Match History | account_id*, force_refetch |
| ✅ | `GET /v1/players/{account_id}/mate-stats` | Mate Stats | account_id*, min_matches_played, max_matches_played, same_party |
| ✅ | `GET /v1/players/{account_id}/rank` | Rank | account_id* |
|  | `GET /v1/players/{account_id}/rank/image` | Rank Image | account_id*, format |
| ✅ | `GET /v1/players/{account_id}/region` | Region | account_id* |

#### Matches (10)

| DLSTATS | Метод и путь | Что возвращает | Параметры (кроме общих) |
|---|---|---|---|
| ✅ | `GET /v1/matches/active` | Active |  |
|  | `GET /v1/matches/active/raw` | Active as Protobuf |  |
| ✅ | `GET /v1/matches/live/urls` | Live Broadcast URLs |  |
|  | `POST /v1/matches/live/urls` | Ingest Live Broadcast URLs |  |
| ✅ | `GET /v1/matches/metadata` | Bulk Metadata | include_info, include_more_info, include_objectives, include_mid_boss, include_player_info, include_player_kda, include_player_items, include_player_stats, include_player_final_stats, include_player_death_details, include_player_damage_matrix, match_ids, is_high_skill_range_parties, is_low_pri_pool, is_new_player_pool, only_filtered_players, item_filter_hero_id, extra_match_columns, extra_player_columns, order_by, order_direction, limit, format |
|  | `GET /v1/matches/recently-fetched` | Recently Fetched |  |
|  | `GET /v1/matches/{match_id}/live/url` | Live Broadcast URL | match_id* |
| ✅ | `GET /v1/matches/{match_id}/metadata` | Metadata | match_id*, disable_steam |
|  | `GET /v1/matches/{match_id}/metadata/raw` | Metadata as Protobuf | match_id*, disable_steam |
|  | `GET /v1/matches/{match_id}/salts` | Salts | match_id*, disable_steam |

#### Steam (2)

| DLSTATS | Метод и путь | Что возвращает | Параметры (кроме общих) |
|---|---|---|---|
| ✅ | `GET /v1/players/steam` | Batch Steam Profile | account_ids*, refresh |
| ✅ | `GET /v1/players/steam-search` | Steam Profile Search | search_query*, limit, min_matches_played_last_30d, min_last_team_avg_badge, matches_played_weight |

#### Analytics (26)

| DLSTATS | Метод и путь | Что возвращает | Параметры (кроме общих) |
|---|---|---|---|
|  | `GET /v1/analytics/ability-max-first-stats` | Ability Max First Stats | hero_id*, min_ability_upgrades, max_ability_upgrades |
|  | `GET /v1/analytics/ability-order-stats` | Ability Order Stats | hero_id*, min_ability_upgrades, max_ability_upgrades |
|  | `GET /v1/analytics/ability-order-tree` | Ability Order Tree | hero_id*, min_ability_upgrades, max_ability_upgrades |
|  | `GET /v1/analytics/badge-distribution` | Badge Distribution | is_high_skill_range_parties, is_low_pri_pool, is_new_player_pool |
|  | `GET /v1/analytics/buff-stats` | Buff Stats |  |
|  | `GET /v1/analytics/build-item-stats` | Build Item Stats | min_last_updated_unix_timestamp, max_last_updated_unix_timestamp |
|  | `GET /v1/analytics/game-stats` | Game Stats |  |
|  | `GET /v1/analytics/hero-ban-stats` | Hero Ban Stats |  |
| ✅ | `GET /v1/analytics/hero-build-stats` | Hero Build Stats |  |
|  | `GET /v1/analytics/hero-build-stats/{hero_id}` | Hero Build Stats (one hero) (устаревший) | hero_id* |
|  | `GET /v1/analytics/hero-comb-stats` | Hero Comb Stats | include_hero_ids, exclude_hero_ids, include_enemy_hero_ids, exclude_enemy_hero_ids, comb_size |
| ✅ | `GET /v1/analytics/hero-counter-stats` | Hero Counter Stats | min_enemy_networth, max_enemy_networth |
| ✅ | `GET /v1/analytics/hero-stats` | Hero Stats |  |
|  | `GET /v1/analytics/hero-swap-stats` | Hero Swap Stats |  |
| ✅ | `GET /v1/analytics/hero-synergy-stats` | Hero Synergy Stats |  |
|  | `GET /v1/analytics/item-flow-stats` | Item Flow Stats | phase_interval_s, phase_count, locked_item_ids, locked_columns |
|  | `GET /v1/analytics/item-permutation-stats` | Item Permutation Stats | item_ids, comb_size, include_corrupted_items |
| ✅ | `GET /v1/analytics/item-stats` | Item Stats | min_enemy_networth, max_enemy_networth, min_bought_at_s, max_bought_at_s, item_order, corrupted_items, include_corrupted_items, enhanced_items |
|  | `GET /v1/analytics/item-wpa-stats` | Item WPA Stats | half_life_days, min_bought_at_s, max_bought_at_s, item_ids, min_purchases |
|  | `GET /v1/analytics/kill-death-stats` | Kill Death Stats | team, is_high_skill_range_parties, is_low_pri_pool, is_new_player_pool, min_kills_per_raster, max_kills_per_raster, min_deaths_per_raster, max_deaths_per_raster, min_game_time_s, max_game_time_s |
|  | `GET /v1/analytics/lane-matchup-stats` | Lane Matchup Stats (Subject to Change) | sample_time_s, assigned_lanes, stats, group_by |
|  | `GET /v1/analytics/lane-soul-curve` | Lane Soul Curve (Subject to Change) | min_time_s, max_time_s, assigned_lanes, stats, group_by |
|  | `GET /v1/analytics/player-performance-curve` | Player Performance Curve | resolution |
|  | `GET /v1/analytics/player-stats/metrics` | Player Stats Metrics | include_buff_metrics, include_prebase_metrics |
|  | `GET /v1/analytics/scoreboards/heroes` | Hero Scoreboard | sort_by*, sort_direction |
|  | `GET /v1/analytics/scoreboards/players` | Player Scoreboard | sort_by*, sort_direction, start, limit |

#### Builds (3)

| DLSTATS | Метод и путь | Что возвращает | Параметры (кроме общих) |
|---|---|---|---|
| ✅ | `GET /v1/builds` | Search | min_published_unix_timestamp, max_published_unix_timestamp, sort_by, start, limit, sort_direction, search_name, search_description, only_latest, language, build_language, build_id, version, tag, rollup_category, author_id |
|  | `GET /v1/builds/by-author/{account_id}` | Fetch Live by Author | account_id* |
| ✅ | `GET /v1/builds/{hero_id}/{build_id}` | Fetch Live | hero_id*, build_id*, force_refetch |

#### Leaderboard (4)

| DLSTATS | Метод и путь | Что возвращает | Параметры (кроме общих) |
|---|---|---|---|
|  | `GET /v1/leaderboard/{region}` | Leaderboard | region*, leaderboard_id |
|  | `GET /v1/leaderboard/{region}/raw` | Leaderboard as Protobuf | region*, leaderboard_id |
| ✅ | `GET /v1/leaderboard/{region}/{hero_id}` | Hero Leaderboard | hero_id*, region*, leaderboard_id |
|  | `GET /v1/leaderboard/{region}/{hero_id}/raw` | Hero Leaderboard as Protobuf | hero_id*, region*, leaderboard_id |

#### Custom Matches (6)

| DLSTATS | Метод и путь | Что возвращает | Параметры (кроме общих) |
|---|---|---|---|
|  | `POST /v1/matches/custom/create` | Create Match |  |
|  | `POST /v1/matches/custom/{lobby_id}/leave` | Leave Lobby | lobby_id* |
|  | `POST /v1/matches/custom/{lobby_id}/ready` | Ready Up | lobby_id* |
|  | `POST /v1/matches/custom/{lobby_id}/start` | Start Match | lobby_id* |
|  | `POST /v1/matches/custom/{lobby_id}/unready` | Unready | lobby_id* |
|  | `GET /v1/matches/custom/{party_id}/match-id` | Get Match ID | party_id* |

#### Demo (4)

| DLSTATS | Метод и путь | Что возвращает | Параметры (кроме общих) |
|---|---|---|---|
|  | `GET /v1/matches/demo/live/query` | Live Demo Query (SSE) | query*, match_id, broadcast_url |
|  | `POST /v1/matches/demo/query` | Demo Query |  |
|  | `GET /v1/matches/demo/query/{job_id}` | Demo Query Status | job_id* |
|  | `GET /v1/matches/demo/schema` | Demo Schema | match_id |

### Assets

#### Items (5)

| DLSTATS | Метод и путь | Что возвращает | Параметры (кроме общих) |
|---|---|---|---|
|  | `GET /v1/assets/items` | List Items | language, client_version |
|  | `GET /v1/assets/items/by-hero-id/{id}` | List Items By Hero | id*, language, client_version |
|  | `GET /v1/assets/items/by-slot-type/{slot_type}` | List Items By Slot Type | slot_type*, language, client_version |
|  | `GET /v1/assets/items/by-type/{type}` | List Items By Type | type*, language, client_version |
| ✅ | `GET /v1/assets/items/{id_or_class_name}` | Get Item | id_or_class_name*, language, client_version |

#### Heroes (3)

| DLSTATS | Метод и путь | Что возвращает | Параметры (кроме общих) |
|---|---|---|---|
| ✅ | `GET /v1/assets/heroes` | List Heroes | language, client_version, only_active |
|  | `GET /v1/assets/heroes/by-name/{name}` | Get Hero By Name | name*, language, client_version |
|  | `GET /v1/assets/heroes/{hero_id}` | Get Hero | hero_id*, language, client_version |

#### Ranks (3)

| DLSTATS | Метод и путь | Что возвращает | Параметры (кроме общих) |
|---|---|---|---|
| ✅ | `GET /v1/assets/ranks` | List Ranks | language, client_version |
|  | `GET /v1/assets/ranks/{tier}` | Get Rank | tier*, language, client_version |
|  | `GET /v1/assets/ranks/{tier}/{subrank}/image` | Rank Subrank Image | tier*, subrank*, format |

#### NPC Units (2)

| DLSTATS | Метод и путь | Что возвращает | Параметры (кроме общих) |
|---|---|---|---|
|  | `GET /v1/assets/npc-units` | List NPC Units | language, client_version |
|  | `GET /v1/assets/npc-units/{id_or_classname}` | Get NPC Unit | id_or_classname*, language, client_version |

#### Modifiers (2)

| DLSTATS | Метод и путь | Что возвращает | Параметры (кроме общих) |
|---|---|---|---|
|  | `GET /v1/assets/modifiers` | List Modifiers | client_version |
|  | `GET /v1/assets/modifiers/{id_or_classname}` | Get Modifier | id_or_classname*, client_version |

#### Build Tags (3)

| DLSTATS | Метод и путь | Что возвращает | Параметры (кроме общих) |
|---|---|---|---|
|  | `GET /v1/assets/build-tags` | List Build Tags | language, client_version |
|  | `GET /v1/assets/build-tags/by-name/{name}` | Get Build Tag By Name | name*, language, client_version |
|  | `GET /v1/assets/build-tags/{build_tag_id}` | Get Build Tag | build_tag_id*, language, client_version |

#### Client Versions (1)

| DLSTATS | Метод и путь | Что возвращает | Параметры (кроме общих) |
|---|---|---|---|
|  | `GET /v1/assets/client-versions` | List Client Versions |  |

#### Map (1)

| DLSTATS | Метод и путь | Что возвращает | Параметры (кроме общих) |
|---|---|---|---|
| ✅ | `GET /v1/assets/map` | Map | client_version |

#### Assets Bucket (5)

| DLSTATS | Метод и путь | Что возвращает | Параметры (кроме общих) |
|---|---|---|---|
|  | `GET /v1/assets/fonts` | Fonts Index |  |
|  | `GET /v1/assets/icons` | Icons Index |  |
|  | `GET /v1/assets/images` | Images Index |  |
|  | `GET /v1/assets/models` | Models Index |  |
|  | `GET /v1/assets/sounds` | Sounds Index |  |

#### Misc Entities (2)

| DLSTATS | Метод и путь | Что возвращает | Параметры (кроме общих) |
|---|---|---|---|
|  | `GET /v1/assets/misc-entities` | List Misc Entities | language, client_version |
|  | `GET /v1/assets/misc-entities/{id_or_classname}` | Get Misc Entity | id_or_classname*, language, client_version |

#### Generic Data (1)

| DLSTATS | Метод и путь | Что возвращает | Параметры (кроме общих) |
|---|---|---|---|
|  | `GET /v1/assets/generic-data` | Get Generic Data | language, client_version |

#### Accolades (3)

| DLSTATS | Метод и путь | Что возвращает | Параметры (кроме общих) |
|---|---|---|---|
|  | `GET /v1/assets/accolades` | List Accolades | language, client_version |
|  | `GET /v1/assets/accolades/by-name/{name}` | Get Accolade By Name | name*, language, client_version |
|  | `GET /v1/assets/accolades/{accolade_id}` | Get Accolade | accolade_id*, language, client_version |

#### Steam Info (2)

| DLSTATS | Метод и путь | Что возвращает | Параметры (кроме общих) |
|---|---|---|---|
|  | `GET /v1/assets/steam-info` | Get Steam Info | client_version |
|  | `GET /v1/assets/steam-info/all` | Get All Steam Infos |  |

#### Colors (1)

| DLSTATS | Метод и путь | Что возвращает | Параметры (кроме общих) |
|---|---|---|---|
|  | `GET /v1/assets/colors` | List Colors | client_version |

#### Convars (2)

| DLSTATS | Метод и путь | Что возвращает | Параметры (кроме общих) |
|---|---|---|---|
|  | `GET /v1/assets/convars` | List Convars | client_version |
|  | `GET /v1/assets/convars/{name}` | Get Convar | name*, client_version |

#### Ranked Seasons (1)

| DLSTATS | Метод и путь | Что возвращает | Параметры (кроме общих) |
|---|---|---|---|
|  | `GET /v1/assets/ranked-seasons` | List Ranked Seasons | language, client_version |

### Game Info

#### Info (3)

| DLSTATS | Метод и путь | Что возвращает | Параметры (кроме общих) |
|---|---|---|---|
|  | `GET /v1/info` | API Info |  |
|  | `GET /v1/info/health` | Health Check |  |
|  | `GET /v1/info/live-requests` | Live Requests (SSE) |  |

#### Patches (3)

| DLSTATS | Метод и путь | Что возвращает | Параметры (кроме общих) |
|---|---|---|---|
|  | `GET /v1/patches` | Notes (устаревший) |  |
|  | `GET /v1/patches/big-days` | Big Days |  |
| ✅ | `GET /v2/patches` | Notes |  |

#### Crosshair (4)

| DLSTATS | Метод и путь | Что возвращает | Параметры (кроме общих) |
|---|---|---|---|
|  | `GET /v1/crosshair/code/image` | Crosshair Code Image | code*, screen_height, scale |
|  | `GET /v1/crosshair/code/settings` | Crosshair Code Settings | code* |
|  | `GET /v1/crosshair/settings/code` | Crosshair Settings Code | themed, pip_gap_static, pip_width, pip_height, pip_gap, pip_opacity, pip_outline_border, pip_outline_gap, pip_outline_opacity, dot_size, dot_opacity, dot_outline_border, dot_outline_gap, dot_outline_opacity, color_r, color_g, color_b, outline_color_r, outline_color_g, outline_color_b |
|  | `GET /v1/crosshair/settings/image` | Crosshair Settings Image | themed, pip_gap_static, pip_width, pip_height, pip_gap, pip_opacity, pip_outline_border, pip_outline_gap, pip_outline_opacity, dot_size, dot_opacity, dot_outline_border, dot_outline_gap, dot_outline_opacity, color_r, color_g, color_b, outline_color_r, outline_color_g, outline_color_b, screen_height, scale |

### Developer

#### GraphQL (1)

| DLSTATS | Метод и путь | Что возвращает | Параметры (кроме общих) |
|---|---|---|---|
|  | `GET /v1/graphql` | GraphQL Playground |  |

#### SQL (3)

| DLSTATS | Метод и путь | Что возвращает | Параметры (кроме общих) |
|---|---|---|---|
|  | `GET /v1/sql` | Query (устаревший) | query*, format |
|  | `GET /v1/sql/tables` | List Tables (устаревший) |  |
|  | `GET /v1/sql/tables/{table}/schema` | Table Schema (устаревший) | table* |

#### Commands (4)

| DLSTATS | Метод и путь | Что возвращает | Параметры (кроме общих) |
|---|---|---|---|
|  | `GET /v1/commands/resolve` | Resolve Command | account_id*, region, template, hero_name |
|  | `GET /v1/commands/variables/available` | Available Variables |  |
|  | `GET /v1/commands/variables/resolve` | Resolve Variables | account_id*, region, variables, hero_name |
|  | `GET /v1/commands/widgets/versions` | Widget Versions |  |

#### Internal (9)

| DLSTATS | Метод и путь | Что возвращает | Параметры (кроме общих) |
|---|---|---|---|
|  | `POST /v1/feedback` | Submit Website Feedback |  |
|  | `POST /v1/matches/salts` | Match Salts Ingest |  |
|  | `GET /v1/patron/steam-accounts` | List Prioritized Steam Accounts |  |
|  | `POST /v1/patron/steam-accounts` | Add Prioritized Steam Account |  |
|  | `PUT /v1/patron/steam-accounts/{account_id}` | Replace Prioritized Steam Account | account_id* |
|  | `DELETE /v1/patron/steam-accounts/{account_id}` | Remove Prioritized Steam Account | account_id* |
|  | `GET /v1/patron/steam-accounts/{account_id}/bot-friend` | Prioritized Steam Account Bot Friend Status | account_id* |
|  | `POST /v1/patron/steam-accounts/{account_id}/reactivate` | Reactivate Prioritized Steam Account | account_id* |
|  | `GET /v1/players/{account_id}/ingest-status` | Ingest Status | account_id* |


---

## 5. Что уже используется в DLSTATS

| Раздел сайта | Эндпоинты |
|---|---|
| Главная, поиск игрока | `/v1/players/steam-search`, `/v1/players/steam`, `/v1/matches/active`, `/v2/patches` |
| Профиль: обзор, матчи, герои, круг общения, регион | `/v1/players/{id}/match-history`, `/rank`, `/region`, `/mate-stats` (+`same_party=true`), `/enemy-stats`, `/v1/players/hero-stats`, `/v1/matches/metadata` (bulk), `/v1/players/rank/distribution`, `/v1/assets/ranks`, `/v1/assets/heroes`, `/v1/matches/active` |
| Разбор матча | `/v1/matches/{id}/metadata`, `/v1/assets/map`, `/v1/assets/heroes`, `/v1/assets/items/{class}` |
| Live | `/v1/matches/active`, `/v1/matches/live/urls` |
| Мета | `/v1/analytics/hero-stats` (`no_bucket`, `avg_badge`, `start_time_week`), `/v1/analytics/item-stats`, `/v1/players/rank/distribution` |
| Предметы | `/v1/analytics/item-stats`, локальный `src/data/items.json` (обновляется скриптом из ассетов) |
| Сборки | `/v1/analytics/hero-build-stats`, `/v1/builds`, `/v1/builds/{hero}/{build}`, `/v1/analytics/item-stats?bucket=hero` |
| Патчи | `/v2/patches`, `/v1/assets/heroes` |
| Герои | `/v1/assets/heroes`, `/v1/assets/items/{class}`, `/v1/analytics/hero-stats`, `/v1/analytics/item-stats`, `/v1/analytics/hero-build-stats`, `/v1/builds`, `/v1/analytics/hero-counter-stats`, `/v1/analytics/hero-synergy-stats`, `/v1/leaderboard/{region}/{hero_id}`, `/v2/patches` |

Не используются: прицелы, баны/свапы, порядок прокачки, перцентили игрока, game/scoreboard/lane/buff/item-wpa/item-flow аналитика, глобальный лидерборд и сезоны, кривые перформанса, эмблемы рангов картинками, батч-ранги/регионы, индексы ассетов, big-days, GraphQL, data lake/MCP.

---

## 6. Что можно добавить

### Приоритеты

| Приоритет | Идея | Эндпоинты | Замер на 02.01.2027 | Куда |
|---|---|---|---|---|
| P0 | Прицелы: редактор, импорт/экспорт, превью, PNG | `/v1/crosshair/*` (4) | 0.4 КБ JSON, PNG 1.8 КБ | новая `#/crosshair` |
| P0 | Порядок прокачки: какую способность максируют первой | `/v1/analytics/ability-max-first-stats` | 441 Б на героя | страница героя |
| P0 | Пики/баны героев | `/v1/analytics/hero-ban-stats` (+`hero-swap-stats`) | 2.5 КБ все герои, 5.7 КБ свапы | герой, мета |
| P0 | Перцентили игрока и героя | `/v1/analytics/player-stats/metrics` | 7.5 КБ на игрока, 79 КБ `bucket=hero` | профиль |
| P0 | Официальные эмблемы рангов, батч-ранги и регионы | `/v1/players/rank`, `/v1/players/region`, `/v1/players/{id}/rank/image` | 475 Б / 4.3 КБ JSON, 85 КБ WebP | профиль, круг общения |
| P1 | Винрейт по длине матча, фильтр ранга и Street Brawl на герое | `/v1/analytics/hero-stats` с фильтрами | ~31 КБ на запрос | страница героя |
| P1 | Линия героя: дуо против дуо, лид по душам | `/v1/analytics/lane-matchup-stats?group_by=...`, `/lane-soul-curve?group_by=...` | 7.4–22 КБ (matchup), 27–78 КБ (curve) при `group_by` | страница героя |
| P1 | WPA предметов: вклад в победу вместо сырого винрейта | `/v1/analytics/item-wpa-stats` | 66 КБ все 242 предмета | предметы |
| P1 | Статистика игры: длительность, экономика, бой | `/v1/analytics/game-stats` | 2.3 КБ общий, 20 КБ по неделям | мета/главная |
| P1 | Топ героев по разным метрикам | `/v1/analytics/scoreboards/heroes` | 3 КБ | мета |
| P1 | Полный лидерборд, сезоны и выбор сезона | `/v1/leaderboard/{region}`, `/v1/leaderboard/{region}/{hero_id}`, `/v1/assets/ranked-seasons` | 953 КБ / 419 КБ, сезоны 0.9 КБ | лидерборд/герой |
| P1 | Кривая перформанса: нетворс/киллы/смерти по времени матча | `/v1/analytics/player-performance-curve` | 6 КБ на героя | герой/мета |
| P2 | Распределение рангов по игрокам, а не только по матчам | `/v1/analytics/badge-distribution` | 4 КБ | мета |
| P2 | Баффы/пикапы | `/v1/analytics/buff-stats`, `/v1/assets/misc-entities` | 9.9 КБ, холодный ~11 с | мета/статистика игры |
| P2 | Отметка «крупных» патчей | `/v1/patches/big-days` | 415 Б, 18 дат | патчи |
| P2 | Только что завершённые матчи | `/v1/matches/recently-fetched` | 746 КБ, 1647 матчей за 10 мин | live |
| P2 | Сборки автора, фильтры по тегам | `/v1/builds/by-author/{id}`, `/v1/builds` (`tag`, `rollup_category`, `author_id`) | по запросу | сборки/профиль |
| P2 | Доп. арты и `popular_items` из ассета героя | `/v1/assets/heroes/{id}`, `/v1/assets/heroes` | 22.5 КБ один герой | герои/карточки |
| P2 | Тепловая карта убийств/смертей и карта | `/v1/analytics/kill-death-stats` | растровая сетка 128×128 | новая карта |
| P2 | Item flow и комбинации предметов | `/v1/analytics/item-flow-stats`, `/v1/analytics/item-permutation-stats` | 2.57 МБ на героя; лучше снапшот | сборки/предметы |
| P2 | Ещё фильтры поиска игроков | `/v1/players/steam-search` (`min_last_team_avg_badge`, `matches_played_weight`) | без изменений | поиск |

### P0 — подробно

**1. Прицелы.** Всё описано в разделе 2. Нагрузка минимальна, бэкенд не нужен. Главный риск — не спамить API на каждое движение ползунка: дебаунс на код/картинку или локальная отрисовка превью.

**2. Порядок прокачки (`ability-max-first-stats`).**
Параметры: `hero_id*`, плюс общие фильтры (режим, ранг, время). Ответ — массив строк:
`ability_id`, `wins`, `losses`, `matches`, `players`; строка с `ability_id: null` — игроки, не максившие ни одну способность. Каждый игрок попадает ровно в одну строку.
Замер для Пелены: 5 строк, 441 Б, ~260 мс. Это гораздо дешевле `ability-order-tree` (9.8 МБ!) и `ability-order-stats`.
Как показывать: на странице героя блок «Какую способность качают первой» — доля игроков и винрейт для каждой из 4 сигнатурных способностей. `ability_id` — числовой ID способности; сопоставить с `hero.items.signature1..4` через `/v1/assets/items/{class_name}` (поле `id`).

**3. Пики/баны (`hero-ban-stats`) и свапы (`hero-swap-stats`).**
`hero-ban-stats`: `hero_id`, `bucket`, `bans`, `matches`. ban rate = `bans / matches`. Учитываются только матчи с успешно извлечёнными банами; `bans` может быть больше одного бана на матч (если в матче несколько банов героя — проверять на данных). `min_unix_timestamp` не раньше 1 марта 2026. Есть `bucket`: `no_bucket`, `avg_badge`, время. 44 строки, ~2.5 КБ. Кэш 1 ч.
`hero-swap-stats`: `hero_id`, `bucket`, `matches`, `swapped_in`, `swapped_in_wins`, `pregame_picks`, `swapped_away`. Показывать на странице героя как «свапнули на героя / свапнули с героя» и винрейт после свапа. Тоже с марта 2026.
Где: карточка/панель на странице героя и колонка/фильтр в мете. Аккуратно с формулировками: ban rate зависит от того, как Valve собирает баны.

**4. Перцентили игрока (`player-stats/metrics`).**
Параметры: `account_ids`, `bucket` (`no_bucket` / `hero`), `hero_ids`, `game_mode`, `match_mode`, время, ранг, `max_matches`, `include_buff_metrics`, `include_prebase_metrics`.
Ответ без `bucket` — один объект, с `bucket=hero` — массив объектов с полем `bucket` (id героя). Внутри — метрики, каждая вида:
`{ avg, std, percentile1, percentile5, percentile10, percentile25, percentile50, percentile75, percentile90, percentile95, percentile99 }`.
Метрики: `kills`, `deaths`, `assists`, `net_worth`, `net_worth_per_min`, `denies`, `last_hits`, `crit_shot_rate`, `accuracy`, `kd`, `kda`, `kills_plus_assists`, `player_damage`, `player_damage_per_health`, `player_damage_per_min`, `player_damage_taken_per_min`, `neutral_damage`, `neutral_damage_per_min`, `boss_damage`, `boss_damage_per_min`, `self_healing`, `player_healing`, `healing`, `self_healing_per_min`, `player_healing_per_min`, `healing_per_min`, `teammate_healing`, `teammate_barriering`, `heal_prevented`; с `include_buff_metrics=true` ещё `permanent_buffs`, `permanent_buffs_per_min`, `first_permanent_buff_time_s`; с `include_prebase_metrics=true` — `prebase_boss_damage`.
Замеры: 7.5 КБ на одного игрока (30 дней), 79 КБ `bucket=hero` за 365 дней (11 героев).
Важно: процентили описывают распределение **отдельных матчей**, а не средних игроков; на UI можно честно писать «ваш средний урон выше, чем у X% матчей». Хорошая панель в профиле: «Ты в топе X% по урону/нетворсу/аккуратности» по выбранному герою и рангу. Это также даёт основу для «Сравнить с другом» без ручных расчётов.

**5. Официальные эмблемы и батч-ранги.**
- `GET /v1/players/{account_id}/rank/image?format=webp` — готовый PNG/WebP бейджа с делениями I–VI (85 КБ WebP). Сейчас сайт, вероятно, рисует эмблему сам; картинка API — официальный вид.
- `GET /v1/players/rank?account_ids=...` — батч-ранг (475 Б на одного), `GET /v1/players/region?account_ids=...` — батч-регион с историей (4.3 КБ). Удобно для «Круга общения», чтобы получить ранги/регионы напарников и противников без N запросов.
- `GET /v1/players/rank/image?account_ids=...&format=webp` — усреднённый бейдж команды/пати; можно показывать «средний ранг» в профиле и карточке.
- `GET /v1/assets/ranks/{tier}/{subrank}/image?format=...` — эмблема конкретного ранга для страниц меты/рейтинга.
Ограничение: общий лимит ранговых маршрутов — 10 000 аккаунтов/мин с IP, батч из 100 аккаунтов расходует как 100 запросов.

### P1 — подробно

**6. Винрейт по длине матча, фильтр по рангу и Street Brawl на странице героя.**
`/v1/analytics/hero-stats` поддерживает `game_mode=normal|street_brawl`, `min_average_badge`/`max_average_badge`, `min_duration_s`/`max_duration_s`, `min_unix_timestamp`. Ответ ~31 КБ на запрос (все герои, фильтруем на клиенте). Можно сделать 3 корзины длительности (например, <25 мин, 25–35, >35) и переключатель ранга/режима, как уже сделано на «Мете». Кэшировать по ключу фильтров. Это закрывает пункт фазы 2 из `idea.md`.

**7. Линия героя (`lane-matchup-stats`, `lane-soul-curve`).**
Ответ по линии: `assigned_lane`, `hero_ids` (дуо), `enemy_hero_ids` (дуо), `wins`, `matches_played`, `sample_time_s` (по умолчанию 900), `net_worth_diff`, `sample_matches`, `stats` (доп. метрики через `stats`). Учитываются только линии 2×2, каждая сторона даёт строку, поэтому матчап дублируется зеркально. `group_by` — ключ к размеру ответа:
- `hero_ids=13` без `group_by`: 9.2 МБ (55 002 строки) — **не грузить**;
- `group_by=hero_ids`: 7.4 КБ (общий рекорд героя на линии);
- `group_by=assigned_lane,hero_ids`: 22 КБ (по линиям);
- `group_by=enemy_hero_ids`: 152 КБ (против кого);
- `lane-soul-curve` с `group_by=hero_ids`: 27 КБ; `group_by=assigned_lane,hero_ids`: 78 КБ; `group_by=hero_ids,enemy_hero_ids`: 14.7 МБ — не грузить.
Эндпоинты помечены как нестабильные: параметры/поля/семантика могут меняться. Показывать «линия героя» и «лид по душам по минутам» в отдельной панели с graceful fallback. Для `stats` можно запросить до 8 метрик (убийства, denies, урон, здоровье и т. д.).

**8. WPA предметов (`item-wpa-stats`).**
`wpa` — на сколько процентных пунктов выше винрейт команды при покупке предмета по сравнению с другими предметами в той же ситуации (тир, герой, время, вероятность победы команды). Есть `wpa_low`/`wpa_high`, `standard_error`, `grade` (`clearly_better`/`better`/`unclear`/`worse`/`clearly_worse`), `purchases`, `effective_purchases`, `hero_wpa_raw`, `hero_weight`, `bucket`. Замер: 242 строки, 66 КБ, ~2.2 с; окно до 62 дней, `half_life_days`, `min_bought_at_s`/`max_bought_at_s`, `item_ids`, `bucket` (`hero`, `avg_badge`, `game_time_min`...). Помечен Experimental.
Где: сортировка «по пользе (WPA)» и бейдж grade в модалке предмета на странице «Предметы»; важно пояснить, что это не сырой винрейт и что метод наблюдательный.

**9. Статистика игры (`game-stats`).**
Одна строка на бакет: `total_matches`, `total_players`, `avg_duration_s` (~2203 с), `avg_kills` (~6.76), `avg_deaths` (~6.80), `avg_assists` (~12.05), `avg_kd_ratio` (~1.61), `avg_net_worth` (~41 840), `avg_player_damage`, `avg_player_damage_taken`, `avg_boss_damage`, `avg_player_healing`, `avg_accuracy`, `avg_crit_rate`, `avg_ending_level`, `avg_gold_*` (разбивка по источникам золота), `avg_creep_kills`, `avg_neutral_kills`, `avg_max_health`, `avg_weapon_power`, `avg_tech_power`, `mid_boss_kill_rate`, `abandon_rate`, `team0_wins`/`team1_wins`, `avg_first_objective_destroyed_time_s`, `avg_first_mid_boss_time_s`, `avg_permanent_buffs` и др. (61 поле). `bucket`: `no_bucket` (2.3 КБ), `start_time_week` (20 КБ, 9 недель), `avg_badge`, `start_time_day/month`, `hero`, `duration` и др.
Где: блок «Мир игры» на «Мете» или главной: средняя длительность, K/D/A, экономика, доля брошенных матчей, первые цели. Можно график по неделям.

**10. Топ героев по метрикам (`scoreboards/heroes`).**
Обязательный `sort_by` (например, `winrate`, `avg_player_damage_per_match`, `avg_net_worth_per_match`, `avg_kills_per_match`, `avg_deaths_per_match`, `avg_assists_per_match`, `avg_last_hits_per_match`, `avg_denies_per_match`, `avg_hero_bullets_hit_per_match`, `avg_permanent_buffs_per_match`, `peak_rank`, `matches`; полный список в OpenAPI), `sort_direction`, `min_matches`, фильтры ранга/времени/героев. Ответ: `rank`, `hero_id`, `value`, `matches` — 44 строки, 3 КБ. Где: вкладка/таблица на «Мете» «Лидеры по урону/фарму/винрейту» с выбором метрики и ранга. Аналогичный `/scoreboards/players` — топ игроков (можно использовать для отдельной страницы лидерборда, но там есть пагинация `start`/`limit` и `min_matches` по умолчанию 20; нужен `sort_by`).

**11. Глобальный лидерборд и сезоны.**
`/v1/leaderboard/{region}` — ~953 КБ (все записи), `/v1/leaderboard/{region}/{hero_id}` — ~419 КБ. Регионы строго: `Europe`, `Asia`, `NAmerica`, `SAmerica`, `Oceania`. `leaderboard_id` берётся из `/v1/assets/ranked-seasons` (0.9 КБ; `class_name`, `name`, `ranked_type`, `min_wins`, `min_hero_wins`, `min_hero_unlocks`, `calibration_matches`, `valid_party_sizes`, `intervals` с `leaderboard_id` и датами). Сейчас сайт уже грузит геройский лидерборд на страницу героя (топ-10); глобальный можно показать отдельной страницей/вкладкой с ленивой загрузкой раз в сессию и обрезкой топ-N. Учитывать предупреждение из handoff: `possible_account_ids` — кандидаты, не все равнозначны; ссылку давать только когда аккаунт однозначен.

**12. Кривая перформанса (`player-performance-curve`).**
Параметры: `hero_ids`, `bucket` (`no_bucket`, `hero`, `avg_badge`, `team`, `enemy_hero`, `game_time_min`, `net_worth_by_*` и др.), `resolution`, фильтры времени/ранга, `account_ids`. Ответ — точки с `game_time`, `net_worth_avg/std`, `kills_avg/std`, `deaths_avg/std`, `assists_avg/std`, `gold_*`, `player_damage_avg/std`, `samples` и др. (80 полей). Замер: 6 КБ на героя при `resolution=60` (2 точки). Где: график на странице героя «средний нетворс/киллы по минутам матча» или в «Мете». Кэш 1 ч; лучше брать один герой и фиксированный resolution.

### P2 — что ещё есть

- **`badge-distribution`** (4 КБ, 66 строк): `badge_level`, `total_matches`, `unique_players`. Дополняет `players/rank/distribution`: можно переключать «по матчам / по игрокам» в «Мете». `unique_players` всегда считается по рейтинговым матчам и игнорирует `match_mode`.
- **`buff-stats`** (9.9 КБ, 34 бафа, холодный ~11 с): `buff_type`, `is_permanent`, `matches`, `matches_with_pickup`, `pickups`, `timed_matches`, `timed_pickups`, `total_stat_value`, `avg_pickup_time_s`, `avg_first_pickup_time_s`. Названия/единицы/цвета — в `/v1/assets/misc-entities`. Можно добавить блок «Какие баффы собирают» в статистику игры, но из-за холодного времени — только лениво и с кэшем.
- **`/v1/patches/big-days`** (415 Б, 18 ISO-дат): отмечать в ленте патчей «крупный патч» / показывать таймлайн больших обновлений. `/v1/patches` (v1) устарел, использовать только `/v2/patches`.
- **`/v1/matches/recently-fetched`** (746 КБ, 1647 матчей за 10 минут): поля `match_id`, `start_time`, `duration_s`, `match_mode`, `game_mode`, `average_badge_team0/1`, `average_badge`, `players[].account_id`. Можно добавить ленту «только что загружены» на Live, но 746 КБ каждые N секунд — тяжело; лучше не чаще чем раз в минуту или по кнопке.
- **Сборки**: `/v1/builds/by-author/{account_id}` (тянет сборки автора из игрового координатора; может быть пусто/медленно — замер вернул `[]` за 740 мс) — кнопка «Сборки автора» в профиле, если игрок публикует сборки. У `/v1/builds` уже есть фильтры `language`, `tag`, `rollup_category`, `author_id`, `search_name`, `search_description`, `only_latest`, `version` — можно расширить фильтры BuildsPage. `/v1/analytics/build-item-stats` — популярность предметов в сборках (`item_id`, `builds`) для страницы предметов/сборок.
- **Ассеты героя**: в `/v1/assets/heroes` кроме уже используемых картинок есть `hero_card_critical`, `hero_card_gloat`, `vote_sticker`, `weapon_image` (png/webp) и `popular_items` (`class_name`, `item_id`, `pick_pct`, `winrate_pct`) — последнее может заменить отдельный запрос `item-stats?bucket=hero` для блока «популярные предметы». Отдельный `/v1/assets/heroes/{hero_id}?language=russian` — 22.5 КБ, если нужен только один герой (сейчас грузим весь список, 65 героев; для страницы героя можно оставить список ради поиска/матчапов, но для карточки — вариант).
- **Тепловая карта убийств/смертей**: `/v1/analytics/kill-death-stats` — сетка 128×128 (`position_x`, `position_y`, `killer_team`, `kills`, `deaths`), фильтры по героям, команде, рангу, времени. Можно сделать новую страницу «Карта» с наложением на `minimap` из `/v1/assets/map` и `/v1/assets/icons`. Отдельная крупная фича; сначала проверить объём ответа на узких фильтрах.
- **`item-flow-stats`** (2.57 МБ на героя, 4 с) — фазы покупок (0–9, 9–20, 20–30, 30+ мин), `nodes` с `adjusted_win_rate`, `edges`, `leave_one_out`, `reached_per_column`; полезно для «пути сборки», но в рантайме тяжело — только снапшот/офлайн или очень узкие фильтры. **`item-permutation-stats`** — комбинации предметов; аналогично. **`ability-order-tree` / `ability-order-stats`** — не тянуть в рантайме (`ability-order-tree` — 9.8 МБ на героя; для порядка прокачки достаточно `ability-max-first-stats`).
- **Поиск игроков**: `/v1/players/steam-search` поддерживает `min_matches_played_last_30d`, `min_last_team_avg_badge`, `matches_played_weight` — можно добавить в UI фильтр «только активные / с рангом».
- **`/v1/assets/ranked-seasons`** (0.9 КБ) — подписи сезонов и `leaderboard_id` для лидерборда; `client-versions` — список версий для отладки ассетов; `colors`, `convars`, `steam-info` — справочники, для сайта ценности мало.
- **`/v1/assets/icons`** (188 КБ) и **`/images`** (1.4 МБ) — индексы файлов для скрипта синхронизации статики, не для рантайма. `/sounds`, `/models`, `/fonts` — для офлайн-задач, не для сайта.
- **`/v1/info/health`** — можно показывать индикатор доступности API в футере/на странице статуса, но не обязательно.
- **GraphQL и data lake/MCP** — если понадобится сложная выборка по матчам или ежедневный снапшот тяжёлых данных (lane/item-flow/counter), лучше делать это в GitHub Action через data lake, а на сайт класть компактный JSON. Для текущих фич хватает REST в рантайме.

### Что точно не тянуть в рантайме

| Запрос | Размер / время |
|---|---|
| `ability-order-tree?hero_id=15` | ~9.8 МБ, 2.4 с |
| `lane-matchup-stats?hero_ids=13` без `group_by` | ~9.2 МБ, 55 002 строки |
| `lane-soul-curve?hero_ids=13` без `group_by` | ~24.5 МБ |
| `item-flow-stats?hero_ids=13` | ~2.57 МБ, 4 с |
| `/v1/assets/items` целиком | ~7 МБ (уже избегаем) |
| `/v1/assets/images` | ~1.4 МБ (только для скрипта) |
| `/v1/leaderboard/{region}` | ~0.95 МБ (кэшировать и обрезать) |
| `/v1/analytics/hero-stats?bucket=avg_badge` | ~1.9 МБ (уже кэшируется) |
| `/v1/analytics/hero-counter-stats` / `hero-synergy-stats` | ~0.78 / 0.35 МБ (уже кэшируется) |
| `/v1/matches/metadata` (bulk) | ~1.2 МБ на 20 матчей (уже порциями по 10) |
| `/v1/matches/recently-fetched` | ~0.75 МБ за вызов |

### Заметки по надёжности и правам

- Новые панели героя/профиля делать независимыми (`Promise.allSettled`), с `LoadingBanner` и понятной русской ошибкой — как в фазе 1 «Героев».
- Для `lane-*` и `item-wpa-stats` предусмотреть пустое состояние: API прямо предупреждает о нестабильности/экспериментальности.
- Проверять `min_unix_timestamp` для `hero-ban-stats` и `hero-swap-stats`: данные доступны с 1 марта 2026; при более раннем фильтре поведение может отличаться.
- Данные и арты — из публичного API; права на арты героев остаются у Valve, как и сейчас в футере.
- Не копировать вёрстку/тексты deadlock-api.com или deadlocklabs.gg — использовать только идеи и открытые данные API.
