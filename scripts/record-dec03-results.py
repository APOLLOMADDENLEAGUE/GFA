"""Record six supplied Week 1 results; keep unreported fields and identities unknown."""
import json
from pathlib import Path
from stat_rules import apply_touchdown_defaults

ROOT = Path(__file__).resolve().parent.parent
path = ROOT / 'current-season.json'
season = json.loads(path.read_text())
players = {p['id']: p for p in season['players']}
assert 'ty' not in players and 'meat' not in players
for pid, name, aliases in [('ty', 'Ty$', []), ('meat', 'Meat', ['Unholy Meat Obelisk'])]:
    player = {'id':pid, 'name':name, 'aliases':aliases, 'teamId':'pink-flamingos', 'position':'OL', 'number':None}
    season['players'].append(player)
    players[pid] = player

def alias(pid, *names):
    existing = players[pid].get('aliases', [])
    players[pid]['aliases'] = list(dict.fromkeys([*existing, *names]))

for pid, names in {
    'sean706':['SeanAyy'], 'deion':['Deion Sandals'], 'avrell-reese':['Arvell Reese'],
    'leadoffplague':['LEAD'], 'lunar':['bus jibber'], 'ganstagary':['Gangsta Gary'],
    'punisher':['PunisherF5'], 'gaminbruh':['GaiminBruh'],
    'exceptionally-medicore':['Exceptionally Mediocre'], 'velacrus':['Velcarus'],
    'lt-dan':['LT. Dan'], 'folapa':['folapafish'], 'munk':['drunken JEFFERY thug'],
    'milky':['MilkKY'], 'dongabe':['Donga-be'], 'fitz-jiffy':['FitzJiffy'],
    'srt-omg-ryu-line':['SRT OMG!'], 'black-fish':['uf3'], 'coleworld':['Cole'],
}.items():
    alias(pid, *names)

BASE = {'Games Played':1, 'Completions':0, 'Attempts':0, 'Pass Yards':0, 'Pass TDs':0,
        'Pass INTs':0, 'Rush Attempts':0, 'Rush Yards':0, 'Rush TDs':0,
        'Receptions':0, 'Rec Yards':0, 'Rec TDs':0, 'YAC':0,
        'Tackles':0, 'Sacks':0, 'INTs':0, 'Blocks':0, 'Pancakes':0}
results = []

def fixture(a, b):
    matches = [g for g in season['games'] if {g['homeTeamId'],g['awayTeamId']} == {a,b}]
    assert len(matches) == 1 and matches[0]['status'] == 'scheduled', (a,b)
    return matches[0]

def commit_game(game, scores, logs, notes, source='box-score', expected=None):
    assert len(logs) == 14
    totals = {}
    for tid in scores:
        rows = [l['stats'] for l in logs if l['teamId'] == tid]
        assert len(rows) == 7
        fields = ['Completions','Attempts','Pass Yards','Rush Yards','Tackles','Sacks','INTs','Blocks','Pancakes','YAC']
        team = {}
        for field in fields:
            values = [r[field] for r in rows]
            team[field] = None if any(v is None for v in values) else sum(values)
        team['Total Yards'] = team['Pass Yards'] + team['Rush Yards']
        team['Comp %'] = f"{100*team['Completions']/team['Attempts']:.1f}%" if team['Attempts'] else None
        assert sum(r['Receptions'] for r in rows) == team['Completions'], (tid,'catches')
        assert sum(r['Rec Yards'] for r in rows) == team['Pass Yards'], (tid,'yards')
        if expected:
            for field,value in expected[tid].items():
                assert team[field] == value, (tid,field,team[field],value)
        totals[tid] = team
    for tid in scores:
        rows = [l for l in logs if l['teamId'] == tid]
        incomplete = [l for l in rows if l['stats']['Attempts'] > l['stats']['Completions']]
        other = next(t for t in scores if t != tid)
        assert len(incomplete) == 1, 'Cannot infer an individual interception split'
        incomplete[0]['stats']['Pass INTs'] = totals[other]['INTs']
    for log in logs:
        st = log['stats']
        st['Comp %'] = f"{100*st['Completions']/st['Attempts']:.1f}%" if st['Attempts'] else None
        log['gameId'] = game['id']
        if log['playerId'] is not None:
            assert players[log['playerId']]['teamId'] == log['teamId']
    game.update(status='final',homeScore=scores[game['homeTeamId']],awayScore=scores[game['awayTeamId']],
                teamStats=totals,statSource=source,statNotes=notes)
    season['gameLogs'].extend(logs)
    results.append({'gameId':game['id'],'scores':scores,'logs':len(logs),'totals':totals})

