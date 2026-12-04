"""Reconcile saved game, player, and season statistics without relying on the importer."""
import json
from collections import Counter
from pathlib import Path

s=json.loads((Path(__file__).resolve().parent.parent/'current-season.json').read_text())
players={p['id']:p for p in s['players']}
games={g['id']:g for g in s['games']}
assert len(players)==len(s['players'])
keys=[(l['gameId'],l.get('playerId') or l.get('sourceName')) for l in s['gameLogs']]
assert len(set(keys))==len(keys), 'Duplicate player game log'
for log in s['gameLogs']:
    assert log['gameId'] in games and games[log['gameId']]['status']=='final'
    assert log['stats']['Games Played']==1
    if log['playerId'] is None:
        assert log.get('sourceName') and log.get('teamId')
    else:
        assert log['playerId'] in players
        assert log['teamId']==players[log['playerId']]['teamId']
    for field,value in log['stats'].items():
        if value is not None and field!='Comp %':
            assert isinstance(value,int), (log['gameId'],field,value)
            if field not in ['Pass Yards','Rush Yards','Rec Yards','YAC']:
                assert value>=0, (field,value)

for game in s['games']:
    logs=[l for l in s['gameLogs'] if l['gameId']==game['id']]
    if game['status']!='final':
        assert not logs
        continue
    assert len(logs)==14, game['id']
    for tid in [game['homeTeamId'],game['awayTeamId']]:
        rows=[l['stats'] for l in logs if l['teamId']==tid]
        assert len(rows)==7
        team=game['teamStats'][tid]
        for field,value in team.items():
            if field in ['Comp %','Total Yards']:
                continue
            values=[row.get(field) for row in rows]
            expected=None if any(v is None for v in values) else sum(values)
            assert value==expected,(game['id'],tid,field,value,expected)
        assert team['Total Yards']==team['Pass Yards']+team['Rush Yards']
        assert team['Pass Yards']==sum(r['Rec Yards'] for r in rows)
        assert team['Completions']==sum(r['Receptions'] for r in rows)
        assert team['Comp %']==f"{100*team['Completions']/team['Attempts']:.1f}%"
        other=game['awayTeamId'] if tid==game['homeTeamId'] else game['homeTeamId']
        ints=[r['Pass INTs'] for r in rows]
        if all(i is not None for i in ints):
            assert sum(ints)==game['teamStats'][other]['INTs']
        if game.get('statSource')!='scoreboard':
            assert sum(r['Pass TDs'] for r in rows)==sum(r['Rec TDs'] for r in rows)

for pid,p in players.items():
    rows=[l['stats'] for l in s['gameLogs'] if l['playerId']==pid]
    if not rows:
        assert not p.get('stats')
        continue
    assert p['stats']['Games Played']==len(rows)
    for field,value in p['stats'].items():
        if field=='Comp %':
            attempts=p['stats'].get('Attempts')
            expected=f"{100*p['stats']['Completions']/attempts:.1f}%" if attempts else None
        else:
            values=[row.get(field) for row in rows]
            expected=None if any(v is None for v in values) else sum(values)
        assert value==expected,(pid,field,value,expected)

assert sum(g['homeScore']+g['awayScore'] for g in s['games'] if g['status']=='final')==787
assert players['csn']['stats']['Receptions']==14
assert players['csn']['stats']['Rec Yards']==379
assert players['lunar']['stats']['Pass Yards']==889
assert players['lunar']['stats']['Completions']==38
assert players['lunar']['stats']['Attempts']==56
assert players['quan']['stats']['Tackles']==36
assert players['mvp']['stats']['Pass INTs']==6
print(json.dumps({'finalGames':sum(g['status']=='final' for g in s['games']),
                  'playerLogs':len(s['gameLogs']),
                  'playersWithSeasonStats':sum(bool(p.get('stats')) for p in s['players']),
                  'unlinkedNames':[l['sourceName'] for l in s['gameLogs'] if l['playerId'] is None],
                  'checks':'passed'}))
