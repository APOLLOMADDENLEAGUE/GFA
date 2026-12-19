"""Week 3 results and commissioner rulings. Keep one appearance per player per game."""
import json
from pathlib import Path
from stat_rules import apply_touchdown_defaults, rebuild_player_totals

path = Path(__file__).resolve().parents[1] / 'current-season.json'
season = json.loads(path.read_text())
games = {g['id']:g for g in season['games']}
players = {p['id']:p for p in season['players']}
old, hx, rp, bp = 'old-timers', 'hexxed', 'rat-pack', 'the-burger-people'
al, sp, gh, pt, pf = 'alien', 'spartans', 'ghost', 'primetime', 'pink-flamingos'
unknown = (None,None)
if 'vault' not in players:
    players['vault'] = dict(id='vault', name='Vault', position='OL', number=None, teamId=None)
    season['players'].append(players['vault'])

# The confirmed roster moves do not change past game teams or positions.
for gid,pid,origin,dest in [('i-r09-g04','dongabe','mambas',pt), ('i-r09-g03','velacrus','tapirs',pf)]:
    if games[gid]['status']=='scheduled':
        assert players[pid]['teamId'] in (origin,dest)
        players[pid]['teamId']=dest
for alias in ['Aidan (Prime)','Aidan (Washed)']:
    aliases=players['aiden-washed'].setdefault('aliases',[])
    if alias not in aliases: aliases.append(alias)

# A second copy of the 76–0 game was submitted. Keep the previously corrected yardage.
g=games['i-r07-g02']
assert (g['homeScore'],g['awayScore']) == (0,76)
assert g['sourceMatchId'] in ('10975243439574265-9320','109775243439574265-9320')
g['sourceMatchId']='109775243439574265-9320'
for log in season['gameLogs']:
    if log['gameId']!=g['id']:continue
    pid=log['playerId']
    if pid=='jbl' and log['sourceName']=='jbl':log['sourceName']='jbL'
    if pid in ('gunslinger','dootmean','goodbadugly','cliftapir'):
        for field in ('Blocks','Pancakes'):
            assert log['stats'][field] in (0,None)
            log['stats'][field]=None
        g['teamStats'][log['teamId']]['Pancakes']=None

def line(pid,name,role,defense,blocking,p=(0,0,0,0,0),r=(0,0),c=(0,0,0,0),score=None):
    assert pid in players
    stats={'Games Played':1}
    for keys,parts in [
       (('Completions','Attempts','Pass Yards','Pass TDs','Pass INTs'),p),
       (('Rush Attempts','Rush Yards','Rush TDs'),(0,*r)),
       (('Receptions','Rec Yards','YAC','Rec TDs'),c),
       (('Tackles','Sacks','INTs'),defense),(('Blocks','Pancakes'),blocking)]:
        assert len(keys)==len(parts)
        stats.update(zip(keys,parts))
    stats['Recorded TDs']=p[3]+r[1]+c[3]
    stats['Comp %']=f'{100*p[0]/p[1]:.1f}%' if p[1] else None
    if score is not None:
        stats['Scoreboard TDs']=stats['Recorded TDs']
        stats['Game Score']=score
        stats['Rush Attempts']=stats['YAC']=stats['Pancakes']=None
    return dict(playerId=pid,sourceName=name,sourcePosition=role,stats=stats)