def scoreboard(a,b,score_a,score_b,teams,expected):
    game=fixture(a,b)
    logs=[]
    fields=['Completions','Attempts','Pass Yards','Receptions','Rec Yards','Rush Yards','Blocks','Tackles','Sacks','INTs','Scoreboard TDs','Game Score']
    for tid,rows in teams.items():
        for pid,name,role,*values in rows:
            st={**BASE,**dict(zip(fields,values))}
            st.update(YAC=None,Pancakes=None)
            st['Rush Attempts']=None
            st['Pass TDs']=None if st['Attempts'] and st['Scoreboard TDs'] else 0
            st['Rec TDs']=None if st['Receptions'] and st['Scoreboard TDs'] else 0
            st['Rush TDs']=None if st['Scoreboard TDs'] else 0
            logs.append({'playerId':pid,'sourceName':name,'sourcePosition':role,'teamId':tid,'stats':st})
    notes=['Recorded from the Scoreboard tab. TD* is its combined TD column; passing/rushing/receiving TD splits, carries, YAC, and pancakes were not supplied.',
           'Passing interceptions are derived from opposing defensive interceptions; each team has one listed passer.']
    commit_game(game,{a:score_a,b:score_b},logs,notes,'scoreboard',expected)

scoreboard('ghost','pink-flamingos',80,12,{
 'ghost':[
  ['gunslinger','Gunslinger','QB',35,47,478,0,0,100,1,7,3,0,11,2555],
  ['juju','Juju','WR',0,0,0,14,237,0,10,6,0,4,5,1868],
  ['ralstoc','Ralstoc','WR',0,0,0,11,124,0,9,12,0,3,4,1726],
  ['deion','Deion Sandals','OL',0,0,0,0,0,0,63,9,8,0,0,1400],
  ['cheesecake','cheesecake','OL',0,0,0,0,0,0,63,7,6,0,0,1240],
  ['onkey','Onkey','OL',0,0,0,0,0,0,63,9,6,0,0,1075],
  ['avrell-reese','Arvell Reese','WR',0,0,0,10,117,0,32,3,0,1,0,615]],
 'pink-flamingos':[
  ['qwack','Qwack','WR',0,0,0,7,243,0,11,16,0,0,1,1199],
  ['airman','Airman','OL',0,0,0,0,0,0,68,3,0,0,0,1110],
  ['ty','Ty$','OL',0,0,0,2,21,0,37,7,0,1,0,1065],
  ['sean706','SeanAyy','OL',0,0,0,0,0,0,71,1,1,0,0,1020],
  ['jantz','Jantz','QB',12,33,330,0,0,17,6,10,0,0,2,960],
  ['leadoffplague','LEAD','WR',0,0,0,3,66,0,7,9,0,1,1,739],
  ['meat','Unholy Meat Obelisk','OL',0,0,0,0,0,0,62,2,2,0,0,685]]},
 {'ghost':{'Total Yards':578,'Blocks':241,'Tackles':53,'Sacks':23,'INTs':8},
  'pink-flamingos':{'Total Yards':347,'Blocks':262,'Tackles':48,'Sacks':3,'INTs':2}})

