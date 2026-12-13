"""Import six Week 2 results, including Fang–Old Timers' restarted game."""
import json
from copy import deepcopy
from pathlib import Path

from stat_rules import apply_touchdown_defaults, rebuild_player_totals

ROOT = Path(__file__).resolve().parent.parent
path = ROOT / 'current-season.json'
season = json.loads(path.read_text())
players = {p['id']: p for p in season['players']}
for pid, name, position in [('gronk', 'Gronk', 'WR'),
                            ('camnewtonslaptop', 'CamNewtonsLaptop', 'OL'),
                            ('larrythelegend', 'LarryTheLegend', 'QB'),
                            ('ghostdg', 'GhostDG', 'WR')]:
    if pid not in players:
        players[pid] = {'id': pid, 'name': name, 'position': position,
                        'teamId': None, 'number': None}
        season['players'].append(players[pid])
for pid, alias in [('gronk', 'EyeZ/Gronk'), ('larrythelegend', 'Larry!'), ('togaed', 'togaed64')]:
    aliases = players[pid].setdefault('aliases', [])
    if alias not in aliases:
        aliases.append(alias)

FIELDS = ['Completions', 'Attempts', 'Pass Yards', 'Pass TDs', 'Pass INTs',
          'Rush Attempts', 'Rush Yards', 'Rush TDs', 'Receptions', 'Rec Yards',
          'Rec TDs', 'YAC', 'Tackles', 'Sacks', 'INTs', 'Blocks', 'Pancakes']
GROUPS = [('Completions', 'Attempts', 'Pass Yards', 'Pass TDs'),
          ('Rush Attempts', 'Rush Yards', 'Rush TDs'),
          ('Receptions', 'Rec Yards', 'YAC', 'Rec TDs'),
          ('Tackles', 'Sacks', 'INTs'), ('Blocks', 'Pancakes')]
TEAM_FIELDS = ['Completions', 'Attempts', 'Pass Yards', 'Rush Yards', 'Tackles',
               'Sacks', 'INTs', 'Blocks', 'Pancakes', 'YAC']
bp, ta, ot = 'the-burger-people', 'tapirs', 'old-timers'
rp, hh, sp = 'rat-pack', 'hellhounds', 'spartans'
pf, pt, fa = 'pink-flamingos', 'primetime', 'fang'
results = []


def total(values):
    return None if any(v is None for v in values) else sum(values)


def finish(stats):
    stats['Comp %'] = f"{100 * stats['Completions'] / stats['Attempts']:.1f}%" if stats['Attempts'] else None


def rows(team, source):
    result = []
    for pid, name, role, *values in source:
        assert pid in players and len(values) == len(GROUPS)
        stats = {**dict.fromkeys(FIELDS, 0), 'Games Played': 1}
        for keys, supplied in zip(GROUPS, values):
            if supplied is not None:
                assert len(keys) == len(supplied)
                stats.update(zip(keys, supplied))
        stats['Recorded TDs'] = sum(stats[k] for k in ('Pass TDs', 'Rush TDs', 'Rec TDs'))
        result.append({'playerId': pid, 'sourceName': name, 'sourcePosition': role,
                       'teamId': team, 'stats': stats})
    return result


def scoreboard_rows(team, source):
    keys = ['Completions', 'Attempts', 'Pass Yards', 'Receptions', 'Rec Yards',
            'Rush Yards', 'Blocks', 'Tackles', 'Sacks', 'INTs', 'Scoreboard TDs', 'Game Score']
    result = []
    for pid, name, role, *values in source:
        assert pid in players and len(values) == len(keys)
        stats = {**dict.fromkeys(FIELDS, 0), **dict(zip(keys, values)), 'Games Played': 1}
        stats.update(YAC=None, Pancakes=None, **{'Rush Attempts': None})
        for key, condition in [('Pass TDs', stats['Attempts']), ('Rec TDs', stats['Receptions']), ('Rush TDs', True)]:
            stats[key] = None if condition and stats['Scoreboard TDs'] else 0
        stats['Recorded TDs'] = stats['Scoreboard TDs']
        result.append({'playerId': pid, 'sourceName': name, 'sourcePosition': role,
                       'teamId': team, 'stats': stats})
    return result


