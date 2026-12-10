"""Record Red Clover 33–32 Old Timers with Blurry's extra 10 rushing yards."""
import json
from pathlib import Path

from stat_rules import apply_touchdown_defaults, rebuild_player_totals

path = Path(__file__).resolve().parent.parent / 'current-season.json'
season = json.loads(path.read_text())
players = {p['id']: p for p in season['players']}
game_id = 'i-r04-g07'
sources = ['image(2).png', 'image(3).png']
game = next(g for g in season['games'] if g['id'] == game_id)
assert (game['homeTeamId'], game['awayTeamId'], game['week']) == ('red-clover', 'old-timers', 2)
assert game['status'] == 'scheduled' or game.get('statSources') == sources
assert game.get('statsStatus') != 'void'

fields = ['Completions', 'Attempts', 'Pass Yards', 'Pass TDs', 'Pass INTs',
          'Rush Attempts', 'Rush Yards', 'Rush TDs', 'Receptions', 'Rec Yards',
          'Rec TDs', 'YAC', 'Tackles', 'Sacks', 'INTs', 'Blocks', 'Pancakes']
groups = [('Completions', 'Attempts', 'Pass Yards', 'Pass TDs'),
          ('Rush Attempts', 'Rush Yards', 'Rush TDs'),
          ('Receptions', 'Rec Yards', 'YAC', 'Rec TDs'),
          ('Tackles', 'Sacks', 'INTs'), ('Blocks', 'Pancakes')]


def rows(tid, source):
    result = []
    for pid, name, role, *values in source:
        assert pid in players and len(values) == len(groups)
        stats = dict.fromkeys(fields, 0)
        stats['Games Played'] = 1
        for keys, supplied in zip(groups, values):
            if supplied is not None:
                assert len(keys) == len(supplied)
                stats.update(zip(keys, supplied))
        stats['Recorded TDs'] = sum(stats[key] for key in ['Pass TDs', 'Rush TDs', 'Rec TDs'])
        stats['Comp %'] = f"{100 * stats['Completions'] / stats['Attempts']:.1f}%" if stats['Attempts'] else None
        result.append({'playerId': pid, 'sourceName': name, 'sourcePosition': role,
                       'teamId': tid, 'gameId': game_id, 'statSources': sources, 'stats': stats})
    return result


logs = rows('red-clover', [
    ['blurry', 'Blurry', 'QB', [18, 28, 387, 4], [0, 159, 1], None, [11, 6, 0], [13, None]],
    ['bubblegum', 'BubbleGum', 'WR', None, None, [3, 127, 120, 2], [11, 1, 1], [63, 1]],
    ['cj', 'CJ', 'WR', None, None, [8, 113, 14, 1], [5, 0, 0], [35, 0]],
    ['captain-smith-njigba', '[RC] Captain Smith-Njigba', 'WR', None, None, [4, 94, 6, 1], [5, 0, 1], [13, None]],
    ['bo-blazin', 'Bo Blazin', 'WR', None, None, [3, 53, 7, 0], [11, 0, 2], [12, None]],
    ['alexander', 'Alexander', 'OL', None, None, None, [3, 2, 0], [61, 3]],
    ['jbknuckles', 'JBKnuckles', 'OL', None, None, None, [1, 1, 0], [51, 0]],
]) + rows('old-timers', [
    ['how11e', 'How11e', 'QB', [19, 29, 368, 5], [0, 93, 0], None, [13, 0, 1], [1, None]],
    ['aquas', 'Aquas', 'WR', None, None, [10, 223, 26, 3], [6, 0, 2], [12, None]],
    ['jig', 'Jig', 'WR', None, None, [6, 86, 35, 1], [5, 1, 0], [34, 0]],
    ['ethan', 'Ethan', 'WR', None, None, [3, 59, 0, 1], [10, 0, 1], [16, 0]],
    ['pants', 'Pants', 'OL', None, None, None, [6, 3, 0], [48, 0]],
    ['stach', 'Stach', 'OL', None, None, None, [6, 2, 0], [47, 0]],
    ['kalios', 'Kalios', 'OL', None, None, None, [5, 4, 0], [53, 1]],
])
credits = {
    'blurry': (5, 2440), 'bubblegum': (2, 1510), 'alexander': (0, 1185),
    'bo-blazin': (0, 899), 'jbknuckles': (0, 820), 'cj': (1, 800),
    'captain-smith-njigba': (1, 741), 'how11e': (5, 2000), 'aquas': (3, 1218),
    'kalios': (0, 1160), 'pants': (0, 1055), 'stach': (0, 950),
    'jig': (1, 800), 'ethan': (1, 695),
}
assert len(logs) == len({log['playerId'] for log in logs}) == 14
for log in logs:
    stats = log['stats']
    stats['Scoreboard TDs'], stats['Game Score'] = credits[log['playerId']]
    assert stats['Scoreboard TDs'] == stats['Recorded TDs']
    if log['playerId'] in ['blurry', 'how11e']:
        stats['Pass INTs'] = 4
    assert stats['Pass INTs'] <= stats['Attempts'] - stats['Completions']