def full(a,b,score_a,score_b,passing,rushing,receiving,defense,blocking,expected,notes=None):
    game=fixture(a,b)
    logs=[]
    for tid,rows in defense.items():
        for pid,tackles,sacks,ints in rows:
            st={**BASE,'Tackles':tackles,'Sacks':sacks,'INTs':ints}
            st.update(dict(zip(['Blocks','Pancakes'],blocking[pid])))
            if pid in passing:st.update(dict(zip(['Completions','Attempts','Pass Yards','Pass TDs'],passing[pid])))
            if pid in rushing:st.update(dict(zip(['Rush Yards','Rush TDs'],rushing[pid])))
            if pid in receiving:st.update(dict(zip(['Receptions','Rec Yards','YAC','Rec TDs'],receiving[pid])))
            logs.append({'playerId':pid,'teamId':tid,'stats':st})
    commit_game(game,{a:score_a,b:score_b},logs,(notes or [])+['Passing interceptions are assigned to the only passer with an incomplete attempt; all other listed passes were completed. Rushing carries follow the screenshots.'],expected=expected)

full('rat-pack','pink-kangaroos',0,73,
 {'jbx':[15,29,297,0],'lunar':[38,56,889,9],'icczz':[1,1,0,0]},
 {'jbx':[50,0],'lunar':[17,1],'icczz':[-13,0]},
 {'quan':[6,144,None,0],'matt':[4,86,7,0],'sethj4':[5,67,8,0],
  'coleworld':[15,421,4,5],'csn':[14,379,0,2],'icczz':[10,89,4,2]},
 {'rat-pack':[['quan',23,1,3],['matt',9,0,1],['sushi',6,4,0],['sethj4',6,1,0],['jbx',5,0,0],['humble',2,1,0],['munk',1,1,0]],
  'pink-kangaroos':[['ganstagary',14,8,0],['csn',10,0,1],['yfi',10,9,0],['lunar',9,1,3],['coleworld',7,0,5],['icczz',5,0,0],['punisher',2,0,0]]},
 {'quan':[9,None],'sushi':[61,1],'humble':[58,0],'munk':[39,1],'sethj4':[19,0],'matt':[13,1],'jbx':[6,1],
  'punisher':[62,0],'yfi':[61,1],'ganstagary':[48,1],'icczz':[23,0],'coleworld':[5,0],'csn':[4,0],'lunar':[2,0]},
 {'rat-pack':{'Total Yards':347,'Pass Yards':297,'Tackles':52,'Sacks':8,'INTs':4,'Blocks':205},
  'pink-kangaroos':{'Total Yards':893,'Pass Yards':889,'Tackles':57,'Sacks':18,'INTs':9,'Blocks':205}},
 ['Includes Quan’s supplementary scoreboard row, which was missing from the box-score team totals.',
  'Manual correction: CSN +1 reception and +58 receiving yards; Lunar +58 passing yards, treated as one extra completion and attempt; Quan +1 tackle.',
  'Quan’s YAC and pancakes were not shown.'])

full('alien','nobles',106,0,
 {'skitso':[28,34,456,10],'luck':[7,19,64,0]},
 {'skitso':[101,3],'ambition':[-5,0],'luck':[78,0],'adriano':[-3,0]},
 {'creamy':[12,159,12,4],'ambition':[7,143,51,2],'flows':[8,141,4,4],'halo':[1,13,8,0],
  'astro':[3,55,10,0],'adriano':[4,9,4,0]},
 {'alien':[['creamy',14,1,3],['halo',13,9,0],['loba',10,10,0],['ambition',7,2,3],['skitso',6,0,2],['flows',5,0,1],['jarebear',5,3,0]],
  'nobles':[['astro',8,0,0],['luck',7,1,1],['adriano',7,0,0],['seen',6,0,2],['folapa',5,2,0],['vxie',3,1,0],['gxld',2,0,0]]},
 {'loba':[66,5],'halo':[56,0],'jarebear':[48,0],'ambition':[17,None],'flows':[13,0],'creamy':[7,0],'skitso':[4,0],
  'gxld':[59,0],'vxie':[51,0],'folapa':[42,0],'seen':[14,0],'adriano':[12,0],'astro':[11,0],'luck':[9,0]},
 {'alien':{'Total Yards':552,'Blocks':211,'Tackles':60,'Sacks':25,'INTs':9},
  'nobles':{'Total Yards':139,'Blocks':198,'Tackles':38,'Sacks':4,'INTs':3}},
 ['Ambition’s 17 blocks are the remainder of 211 team blocks after the six visible player rows; his pancakes were not visible.'])

