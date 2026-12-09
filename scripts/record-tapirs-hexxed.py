"""Record Tapirs–Hexxed from both supplied box-score screenshots."""
import argparse
import json
from pathlib import Path

from stat_rules import apply_touchdown_defaults, rebuild_player_totals

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--mvp-interceptions', type=int, choices=[2, 3],
                    help='Commissioner-confirmed share of Hexxed\'s three interceptions thrown.')
args = parser.parse_args()

path = Path(__file__).resolve().parent.parent / 'current-season.json'
season = json.loads(path.read_text())
players = {p['id']: p for p in season['players']}
game_id = 'i-r06-g03'
sources = ['cachedMedia.jpeg', 'cachedMedia(1).jpeg']
game = next(g for g in season['games'] if g['id'] == game_id)
assert (game['homeTeamId'], game['awayTeamId'], game['week']) == ('hexxed', 'tapirs', 2)
assert game['status'] == 'scheduled' or game.get('statSources') == sources
assert game.get('statsStatus') != 'void'
if args.mvp_interceptions is None and game.get('statSources') == sources:
    previous = {log['playerId']: log['stats'].get('Pass INTs')
                for log in season['gameLogs'] if log['gameId'] == game_id}
    if previous.get('mvp') in (2, 3) and previous.get('dong') == 3 - previous['mvp']:
        args.mvp_interceptions = previous['mvp']

fields = ['Completions', 'Attempts', 'Pass Yards', 'Pass TDs', 'Pass INTs',
          'Rush Attempts', 'Rush Yards', 'Rush TDs', 'Receptions', 'Rec Yards',
          'Rec TDs', 'YAC', 'Tackles', 'Sacks', 'INTs', 'Blocks', 'Pancakes']
groups = [('Completions', 'Attempts', 'Pass Yards', 'Pass TDs'),
          ('Rush Attempts', 'Rush Yards', 'Rush TDs'),
          ('Receptions', 'Rec Yards', 'YAC', 'Rec TDs'),
          ('Tackles', 'Sacks', 'INTs'), ('Blocks', 'Pancakes')]


def rows(team, source):
    result = []
    for pid, name, role, *values in source:
        assert pid in players and len(values) == len(groups)
        stats = dict.fromkeys(fields, 0)
        stats['Games Played'] = 1
        for keys, supplied in zip(groups, values):
            if supplied is not None:
                assert len(keys) == len(supplied)
                stats.update(zip(keys, supplied))
        stats['Recorded TDs'] = sum(stats[key] for key in ('Pass TDs', 'Rush TDs', 'Rec TDs'))
        stats['Comp %'] = f"{100 * stats['Completions'] / stats['Attempts']:.1f}%" if stats['Attempts'] else None
        result.append({'playerId': pid, 'sourceName': name, 'sourcePosition': role,
                       'teamId': team, 'gameId': game_id, 'statSources': sources,
                       'stats': stats})
    return result


logs = rows('tapirs', [
    ['spoof', 'Spoof', 'QB', [9, 21, 106, 0], [0, 86, 0], None, [4, 1, 0], [2, 0]],
    ['dome', 'Dome', 'WR', None, None, [3, 53, 47, 0], [3, 3, 0], [42, 0]],
    ['crims', 'crims', 'WR', None, None, [3, 28, 9, 0], [21, 0, 1], [6, 0]],
    ['cbz', 'CBZ', 'DB', None, None, [2, 16, 1, 0], [9, 0, 2], [18, 0]],
    ['twhy', 'Twhy', 'WR', None, None, [1, 9, 4, 0], [2, 0, 0], [1, 0]],
    ['velacrus', 'Velcarus', 'OL', None, None, None, [6, 5, 0], [52, 0]],
    ['briggs', 'Briggs', 'OL', None, None, None, [0, 0, 0], [45, 1]],
]) + rows('hexxed', [
    ['mvp', 'MvP', 'QB', [29, 36, 690, 7], [0, 20, 0], None, [8, 0, 0], [0, None]],
    ['conr', 'conr', 'WR', [1, 1, 0, 0], None, [11, 192, 57, 3], [9, 1, 5], [3, 0]],
    ['dong', 'dongfrog', 'WR', [1, 2, 0, 0], [0, -61, 0], [15, 367, 50, 4], [2, 1, 4], [5, 0]],
    ['avatard', 'Avatard', 'WR', None, None, [5, 131, 35, 0], [3, 1, 0], [8, 0]],
    ['resp', 'Resp', 'OL', None, None, None, [9, 7, 1], [58, 5]],
    ['azzeatinszn', 'Azzeatinszn', 'OL', None, None, None, [6, 1, 1], [62, 2]],
    ['chicken', 'chicken-', 'OL', None, None, None, [4, 3, 0], [54, 0]],
])
assert len(logs) == len({log['playerId'] for log in logs}) == 14
by_id = {log['playerId']: log for log in logs}
by_id['spoof']['stats']['Pass INTs'] = 11
# Conr completed his only pass. The screenshots do not identify which of the
# other two passers threw Hexxed's three interceptions, so do not guess.
by_id['mvp']['stats']['Pass INTs'] = args.mvp_interceptions
by_id['dong']['stats']['Pass INTs'] = None if args.mvp_interceptions is None else 3 - args.mvp_interceptions

