"""Reconcile saved game, player, and season statistics without relying on the importer."""
import json
from collections import Counter
from pathlib import Path

s=json.loads((Path(__file__).resolve().parent.parent/'current-season.json').read_text())
players={p['id']:p for p in s['players']}
games={g['id']:g for g in s['games']}
source_discrepancies={
    'i-r08-g01':{'alien':{'Completions':{'passing':24,'receiving':20},'Pass Yards':{'passing':490,'receiving':450}}},
    'i-r02-g04':{'mambas':{'Pass Yards':{'passing':416,'receiving':375},'Pass TDs':{'passing':4,'receiving':3}}},
    'i-r02-g05':{'red-clover':{'Completions':{'passing':26,'receiving':25}}},
    'i-r02-g03':{'hexxed':{'Pass Yards':{'passing':713,'receiving':691}}},
    'i-r03-g08':{'pink-flamingos':{'Completions':{'passing':20,'receiving':13},'Pass Yards':{'passing':499,'receiving':379}}},
    'i-r03-g07':{'hellhounds':{'Pass Yards':{'passing':644,'receiving':636}}},
    'i-r06-g06':{'pink-flamingos':{'Pass Yards':{'passing':432,'receiving':437}}},
}
reported_team_totals={
    'i-r08-g04':{'mambas':{'Blocks':231},'pink-flamingos':{'Blocks':219}},
    'i-r07-g04':{'hexxed':{'Blocks':135}},
    'i-r09-g07':{'rat-pack':{'Blocks':192},'the-burger-people':{'Blocks':274}},
    'i-r07-g01':{'spartans':{'Blocks':206}},
    'i-r09-g04':{'ghost':{'Blocks':232}},
    'i-r09-g03':{'spartans':{'Blocks':196},'pink-flamingos':{'Blocks':224}},
    'i-r02-g07':{'tapirs':{'Blocks':245},'pink-flamingos':{'Blocks':240}},
    'i-r03-g06':{'tapirs':{'Blocks':212},'red-clover':{'Blocks':248}},
    'i-r01-g07':{'old-timers':{'Blocks':271},'spartans':{'Blocks':232}},
    'i-r02-g01':{'alien':{'Blocks':198}},
    'i-r02-g06':{'spartans':{'Blocks':206},'primetime':{'Blocks':208}},
    'i-r03-g07':{'hellhounds':{'Blocks':213},'primetime':{'Blocks':185}},
    'i-r04-g02':{'mambas':{'Blocks':188},'rat-pack':{'Blocks':271}},
    'i-r06-g07':{'the-burger-people':{'Blocks':240},'primetime':{'Blocks':176}},
    'i-r07-g02':{'ghost':{'Blocks':218},'tapirs':{'Blocks':229}},
    'i-r05-g06':{'old-timers':{'Blocks':231},'the-burger-people':{'Blocks':272}},
}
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
        assert log['teamId'] in [games[log['gameId']]['homeTeamId'],games[log['gameId']]['awayTeamId']]
    for field,value in log['stats'].items():
        if value is not None and field!='Comp %':
            assert isinstance(value,int), (log['gameId'],field,value)
            if field not in ['Pass Yards','Rush Yards','Rec Yards','YAC']:
                assert value>=0, (field,value)

for game in s['games']:
    assert game.get('statDiscrepancies',{})==source_discrepancies.get(game['id'],{})
    assert game.get('statReportedTotals',{})==reported_team_totals.get(game['id'],{})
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
    if game.get('statParts'):
        parts=game['statParts']
        participants={(row['teamId'],row['playerId']) for part in parts for row in part['gameLogs']}
        assert {(row['teamId'],row['playerId']) for row in logs}==participants,game['id']
        assert len(logs)==len(participants),game['id']
        assert game['homeScore']==sum(part['scores'][game['homeTeamId']] for part in parts)
        assert game['awayScore']==sum(part['scores'][game['awayTeamId']] for part in parts)
        for part in parts:
            assert len(part['gameLogs'])==len({row['playerId'] for row in part['gameLogs']})==14
        for log in logs:
            components=[row['stats'] for part in parts for row in part['gameLogs'] if row['playerId']==log['playerId']]
            for key,value in log['stats'].items():
                if key in ['Games Played','Comp %']:
                    continue
                values=[row.get(key) for row in components]
                assert value==(None if any(item is None for item in values) else sum(values)),(game['id'],log['playerId'],key)
    else:
        assert len(logs)==14,game['id']
    for tid in [game['homeTeamId'],game['awayTeamId']]:
        rows=[l['stats'] for l in logs if l['teamId']==tid]
        expected_participants=len({row['playerId'] for part in game['statParts'] for row in part['gameLogs'] if row['teamId']==tid}) if game.get('statParts') else 7
        assert len(rows)==expected_participants,(game['id'],tid)
        team=game['teamStats'][tid]
        for field,value in team.items():
            if field in ['Comp %','Total Yards']:
                continue
            values=[row.get(field) for row in rows]
            expected=None if any(v is None for v in values) else sum(values)
            reported=game.get('statReportedTotals',{}).get(tid,{})
            if field in reported:
                assert expected is None and value==reported[field],(game['id'],tid,field)
                assert sum(v for v in values if v is not None)<=value
            else:
                assert value==expected,(game['id'],tid,field,value,expected)
        assert team['Total Yards']==team['Pass Yards']+team['Rush Yards']
        discrepancies=game.get('statDiscrepancies',{}).get(tid,{})
        for passing,receiving in [('Pass Yards','Rec Yards'),('Completions','Receptions')]:
            pair={'passing':team[passing],'receiving':sum(r[receiving] for r in rows)}
            if pair['passing']!=pair['receiving']:
                assert discrepancies.get(passing)==pair,(game['id'],tid,passing,pair)
            else:
                assert passing not in discrepancies
        assert team['Comp %']==f"{100*team['Completions']/team['Attempts']:.1f}%"
        other=game['awayTeamId'] if tid==game['homeTeamId'] else game['homeTeamId']
        ints=[r['Pass INTs'] for r in rows]
        if all(i is not None for i in ints):
            assert sum(ints)==game['teamStats'][other]['INTs']
        if game.get('statSource')!='scoreboard':
            pair={'passing':sum(r['Pass TDs'] for r in rows),'receiving':sum(r['Rec TDs'] for r in rows)}
            if pair['passing']!=pair['receiving']:
                assert discrepancies.get('Pass TDs')==pair,(game['id'],tid,pair)
            else:
                assert 'Pass TDs' not in discrepancies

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
assert line('i-r02-g03','mvp')['Pass INTs']==3
assert all(line('i-r02-g03',pid)['Pass INTs']==0 for pid in ['dong','azzeatinszn','conr'])
assert line('i-r03-g05','csn')['YAC']==68
assert line('i-r02-g04','csn')['YAC']==19
assert line('i-r01-g02','jett')['YAC']==-9
assert line('i-r02-g03','hyreek')['YAC']==-3
assert line('i-r02-g07','spoof')['Pass TDs']==3
assert line('i-r02-g07','goodbadugly')['Rec TDs']==1
assert line('i-r02-g07','spoof')['Pass Yards']==255
assert line('i-r02-g07','jantz')['Pass Yards']==586
assert games['i-r02-g07']['homeScore']==26 and games['i-r02-g07']['awayScore']==33
# The two sessions are one game, with one player appearance and weighted CMP%.
overtime=games['i-r01-g07']
assert overtime['overtime'] and (overtime['homeScore'],overtime['awayScore'])==(28,31)
assert [part['label'] for part in overtime['statParts']]==['Regulation','Overtime']
assert (line('i-r01-g07','how11e')['Completions'],line('i-r01-g07','how11e')['Attempts'])==(13,19)
assert line('i-r01-g07','how11e')['Pass Yards']==328 and line('i-r01-g07','how11e')['Rush Yards']==219
assert line('i-r01-g07','how11e')['Comp %']=='68.4%'
assert (line('i-r01-g07','jig')['Receptions'],line('i-r01-g07','jig')['Rec Yards'],line('i-r01-g07','jig')['YAC'])==(4,61,34)
assert line('i-r01-g07','jig')['Sacks']==3 and line('i-r01-g07','xtails')['Sacks']==7
assert line('i-r01-g07','uki')['Blocks']==67
for pid in ['aquas','how11e','visc','numms','lyndeaux']:
    assert line('i-r01-g07',pid)['Blocks'] is None and line('i-r01-g07',pid)['Pancakes'] is None
