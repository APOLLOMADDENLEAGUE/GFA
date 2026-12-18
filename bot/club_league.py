"""GFA catalog, odds and settlement from official regular-season data only."""
from signatures import POWERS, PRINTS, UNIQUE
from match_ratings import PROFILES, match_ratings, printed
import hashlib
import math
import random
import re
from collections import Counter, defaultdict
from datetime import datetime, timezone, timedelta
from statistics import mean, pstdev
from zoneinfo import ZoneInfo

EAST = ZoneInfo("America/New_York")
CATEGORIES = ("Pass Yards","Pass TDs","Rush Yards","Rec Yards","Receptions",
              "Rec TDs","Sacks","Tackles","INTs","Blocks")
PALETTE = """Beijing Dragons 076052
Cincinnati Grit 05b8d2
Los Angeles Ignition f58116
Toronto Road Runners 6324ba
San Diego Samurai 019dbc
Seattle Scarlet Raptors b81445
Philadelphia Typhoons 008fb2
Detroit Vibe 642b98
New Orleans Voodoo bf8f26
Las Vegas X Factor 465b77
Goat Factory c61921
Aztecs 52146d
OverPowered 6d7427
Dragoons 856ab0
Royals 980c20
Stargazers 8954ae
Huntsmen b7121c
Extinction 545965
Iron Phoenix 99464a
Kloud Nine 581c52
Anomaly b59a56
Goon Squad 3a3f49
False Idols 6757e3
Polar Opposites 1e417c
Empire f79218
Comets 7d286b
Doomsday cc1424
Apollo c89e39
Sentinels 059ee2
Kingsmen fc6e03
Blizzard 02c4ef
Longshots df0f23
Shinigami 5b159c
Tidal 536d8d
Fear c01533
Dark Side 4e1765
Dakunaitos 891e19
Rogue Warriors cac825
Trojans 0575b8
HiveMind f2b026
Panthers 2675bc
Pride d3a430
TITAN 9a711b
HYPERION 605ac5"""
COLORS = {n:'#'+v for n,v in (r.rsplit(' ',1) for r in PALETTE.splitlines())}

def clamp(x,a,b):
    return max(a,min(b,x))

def number(x):
    try:
        y=float(x)
        return y if math.isfinite(y) else None
    except (ValueError,TypeError):
        return None

def slug(name):
    return re.sub(r'[^a-z0-9]+','-',name.lower()).strip('-')

def uid(name):
    return slug(name)[:30]+'-'+hashlib.sha256(name.casefold().encode()).hexdigest()[:10]

def rate(stats,key):
    return (number(stats.get(key)) or 0)/max(1,number(stats.get('Games Played')) or 0)

def role(pos):
    pos=(pos or '').upper().split('/')[0]
    return 'QB' if pos=='QB' else 'OL' if pos in ('C','OL','LINE','T','DL','NT') else 'WR'

def traits(s,pos):
    """Inputs are rating evidence, not replacements for unknown league stats."""
    r=lambda k:rate(s,k)
    efficiency=(number(s.get('Completions')) or 0)/max(1,number(s.get('Attempts')) or 0)
    passing=r('Pass Yards')/80+r('Pass TDs')+efficiency*6-r('Pass INTs')*.48
    receiving=r('Rec Yards')/30+r('Rec TDs')*1.65+r('Receptions')*.37
    line=r('Blocks')/9+r('Pancakes')*.8+r('Sacks')*.35
    coverage=r('Tackles')*.52+r('INTs')*2.85+r('Sacks')*1.2
    speed=r('Rush Yards')/17+r('Rush TDs')+r('Rec Yards')/55+r('Receptions')*.15+r('Tackles')*.23
    skill={'QB':passing,'OL':line,'WR':receiving}[role(pos)]
    return skill,coverage,speed

def sample_weight(gp):
    # Each appearance unlocks at most one sixth of the 44 points above base.
    return clamp(gp/6,0,1)

