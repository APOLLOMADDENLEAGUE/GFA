"""Record three Week 2 results from the commissioner's December 8 screenshots."""
import argparse
import json
from pathlib import Path

from stat_rules import apply_touchdown_defaults, rebuild_player_totals

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--destin-roster', choices=['rat-pack', 'fill-in'],
                    help='Unconfirmed roster membership stays unassigned; the game still records Rat Pack stats.')
args = parser.parse_args()
path = Path(__file__).resolve().parent.parent / 'current-season.json'
season = json.loads(path.read_text())
players = {p['id']: p for p in season['players']}

# Link these existing archive identities instead of creating renamed duplicates.
# Later reimports must not reverse a subsequent roster move or position change.
for pid, name, tid, role in [
        ('jibbs', 'Jibbs', 'red-clover', 'DB'),
        ('destin', 'Destin', 'rat-pack' if args.destin_roster == 'rat-pack' else None, 'WR')]:
    if pid not in players:
        players[pid] = {'id': pid, 'name': name, 'teamId': tid, 'position': role, 'number': None}
        season['players'].append(players[pid])
if 'thecornman13' not in players['cornman'].setdefault('aliases', []):
    players['cornman']['aliases'].append('thecornman13')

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
                       'teamId': team, 'stats': stats})
    return result


def record(game_id, scores, logs, expected, sources, passing_ints, notes):
    game = next(g for g in season['games'] if g['id'] == game_id)
    assert game['week'] == 2 and game.get('statsStatus') != 'void'
    assert game['status'] == 'scheduled' or game.get('statSources') == sources
    assert {game['homeTeamId'], game['awayTeamId']} == set(scores)
    assert len(logs) == len({log['playerId'] for log in logs}) == 14
    totals, reported = {}, {}
    for log in logs:
        log.update(gameId=game_id, statSources=sources)
        stats = log['stats']
        stats['Pass INTs'] = passing_ints.get(log['playerId'], 0)
        assert stats['Pass INTs'] <= stats['Attempts'] - stats['Completions']
    for tid in scores:
        team_rows = [log['stats'] for log in logs if log['teamId'] == tid]
        assert len(team_rows) == 7
        stats = {}
        for key in expected[tid]:
            if key == 'Total Yards':
                continue
            values = [row[key] for row in team_rows]
            total = None if any(value is None for value in values) else sum(values)
            if total is None and expected[tid][key] is not None:
                assert key == 'Blocks'
                assert sum(value for value in values if value is not None) <= expected[tid][key]
                reported.setdefault(tid, {})[key] = expected[tid][key]
                total = expected[tid][key]
            assert total == expected[tid][key], (game_id, tid, key, total, expected[tid][key])
            stats[key] = total
        stats['Total Yards'] = stats['Pass Yards'] + stats['Rush Yards']
        assert stats['Total Yards'] == expected[tid]['Total Yards']
        assert stats['Pass Yards'] == sum(row['Rec Yards'] for row in team_rows)
        assert stats['Completions'] == sum(row['Receptions'] for row in team_rows)
        opponent = next(other for other in scores if other != tid)
        assert sum(row['Pass INTs'] for row in team_rows) == expected[opponent]['INTs']
        stats['Comp %'] = f"{100 * stats['Completions'] / stats['Attempts']:.1f}%"
        totals[tid] = stats
    game.update(status='final', homeScore=scores[game['homeTeamId']],
                awayScore=scores[game['awayTeamId']], teamStats=totals,
                statSource='box-score', statSources=sources, statNotes=notes)
    if 'resultOrder' not in game:
        game['resultOrder'] = 1 + max((g.get('resultOrder', 0) for g in season['games']), default=0)
    if reported:
        game['statReportedTotals'] = reported
    season['gameLogs'] = [log for log in season['gameLogs'] if log['gameId'] != game_id] + logs


