"""Free Sevens side competitions. No writes to the league, collections or economy."""
import secrets
import time
from collections import OrderedDict

from club_league import arrange, valid
from club_store import require
from sevens import Seven, sticks


LABEL = {'moment':'GFA Moments', 'gauntlet':'The Gauntlet', 'night':'After Dark',
         'yard':'Schoolyard Football', 'mayhem':'Superpower Mayhem', 'draft':'Draft Champions'}

# These are hypothetical late-game situations, using only real, non-void scorelines.
# Each one starts with the side selected by the player listed first.
STORIES = [
    ('i-r04-g03', 'fang', 'One more drive', 24, 52, 0),
    ('i-r07-g08', 'pink-kangaroos', 'Protect the lead', 15, 78, 1),
    ('i-r05-g01', 'mambas', 'Get into range', 12, 42, 0),
    ('i-r04-g07', 'old-timers', 'One point short', 9, 67, 0),
]
BOSS = ['legend:eclipse','legend:spot','legend:creator','legend:yac',
        'legend:sandal','legend:viking','legend:live']
MAYHEM = [
    ['event:quan','legend:spot','legend:chazz','legend:confidence',
     'legend:sandal','legend:viking','legend:live'],
    ['legend:shaq','legend:creator','legend:yac','legend:world',
     'legend:viking','legend:live','legend:sandal'],
    ['legend:eclipse','legend:doom','legend:glitch','legend:reaper',
     'legend:live','legend:sandal','legend:viking']
]
POSITIONS = ['QB','WR','WR','WR','OL','OL','OL']


def catalog(league):
    moments=[]
    for gid,home,title,seconds,x,attack in STORIES:
        game=league.games.get(gid)
        if not game or not valid(game):continue
        sides=['home','away']
        if game['awayTeamId']==home:sides.reverse()
        teams=[game[key+'TeamId'] for key in sides]
        if teams[0]!=home or any(k not in league.alltime for k in teams):continue
        score=[int(game[key+'Score']) for key in sides]
        moments.append(dict(id=gid,home=home,team=teams[1],title=title,score=score,
                            time=seconds,x=x,attack=attack,week=game['week']))
    foes=['nobles','spartans','fang','toronto-road-runners','shinigami']
    def rating(ids):
        return round(sum(league.cards[key]['ovr'] for key in ids)/7,1)
    ladder=sorted([dict(team=t,ovr=rating(league.alltime[t])) for t in foes if t in league.alltime],
                  key=lambda step:step['ovr'])
    ladder.append(dict(team='apollo',ovr=rating(BOSS),boss=True))
    pools={role:sorted(c['id'] for c in league.cards.values() if c['role']==role and
                       c['team'] and not c.get('drop') and c['ovr']>=78) for role in set(POSITIONS)}
    return dict(moments=moments,ladder=ladder,draft=pools,mayhem=MAYHEM,boss=BOSS)


def draft_roster(league,pools,seed,picks):
    """The client previews offers using the same bounded integer generator."""
    require(type(seed) is int and 0<seed<2**32 and isinstance(picks,list) and len(picks)==7,
            'Pick all seven players.')
    chosen=[]
    names=set()
    for role,index in zip(POSITIONS,picks):
        require(type(index) is int and 0<=index<3,'Choose one of the three offers.')
        available=[k for k in pools[role] if league.cards[k]['name'].lower() not in names]
        offers=[]
        for i in range(3):
            pool=[k for k in available if league.cards[k].get('foil')] if not i else available
            pool=pool or available
            require(pool,'Open a fresh draft.')
            seed=(seed*1664525+1013904223) % (2**32)
            key=pool[seed%len(pool)]
            offers.append(key)
            available=[k for k in available if league.cards[k]['name'].lower()!=league.cards[key]['name'].lower()]
        chosen.append(offers[index])
        names.add(league.cards[chosen[-1]]['name'].lower())
    return chosen


class Runs:
    """One-time continuation tickets for anonymous, no-stakes CPU runs."""
    def __init__(self):
        self.open=OrderedDict()

    def resume(self,key,mode):
        require(isinstance(key,str) and key in self.open,
                'Run expired or already played. Start a new run.',409)
        expiry,state=self.open[key]
        require(state['variant']==mode and expiry>time.monotonic(),
                'Run expired. Start a new run.',409)
        return state

    def advance(self,state):
        key=secrets.token_urlsafe(24)
        self.open[key]=(time.monotonic()+7200,dict(state,round=state['round']+1))
        while len(self.open)>512:self.open.popitem(last=False)
        return key


