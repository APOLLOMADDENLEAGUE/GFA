"""Import the two views of the Week 3 Hexxed–Primetime box score as one result."""
import json
from pathlib import Path
from stat_rules import rebuild_player_totals

path = Path(__file__).resolve().parents[1] / 'current-season.json'
season = json.loads(path.read_text())
game_id = 'i-r08-g05'
match_id = '109775243436581557-5698'
sources = ['cachedMedia(10).jpeg', 'cachedMedia(9).jpeg']
home, away = 'hexxed', 'primetime'
game, = [g for g in season['games'] if g['id'] == game_id]
assert (game['week'], game['homeTeamId'], game['awayTeamId']) == (3, home, away)
assert game['status'] == 'scheduled' or game.get('sourceMatchId') == match_id
assert game.get('statsStatus') != 'void' and game.get('resultType') != 'awarded'
assert not any(g.get('sourceMatchId') == match_id and g['id'] != game_id for g in season['games'])
players = {p['id']: p for p in season['players']}
logs = []

# Apply the confirmed moves once. Replaying this import must preserve later rosters.
if game['status'] == 'scheduled':
    for pid in ('qwack', 'sean706'):
        assert players[pid]['teamId'] in ('pink-flamingos', away)
        players[pid]['teamId'] = away


def row(team, pid, name, role, defense, blocking, *, passing=(0,0,0,0,0),
        rushing=(0,0,0), receiving=(0,0,0,0)):
    """Use the recorded team. The line table repeats the defensive sack count."""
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
    stats['Recorded TDs'] = sum(stats[k] for k in ('Pass TDs', 'Rec TDs', 'Rush TDs'))
    stats['Comp %'] = f'{100 * passing[0] / passing[1]:.1f}%' if passing[1] else None
    logs.append(dict(gameId=game_id, teamId=team, playerId=pid, sourceName=name,
                     sourcePosition=role, statSources=sources, stats=stats))


row(home, 'mvp', 'MvP', 'QB', (8,1,2), (3,0), passing=(31,41,845,9,3), rushing=(0,13,1))
row(home, 'dong', 'dong', 'WR', (5,0,1), (2,0), passing=(1,1,0,0,0), receiving=(12,300,47,2))
row(home, 'conr', 'conr', 'WR', (7,0,2), (10,0), passing=(2,1,0,0,0), receiving=(9,276,56,3))
row(home, 'avatard', 'Avatard', 'WR', (8,0,1), (23,0), receiving=(13,269,73,4))
row(home, 'resp', 'Resp', 'OL', (9,6,0), (50,1))
row(home, 'the-dave', 'The Dave', 'OL', (6,4,0), (56,1))
row(home, 'chicken', 'chicken-', 'OL', (5,4,0), (64,3))

row(away, 'yoloswag', 'yoloswag', 'QB', (5,4,1), (3,0), passing=(20,30,445,4,6), rushing=(0,29,0))
row(away, 'qwack', 'Qwack', 'WR', (10,0,0), (4,0), receiving=(8,215,22,3))
row(away, 'nick-chubb', 'Nick Chubb', 'WR', (9,0,0), (1,1), receiving=(7,132,1,1))
row(away, 'papa-shock', 'Papa Shock', 'WR', (10,0,2), (19,1), receiving=(5,98,24,0))
row(away, 'sean706', 'SeanAyy', 'OL', (5,2,0), (49,1))
row(away, 'aiden-washed', 'Aidan (Washed)', 'OL', (5,2,0), (59,0))
# All 44 tackles, 8 sacks and 3 picks are accounted for by the other six defenders.
row(away, 'buff-bagwell', 'Buff Bagwell', 'OL', (0,0,0), (54,0))

assert len(logs) == len({log['playerId'] for log in logs}) == 14
fields = ('Completions', 'Attempts', 'Pass Yards', 'Rush Yards', 'Tackles',
          'Sacks', 'INTs', 'Blocks', 'Pancakes', 'YAC', 'Total Yards')
totals = {}
for team, expected in [(home, (34,43,845,13,48,15,6,208,5,176,858)),
                       (away, (20,30,445,29,44,8,3,189,3,47,474))]:
    rows = [l['stats'] for l in logs if l['teamId'] == team]
    assert len(rows) == 7
    stats = {key: sum(r[key] for r in rows) for key in fields[:-1]}
    stats['Total Yards'] = stats['Pass Yards'] + stats['Rush Yards']
    assert tuple(stats.values()) == expected, (team, stats)
    for a, b in [('Completions','Receptions'), ('Pass Yards','Rec Yards'), ('Pass TDs','Rec TDs')]:
        assert sum(r[a] for r in rows) == sum(r[b] for r in rows)
    stats['Comp %'] = f"{100 * stats['Completions'] / stats['Attempts']:.1f}%"
    totals[team] = stats

game.update(status='final', homeScore=74, awayScore=28, teamStats=totals,
            statSource='box-score', sourceMatchId=match_id, statSources=sources,
            statNotes=[
                'Hexxed wore the Nighthawks uniforms. MvP threw 9 touchdowns and ran for 1.',
                'The box score lists Conr at 2 completions on 1 attempt. Those figures give Hexxed 34 completions on 43 attempts (79%) and match all 34 catches.',
                'The commissioner confirmed MvP threw all 3 Hexxed interceptions. Yoloswag threw 6 for Primetime.',
                'Qwack and Sean706 (SeanAyy) joined Primetime from the Pink Flamingos.',
            ])
game.setdefault('resultOrder', 1 + max(g.get('resultOrder', 0) for g in season['games']))
previous = [log for log in season['gameLogs'] if log['gameId'] == game_id]
if previous:
    assert previous == logs, 'Check existing corrections before reimporting'
else:
    season['gameLogs'].extend(logs)
rebuild_player_totals(season)
path.write_text(json.dumps(season, ensure_ascii=False, indent=2) + '\n')
print(game_id, game['homeScore'], game['awayScore'], totals)
