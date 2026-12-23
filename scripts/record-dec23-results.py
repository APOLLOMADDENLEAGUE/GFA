"""Record three Week 3 box scores without changing current roster assignments."""
import json
from pathlib import Path

from stat_rules import apply_touchdown_defaults, rebuild_player_totals

path = Path(__file__).resolve().parents[1] / 'current-season.json'
season = json.loads(path.read_text())
games = {g['id']: g for g in season['games']}
players = {p['id'] for p in season['players']}
hidden = (None, None)


def line(pid, name, role, defense, blocking, passing=(0, 0, 0, 0, 0),
         rushing=(0, 0, 0), receiving=(0, 0, 0, 0)):
    assert pid in players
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


def record(gid, match, sources, scores, teams, expected, notes, discrepancies=None):
    game = games[gid]
    assert game['week'] == 3 and game.get('statsStatus') != 'void'
    assert (game['homeTeamId'], game['awayTeamId']) == tuple(teams)
    assert not any(g.get('sourceMatchId') == match and g['id'] != gid for g in games.values())
    if game['status'] == 'final':
        # Never overwrite a later ruling or add another appearance on a rerun.
        assert game.get('sourceMatchId') == match
        assert (game['homeScore'], game['awayScore']) == scores
        return
    assert game['status'] == 'scheduled'
    assert not any(log['gameId'] == gid for log in season['gameLogs'])
    assert len({entry['playerId'] for rows in teams.values() for entry in rows}) == 14
    totals, reported = {}, {}
    fields = ('Completions', 'Attempts', 'Pass Yards', 'Rush Yards', 'Tackles',
              'Sacks', 'INTs', 'Blocks', 'Pancakes', 'YAC', 'Total Yards')
    for team, rows in teams.items():
        assert len(rows) == 7
        for entry in rows:
            entry.update(teamId=team, gameId=gid, statSources=sources)
        t = {}
        for key in fields[:-1]:
            values = [entry['stats'][key] for entry in rows]
            t[key] = None if None in values else sum(values)
        if t['Blocks'] is None:
            t['Blocks'] = expected[team][fields.index('Blocks')]
            reported[team] = {'Blocks': t['Blocks']}
        t['Total Yards'] = t['Pass Yards'] + t['Rush Yards']
        assert tuple(t[k] for k in fields) == expected[team], (team, t)
        t['Comp %'] = f"{100 * t['Completions'] / t['Attempts']:.1f}%"
        totals[team] = t
        season['gameLogs'].extend(rows)
    game.update(status='final', homeScore=scores[0], awayScore=scores[1], teamStats=totals,
                statSource='box-score', sourceMatchId=match, statSources=sources, statNotes=notes,
                resultOrder=1 + max(g.get('resultOrder', 0) for g in games.values()))
    if reported:
        game['statReportedTotals'] = reported
    if discrepancies:
        game['statDiscrepancies'] = discrepancies


record('i-r08-g01', '109775244016428369-6685',
       ['image(20261223-145925).png', 'image(20261223-145925-77177804).png'], (14, 66), {
    'tapirs': [
        line('cliftapir', 'Cliftapir', 'QB', (3,0,2), (1,0), passing=(19,34,265,2,4), rushing=(0,173,0)),
        line('crims', 'crims', 'WR', (5,0,1), (15,0), receiving=(8,106,37,2)),
        line('cbz', 'CBZ', 'WR', (9,0,2), (11,1), receiving=(5,86,16,0)),
        line('twhy', 'Twhy', 'WR', (7,0,0), (43,1), receiving=(6,73,0,0)),
        line('captain-planet', 'Captain Planet', 'OL', (7,0,0), (58,0)),
        line('airman', 'Airman', 'OL', (4,2,0), (66,0)),
        line('briggs', 'Briggs', 'OL', (3,2,0), (54,0))],
    'alien': [
        line('djkay', 'DJKay', 'QB', (9,3,1), (7,0), passing=(21,34,393,6,None),
             rushing=(0,92,1), receiving=(1,38,0,0)),
        line('creamy', 'creamy', 'WR', (10,1,1), (7,0), passing=(3,6,97,1,None), receiving=(7,202,77,1)),
        line('ambition', 'Ambition', 'WR', (9,1,2), (18,0), passing=(0,1,0,0,None), receiving=(5,105,9,3)),
        line('flows', 'Flows', 'WR', (6,0,0), (5,0), receiving=(5,105,8,3)),
        line('vanco', 'Vanco', 'OL', (7,3,0), (53,0), receiving=(1,0,0,0)),
        line('halo', 'Halo', 'OL', (13,8,0), (48,0), receiving=(1,0,0,0)),
        line('loba', 'Loba', 'OL', (8,7,0), (67,0))]},
    {'tapirs': (19,34,265,173,38,4,5,248,2,53,438), 'alien': (24,41,490,92,62,23,4,205,0,94,582)},
    ['Tapirs played as the Owls. Cliftapir threw 4 interceptions.',
     'Alien’s passers completed 24 passes for 490 yards. The receiving rows show 20 catches for 450 yards. The remaining 4 catches and 40 yards are unassigned.',
     'Tapirs intercepted 5 passes. The box score does not show how many DJKay, creamy and Ambition each threw.'],
    {'alien': {'Completions': {'passing': 24, 'receiving': 20}, 'Pass Yards': {'passing': 490, 'receiving': 450}}})

