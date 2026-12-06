"""Import supplied December 4 results without changing other games or archives."""
import json
from pathlib import Path
from stat_rules import apply_touchdown_defaults

ROOT = Path(__file__).resolve().parent.parent
path = ROOT / 'current-season.json'
season = json.loads(path.read_text())
players = {p['id']: p for p in season['players']}
for pid, name, tid, role in [('marrero', 'Marrero', 'pink-kangaroos', 'OL'),
                             ('jbl', 'JBL', 'ghost', 'WR'), ('pants', 'Pants', 'old-timers', 'OL')]:
    if pid not in players:
        players[pid] = {'id': pid, 'name': name, 'teamId': tid, 'position': role, 'number': None}
        season['players'].append(players[pid])
    assert players[pid]['teamId'] == tid
players['spxrks']['teamId'] = 'pink-kangaroos'
players['dootmean']['teamId'] = 'ghost'
players['cbz']['teamId'] = 'tapirs'
for pid, names in {'spxrks': ['Sparks', 'yak'], 'jbl': ['sjw'],
                   'chrispnutts': ['Chris P Nutts'], '2tacos': ['Mc2Tacos'],
                   'levelingleo': ['[BP] LevelingLeo'], 'death': ['Death.'],
                   'veresed': ['versed'], 'how11e': ['12th best QB How11e'],
                   'club': ['Captain_Club'], 'esitt': ['Esitt™']}.items():
    players[pid]['aliases'] = list(dict.fromkeys([*players[pid].get('aliases', []), *names]))

BASE = dict.fromkeys(['Completions', 'Attempts', 'Pass Yards', 'Pass TDs', 'Pass INTs',
    'Rush Attempts', 'Rush Yards', 'Rush TDs', 'Receptions', 'Rec Yards', 'Rec TDs',
    'YAC', 'Tackles', 'Sacks', 'INTs', 'Blocks', 'Pancakes'], 0)
BASE['Games Played'] = 1
GROUPS = [('Completions', 'Attempts', 'Pass Yards', 'Pass TDs'),
          ('Rush Attempts', 'Rush Yards', 'Rush TDs'),
          ('Receptions', 'Rec Yards', 'YAC', 'Rec TDs'),
          ('Tackles', 'Sacks', 'INTs'), ('Blocks', 'Pancakes')]
results = []


def box_rows(tid, rows):
    logs = []
    for pid, name, role, *groups in rows:
        assert len(groups) == len(GROUPS)
        stats = dict(BASE)
        for keys, values in zip(GROUPS, groups):
            if values is not None:
                assert len(keys) == len(values)
                stats.update(zip(keys, values))
        logs.append({'playerId': pid, 'sourceName': name, 'sourcePosition': role,
                     'teamId': tid, 'stats': stats})
    return logs


