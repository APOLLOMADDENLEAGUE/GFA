"""Record Burger People 39–36 Primetime and retain the Jettatron identity basis."""
import argparse
import json
from pathlib import Path

from stat_rules import apply_touchdown_defaults, rebuild_player_totals

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--jettatron-player-id', help='Existing player ID for the screenshot name')
parser.add_argument('--infer-roster-alias', action='store_true', help='Keep identity confirmation pending and do not add a global alias')
args = parser.parse_args()
path = Path(__file__).resolve().parent.parent / 'current-season.json'
season = json.loads(path.read_text())
players = {p['id']: p for p in season['players']}
game_id = 'i-r06-g07'
sources = ['cachedMedia(2).jpeg']
game = next(g for g in season['games'] if g['id'] == game_id)
assert (game['homeTeamId'], game['awayTeamId'], game['week']) == ('the-burger-people', 'primetime', 2)
assert game['status'] == 'scheduled' or game.get('statSources') == sources
assert game.get('statsStatus') != 'void'
prior = next((log['playerId'] for log in season['gameLogs']
              if log['gameId'] == game_id and log.get('sourceName') == 'Jettatron'), None)
jettatron = args.jettatron_player_id or prior
if jettatron not in players:
    parser.error('Supply --jettatron-player-id to identify the screenshot row.')
if prior and args.jettatron_player_id and prior != args.jettatron_player_id:
    parser.error('The supplied identity conflicts with the saved confirmed game log.')
identity_pending = args.infer_roster_alias or (not args.jettatron_player_id and game.get('statIdentityNotes', {}).get(jettatron, {}).get('status') == 'pending-confirmation')
if not identity_pending and players[jettatron]['name'] != 'Jettatron':
    aliases = players[jettatron].setdefault('aliases', [])
    if 'Jettatron' not in aliases:
        aliases.append('Jettatron')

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


logs = rows('the-burger-people', [
    ['miskie', 'Miskie', 'QB', [19, 27, 361, 3], [0, 154, 2], None, [9, 1, 1], [None, None]],
    [jettatron, 'Jettatron', 'WR', None, None, [8, 219, 48, 2], [11, 0, 1], [11, 0]],
    ['bobbittoo', 'Bobbittoo', 'WR', None, None, [6, 84, 40, 0], [5, 0, 0], [31, 0]],
    ['thunder', 'Thunder', 'WR', None, None, [5, 58, 8, 1], [5, 0, 0], [None, None]],
    ['levelingleo', '[BP] LevelingLeo', 'OL', None, None, None, [5, 4, 0], [63, 0]],
    ['2tacos', 'Mc2Tacos', 'OL', None, None, None, [4, 3, 0], [60, 0]],
    ['mcburger', 'McBurger', 'OL', None, None, None, [2, 0, 0], [63, 2]],
]) + rows('primetime', [
    ['yoloswag', 'yoloswag', 'QB', [18, 31, 337, 5], [0, 54, 0], None, [14, 5, 0], [None, None]],
    ['nick-chubb', 'Nick Chubb', 'WR', None, None, [8, 155, 22, 2], [15, 0, 1], [9, 1]],
    ['papa-shock', 'Papa Shock', 'WR', None, None, [6, 109, 0, 3], [3, 0, 0], [None, None]],
    ['tco', 'tco', 'WR', None, None, [4, 73, 21, 0], [7, 0, 1], [20, 0]],
    ['buff-bagwell', 'Buff Bagwell', 'OL', None, None, None, [6, 0, 0], [48, 0]],
    ['hamps', 'HAMPS', 'OL', None, None, None, [4, 3, 0], [43, 0]],
    ['srt-omg-ryu-line', 'SRT OMG!', 'OL', None, None, None, [2, 0, 0], [48, 0]],
])
assert len(logs) == len({log['playerId'] for log in logs}) == 14
for log in logs:
    if log['playerId'] in ['miskie', 'yoloswag']:
        log['stats']['Pass INTs'] = 2
    assert log['stats']['Pass INTs'] <= log['stats']['Attempts'] - log['stats']['Completions']

