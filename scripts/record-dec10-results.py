"""Record the three supplied Week 2 results without guessing missing stat splits."""
import argparse
import json
from pathlib import Path

from stat_rules import apply_touchdown_defaults, rebuild_player_totals

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--pk-interceptions', type=json.loads,
                    help='Confirmed counts keyed by lunar, coleworld, csn and spxrks; yfi is 0 from 1/1.')
parser.add_argument('--flamingos-roster', choices=['pink-flamingos', 'fill-in'],
                    help='Confirmed membership for Itachi, Charlemagne, Demystify and Stimp.')
args = parser.parse_args()
path = Path(__file__).resolve().parent.parent / 'current-season.json'
season = json.loads(path.read_text())
players = {p['id']: p for p in season['players']}
pk_game = next(g for g in season['games'] if g['id'] == 'i-r05-g07')
membership = args.flamingos_roster or pk_game.get('statRosterNotes', {}).get('status', 'unconfirmed')
flamingos_ids = ['itachi', 'charlemagne', 'demystify', 'stimp']
for pid, name in [('charlemagne', 'Charlemagne'), ('demystify', 'Demystify'), ('stimp', 'Stimp')]:
    if pid not in players:
        players[pid] = {'id': pid, 'name': name, 'position': 'OL', 'number': None,
                        'teamId': 'pink-flamingos' if args.flamingos_roster == 'pink-flamingos' else None}
        season['players'].append(players[pid])
if args.flamingos_roster == 'pink-flamingos':
    for pid in flamingos_ids:
        players[pid]['teamId'] = 'pink-flamingos'

pk_attempts = {'lunar': (28, 42), 'coleworld': (1, 2), 'csn': (0, 1), 'spxrks': (1, 2), 'yfi': (1, 1)}
pk_split = args.pk_interceptions
if pk_split is None:
    previous = {log['playerId']: log['stats']['Pass INTs'] for log in season['gameLogs']
                if log['gameId'] == 'i-r05-g07' and log.get('playerId') in pk_attempts}
    pk_split = previous if set(previous) == set(pk_attempts) else dict.fromkeys(pk_attempts)
if not isinstance(pk_split, dict):
    parser.error('--pk-interceptions must be a JSON object of player IDs and counts.')
pk_split = {**pk_split, 'yfi': 0}
assert set(pk_split) == set(pk_attempts), 'The confirmed split must identify all four incomplete-pass players.'
for pid, value in pk_split.items():
    assert value is None or isinstance(value, int) and 0 <= value <= pk_attempts[pid][1] - pk_attempts[pid][0]
known_ints = [value for value in pk_split.values() if value is not None]
assert sum(known_ints) <= 2
if len(known_ints) == len(pk_split):
    assert sum(known_ints) == 2
pk_int_note = ('PK threw 2 interceptions, but their split among Lunar, ColeWorld, CSN and Sparks was not supplied; these individual counts remain unavailable. YFI completed his only pass and threw 0.'
               if any(value is None for value in pk_split.values()) else
               'Commissioner-confirmed PK interceptions thrown: ' + ', '.join(f'{players[pid]["name"]} {value}' for pid, value in pk_split.items()) + '.')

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
        result.append({'playerId': pid, 'sourceName': name, 'sourcePosition': role,
                       'teamId': team, 'stats': stats})
    return result


def scoreboard_rows(team, source):
    keys = ['Completions', 'Attempts', 'Pass Yards', 'Receptions', 'Rec Yards',
            'Rush Yards', 'Blocks', 'Tackles', 'Sacks', 'INTs', 'Scoreboard TDs', 'Game Score']
    result = []
    for pid, name, role, *values in source:
        assert pid in players and len(values) == len(keys)
        stats = {**dict.fromkeys(fields, 0), **dict(zip(keys, values)), 'Games Played': 1}
        stats.update(YAC=None, Pancakes=None, **{'Rush Attempts': None})
        for key, condition in [('Pass TDs', stats['Attempts']), ('Rec TDs', stats['Receptions']), ('Rush TDs', True)]:
            stats[key] = None if condition and stats['Scoreboard TDs'] else 0
        stats['Recorded TDs'] = stats['Scoreboard TDs']
        result.append({'playerId': pid, 'sourceName': name, 'sourcePosition': role,
                       'teamId': team, 'stats': stats})
    return result