scoreboard('hellhounds','tapirs',78,6,{
 'hellhounds':[
  ['darksubject','DarkSubject','QB',23,34,543,0,0,65,2,4,0,0,9,2045],
  ['davante','Davante','WR',0,0,0,8,276,0,2,8,0,6,4,1631],
  ['gaminbruh','GaiminBruh','WR',0,0,0,5,95,0,22,4,0,3,2,1005],
  ['black-fish','uf3','OL',0,0,0,0,0,0,40,13,7,0,0,955],
  ['exceptionally-medicore','Exceptionally Mediocre','OL',0,0,0,1,0,0,49,6,3,0,0,940],
  ['esitt','Esitt','WR',0,0,0,8,172,0,7,8,0,1,2,919],
  ['rocket-man','Rocket Man','OL',0,0,0,1,0,0,46,3,1,0,0,605]],
 'tapirs':[
  ['velacrus','Velcarus','WR',0,0,0,3,70,0,54,9,0,2,1,1155],
  ['lt-dan','LT. Dan','OL',0,0,0,0,0,0,69,5,0,0,0,1030],
  ['spoof','Spoof','QB',14,30,193,0,0,97,7,3,1,0,1,1010],
  ['dome','Dome','LEFT',0,0,0,0,0,0,45,1,0,0,0,670],
  ['twhy','Twhy','WR',0,0,0,3,35,0,7,9,0,1,0,490],
  [None,'Shaggy Tapir','WR',0,0,0,5,68,0,28,2,0,0,0,405],
  ['goodbadugly','Goodbadugly','WR',0,0,0,3,20,0,1,6,0,0,0,360]]},
 {'hellhounds':{'Total Yards':608,'Blocks':168,'Tackles':46,'Sacks':11,'INTs':10},
  'tapirs':{'Total Yards':290,'Blocks':211,'Tackles':35,'Sacks':1,'INTs':3}})

full('alien','rat-pack',34,49,
 {'skitso':[28,45,468,3],'jbx':[21,35,424,5],'matt':[1,1,0,0]},
 {'skitso':[37,0],'jbx':[53,1]},
 {'ambition':[13,214,36,2],'creamy':[6,132,24,0],'flows':[8,106,32,1],'loba':[1,16,15,0],
  'quan':[10,222,86,3],'kenny':[7,156,23,1],'matt':[4,46,5,1],'sushi':[1,0,0,0]},
 {'alien':[['flows',9,0,0],['creamy',9,0,0],['skitso',7,0,1],['ambition',6,0,1],['loba',6,1,0],['halo',4,4,0],['jarebear',4,3,0]],
  'rat-pack':[['quan',13,0,3],['kenny',11,3,2],['jbx',9,0,2],['humble',9,2,0],['sushi',7,4,0],['chaunce',5,3,0],['matt',4,0,2]]},
 {'halo':[79,0],'loba':[75,0],'jarebear':[69,0],'ambition':[32,1],'creamy':[12,0],'flows':[11,0],'skitso':[3,0],
  'humble':[67,3],'sushi':[56,0],'chaunce':[43,2],'matt':[25,None],'kenny':[11,0],'quan':[7,0],'jbx':[5,0]},
 {'alien':{'Total Yards':505,'Blocks':281,'Tackles':45,'Sacks':8,'INTs':2},
  'rat-pack':{'Total Yards':477,'Blocks':214,'Tackles':58,'Sacks':12,'INTs':9}},
 ['Matt’s 25 blocks are the remainder of 214 team blocks after the six visible player rows; his pancakes were not visible.'])