assert games['i-r03-g08']['homeTeamId']=='old-timers' and games['i-r03-g08']['homeScore']==69
assert games['i-r03-g08']['awayTeamId']=='pink-flamingos' and games['i-r03-g08']['awayScore']==26
assert line('i-r03-g08','aquas')['Rec TDs']==5 and line('i-r03-g08','aquas')['YAC']==140
assert line('i-r03-g08','how11e')['Pass TDs']==8 and line('i-r03-g08','how11e')['Rush TDs']==2
assert players['kulstar']['teamId']=='pink-flamingos' and line('i-r03-g08','kulstar')['Blocks']==8
# Supplied December 7 screenshots, including the supplementary blocking crop.
assert (games['i-r02-g01']['awayScore'],games['i-r02-g01']['homeScore'])==(38,14)
assert (games['i-r02-g06']['homeScore'],games['i-r02-g06']['awayScore'])==(57,12)
assert (games['i-r03-g07']['awayScore'],games['i-r03-g07']['homeScore'])==(69,26)
assert (line('i-r02-g01','skitso')['Completions'],line('i-r02-g01','skitso')['Attempts'],line('i-r02-g01','skitso')['Pass Yards'],line('i-r02-g01','skitso')['Pass TDs'])==(19,23,401,5)
assert line('i-r02-g01','skitso')['Pass INTs']==3 and line('i-r02-g01','matteh')['Pass INTs']==7
assert (line('i-r02-g01','matteh')['Pass TDs'],line('i-r02-g01','matteh')['Rush TDs'])==(1,1)
assert (line('i-r02-g01','flows')['Rec TDs'],line('i-r02-g01','flows')['INTs'])==(3,4)
assert (line('i-r02-g01','death')['Blocks'],line('i-r02-g01','matteh')['Blocks'],line('i-r02-g01','mai')['Blocks'])==(9,8,5)
assert (line('i-r02-g01','ambition')['Blocks'],line('i-r02-g01','flows')['Blocks'],line('i-r02-g01','creamy')['Blocks'])==(30,10,5)
assert line('i-r02-g01','death')['YAC']==60 and line('i-r02-g01','bball')['Rec Yards']==77
assert (line('i-r02-g06','lyndeaux')['Pass Yards'],line('i-r02-g06','lyndeaux')['Pass TDs'],line('i-r02-g06','lyndeaux')['Rush TDs'])==(557,5,3)
assert line('i-r02-g06','xtails')['Sacks']==10 and line('i-r02-g06','hypers')['INTs']==5
assert line('i-r02-g06','visc')['Receptions']==10 and line('i-r02-g06','visc')['Rec Yards']==311
assert line('i-r02-g06','tco')['YAC']==0 and line('i-r02-g06','yoloswag')['Pass INTs']==9
assert (line('i-r03-g07','darksubject')['Pass Yards'],line('i-r03-g07','darksubject')['Pass TDs'],line('i-r03-g07','darksubject')['Pass INTs'])==(644,10,2)
assert (line('i-r03-g07','gaminbruh')['Rec Yards'],line('i-r03-g07','gaminbruh')['Rec TDs'])==(197,5)
assert line('i-r03-g07','rocket-man')['Sacks']==7 and line('i-r03-g07','major-syn')['YAC']==42
assert line('i-r03-g07','yoloswag')['Pass INTs']==5 and line('i-r03-g07','nick-chubb')['Rec TDs']==2
for gid,ids in {'i-r02-g01':['loba','skitso'],'i-r02-g06':['visc','lyndeaux','tco','yoloswag'],'i-r03-g07':['darksubject','gaminbruh','davante','exceptionally-medicore','major-syn','nick-chubb','yoloswag']}.items():
    for pid in ids:assert line(gid,pid)['Blocks'] is None and line(gid,pid)['Pancakes'] is None,(gid,pid)