results = []


def record(game_id, scores, logs, expected, sources, passing_ints, notes, source='box-score', match_id=None):
    game = next(g for g in season['games'] if g['id'] == game_id)
    assert game['week'] == 2 and game.get('statsStatus') != 'void'
    previous = game.get('statSources', [])
    assert game['status'] == 'scheduled' or (previous and previous == sources[:len(previous)])
    if match_id:
        assert game.get('sourceMatchId', match_id) == match_id
        assert not any(g.get('sourceMatchId') == match_id and g['id'] != game_id for g in season['games'])
        game['sourceMatchId'] = match_id
    assert {game['homeTeamId'], game['awayTeamId']} == set(scores)
    assert len(logs) == len({log['playerId'] for log in logs}) == 14
    totals, reported = {}, {}
    for log in logs:
        log.update(gameId=game_id, statSources=sources)
        stats = log['stats']
        stats['Pass INTs'] = passing_ints.get(log['playerId'], 0)
        if stats['Pass INTs'] is not None:
            assert stats['Pass INTs'] <= stats['Attempts'] - stats['Completions']
        stats['Comp %'] = f"{100 * stats['Completions'] / stats['Attempts']:.1f}%" if stats['Attempts'] else None
    for tid in scores:
        team_rows = [log['stats'] for log in logs if log['teamId'] == tid]
        assert len(team_rows) == 7
        stats = {}
        for key, target in expected[tid].items():
            if key == 'Total Yards':
                continue
            values = [row[key] for row in team_rows]
            total = None if any(value is None for value in values) else sum(values)
            if total is None and target is not None:
                assert key == 'Blocks' and sum(value for value in values if value is not None) <= target
                reported.setdefault(tid, {})[key] = target
                total = target
            assert total == target, (game_id, tid, key, total, target)
            stats[key] = total
        stats['Total Yards'] = stats['Pass Yards'] + stats['Rush Yards']
        assert stats['Total Yards'] == expected[tid]['Total Yards']
        assert stats['Pass Yards'] == sum(row['Rec Yards'] for row in team_rows)
        assert stats['Completions'] == sum(row['Receptions'] for row in team_rows)
        if source == 'box-score':
            assert sum(row['Pass TDs'] for row in team_rows) == sum(row['Rec TDs'] for row in team_rows)
        opponent = next(other for other in scores if other != tid)
        ints = [row['Pass INTs'] for row in team_rows]
        if all(value is not None for value in ints):
            assert sum(ints) == expected[opponent]['INTs']
        else:
            assert sum(value for value in ints if value is not None) <= expected[opponent]['INTs']
        stats['Comp %'] = f"{100 * stats['Completions'] / stats['Attempts']:.1f}%"
        totals[tid] = stats
    game.update(status='final', homeScore=scores[game['homeTeamId']],
                awayScore=scores[game['awayTeamId']], teamStats=totals,
                statSource=source, statSources=sources, statNotes=notes)
    if 'resultOrder' not in game:
        game['resultOrder'] = 1 + max((g.get('resultOrder', 0) for g in season['games']), default=0)
    if reported:
        game['statReportedTotals'] = reported
    else:
        game.pop('statReportedTotals', None)
    # Preserve the game log order when a supplemental screenshot fills in missing fields.
    current = season['gameLogs']
    start = next((i for i, log in enumerate(current) if log['gameId'] == game_id), len(current))
    current = [log for log in current if log['gameId'] != game_id]
    current[start:start] = logs
    season['gameLogs'] = current
    results.append({'gameId': game_id, 'scores': scores, 'playerLogs': len(logs)})


