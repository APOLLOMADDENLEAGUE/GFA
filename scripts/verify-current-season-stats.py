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
    assert games[log['gameId']].get('statsStatus')!='void','Voided game statistics must not count'
    assert log['stats']['Games Played']==1
    stats=log['stats']
    expected_tds=stats['Scoreboard TDs'] if stats.get('Scoreboard TDs') is not None else sum(stats.get(key) or 0 for key in ['Pass TDs','Rec TDs','Rush TDs','Other TDs'])
    assert stats.get('Recorded TDs')==expected_tds, (log['gameId'],log.get('sourceName') or log['playerId'],'Missing TD credit')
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
    if game.get('statsStatus')=='void':
        assert not logs and not game.get('teamStats'),game['id']
        assert game.get('resultType')=='awarded'
        assert game.get('winnerTeamId') in [game['homeTeamId'],game['awayTeamId']]
        assert game['homeScore'] is None and game['awayScore'] is None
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

def line(game_id,pid):
    return next(l['stats'] for l in s['gameLogs'] if l['gameId']==game_id and l['playerId']==pid)

# Check the original corrections per game so future games can add to season totals.
assert line('i-r01-g03','csn')['Receptions']==14
assert line('i-r01-g03','csn')['Rec Yards']==379
assert line('i-r01-g03','lunar')['Pass Yards']==889
assert line('i-r01-g03','lunar')['Completions']==38
assert line('i-r01-g03','lunar')['Attempts']==56
assert line('i-r01-g03','quan')['Tackles']==23
assert line('i-r03-g01','quan')['Tackles']==13
assert line('i-r01-g04','mvp')['Pass INTs']==2
assert line('i-r03-g02','mvp')['Pass INTs']==4
# Independent checks against the four supplied Scoreboard screenshots.
# These values must survive imports, alias resolution, and season aggregation.
scoreboard_tds={
    'i-r03-g03':{'jipper':14,'sebb':6,'milky':1,'whitey':0,'dongabe':3,'meritor':2,'manwich01':0,'vxie':0,'gxld':0,'luck':0,'astro':0,'twix':0,'adriano':0,'itskorr':0},
    'i-r01-g05':{'jipper':8,'sebb':2,'eden':4,'meritor':1,'flashover':0,'milky':0,'dongabe':1,'yoloswag':3,'nick-chubb':1,'srt-omg-ryu-line':0,'fitz-jiffy':0,'tco':0,'papa-shock':2,'buff-bagwell':0},
    'i-r01-g06':{'gunslinger':11,'juju':5,'ralstoc':4,'deion':0,'cheesecake':0,'onkey':0,'avrell-reese':0,'qwack':1,'airman':0,'ty':0,'sean706':0,'jantz':2,'leadoffplague':1,'meat':0},
    'i-r01-g08':{'darksubject':9,'davante':4,'gaminbruh':2,'black-fish':0,'exceptionally-medicore':0,'esitt':2,'rocket-man':0,'velacrus':1,'lt-dan':0,'spoof':1,'dome':0,'twhy':0,'Shaggy Tapir':0,'goodbadugly':0},
}
for game_id,expected in scoreboard_tds.items():
    rows={(l['sourceName'] if l.get('sourceName') in expected else l.get('playerId') or l.get('sourceName')):l['stats'] for l in s['gameLogs'] if l['gameId']==game_id}
    assert set(rows)==set(expected),(game_id,'Missing or duplicate player')
    for pid,tds in expected.items():
        assert rows[pid]['Scoreboard TDs']==rows[pid]['Recorded TDs']==tds,(game_id,pid,'TDs differ from source screenshot')
assert sum(line(g,'sebb')['Recorded TDs'] for g in ['i-r03-g03','i-r01-g05'])==8
assert sum(line(g,'jipper')['Recorded TDs'] for g in ['i-r03-g03','i-r01-g05'])==22
assert sum(line(g,'meritor')['Recorded TDs'] for g in ['i-r03-g03','i-r01-g05'])==3
ruling=games['i-r01-g01']
assert ruling.get('resultType')=='awarded' and ruling.get('winnerTeamId')=='nobles'
assert ruling.get('statsStatus')=='void'
assert not any(log['gameId']==ruling['id'] for log in s['gameLogs'])
assert all(not any(log['gameId']==ruling['id'] for log in s['gameLogs'] if log['playerId']==pid) for pid in players)
print(json.dumps({'finalGames':sum(g['status']=='final' for g in s['games']),
                  'voidedGames':sum(g.get('statsStatus')=='void' for g in s['games']),
                  'playerLogs':len(s['gameLogs']),
                  'playersWithSeasonStats':sum(bool(p.get('stats')) for p in s['players']),
                  'unlinkedNames':[l['sourceName'] for l in s['gameLogs'] if l['playerId'] is None],
                  'checks':'passed'}))