def record(gid,match,sources,scores,rows,expected,notes,identities=None):
    game=games[gid]
    assert game['week']==3 and game.get('statsStatus')!='void'
    assert (game['homeTeamId'],game['awayTeamId'])==tuple(rows)
    assert not any(x.get('sourceMatchId')==match and x['id']!=gid for x in games.values())
    if game['status']=='final':
        assert game.get('sourceMatchId')==match and (game['homeScore'],game['awayScore'])==scores
        return
    assert game['status']=='scheduled' and not any(l['gameId']==gid for l in season['gameLogs'])
    assert len({l['playerId'] for team in rows.values() for l in team})==14
    totals,reported={},{}
    for team,entries in rows.items():
        assert len(entries)==7
        for l in entries:
            l.update(teamId=team,gameId=gid,statSources=sources)
        season['gameLogs'].extend(entries)
        t={}
        for key in ['Completions','Attempts','Pass Yards','Rush Yards','Tackles','Sacks','INTs','Blocks','Pancakes','YAC']:
            values=[item['stats'][key] for item in entries]
            t[key]=None if None in values else sum(values)
        if t['Blocks'] is None:
            t['Blocks']=expected[team][7]
            reported[team]={'Blocks':t['Blocks']}
        t['Total Yards']=t['Pass Yards']+t['Rush Yards']
        assert tuple(t.values())==expected[team],(team,t)
        t['Comp %']=f"{100*t['Completions']/t['Attempts']:.1f}%"
        totals[team]=t
    for team,entries in rows.items():
        opponent,=set(rows)-{team}
        def total(k):return sum(l['stats'][k] for l in entries)
        assert total('Receptions')==total('Completions') and total('Rec Yards')==total('Pass Yards')
        assert total('Rec TDs')==total('Pass TDs') and total('Pass INTs')==totals[opponent]['INTs']
    game.update(status='final',homeScore=scores[0],awayScore=scores[1],teamStats=totals,
                statSource='scoreboard' if 'Game Score' in entries[0]['stats'] else 'box-score',
                sourceMatchId=match,statSources=sources,statNotes=notes,
                resultOrder=1+max(x.get('resultOrder',0) for x in games.values()))
    if reported:game['statReportedTotals']=reported
    if identities:game['statIdentityNotes']=identities

record('i-r07-g04','109775243442586260-4828',['cachedMedia(20261219-222702).jpeg'],(11,62),{
old:[
 line('how11e','How11e','QB',(5,0,1),(1,0),p=(14,26,310,1,5),r=(74,0)),
 line('club','Captain_Club','WR',(8,0,1),(6,0),c=(3,133,4,0)),
 line('aquas','Aquas','WR',(15,0,1),(2,0),c=(5,132,19,0)),
 line('jig','Jig','WR',(1,0,0),(19,0),c=(6,45,9,1)),
 line('stach','Stach','OL',(0,0,0),(58,0)),
 line('pants','Pants','OL',(2,1,0),(56,0)),
 line('vault','Vault','OL',(0,0,0),(46,0))],
hx:[
 line('mvp','MvP','QB',(6,0,0),unknown,p=(23,30,527,8,3),c=(1,0,0,0)),
 line('conr','conr','WR',(5,0,3),(8,0),c=(9,232,43,2)),
 line('dong','dong','WR',(7,0,2),unknown,p=(2,2,0,0,0),c=(10,179,1,5)),
 line('avatard','Avatard','WR',(4,0,0),(6,0),c=(5,116,21,1)),
 line('resp','Resp','OL',(12,10,0),(39,2)),
 line('chicken','chicken-','OL',(10,8,0),(41,0)),
 line('azzeatinszn','Azzeatinszn','OL',(10,7,0),(36,0))]},
 {old:(14,26,310,74,31,1,3,188,0,32,384), hx:(25,32,527,0,54,25,5,135,None,65,527)},
 ['Hexxed played as the Bolts. MvP threw 3 interceptions. Dong completed both of his passes.',
  'The box score shows 135 Hexxed blocks. The last 5 are split between MvP and dong, whose line stats are cut off.'])

record('i-r09-g07','109775243531731363-2055',['image(20261219-222724).png','image(20261219-222724-53062578).png'],(74,45),{
rp:[
 line('jbx','JBX','QB',(11,0,1),unknown,p=(27,33,533,9,1),r=(99,1)),
 line('quan','quan','WR',(13,0,2),unknown,p=(0,1,0,0,0),c=(12,249,72,5)),
 line('matt','M','WR',(4,0,0),unknown,c=(8,172,88,1)),
 line('kenny','Jax','WR',(10,4,1),(15,0),c=(7,112,47,3)),
 line('sushi','sushi','OL',(5,4,0),(59,1)),
 line('camnewtonslaptop','CamNewtonsLaptop','OL',(4,2,1),(53,0)),
 line('chaunce','Chaunce','OL',(4,1,0),(39,1))],
bp:[
 line('miskie','Miskie','QB',(7,1,0),unknown,p=(29,45,635,5,5),r=(38,0)),
 line('jett','Jettatron','WR',(12,0,0),unknown,c=(10,295,34,2)),
 line('hyreek','Hyreek','WR',(7,0,1),unknown,c=(9,121,41,2)),
 line('bobbittoo','Bobbittoo','WR',(6,0,0),(29,0),c=(7,120,28,0)),
 line('levelingleo','LevelingLeo','WR',(6,2,0),(71,0),c=(3,99,46,1)),
 line('2tacos','Mc2Tacos','OL',(5,4,0),(81,0)),
 line('mcburger','McBurger','OL',(2,0,0),(74,2))]},
 {rp:(27,34,533,99,51,11,5,192,None,207,632), bp:(29,45,635,38,45,7,1,274,None,149,673)},
 ['The commissioner confirmed JBX threw the Rat Pack interception. He threw 9 touchdowns and ran for 1.',
  'The cropped line tables leave 26 Rat Pack and 19 Burger People blocks without an individual breakdown.'],
 {'jett':dict(sourceName='Jettatron',basis='matching-roster-and-name',status='pending-confirmation')})

