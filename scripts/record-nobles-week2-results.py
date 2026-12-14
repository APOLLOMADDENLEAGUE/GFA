"""Record Nobles' three supplied Week 2 games and confirmed source identities."""
import json
from pathlib import Path

from stat_rules import apply_touchdown_defaults, rebuild_player_totals

path = Path(__file__).resolve().parent.parent / 'current-season.json'
season = json.loads(path.read_text())
players = {p['id']: p for p in season['players']}
for pid, name in [('bonquiqui', 'Bonquiqui'), ('big-joey', 'big joey')]:
    if pid not in players:
        players[pid] = {'id': pid, 'name': name, 'position': 'OL', 'number': None, 'teamId': None}
        season['players'].append(players[pid])

FIELDS = ['Completions', 'Attempts', 'Pass Yards', 'Pass TDs', 'Pass INTs',
          'Rush Attempts', 'Rush Yards', 'Rush TDs', 'Receptions', 'Rec Yards',
          'Rec TDs', 'YAC', 'Tackles', 'Sacks', 'INTs', 'Blocks', 'Pancakes']
GROUPS = [('Completions', 'Attempts', 'Pass Yards', 'Pass TDs'),
          ('Rush Attempts', 'Rush Yards', 'Rush TDs'),
          ('Receptions', 'Rec Yards', 'YAC', 'Rec TDs'),
          ('Tackles', 'Sacks', 'INTs'), ('Blocks', 'Pancakes')]
TEAM_FIELDS = ['Completions', 'Attempts', 'Pass Yards', 'Rush Yards', 'Tackles',
               'Sacks', 'INTs', 'Blocks', 'Pancakes', 'YAC']
no, sp, pf, hh = 'nobles', 'spartans', 'pink-flamingos', 'hellhounds'
results = []


def rows(team, source):
    result = []
    for pid, name, role, *values in source:
        assert pid in players and len(values) == len(GROUPS)
        stats = {**dict.fromkeys(FIELDS, 0), 'Games Played': 1}
        for keys, supplied in zip(GROUPS, values):
            if supplied is not None:
                assert len(keys) == len(supplied)
                stats.update(zip(keys, supplied))
        stats['Recorded TDs'] = sum(stats[k] for k in ['Pass TDs', 'Rush TDs', 'Rec TDs'])
        result.append({'playerId': pid, 'sourceName': name, 'sourcePosition': role,
                       'teamId': team, 'stats': stats})
    return result


def record(game_id, scores, logs, expected, sources, interceptions, notes, discrepancies=None):
    game = next(g for g in season['games'] if g['id'] == game_id)
    assert game['week'] == 2 and game.get('statsStatus') != 'void'
    assert game['status'] == 'scheduled' or game.get('statSources') == sources
    assert {game['homeTeamId'], game['awayTeamId']} == set(scores)
    assert len(logs) == len({log['playerId'] for log in logs}) == 14
    discrepancies = discrepancies or {}
    for log in logs:
        stats = log['stats']
        stats['Pass INTs'] = interceptions.get(log['playerId'], 0)
        assert stats['Pass INTs'] <= stats['Attempts'] - stats['Completions']
        stats['Comp %'] = f"{100 * stats['Completions'] / stats['Attempts']:.1f}%" if stats['Attempts'] else None
        log.update(gameId=game_id, statSources=sources)
    totals = {}
    for tid, target in expected.items():
        team_rows = [log['stats'] for log in logs if log['teamId'] == tid]
        assert len(team_rows) == 7
        stats = {key: sum(row[key] for row in team_rows) for key in TEAM_FIELDS}
        assert list(stats.values()) == target, (game_id, tid, stats, target)
        for passing, receiving in [('Completions', 'Receptions'), ('Pass Yards', 'Rec Yards'), ('Pass TDs', 'Rec TDs')]:
            pair = {'passing':sum(row[passing] for row in team_rows), 'receiving':sum(row[receiving] for row in team_rows)}
            if pair['passing'] != pair['receiving']:
                assert discrepancies.get(tid, {}).get(passing) == pair, (game_id, tid, passing, pair)
        other = next(other for other in expected if other != tid)
        assert sum(row['Pass INTs'] for row in team_rows) == expected[other][6]
        stats['Total Yards'] = stats['Pass Yards'] + stats['Rush Yards']
        stats['Comp %'] = f"{100 * stats['Completions'] / stats['Attempts']:.1f}%"
        totals[tid] = stats
    game.update(status='final', homeScore=scores[game['homeTeamId']],
                awayScore=scores[game['awayTeamId']], teamStats=totals,
                statSource='box-score', statSources=sources, statNotes=notes)
    if 'resultOrder' not in game:
        game['resultOrder'] = 1 + max((g.get('resultOrder', 0) for g in season['games']), default=0)
    if discrepancies:
        game['statDiscrepancies'] = discrepancies
    season['gameLogs'] = [log for log in season['gameLogs'] if log['gameId'] != game_id] + logs
    results.append({'gameId':game_id,'scores':scores,'playerLogs':len(logs)})
    return game