assert players['bball']['teamId']=='alien' and players['hamps']['teamId']=='primetime'
assert sum(log['stats']['Games Played'] for log in s['gameLogs'] if log['playerId']=='hamps' and games[log['gameId']]['week']==1)==2
# Week 2 Tapirs–Hexxed: two screenshots describe one complete game.
tapirs_hexxed=games['i-r06-g03']
assert (tapirs_hexxed['week'],tapirs_hexxed['homeScore'],tapirs_hexxed['awayScore'])==(2,52,0)
assert (line('i-r06-g03','mvp')['Pass Yards'],line('i-r06-g03','mvp')['Pass TDs'])==(690,7)
assert (line('i-r06-g03','conr')['Completions'],line('i-r06-g03','conr')['Attempts'])==(1,1)
assert (line('i-r06-g03','dong')['Completions'],line('i-r06-g03','dong')['Attempts'])==(1,2)
assert (line('i-r06-g03','dong')['Rush Yards'],line('i-r06-g03','dong')['Rec Yards'],line('i-r06-g03','dong')['Rec TDs'])==(-61,367,4)
assert tapirs_hexxed['teamStats']['hexxed']['Rush Yards']==-41
assert tapirs_hexxed['teamStats']['hexxed']['Total Yards']==649
assert (line('i-r06-g03','conr')['INTs'],line('i-r06-g03','resp')['Sacks'],line('i-r06-g03','crims')['Tackles'])==(5,7,21)
assert line('i-r06-g03','spoof')['Pass INTs']==11
assert line('i-r06-g03','mvp')['Pancakes'] is None
assert line('i-r06-g03','velacrus')['Blocks']==52 and line('i-r06-g03','briggs')['Pancakes']==1
assert [line('i-r06-g03',pid)['Pass INTs'] for pid in ['mvp','dong','conr']]==[3,0,0]
# December 8 Week 2 reports preserve trick-play passes, typed TDs and cut-off rows.
assert (games['i-r06-g08']['week'],games['i-r06-g08']['homeScore'],games['i-r06-g08']['awayScore'])==(2,30,52)
assert [line('i-r06-g08',pid)['Pass INTs'] for pid in ['lunar','coleworld','icczz','blurry']]==[7,0,0,8]
assert (line('i-r06-g08','csn')['Receptions'],line('i-r06-g08','csn')['Rec Yards'],line('i-r06-g08','csn')['Rec TDs'])==(13,264,4)
assert (line('i-r06-g08','jibbs')['INTs'],line('i-r06-g08','jibbs')['Tackles'])==(5,12)
assert line('i-r06-g08','cornman')['Blocks']==68
assert games['i-r06-g08']['teamStats']['pink-kangaroos']['Completions']==31
assert games['i-r06-g08']['teamStats']['pink-kangaroos']['Attempts']==44
assert (games['i-r04-g01']['homeScore'],games['i-r04-g01']['awayScore'])==(57,28)
assert (line('i-r04-g01','mvp')['Pass TDs'],line('i-r04-g01','mvp')['Rush TDs'],line('i-r04-g01','mvp')['Pass INTs'])==(4,4,1)
assert line('i-r04-g01','creamy')['YAC']==-1
assert (line('i-r04-g01','dong')['Completions'],line('i-r04-g01','dong')['Attempts'],line('i-r04-g01','dong')['Pancakes'])==(2,2,2)
assert (games['i-r04-g02']['homeScore'],games['i-r04-g02']['awayScore'])==(51,35)
assert (line('i-r04-g02','ak41')['Rec Yards'],line('i-r04-g02','ak41')['YAC'],line('i-r04-g02','ak41')['Rec TDs'])==(283,122,4)
assert (line('i-r04-g02','sebb')['Receptions'],line('i-r04-g02','sebb')['Rec TDs'])==(12,3)
assert line('i-r04-g02','jbx')['Pass INTs']==7 and line('i-r04-g02','jipper')['Pass INTs']==4
assert line('i-r04-g02','destin')['Rec TDs']==2
# Ghost–Hexxed: the commissioner's additional Ralstoc INT changes both sides.
assert (games['i-r05-g02']['week'],games['i-r05-g02']['homeScore'],games['i-r05-g02']['awayScore'])==(2,33,25)
assert line('i-r05-g02','ralstoc')['INTs']==5
assert games['i-r05-g02']['teamStats']['ghost']['INTs']==6
assert line('i-r05-g02','mvp')['Pass INTs']==6
assert line('i-r05-g02','gunslinger')['Pass INTs']==4
assert games['i-r05-g02']['statCorrections']['ralstoc']['INTs']=={'reported':4,'adjustment':1,'corrected':5}
assert (line('i-r05-g02','mvp')['Pass TDs'],line('i-r05-g02','mvp')['Rush TDs'])==(1,2)
assert (line('i-r05-g02','gunslinger')['Pass TDs'],line('i-r05-g02','gunslinger')['Rush TDs'])==(4,1)
assert line('i-r05-g02','dootmean')['YAC']==0 and line('i-r05-g02','dootmean')['Rec TDs']==2
assert line('i-r05-g02','avrell-reese')['Sacks']==5 and line('i-r05-g02','resp')['Sacks']==6
assert line('i-r05-g02','gunslinger')['Blocks']==0 and line('i-r05-g02','gunslinger')['Pancakes'] is None
# PK–Hellhounds: catch/yard corrections and passing INTs must stay separate from defensive INTs.
assert (games['i-r04-g06']['week'],games['i-r04-g06']['homeScore'],games['i-r04-g06']['awayScore'])==(2,30,66)
assert (line('i-r04-g06','davante')['Receptions'],line('i-r04-g06','davante')['Rec Yards'])==(14,248)
assert line('i-r04-g06','darksubject')['Pass Yards']==364
assert games['i-r04-g06']['teamStats']['hellhounds']['Total Yards']==527
assert [line('i-r04-g06',pid)['Pass INTs'] for pid in ['darksubject','lunar','icczz']]==[8,2,1]
assert [line('i-r04-g06',pid)['INTs'] for pid in ['lunar','icczz']]==[1,1]
assert games['i-r04-g06']['statCorrections']['davante']['Receptions']=={'reported':13,'adjustment':1,'corrected':14}
assert games['i-r04-g06']['statCorrections']['davante']['Rec Yards']=={'reported':209,'adjustment':39,'corrected':248}
assert games['i-r04-g06']['statCorrections']['darksubject']['Pass Yards']=={'reported':325,'adjustment':39,'corrected':364}
assert line('i-r04-g06','esitt')['YAC']==-2
assert (line('i-r04-g06','lunar')['Pass TDs'],line('i-r04-g06','lunar')['Rush TDs'])==(8,1)
assert line('i-r04-g06','icczz')['Rec TDs']==3
assert line('i-r04-g06','lunar')['Blocks']==0 and line('i-r04-g06','lunar')['Pancakes'] is None
# Alien–Mambas: explicit QB splits survive roster roles and the supplementary crop.
assert (games['i-r05-g01']['week'],games['i-r05-g01']['homeScore'],games['i-r05-g01']['awayScore'])==(2,32,30)
assert (line('i-r05-g01','djkay')['Pass TDs'],line('i-r05-g01','djkay')['Rush TDs'],line('i-r05-g01','djkay')['Recorded TDs'])==(1,3,4)
assert (line('i-r05-g01','jipper')['Pass TDs'],line('i-r05-g01','jipper')['Rush TDs'])==(3,1)
assert [line('i-r05-g01',pid)['Pass INTs'] for pid in ['djkay','jipper']]==[4,4]
assert [line('i-r05-g01',pid)['Blocks'] for pid in ['flows','ak41','jipper']]==[10,6,1]
assert line('i-r05-g01','djkay')['Blocks']==0 and line('i-r05-g01','djkay')['Pancakes'] is None
assert players['djkay']['position']=='FLEX' and next(l for l in s['gameLogs'] if l['gameId']=='i-r05-g01' and l['playerId']=='djkay')['sourcePosition']=='QB'
# Red Clover–Old Timers combines Box Score splits with the supplementary Scoreboard.
assert (games['i-r04-g07']['week'],games['i-r04-g07']['homeScore'],games['i-r04-g07']['awayScore'])==(2,33,32)
assert line('i-r04-g07','blurry')['Rush Yards']==159 and games['i-r04-g07']['teamStats']['red-clover']['Total Yards']==546
assert games['i-r04-g07']['statCorrections']['blurry']['Rush Yards']=={'reported':149,'adjustment':10,'corrected':159}
assert [line('i-r04-g07','blurry')[key] for key in ['Pass TDs','Rush TDs','Scoreboard TDs','Recorded TDs','Game Score']]==[4,1,5,5,2440]
assert [line('i-r04-g07',pid)['Blocks'] for pid in ['blurry','bo-blazin','captain-smith-njigba','aquas','how11e']]==[13,12,13,12,1]
assert line('i-r04-g07','bubblegum')['YAC']==120 and line('i-r04-g07','ethan')['YAC']==0
for pid in ['blurry','bo-blazin','captain-smith-njigba','aquas','how11e']:
    assert line('i-r04-g07',pid)['Pancakes'] is None