def prepare(logs, sources, passing_ints):
    assert len(logs) == len({r['playerId'] for r in logs})
    for log in logs:
        stats = log['stats']
        stats['Pass INTs'] = passing_ints.get(log['playerId'], 0)
        assert stats['Pass INTs'] <= stats['Attempts'] - stats['Completions']
        finish(stats)
        log['statSources'] = sources


def team_totals(logs, expected):
    totals, reported = {}, {}
    for tid, targets in expected.items():
        stats = {}
        team_rows = [log['stats'] for log in logs if log['teamId'] == tid]
        for key, target in zip(TEAM_FIELDS, targets):
            value = total([row[key] for row in team_rows])
            if value is None and target is not None:
                assert key == 'Blocks' and sum(row[key] or 0 for row in team_rows) <= target
                value = target
                reported.setdefault(tid, {})[key] = target
            assert value == target, (tid, key, value, target)
            stats[key] = value
        stats['Total Yards'] = stats['Pass Yards'] + stats['Rush Yards']
        finish(stats)
        assert stats['Pass Yards'] == sum(row['Rec Yards'] for row in team_rows)
        assert stats['Completions'] == sum(row['Receptions'] for row in team_rows)
        other = next(other for other in expected if other != tid)
        assert sum(row['Pass INTs'] for row in team_rows) == expected[other][6]
        totals[tid] = stats
    return totals, reported


def record(game_id, scores, logs, expected, sources, passing_ints, notes,
           source='box-score', parts=None):
    game = next(g for g in season['games'] if g['id'] == game_id)
    assert game['week'] == 2 and game.get('statsStatus') != 'void'
    assert game['status'] == 'scheduled' or game.get('statSources') == sources
    assert {game['homeTeamId'], game['awayTeamId']} == set(scores)
    prepare(logs, sources, passing_ints)
    assert len(logs) == (16 if parts else 14)
    for tid in scores:
        assert sum(log['teamId'] == tid for log in logs) == (8 if parts else 7)
        if source == 'box-score':
            team_rows = [log['stats'] for log in logs if log['teamId'] == tid]
            assert sum(row['Pass TDs'] for row in team_rows) == sum(row['Rec TDs'] for row in team_rows)
    totals, reported = team_totals(logs, expected)
    game.update(status='final', homeScore=scores[game['homeTeamId']],
                awayScore=scores[game['awayTeamId']], teamStats=totals,
                statSource=source, statSources=sources, statNotes=notes)
    if 'resultOrder' not in game:
        game['resultOrder'] = 1 + max((g.get('resultOrder', 0) for g in season['games']), default=0)
    if reported:
        game['statReportedTotals'] = reported
    if parts:
        game['statParts'] = deepcopy(parts)
    for log in logs:
        log['gameId'] = game_id
    season['gameLogs'] = [log for log in season['gameLogs'] if log['gameId'] != game_id] + logs
    results.append({'gameId': game_id, 'scores': scores, 'playerLogs': len(logs)})
    return game


jett_notes = deepcopy(next(g for g in season['games'] if g['id'] == 'i-r06-g07')['statIdentityNotes'])
jett_id = next(log['playerId'] for log in season['gameLogs']
               if log['gameId'] == 'i-r06-g07' and log.get('sourceName') == 'Jettatron')
