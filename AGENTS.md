# GFA statistics updates

Keep every statistic supplied in a result screenshot, including the Scoreboard TD column. Preserve the screenshot name in the game log and link confirmed aliases to the existing player ID; do not duplicate players or game appearances.

Scoreboard TDs can combine scoring types. Preserve the exact count as `Scoreboard TDs` and `Recorded TDs`; keep unsupported passing, receiving, rushing, and defensive splits unknown. Never substitute an unknown split with zero or hide the known TD count. For Box Score screenshots, `Recorded TDs` is the sum of the TD credits explicitly supplied for that player.

Every saved source statistic must be accessible from the game box score, Game Log → All stats for linked players, and season/player statistics. `Recorded TDs` must appear on player summaries when the corresponding TD split is unavailable. Do not let an unavailable split erase a known TD total.

Before publishing changes to statistics, their importer, or their display, run:

```sh
python3 scripts/verify-current-season-stats.py
node scripts/verify-stats-display.mjs
node --check current-season.js
```

Resolve validation failures before publishing. Check affected TD counts on a rendered player profile, game log, and season leaderboard. Check newly supplied statistics against the original screenshots, including supplementary rows and explicit user corrections. Do not claim a complete scoring-type split when only a combined TD column was supplied.