# Burger People–Primetime preserves partial blocking rows and known passing/rushing splits.
assert (games['i-r06-g07']['week'],games['i-r06-g07']['homeScore'],games['i-r06-g07']['awayScore'])==(2,39,36)
assert [line('i-r06-g07','miskie')[key] for key in ['Pass TDs','Rush TDs','Recorded TDs']]==[3,2,5]
assert [line('i-r06-g07',pid)['Pass INTs'] for pid in ['miskie','yoloswag']]==[2,2]
assert (line('i-r06-g07','jett')['Receptions'],line('i-r06-g07','jett')['Rec Yards'],line('i-r06-g07','jett')['Rec TDs'])==(8,219,2)
assert line('i-r06-g07','papa-shock')['YAC']==0 and line('i-r06-g07','hamps')['Sacks']==3
for pid in ['miskie','thunder','yoloswag','papa-shock']:
    assert line('i-r06-g07',pid)['Blocks'] is None and line('i-r06-g07',pid)['Pancakes'] is None
# December 10: complete trick-play rows, explicit TD splits and duplicate source files.
assert (games['i-r05-g07']['homeScore'],games['i-r05-g07']['awayScore'])==(71,14)
assert [line('i-r05-g07',pid)['Pass INTs'] for pid in ['lunar','coleworld','csn','spxrks','yfi']]==[2,0,0,0,0]
assert (games['i-r05-g07']['teamStats']['pink-kangaroos']['Completions'],games['i-r05-g07']['teamStats']['pink-kangaroos']['Attempts'])==(31,48)
assert (line('i-r05-g07','lunar')['Pass TDs'],line('i-r05-g07','lunar')['Rush TDs'])==(6,4)
assert line('i-r05-g07','ganstagary')['Sacks']==10 and line('i-r05-g07','yfi')['Blocks']==81
for pid in ['itachi','charlemagne','demystify','stimp']:
    assert players[pid]['teamId']=='pink-flamingos'
assert (games['i-r05-g04']['homeScore'],games['i-r05-g04']['awayScore'])==(17,57)
assert (line('i-r05-g04','matteh')['Pass TDs'],line('i-r05-g04','matteh')['Rush TDs'])==(6,1)
assert line('i-r05-g04','dome')['Rush Yards']==34 and line('i-r05-g04','dome')['Rec TDs']==1
assert line('i-r05-g04','pulzy')['Sacks']==10 and line('i-r05-g04','mai')['INTs']==4
assert [line('i-r05-g04',pid)['Pass INTs'] for pid in ['spoof','matteh']]==[8,4]
fang_tapirs = games['i-r05-g04']
assert fang_tapirs['sourceMatchId'] == '109775242789325149-8147'
assert 'image(20261222-183131).png' in fang_tapirs['statSources']
for pid, blocks, pancakes in [
    ('lt-dan',94,1), ('dome',64,0), ('briggs',48,0), ('cbz',18,0), ('twhy',5,0), ('spoof',5,0), ('velacrus',4,0),
    ('juice',58,0), ('bigbrobanana',52,0), ('pulzy',50,0), ('divinerloco',17,0), ('yams',9,0), ('mai',1,0), ('matteh',0,None),
]:
    row = line('i-r05-g04',pid)
    assert (row['Blocks'],row['Pancakes']) == (blocks,pancakes), pid