def record(game_id, scores, logs, sources, expected, source='box-score', notes=(), discrepancies=None, reported=None, pass_ints=None):
    game = next(g for g in season['games'] if g['id'] == game_id)
    assert game['status'] == 'scheduled' or game.get('statSources') == sources
    assert game.get('statsStatus') != 'void'
    assert {game['homeTeamId'], game['awayTeamId']} == set(scores)
    assert len(logs) == len({l['playerId'] for l in logs}) == 14
    team_stats = {}
    for tid in scores:
        rows = [l['stats'] for l in logs if l['teamId'] == tid]
        assert len(rows) == 7
        totals = {}
        for key in ['Completions', 'Attempts', 'Pass Yards', 'Rush Yards', 'Tackles',
                    'Sacks', 'INTs', 'Blocks', 'Pancakes', 'YAC']:
            values = [r[key] for r in rows]
            totals[key] = None if any(v is None for v in values) else sum(values)
        totals['Total Yards'] = totals['Pass Yards'] + totals['Rush Yards']
        totals['Comp %'] = f"{100 * totals['Completions'] / totals['Attempts']:.1f}%"
        for key, value in (reported or {}).get(tid, {}).items():
            assert totals[key] is None, 'Only missing individual rows need a reported team total'
            totals[key] = value
        for key, value in expected[tid].items():
            assert totals[key] == value, (game_id, tid, key, totals[key], value)
        catches = sum(r['Receptions'] for r in rows)
        if totals['Completions'] != catches:
            assert (discrepancies or {}).get(tid, {}).get('Completions') == {'passing':totals['Completions'],'receiving':catches}
        team_stats[tid] = totals
    for tid in scores:
        rows = [l['stats'] for l in logs if l['teamId'] == tid]
        passers = [r for r in rows if r['Attempts']]
        other = next(t for t in scores if t != tid)
        if len(passers) == 1:
            passers[0]['Pass INTs'] = team_stats[other]['INTs']
        else:
            for log in [l for l in logs if l['teamId']==tid and l['stats']['Attempts']]:
                log['stats']['Pass INTs'] = (pass_ints or {}).get(log['playerId'])
    for log in logs:
        assert log['playerId'] in players and log['teamId'] in scores
        stats = log['stats']
        stats['Comp %'] = f"{100 * stats['Completions'] / stats['Attempts']:.1f}%" if stats['Attempts'] else None
        stats['Recorded TDs'] = stats['Scoreboard TDs'] if 'Scoreboard TDs' in stats else sum(stats[k] for k in ['Pass TDs', 'Rec TDs', 'Rush TDs'])
        if source != 'scoreboard' and 'Scoreboard TDs' in stats:
            assert stats['Recorded TDs'] == sum(stats[k] for k in ['Pass TDs', 'Rec TDs', 'Rush TDs'])
        log['gameId'] = game_id
    game.update(status='final', homeScore=scores[game['homeTeamId']],
                awayScore=scores[game['awayTeamId']], teamStats=team_stats,
                statSource=source, statSources=sources,
                statNotes=[*notes, 'For teams with one listed passer, passing interceptions are derived from the opposing defensive interceptions.'])
    if discrepancies:
        game['statDiscrepancies'] = discrepancies
    if reported:
        game['statReportedTotals'] = reported
    season['gameLogs'] = [l for l in season['gameLogs'] if l['gameId'] != game_id] + logs
    results.append({'gameId': game_id, 'scores': scores, 'playerLogs': len(logs)})


pk, sp, gh, bp, ma, fa = 'pink-kangaroos', 'spartans', 'ghost', 'the-burger-people', 'mambas', 'fang'
# Each box-score row: ID, source name, source role, passing, rushing, receiving,
# defense, blocking. A missing group means the player had no row in that category.
record('i-r03-g05', {pk: 36, sp: 21},
    box_rows(sp, [
        ['lyndeaux', '[300] Lyndeaux', 'QB', [10,26,257,0], [0,125,3], None, [2,0,0], [6,0]],
        ['visc', '[300] Visc', 'WR', None, None, [3,116,20,0], [13,0,4], [9,0]],
        ['hypers', '[300] Hypers', 'WR', None, None, [5,71,6,0], [8,0,1], [13,0]],
        ['numms', '[300] numms', 'WR', None, None, [2,70,0,0], [13,0,3], [12,0]],
        ['xtails', 'XTails', 'OL', None, None, None, [9,8,0], [58,1]],
        ['dank', '[300] dank', 'OL', None, None, None, [9,6,0], [55,1]],
        ['uki', '[300] Uki', 'OL', None, None, None, [3,2,0], [69,0]],
    ]) + box_rows(pk, [
        ['lunar', 'bus jibber', 'QB', [27,45,506,4], [0,88,1], None, [5,1,1], [3,1]],
        ['csn', 'csn', 'WR', None, None, [13,194,68,1], [6,0,1], [5,0]],
        ['spxrks', 'sparks', 'WR', None, None, [7,160,50,0], [12,0,3], [13,0]],
        ['coleworld', 'Coleworld', 'WR', None, None, [7,152,14,3], [8,0,2], [4,0]],
        ['yfi', 'YFI', 'OL', None, None, None, [8,6,0], [66,1]],
        ['marrero', 'Marrero', 'OL', None, [0,14,0], None, [8,4,0], [54,0]],
        ['chrispnutts', 'Chris P Nutts', 'OL', None, None, None, [1,0,0], [63,0]],
    ]), ['Screenshot_2026-12-04_233234.png', 'Screenshot_2026-12-04_233243.png'],
    {sp: {'Total Yards':382, 'Pass Yards':257, 'Rush Yards':125, 'Sacks':16, 'INTs':8, 'Tackles':57, 'Blocks':222},
     pk: {'Total Yards':608, 'Pass Yards':506, 'Rush Yards':102, 'Sacks':11, 'INTs':7, 'Tackles':48, 'Blocks':208}})

