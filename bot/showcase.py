"""Free, read-only exhibitions built from the same published player IDs as Club."""
from collections import Counter, defaultdict
from club_league import squad, arrange
from club_store import require
from pairs import PAIRS

SLOTS=('QB','WR','WR','WR','OL','OL','OL')
METRIC={'QB':'Pass Yards','WR':'Rec Yards','OL':'Sacks'}


def catalog(league):
    cards=league.cards
    seasons={era:[c for k,c in cards.items() if k.startswith(era+':')] for era in 'I1234'}
    current=seasons['I']
    groups=[]
    def add(key,group,name,desc,roster,lines=(),stars=()):
        if len(roster)!=7 or len(set(roster))!=7:return
        home=cards[roster[0]]['team']
        if home not in league.alltime:home=league.current[0]
        groups.append(dict(id=key,group=group,name=name,info=desc,home=home,
                           lineup=roster,lines=list(lines),stars=list(stars)))

    def seven(pool,featured=()):
        roster=squad(pool,featured)
        return [c['id'] for c in arrange([cards[k] for k in roster])] if roster else []

    weeks=defaultdict(lambda:defaultdict(Counter))
    records=defaultdict(dict)
    for (gid,pid,_),stats in league.logs.items():
        cid='I:'+pid
        if cid not in cards:continue
        week=league.games[gid]['week']
        metric=METRIC.get(cards[cid]['role'],'Tackles')
        value=stats.get(metric) or 0
        weeks[week][cid][metric]+=value
        if value>records[cid].get(metric,0):records[cid]=dict({metric:value},week=week)

    def leaders(table,record=False):
        lineup,lines=[],[]
        for pos in SLOTS:
            field=METRIC[pos]
            eligible=[c for c in current if c['role']==pos and c['id'] not in lineup]
            if not eligible:return [],[]
            leader=max(eligible,key=lambda c:(table.get(c['id'],{}).get(field,0),c['ovr']))
            cid=leader['id']
            lineup.append(cid)
            row=table.get(cid,{})
            if row.get(field):
                suffix=' · Week '+str(row['week']) if record else ''
                lines.append(leader['name']+' • '+str(row[field])+' '+field.lower()+suffix)
        return lineup,lines

    for week in sorted(weeks,reverse=True):
        lineup,lines=leaders(weeks[week])
        if lines:add('week-'+str(week),'Weekly','Team of the Week '+str(week),
                     'Season I leaders by passing yards, receiving yards and sacks. Updated as results come in. Ties go to higher OVR.',
                     lineup,lines)
    lineup,lines=leaders(records,True)
    if lines:add('records','Records','Record Breakers',
                 'The best single-game totals at each position in Season I so far.',lineup,lines)
    featured=['I:csn','I:lunar','I:mvp']
    if all(k in cards for k in featured):
        pool=sorted(current,key=lambda c:-c['ovr'])
        pair=lambda pos:[c['id'] for c in pool if c['role']==pos and c['id'] not in featured][:2]
        add('what-if','What If','What If','CSN at quarterback, Lunar at receiver and MvP in the trenches. Swap any two starters before kickoff.',
            featured[:2]+pair('WR')+featured[2:]+pair('OL'))
    # Exhibition rosters are fixed on the server. A demo can't be used to
    # swap unowned players into a coach's lineup or alter official results.
    combos={
        'thunder':('legend:storm','legend:chazz','legend:jd11','legend:frames'),
        'hexxed':('legend:mvp','legend:bullfrog','legend:mai','legend:tech'),
        'chip':('I:lunar','legend:bench','I:csn','legend:sparks'),
        'dna':('legend:gunslinger','legend:kreck','legend:sealer','legend:tasmanian')
    }
    for key,attack in combos.items():
        spec=PAIRS[key]
        stars=attack[:2] if key in ('thunder','hexxed') else attack[1:3]
        roster=[*attack,'legend:flavor','I:juice','I:pulzy']
        if all(k in cards for k in roster):
            add('pair-'+key,'Duos',spec['name'],spec['description'],roster,stars=stars)
    for qb,wr in [('lunar','csn'),('mvp','dong'),('gunslinger','juju'),('jipper','sebb')]:
        pair=[cards.get('I:'+k) for k in (qb,wr)]
        if not all(pair):continue
        team=pair[0]['team']
        pool=[c for c in current if team and c['team']==team]
        if len(pool)<7:pool=current
        add('duo-'+qb,'Duos',pair[0]['name']+' + '+pair[1]['name'],
            'Dynamic Duos • Take this connection into a free exhibition.',
            seven(pool,pair),stars=[c['id'] for c in pair])
    for era in '4321':
        pool=seasons[era]
        if len(pool)<7:continue
        add('flash-'+era,'Flashbacks','Season '+era+' Flashback',
            'An all-star seven from the Season '+era+' archive.',seven(pool))
        lookup={c['name'].casefold():c for c in pool}
        winners,lines=[],[]
        for entry in league.awards:
            if str(entry.get('season'))!=era:continue
            winner=lookup.get(str(entry.get('name','')).strip().casefold())
            if winner:
                if winner not in winners:winners.append(winner)
                lines.append(winner['name']+' • '+entry['label'])
        if winners:
            add('honors-'+era,'Honors','Season '+era+' Honors',
                'Archive award winners with teammates from the same season. Season I honors await the official vote.',
                seven(pool,winners[:7]),lines)
    return groups


def prepare(match,data,league,exhibitions):
    feature=next((item for item in exhibitions if item['id']==data['feature']),None)
    require(feature and match.demo,'Select a current exhibition.')
    slots=data.get('slots',feature['lineup'])
    require(isinstance(slots,list) and len(slots)==7 and all(isinstance(k,str) for k in slots)
            and (slots==feature['lineup'] or feature['id']=='what-if' and set(slots)==set(feature['lineup'])),
            'This lineup has changed. Refresh GFA Sevens.')
    match.feature=feature['name']
    match.sides[0].update(name=feature['name'],team=feature['home'],lockedSlots=True,
                          players=[dict(league.cards[k]) for k in slots])
