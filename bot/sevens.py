"""GFA Sevens. Authoritative simulation in yards, always facing the right end zone."""
import math
import random

from club_league import arrange, clamp

R=random.SystemRandom()
# Receiver offsets relative to the ball, with fixed sideline coordinates.
FORMATIONS={
    'Spread':[[-1,6],[-2,32],[-1,44]],
    'Trips':[[-1,6],[-2,11],[-1,16]],
    'Stack':[[-1,16],[-2,34],[-4,37]],
    'Pistol':[[-1,8],[-8,25],[-1,42]],
    'Bunch':[[-2,35],[-1,39],[-3,43]],
}
# Route vertices are relative to each receiver. Blitz calls and routes remain private.
PLAYS={
    'Slants':[[[5,0],[25,19]],[[4,0],[19,-14]],[[6,0],[25,-15]]],
    'Fly':[[[44,0]],[[40,-5]],[[45,0]]],
    'Mesh':[[[7,0],[9,35]],[[15,0],[14,-8]],[[5,0],[6,-35]]],
    'Flood':[[[12,0],[31,10]],[[8,0],[20,-17]],[[4,-4],[6,3]]],
    'Curl':[[[15,0],[10,4]],[[9,0],[6,3]],[[16,0],[12,-4]]],
    'Post':[[[14,0],[33,15]],[[11,-11],[23,-11]],[[8,0],[27,0]]],
    'Sweep':[[[14,0]],[[6,4],[18,3]],[[10,-5]]],
    'Draw':[[[12,0]],[[9,0]],[[12,0]]],
}
COVER=['Man','Shell','Blitz','Press']
QUARTER=45

def distance(a,b):
    return math.hypot(a[0]-b[0],a[1]-b[1])

def chase(p,q,v,dt):
    step=min(1,v*dt/max(.001,distance(p,q)))
    p[0]+=(q[0]-p[0])*step
    p[1]+=(q[1]-p[1])*step

def axis(v,limit):
    return clamp(v,-limit,limit) if type(v) in (int,float) and -1000<v<1000 else 0

def route(point,vertices,length):
    for q in vertices:
        d=distance(point,q)
        if length<d:
            p=point[:]
            chase(p,q,length,1)
            return p
        point=q
        length-=d
    return point[:]

# All clocks, charge counters, scores and block contests live on the match server.
GOALS={'Cannon':3,'Phantom':20,'High Point':2,'Surge':1}
ABILITY_OVR=96
BOOK=dict(version=4,forms=FORMATIONS,plays=PLAYS,cover=COVER,goals=GOALS,abilityOvr=ABILITY_OVR)

def abilities_for(card,slot):
    # The actual assignment matters for reserves and out-of-position starters.
    if card.get('ovr',0)<ABILITY_OVR:return ()
    if slot==0:return ('Cannon','Phantom')
    return ('High Point',) if slot<4 else ('Surge',)

def stats():
    return dict(plays=0,passYds=0,rushYds=0,completions=0,attempts=0,firsts=0,sacks=0,
                picks=0,td=0,fg=0,pat=0,two=0,returns=0,returnYds=0)

def pace(card):
    return 7.1+.105*(card['speed']-55)

def window(x):
    return round(max(12,47-(100-x)*.81))