rc, pk, al, hx, ma, rp = 'red-clover', 'pink-kangaroos', 'alien', 'hexxed', 'mambas', 'rat-pack'
record('i-r06-g08', {rc: 30, pk: 52}, rows(rc, [
    ['blurry', 'Blurry', 'QB', [15, 30, 199, 2], [0, 188, 2], None, [7, 1, 0], [7, 0]],
    ['bubblegum', 'BubbleGum', 'WR', None, None, [10, 98, 41, 1], [7, 0, 2], [30, 0]],
    ['bo-blazin', 'Bo Blazin', 'WR', None, None, [3, 91, 27, 1], [12, 0, 0], [11, 1]],
    ['jibbs', 'Jibbs', 'DB', None, None, [2, 10, 0, 0], [12, 0, 5], [12, 0]],
    ['alexander', 'Alexander', 'OL', None, None, None, [6, 4, 0], [69, 2]],
    ['cornman', 'thecornman13', 'OL', None, None, None, [6, 3, 0], [68, 3]],
    ['jbknuckles', 'JBKnuckles', 'OL', None, None, None, [4, 0, 0], [69, 1]],
]) + rows(pk, [
    ['lunar', 'bus jibber', 'QB', [30, 42, 608, 6], [0, 60, 2], None, [8, 0, 2], [1, 0]],
    ['csn', 'csn', 'WR', None, None, [13, 264, 40, 4], [7, 0, 3], [3, 0]],
    ['coleworld', 'Coleworld', 'WR', [0, 1, 0, 0], None, [13, 235, 29, 1], [16, 1, 3], [6, 0]],
    ['icczz', 'Icczz', 'WR', [1, 1, 0, 0], None, [5, 109, 13, 1], [9, 1, 0], [18, 0]],
    ['ganstagary', 'Gangsta Gary', 'OL', None, None, None, [9, 1, 0], [48, 0]],
    ['punisher', 'PunisherF5', 'OL', None, None, None, [6, 2, 0], [56, 0]],
    ['yfi', 'YFI', 'OL', None, None, None, [3, 2, 0], [68, 0]],
]), {
    rc: {'Completions': 15, 'Attempts': 30, 'Total Yards': 387, 'Pass Yards': 199, 'Rush Yards': 188,
         'Tackles': 54, 'Sacks': 8, 'INTs': 7, 'Blocks': 266, 'Pancakes': 7, 'YAC': 68},
    pk: {'Completions': 31, 'Attempts': 44, 'Total Yards': 668, 'Pass Yards': 608, 'Rush Yards': 60,
         'Tackles': 58, 'Sacks': 7, 'INTs': 8, 'Blocks': 200, 'Pancakes': 0, 'YAC': 82},
}, ['Screenshot 2026-12-08 215217.webp', 'Screenshot 2026-12-08 215227.webp'],
    {'blurry': 8, 'lunar': 7}, [
        'Both screenshots are one Week 2 game. Red Clover is the left side and Pink Kangaroos the right side.',
        'Commissioner confirmed all 7 Pink Kangaroos interceptions thrown belong to Lunar; ColeWorld and Icczz threw 0. Blurry is Red Clover\'s only listed passer and threw 8.',
        'Commissioner added the existing archive player Jibbs to Red Clover. His career history and new game are linked to one identity.',
    ])

record('i-r04-g01', {al: 28, hx: 57}, rows(al, [
    ['skitso', 'SKiTSO', 'QB', [15, 24, 346, 3], [0, 103, 1], None, [7, 0, 0], [2, 1]],
    ['creamy', 'creamy', 'WR', None, None, [7, 182, -1, 2], [3, 0, 0], [12, 0]],
    ['flows', 'Flows', 'WR', None, None, [4, 92, 10, 0], [14, 0, 0], [13, 0]],
    ['ambition', 'Ambition', 'WR', None, None, [3, 59, 39, 1], [12, 0, 1], [25, 0]],
    ['loba', 'Loba', 'OL', None, None, [1, 13, 12, 0], [7, 2, 0], [54, 0]],
    ['halo', 'Halo', 'OL', None, None, None, [7, 5, 0], [56, 0]],
    ['jarebear', 'JareBear', 'OL', None, None, None, [5, 3, 0], [57, 0]],
]) + rows(hx, [
    ['mvp', 'MvP', 'QB', [23, 29, 529, 4], [0, 116, 4], None, [5, 0, 0], [6, 0]],
    ['dong', 'dongfrog', 'WR', [2, 2, 0, 0], None, [7, 182, 57, 1], [7, 1, 2], [3, 2]],
    ['conr', 'conr', 'WR', None, None, [10, 191, 10, 2], [7, 0, 2], [23, 0]],
    ['avatard', 'Avatard', 'WR', None, None, [8, 156, 14, 1], [9, 0, 0], [28, 1]],
    ['resp', 'Resp', 'OL', None, None, None, [6, 2, 0], [71, 2]],
    ['the-dave', 'The Dave', 'OL', None, None, None, [4, 3, 0], [67, 2]],
    ['chicken', 'chicken-', 'OL', None, None, None, [4, 2, 0], [59, 1]],
]), {
    al: {'Completions': 15, 'Attempts': 24, 'Total Yards': 449, 'Pass Yards': 346, 'Rush Yards': 103,
         'Tackles': 55, 'Sacks': 10, 'INTs': 1, 'Blocks': 219, 'Pancakes': 1, 'YAC': 60},
    hx: {'Completions': 25, 'Attempts': 31, 'Total Yards': 645, 'Pass Yards': 529, 'Rush Yards': 116,
         'Tackles': 42, 'Sacks': 8, 'INTs': 4, 'Blocks': 257, 'Pancakes': 8, 'YAC': 81},
}, ['sfsdfsdfsefsd.webp', 'fsegsdfsdvdsfv.webp'], {'skitso': 4, 'mvp': 1}, [
    'The commissioner identified the Mustangs cosmetic team as Hexxed. The supplementary blocking crop is part of the same game, counted once.',
    'Preserve creamy\'s -1 YAC and MvP\'s explicit split of 4 passing TDs plus 4 rushing TDs.',
    'Skitso is Alien\'s only passer and threw 4 interceptions. Hexxed\'s interception thrown belongs to MvP; dongfrog completed both of his passes.',
])