expected = {
    'the-burger-people': {'Completions': 19, 'Attempts': 27, 'Pass Yards': 361, 'Rush Yards': 154,
                         'Tackles': 41, 'Sacks': 8, 'INTs': 2, 'Blocks': 240, 'Pancakes': None, 'YAC': 96},
    'primetime': {'Completions': 18, 'Attempts': 31, 'Pass Yards': 337, 'Rush Yards': 54,
                  'Tackles': 51, 'Sacks': 8, 'INTs': 2, 'Blocks': 176, 'Pancakes': None, 'YAC': 43},
}
reported = {'the-burger-people': {'Blocks': 240}, 'primetime': {'Blocks': 176}}
totals = {}
for tid in expected:
    team_rows = [log['stats'] for log in logs if log['teamId'] == tid]
    assert len(team_rows) == 7
    stats = {}
    for key, target in expected[tid].items():
        values = [row[key] for row in team_rows]
        stats[key] = None if any(value is None for value in values) else sum(values)
        if key in reported[tid]:
            assert stats[key] is None and sum(value for value in values if value is not None) <= target
            stats[key] = reported[tid][key]
        assert stats[key] == target, (tid, key, stats[key], target)
    assert stats['Pass Yards'] == sum(row['Rec Yards'] for row in team_rows)
    assert stats['Completions'] == sum(row['Receptions'] for row in team_rows)
    assert sum(row['Pass TDs'] for row in team_rows) == sum(row['Rec TDs'] for row in team_rows)
    opponent = 'primetime' if tid == 'the-burger-people' else 'the-burger-people'
    assert sum(row['Pass INTs'] for row in team_rows) == expected[opponent]['INTs']
    stats['Total Yards'] = stats['Pass Yards'] + stats['Rush Yards']
    stats['Comp %'] = f"{100 * stats['Completions'] / stats['Attempts']:.1f}%"
    totals[tid] = stats

game.update(status='final', homeScore=39, awayScore=36, teamStats=totals,
            statSource='box-score', statSources=sources, statReportedTotals=reported,
            statIdentityNotes={jettatron: {
                'sourceName': 'Jettatron',
                'basis': 'matching-roster-and-name' if identity_pending else 'commissioner-confirmed',
                'status': 'pending-confirmation' if identity_pending else 'confirmed',
            }},
            statNotes=[
                'This screenshot is one Week 2 game. Burger People is the Vanguard cosmetic team; Primetime is the Primetime cosmetic team.',
                (f'Jettatron is linked to {players[jettatron]["name"]} based on the matching roster and name, pending commissioner confirmation. The screenshot name is retained.' if identity_pending else f'The commissioner confirmed that Jettatron is the existing player {players[jettatron]["name"]}. Their existing player ID and archive history are retained.'),
                'Each team has one listed passer. Miskie and Yoloswag each threw 2 interceptions, matching the opposing defensive total.',
                'Blocking/pancake rows for Miskie, Thunder, Yoloswag and Papa Shock are cut off and remain unavailable. Reported team block totals are retained at 240 for Burger People and 176 for Primetime without inventing the missing individual split.',
                'The screenshot explicitly identifies Miskie\'s 3 passing and 2 rushing TDs, Yoloswag\'s 5 passing and 0 rushing TDs, and every receiving TD. Recorded game roles remain separate from current roster positions.',
            ])
if 'resultOrder' not in game:
    game['resultOrder'] = 1 + max((g.get('resultOrder', 0) for g in season['games']), default=0)
season['gameLogs'] = [log for log in season['gameLogs'] if log['gameId'] != game_id] + logs
apply_touchdown_defaults(season)
rebuild_player_totals(season)
path.write_text(json.dumps(season, ensure_ascii=False, indent=2) + '\n')
print(json.dumps({'recorded': game_id, 'result': 'Burger People 39–36 Primetime',
                  'playerLogs': len(logs), 'jettatronPlayerId': jettatron,
                  'reportedBlocks': reported}))