def launch(match,request,league,menu,runs):
    mode=request.get('variant')
    require(isinstance(mode,str) and mode in LABEL and not request.get('drill') and not request.get('showcase'))
    a,b=match.sides
    ticket=request.get('continuation')
    require(not ticket or mode in ('gauntlet','draft'))
    state=runs.resume(ticket,mode) if ticket else dict(variant=mode,round=0,home=a['team'])
    require(a['team']==state['home'],'Continue with the same uniform.')
    step=state['round']
    story=None

    def lineup(side,keys):
        require(len(keys)==7 and all(k in league.cards for k in keys),'The lineup changed. Try a new run.')
        side['players']=arrange([league.cards[k] for k in keys])

    if mode=='moment':
        story=next((s for s in menu['moments'] if s['id']==request.get('story')),None)
        require(story and a['team']==story['home'] and b['team']==story['team'],'Choose a current moment.')
    if mode=='mayhem':
        lineup_index=request.get('lineup',0)
        require(type(lineup_index) is int and 0<=lineup_index<len(MAYHEM))
        lineup(a,MAYHEM[lineup_index])
        lineup(b,MAYHEM[(lineup_index+1)%len(MAYHEM)])
    if mode in ('draft','gauntlet'):
        if mode=='draft':
            if not ticket:
                state['roster']=draft_roster(league,menu['draft'],request.get('seed'),request.get('picks'))
            lineup(a,state['roster'])
        rival=menu['ladder'][step]
        b['team']=rival['team']
        b['name']='The Final Seven' if rival.get('boss') else league.teams[b['team']]['name']
        lineup(b,BOSS if rival.get('boss') else league.alltime[b['team']])
    if mode=='night':
        a['neon'],b['neon']='cyan','pink'
    match.variant=mode
    match.challenge=(runs,state,len(menu['ladder']))
    match.engine=Schoolyard if mode=='yard' else Seven
    match.start()
    game=match.seven
    game.coach(request)
    game.period=game.time={'mayhem':18,'night':20,'yard':25}.get(mode,30)
    if mode=='moment':
        game.q=4
        game.score=story['score'][:]
        game.time=story['time']
        game.attack=story['attack']
        game.x=story['x']
        game.down,game.line=1,sticks(game.x)
        game.timeouts=[1,1]
        game.huddle()
        game.note=story['title']
    elif mode=='mayhem':
        for s,row in enumerate(game.abilities):
            for i,names in enumerate(row):
                for name in names:game.progress[s][i][name]=game.goal(s,i,name)
    elif mode=='night':
        game.timeouts=[1,1]
        game.note='After Dark • First to 21'
    if ticket:runs.open.pop(ticket)


def result(match,forfeit,refund):
    mode=match.variant
    runs,state,total=match.challenge
    won=match.winner==0 and forfeit is None and not refund
    step=state['round']+1
    title='Victory' if won else 'Defeat'
    detail=LABEL[mode]
    extra={'won':won,'variant':mode}
    if mode in ('draft','gauntlet'):
        detail+=f' • Round {step} of {total}'
        if won and step<total:
            extra['continuation']=runs.advance(state)
            title=f'Round {step} cleared'
        elif won:title='Draft champion' if mode=='draft' else 'Gauntlet cleared'
        else:title='Run over'
    elif won and mode=='night':
        detail+=' • Ultraviolet kit unlocked'
        extra['reward']='ultraviolet'
    elif mode=='moment':
        title='Moment complete' if won else 'Try again'
    if forfeit is not None or refund:title='Run ended'
    game=match.seven
    return [dict(type='end',mode='seven',demo=True,title=title,detail=detail,earned=0,
                 score=game.score,stats=game.stats,scoring=game.scoring,analytics=game.analytics,**extra)]


class Schoolyard(Seven):
    """Single end zone, a check line on the 40 and no special teams."""
    slots=4

    def kickoff(self,receiver,note):
        self.tempo=[False,False]
        self.attack=receiver
        self.x,self.line,self.down=40,60,1
        self.huddle()
        self.note='Schoolyard • Check at the 40'

    def set_lines(self):
        super().set_lines()
        self.o=self.o[:4]
        self.d=self.d[:4]
        self.origins=self.origins[:4]

    def can_minions(self):
        return False

    def conversion(self):
        self.two()

    def input(self,side,op,n=-1,data=None):
        if op in ('punt','meter','power','kick','onside'):return
        super().input(side,op,n,data)

    def kick(self,op,accuracy):
        # The CPU may call a fourth-down punt or try a late field goal.
        self.snap()

    def whistle(self,note,action,state=None):
        if action=='change':state=(state[0],40,1,60)
        if action in ('scrimmage','delay') and state[1]<40:
            state=(state[0],40,state[2],state[3])
        super().whistle(note,action,state)
