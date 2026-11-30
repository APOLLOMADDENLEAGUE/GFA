"""Build the initial Season I draw. Refuse to replace a published schedule."""
import json
import random
from pathlib import Path

root = Path(__file__).resolve().parent.parent
path = root / 'current-season.json'
season = json.loads(path.read_text())
teams = [team['id'] for team in season['teams']]
assert len(teams) == len(set(teams)) == 16, 'Season I requires 16 teams'
assert not season['games'], 'A schedule already exists; do not overwrite it'
random.Random('GFA Season I | 2026-12-01').shuffle(teams)
season['schedule'] = {
    'format': 'single-round-robin',
    'gamesPerTeam': 15,
    'gamesPerWeek': 3,
    'startsOn': '2026-12-01',
    'endsOn': '2027-01-10',
    'weeks': [
        {'number': 1, 'startsOn': '2026-12-01', 'endsOn': '2026-12-06'},
        {'number': 2, 'startsOn': '2026-12-07', 'endsOn': '2026-12-13'},
        {'number': 3, 'startsOn': '2026-12-14', 'endsOn': '2026-12-19'},
        {'number': 4, 'startsOn': '2026-12-28', 'endsOn': '2027-01-03'},
        {'number': 5, 'startsOn': '2027-01-04', 'endsOn': '2027-01-10'},
    ],
    'breaks': [
        {'name': 'Christmas break', 'startsOn': '2026-12-20', 'endsOn': '2026-12-26'},
    ],
}

# The circle method partitions every pair into 15 disjoint rounds.
# Alternating the fixed pairing and the other pairing slots balances home/away.
rotation = teams[:]
for round_index in range(15):
    for slot in range(8):
        home, away = rotation[slot], rotation[-1 - slot]
        if (slot == 0 and round_index % 2) or (slot > 0 and slot % 2):
            home, away = away, home
        season['games'].append({
            'id': f'i-r{round_index + 1:02d}-g{slot + 1:02d}',
            'week': round_index // 3 + 1,
            'round': round_index + 1,
            'date': None,
            'homeTeamId': home,
            'awayTeamId': away,
            'status': 'scheduled',
            'homeScore': None,
            'awayScore': None,
        })
    rotation = [rotation[0], rotation[-1], *rotation[1:-1]]

path.write_text(json.dumps(season, ensure_ascii=False, indent=2) + '\n')
print('Built 120 games across five playing weeks. Run the independent verifier before publishing.')