tapirs_logs = rows(ta, [
    ['spoof', 'Spoof', 'QB', [10,32,84,0], [0,122,0], None, [3,0,0], [1,0]],
    ['goodbadugly', 'Goodbadugly', 'WR', None, None, [5,37,3,0], [8,0,0], [9,0]],
    ['shaggy-tapir', 'Shaggy Tapir', 'OL', None, None, [1,22,6,0], [6,0,1], [33,0]],
    ['velacrus', 'Velcarus', 'OL', None, [0,18,0], [1,14,10,0], [3,0,1], [65,1]],
    ['twhy', 'Twhy', 'WR', None, None, [3,11,-1,0], [8,0,1], [7,1]],
    ['briggs', 'Briggs', 'OL', None, None, None, [3,2,0], [63,2]],
    ['kasper', 'Kasper', 'OL', None, None, None, [1,1,0], [82,0]],
])
next(log for log in tapirs_logs if log['playerId'] == 'goodbadugly')['sourceStatus'] = 'LEFT'
game = record('i-r04-g05', {bp:103, ta:0}, tapirs_logs + rows(bp, [
    ['miskie', 'Miskie', 'QB', [27,40,666,11], [0,42,2], None, [4,0,0], [1,0]],
    [jett_id, 'Jettatron', 'WR', None, None, [15,367,69,5], [14,0,6], [1,0]],
    ['thunder', 'Thunder', 'WR', None, None, [7,151,19,2], [7,0,1], [4,0]],
    ['bobbittoo', 'Bobbittoo', 'WR', None, None, [5,148,13,4], [4,0,3], [15,0]],
    ['mcburger', 'McBurger', 'OL', None, None, None, [16,9,0], [41,2]],
    ['angy', 'ANGY', 'OL', None, None, None, [13,6,0], [50,1]],
    ['levelingleo', '[BP] LevelingLeo', 'OL', None, None, None, [7,2,1], [66,1]],
]), {ta:[10,32,84,140,32,3,3,260,4,18], bp:[27,40,666,42,65,17,11,178,4,101]},
    ['cachedMedia(3).jpeg','cachedMedia(4).jpeg'], {'spoof':11,'miskie':3}, [
        'Burger People beat Tapirs 103–0. The Monarchs cosmetic team is Tapirs; both screenshots describe one game.',
        'The supplementary screenshot supplies the remaining blocking rows. McBurger has 9 sacks; the repeated LINE column does not add a second sack count.',
        'Miskie has 11 passing and 2 rushing TDs. Spoof threw 11 interceptions and Miskie threw 3; each is his team\'s only passer.',
        'Goodbadugly\'s LEFT label is an in-game status, not a roster transfer. All recorded game roles stay separate from current positions.',
        'Jettatron keeps the existing provisional Jett link and pending identity confirmation from the Primetime game.',
    ])
game['statIdentityNotes'] = deepcopy(jett_notes)

game = record('i-r05-g06', {bp:57, ot:35}, rows(ot, [
    ['how11e', 'How11e', 'QB', [17,34,303,2], [0,77,3], None, [7,0,0], [None,None]],
    ['aquas', 'Aquas', 'WR', None, None, [7,178,32,2], [2,0,1], [None,None]],
    ['gronk', 'EyeZ/Gronk', 'WR', None, None, [7,91,12,0], [11,0,0], [15,0]],
    ['jig', 'Jig', 'WR', None, None, [3,34,16,0], [8,1,2], [17,0]],
    ['gumey', 'Gumey', 'OL', None, None, None, [11,5,0], [57,0]],
    ['kalios', 'Kalios', 'OL', None, None, None, [10,4,0], [66,0]],
    ['stach', 'Stach', 'OL', None, None, None, [6,1,0], [60,0]],
]) + rows(bp, [
    ['miskie', 'Miskie', 'QB', [27,39,620,6], [0,46,2], None, [7,1,0], [None,None]],
    [jett_id, 'Jettatron', 'WR', None, None, [14,342,108,3], [9,0,4], [None,None]],
    ['hyreek', 'Hyreek', 'WR', None, None, [6,155,76,2], [5,0,1], [None,None]],
    ['bobbittoo', 'Bobbittoo', 'WR', None, None, [5,79,29,1], [9,0,1], [33,0]],
    ['teatree', 'TeaTree', 'OL', None, None, [2,44,0,0], [3,0,0], [68,0]],
    ['levelingleo', '[BP] LevelingLeo', 'OL', None, None, None, [5,2,0], [75,0]],
    ['angy', 'ANGY', 'OL', None, None, None, [4,3,0], [63,0]],
]), {ot:[17,34,303,77,55,11,3,231,None,60], bp:[27,39,620,46,42,6,6,272,None,213]},
    ['image(8).png'], {'how11e':6,'miskie':3}, [
        'Burger People beat Old Timers 57–35. Old Timers is the Vanguard cosmetic team.',
        'Miskie has 6 passing and 2 rushing TDs; How11e has 2 passing and 3 rushing TDs. Each is his team\'s only passer; Miskie threw 3 interceptions and How11e threw 6.',
        'Blocks and pancakes for How11e, Aquas, Miskie, Jettatron and Hyreek were cut off. Keep those individual fields unavailable and retain reported team blocks 231/272.',
        'The commissioner confirmed EyeZ/Gronk is archived Gronk. Link the existing career without assuming current roster membership.',
        'Jettatron keeps the existing provisional Jett link and pending identity confirmation.',
    ])