def rate_cards(cards,season,archive):
    # Make a full six-game archive comparable to a full fourteen-game
    # archive. For live cards, use completed games to date, never projected
    # production for the remainder of the season.
    lengths={era:max([1]+[int(r['w'])+int(r['l']) for r in rows])
             for era,rows in archive['standings'].items()}
    played=Counter(t for g in season['games'] if valid(g) for t in (g['homeTeamId'],g['awayTeamId']))
    lengths['I']=max(6,max(played.values(),default=0))
    def evidence(c):
        per=c['raw']
        total=tuple(v*c['gp']/lengths[c['season']] for v in per)
        return total,per

    # Freeze the comparison pool to historical regular seasons. Low-volume
    # players still contribute to the distribution of season totals.
    pools=defaultdict(list)
    for c in cards.values():
        if c['season']!='I' and c['source']=='Regular season':
            pools[c['role']].append(evidence(c))
    ceilings={'WR':(19,16,10),'QB':(13,11,11),'OL':(10,15,4)}
    for c in cards.values():
        group=c['role']
        pool=pools[group]
        values=evidence(c)
        del c['raw']
        for i,k in enumerate(['skill','def','speed']):
            grade=0
            for j,weight in enumerate((.70,.30)):
                raw=values[j][i]
                if raw<=0:continue
                pct=sum((x[j][i]<raw)+.5*(x[j][i]==raw) for x in pool)/max(1,len(pool))
                grade+=weight*(.65*pct+.35*min(1,raw/ceilings[group][i]))
            c[k]=round(55+44*grade*sample_weight(c['gp']))
        c['ovr']=min(98,round(.72*c['skill']+.16*c['def']+.12*c['speed']))
        if group=='QB':
            yards=c['stats'].get('Pass Yards',0)
            volume=.7*yards/lengths[c['season']]+.3*yards/max(c['gp'],1)
            arm=55+clamp(volume/13,0,44)*sample_weight(c['gp'])
            c['power']=round(.65*c['skill']+.35*arm)

def catalog(season,archive,champions):
    teams={t['id']:dict(id=t['id'],name=t['name'],logo='/'+t['logo'].lstrip('/'),
                        color=t['colors']['primary'],trim=t['colors']['secondary'],current=True)
           for t in season['teams']}
    def team(name):
        if not name or name=='Free Agents':return None
        if name=='Pride / Rogue Warriors':name='Rogue Warriors'
        if name=='X-Factor':name='X Factor'
        if name=='Burger People':name='The Burger People'
        name=next((n for n in archive['logos'] if n.endswith(' '+name)),name)
        key=slug(name)
        if key not in teams:
            logo=archive['logos'].get(name,'').replace('https://officialgfa.com','')
            teams[key]=dict(id=key,name=name,logo=logo if logo.startswith('/assets/') else '',
                            color=COLORS.get(name,'#475168'),trim='#14192c',current=False)
        return key
    for rows in archive['standings'].values():
        for r in rows:team(r['team'])
    for name in archive['logos']:team(name)
    # Kreck's NGL uniform is available to Club without inventing a GFA
    # league record, a current roster, or a seven-player exhibition team.
    teams['philly-cheesesteaks']=dict(id='philly-cheesesteaks',name='Philly Cheesesteaks',
        logo='/club/art/philly.svg',color='#00564e',trim='#ffac32',current=False)
    cards={}
    evidence={}
    portraits={k.casefold():'/'+v for k,v in season.get('playerPortraits',{}).items()}
    for p in season['players']:
        if p.get('portrait'):
            for n in [p['name']]+p.get('aliases',[]):portraits[n.casefold()]='/'+p['portrait']
    def add(key,name,pos,tid,stats,era,num=None,source='Regular season'):
        gp=int(number(stats.get('Games Played')) or 0)
        if key in cards:
            old=cards[key]
            if tid and tid not in old['teams']:old['teams'].append(tid)
            if old['gp']>=gp or (old['gp'] and source!='Regular season'):
                if tid and not old['team']:old['team']=tid
                return
        fields={k:number(stats.get(k)) for k in CATEGORIES+('Pass INTs','Rush TDs')}
        # Use supplied inputs for game ratings without changing published box scores.
        evidence[key]={**fields,**{k:number(stats.get(k)) for k in ('Attempts','Completions','Pancakes','YAC')}}
        cards[key]=dict(id=key,name=name,season=era,pos=pos or 'FLEX',role=role(pos),team=tid,
                        teams=list(dict.fromkeys(cards.get(key,{}).get('teams',[])+([tid] if tid else []))),
                        num=num,photo=portraits.get(name.casefold()),gp=gp,
                        stats={k:int(v) for k,v in fields.items() if v is not None} if gp else {},
                        source=source if gp else 'Roster only',raw=traits(stats,pos))
    for p in season['players']:
        add('I:'+p['id'],p['name'],p.get('position'),p.get('teamId'),p.get('stats') or {},'I',p.get('number'))
    for era in '1234':
        def old(name,pos,tid,stats=None,source='Regular season'):
            name=name.strip()
            if era=='4' and name.casefold()=='resp' and tid=='toronto-road-runners':pos='OL'
            add(era+':'+uid(name),name,pos,tid,stats or {},era,source=source)
        for table in ['players','playoffs']:
            for p in archive[table].get(era,[]):
                old(p['Player Name'],p['POS'],team(p.get('Team')),p,'Playoffs' if table=='playoffs' else 'Regular season')
        for n,rows in archive['rosters'].get(era,{}).items():
            for r in rows:old(r['name'],r['pos'],team(n))
        if era=='4':
            for n,rows in archive['rosters4'].items():
                for name,pos in rows.items():old(name,pos,team(n))
        for champ in champions:
            if str(champ['season'])==era:
                for pos,name in champ['roster']:old(name,pos,team(champ['team']))
    rate_cards(cards,season,archive)
    for key,c in cards.items():
        c['ratings']=match_ratings(c,football(c),evidence[key])
    return teams,cards

