"""Record the supplied Old Timers games; regulation and OT count as one game."""
import json
from copy import deepcopy
from pathlib import Path
from stat_rules import apply_touchdown_defaults

ROOT = Path(__file__).resolve().parent.parent
path = ROOT / 'current-season.json'
season = json.loads(path.read_text())
players = {p['id']: p for p in season['players']}
if 'kulstar' not in players:
    players['kulstar'] = {'id': 'kulstar', 'name': 'Kulstar', 'teamId': 'pink-flamingos',
                          'position': 'OL', 'number': None}
    season['players'].append(players['kulstar'])
assert players['kulstar']['teamId'] == 'pink-flamingos'

FIELDS = ['Completions', 'Attempts', 'Pass Yards', 'Pass TDs', 'Pass INTs',
          'Rush Attempts', 'Rush Yards', 'Rush TDs', 'Receptions', 'Rec Yards',
          'Rec TDs', 'YAC', 'Tackles', 'Sacks', 'INTs', 'Blocks', 'Pancakes']
GROUPS = [('Completions', 'Attempts', 'Pass Yards', 'Pass TDs'),
          ('Rush Attempts', 'Rush Yards', 'Rush TDs'),
          ('Receptions', 'Rec Yards', 'YAC', 'Rec TDs'),
          ('Tackles', 'Sacks', 'INTs'), ('Blocks', 'Pancakes')]
TEAM_FIELDS = ['Completions', 'Attempts', 'Pass Yards', 'Rush Yards', 'Tackles',
               'Sacks', 'INTs', 'Blocks', 'Pancakes', 'YAC']
ot, sp, pf = 'old-timers', 'spartans', 'pink-flamingos'


def rows(tid, source):
    result = []
    for pid, name, role, *groups in source:
        assert pid in players and len(groups) == len(GROUPS)
        stats = dict.fromkeys(FIELDS, 0)
        for keys, values in zip(GROUPS, groups):
            if values is not None:
                assert len(keys) == len(values)
                stats.update(zip(keys, values))
        result.append({'playerId': pid, 'sourceName': name, 'sourcePosition': role,
                       'teamId': tid, 'stats': stats})
    return result


def total(values):
    return None if any(value is None for value in values) else sum(values)


def finish_stats(stats):
    stats['Recorded TDs'] = sum(stats[key] for key in ['Pass TDs', 'Rec TDs', 'Rush TDs'])
    stats['Comp %'] = f"{100 * stats['Completions'] / stats['Attempts']:.1f}%" if stats['Attempts'] else None


def phase(label, scores, logs, expected, sources):
    for tid in scores:
        other = next(team for team in scores if team != tid)
        passers = [log for log in logs if log['teamId'] == tid and log['stats']['Attempts']]
        if passers:
            assert len(passers) == 1
            passers[0]['stats']['Pass INTs'] = sum(log['stats']['INTs'] for log in logs if log['teamId'] == other)
    for log in logs:
        finish_stats(log['stats'])
    totals = {}
    for tid in scores:
        values = [log['stats'] for log in logs if log['teamId'] == tid]
        stats = {key: total([value[key] for value in values]) for key in TEAM_FIELDS}
        for key, value in expected[tid].items():
            if stats.get(key) is None:
                assert key == 'Blocks' and sum(row[key] or 0 for row in values) <= value
                stats[key] = value
            else:
                assert stats[key] == value, (label, tid, key, stats[key], value)
        stats['Total Yards'] = stats['Pass Yards'] + stats['Rush Yards']
        stats['Comp %'] = f"{100 * stats['Completions'] / stats['Attempts']:.1f}%" if stats['Attempts'] else None
        totals[tid] = stats
    return {'label': label, 'scores': scores, 'teamStats': totals, 'gameLogs': logs, 'statSources': sources}