game['statIdentityNotes'] = {**deepcopy(jett_notes), 'gronk': {
    'sourceName':'EyeZ/Gronk','basis':'commissioner-confirmed','status':'confirmed'}}

record('i-r06-g04', {rp:32,hh:23}, rows(rp, [
    ['jbx', 'JBX', 'QB', [22,35,437,2], [0,186,3], None, [7,0,1], [2,0]],
    ['quan', 'quan', 'WR', None, None, [13,324,29,1], [13,0,5], [12,0]],
    ['matt', 'M', 'WR', None, None, [7,76,19,1], [5,0,1], [10,1]],
    ['destin', 'Destin', 'WR', None, None, [2,37,29,0], [6,0,0], [23,0]],
    ['sushi', 'sushi', 'OL', None, None, None, [7,4,0], [75,1]],
    ['humble', 'Humble', 'OL', None, None, None, [5,3,0], [58,0]],
    ['camnewtonslaptop', 'CamNewtonsLaptop', 'OL', None, None, None, [3,2,0], [60,0]],
]) + rows(hh, [
    ['darksubject', 'DarkSubject', 'QB', [17,34,300,1], [0,54,1], None, [5,0,1], [2,0]],
    ['davante', 'Davante', 'WR', None, None, [5,144,73,0], [15,0,3], [5,0]],
    ['gaminbruh', 'GaiminBruh', 'WR', None, None, [7,119,15,1], [8,0,2], [17,0]],
    ['exceptionally-medicore', 'Exceptionally Mediocre', 'DL', None, None, [1,20,18,0], [8,6,0], [47,0]],
    ['esitt', 'Esitt™', 'WR', None, None, [2,17,0,0], [5,1,0], [4,0]],
    ['major-syn', 'Major Syn', 'DL', None, None, [2,0,0,0], [9,6,0], [38,0]],
    ['veresed', 'versed', 'OL', None, None, None, [6,3,0], [64,2]],
]), {rp:[22,35,437,186,46,9,7,240,2,77], hh:[17,34,300,54,56,16,6,177,2,106]},
    ['image(9).png','image(10).png'], {'jbx':6,'darksubject':7}, [
        'Rat Pack beat Hellhounds 32–23. Vanguard is Rat Pack and Phantoms is Hellhounds; the two screenshots describe one game.',
        'The supplementary screenshot supplies every remaining blocking row. Preserve all explicit TD splits: JBX 2 passing/3 rushing and DarkSubject 1 passing/1 rushing.',
        'JBX and DarkSubject are the only passers and threw 6 and 7 interceptions respectively.',
        'CamNewtonsLaptop links to the exact existing archive name. Current roster membership is unconfirmed; do not merge the separately named CamNewton archive without confirmation. Destin\'s current roster assignment remains unconfirmed.',
    ])

