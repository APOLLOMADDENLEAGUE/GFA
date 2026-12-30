"""Apply three Season I box scores to their original fixtures, once per match."""
import json
from pathlib import Path

from stat_rules import apply_touchdown_defaults, rebuild_player_totals

path = Path(__file__).resolve().parents[1] / 'current-season.json'
season = json.loads(path.read_text())
games = {g['id']: g for g in season['games']}
players = {p['id']: p for p in season['players']}
logs = season['gameLogs']

# An appearance by itself does not change a player's active roster.
def add_player(pid, name, role, aliases=()):
    if pid in players:
        return
    player = dict(id=pid, name=name, position=role, teamId=None, number=None)
    if aliases:
        player['aliases'] = list(aliases)
    season['players'].append(player)
    players[pid] = player


def line(pid, name, role, defense, blocking, *, passing=(0, 0, 0, 0, 0),
         rushing=(0, 0, 0), receiving=(0, 0, 0, 0)):
    assert pid in players or (pid is None and name)
    stats = {'Games Played': 1}
    for fields, values in [
        (('Completions', 'Attempts', 'Pass Yards', 'Pass TDs', 'Pass INTs'), passing),
        (('Rush Attempts', 'Rush Yards', 'Rush TDs'), rushing),
        (('Receptions', 'Rec Yards', 'YAC', 'Rec TDs'), receiving),
        (('Tackles', 'Sacks', 'INTs'), defense),
        (('Blocks', 'Pancakes'), blocking),
    ]:
        assert len(fields) == len(values)
        stats.update(zip(fields, values))
    stats['Recorded TDs'] = passing[3] + rushing[2] + receiving[3]
    stats['Comp %'] = f'{100 * passing[0] / passing[1]:.1f}%' if passing[1] else None
    return dict(playerId=pid, sourceName=name, sourcePosition=role, stats=stats)


def record(gid, week, match, sources, scores, teams, expected, notes, corrections=()):
    g = games[gid]
    assert (g['week'], g['homeTeamId'], g['awayTeamId']) == (week, *teams)
    assert g.get('statsStatus') != 'void' and g.get('resultType') != 'awarded'
    assert not any(other['id'] != gid and other.get('sourceMatchId') == match
                   for other in games.values())
    if g['status'] == 'final':
        assert g.get('sourceMatchId') == match and (g['homeScore'], g['awayScore']) == scores
        return
    assert g['status'] == 'scheduled' and not any(l['gameId'] == gid for l in logs)
    rows = [r for side in teams.values() for r in side]
    assert len({r['playerId'] or r['sourceName'] for r in rows}) == len(rows) == 14
    for pid, key, delta in corrections:
        stats = next(r['stats'] for r in rows if r['playerId'] == pid)
        reported = stats[key]
        stats[key] += delta
        g.setdefault('statCorrections', {}).setdefault(pid, {})[key] = {
            'reported': reported, 'adjustment': delta, 'corrected': stats[key]}
    totals = {}
    fields = ('Completions', 'Attempts', 'Pass Yards', 'Rush Yards', 'Tackles',
              'Sacks', 'INTs', 'Blocks', 'Pancakes', 'YAC')
    for tid, side in teams.items():
        assert len(side) == 7
        for row in side:
            row.update(teamId=tid, gameId=gid, statSources=sources)
        t = {}
        for key in fields:
            values = [row['stats'][key] for row in side]
            t[key] = None if None in values else sum(values)
        t['Total Yards'] = t['Pass Yards'] + t['Rush Yards']
        assert tuple(t.values()) == expected[tid], (tid, t)
        t['Comp %'] = f"{100 * t['Completions'] / t['Attempts']:.1f}%"
        totals[tid] = t
        assert t['Completions'] == sum(r['stats']['Receptions'] for r in side)
        assert t['Pass Yards'] == sum(r['stats']['Rec Yards'] for r in side)
        assert sum(r['stats']['Pass TDs'] - r['stats']['Rec TDs'] for r in side) == 0
    for tid, side in teams.items():
        opponent = next(team for team in teams if team != tid)
        assert sum(r['stats']['Pass INTs'] for r in side) == totals[opponent]['INTs']
    g.update(status='final', homeScore=scores[0], awayScore=scores[1], teamStats=totals,
             statSource='box-score', sourceMatchId=match, statSources=sources, statNotes=notes,
             resultOrder=1 + max(game.get('resultOrder', 0) for game in games.values()))
    logs.extend(rows)