for tid, blocks, pancakes in [('tapirs',238,1),('fang',187,None)]:
    team = fang_tapirs['teamStats'][tid]
    assert (team['Blocks'],team['Pancakes']) == (blocks,pancakes)
assert (games['i-r05-g08']['homeScore'],games['i-r05-g08']['awayScore'])==(30,34)
assert [line('i-r05-g08',pid)['Pass INTs'] for pid in ['yoloswag','blurry']]==[3,4]
assert [line('i-r05-g08','blurry')[key] for key in ['Pass TDs','Rush TDs','Recorded TDs','Game Score']]==[5,0,5,2380]
assert line('i-r05-g08','yoloswag')['Pass TDs']==5 and line('i-r05-g08','cj')['Rec TDs']==3
assert line('i-r05-g08','bubblegum')['INTs']==3 and line('i-r05-g08','gardner')['Receptions']==3
for log in s['gameLogs']:
    if log['gameId']=='i-r05-g08':
        assert log['stats']['YAC'] is None and log['stats']['Pancakes'] is None and log['stats']['Rush Attempts'] is None
for pid in ['jipper','ak41','sebb','matt','jbx']:
    assert line('i-r04-g02',pid)['Blocks'] is None and line('i-r04-g02',pid)['Pancakes'] is None
# December 13: six results, including a restart with different participants.
for gid,score in {'i-r04-g05':(103,0),'i-r05-g06':(35,57),'i-r06-g04':(23,32),
                  'i-r05-g03':(43,21),'i-r04-g08':(28,16),'i-r06-g05':(31,14)}.items():
    assert (games[gid]['homeScore'],games[gid]['awayScore'])==score,gid
    assert games[gid]['week']==2 and games[gid]['date'] is None
assert [line('i-r04-g05','miskie')[key] for key in ['Pass Yards','Pass TDs','Rush TDs','Recorded TDs','Pass INTs']]==[666,11,2,13,3]
assert [line('i-r04-g05','jett')[key] for key in ['Receptions','Rec Yards','Rec TDs','INTs']]==[15,367,5,6]
assert line('i-r04-g05','mcburger')['Sacks']==9 and line('i-r04-g05','spoof')['Pass INTs']==11
assert line('i-r04-g05','twhy')['YAC']==-1
assert line('i-r04-g05','kasper')['Blocks']==82
assert line('i-r05-g06','gronk')['Rec Yards']==91 and 'EyeZ/Gronk' in players['gronk']['aliases']
assert [line('i-r05-g06','miskie')[key] for key in ['Pass TDs','Rush TDs','Recorded TDs']]==[6,2,8]
for pid in ['miskie','jett','hyreek','how11e','aquas']:
    assert line('i-r05-g06',pid)['Blocks'] is None and line('i-r05-g06',pid)['Pancakes'] is None
assert [line('i-r06-g04','quan')[key] for key in ['Receptions','Rec Yards','INTs']]==[13,324,5]
assert line('i-r06-g04','camnewtonslaptop')['Blocks']==60 and line('i-r05-g03','camnewtonslaptop')['Blocks']==70
assert [line('i-r05-g03','jbx')[key] for key in ['Scoreboard TDs','Recorded TDs','Pass TDs','Game Score']]==[6,6,6,2265]
assert line('i-r05-g03','quan')['Completions']==1 and games['i-r05-g03']['teamStats']['rat-pack']['Completions']==19
assert line('i-r05-g03','dank')['Recorded TDs']==1 and line('i-r05-g03','dank')['Rec TDs'] is None
assert [line('i-r04-g08','larrythelegend')[key] for key in ['Pass Yards','Rush Yards','Pass TDs','Pass INTs']]==[310,156,4,5]
assert line('i-r04-g08','ghostdg')['Rec Yards']==195 and line('i-r04-g08','togaed')['Sacks']==5
assert 'Larry!' in players['larrythelegend']['aliases'] and 'togaed64' in players['togaed']['aliases']
restart=games['i-r06-g05']
assert not restart.get('overtime') and [part['label'] for part in restart['statParts']]==['Before restart','After restart']
assert len([log for log in s['gameLogs'] if log['gameId']==restart['id']])==16
assert [line(restart['id'],'matteh')[key] for key in ['Games Played','Completions','Attempts','Pass Yards','Pass TDs','Pass INTs','Rush Yards','Rush TDs','Comp %']]==[1,15,26,354,2,4,151,2,'57.7%']
assert [line(restart['id'],'how11e')[key] for key in ['Completions','Attempts','Pass Yards','Rush Yards','Pass INTs','Blocks','Pancakes']]==[15,24,254,155,5,1,None]
assert line(restart['id'],'club')['YAC']==17 and restart['statParts'][0]['gameLogs'][9]['stats']['YAC']==-5
assert restart['teamStats']['fang']['Total Yards']==505 and restart['teamStats']['old-timers']['Total Yards']==409
assert [line(restart['id'],pid)['Games Played'] for pid in ['death','the-guy','ethan','jig']]==[1,1,1,1]
assert next(log for log in s['gameLogs'] if log['gameId']==restart['id'] and log['playerId']=='the-guy')['teamId']=='fang'
assert players['the-guy']['teamId']=='hellhounds'
for pid in ['gronk','camnewtonslaptop','larrythelegend','ghostdg','togaed','destin']:
    assert players[pid]['teamId'] is None
# Nobles' remaining Week 2 reports: complete supplementary rows and confirmed names.
for gid,score in {'i-r04-g04':(107,7),'i-r06-g06':(46,7),'i-r05-g05':(24,68)}.items():
    assert (games[gid]['homeScore'],games[gid]['awayScore'])==score,gid
    assert games[gid]['week']==2 and games[gid]['date'] is None
