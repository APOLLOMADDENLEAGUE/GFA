# GFA statistics updates

Keep every statistic supplied in a result screenshot, including the Scoreboard TD column. Preserve the screenshot name in the game log and link confirmed aliases to the existing player ID; do not duplicate players or game appearances.

Scoreboard TDs can combine scoring types. Preserve the exact count as `Scoreboard TDs` and `Recorded TDs`; keep unsupported passing, receiving, rushing, and defensive splits unknown. Never substitute an unknown split with zero or hide the known TD count. For Box Score screenshots, `Recorded TDs` is the sum of the TD credits explicitly supplied for that player.

Every saved source statistic must be accessible from the game box score, Game Log → All stats for linked players, and season/player statistics. Preserve known TD totals, but never add a second "Recorded TD" column alongside the regular TD column in a position table. Keep internal provenance fields out of public column headings. If a combined TD count is shown in the single TD column because its type is unknown, mark it with an asterisk and explain that limitation. Explicit scoring breakdowns must identify passing, receiving, and rushing separately.

YAC must show its exact supplied value, including zero or a negative value. When YAC was not supplied, show N/A with a source-availability explanation; never invent zero. The Seasons 1–4 archive currently has no YAC field, and Scoreboard-only screenshots do not supply it. Verify the archived table, current-season row, and game log separately on mobile; numeric rendering alone does not establish a clear or correct table layout.

Career statistics include all recorded regular seasons, including the active season exactly once. Overview career summaries, their season table and total, Stats career totals, and the Career tab must agree. Show the active season as a separate row when it has recorded statistics. Recalculate averages and completion percentages from combined counts; never add percentages or average season averages. Keep incomplete career YAC unknown when any included season lacks it.

Honor league rulings. Alien–Nobles (`i-r01-g01`) is an awarded Nobles win with all team and player statistics void. Awarded results count as a win/loss in standings, schedules, and team pages, even without numeric scores. Do not invent a forfeit score or retain the overturned score in points totals. Voided game logs must not appear in active game logs or season/career totals, including games played for player stats; rebuild aggregates from the remaining valid games. Keep the ruling visible on the result page and do not restore voided statistics when reimporting screenshots.

December 4 results are imported by `scripts/record-dec04-results.py`. Preserve the confirmed identities: Sparks/Spxrks/yak is on Pink Kangaroos; Marrero is on PK and links to his archive; Dootmean and JBL (alias sjw) are on Ghost; CBZ moved to Tapirs. Keep a game's recorded team separate from a player's current roster. Tapirs–Pink Flamingos (`i-r02-g07`) combines two crash/restart parts into one appearance per player, with the corrected 33–26 score and one fewer Spoof passing TD and Goodbadugly receiving TD from the first part. Retain documented source discrepancies and reported team totals when individual rows were cut off; do not invent the missing player split. Against Burger People, all three Hexxed passing interceptions belong to MvP. Player summaries must preserve known combined TD credits even when the roster position's typed TD count is zero (Club's QB/WR case).

Team statistics in `season-stats.js` use valid game's `teamStats[teamId]` and, only for missing fields, complete game-log snapshots keyed by both `gameId` and recorded `teamId`. Never sum current roster player aggregates. Transfers must leave all team totals unchanged. Yards allowed come from the opponent's saved game totals. Awarded decisions affect W/L and decision GP; voided games add no statistics or per-game denominator. Unknown or incomplete fields stay unknown. Typed TD leaders exclude incomplete splits and disclose the unavailable player count; total TD credits stay accessible. `stats-sort.js` provides keyboard-accessible column sorting across statistics tables, with unknown values last in either direction and career totals fixed in the footer.

Player averages and efficiency metrics are derived at display time in `season-stats.js` from saved counting totals. Season/career tables and profiles must agree. Divide combined career totals, never sum rates or average season averages. Missing numerators, missing denominators, and zero/nonpositive denominators produce N/A; known zero numerators remain zero. Do not infer rushing attempts or TD splits. Preserve negative YAC. Sort rates using unrounded numeric values, with unavailable rates last in either direction. Keep active-season totals and recorded game appearances unchanged.

Before publishing changes to statistics, their importer, or their display, run:

```sh
python3 scripts/verify-current-season-stats.py
node scripts/verify-stats-display.mjs
node scripts/verify-team-stats.mjs
node scripts/verify-league-features.mjs
node --check current-season.js
```

Resolve validation failures before publishing. Check affected TD counts on a rendered player profile, game log, and season leaderboard. Check newly supplied statistics against the original screenshots, including supplementary rows and explicit user corrections. Do not claim a complete scoring-type split when only a combined TD column was supplied.

League exploration in `league-features.js` uses the same source data. Single-game records cover Season I only; archive player game logs are unavailable. Season/career records and comparisons merge confirmed aliases and include the active season once. Unknown totals are excluded and disclosed. Chart gaps remain gaps, including negative YAC. Matchup ranks use game-owned team totals. Never invent kickoff times, transfer dates, historical roster continuity, or missing TD splits. Confirmed roster moves currently recorded are Spxrks from Hexxed to Pink Kangaroos and CBZ from Ghost to Tapirs. Preserve the four primary navigation items.