record('i-r02-g04', {pk: 54, ma: 30},
    box_rows(ma, [
        ['jipper', 'Jipper', 'QB', [22,41,416,4], [0,28,0], None, [8,0,1], [1,0]],
        ['ak41', 'AK41', 'WR', None, None, [15,231,51,2], [14,0,3], [4,0]],
        ['eden', 'Eden', 'WR', None, None, [2,73,21,1], [6,0,0], [7,1]],
        ['dongabe', 'Donga-be', 'WR', None, None, [5,71,0,0], [10,0,2], [23,0]],
        ['whitey', 'Whitey', 'OL', None, None, None, [5,5,0], [43,0]],
        ['meritor', 'Meritor', 'OL', None, None, None, [4,2,0], [53,0]],
        ['flashover', 'Flashover', 'OL', None, None, None, [1,0,0], [61,0]],
    ]) + box_rows(pk, [
        ['lunar', 'bus jibber', 'QB', [27,52,659,5], [0,67,3], None, [7,1,0], [1,0]],
        ['csn', 'csn', 'WR', None, None, [11,290,19,3], [14,0,5], [4,0]],
        ['spxrks', 'sparks', 'WR', None, None, [8,236,2,2], [7,0,3], [23,0]],
        ['coleworld', 'Coleworld', 'WR', None, None, [8,133,40,0], [8,0,1], [3,0]],
        ['punisher', 'PunisherF5', 'OL', None, None, None, [8,7,0], [66,0]],
        ['yfi', 'YFI', 'OL', None, None, None, [5,4,0], [66,0]],
        ['ganstagary', 'Gangsta Gary', 'OL', None, None, None, [2,1,0], [57,0]],
    ]), ['Screenshot_2026-12-04_223842.png', 'Screenshot_2026-12-04_223850.png'],
    {ma: {'Total Yards':444, 'Pass Yards':416, 'Rush Yards':28, 'Sacks':7, 'INTs':6, 'Tackles':48, 'Blocks':192},
     pk: {'Total Yards':726, 'Pass Yards':659, 'Rush Yards':67, 'Sacks':13, 'INTs':9, 'Tackles':51, 'Blocks':220}},
    notes=['Source mismatch: Jipper is shown with 416 passing yards and 4 passing TDs; Mambas receiving rows total 375 yards and 3 TDs. All supplied values are preserved; no receiver was assigned the unmatched 41 yards or TD.'],
    discrepancies={ma: {'Pass Yards': {'passing':416, 'receiving':375}, 'Pass TDs': {'passing':4, 'receiving':3}}})

# Scoreboard fields: CMP, ATT, passing yards, catches, receiving yards, rushing
# yards, blocks, tackles, sacks, interceptions, combined TD credits, game score.
def scoreboard_rows(tid, rows):
    keys = ['Completions','Attempts','Pass Yards','Receptions','Rec Yards',
            'Rush Yards','Blocks','Tackles','Sacks','INTs','Scoreboard TDs','Game Score']
    logs = []
    for pid, name, role, *values in rows:
        assert len(values) == len(keys)
        stats = {**BASE, **dict(zip(keys, values))}
        stats.update(YAC=None, Pancakes=None, **{'Rush Attempts':None})
        for key, condition in [('Pass TDs', stats['Attempts']), ('Rec TDs', stats['Receptions']), ('Rush TDs', True)]:
            stats[key] = None if condition and stats['Scoreboard TDs'] else 0
        logs.append({'playerId':pid, 'sourceName':name, 'sourcePosition':role, 'teamId':tid, 'stats':stats})
    return logs

