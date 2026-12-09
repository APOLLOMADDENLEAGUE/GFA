"""Independent cases for the commissioner's position defaults and exceptions."""
import json
from copy import deepcopy
from pathlib import Path
from stat_rules import apply_touchdown_defaults


def row(pid, role, total, passing=None, receiving=None, rushing=None, other=None, game='scoreboard', **extra):
    return {'playerId':pid, 'sourceName':pid, 'sourcePosition':role, 'gameId':game,
            'stats':{'Scoreboard TDs':total, 'Recorded TDs':total, 'Pass TDs':passing,
                     'Rec TDs':receiving, 'Rush TDs':rushing, 'Other TDs':other}, **extra}


fixture={'players':[{'id':'wr','position':'QB'}],
         'games':[{'id':'scoreboard','status':'final','statSource':'scoreboard'},
                  {'id':'box','status':'final','statSource':'box-score'},
                  {'id':'void','status':'final','statSource':'scoreboard','statsStatus':'void'}],
         'gameLogs':[row('wr','WR',3),row('qb','QB',4,receiving=0,rushing=1),
                     row('rush-wr','WR',1,passing=0,receiving=0,rushing=1,game='box'),
                     row('box-qb','QB',3,passing=2,receiving=0,rushing=1,game='box'),
                     row('explicit','WR',2,passing=0,receiving=0,rushing=0,other=2,tdSplitExplicit=True),
                     row('line','OL',1),row('void','WR',2,game='void')]}
original=deepcopy(fixture)
apply_touchdown_defaults(fixture)
logs={log['playerId']:log for log in fixture['gameLogs']}
assert logs['wr']['stats']['Rec TDs']==3 and logs['wr']['stats']['Pass TDs']==0
assert logs['qb']['stats']['Pass TDs']==3 and logs['qb']['stats']['Rush TDs']==1
for pid in ['rush-wr','box-qb','explicit','line','void']:
    assert logs[pid]==next(log for log in original['gameLogs'] if log['playerId']==pid),pid
before=json.dumps(fixture,sort_keys=True)
apply_touchdown_defaults(fixture)
assert json.dumps(fixture,sort_keys=True)==before,'Applying a TD rule twice changed the result'

season=json.loads((Path(__file__).resolve().parent.parent/'current-season.json').read_text())
players={player['id']:player for player in season['players']}
games={game['id']:game for game in season['games']}
def week_one(pid, field):
    return sum(log['stats'][field] for log in season['gameLogs']
               if log['playerId']==pid and games[log['gameId']]['week']==1)
# Later weeks extend season totals, while the original TD corrections stay fixed.
assert week_one('sebb','Rec TDs')==8
assert week_one('jipper','Pass TDs')==26
assert week_one('how11e','Pass TDs')==14 and week_one('how11e','Rush TDs')==4
assert week_one('aquas','Rec TDs')==7
assert week_one('club','Rec TDs')==1 and week_one('club','Pass TDs')==0
death=next(log for log in season['gameLogs'] if log['gameId']=='i-r01-g02' and log['playerId']=='death')
assert death['stats']['Rec TDs']==0 and death['stats']['Rush TDs']==1
for log in season['gameLogs']:
    if log.get('tdAttribution',{}).get('method')=='league-position-default':
        assert sum(log['stats'][key] for key in ['Pass TDs','Rec TDs','Rush TDs','Other TDs'])==log['stats']['Scoreboard TDs']
before=json.dumps(season,sort_keys=True)
apply_touchdown_defaults(season)
assert json.dumps(season,sort_keys=True)==before,'Saved TD defaults are not stable'
print(json.dumps({'wrReceiving':'passed','qbPassing':'passed','explicitRushingPreserved':'passed',
                  'explicitCorrections':'passed','gameTimePosition':'passed','otherRolesUnknown':'passed',
                  'voidedStatsExcluded':'passed','existingPlayers':'passed','idempotent':'passed'}))