def football(c):
    """Fixed Sevens grades. No game result feeds into the catalog."""
    h,v,d=c['skill'],c['speed'],c['def']
    line=c['role']=='OL'
    per=lambda k:(number(c.get('stats',{}).get(k)) or 0)/max(1,c.get('gp',0))
    iq=round(clamp(.54*c['ovr']+.32*h+.14*d+min(3,per('INTs')),45,100 if c['ovr']==100 else 99))
    return printed(c, {
        'Routes':.82*h+.18*iq+min(4,.5*per('Receptions'))-13*line,
        'Awareness':iq,
        'Pocket':.76*h+.24*iq-min(6,per('Pass INTs')),
        'Agility':.49*v+.36*h+.15*iq-4*line,
        'Jump':.44*d+.35*h+.21*v,
        'Strength':.52*h+.48*d+(4 if line else -4),
        'Rush':.68*d+.32*h+min(4,per('Sacks'))-(0 if line else 8)
    })

def styles(c):
    a=c['attributes']
    if c['role']=='OL':
        return ('Anchor' if a['Strength']>=c['speed'] else 'Puller',
                'Power rusher' if a['Strength']>c['speed']+5 else 'Speed rusher')
    if c['role']=='QB':off='Scrambler' if c['speed']>a['Pocket'] else 'Pocket passer'
    elif c['speed']>a['Routes']+1:off='Deep threat'
    elif a['Routes']>c['speed']+3:off='Route technician'
    elif a['Agility']>=a['Strength']+3:off='Slot receiver'
    else:off='Possession'
    return off,('Ball hawk' if c['def']>a['Awareness']+2 else
                'Shutdown corner' if c['speed']>=c['def'] else 'Coverage specialist')

