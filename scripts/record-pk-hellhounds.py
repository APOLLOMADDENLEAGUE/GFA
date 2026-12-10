"""Record Pink Kangaroos 66–30 Hellhounds with the confirmed catch and INT split."""
import json
from pathlib import Path

from stat_rules import apply_touchdown_defaults, rebuild_player_totals

path = Path(__file__).resolve().parent.parent / 'current-season.json'
season = json.loads(path.read_text())
players = {p['id']: p for p in season['players']}
game_id = 'i-r04-g06'
sources = ['Screenshot 2026-12-09 210047.webp', 'Screenshot 2026-12-09 210055.webp']
game = next(g for g in season['games'] if g['id'] == game_id)
assert (game['homeTeamId'], game['awayTeamId'], game['week']) == ('hellhounds', 'pink-kangaroos', 2)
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


logs = rows('hellhounds', [
    ['darksubject', 'DarkSubject', 'QB', [23, 37, 364, 3], [0, 163, 1], None, [9, 2, 0], [5, 0]],
    ['davante', 'Davante', 'WR', None, None, [14, 248, 12, 1], [9, 0, 1], [8, 0]],
    ['esitt', 'Esitt™', 'WR', None, None, [3, 73, -2, 1], [11, 0, 0], [11, 0]],
    ['gaminbruh', 'GaiminBruh', 'OL', None, None, [2, 25, 6, 1], [5, 0, 2], [35, 0]],
    ['exceptionally-medicore', 'Exceptionally Mediocre', 'OL', None, None, [2, 11, 9, 0], [6, 3, 0], [71, 0]],
    ['rocket-man', 'Rocket Man', 'OL', None, None, [1, 7, 6, 0], [2, 0, 0], [78, 0]],
    ['black-fish', 'uf3', 'OL', None, None, [1, 0, 0, 0], [3, 2, 0], [60, 0]],
]) + rows('pink-kangaroos', [
    ['lunar', 'bus jibber', 'QB', [27, 34, 706, 8], [0, 50, 1], None, [10, 1, 1], [0, None]],
    ['csn', 'csn', 'WR', None, None, [12, 309, 18, 2], [14, 0, 1], [3, 0]],
    ['coleworld', 'Coleworld', 'WR', None, None, [10, 248, 107, 3], [9, 0, 3], [11, 1]],
    ['icczz', 'Icczz', 'WR', [0, 2, 0, 0], None, [5, 149, 93, 3], [6, 0, 1], [29, 0]],
    ['yfi', 'YFI', 'OL', None, None, None, [7, 5, 0], [52, 0]],
    ['marrero', 'Marrero', 'OL', None, None, None, [6, 4, 2], [57, 0]],
    ['punisher', 'PunisherF5', 'OL', None, None, None, [6, 3, 0], [57, 0]],
])
assert len(logs) == len({log['playerId'] for log in logs}) == 14
passing_ints = {'darksubject': 8, 'lunar': 2, 'icczz': 1}
for log in logs:
    log['stats']['Pass INTs'] = passing_ints.get(log['playerId'], 0)
    assert log['stats']['Pass INTs'] <= log['stats']['Attempts'] - log['stats']['Completions']

expected = {
    'hellhounds': {'Completions': 23, 'Attempts': 37, 'Pass Yards': 364, 'Rush Yards': 163,
                   'Tackles': 45, 'Sacks': 7, 'INTs': 3, 'Blocks': 268, 'Pancakes': 0, 'YAC': 31},
    'pink-kangaroos': {'Completions': 27, 'Attempts': 36, 'Pass Yards': 706, 'Rush Yards': 50,
                       'Tackles': 58, 'Sacks': 13, 'INTs': 8, 'Blocks': 209, 'Pancakes': None, 'YAC': 218},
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
    opponent = 'pink-kangaroos' if tid == 'hellhounds' else 'hellhounds'
    assert sum(row['Pass INTs'] for row in team_rows) == expected[opponent]['INTs']
    stats['Total Yards'] = stats['Pass Yards'] + stats['Rush Yards']
    stats['Comp %'] = f"{100 * stats['Completions'] / stats['Attempts']:.1f}%"
    totals[tid] = stats

game.update(status='final', homeScore=30, awayScore=66, teamStats=totals,
            statSource='box-score', statSources=sources,
            statCorrections={
                'davante': {
                    'Receptions': {'reported': 13, 'adjustment': 1, 'corrected': 14},
                    'Rec Yards': {'reported': 209, 'adjustment': 39, 'corrected': 248},
                },
                'darksubject': {'Pass Yards': {'reported': 325, 'adjustment': 39, 'corrected': 364}},
            },
            statNotes=[
                'Both screenshots are one Week 2 game. Hellhounds is the Gators cosmetic team; Pink Kangaroos is the Phantoms cosmetic team.',
                'Commissioner added 1 catch and 39 receiving yards to Davante: 14 receptions for 248 yards. DarkSubject receives the same 39 passing yards, for 364. Hellhounds has 527 total yards after this correction.',
                'Commissioner confirmed the interceptions thrown split: Lunar 2 and Icczz 1. Their defensive interceptions remain 1 each, as reported. DarkSubject, the only Hellhounds passer, threw 8 interceptions.',
                'Lunar is bus jibber; uf3 links to Black Fish; GaiminBruh links to GaminBruh. Recorded game roles are retained separately from current roster positions.',
                'Lunar\'s 0 blocks follow PK\'s reported team total and the other six blocking rows. His pancakes were not visible and remain unavailable.',
            ])
if 'resultOrder' not in game:
    game['resultOrder'] = 1 + max((g.get('resultOrder', 0) for g in season['games']), default=0)
season['gameLogs'] = [log for log in season['gameLogs'] if log['gameId'] != game_id] + logs
apply_touchdown_defaults(season)
rebuild_player_totals(season)
path.write_text(json.dumps(season, ensure_ascii=False, indent=2) + '\n')
print(json.dumps({'recorded': game_id, 'result': 'Pink Kangaroos 66–30 Hellhounds',
                  'playerLogs': len(logs), 'davante': {'receptions': 14, 'receivingYards': 248},
                  'darksubjectPassingYards': 364, 'pkInterceptionsThrown': {'lunar': 2, 'icczz': 1}}))