class Seven:
    def __init__(self,sides,solo):
        self.cards=[arrange(s['players']) for s in sides]
        self.abilities=[[abilities_for(c,i) for i,c in enumerate(team)] for team in self.cards]
        self.solo=solo
        self.score=[0,0]
        self.yards=[0,0]
        self.stats=[stats(),stats()]
        self.progress=[[{} for _ in range(7)] for _ in sides]
        self.used=set()
        self.q=1
        self.time=QUARTER
        self.timeouts=[3,3]
        self.ot_drives=0
        self.start=0 if solo else R.randrange(2)
        self.drive=1
        self.paused=self.final=False
        self.scoring=[]
        self.revision=0
        self.kickoff(self.start,'Opening kickoff')

    def reset(self,stage,seconds):
        self.stage=stage
        self.play_clock=seconds
        self.t=0
        self.form=self.play=self.call=self.selected=self.runner=0
        self.sticks=[[0,0],[0,0]]
        self.custom={}
        self.scramble=self.returning=self.trying=False
        self.ball=self.boot=self.meter=None
        self.queued=self.ready=self.cut=self.aiming=False
        self.evade=self.dive=self.recover=self.runoff=0
        self.tackle=self.timeout_by=-1
        self.moves={}
        self.blocks={}
        self.triggered={}
        self.lane=1
        self.phantom_until=0
        self.launch=0

    def huddle(self,trying=False):
        self.reset('huddle',(75 if not self.attack else 22) if self.solo else 24)
        self.trying=trying
        self.form=R.randrange(5) if self.solo and self.attack else 0
        self.play=R.randrange(8) if self.solo and self.attack else 0
        self.call=R.randrange(4) if self.solo and not self.attack else 0
        self.ai_throw=R.uniform(1.15,2.48)
        self.set_lines()

    def kickoff(self,receiver,note):
        # The receiving team travels right, as it will throughout its drive.
        self.reset('kickoff',10)
        self.attack=receiver
        self.x,self.line,self.down=25,35,1
        self.note=note
        self.runner=max(range(1,4),key=lambda i:self.speed(i))
        self.o=[[15,25],[12,8],[5,25],[12,42],[26,13],[29,25],[26,37]]
        self.o[2],self.o[self.runner]=self.o[self.runner],[4,25]
        self.d=[[67,25],[65,5],[65,15],[65,21],[65,29],[65,35],[65,45]]
        self.returning=self.scramble=True

    def conversion(self):
        self.reset('try',14)
        self.x,self.line,self.down=85,100,1
        self.trying=True
        self.note='Extra point or go for two?'
        self.set_lines()
        self.o[0]=[78,25]  # A 33-yard kick.

    def two(self):
        self.x=98
        self.note='Two-point try'
        self.huddle(True)

    def progress_for(self,s,i,name):
        return self.progress[s][i].get(name,0)

    def charged(self,s,i,name):
        return (name in self.abilities[s][i] and not self.trying and not self.returning and (s,i,name) not in self.used and
                self.progress_for(s,i,name)>=GOALS[name])

    def earn(self,s,i,name,count=1):
        if self.trying or self.returning or name not in self.abilities[s][i]:return
        p=self.progress[s][i]
        p[name]=min(GOALS[name],p.get(name,0)+count)

    def activate(self,s,i,name):
        if not self.charged(s,i,name):return False
        self.used.add((s,i,name))
        self.triggered[s,i]=name
        return True

    def active(self,s,i):
        if self.stage!='live':return False
        name=self.triggered.get((s,i))
        if name=='Phantom':return self.t<self.phantom_until
        if name=='Surge':return self.engaged(i)
        return name in ('Cannon','High Point') and self.ball is not None

    @property
    def effects(self):
        return [name for (s,i),name in self.triggered.items() if self.active(s,i)]

    def marker(self,s,i):
        # Both teams see 0 none, 1 eligible, 2 ready, 3 active. Progress is private.
        names=self.abilities[s][i]
        if not names:return 0
        if self.active(s,i):return 3
        if (self.stage in ('huddle','live') and (s==self.attack)==(i<4)
                and any(self.charged(s,i,name) for name in names)):return 2
        return 1

    def power(self):
        qb=self.cards[self.attack][0]
        return qb.get('power',qb['skill'])

    def reach(self):
        return round(30+(self.power()-55)*.68)+(12 if self.charged(self.attack,0,'Cannon') else 0)

    def set_lines(self):
        x=self.x
        formation=list(FORMATIONS.values())[self.form]
        self.o=[[x-4,25]]+[[x+dx,y] for dx,y in formation]+[[x-1,y] for y in (20,25,30)]
        self.d=[[min(x+12,106),25]]+[[x+5,y] for _,y in formation]+[[x+1,y] for y in (20,25,30)]
        if self.play==6:
            self.o[2]=[x-4,27]
            self.d[2]=[x+6,23]
        self.origins=[p[:] for p in self.o]
        self.paths=[]
        for i,points in enumerate(list(PLAYS.values())[self.play],1):
            ox,oy=self.o[i]
            path=self.custom.get(i,[[ox+dx,oy+dy] for dx,dy in points])
            self.paths.append([[clamp(px,x-8,107),clamp(py,1,49)] for px,py in path])

    def speed(self,i):
        return pace(self.cards[self.attack][i])

    def path(self,i,t):
        return route(self.origins[i],self.paths[i-1],self.speed(i)*t)

    def can_timeout(self):
        return self.timeout_by<0 and ((self.stage=='huddle' and not self.trying)
                                    or (self.stage=='whistle' and self.runoff>0))

    def timeout(self,side):
        if not self.timeouts[side] or not self.can_timeout():return
        self.timeouts[side]-=1
        self.timeout_by=side
        self.runoff=0
        if self.stage=='huddle':
            self.play_clock=self.play_clock-self.t+12
            self.queued=self.ready=False
            self.meter=None
            self.t=0
        else:self.t=0

    def kick_input(self,op,n):
        # The caller has already checked possession and play state.
        if self.stage=='kickoff' and self.meter is None and op=='lane' and 0<=n<=2:self.lane=n
        elif self.stage=='try' and op=='two' and self.meter is None:self.two()
        elif op=='cancel' and self.stage!='kickoff':self.meter=None
        elif op=='meter' and self.meter is None:self.meter=round(self.t,3)
        elif op=='kick' and self.meter is not None:
            # Ignore client accuracy. Start on a post, sweep through center.
            offset=100*math.cos((self.t-self.meter)*2.65)
            self.meter=None
            if self.stage=='huddle':
                self.queued='kick'
                self.launch=offset
            else:self.kick('pat' if self.stage=='try' else 'kickoff',offset)

    def input(self,side,op,n=-1,data=None):
        data=data or {}
        atk=side==self.attack
        if self.final or side not in (0,1) or not isinstance(op,str):return
        self.revision+=1
        if op=='pause' and self.solo:
            self.paused=bool(n)
            self.sticks=[[0,0],[0,0]]
            self.aiming=False
            return
        if self.paused:return
        if op=='timeout':return self.timeout(side)
        if self.stage in ('try','kickoff'):
            if atk==(self.stage=='try'):self.kick_input(op,n)
            return
        if self.stage not in ('huddle','live'):return
        if op=='move':
            x,y=axis(data.get('x'),1),axis(data.get('y'),1)
            length=max(1,math.hypot(x,y))
            self.sticks[side]=[x/length,y/length]
        if not atk and op=='select' and 0<=n<7 and self.recover<=0:
            self.selected=n
        if self.stage=='huddle':
            if not atk:
                if op=='defend' and 0<=n<len(COVER):self.call=n
                if op=='ready':self.ready=True
            elif self.queued:return
            elif op in ('meter','cancel','kick'):
                if self.x>=57 and not self.trying:self.kick_input(op,n)
            elif self.meter is not None:return
            elif op in ('snap','punt'):
                if op=='punt' and (self.down!=4 or self.trying):return
                self.queued=op
            elif op=='form' and 0<=n<len(FORMATIONS):
                self.form=n
                self.custom.clear()
                self.set_lines()
            elif op=='play' and 0<=n<len(PLAYS):
                self.play=n
                self.custom.clear()
                self.set_lines()
            elif op=='route' and 1<=n<=3 and self.play<6:
                pts=data.get('points')
                if not isinstance(pts,list) or len(pts)>32:return
                path=[]
                for p in pts:
                    if not isinstance(p,list) or len(p)!=2:return
                    path.append([self.x+axis(p[0],50),axis(p[1],50)])
                if path:self.custom[n]=path
                else:self.custom.pop(n,None)
                self.set_lines()
            return
        if self.stage!='live':return
        if not atk:
            if op in ('spin','swim') and self.recover<=0:self.rush_move(self.selected,op)
            if op=='switch' and self.recover<=0:
                target=self.ball[3] if self.ball else self.o[self.runner]
                self.selected=min((i for i in range(7) if i!=self.selected),key=lambda i:distance(self.d[i],target))
            if op=='dive' and self.recover<=0 and not self.engaged(self.selected):
                self.tackle=self.selected
                self.dive=.34
                self.recover=1.05
            return
        if self.ball:return
        if self.runner or self.scramble:
            if op=='cut' and not self.cut:
                self.evade=.42
                self.cut=True
            return
        if op=='focus':self.aiming=bool(n)
        if op=='run':self.start_run()
        if op=='throw' and 1<=n<=3:self.throw(n)
        if op=='aim':
            px=clamp(axis(data.get('x'),110),self.x-5,108)
            py=clamp(axis(data.get('y'),50),0,50)
            self.throw(None,[px,py])

    def start_run(self):
        self.scramble=True
        self.aiming=False
        if not self.runner and self.activate(self.attack,0,'Phantom'):
            self.evade=.55
            self.phantom_until=self.t+.55

    def throw(self,i,point=None):
        qb=self.o[0][:]
        reach=self.reach()
        cannon=self.activate(self.attack,0,'Cannon')
        velocity=24+.4*(self.power()-55)+(6 if cannon else 0)
        def duration(p):return .13+distance(qb,p)/velocity
        if point is None:
            point=self.o[i]
            for _ in range(4):
                point=self.path(i,self.t+duration(point))
        target=qb[:]
        chase(target,point,reach,1)
        flight=duration(target)
        if i is None:i=min(range(1,4),key=lambda j:distance(self.path(j,self.t+flight),target))
        self.activate(self.attack,i,'High Point')
        self.ball=(i,self.t,qb,target,flight)
        if not self.trying:self.stats[self.attack]['attempts']+=1
        self.aiming=False
        self.note='Pass away'

    def snap(self):
        self.stage='live'
        self.t=0
        self.meter=None
        self.note='Live'
        self.timeout_by=-1
        if not self.trying:self.stats[self.attack]['plays']+=1
        if self.play>=6:
            if self.play==6:
                self.runner=2
                self.o[2]=[self.x-4,27]
            self.start_run()
            self.note='Sweep' if self.runner else 'QB draw'
        self.set_blocks()

    def kick(self,op,accuracy):
        self.stage='flight'
        self.t=0
        self.meter=None
        self.boot=op
        self.timeout_by=-1
        self.note={'kickoff':'Kickoff','pat':'Extra point','kick':'Field goal','punt':'Punt'}[op]
        if op=='kickoff':
            p=[65,25]
            q=[round(-2+abs(accuracy)*.20),clamp(9+16*self.lane+accuracy*.04,3,47)]
            flight=1.9
        else:
            if op!='pat':
                self.stats[self.attack]['plays']+=1
                self.time=max(0,self.time-(5 if op=='punt' else 3))
            p=[self.x-7,25]
            self.o[0]=p[:]
            if op=='punt':
                q=[self.x+R.randint(38,51),R.randint(8,42)]
                flight=1.55
            else:
                q=[110,25+accuracy*3.1/window(self.x)]
                flight=.78+(100-self.x)*.017
        self.ball=(0,0,p,q,flight)

    def flight(self,dt):
        _,_,_,q,flight=self.ball
        if self.boot=='kickoff':
            chase(self.o[self.runner],[max(1,q[0]),q[1]],self.speed(self.runner)*1.35,dt)
            for i,p in enumerate(self.d):
                chase(p,[q[0],q[1]+(i-3)*4],pace(self.cards[1-self.attack][i])*(.6 if not i else 1),dt)
        if self.t<flight:return
        s=self.attack
        if self.boot=='kickoff':
            if q[0]<=0:return self.whistle('Touchback • Own 25','scrimmage',(s,25,1,35))
            self.note='Kick return'
            self.o[self.runner]=q[:]
            self.stats[s]['returns']+=1
            self.return_start=q[0]
            self.stage='live'
            self.t=0
            self.ball=self.boot=None
            self.selected=min(range(7),key=lambda j:distance(self.d[j],q))
            return
        if self.boot=='punt':
            return self.end('Punt',turn=20 if q[0]>=100 else 100-q[0])
        made=abs(q[1]-25)<=3.10001
        if self.boot=='pat':return self.after_try(1 if made else 0,'Extra point' if made else 'PAT wide')
        if made:
            desc=f'{117-self.x} yd field goal'
            self.stats[s]['fg']+=1
            self.points(s,3,desc)
            self.whistle(desc+'  +3','kickoff')
        else:self.end('Kick wide',turn=max(20,100-self.x+7))

    def points(self,s,value,desc):
        self.score[s]+=value
        self.scoring.append(dict(side=s,q=self.q,line=desc,score=self.score[:]))

    def whistle(self,note,action,state=None):
        self.stage='whistle'
        self.t=0
        self.note=note
        self.ball=None
        self.aiming=False
        self.next=(action,state)
        self.timeout_by=-1

    def after_try(self,value,note):
        if value:
            self.points(self.attack,value,note)
            self.stats[self.attack]['pat' if value==1 else 'two']+=1
            note+=f'  +{value}'
        self.whistle(note,'kickoff')

    def end(self,note,spot=None,turn=None):
        if self.trying:
            if spot is not None and spot>=100:return self.after_try(2,'Two-point conversion')
            return self.after_try(0,'Two-point try stopped')
        s=self.attack
        row=self.stats[s]
        x,down,line=self.x,self.down+1,self.line
        if spot is not None:
            x=100 if spot>=100 else 0 if spot<=0 else round(clamp(spot,1,99))
            gain=x-(self.return_start if self.returning else self.x)
            name=self.cards[s][self.runner]['name']
            if self.returning:
                row['returnYds']+=gain
                desc=f'{gain} yd return • {name}'
                if 0<x<100:
                    return self.whistle(f'Return • Own {x}' if x<=50 else f'Return • Opp {100-x}',
                                        'scrimmage',(s,x,1,min(100,x+10)))
            else:
                self.yards[s]+=gain
                if self.runner and not self.scramble:
                    row['passYds']+=gain
                    desc=f"{gain} yd • {self.cards[s][0]['name']} → {name}"
                else:
                    row['rushYds']+=gain
                    desc=f'{gain} yd rush • {name}'
                    if not self.runner and self.scramble:self.earn(s,0,'Phantom',max(0,gain))
            if x>=100:
                self.points(s,6,desc)
                row['td']+=1
                # A walk-off score needs no conversion.
                walkoff=self.q==5 and self.ot_drives>=1 and self.score[s]>self.score[1-s]
                return self.whistle('Touchdown!  +6','final' if walkoff else 'try')
            if x<=0:
                self.points(1-s,2,'Safety')
                return self.whistle('Safety!  +2','kickoff')
            if note!='Out of bounds' and self.q<=4:self.runoff=min(2,self.time)
            note+=f'  {gain:+d} yd'
            if x>=line:
                row['firsts']+=1
                down=1
                line=min(100,x+10)
                note=f'First down  {gain:+d} yd'
        if turn is None and down>4:
            turn=100-x
            note='Turnover on downs'
        if turn is not None:
            self.runoff=0
            x=int(clamp(turn,1,99))
            return self.whistle(note,'change',(1-s,x,1,min(100,x+10)))
        self.whistle(note,'scrimmage',(s,x,down,line))

    def advance(self):
        action,state=self.next
        if action=='final':
            self.final=True
            return
        # Untimed conversion belongs to the scoring period, even at 0:00.
        if action=='try':return self.conversion()
        self.time=max(0,self.time-self.runoff)
        if self.q<=4 and self.time<=0:
            if self.q==4:
                if self.score[0]!=self.score[1]:
                    self.final=True
                    return
                self.q=5
                self.drive+=1
                self.timeouts=[2,2]
                return self.kickoff(R.randrange(2),'Overtime • First drive')
            self.q+=1
            self.time=QUARTER
            if self.q==3:
                self.timeouts=[3,3]
                self.drive+=1
                return self.kickoff(1-self.start,'Second half')
            self.note=f'Quarter {self.q}'
        if action in ('kickoff','change'):
            self.drive+=1
            if self.q==5:
                self.ot_drives+=1
                if self.ot_drives==1:
                    return self.kickoff(1-self.attack,'Overtime • Answering drive')
                if self.score[0]!=self.score[1]:
                    self.final=True
                    return
                self.note='Sudden death • Next score wins'
            if action=='kickoff':
                return self.kickoff(1-self.attack,'Sudden death' if self.q==5 else 'Kickoff')
        self.attack,self.x,self.down,self.line=state
        self.huddle()

    def tick(self,dt):
        if self.final or self.paused:return
        if self.aiming and self.solo and self.attack==0 and self.t<4:dt*=.48
        self.t+=dt
        if self.stage=='whistle':
            if self.t>=(2.45 if self.runoff else 1.65):self.advance()
            return
        if self.stage=='flight':return self.flight(dt)
        if self.stage=='kickoff':
            if self.t>=self.play_clock or self.solo and not self.attack and self.t>=1.9:
                if self.solo and not self.attack:self.lane=R.randrange(3)
                self.kick('kickoff',R.uniform(-66,66))
            return
        if self.stage=='try':
            if self.solo and self.attack and self.t>=1.65:
                deficit=self.score[0]-self.score[1]
                if deficit==2 or (self.q==4 and deficit in (5,10,13)):return self.two()
                self.kick('pat',R.uniform(-38,38))
            elif self.t>=self.play_clock:self.kick('pat',R.uniform(-50,50))
            return
        if self.stage=='huddle':
            if self.solo and self.attack:
                if self.t>self.play_clock or self.ready and self.t>.75:
                    diff=self.score[0]-self.score[1]
                    need_td=(self.q==5 and self.ot_drives==1 or self.q==4 and self.time<10) and diff>3
                    last=self.q in (2,4) and self.time<=4 or self.q==5 and self.ot_drives>0 and diff<3
                    if not self.trying and not need_td and self.x>=57 and (self.down==4 or last):
                        self.kick('kick',R.uniform(-32,32))
                    elif self.down==4 and self.x<57 and not need_td and self.q!=5:self.kick('punt',0)
                    else:self.snap()
            elif self.t>=self.play_clock or self.queued and (self.solo or self.ready or self.t>=4):
                if self.queued in ('kick','punt'):self.kick(self.queued,self.launch)
                else:self.snap()
            return
        self.live(dt)

    def set_blocks(self):
        # Assignments survive switches, steering and dives.
        self.blocks={}
        for i in range(4,7):self.assign(i,i)

    def assign(self,i,j):
        edge=clamp((self.cards[self.attack][j]['skill']-self.cards[1-self.attack][i]['def'])/44,-1,1)
        hold=R.uniform(2.02,2.79)+.69*edge
        if i<4:hold=R.uniform(1.87,2.5)+.42*edge
        if self.scramble:hold=.92+.38*edge+R.uniform(-.14,.18)
        if self.activate(1-self.attack,i,'Surge'):hold-=.52
        self.blocks[i]=dict(ol=j,edge=edge,release=max(.5 if self.scramble else 1.53,hold),
                            auto=R.uniform(.37,.94))

    def engaged(self,i):
        return (i in self.blocks and self.t<self.blocks[i]['release'] and not self.ball and
                not self.returning and (not self.runner or self.scramble))

    def rush_move(self,i,move):
        if not self.engaged(i) or i in self.moves:return
        b=self.blocks[i]
        # Swim early to beat the punch, spin after contact to turn the corner.
        timed=(.12<=self.t<=.65 if move=='swim' else .52<=self.t<=1.2)
        success=R.random()<clamp((.77 if timed else .25)-.38*b['edge'],.1,.95)
        change=(-.52 if move=='swim' else -.64) if success else .24
        floor=.45 if self.scramble else 1.43 if i>=4 else 1.75
        b['release']=max(floor,self.t+.18,b['release']+change)
        self.moves[i]=(move,self.t,success)

    def pressure(self,i,p,carrier,manual,dt):
        # A safety or corner cutting straight through the pocket gets chipped.
        if i<4 and not self.runner and not self.scramble and not self.ball and i not in self.blocks:
            nearest=min(range(4,7),key=lambda j:distance(p,self.o[j]))
            if p[0]<=self.x+3 and (distance(p,self.o[nearest])<3.8 or abs(p[1]-25)<6.5):
                self.assign(i,nearest)
        if not self.engaged(i):return False
        b=self.blocks[i]
        j=b['ol']
        bot=self.solo and self.attack==0 or self.selected!=i
        if bot and self.t>=b['auto'] and i not in self.moves:
            self.rush_move(i,'swim' if self.t<.59 else 'spin')
        if self.scramble and not self.runner and self.play<6:
            if abs(carrier[1]-25)>8 or carrier[0]>self.x+1:return False
        if self.scramble and self.play>=6:
            mark=[self.o[j][0]+1.15,self.o[j][1]]
        else:
            lane=25+(j-5)*5
            if manual:lane+=self.sticks[1-self.attack][1]*2.4
            shift=0
            if i in self.moves:
                kind,start,won=self.moves[i]
                if won:shift=(1 if j!=4 else -1)*(1.8 if kind=='spin' else 1.1)
            if i<4:
                lane=clamp(p[1],19,31)
                shift+=2
            mark=[self.x+.45-min(2.55,self.t*(1.26-.54*b['edge'])),lane+shift]
            if i<4:mark[0]+=1.4
            if manual and self.sticks[1-self.attack][0]>.2:
                mark[0]=p[0]+3
            if i==j:chase(self.o[j],[min(self.x-1,mark[0]-1.38),lane],5,dt)
        chase(p,mark,pace(self.cards[1-self.attack][i]),dt)
        return True

    def live(self,dt):
        if not self.trying and self.q<=4:self.time=max(0,self.time-dt)
        self.evade=max(0,self.evade-dt)
        self.dive=max(0,self.dive-dt)
        self.recover=max(0,self.recover-dt)
        off=self.cards[self.attack]
        defense=self.cards[1-self.attack]
        ai=self.solo and self.attack==1
        t=self.t
        carrier=self.o[self.runner]
        running=self.runner or self.scramble
        if not self.ball:
            dx,dy=self.sticks[self.attack]
            if running:
                if ai:
                    nearest=min(self.d,key=lambda p:distance(p,carrier))
                    dx,dy=.88,clamp((carrier[1]-nearest[1])*.28,-.63,.63) if 5<carrier[1]<45 else (25-carrier[1])*.025
                    if distance(nearest,carrier)<3 and not self.cut:
                        self.cut=True
                        self.evade=.32
                elif dx==dy==0:
                    if self.play==6 and t<.87:dx,dy=.67,.74
                    elif self.play==7 and t<.52:dx,dy=.91,-.41
                    else:dx=1
            elif dx==dy==0:
                dx=-.42 if t<.62 else 0
            speed=self.speed(self.runner)*(1.57 if self.t<self.phantom_until else 1.38 if self.evade else 1 if running else .72)
            carrier[0]=max(-9,carrier[0]+dx*dt*speed)
            carrier[1]+=dy*dt*speed
            if not running and carrier[0]>self.x:
                self.start_run()
                running=True
            if carrier[0]>=100 or not 0<carrier[1]<50:return self.end('Out of bounds',carrier[0])
        for i in range(1,4):
            if self.runner==i:continue
            p=self.o[i]
            if self.ball and i==self.ball[0]:
                target=self.ball[3]
                chase(p,target,self.speed(i)*1.04,dt)
            elif running:
                chase(p,[min(105,carrier[0]+4),clamp(carrier[1]+(i-2)*6,1,49)],self.speed(i),dt)
            else:self.o[i]=self.path(i,t)
        # Blockers turn upfield for the runner once the pocket breaks.
        for i in range(4,7):
            p=self.o[i]
            if running:
                if self.play>=6 and t<1.1:
                    chase(p,[self.x+4,25+(i-5)*5+(3 if i==5 else 0)],self.speed(i),dt)
                elif self.returning:
                    ahead=[q for q in self.d if q[0]>carrier[0]]
                    if ahead:
                        threat=min(ahead,key=lambda q:distance(p,q))
                        chase(p,[threat[0]-.8,threat[1]],self.speed(i),dt)
                elif not self.engaged(i):
                    chase(p,[carrier[0]+4,carrier[1]+(i-5)*4],self.speed(i),dt)
        for i,p in enumerate(self.d):
            sp=pace(defense[i])*.93+defense[i]['def']*.007
            mark=carrier
            vx,vy=self.sticks[1-self.attack]
            manual=(not self.solo or self.attack==1) and i==self.selected and (vx or vy)
            if self.pressure(i,p,carrier,manual,dt):continue
            if i==self.tackle and self.recover>0:
                if not self.dive:continue
                sp*=1.65
            elif manual:
                mark=[p[0]+vx*10,p[1]+vy*10]
            elif self.ball and (i<4 or distance(p,self.ball[3])<6):
                mark=self.ball[3]
                if self.t-self.ball[1]<.25:sp*=.33
            elif running:
                if p[0]<carrier[0]-2:sp*=1.035
                mark=[carrier[0]+clamp((p[0]-carrier[0])*.62,0,5),carrier[1]]
                if any(distance(p,b)<1.65 for b in self.o[4:]):sp*=.58
                if self.play==6 and i==3 and t<1:sp*=.55
            elif i>=4 or i==0 and self.call==2:
                mark=carrier
            elif i==0:
                nearest=min(self.o[1:4],key=lambda a:abs(a[1]-25))
                mark=[max(self.x+12,nearest[0]+3),nearest[1]*.55+11]
                sp*=.72
            elif self.call==1:
                zone=(i-1)*16+9
                target=min(self.o[1:4],key=lambda a:abs(a[1]-zone))
                mark=[max(self.x+8,target[0]+1),zone*.45+target[1]*.55]
            else:
                target=self.o[i]
                mark=[target[0]+(1 if self.call==3 else 2),target[1]]
                sp*=1.04 if self.call==3 and t<1.45 else .95
            chase(p,mark,sp,dt)
            p[0]=clamp(p[0],-9,108)
            p[1]=clamp(p[1],0,50)
            if not self.ball and distance(p,carrier)<(2.9 if self.dive and self.tackle==i else 1.55) and not self.evade:
                if not running:
                    if not self.trying:
                        self.stats[1-self.attack]['sacks']+=1
                        if i>=4:self.earn(1-self.attack,i,'Surge')
                    return self.end('Sack',carrier[0])
                return self.end('Tackled',carrier[0])
        if self.ball and t>=self.ball[1]+self.ball[4]:
            i,_,_,point,_=self.ball
            k=min(range(7),key=lambda j:distance(self.d[j],point))
            gap=distance(self.d[k],point)
            miss=distance(self.o[i],point)
            covered=gap<(2.7 if self.dive and k==self.tackle else 1.85)
            boosted='High Point' in self.effects
            edge=(defense[k]['def']-off[i]['skill'])*.005-(.13 if boosted else 0)
            if covered and (miss>(3.65 if boosted else 2.4) or R.random()<clamp(.14+edge,.05,.31)):
                if not self.trying:self.stats[1-self.attack]['picks']+=1
                return self.end('Intercepted!',turn=20 if point[0]>=100 else 100-point[0])
            if miss>1.26+off[i]['skill']*.018+boosted*1.18 or (covered and R.random()<clamp(.22+edge,.04,.43)):
                return self.end('Incomplete')
            self.runner=i
            self.ball=None
            if not self.trying:
                self.stats[self.attack]['completions']+=1
                self.earn(self.attack,0,'Cannon')
                self.earn(self.attack,i,'High Point')
            self.evade=.14
            self.note='Caught!'
            if point[0]>=100:return self.end('Touchdown',100)
        elif ai and not running and not self.ball and t>=self.ai_throw:
            if R.random()<.12:self.start_run()
            else:self.throw(max(range(1,4),key=lambda j:min(distance(p,self.o[j]) for p in self.d)+R.random()*1.4))
        if t>14 and not self.ball:self.end('Whistle',carrier[0])

    def view(self,side):
        ball=None
        if self.ball:
            _,start,p,q,duration=self.ball
            f=clamp((self.t-start)/duration,0,1)
            ball=[round(x+(y-x)*f,2) for x,y in zip(p,q)]+[round(4*f*(1-f),3)]
        def packed(arr):return [[round(x,2),round(y,2)] for x,y in arr]
        abilities=[]
        for i,names in enumerate(self.abilities[side]):
            for name in names:
                abilities.append([i,name,self.progress_for(side,i,name),(side,i,name) in self.used])
        markers=[[self.marker(s,i) for i in range(7)] for s in range(2)]
        moves={i:[m,round(self.t-t,2),won] for i,(m,t,won) in self.moves.items()
               if self.stage=='live' and self.t-t<.62}
        return dict(stage=self.stage,attack=self.attack,score=self.score,yards=self.yards,stats=self.stats,
            x=self.x,line=self.line,down=self.down,o=packed(self.o),d=packed(self.d),runner=self.runner,
            target=self.ball[0] if ball else None,ball=ball,land=self.ball[3] if ball else None,origin=self.ball[2] if ball else None,
            t=round(self.t,3),note=self.note,boot=self.boot,returning=self.returning,trying=self.trying,
            highlight=self.scoring[-1]['line'] if self.scoring and self.stage=='whistle' and self.note.startswith('Touchdown') else '',
            q=self.q,time=math.ceil(self.time),paused=self.paused,remaining=max(0,math.ceil(self.play_clock-self.t)),
            timeouts=self.timeouts,timeoutBy=self.timeout_by,canTimeout=self.can_timeout() and self.timeouts[side]>0,
            runoff=math.ceil(self.runoff),ot=self.ot_drives,reach=self.reach(),abilities=abilities,effects=self.effects,markers=markers,
            lane=self.lane,meter=self.meter,window=window(self.x),moves=moves,
            phantom=self.t<self.phantom_until and self.stage=='live',phase=round(clamp(self.t/self.ball[4],0,1),3) if self.stage=='flight' else 0,
            engaged=self.engaged(self.selected) and self.stage=='live',spent=self.selected in self.moves,
            call=self.call if side!=self.attack else None,form=self.form,ready=self.ready if side!=self.attack else self.queued,
            play=self.play if side==self.attack else None,evade=self.evade>0,cut=self.cut,
            selected=self.selected if side!=self.attack else None,dive=self.tackle if self.dive else -1,
            scramble=self.scramble,routes=self.paths if self.stage=='huddle' and self.attack==side and self.play<6 else [])