def legends(cards):
    # Keep awards separate from regular editions, CPU rosters and starters.
    for player,edition,era,source,skill,speed,defense,arm in [
        ('Shaq','MVP','2','Back-to-back MVP • Archive 2 stats',96,96,89,96),
        ('Dootmean','All-Time','2','Career • Archives 1–4',95,93,99,None),
        ('MvP','Champion','4','Two-time champion • Archive 4 stats',99,84,93,97),
        ('Mai','Triple Crown','2','Led REC, YDS and TD • Archive 2',99,94,90,None),
        ('Gunslinger','Champion','1','Goat Factory • Archive 1 champion',97,87,84,99),
        ('Spxrks','2× Champion','3','Tidal × Road Runners • Archive 3 stats',96,99,87,None)]:
        base=cards[era+':'+uid(player)]
        tag='sparks' if player=='Spxrks' else player.lower()
        key='legend:'+tag
        special=dict(base,id=key,season='special',edition=edition,foil=tag,photo=None,
                     skill=skill,speed=speed,ovr=99,source=source,**{'def':defense})
        if arm:special['power']=arm
        if tag=='sparks':
            special.update(name='Sparks',teams=['tidal','toronto-road-runners'],brand='Tidal × Road Runners')
        if player=='Dootmean':
            history=[cards[n+':'+uid(player)] for n in '1234']
            special['gp']=sum(c['gp'] for c in history)
            special['stats']={k:sum(c['stats'][k] for c in history)
                              for k in base['stats'] if all(k in c['stats'] for c in history)}
        cards[key]=special

    # Commissioner editions do not change season rosters, stats or awards.
    for tag,name,team,edition,skill,speed,defense in [
            ('reaper','Death','apollo','Rookie of the Year',96,98,92),
            ('bullfrog','DongFrog','hexxed','PubSmasher',96,92,95)]:
        key='legend:'+tag
        cards[key]=dict(id=key,name=name,team=team,teams=[team],num=None,photo=None,
                        pos='WR',role='WR',season='special',edition=edition,foil=tag,
                        source='Sevens • '+edition,gp=0,stats={},ovr=99,skill=skill,speed=speed,
                        **{'def':defense})
    cards['legend:eclipse']=dict(cards['legend:mvp'],id='legend:eclipse',foil='eclipse',
        edition='2× Champion',brand='Shinigami × Road Runners',team='shinigami',
        teams=['shinigami','toronto-road-runners'],source='Two-time champion • Archive 4 stats',
        ovr=100,skill=100,speed=99,power=100,**{'def':99})
    # These are fixed game ratings, never inputs to league stats or CPU squads.
    # Keep the original edition IDs for cards already in inventories and auctions.
    events=[
        ('jbx','JBX','QB',96,96,98,92,97,'Halloween MVP'),
        ('dongfrog','DongFrog','WR',95,95,96,94,None,'Halloween'),
        ('eden-hh','Eden','WR',93,93,94,92,None,'Halloween'),
        ('flows','Flows','WR',94,95,95,93,None,'Halloween'),
        ('sushi','Sushi','OL',94,96,85,95,None,'Halloween'),
        ('deion','Deion','OL',93,94,84,94,None,'Halloween'),
        ('vishy','Vishy','OL',95,96,86,97,None,'Halloween'),
        ('icczz','Icczz','QB',96,96,98,91,97,'Turkey Bowl'),
        ('kenny','Kenny','FLEX',94,94,93,96,None,'Turkey Bowl'),
        ('death','Death','WR',95,95,95,97,None,'Turkey Bowl'),
        ('eden-tb','Eden','WR',94,94,96,93,None,'Turkey Bowl'),
        ('velcarus','Velcarus','OL',93,93,92,94,None,'Turkey Bowl'),
        ('rj','RJ','OL',95,98,84,95,None,'Turkey Bowl'),
        ('stach','Stach','OL',94,97,83,95,None,'Turkey Bowl'),
        ('quan','Quan','QB',94,94,96,94,95,'Minions Edition'),
        ('jipper','Jipper','QB',97,97,96,95,99,'IF Man • Jiffer')]
    for tag,name,pos,ovr,skill,speed,defense,power,edition in events:
        if edition in ('Halloween','Turkey Bowl'):
            trim=3 if tag in ('dongfrog','icczz') else 6
            ovr,skill,speed,defense=[v-trim for v in (ovr,skill,speed,defense)]
            if power:power-=trim
        key='event:'+tag
        if edition.startswith('Halloween'):
            team,brand,skin='samhain-syndicate','Samhain Syndicate','halloween'
        elif edition=='Turkey Bowl':
            team,brand,skin='no-feast-no-peace','No Feast No Peace','turkey'
        else:
            team,brand,skin=('mambas','Mambas',tag) if tag=='jipper' else ('rat-pack','Rat Pack',tag)
        source={'jbx':'Halloween tournament MVP','quan':'Alternate quarterback',
                'jipper':'Jiffer • IF Man','icczz':'Turkey Bowl champion • QB'}.get(tag,edition+' champion')
        cards[key]=dict(id=key,name=name,team=team,teams=[team],num=None,photo=None,brand=brand,
                        pos=pos,role=role(pos),season='special',edition=edition,
                        foil=tag if tag in ('jbx','kenny','icczz') else skin,source=source,
                        gp=0,stats={},ovr=ovr,skill=skill,speed=speed,**{'def':defense})
        if power:cards[key]['power']=power
    # Commissioner prints are standalone cards, never league records.
    for tag,name,pos,team,edition,brand,ovr,skill,speed,defense in [
        ('spot','Dootmean','WR','ghost','The Spot','Spot Bot',100,100,99,98),
        ('glitch','Jimmy Numbers','WR','spartans','Glitch 1.1','Spartans',90,91,100,82),
        ('chazz','Chazz','WR','apollo','Double Dash Demon','Apollo',92,94,100,88),
        ('world','ColeWorld','WR','pink-kangaroos','Never Miss a Pug','Epic Games Playtest',99,95,95,98),
        ('sandal','Deion Sandals','DL','ghost','Sandals','Sole Crusher',99,92,94,99),
        ('viking','Resp','OL','toronto-road-runners','Champion','Road Runners',97,99,89,98),
        ('creator','Icy','FLEX','apollo','Game Dev','Gridiron Creator',100,100,99,100),
        ('confidence','Broly','WR','alien','With Confidence','Limit Break',92,93,94,91),
        ('live','Onkey','OL','ghost','GFA Live','Broadcast Team',97,97,90,98),
        ('scrim','Matteh','QB','fang','Scrim Edition','Scrim Night',96,97,92,90),
        ('doom','Sebb','WR','mambas','One Week Peak','Dr Doom',95,96,93,95),
        ('bench','Icczz','RB','pink-kangaroos','Bench Player','Six Strong',96,97,94,94),
        ('yac','BonillaX','WR','doomsday','YAC God','Breakaway',99,97,97,84),
        ('banned','AK41','WR','mambas','Banned','Lockout',97,97,97,99)]:
        key='legend:'+tag
        cards[key]=dict(id=key,name=name,team=team,teams=[team],num=None,photo=None,
                        pos=pos,role=role(pos),season='special',
                        edition=edition,brand=brand,foil=tag,series='Sideline' if tag in ('scrim','doom','bench','yac') else 'Rift',source='Sevens • '+brand,
                        gp=0,stats={},ovr=ovr,skill=skill,speed=speed,**{'def':defense})
    # Pack-eligible signature editions. Grade boosts earned during a game
    # belong to that game alone. Fear's tribute has no team affiliation.
    for tag,name,pos,team,edition,brand,ovr,skill,speed,defense in (
        ('edenup','Eden','WR','mambas','Eden ’em up','Mambas',93,95,94,90),
        ('mr200','Eden','WR','mambas','Mr 200','Mambas',90,91,93,86),
        ('frames','Eden','WR','mambas','With Frames','Mambas',91,92,92,89),
        ('sealer','Seen','RB','shinigami','Game Sealer','Shinigami Champion',95,93,96,99),
        ('kreck','Kreck','RB','philly-cheesesteaks','NGL MVP Champion','Philly Cheesesteaks',96,98,97,93),
        ('tasmanian','DEVIL','WR','mambas','Tasmanian','Mambas',93,94,97,89),
        ('flavor','Resp','OL','hexxed','Flavortown','Hexxed',99,99,84,97),
        ('tech','Bloopy','WR','san-diego-samurai','Bloopy Tech','San Diego Samurai',96,98,97,93),
        ('next','Quan','WR','rat-pack','Thank You Next','Rat Pack',99,97,98,88),
        ('fear','Fear','FLEX',None,'In Memory','GFA',99,99,91,96),
        ('storm','ColeWorld','QB','pink-kangaroos','Captain America','Pink Kangaroos',93,94,95,91),
        ('jd11','MvP','WR','hexxed','JD11','Hexxed',92,93,95,88)):
        key='legend:'+tag
        series='Out of Position' if tag in ('storm','jd11') else 'Showtime'
        source={'fear':'In loving memory of Fear','sealer':'Shinigami champion',
                'kreck':'NGL MVP and champion'}.get(tag,series)
        cards[key]=dict(id=key,name=name,team=team,teams=[team] if team else [],
                        num={'kreck':1,'next':18,'jd11':11}.get(tag),photo=None,pos=pos,role=role(pos),
                        season='special',edition=edition,brand=brand,foil=tag,series=series,
                        source=source,gp=0,stats={},ovr=ovr,skill=skill,speed=speed,**{'def':defense})
    # Standalone, fixed event prints, excluded from normal pack pools.
    for key,name,tid,pos,num,edition,ovr,skill,speed,defense in (
        ('winter:csn','CSN','pink-kangaroos','WR',11,'Polar Express',97,98,97,93),
        ('winter:pulzy','Pulzy','fang','OL',None,'Icebreaker',96,97,85,98),
        ('winter:jett','Jett','the-burger-people','WR',None,'Whiteout',95,94,96,96),
        ('ranked:lunar','Lunar','pink-kangaroos','QB',None,'Diamond Cut',98,99,93,94)):
        drop=key.split(':')[0]
        cards[key]=dict(id=key,name=name,team=tid,teams=[tid],pos=pos,role=pos,season='special',
                        num=num,photo=None,drop=drop,edition=edition,ovr=ovr,skill=skill,speed=speed,
                        gp=0,stats={},source='Zero Below' if drop=='winter' else 'Ranked • Diamond',**{'def':defense})
    for c in cards.values():
        key=c['id']
        if key in POWERS:c['signature']=POWERS[key]['name']
        elif key in PRINTS:c['print']=PRINTS[key]
        c['rarity']=next(label for floor,label in ((100,'1 of 1'),(99,'Mythic'),(96,'Legendary'),
            (90,'Epic'),(80,'Rare'),(70,'Uncommon'),(0,'Common')) if c['ovr']>=floor)
        if c['ovr']==100 and key not in UNIQUE:raise ValueError('Missing unique edition')
        if key not in ('legend:chazz','legend:glitch'):c['speed']=min(99,c['speed'])
        if c['role']=='QB' and 'power' not in c:c['power']=c['skill']
        for field in ('skill','def','power'):
            if field in c:c[field]=min(c[field],100 if c['ovr']==100 else 99)
        c['attributes']=football(c)
        if c['season']=='special':
            # A print based on an archive card has its own skill and position.
            if key in PROFILES:c['specialty']=PROFILES[key][0]
            c['ratings']=match_ratings(c,c['attributes'])
        c['styles']=styles(c)