pk, pf, ta, fa, rc, pt = 'pink-kangaroos', 'pink-flamingos', 'tapirs', 'fang', 'red-clover', 'primetime'
record('i-r05-g07', {pk: 71, pf: 14}, rows(pf, [
    ['jantz', 'Jantz', 'QB', [10, 24, 163, 1], [0, 136, 1], None, [7, 0, 0], [11, 0]],
    ['leadoffplague', 'LEAD', 'WR', None, None, [5, 67, 8, 1], [11, 1, 0], [8, 0]],
    ['itachi', 'Itachi', 'WR', None, None, [4, 57, 0, 0], [11, 1, 1], [24, 0]],
    ['ty', 'Ty$', 'WR', None, None, [1, 39, 0, 0], [16, 0, 1], [12, 0]],
    ['charlemagne', 'Charlemagne', 'OL', None, None, None, [4, 1, 0], [64, 0]],
    ['demystify', 'Demystify', 'OL', None, None, None, [3, 2, 0], [46, 0]],
    ['stimp', 'Stimp', 'OL', None, None, None, [3, 1, 0], [55, 0]],
]) + rows(pk, [
    ['lunar', 'bus jibber', 'QB', [28, 42, 618, 6], [0, 123, 4], None, [3, 0, 2], [3, 0]],
    ['coleworld', 'Coleworld', 'WR', [1, 2, 0, 0], None, [14, 263, 33, 2], [5, 0, 1], [9, 0]],
    ['csn', 'csn', 'WR', [0, 1, 0, 0], None, [9, 222, 16, 3], [5, 0, 1], [3, 0]],
    ['spxrks', 'sparks', 'WR', [1, 2, 0, 0], None, [8, 133, 50, 1], [4, 0, 2], [26, 0]],
    ['yfi', 'YFI', 'OL', [1, 1, 0, 0], None, None, [10, 5, 0], [81, 0]],
    ['ganstagary', 'Gangsta Gary', 'OL', None, None, None, [17, 10, 0], [72, 1]],
    ['punisher', 'PunisherF5', 'OL', None, None, None, [4, 2, 0], [67, 0]],
]), {
    pf: {'Completions': 10, 'Attempts': 24, 'Pass Yards': 163, 'Rush Yards': 136,
         'Tackles': 55, 'Sacks': 6, 'INTs': 2, 'Blocks': 220, 'Pancakes': 0, 'YAC': 8, 'Total Yards': 299},
    pk: {'Completions': 31, 'Attempts': 48, 'Pass Yards': 618, 'Rush Yards': 123,
         'Tackles': 48, 'Sacks': 17, 'INTs': 6, 'Blocks': 261, 'Pancakes': 1, 'YAC': 99, 'Total Yards': 741},
}, ['Screenshot_2026-12-10_215629.png', 'Screenshot_2026-12-10_215639.png'],
    {**pk_split, 'jantz': 6}, [
        'Both screenshots describe one Week 2 game. Pink Flamingos is the Coolers cosmetic team; Pink Kangaroos is the Phantoms cosmetic team.',
        'All five PK passing rows and the complete supplementary blocking rows are retained. Team completion percentage uses 31/48, rather than Lunar\'s individual 28/42.',
        'The screenshot explicitly gives Lunar 6 passing and 4 rushing TDs; Jantz has 1 passing and 1 rushing TD. Jantz, the only Flamingos passer, threw 6 interceptions.',
        pk_int_note,
        ('Commissioner added Itachi, Charlemagne, Demystify and Stimp to Pink Flamingos. Their existing archive histories are linked without duplicate identities.' if membership == 'pink-flamingos' else
         'Itachi, Charlemagne, Demystify and Stimp are linked to their existing archive histories. Their current roster membership is unconfirmed; their game statistics belong to Pink Flamingos.' if membership == 'unconfirmed' else
         'Commissioner identified Itachi, Charlemagne, Demystify and Stimp as fill-ins. Their game statistics belong to Pink Flamingos without assigning them to the current roster.'),
    ])
