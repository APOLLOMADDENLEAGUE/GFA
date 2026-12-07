"""Import three reported Week 1 games; preserve cut-off fields and source totals."""
import json
from pathlib import Path
from stat_rules import apply_touchdown_defaults, rebuild_player_totals

ROOT = Path(__file__).resolve().parent.parent
path = ROOT / 'current-season.json'
season = json.loads(path.read_text())
players = {p['id']: p for p in season['players']}

# The commissioner confirmed both archive players are joining these rosters.
for pid, name, tid, role in [('bball', 'BBALL', 'alien', 'WR'),
                              ('hamps', 'Hamps', 'primetime', 'OL')]:
    if pid not in players:
        players[pid] = {'id': pid, 'name': name, 'teamId': tid,
                        'position': role, 'number': None}
        season['players'].append(players[pid])
    # A later reimport must not undo a subsequent roster or position change.

FIELDS = ['Completions', 'Attempts', 'Pass Yards', 'Pass TDs', 'Pass INTs',
          'Rush Attempts', 'Rush Yards', 'Rush TDs', 'Receptions', 'Rec Yards',
          'Rec TDs', 'YAC', 'Tackles', 'Sacks', 'INTs', 'Blocks', 'Pancakes']
GROUPS = [('Completions', 'Attempts', 'Pass Yards', 'Pass TDs'),
          ('Rush Attempts', 'Rush Yards', 'Rush TDs'),
          ('Receptions', 'Rec Yards', 'YAC', 'Rec TDs'),
          ('Tackles', 'Sacks', 'INTs'), ('Blocks', 'Pancakes')]
TEAM_FIELDS = ['Completions', 'Attempts', 'Pass Yards', 'Rush Yards', 'Tackles',
               'Sacks', 'INTs', 'Blocks', 'Pancakes', 'YAC']


def rows(tid, source):
    logs = []
    for pid, name, role, *groups in source:
        assert pid in players and len(groups) == len(GROUPS)
        stats = dict.fromkeys(FIELDS, 0)
        stats['Games Played'] = 1
        for fields, values in zip(GROUPS, groups):
            if values is not None:
                assert len(fields) == len(values)
                stats.update(zip(fields, values))
        logs.append({'playerId': pid, 'sourceName': name, 'sourcePosition': role,
                     'teamId': tid, 'stats': stats})
    return logs


def complete_sum(values):
    return None if any(value is None for value in values) else sum(values)


def record(game_id, scores, logs, expected, sources, notes=(), discrepancies=None):
    game = next(g for g in season['games'] if g['id'] == game_id)
    assert game.get('statsStatus') != 'void'
    assert game['status'] == 'scheduled' or game.get('statSources') == sources
    assert {game['homeTeamId'], game['awayTeamId']} == set(scores)
    assert len(logs) == len({log['playerId'] for log in logs}) == 14
    totals, reported = {}, {}
    for tid in scores:
        team_logs = [log for log in logs if log['teamId'] == tid]
        assert len(team_logs) == 7
        other = next(team for team in scores if team != tid)
        passers = [log for log in team_logs if log['stats']['Attempts']]
        assert len(passers) == 1
        passers[0]['stats']['Pass INTs'] = sum(log['stats']['INTs'] for log in logs if log['teamId'] == other)
        team_stats = {key: complete_sum([log['stats'][key] for log in team_logs]) for key in TEAM_FIELDS}
        for key, value in expected[tid].items():
            if team_stats.get(key) is None:
                assert key == 'Blocks'
                assert sum(log['stats'][key] or 0 for log in team_logs) <= value
                reported.setdefault(tid, {})[key] = value
                team_stats[key] = value
            else:
                assert team_stats[key] == value, (game_id, tid, key, team_stats[key], value)
        team_stats['Total Yards'] = team_stats['Pass Yards'] + team_stats['Rush Yards']
        team_stats['Comp %'] = f"{100 * team_stats['Completions'] / team_stats['Attempts']:.1f}%"
        totals[tid] = team_stats
    for log in logs:
        stats = log['stats']
        stats['Recorded TDs'] = sum(stats[key] for key in ['Pass TDs', 'Rec TDs', 'Rush TDs'])
        stats['Comp %'] = f"{100 * stats['Completions'] / stats['Attempts']:.1f}%" if stats['Attempts'] else None
        log['gameId'] = game_id
    game.update(status='final', homeScore=scores[game['homeTeamId']],
                awayScore=scores[game['awayTeamId']], teamStats=totals,
                statSource='box-score', statSources=sources,
                statNotes=[*notes, 'Each team has one listed passer; interceptions thrown follow the opposing defensive interceptions.'])
    if 'resultOrder' not in game:
        game['resultOrder'] = 1 + max((g.get('resultOrder', 0) for g in season['games']), default=0)
    if reported:
        game['statReportedTotals'] = reported
    if discrepancies:
        game['statDiscrepancies'] = discrepancies
    season['gameLogs'] = [log for log in season['gameLogs'] if log['gameId'] != game_id] + logs