expected = {
    'red-clover': {'Completions': 18, 'Attempts': 28, 'Pass Yards': 387, 'Rush Yards': 159,
                   'Tackles': 47, 'Sacks': 10, 'INTs': 4, 'Blocks': 248, 'Pancakes': None, 'YAC': 147},
    'old-timers': {'Completions': 19, 'Attempts': 29, 'Pass Yards': 368, 'Rush Yards': 93,
                   'Tackles': 51, 'Sacks': 10, 'INTs': 4, 'Blocks': 211, 'Pancakes': None, 'YAC': 61},
}
totals = {}
for tid in expected:
    team_rows = [log['stats'] for log in logs if log['teamId'] == tid]
    assert len(team_rows) == 7
    stats = {}
    for key, target in expected[tid].items():
        values = [row[key] for row in team_rows]
        stats[key] = None if any(value is None for value in values) else sum(values)
        assert stats[key] == target, (tid, key, stats[key], target)
    assert stats['Pass Yards'] == sum(row['Rec Yards'] for row in team_rows)
    assert stats['Completions'] == sum(row['Receptions'] for row in team_rows)
    assert sum(row['Pass TDs'] for row in team_rows) == sum(row['Rec TDs'] for row in team_rows)
    opponent = 'old-timers' if tid == 'red-clover' else 'red-clover'
    assert sum(row['Pass INTs'] for row in team_rows) == expected[opponent]['INTs']
    stats['Total Yards'] = stats['Pass Yards'] + stats['Rush Yards']
    stats['Comp %'] = f"{100 * stats['Completions'] / stats['Attempts']:.1f}%"
    totals[tid] = stats

game.update(status='final', homeScore=33, awayScore=32, teamStats=totals,
            statSource='box-score', statSources=sources,
            statCorrections={'blurry': {'Rush Yards': {'reported': 149, 'adjustment': 10, 'corrected': 159}}},
            statNotes=[
                'The Box Score and Scoreboard screenshots describe one Week 2 game. Red Clover is the Coolers cosmetic team; Old Timers is the Pharaohs cosmetic team.',
                'Commissioner added 10 rushing yards to Blurry: 149 becomes 159. Red Clover\'s corrected total offense is 546 yards instead of 536.',
                'Explicit Box Score splits take priority over combined Scoreboard TD credits: Blurry has 4 passing and 1 rushing TD; How11e has 5 passing and 0 rushing TDs. Scoreboard TD credits and game scores are retained.',
                'The Scoreboard supplies the cut-off blocking counts for Blurry (13), Bo Blazin (12), Captain Smith-Njigba (13), Aquas (12) and How11e (1). Their pancakes were not visible and remain unavailable.',
                'Each team has one listed passer. Blurry and How11e each threw 4 interceptions, matching the opposing defensive total.',
            ])
if 'resultOrder' not in game:
    game['resultOrder'] = 1 + max((g.get('resultOrder', 0) for g in season['games']), default=0)
season['gameLogs'] = [log for log in season['gameLogs'] if log['gameId'] != game_id] + logs
apply_touchdown_defaults(season)
rebuild_player_totals(season)
path.write_text(json.dumps(season, ensure_ascii=False, indent=2) + '\n')
print(json.dumps({'recorded': game_id, 'result': 'Red Clover 33–32 Old Timers',
                  'playerLogs': len(logs), 'blurryRushingYards': 159, 'redCloverTotalYards': 546}))