team_fields = ['Completions', 'Attempts', 'Pass Yards', 'Rush Yards', 'Tackles',
               'Sacks', 'INTs', 'Blocks', 'Pancakes', 'YAC']
expected = {
    'tapirs': {'Completions': 9, 'Attempts': 21, 'Total Yards': 192, 'Pass Yards': 106,
               'Rush Yards': 86, 'Tackles': 45, 'Sacks': 9, 'INTs': 3, 'Blocks': 166,
               'Pancakes': 1, 'YAC': 61},
    'hexxed': {'Completions': 31, 'Attempts': 39, 'Total Yards': 649, 'Pass Yards': 690,
               'Rush Yards': -41, 'Tackles': 41, 'Sacks': 14, 'INTs': 11, 'Blocks': 190,
               'Pancakes': None, 'YAC': 142},
}
totals = {}
for tid in expected:
    team_rows = [log['stats'] for log in logs if log['teamId'] == tid]
    assert len(team_rows) == 7
    stats = {}
    for field in team_fields:
        values = [row[field] for row in team_rows]
        stats[field] = None if any(value is None for value in values) else sum(values)
    stats['Total Yards'] = stats['Pass Yards'] + stats['Rush Yards']
    assert stats == expected[tid], (tid, stats, expected[tid])
    assert stats['Completions'] == sum(row['Receptions'] for row in team_rows)
    assert stats['Pass Yards'] == sum(row['Rec Yards'] for row in team_rows)
    stats['Comp %'] = f"{100 * stats['Completions'] / stats['Attempts']:.1f}%"
    totals[tid] = stats

notes = [
    'The commissioner identified the left side as Tapirs and the right side as Hexxed; the screenshots use Alien/Bolts cosmetic teams.',
    'Both screenshots are the same game, counted once. The second supplies the remaining blocking rows.',
    'Preserve dongfrog\'s -61 rushing yards: Hexxed has 690 passing yards, -41 rushing yards, and 649 total yards.',
    'Spoof is Tapirs\' only listed passer; his 11 interceptions thrown follow Hexxed\'s defensive total.',
    'MvP\'s 0 blocks follow the reported Hexxed team total and all six other blocking rows. His pancakes were not visible and remain unavailable.',
]
if args.mvp_interceptions is None:
    notes.append('Hexxed threw 3 interceptions. The MvP/dongfrog split is unconfirmed, so their individual passing INTs remain unavailable; Conr completed his only pass.')
else:
    notes.append(f'Commissioner confirmed the Hexxed interceptions thrown: MvP {args.mvp_interceptions}, dongfrog {3 - args.mvp_interceptions}; Conr completed his only pass.')

game.update(status='final', homeScore=52, awayScore=0, teamStats=totals,
            statSource='box-score', statSources=sources, statNotes=notes)
if 'resultOrder' not in game:
    game['resultOrder'] = 1 + max((g.get('resultOrder', 0) for g in season['games']), default=0)
season['gameLogs'] = [log for log in season['gameLogs'] if log['gameId'] != game_id] + logs
apply_touchdown_defaults(season)
rebuild_player_totals(season)
path.write_text(json.dumps(season, ensure_ascii=False, indent=2) + '\n')
print(json.dumps({'recorded': game_id, 'week': game['week'], 'result': 'Hexxed 52–0 Tapirs',
                  'playerLogs': len(logs), 'mvpInterceptions': args.mvp_interceptions}))