record('i-r07-g01','109775243530816149-3018',['48dba0a0c4292ee3917742594d5bafea.png','48dba0a0c4292ee3917742594d5bafea(1).png'],(14,17),{
al:[
 line('djkay','DJKay','QB',(12,2,1),(1,None),p=(22,39,377,1,8),r=(49,1)),
 line('creamy','creamy','WR',(7,0,1),(5,0),c=(12,190,78,0)),
 line('flows','Flows','WR',(9,0,3),(5,0),c=(10,187,64,1)),
 line('ambition','Ambition','OL',(5,0,1),(32,0)),
 line('loba','Loba','OL',(3,2,0),(49,0)),
 line('halo','Halo','OL',(3,1,0),(61,0)),
 line('jarebear','JareBear','OL',(2,2,0),(52,0))],
sp:[
 line('lyndeaux','[300] Lyndeaux','QB',(5,3,4),unknown,p=(14,27,318,1,6),r=(78,1)),
 line('hypers','[300] Hypers','WR',(2,0,3),(31,0),c=(8,162,16,1)),
 line('visc','[300] Visc','WR',(12,0,0),unknown,c=(3,95,23,0)),
 line('numms','numms','WR',(16,0,1),(12,0),c=(3,61,10,0)),
 line('alto','[300] Alto','OL',(8,5,0),(46,1)),
 line('xtails','XTails','OL',(5,3,0),(58,2)),
 line('uki','[300] Uki','OL',(3,1,0),(58,0))]},
 {al:(22,39,377,49,41,7,6,205,None,142,426), sp:(14,27,318,78,51,12,8,206,None,49,396)},
 ['Both quarterbacks threw for 1 touchdown and ran for 1. DJKay threw 8 interceptions and Lyndeaux threw 6.',
  'Alien’s 205 blocks leave 1 for DJKay. The last Spartans block belongs to either Lyndeaux or Visc.'])

record('i-r09-g04','109775243532283889-4050',['image(20261219-222844).png'],(6,66),{
pt:[
 line('yoloswag','yoloswag','QB',(6,3,0),(9,0),p=(12,25,325,1,7),r=(27,0)),
 line('nick-chubb','Nick Chubb','WR',(8,0,1),(5,None),c=(6,153,7,1)),
 line('qwack','Qwack','WR',(12,0,1),(11,0),c=(4,137,25,0)),
 line('papa-shock','Papa Shock','WR',(6,0,0),(26,0),c=(2,35,10,0)),
 line('dongabe','Donga-be','OL',(8,0,1),(43,0)),
 line('aiden-washed','Aidan (Prime)','OL',(4,3,0),(63,0)),
 line('sean706','SeanAyy','OL',(0,0,0),(49,0))],
gh:[
 line('gunslinger','Gunslinger','QB',(6,2,1),unknown,p=(33,43,630,9,3),r=(33,0)),
 line('dootmean','Dootmean','WR',(7,0,4),(10,0),c=(13,306,39,4)),
 line('ralstoc','Ralstoc','WR',(6,0,1),unknown,c=(10,203,65,3)),
 line('jbl','jbL','WR',(5,0,1),(9,0),c=(10,121,61,2)),
 line('onkey','Onkey','OL',(10,6,0),(67,1)),
 line('avrell-reese','Arvell Reese','OL',(9,7,0),(62,0)),
 line('rj','RJ','OL',(3,2,0),(74,0))]},
 {pt:(12,25,325,27,44,6,3,206,None,42,352), gh:(33,43,630,33,46,17,7,232,None,165,663)},
 ['Dongabe played OL for Primetime after joining from Mambas. The commissioner confirmed Aidan (Prime) is Aidan (Washed).',
  'The team totals leave 5 blocks for Nick Chubb and 10 combined for Gunslinger and Ralstoc. Their pancake counts are unavailable.'])