pk_game['statRosterNotes'] = {'playerIds': flamingos_ids, 'status': membership}

record('i-r05-g04', {ta: 17, fa: 57}, rows(ta, [
    ['spoof', 'Spoof', 'QB', [16, 31, 302, 2], [0, 61, 0], None, [5, 2, 1], [5, 0]],
    ['velacrus', 'Velcarus', 'WR', None, None, [7, 116, 9, 1], [13, 0, 1], [4, 0]],
    ['twhy', 'Twhy', 'WR', None, None, [3, 93, 8, 0], [3, 0, 0], [5, 0]],
    ['cbz', 'CBZ', 'WR', None, None, [3, 72, 0, 0], [5, 0, 2], [18, 0]],
    ['dome', 'Dome', 'OL', None, [0, 34, 0], [3, 21, 14, 1], [6, 2, 0], [64, 0]],
    ['briggs', 'Briggs', 'OL', None, None, None, [3, 2, 0], [48, 0]],
    ['lt-dan', 'LT. Dan', 'OL', None, None, None, [3, 2, 0], [94, 1]],
]) + rows(fa, [
    ['matteh', 'Matteh', 'QB', [18, 27, 379, 6], [0, 115, 1], None, [12, 2, 0], [0, None]],
    ['mai', 'Mai', 'WR', None, None, [7, 207, 43, 4], [7, 0, 4], [1, 0]],
    ['yams', 'Yams', 'WR', None, None, [6, 106, 56, 0], [9, 0, 2], [9, 0]],
    ['divinerloco', 'DivinerLoco', 'WR', None, None, [5, 66, 16, 2], [4, 0, 1], [17, 0]],
    ['pulzy', 'Pulzy', 'OL', None, None, None, [15, 10, 1], [50, 0]],
    ['juice', 'Juice', 'OL', None, None, None, [9, 4, 0], [58, 0]],
    ['bigbrobanana', 'BigBroBanana', 'OL', None, None, None, [3, 2, 0], [52, 0]],
]), {
    ta: {'Completions': 16, 'Attempts': 31, 'Pass Yards': 302, 'Rush Yards': 95,
         'Tackles': 38, 'Sacks': 8, 'INTs': 4, 'Blocks': 238, 'Pancakes': 1, 'YAC': 31, 'Total Yards': 397},
    fa: {'Completions': 18, 'Attempts': 27, 'Pass Yards': 379, 'Rush Yards': 115,
         'Tackles': 59, 'Sacks': 18, 'INTs': 8, 'Blocks': 187, 'Pancakes': None, 'YAC': 115, 'Total Yards': 494},
}, ['image(4).png', 'image(5).png', 'image(20261222-183131).png'], {'spoof': 8, 'matteh': 4}, [
    'The original screenshots and the additional blocking rows are from the same Week 2 game. Tapirs played as the Krakens and Fang as the Phantoms.',
    'Matteh has 6 passing and 1 rushing TD; Dome has 34 rushing yards and 1 receiving TD. Velcarus links to the existing Velacrus identity.',
    'Spoof, the only Tapirs passer, threw 8 interceptions. Matteh, the only Fang passer, threw 4.',
    'Tapirs recorded 238 blocks and one pancake by LT. Dan. The six visible Fang players account for all 187 blocks, leaving Matteh with 0. His pancake count is unavailable.',
], match_id='109775242789325149-8147')