assert [line('i-r04-g04','lyndeaux')[key] for key in ['Completions','Attempts','Pass Yards','Pass TDs','Rush TDs','Recorded TDs','Pass INTs']]==[27,39,738,11,4,15,2]
assert line('i-r04-g04','luck')['Pass INTs']==12
assert line('i-r04-g04','seen')['Rush Yards']==-1
assert games['i-r04-g04']['teamStats']['nobles']['Rush Yards']==35
assert line('i-r04-g04','xtails')['Sacks']==12
assert line('i-r04-g04','big-joey')['Tackles']==0 and line('i-r04-g04','big-joey')['Blocks']==49
assert line('i-r04-g04','luck')['Pancakes']==2 and line('i-r04-g04','lyndeaux')['Blocks']==2
assert [line('i-r06-g06','larrythelegend')[key] for key in ['Pass Yards','Pass TDs','Rush TDs','Pass INTs']]==[432,6,0,2]
assert games['i-r06-g06']['teamStats']['pink-flamingos']['Total Yards']==471
assert games['i-r06-g06']['statConfirmedValues']=={'larrythelegend':{'Pass Yards':432}}
assert [variant['teamStats']['Pass Yards'] for variant in games['i-r06-g06']['statSourceVariants']]==[432,437]
assert line('i-r06-g06','astro')['YAC']==-1 and line('i-r06-g06','itachi')['INTs']==5
assert line('i-r06-g06','luck')['Blocks']==10 and line('i-r06-g06','seen')['Blocks']==6
assert line('i-r06-g06','ty')['Blocks']==5 and line('i-r06-g06','larrythelegend')['Blocks']==5
assert [line('i-r05-g05','darksubject')[key] for key in ['Pass Yards','Pass TDs','Rush TDs','Pass INTs']]==[610,6,3,4]
assert [line('i-r05-g05','davante')[key] for key in ['Rec Yards','Rec TDs','YAC','INTs']]==[186,2,99,5]
assert games['i-r05-g05']['statIdentityNotes']['davante']['status']=='confirmed'
assert line('i-r05-g05','luck')['Pass INTs']==9 and line('i-r05-g05','luck')['Blocks']==1
assert line('i-r05-g05','folapa')['Pancakes']==1 and line('i-r05-g05','esitt')['Pancakes']==1
for pid in ['bonquiqui','big-joey']:
    assert players[pid]['stats']['Games Played']==3
for pid,tid in [('spxrks','pink-kangaroos'),('marrero','pink-kangaroos'),('dootmean','ghost'),('jbl','ghost'),('cbz','tapirs')]:
    assert players[pid]['teamId']==tid
assert 'Sparks' in players['spxrks']['aliases'] and 'sjw' in players['jbl']['aliases']
# December 15 submissions include two late Week 2 games and three Week 3 games.
for gid, (week,home,away,home_yards,away_yards) in {
    'i-r06-g01':(2,46,7,497,371), 'i-r04-g03':(2,35,39,446,469),
    'i-r07-g08':(3,34,27,484,531), 'i-r09-g01':(3,57,35,606,580),
    'i-r09-g05':(3,63,33,801,518),
}.items():
    game=games[gid]
    assert (game['week'],game['homeScore'],game['awayScore'])==(week,home,away),gid
    assert [game['teamStats'][t]['Total Yards'] for t in (game['homeTeamId'],game['awayTeamId'])]==[home_yards,away_yards]
    assert len(set(game['statSources']))==2
    assert sum(g.get('sourceMatchId')==game['sourceMatchId'] for g in games.values())==1
for gid, pid, expected in [
    ('i-r06-g01','gunslinger',[472,6,25,0,3]), ('i-r06-g01','djkay',[357,1,14,0,6]),
    ('i-r04-g03','gunslinger',[434,6,35,0,4]), ('i-r04-g03','matteh',[374,5,72,0,4]),
    ('i-r07-g08','lunar',[385,4,99,1,6]), ('i-r07-g08','miskie',[408,4,123,0,5]),
    ('i-r09-g01','djkay',[439,6,167,2,2]), ('i-r09-g01','darksubject',[484,3,96,2,3]),
    ('i-r09-g05','jipper',[739,8,62,1,1]), ('i-r09-g05','blurry',[310,3,208,1,5]),
]:
    assert [line(gid,pid)[key] for key in ['Pass Yards','Pass TDs','Rush Yards','Rush TDs','Pass INTs']]==expected,(gid,pid)
for gid, pid, expected in [
    ('i-r06-g01','ralstoc',[9,201,4,26,2]), ('i-r06-g01','jbl',[9,150,0,105,2]),
    ('i-r04-g03','dootmean',[9,208,5,22,0]), ('i-r04-g03','divinerloco',[12,165,3,91,0]),
    ('i-r07-g08','csn',[8,124,1,10,3]), ('i-r07-g08','jett',[5,110,1,14,3]),
    ('i-r09-g01','creamy',[11,280,3,86,0]), ('i-r09-g01','gaminbruh',[7,278,2,81,1]),
    ('i-r09-g05','ak41',[15,332,4,40,2]), ('i-r09-g05','sebb',[18,332,3,17,0]),
    ('i-r09-g05','devil',[3,75,1,4,1]), ('i-r09-g05','gardner',[6,41,2,19,0]),
]:
    assert [line(gid,pid)[key] for key in ['Receptions','Rec Yards','Rec TDs','YAC','INTs']]==expected,(gid,pid)