record('i-r08-g03','109775243535377669-3030',['image(20261219-222909).png'],(60,20),{
gh:[
 line('gunslinger','Gunslinger','QB',(3,1,0),(3,None),p=(34,58,564,9,3),score=2045),
 line('dootmean','Dootmean','WR',(13,0,5),(12,None),c=(13,266,None,3),score=2000),
 line('onkey','Onkey','OL',(6,4,0),(61,None),score=1370),
 line('rj','RJ','OL',(2,1,0),(75,None),score=1370),
 line('ralstoc','Ralstoc','WR',(6,0,3),(6,None),c=(12,230,None,3),score=1302),
 line('deion','Deion Sandals','OL',(8,3,0),(59,None),score=1195),
 line('avrell-reese','Arvell Reese','WR',(5,1,1),(22,None),c=(9,68,None,3),score=1055)],
old:[
 line('how11e','How11e','QB',(6,0,0),(3,None),p=(15,32,358,3,9),r=(49,0),score=1415),
 line('club','Captain_Club','WR',(17,0,2),(8,None),c=(5,128,None,1),score=1170),
 line('kalios','Kalios','OL',(4,3,0),(58,None),score=1075),
 line('jig','Jig','WR',(9,4,0),(20,None),c=(3,73,None,1),score=1025),
 line('aquas','Aquas','WR',(11,0,1),(8,None),c=(7,157,None,1),score=1023),
 line('stach','Stach','OL',(0,0,0),(56,None),score=900),
 line('pants','Pants','OL',(0,0,0),(41,None),score=625)]},
 {gh:(34,58,564,0,43,10,9,238,None,None,564),old:(15,32,358,49,47,7,3,194,None,None,407)},
 ['The scoreboard gives each team’s touchdowns and individual game scores. It does not include YAC, rushing attempts or pancakes.',
  'Gunslinger threw 3 interceptions and How11e threw 9. Avrell Reese played receiver in this game.'])

record('i-r09-g03','109775243645457990-4783',['fd69e1c756641d4db48ac3e3d0b4d608.png','fd69e1c756641d4db48ac3e3d0b4d608(1).png'],(47,7),{
sp:[
 line('lyndeaux','[300] Lyndeaux','QB',(8,1,0),unknown,p=(18,26,436,5,3),r=(124,2)),
 line('visc','[300] Visc','WR',(9,0,1),unknown,c=(9,219,59,3)),
 line('hypers','[300] Hypers','WR',(8,1,4),(28,0),c=(6,135,33,0)),
 line('numms','numms','WR',(6,0,3),(16,0),c=(3,82,11,2)),
 line('xtails','XTails','OL',(9,4,0),(60,1)),
 line('uki','[300] Uki','OL',(4,1,0),(37,0)),
 line('alto','[300] Alto','OL',(4,1,0),(49,3))],
pf:[
 line('larrythelegend','Larry!','QB',(1,0,0),unknown,p=(13,26,345,0,8),r=(115,1)),
 line('ty','Ty$','WR',(11,0,0),unknown,c=(4,120,0,0)),
 line('itachi','Itachi','WR',(7,0,1),unknown,p=(0,1,0,0,0),c=(3,97,47,0)),
 line('ghostdg','GhostDG','WR',(6,0,1),unknown,c=(4,85,13,0)),
 line('velacrus','Velcarus','OL',(5,0,1),(62,0),c=(2,43,0,0)),
 line('togaed','togaed64','OL',(3,3,0),(56,0)),
 line('stimp','Stimp','OL',(2,0,0),(61,0))]},
 {sp:(18,26,436,124,48,8,8,196,None,103,560),pf:(13,27,345,115,35,3,3,224,None,60,460)},
 ['Pink Flamingos wore the Alien uniforms against the Spartans. Larry ran for the Flamingos touchdown and threw all 8 interceptions. Itachi threw none.',
  'Velacrus joined Pink Flamingos from Tapirs. The cut-off line rows account for 45 Pink Flamingos blocks and 6 Spartans blocks.'])

apply_touchdown_defaults(season)
rebuild_player_totals(season)
path.write_text(json.dumps(season,ensure_ascii=False,indent=2)+'\n')