reg = phase('Regulation', {ot: 28, sp: 28}, rows(ot, [
    ['how11e', '12th best QB How11e', 'QB', [12,17,300,2], [0,202,2], None, [10,0,1], [None,None]],
    ['aquas', 'Aquas', 'WR', None, None, [4,164,75,1], [11,0,1], [None,None]],
    ['ethan', 'Ethan', 'WR', None, None, [5,103,0,1], [7,0,4], [11,0]],
    ['jig', 'Jig', 'OL', None, None, [3,33,8,0], [5,2,0], [42,1]],
    ['pants', 'Pants', 'OL', None, None, None, [7,2,0], [51,0]],
    ['stach', 'stach', 'OL', None, None, None, [6,2,0], [64,0]],
    ['kalios', 'Kalios', 'OL', None, None, None, [4,1,0], [58,3]],
]) + rows(sp, [
    ['lyndeaux', '[300] Lyndeaux', 'QB', [22,32,450,4], [0,83,0], None, [2,0,0], [None,None]],
    ['visc', '[300] Visc', 'WR', None, None, [10,182,13,2], [13,0,0], [None,None]],
    ['hypers', '[300] Hypers', 'WR', None, None, [8,166,12,2], [10,0,0], [23,0]],
    ['numms', '[300] numms', 'WR', None, None, [4,102,6,0], [4,0,3], [None,None]],
    ['dank', '[300] dank', 'OL', None, [0,-4,0], None, [13,7,0], [59,1]],
    ['xtails', 'XTails', 'OL', None, None, None, [7,5,0], [52,0]],
    ['uki', '[300] Uki', 'OL', None, None, None, [4,2,0], [64,0]],
]), {ot: {'Pass Yards':300, 'Rush Yards':202, 'Sacks':7, 'INTs':6, 'Tackles':50, 'Blocks':235},
     sp: {'Pass Yards':450, 'Rush Yards':79, 'Sacks':14, 'INTs':3, 'Tackles':53, 'Blocks':220}},
    ['image(20261206-141202).png'])

overtime = phase('Overtime', {ot: 0, sp: 3}, rows(ot, [
    ['how11e', '12th best QB How11e', 'QB', [1,2,28,0], [0,17,0], None, [0,0,0], [1,0]],
    ['aquas', 'Aquas', 'WR', None, None, None, [0,0,0], [2,0]],
    ['ethan', 'Ethan', 'WR', None, None, None, [0,0,0], [0,0]],
    ['jig', 'Jig', 'OL', None, None, [1,28,26,0], [2,1,0], [5,0]],
    ['pants', 'Pants', 'OL', None, None, None, [1,1,0], [6,0]],
    ['stach', 'stach', 'OL', None, None, None, [0,0,0], [12,0]],
    ['kalios', 'Kalios', 'OL', None, None, None, [0,0,0], [10,0]],
]) + rows(sp, [
    ['lyndeaux', '[300] Lyndeaux', 'QB', None, [0,4,0], None, [1,1,0], [0,0]],
    ['visc', '[300] Visc', 'WR', None, None, None, [1,0,0], [1,0]],
    ['hypers', '[300] Hypers', 'WR', None, None, None, [1,0,0], [1,0]],
    ['numms', '[300] numms', 'WR', None, None, None, [1,0,0], [1,0]],
    ['dank', '[300] dank', 'OL', None, None, None, [0,0,0], [4,0]],
    ['xtails', 'XTails', 'OL', None, None, None, [2,2,0], [2,0]],
    ['uki', '[300] Uki', 'DL', None, None, None, [1,1,0], [3,0]],
]), {ot: {'Pass Yards':28, 'Rush Yards':17, 'Sacks':2, 'INTs':0, 'Tackles':3, 'Blocks':36},
     sp: {'Pass Yards':0, 'Rush Yards':4, 'Sacks':4, 'INTs':0, 'Tackles':7, 'Blocks':12}},
    ['image(20261206-141202-29197574).png'])

flamingos = phase('Full game', {ot:69, pf:26}, rows(ot, [
    ['how11e', '12th best QB How11e', 'QB', [22,41,528,8], [0,67,2], None, [10,0,2], [0,0]],
    ['aquas', 'Aquas', 'WR', None, None, [9,307,140,5], [15,0,4], [11,0]],
    ['ethan', 'Ethan', 'WR', None, None, [6,155,2,2], [5,0,0], [12,0]],
    ['jig', 'Jig', 'WR', None, None, [7,66,25,1], [11,5,0], [27,0]],
    ['kalios', 'Kalios', 'OL', None, None, None, [10,7,0], [67,1]],
    ['stach', 'stach', 'OL', None, None, None, [5,5,0], [58,0]],
    ['gumey', 'Gumey', 'OL', None, None, None, [1,1,0], [49,0]],
]) + rows(pf, [
    ['jantz', 'Jantz', 'QB', [20,36,499,3], [0,41,1], None, [5,0,2], [5,1]],
    ['qwack', 'Qwack', 'WR', None, None, [9,295,50,2], [14,0,3], [14,0]],
    ['fenchii', 'Fenchii', 'OL', None, None, [2,67,53,1], [2,0,0], [69,0]],
    ['leadoffplague', 'LEAD', 'WR', None, None, [2,17,0,0], [2,0,0], [0,0]],
    ['sean706', 'SeanAyy', 'OL', None, None, None, [3,2,0], [69,1]],
    ['airman', 'Airman', 'OL', None, None, None, [3,0,0], [90,0]],
    ['kulstar', 'Kulstar', 'OL', None, None, None, [3,0,0], [8,0]],
]), {ot:{'Pass Yards':528, 'Rush Yards':67, 'Sacks':18, 'INTs':6, 'Tackles':57, 'Blocks':224},
     pf:{'Pass Yards':499, 'Rush Yards':41, 'Sacks':2, 'INTs':5, 'Tackles':32, 'Blocks':255}},
    ['Screenshot_2026-12-05_205943.png', 'Screenshot_2026-12-05_205949.png'])