assert line('i-r06-g01','halo')['YAC']==-1 and line('i-r09-g05','jibbs')['YAC']==-4
assert line('i-r09-g01','djkay')['Blocks']==0 and line('i-r09-g01','djkay')['Pancakes'] is None
assert line('i-r09-g01','jarebear')['Pancakes']==2 and line('i-r04-g03','death')['Pancakes']==2
assert line('i-r09-g01','davante')['Tackles']==13 and line('i-r09-g01','black-fish')['Sacks']==5
assert line('i-r04-g03','avrell-reese')['Blocks']==49 and line('i-r04-g03','ralstoc')['INTs']==3
assert players['devil']['teamId']=='mambas' and players['devil']['position']=='WR'
assert games['i-r09-g05']['statIdentityNotes']['devil']['status']=='confirmed'
assert line('i-r09-g05','devil')['Pancakes']==1 and line('i-r09-g05','devil')['Sacks']==1
# Week 3, two scroll positions of the same Hexxed–Primetime box score.
assert line('i-r07-g08','coleworld')['INTs']==2
assert games['i-r07-g08']['teamStats']['pink-kangaroos']['INTs']==5
hx_pt = 'i-r08-g05'
match = games[hx_pt]
assert (match['week'], match['homeTeamId'], match['awayTeamId'], match['homeScore'], match['awayScore']) == (3, 'hexxed', 'primetime', 74, 28)
assert [line(hx_pt, pid)['Pass INTs'] for pid in ('mvp', 'dong', 'conr', 'yoloswag')] == [3, 0, 0, 6]
assert [line(hx_pt, 'mvp')[k] for k in ('Completions', 'Attempts', 'Pass Yards', 'Pass TDs', 'Rush Yards', 'Rush TDs', 'INTs')] == [31, 41, 845, 9, 13, 1, 2]
assert [line(hx_pt, 'conr')[k] for k in ('Completions', 'Attempts', 'Rec TDs', 'INTs')] == [2, 1, 3, 2]
for team, expected in [('hexxed', [858, 15, 6, 48, 208, 5, 176]), ('primetime', [474, 8, 3, 44, 189, 3, 47])]:
    assert [match['teamStats'][team][k] for k in ('Total Yards', 'Sacks', 'INTs', 'Tackles', 'Blocks', 'Pancakes', 'YAC')] == expected
for pid in ('qwack', 'sean706'):
    assert players[pid]['teamId'] == 'primetime'
    recorded = {l['gameId']: l['teamId'] for l in s['gameLogs'] if l['playerId'] == pid}
    assert recorded[hx_pt] == 'primetime' and recorded['i-r01-g06'] == 'pink-flamingos'
assert [line(hx_pt, 'qwack')[k] for k in ('Receptions', 'Rec Yards', 'YAC', 'Rec TDs')] == [8, 215, 22, 3]
assert [line(hx_pt, 'sean706')[k] for k in ('Blocks', 'Pancakes', 'Sacks')] == [49, 1, 2]
assert line(hx_pt, 'nick-chubb')['Pancakes'] == 1 and line(hx_pt, 'aiden-washed')['Blocks'] == 59
assert line(hx_pt, 'avatard')['Blocks'] == 23 and line(hx_pt, 'dong')['Blocks'] == 2

# Independent checks against the four supplied Scoreboard screenshots.
# These values must survive imports, alias resolution, and season aggregation.
# Week 3 duplicate screenshots are one appearance per player, and game roles
# remain independent of any subsequent change to a player's current roster.
for gid,score in [('i-r07-g02',(0,76)),('i-r07-g04',(11,62)),('i-r09-g07',(74,45)),
                  ('i-r07-g01',(14,17)),('i-r09-g04',(6,66)),('i-r08-g03',(60,20)),('i-r09-g03',(47,7))]:
    g=games[gid]
    assert g['week']==3 and (g['homeScore'],g['awayScore'])==score
    assert len({l['playerId'] for l in s['gameLogs'] if l['gameId']==gid})==14
    assert sum(a.get('sourceMatchId')==g['sourceMatchId'] for a in s['games'])==1
assert line('i-r07-g02','gunslinger')['Pass Yards']==629 and line('i-r07-g02','dootmean')['Rec Yards']==282
assert line('i-r07-g02','goodbadugly')['YAC']==-5
assert line('i-r07-g04','vault')['Blocks']==46 and line('i-r07-g04','resp')['Sacks']==10
assert [line('i-r09-g07',pid)['Pass INTs'] for pid in ('jbx','quan')]==[1,0]
assert [line('i-r09-g03',pid)['Pass INTs'] for pid in ('larrythelegend','itachi')]==[8,0]
assert line('i-r09-g03','larrythelegend')['Rush TDs']==1
assert line('i-r07-g01','djkay')['Blocks']==1 and line('i-r09-g04','nick-chubb')['Blocks']==5
assert line('i-r09-g04','aiden-washed')['Sacks']==3
assert line('i-r08-g03','avrell-reese')['Rec TDs']==3
assert line('i-r08-g03','dootmean')['Game Score']==2000
assert all(line('i-r08-g03','gunslinger')[k] is None for k in ('Pancakes','YAC','Rush Attempts'))
for player,former,current in [('dongabe','mambas','primetime'),('velacrus','tapirs','pink-flamingos')]:
    assert {former,current} <= {l['teamId'] for l in s['gameLogs'] if l['playerId']==player}

# The six December 23 screenshots cover three games, including two identical views.
for gid,home,away,score,yards,blocks in [
    ('i-r08-g01','tapirs','alien',(14,66),(438,582),(248,205)),
    ('i-r08-g04','pink-flamingos','mambas',(21,81),(362,768),(219,231)),
    ('i-r07-g06','primetime','fang',(6,39),(355,576),(174,225)),
]:
    g=games[gid]
    assert (g['week'],g['homeTeamId'],g['awayTeamId'])==(3,home,away)
    assert (g['homeScore'],g['awayScore'])==score
    assert len(set(g['statSources']))==2
    assert sum(a.get('sourceMatchId')==g['sourceMatchId'] for a in s['games'])==1
    assert tuple(g['teamStats'][t]['Total Yards'] for t in (home,away))==yards
    assert tuple(g['teamStats'][t]['Blocks'] for t in (home,away))==blocks
    assert sum(l['gameId']==gid and l['stats']['Rush Attempts']==0 for l in s['gameLogs'])==14