record('i-r05-g03', {rp:43,sp:21}, scoreboard_rows(rp, [
    ['jbx', 'JBX', 'QB', 18,31,304,1,0,200,5,8,0,2,6,2265],
    ['sushi', 'sushi', 'OL', 0,0,0,0,0,0,73,5,0,0,0,1490],
    ['camnewtonslaptop', 'CamNewtonsLaptop', 'OL', 0,0,0,0,0,0,70,6,4,0,0,1345],
    ['humble', 'Humble', 'OL', 0,0,0,0,0,0,57,4,2,0,0,990],
    ['quan', 'quan', 'WR', 1,1,0,6,79,0,17,10,1,2,1,895],
    ['matt', 'M', 'WR', 0,0,0,5,86,0,11,5,0,0,1,686],
    ['destin', 'Destin', 'WR', 0,0,0,7,139,0,34,2,1,1,1,480],
]) + scoreboard_rows(sp, [
    ['lyndeaux', '[300] Lyndeaux', 'QB', 15,27,332,0,0,39,6,8,1,0,2,1355],
    ['visc', '[300] Visc', 'WR', 0,0,0,7,179,0,7,14,0,1,0,1095],
    ['alto', '[300] Alto', 'OL', 0,0,0,0,0,0,39,13,2,0,0,955],
    ['xtails', 'XTails', 'OL', 0,0,0,0,0,0,41,6,3,0,0,815],
    ['dank', '[300] dank', 'OL', 0,0,0,1,20,0,42,3,1,1,1,750],
    ['numms', '[300] numms', 'DB', 0,0,0,1,9,0,7,9,0,2,0,640],
    ['hypers', '[300] Hypers', 'WR', 0,0,0,6,124,0,17,6,0,1,1,540],
]), {rp:[19,32,304,200,40,8,5,267,None,None], sp:[15,27,332,39,59,7,5,159,None,None]},
    ['image(20261213-134759).png'], {'jbx':5,'quan':0,'lyndeaux':5}, [
        'Rat Pack beat Spartans 43–21. Monarchs is Rat Pack and Bolts is Spartans.',
        'The Scoreboard supplies combined TD credits and game scores, not explicit passing/rushing TD splits. Apply the commissioner\'s QB/WR defaults and preserve every combined credit. Dank\'s recorded role is OL, so his 1 TD credit remains untyped.',
        'Quan\'s 1/1 passing row is retained with JBX\'s 18/31. JBX and Lyndeaux each threw 5 interceptions; Quan threw 0.',
        'Carries, YAC and pancakes were not supplied and remain unavailable. CamNewtonsLaptop and Destin link to their archive identities without assuming current roster membership.',
    ], source='scoreboard')

game = record('i-r04-g08', {pf:28,pt:16}, scoreboard_rows(pf, [
    ['larrythelegend', 'Larry!', 'QB', 14,28,310,0,0,156,6,3,0,0,4,1430],
    ['stimp', 'Stimp', 'OL', 0,0,0,0,0,0,48,9,7,0,0,1145],
    ['togaed', 'togaed64', 'OL', 0,0,0,0,0,0,59,5,5,0,0,1015],
    ['ghostdg', 'GhostDG', 'WR', 0,0,0,7,195,0,8,11,0,1,1,984],
    ['charlemagne', 'Charlemagne', 'OL', 0,0,0,0,0,0,58,3,2,0,0,850],
    ['itachi', 'Itachi', 'WR', 0,0,0,6,115,0,25,4,0,1,0,555],
    ['ty', 'Ty$', 'DB', 0,0,0,1,0,0,5,6,0,3,0,415],
]) + scoreboard_rows(pt, [
    ['papa-shock', 'Papa Shock', 'WR', 0,0,0,10,296,0,2,11,0,2,1,1546],
    ['yoloswag', 'yoloswag', 'QB', 16,25,438,0,0,18,1,6,5,0,2,1405],
    ['srt-omg-ryu-line', 'SRT OMG!', 'OL', 0,0,0,0,0,0,42,4,2,0,0,740],
    ['buff-bagwell', 'Buff Bagwell', 'OL', 0,0,0,0,0,0,36,4,0,0,0,730],
    ['tco', 'tco', 'WR', 0,0,0,5,126,0,5,7,0,1,1,712],
    ['light-skin-bandit', 'LightSkinBandit', 'OL', 0,0,0,0,0,0,27,5,3,0,0,695],
    ['mayo', 'Mayo', 'WR', 0,0,0,1,16,0,7,4,0,2,0,430],
]), {pf:[14,28,310,156,41,14,5,209,None,None], pt:[16,25,438,18,41,10,5,120,None,None]},
    ['image(20261213-134829).png'], {'larrythelegend':5,'yoloswag':5}, [
        'Pink Flamingos beat Primetime 28–16. Pink Flamingos is the Krakens cosmetic team.',
        'Commissioner confirmed Larry! is archived LarryTheLegend and togaed64 is the former Tapirs player Toga. GhostDG is recorded as a new player. Their game statistics belong to Pink Flamingos; current roster membership was not supplied.',
        'All Scoreboard TD credits and game scores are retained. Apply the commissioner\'s QB/WR TD defaults; no explicit alternative split was supplied.',
        'Larry and Yoloswag are the only passers and each threw 5 interceptions. Carries, YAC and pancakes were not supplied and remain unavailable.',
    ], source='scoreboard')