record('i-r03-g04', {gh:36, bp:12},
    scoreboard_rows(gh, [
        ['gunslinger','Gunslinger','QB',25,36,470,0,0,29,3,6,1,0,5,1655],
        ['dootmean','Dootmean','WR',0,0,0,7,138,0,8,15,2,4,3,1526],
        ['jbl','sjw','WR',0,0,0,4,108,20,29,9,5,0,1,1040],
        ['rj','RJ','OL',0,0,0,1,24,0,47,5,1,0,0,975],
        ['cheesecake','cheesecake','OL',0,0,0,0,0,0,43,9,2,0,0,935],
        ['juju','juju','WR',0,0,0,6,77,0,21,8,0,1,1,650],
        ['ralstoc','Ralstoc','WR',0,0,0,7,123,0,7,6,0,1,0,538],
    ]) + scoreboard_rows(bp, [
        ['miskie','Miskie','QB',16,34,310,0,0,94,2,7,1,3,2,1525],
        ['mcburger','McBurger','OL',0,0,0,0,0,0,69,2,1,1,0,1370],
        ['levelingleo','[BP] LevelingLeo','OL',0,0,0,1,26,0,78,3,1,0,0,1090],
        ['jett','Jett','WR',0,0,0,9,189,0,8,9,0,1,2,1076],
        ['2tacos','Mc2Tacos','OL',0,0,0,0,0,0,78,2,1,0,0,1055],
        ['bobbittoo','Bobbittoo','OL',0,0,0,2,19,0,28,9,0,0,0,820],
        ['hyreek','Hyreek','WR',0,0,0,4,76,0,6,8,0,2,0,624],
    ]), ['image(20261205-044343).png'],
    {gh:{'Total Yards':519,'Pass Yards':470,'Rush Yards':49,'Sacks':11,'INTs':6,'Tackles':58,'Blocks':158},
     bp:{'Total Yards':404,'Pass Yards':310,'Rush Yards':94,'Sacks':4,'INTs':7,'Tackles':40,'Blocks':269}},
    source='scoreboard', notes=['Recorded from the Scoreboard tab. TD* is its combined TD column; passing/rushing/receiving TD splits, carries, YAC, and pancakes were not supplied.'])

fang_logs = box_rows(fa, [
    ['matteh','Matteh','QB',[20,30,444,2],[0,107,3],None,[8,2,0],[0,None]],
    ['mai','Mai','WR',None,None,[12,310,85,1],[8,0,1],[1,None]],
    ['death','Death.','WR',None,[0,39,1],[5,57,25,0],[14,0,5],[10,None]],
    ['juice','Juice','DL',None,None,None,[12,8,0],[50,0]],
    ['bigbrobanana','BigBroBanana','OL',None,None,None,[7,5,0],[47,0]],
    ['pulzy','Pulzy','OL',None,None,None,[5,1,0],[41,0]],
    ['divinerloco','DivinerLoco','WR',None,None,[3,77,36,1],[2,0,0],[25,0]],
]) + box_rows(bp, [
    ['miskie','Miskie','QB',[15,31,230,0],[0,108,0],None,[9,0,1],[5,None]],
    ['mcburger','McBurger','OL',None,None,None,[7,4,0],[66,0]],
    ['levelingleo','[BP] LevelingLeo','OL',None,None,None,[5,3,0],[52,0]],
    ['jett','Jett','WR',None,None,[7,124,-9,0],[9,0,0],[10,0]],
    ['2tacos','Mc2Tacos','OL',None,None,None,[0,0,0],[68,0]],
    ['bobbittoo','Bobbittoo','WR',None,None,[2,48,19,0],[5,0,1],[16,0]],
    ['hyreek','Hyreek','WR',None,None,[6,58,26,0],[7,0,0],[6,0]],
])
credits = {'matteh':(5,1825),'mai':(1,1280),'death':(1,1211),'juice':(0,1150),
           'bigbrobanana':(0,855),'pulzy':(0,825),'divinerloco':(1,560),
           'miskie':(0,1480),'mcburger':(0,1440),'levelingleo':(0,845),
           'jett':(0,734),'2tacos':(0,660),'bobbittoo':(0,445),'hyreek':(0,430)}
