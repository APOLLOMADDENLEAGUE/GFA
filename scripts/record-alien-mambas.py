"""Record Alien 32–30 Mambas, including the supplementary blocking rows."""
import json
from pathlib import Path

from stat_rules import apply_touchdown_defaults, rebuild_player_totals

path = Path(__file__).resolve().parent.parent / 'current-season.json'
season = json.loads(path.read_text())
players = {p['id']: p for p in season['players']}
game_id = 'i-r05-g01'
sources = ['image.png', 'image(1).png']
game = next(g for g in season['games'] if g['id'] == game_id)
assert (game['homeTeamId'], game['awayTeamId'], game['week']) == ('alien', 'mambas', 2)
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


logs = rows('alien', [
    ['djkay', 'DJKay', 'QB', [14, 26, 199, 1], [0, 164, 3], None, [3, 0, 0], [0, None]],
    ['creamy', 'creamy', 'WR', None, None, [7, 141, 29, 0], [6, 0, 0], [16, 0]],
    ['flows', 'Flows', 'WR', None, None, [6, 49, 8, 1], [14, 1, 3], [10, 0]],
    ['ambition', 'Ambition', 'DB', None, None, [1, 9, 0, 0], [13, 0, 1], [23, 0]],
    ['loba', 'Loba', 'OL', None, None, None, [7, 5, 0], [55, 0]],
    ['cambria', 'Cambria', 'OL', None, None, None, [6, 5, 0], [62, 0]],
    ['halo', 'Halo', 'OL', None, None, None, [5, 3, 0], [55, 0]],
]) + rows('mambas', [
    ['jipper', 'Jipper', 'QB', [26, 36, 483, 3], [0, 70, 1], None, [13, 1, 2], [1, 0]],
    ['sebb', 'sebb', 'WR', None, None, [13, 260, 52, 2], [10, 0, 2], [7, 0]],
    ['ak41', 'AK41', 'WR', None, None, [11, 194, 46, 1], [5, 0, 0], [6, 0]],
    ['bous', 'Bous', 'OL', None, None, [2, 29, 7, 0], [4, 1, 0], [38, 0]],
    ['whitey', 'Whitey', 'OL', None, None, None, [10, 5, 0], [55, 0]],
    ['manwich01', 'manwich01', 'OL', None, None, None, [3, 2, 0], [62, 0]],
    ['flashover', 'Flashover', 'OL', None, None, None, [1, 0, 0], [66, 1]],
])
assert len(logs) == len({log['playerId'] for log in logs}) == 14
for log in logs:
    if log['playerId'] in ['djkay', 'jipper']:
        log['stats']['Pass INTs'] = 4
    assert log['stats']['Pass INTs'] <= log['stats']['Attempts'] - log['stats']['Completions']

expected = {
    'alien': {'Completions': 14, 'Attempts': 26, 'Pass Yards': 199, 'Rush Yards': 164,
              'Tackles': 54, 'Sacks': 14, 'INTs': 4, 'Blocks': 221, 'Pancakes': None, 'YAC': 37},
    'mambas': {'Completions': 26, 'Attempts': 36, 'Pass Yards': 483, 'Rush Yards': 70,
               'Tackles': 46, 'Sacks': 9, 'INTs': 4, 'Blocks': 235, 'Pancakes': 1, 'YAC': 105},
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
    opponent = 'mambas' if tid == 'alien' else 'alien'
    assert sum(row['Pass INTs'] for row in team_rows) == expected[opponent]['INTs']
    stats['Total Yards'] = stats['Pass Yards'] + stats['Rush Yards']
    stats['Comp %'] = f"{100 * stats['Completions'] / stats['Attempts']:.1f}%"
    totals[tid] = stats

game.update(status='final', homeScore=32, awayScore=30, teamStats=totals,
            statSource='box-score', statSources=sources,
            statNotes=[
                'Both screenshots are one Week 2 game. Mambas is the Bolts cosmetic team; Alien is the Alien cosmetic team.',
                'The supplementary crop supplies Flows\' 10 blocks, AK41\'s 6 blocks and Jipper\'s 1 block. Repeated Ambition, creamy and Sebb rows count once.',
                'Each team has one listed passer. DJKay and Jipper each threw 4 interceptions, matching the opposing defensive total.',
                'DJKay played QB and Ambition played DB in this game. Their current FLEX and WR roster positions stay separate from those recorded roles.',
                'DJKay\'s 0 blocks follow Alien\'s reported team total and the other six blocking rows. His pancakes were not visible and remain unavailable.',
            ])
if 'resultOrder' not in game:
    game['resultOrder'] = 1 + max((g.get('resultOrder', 0) for g in season['games']), default=0)
season['gameLogs'] = [log for log in season['gameLogs'] if log['gameId'] != game_id] + logs
apply_touchdown_defaults(season)
rebuild_player_totals(season)
path.write_text(json.dumps(season, ensure_ascii=False, indent=2) + '\n')
print(json.dumps({'recorded': game_id, 'result': 'Alien 32–30 Mambas',
                  'playerLogs': len(logs), 'teamTotals': {tid: totals[tid]['Total Yards'] for tid in totals},
                  'passingInterceptions': {'djkay': 4, 'jipper': 4}}))