al, fa, sp, pt, hh = 'alien', 'fang', 'spartans', 'primetime', 'hellhounds'
record('i-r02-g01', {al: 38, fa: 14}, rows(al, [
    ['skitso', 'SKiTSO', 'QB', [19,23,401,5], [0,89,0], None, [6,1,1], [None,None]],
    ['creamy', 'creamy', 'WR', None, None, [6,142,12,2], [7,0,1], [5,0]],
    ['flows', 'Flows', 'WR', None, None, [5,118,6,3], [5,0,4], [10,0]],
    ['bball', 'BBALL', 'WR', None, None, [3,77,25,0], [7,3,0], [48,0]],
    ['ambition', 'Ambition', 'WR', None, None, [3,43,25,0], [7,0,1], [30,0]],
    ['cambria', 'Cambria', 'OL', None, None, [1,12,12,0], [8,5,0], [58,0]],
    ['loba', 'Loba', 'OL', None, None, [1,9,8,0], [4,3,0], [None,None]],
]) + rows(fa, [
    ['matteh', 'Matteh', 'QB', [16,27,311,1], [0,50,1], None, [6,1,0], [8,0]],
    ['death', 'Death .', 'WR', None, None, [7,154,60,1], [12,1,2], [9,0]],
    ['mai', 'Mai', 'WR', None, None, [6,113,40,0], [11,0,0], [5,0]],
    ['divinerloco', 'DivinerLoco', 'WR', None, None, [3,44,20,0], [3,0,1], [22,0]],
    ['bigbrobanana', 'BigBroBanana', 'OL', None, None, None, [10,7,0], [47,0]],
    ['pulzy', 'Pulzy', 'OL', None, None, None, [4,3,0], [45,0]],
    ['juice', 'Juice', 'OL', None, None, None, [3,3,0], [51,0]],
]), {al: {'Pass Yards':401, 'Rush Yards':89, 'Sacks':12, 'INTs':7, 'Tackles':44, 'Blocks':198},
     fa: {'Pass Yards':311, 'Rush Yards':50, 'Sacks':15, 'INTs':3, 'Tackles':49, 'Blocks':187}},
    ['image(20261207-054109-89351316).png', 'image(20261207-054109).png'], [
        'Commissioner confirmed BBALL is joining Alien; his existing archive history is linked to this player.',
        'Loba and Skitso blocking rows were cut off. Their blocks and pancakes remain unavailable. Alien team blocks retain the supplied total of 198; the missing 47 blocks are not assigned to either player.',
        'The supplementary Death blocking row repeats the main screenshot and is counted once.',
    ])