def squad(cards,preferred=(),randomize=False):
    """Choose seven, preserving both picks even if two QBs are selected."""
    ordered=sorted(cards,key=lambda c:-c['ovr'])
    if randomize:random.SystemRandom().shuffle(ordered)
    selected=list(preferred)
    for pos in ('QB','WR','OL'):
        count=(1 if pos=='QB' else 3)-sum(c['role']==pos for c in selected)
        for c in ordered:
            if count<=0 or len(selected)>=7:break
            if c['role']==pos and c not in selected:
                selected.append(c)
                count-=1
    selected.extend(c for c in ordered if c not in selected and len(selected)<7)
    return [c['id'] for c in selected[:7]]

def arrange(cards):
    rest=cards[:]
    qb=max(rest,key=lambda c:(c['role']=='QB',c['skill']))
    rest.remove(qb)
    rest.sort(key=lambda c:(c['role']=='OL',-c['speed']))
    return [qb]+rest

def showcases(cards,alltime):
    """Build previews and match lineups from the same seven unique players."""
    pool=sorted((c for c in cards.values() if c['season']=='I'),key=lambda c:-c['ovr'])
    output={}
    previews={
        'champions':['legend:kreck','legend:sealer','legend:edenup','legend:flavor'],
        'tribute':['legend:fear'],
        'breakout':['legend:mr200','legend:tasmanian','legend:tech'],
        'oop':['legend:storm','legend:jd11','legend:frames','legend:next'],
        'sideline':['legend:scrim','legend:doom','legend:bench','legend:yac'],
        'rift':['event:quan','legend:spot','legend:chazz','legend:glitch','legend:sandal','legend:viking','legend:live'],
        'dev':['legend:mvp','legend:creator','legend:confidence','legend:banned'],
        'world':['legend:shaq','legend:world'],
        'eclipse':['legend:eclipse','legend:reaper','legend:bullfrog'],
        'shaq':['legend:shaq','legend:mai','legend:dootmean'],
        'mvp':['legend:mvp','legend:mai','legend:dootmean'],
        'gunslinger':['legend:gunslinger','legend:sparks'],
        'jipper':['event:jipper','legend:sparks'],
        'jbx':['event:jbx','event:kenny'],
        'quan':['event:quan','event:kenny'],
        'halloween':[k for k,c in cards.items() if c['team']=='samhain-syndicate'],
        'turkey':[k for k,c in cards.items() if c['team']=='no-feast-no-peace']}
    for tag,stars in previews.items():
        output[tag]={}
        for tid,roster in alltime.items():
            selected=[cards[key] for key in stars]
            names={c['name'].casefold() for c in selected}
            # Fill with teammates first, including reserves if the regular
            # edition of a featured player would otherwise be on the field.
            options=[cards[k] for k in roster]+[c for c in pool if c['team']==tid]+pool
            for position in ('QB','WR','OL'):
                needed=(1 if position=='QB' else 3)-sum(c['role']==position for c in selected)
                for c in options:
                    if needed<=0 or len(selected)>=7:break
                    name=c['name'].casefold()
                    if c['role']==position and name not in names:
                        selected.append(c)
                        names.add(name)
                        needed-=1
            output[tag][tid]=[c['id'] for c in arrange(selected)]
    return output