record('i-r08-g04', '109775243904328817-7078',
       ['image(20261223-145930).png', 'image(20261223-145930-44600458).png'], (21, 81), {
    'pink-flamingos': [
        line('larrythelegend', 'Larry!', 'QB', (6,0,0), hidden, passing=(19,30,309,2,7), rushing=(0,53,1)),
        line('itachi', 'Itachi', 'WR', (12,0,1), (24,0), receiving=(10,222,112,2)),
        line('ghostdg', 'GhostDG', 'WR', (8,0,0), hidden, receiving=(5,49,13,0)),
        line('ty', 'Ty', 'WR', (8,0,1), (10,0), receiving=(4,38,10,0)),
        line('velacrus', 'Velcarus', 'OL', (8,5,0), (61,1)),
        line('stimp', 'Stimp', 'OL', (3,2,0), (52,0)),
        line('charlemagne', '[FEAR] Charlemagne', 'OL', (2,2,0), (58,1))],
    'mambas': [
        line('jipper', 'Jipper', 'QB', (5,0,2), hidden, passing=(33,45,743,10,2), rushing=(0,25,1)),
        line('sebb', 'sebb', 'WR', (6,0,2), (6,0), receiving=(16,306,46,4)),
        line('ak41', 'AK41', 'WR', (6,0,3), hidden, receiving=(9,300,65,4)),
        line('eden', 'Eden', 'WR', (15,2,0), (16,0), receiving=(8,137,6,2)),
        line('milky', 'MilkKY', 'OL', (6,1,0), (66,1)),
        line('meritor', 'Meritor', 'OL', (5,4,0), (61,0)),
        line('bous', 'Bous', 'OL', (3,0,0), (73,0))]},
    {'pink-flamingos': (19,30,309,53,47,9,2,219,None,135,362), 'mambas': (33,45,743,25,46,7,7,231,None,117,768)},
    ['Mambas played as the Coolers and Pink Flamingos as the Phantoms. Jipper threw 2 interceptions and Larry threw 7.',
     'The team totals include 9 blocks by Jipper and AK41 combined and 14 by Larry and GhostDG combined. Their individual block and pancake counts are cut off.'])

record('i-r07-g06', '109775243904191158-9585',
       ['image(20261223-145935).png', 'image(20261223-145936).png'], (6, 39), {
    'primetime': [
        line('yoloswag', 'yoloswag', 'QB', (5,3,0), (5,1), passing=(13,25,302,1,8), rushing=(0,53,0)),
        line('nick-chubb', 'Nick Chubb', 'WR', (11,0,1), (0,None), receiving=(5,164,61,1)),
        line('papa-shock', 'Papa Shock', 'WR', (12,1,2), (21,0), receiving=(7,119,30,0)),
        line('qwack', 'Qwack', 'WR', (13,0,0), (6,0), receiving=(1,19,2,0)),
        line('dome', 'Dome', 'OL', (6,2,0), (53,0)),
        line('buff-bagwell', 'Buff Bagwell', 'OL', (4,0,1), (45,0)),
        line('sean706', 'SeanAyy', 'OL', (2,1,0), (44,0))],
    'fang': [
        line('matteh', 'Matteh', 'QB', (5,1,1), (10,0), passing=(27,37,506,5,4), rushing=(0,70,0)),
        line('death', 'Death .', 'WR', (5,0,1), (14,0), receiving=(11,230,72,3)),
        line('divinerloco', 'DivinerLoco', 'WR', (6,0,3), (13,0), receiving=(10,171,37,2)),
        line('mai', 'Mai', 'WR', (9,0,3), (9,0), receiving=(6,105,24,0)),
        line('juice', 'Juice', 'OL', (8,7,0), (53,0)),
        line('pulzy', 'Pulzy', 'OL', (4,3,0), (61,0)),
        line('lus75', 'Lus75', 'OL', (2,1,0), (65,0))]},
    {'primetime': (13,25,302,53,53,7,4,174,None,93,355), 'fang': (27,37,506,70,39,12,8,225,0,133,576)},
    ['Fang played as the Monarchs. Matteh threw 4 interceptions and Yoloswag threw 8.',
     'Primetime’s six visible blocking rows account for all 174 blocks. Nick Chubb had 0 blocks. His pancake count is unavailable.'])

apply_touchdown_defaults(season)
rebuild_player_totals(season)
path.write_text(json.dumps(season, ensure_ascii=False, indent=2) + '\n')