record('i-r02-g06', {sp: 57, pt: 12}, rows(sp, [
    ['lyndeaux', '[300] Lyndeaux', 'QB', [20,24,557,5], [0,89,3], None, [1,0,0], [None,None]],
    ['visc', '[300] Visc', 'WR', None, None, [10,311,48,3], [6,0,2], [None,None]],
    ['hypers', '[300] Hypers', 'WR', None, None, [6,126,54,1], [3,0,5], [23,0]],
    ['numms', '[300] numms', 'WR', None, None, [4,120,11,1], [11,0,2], [12,0]],
    ['xtails', 'X Tails', 'OL', None, None, None, [14,10,0], [51,0]],
    ['dank', '[300] dank', 'OL', None, None, None, [10,7,0], [49,2]],
    ['uki', '[300] Uki', 'OL', None, None, None, [6,5,0], [63,0]],
]) + rows(pt, [
    ['yoloswag', 'yoloswag', 'QB', [14,27,304,1], [0,3,0], None, [5,3,0], [None,None]],
    ['tco', 'tco', 'WR', None, None, [4,117,0,0], [11,0,0], [None,None]],
    ['papa-shock', 'Papa Shock', 'WR', None, None, [5,103,34,0], [4,0,0], [34,0]],
    ['nick-chubb', 'Nick Chubb', 'WR', None, None, [5,84,2,1], [9,0,1], [11,0]],
    ['buff-bagwell', 'Buff Bagwell', 'OL', None, None, None, [7,0,1], [43,0]],
    ['hamps', 'HAMPS', 'OL', None, None, None, [5,3,0], [47,0]],
    ['srt-omg-ryu-line', 'SRT OMG!', 'OL', None, None, None, [3,1,0], [55,0]],
]), {sp: {'Pass Yards':557, 'Rush Yards':89, 'Sacks':22, 'INTs':9, 'Tackles':51, 'Blocks':206},
     pt: {'Pass Yards':304, 'Rush Yards':3, 'Sacks':7, 'INTs':2, 'Tackles':44, 'Blocks':208}},
    ['image(20261207-054235).png'], [
        'Commissioner confirmed Hamps is joining Primetime; his existing archive history is linked to this player.',
        'Blocks and pancakes for Visc, Lyndeaux, TCO, and Yoloswag were cut off. Individual fields remain unavailable; reported team blocks are Spartans 206 and Primetime 208.',
    ])

record('i-r03-g07', {hh: 69, pt: 26}, rows(hh, [
    ['darksubject', 'DarkSubject', 'QB', [29,40,644,10], [0,87,0], None, [7,0,1], [None,None]],
    ['gaminbruh', 'GaiminBruh', 'WR', None, None, [9,197,18,5], [10,0,1], [None,None]],
    ['davante', 'Davante', 'WR', None, None, [7,167,21,2], [6,0,2], [None,None]],
    ['exceptionally-medicore', 'Exceptionally Mediocre', 'WR', None, None, [6,115,37,1], [6,0,1], [None,None]],
    ['rocket-man', 'Rocket Man', 'WR', None, None, [5,111,50,1], [8,7,0], [55,0]],
    ['major-syn', 'Major Syn', 'OL', None, [0,12,0], [2,46,42,1], [4,3,0], [None,None]],
    ['veresed', 'versed', 'OL', None, None, None, [7,2,0], [58,0]],
]) + rows(pt, [
    ['yoloswag', 'yoloswag', 'QB', [19,32,405,4], [0,31,0], None, [7,4,0], [None,None]],
    ['nick-chubb', 'Nick Chubb', 'WR', None, None, [10,215,27,2], [12,0,1], [None,None]],
    ['papa-shock', 'Papa Shock', 'WR', None, None, [4,97,2,1], [6,0,0], [22,0]],
    ['tco', 'tco', 'WR', None, None, [5,93,1,1], [7,0,0], [13,0]],
    ['buff-bagwell', 'Buff Bagwell', 'OL', None, None, None, [6,0,1], [46,1]],
    ['hamps', 'HAMPS', 'OL', None, None, None, [5,3,0], [41,1]],
    ['srt-omg-ryu-line', 'SRT OMG!', 'OL', None, None, None, [5,3,0], [49,0]],
]), {hh: {'Pass Yards':644, 'Rush Yards':99, 'Sacks':12, 'INTs':5, 'Tackles':48, 'Blocks':213},
     pt: {'Pass Yards':405, 'Rush Yards':31, 'Sacks':10, 'INTs':2, 'Tackles':48, 'Blocks':185}},
    ['image(20261207-054317).png'], [
        'Source mismatch: DarkSubject has 644 passing yards; the supplied receiving rows total 636. Preserve both source totals without assigning the unmatched 8 yards to a receiver.',
        'Hellhounds blocking rows for DarkSubject, GaiminBruh, Davante, Exceptionally Mediocre, and Major Syn were cut off. Primetime blocking rows for Nick Chubb and Yoloswag were cut off. Individual blocks and pancakes remain unavailable; team blocks retain the supplied totals of 213 and 185.',
    ], {hh: {'Pass Yards': {'passing':644, 'receiving':636}}})

apply_touchdown_defaults(season)
rebuild_player_totals(season)
path.write_text(json.dumps(season, ensure_ascii=False, indent=2) + '\n')
print(json.dumps({'recorded':['i-r02-g01','i-r02-g06','i-r03-g07'],
                  'playerLogs':len(season['gameLogs']), 'archivePlayersLinked':['bball','hamps']}))
