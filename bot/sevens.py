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
BOOK=dict(forms=FORMATIONS,plays=PLAYS,cover=COVER)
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

def stats():
    return dict(plays=0,passYds=0,rushYds=0,completions=0,attempts=0,firsts=0,sacks=0,picks=0,td=0)

class Seven:
    def __init__(self,sides,solo):
        self.cards=[arrange(s['players']) for s in sides]
        self.solo=solo
        self.score=[0,0]
        self.yards=[0,0]
        self.stats=[stats(),stats()]
        self.q=1
        self.time=QUARTER
        self.start=0 if solo else R.randrange(2)
        self.attack=self.start
        self.drive=1
        self.paused=self.final=False
        self.next=None
        self.scoring=[]
        self.revision=0
        self.note='Opening drive'
        self.x=25
        self.line=35
        self.down=1
        self.huddle()

    def huddle(self):
        self.stage='huddle'
        self.t=0
        self.form=R.randrange(5) if self.solo and self.attack else 0
        self.play=R.randrange(7) if self.solo and self.attack else 0
        self.call=R.randrange(4) if self.solo and not self.attack else 0
        self.selected=0
        self.custom={}
        self.sticks=[[0,0],[0,0]]
        self.runner=0
        self.scramble=False
        self.ball=None
        self.queued=self.ready=self.cut=self.aiming=False
        self.evade=self.dive=self.recover=self.launch=0
        self.tackle=-1
        self.timeout=(75 if not self.attack else 22) if self.solo else 24
        self.ai_throw=R.uniform(1.4,2.85)
        self.set_lines()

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
        return 6.6+.042*self.cards[self.attack][i]['speed']

    def path(self,i,t):
        return route(self.origins[i],self.paths[i-1],self.speed(i)*t)

    def input(self,side,op,n=-1,data=None):
        data=data or {}
        atk=side==self.attack
        if self.final:return
        self.revision+=1
        if op=='pause' and self.solo:
            self.paused=bool(n)
            self.sticks=[[0,0],[0,0]]
            self.aiming=False
            return
        if self.paused:return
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
            elif op in ('snap','punt','kick'):
                if op=='kick' and (self.x<57 or not -100<=n<=100):return
                if op=='punt' and self.down!=4:return
                self.queued=op
                self.launch=axis(n,100)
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
            if op=='switch' and self.recover<=0:
                target=self.ball[3] if self.ball else self.o[self.runner]
                self.selected=min((i for i in range(7) if i!=self.selected),key=lambda i:distance(self.d[i],target))
            if op=='dive' and self.recover<=0:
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
        if op=='run':self.scramble=True
        if op=='throw' and 1<=n<=3:self.throw(n)
        if op=='aim':
            px=clamp(axis(data.get('x'),110),self.x-5,108)
            py=clamp(axis(data.get('y'),50),0,50)
            self.throw(None,[px,py])

    def throw(self,i,point=None):
        qb=self.o[0][:]
        skill=self.cards[self.attack][0]['skill']
        velocity=24+skill*.105
        def duration(p):return .22+distance(qb,p)/velocity
        if point is None:
            point=self.o[i]
            for _ in range(3):
                point=self.path(i,self.t+duration(point))
        reach=26+.23*skill
        target=qb[:]
        chase(target,point,reach,1)
        flight=duration(target)
        if i is None:i=min(range(1,4),key=lambda j:distance(self.path(j,self.t+flight),target))
        self.ball=(i,self.t,qb,target,flight)
        self.stats[self.attack]['attempts']+=1
        self.aiming=False
        self.note='Pass away'

    def snap(self):
        self.stage='live'
        self.t=0
        self.note='Live'
        self.stats[self.attack]['plays']+=1
        if self.play>=6:
            self.scramble=True
            if self.play==6:
                self.runner=2
                self.o[2]=[self.x-4,27]
            self.note='Sweep' if self.runner else 'QB draw'

    def kick(self,op,accuracy):
        self.time=max(0,self.time-5)
        self.stats[self.attack]['plays']+=1
        if op=='punt':
            spot=self.x+R.randint(38,51)
            self.end('Punt',turn=20 if spot>=100 else 100-spot)
        elif abs(accuracy)<=max(11,44-(100-self.x)*.72):
            self.score[self.attack]+=3
            self.end(f'{117-self.x} yd field goal',turn=25)
        else:self.end('Kick wide',turn=max(20,100-self.x+7))

    def end(self,note,spot=None,turn=None):
        self.stage='whistle'
        self.t=0
        self.note=note
        self.ball=None
        self.aiming=False
        self.time=max(0,self.time-2)
        x=self.x
        down=self.down+1
        line=self.line
        attack=self.attack
        if spot is not None:
            x=round(clamp(spot,0,100))
            gain=x-self.x
            self.yards[attack]+=gain
            row=self.stats[attack]
            row['passYds' if self.runner and not self.scramble else 'rushYds']+=gain
            if x>=100:
                self.score[attack]+=7
                row['td']+=1
                self.note='Touchdown!  +7'
                turn=25
            elif x<=0:
                self.score[1-attack]+=2
                self.note='Safety!  +2'
                turn=35
            else:
                self.note+=f'  {gain:+d} yd'
                if x>=line:
                    row['firsts']+=1
                    down=1
                    line=min(100,x+10)
                    self.note='First down  '+f'{gain:+d} yd'
        if self.note.startswith(('Touchdown','Safety')) or self.note.endswith('field goal'):
            scorer=attack
            desc=self.note
            if x>=100:
                name=self.cards[attack][self.runner]['name']
                if self.runner and not self.scramble:
                    desc=f"{gain} yd • {self.cards[attack][0]['name']} → {name}"
                else:desc=f"{gain} yd rush • {name}"
            elif x<=0:scorer=1-attack
            self.scoring.append(dict(side=scorer,q=self.q,line=desc,score=self.score[:]))
        if turn is None and down>4:
            turn=100-x
            self.note='Turnover on downs'
        if self.time<=0 and self.q==2:
            attack=self.start
            turn=25
        if turn is not None:
            attack=1-attack
            x=int(clamp(turn,1,99))
            down,line=1,min(100,x+10)
            self.drive+=1
        self.next=(attack,x,down,line)

    def tick(self,dt):
        if self.final or self.paused:return
        if self.aiming and self.solo and self.attack==0 and self.t<4:dt*=.48
        self.t+=dt
        if self.stage=='whistle':
            if self.t>=1.65:
                if self.time<=0:
                    if self.q==4:
                        self.final=True
                        return
                    self.q+=1
                    self.time=QUARTER
                    self.note='Second half' if self.q==3 else f'Quarter {self.q}'
                self.attack,self.x,self.down,self.line=self.next
                self.huddle()
            return
        if self.stage=='huddle':
            if self.solo and self.attack:
                if self.t>self.timeout or self.ready and self.t>.75:
                    if self.down==4 and self.x<68:
                        self.kick('kick' if self.x>=57 else 'punt',R.uniform(-22,22))
                    else:self.snap()
            elif self.t>=self.timeout or self.queued and (self.solo or self.ready or self.t>=4):
                if self.queued in ('kick','punt'):self.kick(self.queued,self.launch)
                else:self.snap()
            return
        self.live(dt)

    def live(self,dt):
        self.time=max(0,self.time-dt)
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
            speed=self.speed(self.runner)*(1.38 if self.evade else 1 if running else .72)
            carrier[0]=max(-9,carrier[0]+dx*dt*speed)
            carrier[1]+=dy*dt*speed
            if self.runner==0 and carrier[0]>self.x:self.scramble=True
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
        # Blockers engage their counterpart, then peel away on a scramble.
        for i in range(4,7):
            p=self.o[i]
            defender=self.d[i]
            if running:
                if self.play>=6 and t<1.1:
                    chase(p,[self.x+4,25+(i-5)*5+(3 if i==5 else 0)],7,dt)
                else:chase(p,[carrier[0]+4,carrier[1]+(i-5)*4],7,dt)
            else:
                chase(p,[max(self.x-3,defender[0]-.95),defender[1]],4,dt)
        for i,p in enumerate(self.d):
            sp=6.4+defense[i]['speed']*.031+defense[i]['def']*.009
            mark=carrier
            manual=False
            if not self.solo or self.attack==1:
                vx,vy=self.sticks[1-self.attack]
                manual=i==self.selected and (vx or vy)
            seal=(running and i>=4 and self.play>=6 and
                  t<clamp(.98+(off[i]['skill']-defense[i]['def'])*.01,.5,1.4))
            if i==self.tackle and self.recover>0:
                if not self.dive:continue
                sp*=1.85
            elif manual:
                mark=[p[0]+vx*10,p[1]+vy*10]
                sp*=1.12
                if i>=4 and not running and t<2.5 and distance(p,self.o[i])<2.1 and vx<-.55:
                    sp*=.2
            elif seal:
                mark=[self.o[i][0]+1.1,self.o[i][1]]
            elif self.ball and (i<4 or distance(p,self.ball[3])<6):
                mark=self.ball[3]
                if self.t-self.ball[1]<.25:sp*=.33
            elif running:
                if p[0]<carrier[0]-2:sp*=1.035
                mark=[carrier[0]+clamp((p[0]-carrier[0])*.62,0,5),carrier[1]]
                if any(distance(p,b)<1.65 for b in self.o[4:]):sp*=.58
                if self.play==6 and i==3 and t<1:sp*=.55
            elif i>=4 or i==0 and self.call==2:
                if i>=4:
                    hold=2.75+(off[i]['skill']-defense[i]['def'])*.017+(i!=5)*.45
                    if distance(p,self.o[i])<2.2 and t<hold:sp*=.10
                else:sp*=.66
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
            if (not seal or manual or self.tackle==i) and not self.ball and distance(p,carrier)<(2.9 if self.dive and self.tackle==i else 1.55) and not self.evade:
                if not running:
                    self.stats[1-self.attack]['sacks']+=1
                    return self.end('Sack',carrier[0])
                return self.end('Tackled',carrier[0])
        if self.ball and t>=self.ball[1]+self.ball[4]:
            i,_,_,point,_=self.ball
            k=min(range(7),key=lambda j:distance(self.d[j],point))
            gap=distance(self.d[k],point)
            miss=distance(self.o[i],point)
            covered=gap<(2.7 if self.dive and k==self.tackle else 1.85)
            edge=(defense[k]['def']-off[i]['skill'])*.003
            if covered and (miss>2.4 or R.random()<clamp(.14+edge,.05,.31)):
                self.stats[1-self.attack]['picks']+=1
                return self.end('Intercepted!',turn=20 if point[0]>=100 else 100-point[0])
            if miss>1.7+off[i]['skill']*.012 or (covered and R.random()<.22):
                return self.end('Incomplete')
            self.runner=i
            self.ball=None
            self.stats[self.attack]['completions']+=1
            self.evade=.14
            self.note='Caught!'
            if point[0]>=100:return self.end('Touchdown',100)
        elif ai and not running and not self.ball and t>=self.ai_throw:
            if R.random()<.12:self.scramble=True
            else:self.throw(max(range(1,4),key=lambda j:min(distance(p,self.o[j]) for p in self.d)+R.random()*1.4))
        if t>14:self.end('Whistle',carrier[0])

    def view(self,side):
        ball=None
        if self.ball and self.stage=='live':
            _,start,p,q,duration=self.ball
            f=clamp((self.t-start)/duration,0,1)
            ball=[round(x+(y-x)*f,2) for x,y in zip(p,q)]+[round(4*f*(1-f),2)]
        def packed(arr):return [[round(x,2),round(y,2)] for x,y in arr]
        return dict(stage=self.stage,attack=self.attack,score=self.score,yards=self.yards,stats=self.stats,
            x=self.x,line=self.line,down=self.down,o=packed(self.o),d=packed(self.d),runner=self.runner,
            ball=ball,land=self.ball[3] if ball else None,t=round(self.t,2),note=self.note,
            highlight=self.scoring[-1]['line'] if self.scoring and self.stage=='whistle' and self.note.startswith('Touchdown') else '',
            q=self.q,time=math.ceil(self.time),paused=self.paused,remaining=math.ceil(self.timeout-self.t),
            call=self.call if side!=self.attack else None,form=self.form,ready=self.ready if side!=self.attack else self.queued,
            play=self.play if side==self.attack else None,evade=self.evade>0,cut=self.cut,
            selected=self.selected if side!=self.attack else None,dive=self.tackle if self.dive else -1,
            scramble=self.scramble,routes=self.paths if self.stage=='huddle' and self.attack==side and self.play<6 else [])