for log in fang_logs:
    log['stats']['Scoreboard TDs'], log['stats']['Game Score'] = credits[log['playerId']]
record('i-r01-g02', {fa:42,bp:0}, fang_logs,
    ['image(20261205-044635).png', 'image(20261205-044635-35560712).png'],
    {fa:{'Total Yards':590,'Pass Yards':444,'Rush Yards':146,'Sacks':16,'INTs':6,'Tackles':56,'Blocks':174},
     bp:{'Total Yards':338,'Pass Yards':230,'Rush Yards':108,'Sacks':7,'INTs':2,'Tackles':42,'Blocks':223}},
    notes=['Box Score and Scoreboard values combined. Pancakes for Matteh, Mai, Death, and Miskie were not visible and remain unknown. Jett’s supplied YAC is -9.'])

ta, pf = 'tapirs', 'pink-flamingos'
# Two crash/restart parts count as one appearance for every player. These are
# source values except the commissioner's explicit -1 Spoof/Goodbadugly TD edit.
first = box_rows(ta, [
    ['spoof','Spoof','QB',[7,12,98,1],[0,31,0],None,[0,0,0],[0,None]],
    ['twhy','Twhy','WR',None,None,[4,59,12,1],[2,0,1],[2,0]],
    ['goodbadugly','Goodbadugly','WR',None,None,[2,25,14,0],[0,0,1],[0,None]],
    ['cbz','CBZ','WR',None,None,[1,14,0,0],[4,0,0],[10,0]],
    ['lt-dan','LT. Dan','OL',None,None,None,[2,2,0],[23,0]],
    ['dome','Dome','OL',None,None,None,[2,1,0],[14,0]],
    ['velacrus','Velcarus','OL',None,None,None,[2,1,0],[18,1]],
]) + box_rows(pf, [
    ['jantz','Jantz','QB',[5,7,154,1],[0,2,0],None,[0,0,0],[2,0]],
    ['leadoffplague','LEAD','WR',None,None,[2,87,15,0],[1,0,0],[1,0]],
    ['qwack','Qwack','WR',None,None,[1,41,0,0],[4,0,2],[1,None]],
    ['ty','Ty$','WR',None,None,[1,26,15,1],[5,0,0],[2,0]],
    ['airman','Airman','OL',None,None,[1,0,0,0],[1,0,0],[15,0]],
    ['meat','Unholy Meat Obelisk','LEFT',None,None,None,[3,1,0],[9,0]],
    ['sean706','SeanAyy','OL',None,None,None,[0,0,0],[14,0]],
])
second = box_rows(ta, [
    ['spoof','Spoof','QB',[6,19,157,2],[0,225,2],None,[2,0,0],[None,None]],
    ['goodbadugly','Goodbadugly','WR',None,None,[1,64,4,1],[6,0,1],[None,None]],
    ['dome','Dome','OL',None,None,[1,46,0,0],[8,3,0],[48,0]],
    ['twhy','Twhy','WR',None,None,[3,42,0,0],[5,1,1],[None,None]],
    ['velacrus','Velcarus','OL',None,None,[1,5,0,1],[12,7,0],[48,0]],
    ['cbz','CBZ','DB',None,None,None,[6,0,4],[20,1]],
    ['lt-dan','LT. Dan','OL',None,None,None,[4,3,0],[51,1]],
]) + box_rows(pf, [
    ['jantz','Jantz','QB',[12,24,432,3],[0,42,0],None,[7,4,1],[None,None]],
    ['qwack','Qwack','WR',None,None,[7,251,26,1],[8,0,1],[None,None]],
    ['leadoffplague','LEAD','WR',None,None,[4,170,67,2],[7,1,3],[None,None]],
    ['ty','Ty$','OL',None,None,[1,11,1,0],[5,0,0],[28,0]],
    ['meat','Unholy Meat Obelisk','OL',None,None,None,[6,2,0],[54,0]],
    ['sean706','SeanAyy','OL',None,[0,15,0],None,[3,2,0],[43,1]],
    ['airman','Airman','OL',None,None,None,[1,1,0],[60,1]],
])
second_by_id = {l['playerId']: l for l in second}
combined = []
for log in first:
    other = second_by_id[log['playerId']]
    stats = {}
    for key in log['stats']:
        values = [log['stats'][key], other['stats'][key]]
        stats[key] = None if None in values else sum(values)
    stats['Games Played'] = 1
    combined.append({**log, 'stats': stats})