add_player('turtle-man', 'Turtle Man', 'WR', ['Turtleman'])
add_player('avoid', 'Avoid', 'WR')

record('i-r06-g02', 2, '109775244768507744-7257',
       ['image(1).webp', 'dsdadasd.webp'], (42, 67), {
    'spartans': [
        line('lyndeaux', '[300] Lyndeaux', 'QB', (1,1,0), (2,0), passing=(17,34,383,6,7), rushing=(0,81,0)),
        line('hypers', '[300] Hypers', 'WR', (14,0,2), (16,0), receiving=(7,215,81,2)),
        line('numms', 'numms', 'WR', (8,0,0), (17,0), receiving=(5,102,12,1)),
        line('turtle-man', 'Turtleman', 'WR', (11,0,0), (27,0), receiving=(5,66,0,3)),
        line('uki', '[300] Uki', 'OL', (8,4,0), (67,0)),
        line('xtails', 'XTails', 'OL', (5,4,0), (57,0)),
        line('alto', '[300] Alto', 'OL', (6,1,1), (51,0))],
    'mambas': [
        line('jipper', 'Jipper', 'QB', (9,1,2), (2,0), passing=(35,48,797,8,3), rushing=(0,22,1)),
        line('sebb', 'sebb', 'WR', (7,0,4), (14,0), receiving=(16,343,51,2)),
        line('ak41', 'AK41', 'WR', (6,0,1), (5,0), receiving=(14,311,44,4)),
        line('eden', 'Eden', 'WR', (10,0,0), (19,0), receiving=(5,143,17,2)),
        line('bous', 'Bous', 'OL', (2,2,0), (71,0)),
        line('meritor', 'Meritor', 'OL', (2,2,0), (64,0)),
        line('milky', 'MilkKY', 'OL', (6,2,0), (59,0))]},
    {'spartans': (17,34,433,31,53,10,3,237,0,93,464), 'mambas': (35,48,797,22,42,7,7,234,0,112,819)},
    ['The commissioner credited 50 yards originally recorded as a Lyndeaux run to a pass from Lyndeaux to numms. Lyndeaux finished with 433 passing yards and 31 rushing yards. Numms had 152 receiving yards. The Spartans gained 464 yards in total.'],
    [('lyndeaux', 'Rush Yards', -50), ('numms', 'Rec Yards', 50), ('lyndeaux', 'Pass Yards', 50)])

record('i-r07-g03', 3, '109775244888465079-6676',
       ['sfdsfsdfsd.webp', 'sdsafasfas.webp'], (66, 26), {
    'mambas': [
        line('jipper', 'Jipper', 'QB', (6,0,5), (1,0), passing=(38,52,688,8,7), rushing=(0,51,1)),
        line('ak41', 'AK41', 'WR', (10,0,5), (1,0), receiving=(13,301,17,4)),
        line('sebb', 'sebb', 'WR', (7,0,2), (5,0), receiving=(19,276,21,3)),
        line('eden', 'Eden', 'WR', (7,2,0), (17,0), receiving=(6,111,29,1)),
        line('milky', 'MilkKY', 'OL', (4,2,0), (76,0)),
        line('flashover', 'Flashover', 'OL', (4,1,0), (71,0)),
        line('marrero', 'Marrero', 'OL', (3,1,1), (70,0))],
    'hellhounds': [
        line('darksubject', 'DarkSubject', 'QB', (7,0,0), (4,0), passing=(10,29,268,3,13), rushing=(0,91,0)),
        line('davante', 'D', 'WR', (7,0,1), (4,0), receiving=(8,256,5,3)),
        line('gaminbruh', 'GaiminBruh', 'DB', (19,0,2), (22,0), receiving=(1,12,1,0)),
        line(None, 'Taste Like Yogurd', 'DB', (14,0,4), (6,0)),
        line('major-syn', 'Major Syn', 'DL', (8,7,0), (46,1), receiving=(1,0,0,0)),
        line('rocket-man', 'Rocket Man', 'OL', (5,2,0), (68,0), rushing=(0,-18,0)),
        line('exceptionally-medicore', 'Exceptionally Mediocre', 'OL', (6,6,0), (61,0))]},
    {'mambas': (38,52,688,51,41,6,13,241,0,67,739), 'hellhounds': (10,29,268,73,66,15,7,211,1,6,341)},
    ['DarkSubject ran for 91 yards and Rocket Man recorded −18, giving the Hellhounds 73 rushing yards.'])