record('i-r04-g04', {no:7,sp:107}, rows(no, [
    ['luck', 'Luck', 'QB', [7,22,125,1], [0,36,0], None, [5,0,0], [16,2]],
    ['twix', 'Twix', 'WR', None, None, [5,112,55,1], [9,0,1], [25,0]],
    ['seen', 'seen', 'OL', None, [0,-1,0], [2,13,0,0], [6,0,0], [42,0]],
    ['astro', 'astrodosa', 'OL', None, None, None, [12,0,1], [17,0]],
    ['bonquiqui', 'Bonquiqui', 'OL', None, None, None, [2,2,0], [64,0]],
    ['vxie', 'Vxie', 'OL', None, None, None, [2,0,0], [69,0]],
    ['big-joey', 'big joey', 'OL', None, None, None, [0,0,0], [49,0]],
]) + rows(sp, [
    ['lyndeaux', '[300] Lyndeaux', 'QB', [27,39,738,11], [0,31,4], None, [1,0,2], [2,0]],
    ['visc', '[300] Visc', 'WR', None, None, [13,272,19,5], [5,0,2], [3,0]],
    ['numms', '[300] numms', 'WR', None, None, [8,241,8,3], [8,1,3], [5,0]],
    ['hypers', '[300] Hypers', 'WR', None, None, [6,225,23,3], [7,2,5], [28,0]],
    ['xtails', 'XTails', 'DL', None, None, None, [14,12,0], [56,2]],
    ['alto', '[300] Alto', 'OL', None, None, None, [14,5,0], [37,1]],
    ['uki', '[300] Uki', 'OL', None, None, None, [8,4,0], [60,1]],
]), {no:[7,22,125,35,36,2,2,282,2,55], sp:[27,39,738,31,57,24,12,191,4,50]},
    ['76813d81128e0fb12f2bf2e9c78ae931.png','8d767224199e3daa89f1eb419ef5aef1.png'],
    {'luck':12,'lyndeaux':2}, [
        'Spartans beat Nobles 107–7. Nobles is the Timberwolves cosmetic team and Spartans is Bolts. Both screenshots describe one game; the supplementary rows count once.',
        'Lyndeaux has 11 passing and 4 rushing TDs, for 15 total credits. Luck has 1 passing and 0 rushing TDs. Each is his team\'s only passer; Luck threw 12 interceptions and Lyndeaux threw 2.',
        'Seen\'s -1 rushing yard is retained: Nobles has 35 rushing yards and 160 total yards. Astro\'s recorded OL role stays separate from his current WR position.',
        'Big joey\'s missing defensive row contributes 0 tackles, sacks and interceptions, as the other six rows already account for all reported defensive totals; the LINE row also explicitly shows 0 sacks.',
        'The commissioner identified Bonquiqui and big joey as new players. Their game statistics belong to Nobles; current roster membership was not separately supplied.',
    ])

game = record('i-r06-g06', {no:7,pf:46}, rows(no, [
    ['luck', 'Luck', 'QB', [13,29,214,1], [0,77,0], None, [4,1,0], [10,0]],
    ['seen', 'seen', 'WR', None, None, [8,103,44,0], [10,0,1], [6,0]],
    ['twix', 'Twix', 'WR', None, None, [2,70,29,0], [8,0,1], [11,0]],
    ['astro', 'astrodosa', 'WR', None, None, [3,41,-1,1], [1,0,0], [37,0]],
    ['vxie', 'Vxie', 'OL', None, None, None, [3,2,0], [59,0]],
    ['bonquiqui', 'Bonquiqui', 'OL', None, None, None, [2,1,0], [67,0]],
    ['big-joey', 'big joey', 'OL', None, None, None, [1,1,0], [48,1]],
]) + rows(pf, [
    ['larrythelegend', 'Larry!', 'QB', [17,33,432,6], [0,39,0], None, [4,0,2], [5,0]],
    ['itachi', 'Itachi', 'WR', None, None, [10,251,10,3], [7,1,5], [7,0]],
    ['ghostdg', 'GhostDG', 'WR', None, None, [5,95,12,3], [6,0,1], [5,0]],
    ['ty', 'Ty$', 'WR', None, None, [2,91,11,0], [8,0,1], [5,0]],
    ['charlemagne', 'Charlemagne', 'OL', None, None, None, [8,5,0], [39,1]],
    ['stimp', 'Stimp', 'DL', None, None, None, [7,7,0], [42,0]],
    ['togaed', 'togaed64', 'OL', None, None, None, [3,2,0], [52,0]],
]), {no:[13,29,214,77,29,5,2,238,1,72], pf:[17,33,432,39,43,15,9,155,1,33]},
    ['image(20261214-062601-96448041).png','image(20261214-062601).png'],
    {'luck':9,'larrythelegend':2}, [
        'Pink Flamingos beat Nobles 46–7. Nobles is the Vanguard cosmetic team and Pink Flamingos is Phantoms. The supplementary screenshot supplies the remaining blocking rows; repeated rows count once.',
        'The commissioner confirmed Larry has 432 passing yards. With 39 rushing yards, the saved Pink Flamingos offense is 471 yards, matching the first screenshot.',
        'Source mismatch retained: the receiving rows total 437 yards, and the other screenshot reports 437 passing/476 total yards. Keep the commissioner-confirmed 432 passing yards and all supplied receiving values; do not assign or remove the unmatched 5 yards from a receiver.',
        'Larry has 6 passing and 0 rushing TDs. Luck threw 9 interceptions and Larry threw 2; each is his team\'s only passer.',
        'Preserve Astro\'s -1 YAC. Larry! and togaed64 retain their confirmed LarryTheLegend and Toga identities, and GhostDG retains the profile created for the Primetime result.',
    ], {pf:{'Pass Yards':{'passing':432,'receiving':437}}})