record('i-r02-g07', {ta:33,pf:26}, combined,
    ['image(20261205-044747).png', 'image(20261205-044747-23636637).png'],
    {ta:{'Total Yards':511,'Pass Yards':255,'Rush Yards':256,'Sacks':18,'INTs':8,'Tackles':55,'Blocks':245},
     pf:{'Total Yards':645,'Pass Yards':586,'Rush Yards':59,'Sacks':11,'INTs':7,'Tackles':51,'Blocks':240}},
    notes=['Combined the crashed 12–8 part and the restarted 27–18 part as one game. Commissioner correction: subtract 6 Tapirs points, 1 Spoof passing TD, and 1 Goodbadugly receiving TD from the first part. Official result: Tapirs 33–26.',
           'Bottom blocking rows were cut off. Unseen player block and pancake values remain unknown; team blocks use the two supplied team totals. First-part Qwack blocks (1) and unlisted zero-count rows reconcile to the supplied team totals.'],
    reported={ta:{'Blocks':245},pf:{'Blocks':240}})

rc = 'red-clover'
record('i-r03-g06', {ta:21,rc:47},
    box_rows(ta, [
        ['spoof','Spoof','QB',[15,24,319,3],[0,100,0],None,[10,0,2],[None,None]],
        ['twhy','Twhy','WR',None,None,[7,96,18,1],[4,0,1],[None,None]],
        ['velacrus','Velcarus','WR',None,None,[1,76,22,1],[6,2,0],[52,0]],
        ['crims','crims','WR',None,None,[4,55,8,1],[11,0,2],[None,None]],
        ['cbz','CBZ','WR',None,None,[2,54,0,0],[6,0,2],[None,None]],
        ['dome','Dome','OL',None,None,[1,38,0,0],[12,6,0],[53,0]],
        ['lt-dan','LT. Dan','OL',None,None,None,[7,2,0],[64,1]],
    ]) + box_rows(rc, [
        ['blurry','Blurry','QB',[24,45,392,5],[0,155,2],None,[10,5,0],[None,None]],
        ['bubblegum','BubbleGum','OL',None,[0,-31,0],[1,2,0,1],[12,0,2],[66,0]],
        ['bo-blazin','Bo Blazin','WR',None,None,[9,179,71,3],[10,1,0],[None,None]],
        ['cj','CJ','WR',None,None,[8,139,21,1],[3,0,1],[None,None]],
        ['gardner','Gardinho','WR',None,None,[6,72,16,0],[7,0,2],[None,None]],
        ['alexander','Alexander','OL',None,None,None,[9,7,0],[73,1]],
        ['jbknuckles','JBKnuckles','OL',None,None,None,[4,3,0],[60,0]],
    ]), ['image(20261205-045153).png'],
    {ta:{'Total Yards':419,'Pass Yards':319,'Rush Yards':100,'Sacks':10,'INTs':7,'Tackles':56,'Blocks':212},
     rc:{'Total Yards':516,'Pass Yards':392,'Rush Yards':124,'Sacks':16,'INTs':5,'Tackles':55,'Blocks':248}},
    notes=['Bottom blocking rows were cut off. Unseen individual block and pancake values remain unknown; team blocks retain the supplied comparison totals.'],
    reported={ta:{'Blocks':212},rc:{'Blocks':248}})