game['statIdentityNotes'] = {pid:{'sourceName':name,'basis':'commissioner-confirmed','status':'confirmed'}
                             for pid,name in [('larrythelegend','Larry!'),('togaed','togaed64')]}


def phase(label, scores, logs, expected, sources, passing_ints):
    prepare(logs, sources, passing_ints)
    totals, reported = team_totals(logs, expected)
    assert not reported and len(logs) == 14
    return {'label':label, 'scores':scores, 'teamStats':totals, 'gameLogs':logs, 'statSources':sources}


before_logs = rows(fa, [
    ['matteh', 'Matteh', 'QB/S', [9,13,199,1], [0,54,2], None, [1,0,1], [2,0]],
    ['yams', 'Yams', 'WR/CB', None, None, [4,116,99,0], [3,0,0], [4,0]],
    ['death', 'Death.', 'WR', None, None, [3,68,45,0], [7,0,0], [7,0]],
    ['divinerloco', 'DivinerLoco', 'RB/S', None, None, [2,15,8,1], [4,0,0], [13,0]],
    ['juice', 'Juice', 'OL/LB', None, None, None, [9,3,0], [22,0]],
    ['pulzy', 'Pulzy', 'OL/DL', None, None, None, [5,3,0], [25,0]],
    ['lus75', 'Lus75', 'OL/DL', None, None, None, [1,1,0], [21,0]],
]) + rows(ot, [
    ['how11e', 'How11e', 'QB/S', [10,13,173,1], [0,84,1], None, [4,0,0], [0,None]],
    ['aquas', 'Aquas', 'WR/CB', None, None, [4,113,32,0], [3,0,1], [3,0]],
    ['club', 'Captain_Club', 'RB/S', None, None, [4,42,-5,1], [3,0,0], [18,0]],
    ['ethan', 'Ethan', 'WR/CB', None, None, [2,18,1,0], [3,0,1], [7,0]],
    ['pants', 'Pants', 'OL/DL', None, None, None, [2,0,0], [31,0]],
    ['stach', 'Stach', 'OL/LB', None, None, None, [2,0,0], [36,0]],
    ['novatera', 'NovaTera', 'OL/DL', None, None, None, [1,1,0], [22,0]],
])
next(log for log in before_logs if log['playerId']=='death')['sourceStatus'] = 'LEFT'
before = phase('Before restart', {fa:21,ot:14}, before_logs,
               {fa:[9,13,199,54,30,7,1,94,0,152], ot:[10,13,173,84,18,1,2,117,None,28]},
               ['cachedMedia(6).jpeg','cachedMedia(5).jpeg'], {'matteh':2,'how11e':1})