game['statSourceVariants'] = [
    {'statSource':'image(20261214-062601-96448041).png','teamId':pf,
     'teamStats':{'Pass Yards':432,'Total Yards':471}},
    {'statSource':'image(20261214-062601).png','teamId':pf,
     'teamStats':{'Pass Yards':437,'Total Yards':476}},
]
game['statConfirmedValues'] = {'larrythelegend':{'Pass Yards':432}}

game = record('i-r05-g05', {no:24,hh:68}, rows(hh, [
    ['darksubject', 'DarkSubject', 'QB', [29,39,610,6], [0,174,3], None, [6,0,0], [1,0]],
    ['esitt', 'Esitt™', 'WR', None, None, [11,240,26,2], [7,0,2], [5,1]],
    ['davante', 'D', 'WR', None, None, [5,186,99,2], [11,0,5], [6,0]],
    ['gaminbruh', 'GaiminBruh', 'WR', None, None, [7,97,4,1], [4,0,2], [19,0]],
    ['exceptionally-medicore', 'Exceptionally Mediocre', 'OL', None, None, [4,64,25,1], [8,4,0], [66,0]],
    ['rocket-man', 'Rocket Man', 'OL', None, None, [2,23,11,0], [6,4,0], [64,0]],
    ['veresed', 'versed', 'OL', None, None, None, [7,4,0], [67,2]],
]) + rows(no, [
    ['luck', 'Luck', 'QB', [19,33,381,4], [0,45,0], None, [13,1,0], [1,0]],
    ['astro', 'astrodosa', 'WR', None, None, [7,163,83,2], [8,1,0], [48,0]],
    ['twix', 'Twix', 'WR', None, None, [7,142,15,1], [13,0,2], [17,0]],
    ['seen', 'seen', 'WR', None, None, [5,76,10,1], [6,0,1], [13,0]],
    ['folapa', 'folapafish', 'OL', None, None, None, [7,2,1], [44,1]],
    ['big-joey', 'big joey', 'OL', None, None, None, [5,1,0], [46,0]],
    ['bonquiqui', 'Bonquiqui', 'OL', None, None, None, [5,1,0], [59,0]],
]), {hh:[29,39,610,174,49,12,9,228,3,165], no:[19,33,381,45,57,6,4,228,1,108]},
    ['image(20261214-062601-18386844).png','image(20261214-062602).png'],
    {'darksubject':4,'luck':9}, [
        'Hellhounds beat Nobles 68–24. Hellhounds is the Krakens cosmetic team and Nobles is Pharaohs. Both screenshots describe one game; all supplementary blocking rows are retained once.',
        'The commissioner confirmed D is the existing Hellhounds player Davante. Keep the screenshot name and this game-specific identity link without merging unrelated archive names.',
        'DarkSubject has 6 passing and 3 rushing TDs; Luck has 4 passing and 0 rushing TDs. Luck threw 9 interceptions and DarkSubject threw 4; each is his team\'s only passer.',
        'Astrodosa, folapafish and versed retain the existing Astro, Folapa and Veresed identities. Each game\'s recorded roles stay separate from current roster positions.',
    ])
game['statIdentityNotes'] = {'davante':{'sourceName':'D','basis':'commissioner-confirmed','status':'confirmed'}}

apply_touchdown_defaults(season)
rebuild_player_totals(season)
path.write_text(json.dumps(season, ensure_ascii=False, indent=2) + '\n')
print(json.dumps({'results':results,'newPlayers':['bonquiqui','big-joey'],
                  'confirmedDavanteAlias':'D','confirmedLarryPassingYards':432}))