assert [line('i-r08-g01',pid)['Pass INTs'] for pid in ('djkay','ambition','creamy')]==[4,1,0]
assert [line('i-r08-g01','creamy')[k] for k in ('Pass TDs','Rec TDs','Rec Yards','YAC')]==[1,1,202,77]
assert [line('i-r08-g01',pid)['Blocks'] for pid in ('twhy','cbz','crims','ambition')]==[43,11,15,18]
assert line('i-r08-g01','cliftapir')['Pass INTs']==4
assert [line('i-r08-g04','jipper')[k] for k in ('Pass Yards','Pass TDs','Rush TDs','Pass INTs')]==[743,10,1,2]
assert line('i-r08-g04','larrythelegend')['Pass INTs']==7
assert all(line('i-r08-g04',pid)[k] is None for pid in ('ak41','jipper','ghostdg','larrythelegend') for k in ('Blocks','Pancakes'))
assert [line('i-r08-g04',pid)['Rec Yards'] for pid in ('sebb','ak41','itachi')]==[306,300,222]
assert [line('i-r07-g06',pid)['Pass INTs'] for pid in ('matteh','yoloswag')]==[4,8]
assert [line('i-r07-g06',pid)['Blocks'] for pid in ('death','divinerloco','mai','papa-shock','qwack','nick-chubb')]==[14,13,9,21,6,0]
assert line('i-r07-g06','nick-chubb')['Pancakes'] is None
assert line('i-r07-g06','juice')['Sacks']==7

# Dec 29 reports. Count each pair of views once, under its scheduled week.
ms, mh, hs = 'i-r06-g02', 'i-r07-g03', 'i-r08-g02'
for gid, week, home, away, score, yards, tackles, sacks, picks, blocks in (
    (ms, 2, 'spartans', 'mambas', (42,67), (464,819), (53,42), (10,7), (3,7), (237,234)),
    (mh, 3, 'mambas', 'hellhounds', (66,26), (739,341), (41,66), (6,15), (13,7), (241,211)),
    (hs, 3, 'hellhounds', 'spartans', (10,50), (526,585), (41,54), (5,14), (3,8), (229,245)),
):
    g = games[gid]
    assert (g['week'], g['homeTeamId'], g['awayTeamId']) == (week, home, away)
    assert (g['homeScore'], g['awayScore']) == score
    assert len(set(g['statSources'])) == 2
    assert sum(a.get('sourceMatchId') == g['sourceMatchId'] for a in s['games']) == 1
    for metric, expected in [('Total Yards', yards), ('Tackles', tackles), ('Sacks', sacks),
                             ('INTs', picks), ('Blocks', blocks)]:
        assert tuple(g['teamStats'][tid][metric] for tid in (home, away)) == expected
    assert sum(l['gameId'] == gid and l['stats']['Rush Attempts'] == 0 for l in s['gameLogs']) == 14
for pid, metric, before, delta, after in (
    ('lyndeaux', 'Rush Yards', 81, -50, 31), ('lyndeaux', 'Pass Yards', 383, 50, 433),
    ('numms', 'Rec Yards', 102, 50, 152),
):
    assert games[ms]['statCorrections'][pid][metric] == dict(reported=before, adjustment=delta, corrected=after)
    assert line(ms, pid)[metric] == after
assert [line(ms, 'numms')[k] for k in ('Receptions','YAC','Rec TDs')] == [5,12,1]
assert [line(ms, 'lyndeaux')[k] for k in ('Completions','Attempts','Pass TDs','Pass INTs')] == [17,34,6,7]
assert [line(g, 'jipper')['Pass Yards'] for g in (ms, mh)] == [797,688]
assert [line(g, 'jipper')['Pass INTs'] for g in (ms, mh)] == [3,7]
assert [line(g, 'davante')['Rec Yards'] for g in (mh, hs)] == [256,120]
assert line(mh, 'rocket-man')['Rush Yards'] == -18 and games[mh]['teamStats']['hellhounds']['Rush Yards'] == 73
assert line(mh, 'marrero')['Blocks'] == 70 and line(mh, 'ak41')['INTs'] == 5
assert any(l['gameId']==mh and l['playerId']=='marrero' and l['teamId']=='mambas' for l in s['gameLogs'])
assert [line(hs, 'lyndeaux')[k] for k in ('Pass TDs','Rush TDs','Blocks','Pancakes')] == [4,3,0,None]
assert line(hs, 'xtails')['Sacks'] == 8 and line(hs, 'avoid')['Rec Yards'] == 249
assert [line(hs, 'darksubject')[k] for k in ('Pass TDs','Rush TDs','Pass INTs')] == [0,1,8]
salty, = (l for l in s['gameLogs'] if l['gameId'] == hs and l['playerId'] == 'salty')
assert (salty['teamId'], salty['sourceName'], salty['sourcePosition']) == ('spartans', 'Unnamed WR (OVR 44)', 'WR')
assert games[hs]['statIdentityNotes']['salty']['basis'] == 'commissioner-confirmed'
assert [salty['stats'][k] for k in ('Receptions','Rec Yards','YAC','Rec TDs','Tackles',
                                   'Sacks','INTs','Blocks','Pancakes')] == [6,130,8,2,11,1,3,13,1]
assert any(l['gameId']==mh and l['teamId']=='hellhounds' and
           [l['stats'][k] for k in ('Tackles','INTs','Blocks')] == [14,4,6] for l in s['gameLogs'])

scoreboard_tds={
    'i-r03-g04':{'gunslinger':5,'dootmean':3,'jbl':1,'rj':0,'cheesecake':0,'juju':1,'ralstoc':0,'miskie':2,'mcburger':0,'levelingleo':0,'jett':2,'2tacos':0,'bobbittoo':0,'hyreek':0},
    'i-r02-g08':{'darksubject':3,'esitt':2,'exceptionally-medicore':0,'davante':0,'gaminbruh':1,'rocket-man':0,'veresed':0,'how11e':4,'aquas':1,'stach':0,'kalios':0,'jig':0,'club':1,'pants':0},
    'i-r02-g05':{'gunslinger':9,'ralstoc':6,'juju':1,'avrell-reese':1,'onkey':0,'cheesecake':0,'deion':0,'blurry':2,'bo-blazin':0,'bubblegum':1,'cj':0,'gardner':0,'alexander':0,'jbknuckles':0},
    'i-r01-g02':{'matteh':5,'mai':1,'death':1,'juice':0,'bigbrobanana':0,'pulzy':0,'divinerloco':1,'miskie':0,'mcburger':0,'levelingleo':0,'jett':0,'2tacos':0,'bobbittoo':0,'hyreek':0},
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