hh, ot = 'hellhounds', 'old-timers'
record('i-r02-g08', {hh:22,ot:35},
    scoreboard_rows(hh, [
        ['darksubject','DarkSubject','QB',18,31,457,0,0,104,5,5,0,0,3,1375],
        ['esitt','Esitt™','WR',0,0,0,4,104,0,8,7,0,3,2,980],
        ['exceptionally-medicore','Exceptionally Mediocre','OL',0,0,0,1,12,0,56,7,5,0,0,955],
        ['davante','Davante','WR',0,0,0,5,196,0,7,8,0,2,0,846],
        ['gaminbruh','GaiminBruh','WR',0,0,0,6,113,0,29,8,2,0,1,765],
        ['rocket-man','Rocket Man','OL',0,0,0,1,32,0,47,5,4,0,0,765],
        ['veresed','versed','OL',0,0,0,1,0,0,58,2,1,0,0,740],
    ]) + scoreboard_rows(ot, [
        ['how11e','12th best QB How11e','QB',12,23,264,0,0,110,0,4,0,0,4,1700],
        ['aquas','Aquas','WR',0,0,0,9,191,0,9,11,1,1,1,1208],
        ['stach','stach','OL',0,0,0,0,0,0,55,7,6,0,0,1115],
        ['kalios','Kalios','OL',0,0,0,0,0,0,54,5,3,0,0,975],
        ['jig','Jig','DB',0,0,0,1,4,0,13,15,1,1,0,840],
        ['club','Captain_Club','WR',0,0,0,2,69,0,36,7,0,0,1,780],
        ['pants','Pants','OL',0,0,0,0,0,6,44,1,1,0,0,740],
    ]), ['Screenshot_2026-12-03_225624.png'],
    {hh:{'Total Yards':561,'Pass Yards':457,'Rush Yards':104,'Sacks':12,'INTs':5,'Tackles':42,'Blocks':210},
     ot:{'Total Yards':380,'Pass Yards':264,'Rush Yards':116,'Sacks':12,'INTs':2,'Tackles':50,'Blocks':211}},
    source='scoreboard', notes=['Recorded from the Scoreboard tab. TD* is its combined TD column; passing/rushing/receiving TD splits, carries, YAC, and pancakes were not supplied.'])

record('i-r02-g05', {gh:64,rc:15},
    scoreboard_rows(gh, [
        ['gunslinger','Gunslinger','QB',33,46,518,0,0,74,3,6,1,0,9,2310],
        ['ralstoc','Ralstoc','WR',0,0,0,15,254,0,10,8,0,2,6,1761],
        ['juju','juju','WR',0,0,0,9,157,0,4,9,0,5,1,1411],
        ['avrell-reese','Arvell Reese','WR',0,0,0,7,32,0,30,15,0,2,1,1045],
        ['onkey','Onkey','OL',0,0,0,1,0,0,55,8,1,1,0,850],
        ['cheesecake','cheesecake','OL',0,0,0,0,35,0,53,3,3,0,0,785],
        ['deion','Deion Sandals','OL',0,0,0,1,40,0,50,3,2,0,0,695],
    ]) + scoreboard_rows(rc, [
        ['blurry','Blurry','QB',26,43,337,0,0,94,12,6,2,0,2,1605],
        ['bo-blazin','Bo Blazin','WR',0,0,0,5,102,0,4,18,0,1,0,1080],
        ['bubblegum','BubbleGum','WR',0,0,0,7,93,0,52,9,0,0,1,1030],
        ['cj','CJ','WR',0,0,0,7,60,0,13,9,0,1,0,945],
        ['gardner','Gardinho','WR',0,0,0,6,82,0,46,4,0,2,0,870],
        ['alexander','Alexander','OL',0,0,0,0,0,0,57,4,2,0,0,835],
        ['jbknuckles','JBKnuckles','OL',0,0,0,0,0,0,51,1,0,0,0,385],
    ]), ['image(20261205-045338).png'],
    {gh:{'Total Yards':592,'Pass Yards':518,'Rush Yards':74,'Sacks':7,'INTs':10,'Tackles':52,'Blocks':205},
     rc:{'Total Yards':431,'Pass Yards':337,'Rush Yards':94,'Sacks':4,'INTs':4,'Tackles':51,'Blocks':235}},
    source='scoreboard', notes=['Recorded from the Scoreboard tab. TD* is its combined TD column; passing/rushing/receiving TD splits, carries, YAC, and pancakes were not supplied.',
        'Source mismatch: Blurry is shown with 26 completions, while Red Clover receiving rows total 25 catches. All supplied values are preserved. Cheesecake is shown with 0 catches and 35 receiving yards; both values are retained.'],
    discrepancies={rc:{'Completions':{'passing':26,'receiving':25}}})