record('i-r04-g02', {ma: 51, rp: 35}, rows(ma, [
    ['jipper', 'Jipper', 'QB', [28, 45, 570, 7], [0, 99, 0], None, [7, 0, 2], [None, None]],
    ['ak41', 'AK41', 'WR', None, None, [9, 283, 122, 4], [13, 0, 2], [None, None]],
    ['sebb', 'sebb', 'WR', None, None, [12, 230, 29, 3], [12, 0, 2], [None, None]],
    ['eden', 'Eden', 'WR', None, None, [6, 57, 6, 0], [4, 1, 0], [17, 0]],
    ['meritor', 'Meritor', 'OL', None, None, [1, 0, 0, 0], [6, 3, 0], [47, 0]],
    ['whitey', 'Whitey', 'OL', None, None, None, [8, 6, 0], [49, 2]],
    ['bous', 'Bous', 'OL', None, None, None, [6, 2, 1], [59, 1]],
]) + rows(rp, [
    ['jbx', 'JBX', 'QB', [19, 30, 427, 4], [0, 192, 1], None, [3, 0, 2], [None, None]],
    ['quan', 'qua', 'WR', None, None, [5, 153, 21, 1], [12, 0, 2], [15, 0]],
    ['destin', 'Destin', 'WR', None, None, [7, 140, 20, 2], [4, 0, 0], [25, 0]],
    ['matt', 'M', 'WR', None, None, [7, 134, 79, 1], [11, 0, 0], [None, None]],
    ['sushi', 'sushi', 'OL', None, None, None, [6, 3, 0], [69, 0]],
    ['humble', 'Humble', 'OL', None, None, None, [5, 2, 0], [69, 1]],
    ['hab', 'Hab', 'OL', None, None, None, [4, 3, 0], [82, 0]],
]), {
    ma: {'Completions': 28, 'Attempts': 45, 'Total Yards': 669, 'Pass Yards': 570, 'Rush Yards': 99,
         'Tackles': 56, 'Sacks': 12, 'INTs': 7, 'Blocks': 188, 'Pancakes': None, 'YAC': 157},
    rp: {'Completions': 19, 'Attempts': 30, 'Total Yards': 619, 'Pass Yards': 427, 'Rush Yards': 192,
         'Tackles': 45, 'Sacks': 8, 'INTs': 4, 'Blocks': 271, 'Pancakes': None, 'YAC': 120},
}, ['fdsfsfdsfsdf.webp'], {'jipper': 4, 'jbx': 7}, [
    'The commissioner identified the Coolers as Mambas and Primetime as Rat Pack. These are cosmetic team names.',
    'Jipper and JBX are their teams\' only passers; interceptions thrown follow opposing defensive interceptions.',
    'AK41\'s LEFT status marks an in-game disconnection, not a roster transfer or a second appearance.',
    'Blocking/pancake rows for Jipper, AK41, Sebb, Matt (M), and JBX were cut off. Keep those individual values unavailable; reported team blocks are Mambas 188 and Rat Pack 271.',
    'Destin\'s existing archive identity is linked to this game.',
])

apply_touchdown_defaults(season)
rebuild_player_totals(season)
path.write_text(json.dumps(season, ensure_ascii=False, indent=2) + '\n')
print(json.dumps({'recorded': ['i-r06-g08', 'i-r04-g01', 'i-r04-g02'], 'playerLogsAdded': 42,
                  'archivePlayersLinked': ['jibbs', 'destin'], 'destinRoster': args.destin_roster}))