scoreboard('mambas','primetime',66,18,{
 'mambas':[
  ['jipper','Jipper','QB',40,50,645,0,0,30,0,5,1,0,8,2250],
  ['sebb','sebb','WR',0,0,0,21,354,0,3,8,0,3,2,1713],
  ['eden','Eden','WR',0,0,0,11,204,0,7,1,0,1,4,1064],
  ['meritor','Meritor','OL',0,0,0,0,0,0,63,7,6,0,1,1005],
  ['flashover','Flashover','OL',0,0,0,1,-3,0,57,2,2,0,0,860],
  ['milky','MilkKY','OL',0,0,0,1,-5,0,51,7,6,0,0,830],
  ['dongabe','Donga-be','WR',0,0,0,6,95,0,18,7,0,3,1,785]],
 'primetime':[
  ['yoloswag','yoloswag','QB',14,30,498,0,0,13,2,9,4,0,3,1340],
  ['nick-chubb','Nick Chubb','WR',0,0,0,7,212,0,2,14,0,1,1,1151],
  ['srt-omg-ryu-line','SRT OMG!','OL',0,0,0,0,0,0,52,3,1,0,0,895],
  ['fitz-jiffy','FitzJiffy','OL',0,0,0,0,0,0,55,4,3,0,0,820],
  ['tco','tco','WR',0,0,0,1,41,0,4,17,0,1,0,746],
  ['papa-shock','Papa Shock','WR',0,0,0,6,245,0,22,8,0,0,2,735],
  ['buff-bagwell','Buff Bagwell','OL',0,0,0,0,0,0,45,1,0,1,0,615]]},
 {'mambas':{'Total Yards':675,'Blocks':199,'Tackles':37,'Sacks':15,'INTs':7},
  'primetime':{'Total Yards':511,'Blocks':182,'Tackles':56,'Sacks':8,'INTs':3}})

# Subsequent commissioner ruling: Nobles win Alien–Nobles; all game stats are void.
overturned=next(game for game in season['games'] if game['id']=='i-r01-g01')
overturned.update(homeScore=None,awayScore=None,resultType='awarded',winnerTeamId='nobles',statsStatus='void',
    statNotes=['Result overturned by league ruling. Nobles are awarded the win. All team and player statistics from this game are void and excluded from totals.'])
overturned.pop('teamStats',None)
overturned.pop('statSource',None)
season['gameLogs']=[log for log in season['gameLogs'] if log['gameId']!=overturned['id']]
for index,result in enumerate(results):
    if result['gameId']==overturned['id']:
        results[index]={'gameId':overturned['id'],'resultType':'awarded','winnerTeamId':'nobles','statsStatus':'void'}

# Retain each screenshot's TD credit even when its scoring type was not supplied.
for log in season['gameLogs']:
    st=log['stats']
    st['Recorded TDs']=st['Scoreboard TDs'] if st.get('Scoreboard TDs') is not None else sum(st.get(key) or 0 for key in ['Pass TDs','Rec TDs','Rush TDs','Other TDs'])

# Preserve complete totals; an unreported field in any game stays unknown.
apply_touchdown_defaults(season)

for player in season['players']:
    rows=[l['stats'] for l in season['gameLogs'] if l['playerId']==player['id']]
    if not rows:
        player.pop('stats',None)
        continue
    stats={}
    for field in {key for row in rows for key in row if key!='Comp %'}:
        values=[row.get(field) for row in rows]
        stats[field]=None if any(v is None for v in values) else sum(values)
    stats['Comp %']=f"{100*stats['Completions']/stats['Attempts']:.1f}%" if stats.get('Attempts') else None
    old=player.get('stats')
    player['stats']=old if old==stats else stats

assert len(season['gameLogs'])==112
assert len({(l['gameId'],l['playerId'] or l.get('sourceName')) for l in season['gameLogs']})==112
assert players['csn']['stats']['Receptions']==14 and players['csn']['stats']['Rec Yards']==379
assert players['lunar']['stats']['Pass Yards']==889
assert players['quan']['stats']['Tackles']==36
assert players['mvp']['stats']['Pass INTs']==6
path.write_text(json.dumps(season,ensure_ascii=False,indent=2)+'\n')
print(json.dumps({'gamesAdded':results,'logs':112,'unlinkedNames':[l['sourceName'] for l in season['gameLogs'] if l['playerId'] is None]},indent=2))