hx = 'hexxed'
record('i-r02-g03', {hx:78,bp:27},
    box_rows(bp, [
        ['miskie','Miskie','QB',[17,34,377,4],[0,101,0],None,[8,2,0],[0,None]],
        ['jett','Jett','WR',None,None,[9,249,5,2],[9,0,3],[13,0]],
        ['hyreek','Hyreek','WR',None,None,[3,54,-3,2],[17,0,0],[6,0]],
        ['levelingleo','[BP] LevelingLeo','OL',None,None,[3,41,9,0],[0,0,0],[59,0]],
        ['bobbittoo','Bobbittoo','WR',None,None,[2,33,17,0],[4,0,0],[23,0]],
        ['mcburger','McBurger','OL',None,None,None,[8,4,0],[78,0]],
        ['2tacos','Mc2Tacos','OL',None,None,None,[3,1,0],[70,0]],
    ]) + box_rows(hx, [
        ['mvp','MvP','QB',[29,39,713,9],[0,15,2],None,[5,0,0],[4,0]],
        ['dong','dongfrog','WR',[4,5,0,0],None,[11,255,44,3],[7,1,4],[5,0]],
        ['conr','conr','WR',[0,1,0,0],None,[11,244,31,2],[21,0,3],[10,0]],
        ['avatard','Avatard','WR',None,None,[10,168,26,4],[5,0,2],[15,0]],
        ['resp','Resp','OL',None,None,[1,24,25,0],[7,4,0],[74,0]],
        ['azzeatinszn','Azzeatinszn','OL',[0,1,0,0],None,None,[7,5,0],[75,1]],
        ['chicken','chicken-','OL',None,None,None,[6,2,0],[80,2]],
    ]), ['image(20261205-045412).png','image(20261205-045412-78913380).png'],
    {bp:{'Total Yards':478,'Pass Yards':377,'Rush Yards':101,'Sacks':7,'INTs':3,'Tackles':49,'Blocks':249},
     hx:{'Total Yards':728,'Pass Yards':713,'Rush Yards':15,'Sacks':12,'INTs':9,'Tackles':58,'Blocks':263}},
    notes=['Source mismatch: Hexxed passing yards are 713, while receiving rows total 691 yards. All supplied values are preserved; no receiver was assigned the unmatched 22 yards.',
           'Commissioner confirmed all 3 Hexxed interceptions thrown belong to MvP. Miskie’s 0 blocks follow from the team total; his pancakes were not visible.'],
    discrepancies={hx:{'Pass Yards':{'passing':713,'receiving':691}}},
    pass_ints={'mvp':3,'dong':0,'azzeatinszn':0,'conr':0})

# Rebuild from valid logs, preserving unknown fields and all earlier results.
apply_touchdown_defaults(season)

for player in season['players']:
    rows = [l['stats'] for l in season['gameLogs'] if l['playerId'] == player['id']]
    if not rows:
        player.pop('stats', None)
        continue
    stats = {}
    for key in dict.fromkeys(key for row in rows for key in row if key != 'Comp %'):
        values = [row.get(key) for row in rows]
        stats[key] = None if any(v is None for v in values) else sum(values)
    stats['Comp %'] = f"{100 * stats['Completions'] / stats['Attempts']:.1f}%" if stats.get('Attempts') else None
    if player.get('stats') != stats:
        player['stats'] = stats
path.write_text(json.dumps(season, ensure_ascii=False, indent=2) + '\n')
print(json.dumps({'results':results, 'totalGameLogs':len(season['gameLogs'])}))