record('i-r05-g08', {rc: 34, pt: 30}, scoreboard_rows(pt, [
    ['yoloswag', 'yoloswag', 'QB', 13, 21, 516, 0, 0, 25, 5, 11, 4, 0, 5, 2020],
    ['papa-shock', 'Papa Shock', 'WR', 0, 0, 0, 4, 139, 0, 8, 8, 0, 1, 2, 1171],
    ['tco', 'tco', 'WR', 0, 0, 0, 3, 204, 0, 18, 15, 0, 3, 1, 1110],
    ['nick-chubb', 'Nick Chubb', 'WR', 0, 0, 0, 6, 173, 0, 6, 2, 0, 0, 2, 813],
    ['srt-omg-ryu-line', 'SRT OMG!', 'OL', 0, 0, 0, 0, 0, 0, 38, 4, 0, 0, 0, 785],
    ['hamps', 'HAMPS', 'OL', 0, 0, 0, 0, 0, 0, 40, 3, 1, 0, 0, 725],
    ['buff-bagwell', 'Buff Bagwell', 'OL', 0, 0, 0, 0, 0, 0, 27, 3, 0, 0, 0, 610],
]) + scoreboard_rows(rc, [
    ['blurry', 'Blurry', 'QB', 21, 37, 348, 0, 0, 191, 7, 9, 7, 0, 5, 2380],
    ['bubblegum', 'BubbleGum', 'OL', 0, 0, 0, 1, 14, 0, 56, 7, 0, 3, 0, 1205],
    ['alexander', 'Alexander', 'OL', 0, 0, 0, 0, 0, 0, 63, 8, 6, 0, 0, 1135],
    ['cj', 'CJ', 'WR', 0, 0, 0, 8, 172, 0, 13, 7, 0, 0, 3, 1010],
    ['bobby-shmurda', 'Xxx_Bobby_Shmurda_69_xxX', 'OL', 0, 0, 0, 0, 0, 0, 53, 5, 4, 0, 0, 1005],
    ['bo-blazin', 'Bo Blazin', 'WR', 0, 0, 0, 9, 143, 0, 12, 4, 0, 0, 2, 742],
    ['gardner', 'Gardinho', 'OL', 0, 0, 0, 3, 19, 0, 30, 1, 0, 0, 0, 400],
]), {
    pt: {'Completions': 13, 'Attempts': 21, 'Pass Yards': 516, 'Rush Yards': 25,
         'Tackles': 46, 'Sacks': 5, 'INTs': 4, 'Blocks': 142, 'Pancakes': None, 'YAC': None, 'Total Yards': 541},
    rc: {'Completions': 21, 'Attempts': 37, 'Pass Yards': 348, 'Rush Yards': 191,
         'Tackles': 41, 'Sacks': 17, 'INTs': 3, 'Blocks': 234, 'Pancakes': None, 'YAC': None, 'Total Yards': 539},
}, ['image(6).png', 'image(7).png'], {'yoloswag': 3, 'blurry': 4}, [
    'The two supplied files are identical Scoreboard screenshots of one Week 2 game; each player counts once. Primetime is the Krakens cosmetic team; Red Clover is the Burger People cosmetic team.',
    'All Scoreboard TD credits and game scores are preserved. League defaults assign QB credits to passing TDs and WR credits to receiving TDs; no explicit alternative split was supplied.',
    'Carries, YAC and pancakes were not supplied and remain unavailable. Recorded OL roles for BubbleGum and Gardinho remain separate from their current roster positions.',
    'Gardinho links to Gardner. The decorated Bobby Shmurda name links to the existing Bobby Shmurda identity.',
    'Blurry, the only Red Clover passer, threw 4 interceptions; Yoloswag, the only Primetime passer, threw 3.',
], source='scoreboard')

apply_touchdown_defaults(season)
for game_id in [result['gameId'] for result in results]:
    game = next(g for g in season['games'] if g['id'] == game_id)
    for tid in [game['homeTeamId'], game['awayTeamId']]:
        stats = [log['stats'] for log in season['gameLogs'] if log['gameId'] == game_id and log['teamId'] == tid]
        assert sum(row['Pass TDs'] for row in stats) == sum(row['Rec TDs'] for row in stats)
        assert all(row['Recorded TDs'] == sum(row[key] for key in ['Pass TDs', 'Rec TDs', 'Rush TDs']) for row in stats)
rebuild_player_totals(season)
path.write_text(json.dumps(season, ensure_ascii=False, indent=2) + '\n')
print(json.dumps({'results': results, 'pkInterceptions': pk_split, 'flamingosRoster': membership}))
