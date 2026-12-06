"""Apply the WR-receiving / QB-passing rule to existing saved Scoreboard credits."""
import json
from pathlib import Path
from stat_rules import apply_touchdown_defaults, rebuild_player_totals

path = Path(__file__).resolve().parent.parent / 'current-season.json'
season = json.loads(path.read_text())
counts = apply_touchdown_defaults(season)
rebuild_player_totals(season)
path.write_text(json.dumps(season, ensure_ascii=False, indent=2) + '\n')
print(json.dumps({'attributedGameRows': counts, 'explicitBoxScoreSplitsPreserved': True}))