record('i-r08-g02', 3, '109775244892910682-3345',
       ['dfgdfggrwegr.webp', 'adqawdad.webp'], (10, 50), {
    'hellhounds': [
        line('darksubject', 'DarkSubject', 'QB', (4,0,0), (5,0), passing=(23,33,491,0,8), rushing=(0,35,1)),
        line('avoid', 'Avoid', 'WR', (8,0,1), (9,1), receiving=(11,249,27,0)),
        line('davante', 'D', 'WR', (13,0,2), (6,2), receiving=(3,120,0,0)),
        line('gaminbruh', 'GaiminBruh', 'WR', (6,0,0), (26,0), receiving=(7,103,2,0)),
        line('exceptionally-medicore', 'Exceptionally Mediocre', 'OL', (3,0,0), (61,1), receiving=(1,11,6,0)),
        line('major-syn', 'Major Syn', 'OL', (5,3,0), (61,0), receiving=(1,8,5,0)),
        line('rocket-man', 'Rocket Man', 'OL', (2,2,0), (61,0))],
    'spartans': [
        line('lyndeaux', '[300] Lyndeaux', 'QB', (6,0,1), (0,None), passing=(20,27,461,4,3), rushing=(0,124,3)),
        line('hypers', '[300] Hypers', 'WR', (8,0,1), (32,0), receiving=(7,202,55,2)),
        line('salty', 'Unnamed WR (OVR 44)', 'WR', (11,1,3), (13,1), receiving=(6,130,8,2)),
        line('numms', 'numms', 'WR', (8,0,3), (10,0), receiving=(7,129,9,0)),
        line('xtails', 'XTails', 'OL', (13,8,0), (67,0)),
        line('alto', '[300] Alto', 'OL', (2,2,0), (62,2)),
        line('uki', '[300] Uki', 'OL', (6,3,0), (61,0))]},
    {'hellhounds': (23,33,491,35,41,5,3,229,4,40,526), 'spartans': (20,27,461,124,54,14,8,245,None,72,585)},
    ['The six visible Spartans blocking lines account for all 245 blocks. Lyndeaux had 0 blocks. His pancake count is unavailable.'])

# Resolve the original, already published row as well as a fresh import.
game = games['i-r08-g02']
receiver, = (row for row in logs if row['gameId'] == game['id'] and
             row['teamId'] == 'spartans' and row['sourceName'] == 'Unnamed WR (OVR 44)')
assert receiver['playerId'] in (None, 'salty')
assert not any(row is not receiver and row['gameId'] == game['id'] and
               row['playerId'] == 'salty' for row in logs)
receiver['playerId'] = 'salty'
game.setdefault('statIdentityNotes', {})['salty'] = {
    'sourceName': receiver['sourceName'], 'basis': 'commissioner-confirmed', 'status': 'confirmed'}
old_note = 'The box score omitted the name of the Spartans receiver who had 6 catches for 130 yards and 2 touchdowns.'
if old_note in game['statNotes']:
    game['statNotes'].remove(old_note)

apply_touchdown_defaults(season)
rebuild_player_totals(season)
path.write_text(json.dumps(season, ensure_ascii=False, indent=2) + '\n')
