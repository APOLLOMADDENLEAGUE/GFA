"""Record Ghost 33–25 Hexxed, including the commissioner's Ralstoc correction."""
import json
from pathlib import Path

from stat_rules import apply_touchdown_defaults, rebuild_player_totals

path = Path(__file__).resolve().parent.parent / 'current-season.json'
season = json.loads(path.read_text())
players = {p['id']: p for p in season['players']}
game_id = 'i-r05-g02'
sources = ['fdsfsdfwqsdewfwef.webp', 'dsfsdcdcwecwe.webp']
game = next(g for g in season['games'] if g['id'] == game_id)
assert (game['homeTeamId'], game['awayTeamId'], game['week']) == ('ghost', 'hexxed', 2)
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


logs = rows('hexxed', [
    ['mvp', 'MvP', 'QB', [22, 28, 384, 1], [0, 107, 2], None, [8, 0, 3], [4, 0]],
    ['conr', 'conr', 'WR', None, None, [7, 177, 13, 1], [7, 0, 0], [12, 0]],
    ['dong', 'dongfrog', 'WR', None, None, [9, 130, 45, 0], [3, 0, 0], [5, 0]],
    ['avatard', 'Avatard', 'WR', None, None, [5, 73, 9, 0], [5, 0, 1], [29, 1]],
    ['resp', 'Resp', 'OL', None, None, [1, 4, 5, 0], [7, 6, 0], [57, 2]],
    ['azzeatinszn', 'Azzeatinszn', 'OL', None, None, None, [6, 2, 0], [58, 2]],
    ['chicken', 'chicken-', 'OL', None, None, None, [7, 3, 0], [51, 1]],
]) + rows('ghost', [
    ['gunslinger', 'Gunslinger', 'QB', [24, 34, 388, 4], [0, 36, 1], None, [10, 1, 1], [0, None]],
    ['juju', 'juju', 'WR', None, None, [8, 142, 75, 1], [9, 0, 0], [30, 0]],
    ['dootmean', 'Dootmean', 'WR', None, None, [6, 103, 0, 2], [9, 0, 0], [15, 1]],
    ['ralstoc', 'Ralstoc', 'WR', None, None, [4, 66, 29, 1], [8, 0, 5], [6, 0]],
    ['avrell-reese', 'Arvell Reese', 'WR', None, None, [5, 66, 27, 0], [8, 5, 0], [38, 0]],
    ['deion', 'Deion Sandals', 'OL', None, None, [1, 11, 11, 0], [8, 3, 0], [52, 0]],
    ['cheesecake', 'cheesecake', 'OL', None, None, None, [3, 1, 0], [47, 0]],
])
assert len(logs) == len({log['playerId'] for log in logs}) == 14
for log in logs:
    if log['playerId'] == 'mvp':
        log['stats']['Pass INTs'] = 6
    elif log['playerId'] == 'gunslinger':
        log['stats']['Pass INTs'] = 4
    assert log['stats']['Pass INTs'] <= log['stats']['Attempts'] - log['stats']['Completions']

expected = {
    'hexxed': {'Completions': 22, 'Attempts': 28, 'Pass Yards': 384, 'Rush Yards': 107,
               'Tackles': 43, 'Sacks': 11, 'INTs': 4, 'Blocks': 216, 'Pancakes': 6, 'YAC': 72},
    'ghost': {'Completions': 24, 'Attempts': 34, 'Pass Yards': 388, 'Rush Yards': 36,
              'Tackles': 55, 'Sacks': 10, 'INTs': 6, 'Blocks': 188, 'Pancakes': None, 'YAC': 142},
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
    opponent = 'ghost' if tid == 'hexxed' else 'hexxed'
    assert sum(row['Pass INTs'] for row in team_rows) == expected[opponent]['INTs']
    stats['Total Yards'] = stats['Pass Yards'] + stats['Rush Yards']
    stats['Comp %'] = f"{100 * stats['Completions'] / stats['Attempts']:.1f}%"
    totals[tid] = stats

game.update(status='final', homeScore=33, awayScore=25, teamStats=totals,
            statSource='box-score', statSources=sources,
            statCorrections={'ralstoc': {'INTs': {'reported': 4, 'adjustment': 1, 'corrected': 5}}},
            statNotes=[
                'Both screenshots are one Week 2 game. Hexxed is the Coolers cosmetic team; Ghost is the Embers cosmetic team.',
                'Commissioner added 1 interception to Ralstoc: the screenshot shows 4, corrected to 5. Ghost has 6 team interceptions instead of the screenshot total of 5.',
                'Each team has one listed passer. MvP threw 6 interceptions after the commissioner correction; Gunslinger threw 4.',
                'Gunslinger\'s 0 blocks follow Ghost\'s reported team total and the other six blocking rows. His pancakes were not visible and remain unavailable.',
            ])
if 'resultOrder' not in game:
    game['resultOrder'] = 1 + max((g.get('resultOrder', 0) for g in season['games']), default=0)
season['gameLogs'] = [log for log in season['gameLogs'] if log['gameId'] != game_id] + logs
apply_touchdown_defaults(season)
rebuild_player_totals(season)
path.write_text(json.dumps(season, ensure_ascii=False, indent=2) + '\n')
print(json.dumps({'recorded': game_id, 'result': 'Ghost 33–25 Hexxed',
                  'playerLogs': len(logs), 'ralstocInterceptions': 5, 'ghostInterceptions': 6}))