def record(game_id, parts, notes, discrepancies=None):
    game = next(g for g in season['games'] if g['id'] == game_id)
    assert game.get('statsStatus') != 'void'
    assert game['status'] == 'scheduled' or game.get('statSources') == [name for part in parts for name in part['statSources']]
    teams = [game['homeTeamId'], game['awayTeamId']]
    scores = {tid:sum(part['scores'][tid] for part in parts) for tid in teams}
    logs = []
    first = parts[0]['gameLogs']
    for template in first:
        appearances = [next(log for log in part['gameLogs'] if log['playerId'] == template['playerId']) for part in parts]
        stats = {key:total([log['stats'][key] for log in appearances]) for key in FIELDS}
        stats['Games Played'] = 1
        finish_stats(stats)
        logs.append({**deepcopy(template), 'gameId':game_id, 'stats':stats})
    assert len(logs) == len({log['playerId'] for log in logs}) == 14
    totals, reported = {}, {}
    for tid in teams:
        totals[tid] = {key:total([part['teamStats'][tid][key] for part in parts]) for key in TEAM_FIELDS}
        totals[tid]['Total Yards'] = totals[tid]['Pass Yards'] + totals[tid]['Rush Yards']
        totals[tid]['Comp %'] = f"{100 * totals[tid]['Completions'] / totals[tid]['Attempts']:.1f}%"
        for key in TEAM_FIELDS:
            if totals[tid][key] is not None and any(log['stats'][key] is None for log in logs if log['teamId'] == tid):
                reported.setdefault(tid, {})[key] = totals[tid][key]
    game.update(status='final', homeScore=scores[game['homeTeamId']], awayScore=scores[game['awayTeamId']],
                teamStats=totals, statSource='box-score',
                statSources=[name for part in parts for name in part['statSources']],
                statNotes=[*notes, 'Each team has one listed passer; interceptions thrown follow the opposing defensive interceptions.'])
    # Preserve the sequence in which new results enter the league record; no
    # unsupported kickoff or completion timestamp is invented.
    if 'resultOrder' not in game:
        game['resultOrder'] = 1 + max((g.get('resultOrder', 0) for g in season['games']), default=0)
    if len(parts) > 1:
        game['overtime'] = True
        game['statParts'] = deepcopy(parts)
    if reported:
        game['statReportedTotals'] = reported
    if discrepancies:
        game['statDiscrepancies'] = discrepancies
    season['gameLogs'] = [log for log in season['gameLogs'] if log['gameId'] != game_id] + logs


record('i-r01-g07', [reg, overtime], [
    'Spartans won 31–28 in overtime. The 28–28 regulation session and 0–3 overtime session are combined into one game and one appearance per player.',
    'Regulation blocks and pancakes for Aquas, How11e, Visc, numms, and Lyndeaux were cut off and not supplied. Their complete game totals stay unavailable; the separate-session breakdown preserves the visible overtime counts. Team blocks use the supplied totals: Old Timers 235 + 36 = 271; Spartans 220 + 12 = 232.',
])
record('i-r03-g08', [flamingos], [
    'Commissioner confirmed Old Timers beat Pink Flamingos 69–26; the initial Spartans label was corrected.',
    'Kulstar is a newly confirmed Pink Flamingos player.',
    'Source mismatch: Jantz has 20 completions and 499 passing yards; the supplied receiving rows total 13 catches and 379 yards. Preserve all supplied values without assigning the unmatched 7 catches or 120 yards to a player.',
], {pf:{'Completions':{'passing':20,'receiving':13}, 'Pass Yards':{'passing':499,'receiving':379}}})

apply_touchdown_defaults(season)

for player in season['players']:
    appearances = [log['stats'] for log in season['gameLogs'] if log['playerId'] == player['id']]
    if not appearances:
        player.pop('stats', None)
        continue
    stats = {key:total([row.get(key) for row in appearances])
             for key in dict.fromkeys(key for row in appearances for key in row if key != 'Comp %')}
    stats['Comp %'] = f"{100 * stats['Completions'] / stats['Attempts']:.1f}%" if stats.get('Attempts') else None
    player['stats'] = stats
path.write_text(json.dumps(season, ensure_ascii=False, indent=2) + '\n')
print(json.dumps({'recorded':['i-r01-g07','i-r03-g08'], 'playerLogs':len(season['gameLogs']), 'kulstarAdded':True}))