after_logs = rows(fa, [
    ['matteh', 'Matteh', 'QB/CB', [6,13,155,1], [0,97,0], None, [1,0,2], [2,0]],
    ['yams', 'Yams', 'WR/CB', None, None, [4,88,18,0], [6,0,0], [7,0]],
    ['divinerloco', 'DivinerLoco', 'RB/S', None, None, [2,67,7,1], [1,0,1], [9,0]],
    ['juice', 'Juice', 'OL/LB', None, None, None, [8,3,0], [33,0]],
    ['pulzy', 'Pulzy', 'OL/DL', None, None, None, [6,4,0], [36,0]],
    ['lus75', 'Lus75', 'OL/DL', None, None, None, [1,1,0], [28,0]],
    ['the-guy', 'The Guy', 'WR/S', None, None, None, [2,0,1], [5,0]],
]) + rows(ot, [
    ['how11e', 'How11e', 'QB/S', [5,11,81,0], [0,71,0], None, [3,0,0], [1,0]],
    ['club', 'Captain_Club', 'WR/CB', None, None, [2,41,22,0], [4,0,1], [2,0]],
    ['aquas', 'Aquas', 'WR/CB', None, None, [2,34,8,0], [3,0,1], [4,0]],
    ['jig', 'Jig', 'RB/S', None, None, [1,6,5,0], [5,0,0], [10,0]],
    ['pants', 'Pants', 'OL/DL', None, None, None, [2,1,0], [24,0]],
    ['stach', 'Stach', 'OL/LB', None, None, None, [5,1,0], [33,0]],
    ['novatera', 'NovaTera', 'OL/DL', None, None, None, [0,0,0], [21,0]],
])
next(log for log in after_logs if log['playerId']=='juice')['sourceStatus'] = 'LEFT'
after = phase('After restart', {fa:10,ot:0}, after_logs,
              {fa:[6,13,155,97,25,8,4,120,0,25], ot:[5,11,81,71,22,2,2,95,0,35]},
              ['cachedMedia(7).jpeg','cachedMedia(8).jpeg'], {'matteh':2,'how11e':4})
parts = [before, after]
combined = {}
for part in parts:
    for row in part['gameLogs']:
        pid = row['playerId']
        if pid not in combined:
            combined[pid] = deepcopy(row)
        else:
            stats = combined[pid]['stats']
            for key in FIELDS + ['Recorded TDs']:
                stats[key] = total([stats[key], row['stats'][key]])
            finish(stats)
combined_logs = list(combined.values())
record('i-r06-g05', {fa:31,ot:14}, combined_logs,
       {fa:[15,26,354,151,55,15,5,214,0,177], ot:[15,24,254,155,40,3,4,212,None,63]},
       [name for part in parts for name in part['statSources']], {'matteh':4,'how11e':5}, [
           'Commissioner confirmed Fang won 31–14 after a glitch forced a restart: 21–14 before restart plus 10–0 afterward. The four screenshots describe two sessions of one game.',
           'Combine each session once and give each participant one game appearance. Fang used Death before the restart and The Guy afterward; Old Timers used Ethan before and Jig afterward. Each team therefore has 8 unique participants.',
           'Matteh totals 15/26 for 354 passing yards, 2 passing TDs, 151 rushing yards and 2 rushing TDs. How11e totals 15/24 for 254 passing yards, 1 passing TD, 155 rushing yards and 1 rushing TD.',
           'How11e\'s 0 first-session blocks follow the complete reported team total; his unseen first-session pancakes remain unavailable. Preserve each session\'s source roles and Club\'s -5 first-session YAC.',
           'Death and Juice\'s LEFT labels describe in-game disconnects, not transfers. The Guy\'s Fang statistics remain with Fang while his current Hellhounds roster assignment stays unchanged.',
       ], parts=parts)

apply_touchdown_defaults(season)
rebuild_player_totals(season)
path.write_text(json.dumps(season, ensure_ascii=False, indent=2) + '\n')
print(json.dumps({'results':results,'newArchiveLinks':['gronk','camnewtonslaptop','larrythelegend'],
                  'newPlayer':'ghostdg','restartParticipants':len(combined_logs)}))