def price(probability,edge=1.04):
    return round(clamp(1/(edge*probability),1.04,150),2)

def kickoff(game,weeks):
    for key in ('kickoff','kickoffAt','scheduledAt'):
        if game.get(key):
            dt=datetime.fromisoformat(game[key].replace('Z','+00:00'))
            if dt.tzinfo:return int(dt.timestamp())
    day=game.get('date') or weeks.get(game['week'])
    return int(datetime.fromisoformat(day[:10]).replace(tzinfo=EAST).timestamp()) if day else 0

def valid(g):
    return g['status']=='final' and g.get('resultType')!='awarded' and g.get('statsStatus')!='void' and all(number(g.get(s+'Score')) is not None for s in ('home','away'))

class League:
    def __init__(self,season,archive,champions):
        self.archive=archive
        self.champions=champions
        self.awards=archive.get('awards',[])
        self.teams,self.cards=catalog(season,archive,champions)
        self.season=season
        self.games={g['id']:g for g in season['games']}
        self.players={p['id']:p for p in season['players']}
        self.logs={(r['gameId'],r['playerId'],r['teamId']):r['stats'] for r in season['gameLogs']
                   if r.get('playerId') and valid(self.games[r['gameId']])}
        self.current=[t['id'] for t in season['teams']]
        self.weeks={w['number']:w['startsOn'] for w in season['schedule']['weeks']}
        self.alltime={}
        for tid,t in self.teams.items():
            candidates=[c for c in self.cards.values() if tid in c['teams']]
            t['eligible']=len(candidates)
            if candidates:
                selected=squad(candidates)
                if len(selected)<7:
                    selected=squad([c for c in self.cards.values() if 58<=c['ovr']<=70],
                                   [self.cards[k] for k in selected])
                self.alltime[tid]=selected
        legends(self.cards)
        self.showcases=showcases(self.cards,self.alltime)
        self.book={}
        self.build_lines()

    def build_lines(self):
        histories=defaultdict(list)
        allowed=defaultdict(list)
        production=defaultdict(list)
        logs=defaultdict(list)
        wins=Counter()
        for (gid,pid,tid),s in self.logs.items():
            logs[gid,tid].append(s)
            production[pid].append(s)
        for game in self.games.values():
            h,a=game['homeTeamId'],game['awayTeamId']
            if game.get('winnerTeamId') and not valid(game):
                wins[game['winnerTeamId']]+=1
            if not valid(game):continue
            hs,as_=game['homeScore'],game['awayScore']
            if hs!=as_:wins[h if hs>as_ else a]+=1
            for me,opp,pf,pa in ((h,a,hs,as_),(a,h,as_,hs)):
                histories[me].append((opp,pf,pa))
                for stat in CATEGORIES:
                    value=number(game.get('teamStats',{}).get(me,{}).get(stat))
                    if value is None:
                        rows=[number(s.get(stat)) for s in logs[game['id'],me]]
                        if rows and None not in rows:value=sum(rows)
                    if value is not None:allowed[opp,stat].append(value)
        base=mean([r[1] for hist in histories.values() for r in hist] or [35])
        attack=defaultdict(float)
        defense=defaultdict(float)
        for _ in range(6):
            # Shrink each side toward league average with three prior games.
            off={t:sum(clamp(pf-base+defense[o],-42,42) for o,pf,_ in histories[t])/(3+len(histories[t])) for t in self.current}
            defense={t:sum(clamp(base-pa+attack[o],-42,42) for o,_,pa in histories[t])/(3+len(histories[t])) for t in self.current}
            attack=off
        def score(t,o):return max(7,base+attack[t]-defense[o])
        residual=[pf-pa-score(t,o)+score(o,t) for t in self.current for o,pf,pa in histories[t]]
        sd=clamp(pstdev(residual or [0])*1.23,14,36)
        def chance(margin):return clamp(.5+.5*math.erf(margin/(sd*math.sqrt(2))),.035,.965)
        avgs={stat:mean([value for (_,k),values in allowed.items() if k==stat for value in values] or [1]) or 1 for stat in CATEGORIES}
        self.board=[]
        upcoming=[]
        def offer(event,label,kind,side,prob,line=0,player='',stat='',tid='',edge=1.04):
            key='|'.join([event,kind,side,player,stat])
            leg=dict(id=key,event=event,label=label,kind=kind,side=side,odds=price(prob,edge),
                     line=line,player=player,stat=stat,team=tid)
            self.book[key]=leg
            return leg
        for g in sorted(self.games.values(),key=lambda g:(g['week'],g['round'],g['id'])):
            if g['status']!='scheduled':continue
            h,a=g['homeTeamId'],g['awayTeamId']
            gid=g['id']
            pts=[score(h,a),score(a,h)]
            diff=pts[0]-pts[1]
            spread=math.floor(diff)+.5
            total=math.floor(sum(pts))+.5
            upcoming.append((h,a,chance(diff)))
            board=dict(id=gid,week=g['week'],home=h,away=a,lock=kickoff(g,self.weeks),
                       projection=[round(v,1) for v in pts],markets=[],props=[])
            self.board.append(board)
            for me,opp,k in [(h,a,1),(a,h,-1)]:
                name=self.teams[me]['name']
                board['markets'].append([
                    offer(gid,name+' wins','win',me,chance(k*diff)),
                    offer(gid,f'{name} {-k*spread:+g}','spread',me,chance(k*(diff-spread)),-k*spread),
                    offer(gid,('Over ' if k==1 else 'Under ')+str(total)+' points','total',
                          'over' if k==1 else 'under',chance(k*(sum(pts)-total)),total)])
                for pid,p in self.players.items():
                    if p.get('teamId')!=me:continue
                    for stat in CATEGORIES:
                        rows=[number(s.get(stat)) for s in production[pid]]
                        vals=[v for v in rows if v is not None]
                        if len(vals)<2 or len(vals)!=len(rows) or mean(vals)<(.45 if stat in ('INTs','Sacks','Rec TDs','Pass TDs') else 2):continue
                        d=allowed[opp,stat]
                        factor=clamp((sum(d)/avgs[stat]+4)/(len(d)+4),.68,1.32)
                        projection=mean(vals)*factor
                        line=math.floor(projection)+.5
                        sigma=max(.85,pstdev(vals),projection*.28)
                        prob=clamp(.5+.5*math.erf((projection-line)/sigma/math.sqrt(2)),.28,.72)
                        board['props'].append(dict(pid=pid,team=me,stat=stat,avg=round(mean(vals),1),n=len(vals),
                            adjustment=round((factor-1)*100),mean=round(projection,2),line=line,choices=[
                            offer(gid,f"{p['name']} · {side} {line} {stat}",'prop',side.lower(),pr,line,pid,stat,me)
                            for side,pr in (('Over',prob),('Under',1-prob))]))
        self.futures={}
        self.future_lock=int(datetime.fromisoformat(self.weeks[max(self.weeks)]).replace(tzinfo=EAST).timestamp())
        rng=random.Random(7)
        champs=Counter()
        for _ in range(1200):
            standings=wins.copy()
            for h,a,ph in upcoming:standings[h if rng.random()<ph else a]+=1
            alive=sorted(self.current,key=lambda t:standings[t]+rng.random(),reverse=True)[:8]
            while len(alive)>1:
                alive=[x if rng.random()<chance(score(x,y)-score(y,x)) else y for x,y in zip(alive[:len(alive)//2],reversed(alive))]
            champs[alive[0]]+=1
        markets={'Bowl':[(t,self.teams[t]['name'],champs[t]+1) for t in self.current],'MVP':[],'OPOTY':[],'DPOTY':[]}
        for p in self.players.values():
            s=p.get('stats') or {}
            gp=s.get('Games Played',0)
            if not gp or not p.get('teamId'):continue
            r=lambda k:rate(s,k)
            offense=max(0,r('Pass Yards')/45+4*r('Pass TDs')-1.5*r('Pass INTs')+r('Rush Yards')/15+5*r('Rush TDs')+
                        r('Rec Yards')/14+5*r('Rec TDs')+.6*r('Receptions')+.13*r('Blocks'))
            defense_value=r('Tackles')+4*r('Sacks')+8*r('INTs')
            for name,x in [('MVP',offense+.55*defense_value+wins[p['teamId']]),('OPOTY',offense),('DPOTY',defense_value)]:
                markets[name].append((p['id'],p['name'],((x+2)*min(1,gp/4))**4))
        for name,rows in markets.items():
            norm=sum(r[2] for r in rows) or 1
            self.futures[name]=[offer('future:'+name,label+' · '+name,'future',key,x/norm,edge=1.1)
                                for key,label,x in sorted(rows,key=lambda z:-z[2])]
        self.events={r['id']:r['lock'] for r in self.board}
        self.events.update({'future:'+k:self.future_lock for k in markets})

    def result(self,leg,outcomes):
        if leg['kind']=='future':
            won=outcomes.get(leg['event'])
            if not won:return 'open'
            if won=='void':return 'void'
            return 'won' if leg['side']==won else 'lost'
        g=self.games.get(leg['event'])
        if not g or g['status'] in ('canceled','cancelled','void') or g.get('statsStatus')=='void' or g.get('resultType')=='awarded':return 'void'
        if g['status']!='final':return 'open'
        if not valid(g):return 'void'
        if leg['kind']=='prop':
            s=self.logs.get((g['id'],leg['player'],leg['team']))
            value=number(s.get(leg['stat'])) if s else None
            if value is None:return 'void'
            diff=value-leg['line']
        elif leg['kind']=='total':diff=g['homeScore']+g['awayScore']-leg['line']
        else:diff=(g['homeScore']-g['awayScore'])*(1 if leg['side']==g['homeTeamId'] else -1)+leg['line']
        if leg['side']=='under':diff=-diff
        return 'won' if diff>0 else 'lost' if diff<0 else 'void'
