"""Authoritative short-field football, live races and timing games."""
import asyncio
import json
import math
import random
import secrets
from contextlib import suppress
import time
from datetime import datetime
from aiohttp import web, WSMsgType

from club_league import arrange, clamp, EAST
from club_store import member, move, now, one, require, get_lineup, Problem, mint

R=random.SystemRandom()
WORDS="blitz block break catch chain chase coach drive field first flame guard hands heave juke line pass play punt read route sack score snap speed spike squad throw tight touch win yard zone".split()
CODES='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
MODES=('seven','dash','kick','read')


def distance(a,b):
    return math.hypot(a[0]-b[0],a[1]-b[1])


def chase(p,target,speed,dt):
    step=min(1,speed*dt/max(.01,distance(p,target)))
    p[0]+=(target[0]-p[0])*step
    p[1]+=(target[1]-p[1])*step


class Seven:
    """Two alternating possessions apiece. Yardage is always measured downfield."""
    def __init__(self,sides,solo):
        self.cards=[arrange(s['players']) for s in sides]
        self.solo=solo
        self.score=[0,0]
        self.yards=[0,0]
        self.drive=0
        self.start=R.randrange(2)
        self.final=False
        self.reset(True,'Opening possession')

    def reset(self,fresh,note):
        self.attack=(self.start+self.drive)%2
        if fresh:
            self.x=35
            self.line=50
            self.down=1
            self.plays=0
        self.stage='huddle'
        self.queued=False
        self.t=0
        self.scramble=False
        self.note=note
        self.call=R.randrange(3) if self.solo and self.attack==0 else 0
        self.play=R.randrange(3) if self.solo and self.attack==1 else 0
        self.steer=0
        self.ball=None
        self.runner=0
        self.evade=0
        self.cut=False
        self.o=[[self.x-4,25]]+[[self.x-1,y] for y in (7,25,43)]+[[self.x-1,y] for y in (20,25,30)]
        self.d=[[self.x+14,25]]+[[self.x+5,y] for y in (8,25,42)]+[[self.x+1,y] for y in (20,25,30)]
        self.ai_throw=R.uniform(1.15,2.65)

    def path(self,i,t):
        pattern=(((7,7),(25,35),(43,43)),((7,32),(25,6),(43,20)),((7,17),(25,25),(43,33)))
        start,end=pattern[self.play][i-1]
        transition=clamp((t-(1.3 if self.play==2 else .68))/2.8,0,1)
        speed=6.15+self.cards[self.attack][i]['speed']*.04
        depth=speed*t*(.79 if self.play==1 else 1)
        return [min(104,self.x-1+depth),start+(end-start)*transition]

    def input(self,side,op,n):
        if self.final:return
        if self.stage=='huddle':
            if side!=self.attack and op=='defend' and n in (0,1,2):self.call=n
            if side==self.attack:
                if op=='play' and n in (0,1,2):self.play=n
                if op=='snap':
                    if self.t>=.6:self.snap()
                    else:self.queued=True
        elif self.stage=='live' and side==self.attack:
            if op=='throw' and n in (1,2,3) and not self.runner and not self.ball:self.throw(n)
            if op=='move' and n in (-1,0,1):self.steer=n
            if op=='run' and not self.ball:
                self.scramble=True
            if op=='cut' and not self.cut and (self.runner or self.scramble):
                self.evade=.43
                self.cut=True

    def snap(self):
        self.stage='live'
        self.t=0
        self.scramble=False
        self.note=''

    def throw(self,target):
        if self.scramble and self.o[0][0]>self.x:return
        qb=self.cards[self.attack][0]
        start=self.o[0][:]
        flight=.27+distance(start,self.o[target])/(31+qb['skill']*.21)
        point=self.path(target,self.t+flight)
        err=(104-qb['skill'])*.041
        point[1]+=R.uniform(-err,err)
        self.ball=(target,self.t,flight,start,point)

    def end(self,msg,spot=None,turn=False):
        if spot is None:spot=self.x
        spot=round(spot)
        gain=clamp(spot,0,100)-self.x
        self.yards[self.attack]+=gain
        self.plays+=1
        if spot>=100:
            msg='Touchdown!  +7'
            self.score[self.attack]+=7
            turn=True
        elif spot<=0:
            msg='Safety!  +2'
            self.score[1-self.attack]+=2
            turn=True
        elif not turn:
            msg+=f'  {gain:+d} yd'
            if spot>=self.line:
                self.down=1
                self.line=min(100,spot+15)
                msg+='  ·  First down'
            else:self.down+=1
            self.x=spot
            if self.down>4 or self.plays>=10:
                turn=True
                msg+='  ·  Change of possession'
        if turn:self.drive+=1
        self.stage='whistle'
        self.t=0
        self.change=turn
        self.note=msg
        if self.drive>=4:self.final=True

    def tick(self,dt):
        if self.final:return
        self.t+=dt
        t=self.t
        if self.stage=='whistle':
            if t>=1.45:self.reset(self.change,self.note)
            return
        ai=self.solo and self.attack==1
        if self.stage=='huddle':
            if t>=(3 if ai else .6 if self.queued else 7):self.snap()
            return
        off,defense=self.cards[self.attack],self.cards[1-self.attack]
        run=self.runner or self.scramble
        self.evade=max(0,self.evade-dt)
        if not run:
            self.o[0][0]=self.x-4-min(1.6,t)
            self.o[0][1]=clamp(self.o[0][1]+self.steer*5*dt,13,37)
        for i in range(1,4):
            if self.runner!=i:self.o[i]=self.path(i,t)
        carrier=self.o[self.runner]
        if run and not self.ball:
            if ai:
                near=min(self.d,key=lambda d:distance(carrier,d))
                self.steer=(1 if near[1]<carrier[1] else -1) if abs(near[1]-carrier[1])<4 else 0
                if distance(carrier,near)<3 and not self.cut:self.input(1,'cut',0)
            speed=(6.7+off[self.runner]['speed']*.04)*(1.31 if self.evade else 1)
            carrier[0]+=speed*dt*(.83 if self.steer else 1)
            carrier[1]+=self.steer*speed*dt*(1.1 if self.evade else .74)
            if carrier[0]>=100:return self.end('Touchdown',100)
            if carrier[1]<=0 or carrier[1]>=50:return self.end('Out of bounds',carrier[0])
        for i,p in enumerate(self.d):
            speed=5.9+defense[i]['def']*.037
            if run and not self.ball:
                target=[carrier[0]+min(2.7,distance(p,carrier)*.23),carrier[1]]
                speed+=.7
            elif i>=4:
                blocker=self.o[i]
                delay=1.65+(off[i]['skill']-defense[i]['def'])*.024+abs(5-i)*.27
                if self.call==2:delay-=.8
                if t<delay:
                    target=[self.x-.7,blocker[1]]
                    blocker[0]=self.x-1.8
                else:target=self.o[0]
            elif i==0:
                target=self.o[0] if self.call==2 else [min(103,self.x+13+t*4.5),25]
                if self.ball and self.call!=2:target=self.ball[-1]
            elif self.call==1 and not self.ball:
                target=[min(102,self.x+9+4*t),self.o[i][1]*.43+(i*18-11)*.57]
            else:
                target=self.o[i]
                if self.ball and self.ball[0]==i:target=self.ball[-1]
                elif self.call==0:speed+=.24
            chase(p,target,speed,dt)
            if not self.ball and distance(p,carrier)<1.6 and self.evade<=0:
                return self.end('Tackled' if run else 'Sack',carrier[0])
        if self.ball:
            i,start,flight,_,point=self.ball
            if t>=start+flight:
                self.ball=None
                gap=min(distance(p,point) for p in self.d)
                advantage=(off[i]['skill']+off[0]['skill']-defense[i]['def']*2)*.0019
                roll=R.random()
                if gap<2.4 and roll<clamp(.28-gap*.09-advantage,.04,.34):
                    return self.end('Intercepted!',turn=True)
                if roll>clamp(.59+gap*.12+advantage,.37,.99) or distance(self.o[i],point)>2.4:
                    return self.end('Incomplete')
                self.runner=i
                self.evade=.23
                self.note='Caught!'
                if point[0]>=100:return self.end('Touchdown',100)
        elif ai and not run and t>=self.ai_throw:
            if R.random()<.14:self.scramble=True
            else:self.throw(max(range(1,4),key=lambda j:min(distance(p,self.o[j]) for p in self.d)+R.random()))
        if t>14:return self.end('Whistle',carrier[0])

    def view(self,side):
        ball=None
        if self.ball and self.stage=='live':
            _,start,flight,p,q=self.ball
            f=clamp((self.t-start)/flight,0,1)
            ball=[round(x+(y-x)*f,2) for x,y in zip(p,q)]+[round(4*f*(1-f),2)]
        packed=lambda arr:[[round(x,2),round(y,2)] for x,y in arr]
        return dict(stage=self.stage,attack=self.attack,score=self.score,yards=self.yards,drive=min(4,1+self.drive),
            x=self.x,line=self.line,down=min(self.down,4),o=packed(self.o),d=packed(self.d),runner=self.runner,
            ball=ball,t=round(self.t,2),note=self.note,call=self.call if side!=self.attack else None,
            play=self.play if side==self.attack else None,evade=self.evade>0,cut=self.cut,
            scramble=self.stage=='live' and self.scramble,
            routes=[packed([self.path(i,j) for j in (0,.7,1.35,2,3,4)]) for i in (1,2,3)]
                if self.stage=='huddle' and self.attack==side else [])


def phrase():
    return ' '.join(R.sample(WORDS,14))[:40]


def campaign(db,u,league):
    old=json.loads(u['campaign'] or 'null')
    if old and not old.get('final'):return old
    teams=[tid for tid in league.current if tid!=u['favorite']]
    R.shuffle(teams)
    state=dict(teams=teams,results=[],wins=0,final='')
    db.execute('UPDATE members SET campaign=? WHERE id=?',(json.dumps(state),u['id']))
    return state


def advance(c,won,score,league):
    c['results'].append(score)
    n=len(c['results'])
    if n<=15 and won:c['wins']+=1
    if n==15:
        if c['wins']<8:c['final']='Missed playoffs'
        else:
            power=lambda t:sum(league.cards[k]['ovr'] for k in league.alltime[t])
            c['teams']+=sorted(c['teams'],key=power)[-3:]
    if n>15:
        if not won:c['final']='Eliminated'
        elif n==18:c['final']='GFA champions'


class Match:
    def __init__(self,mode,kind,fee,side):
        self.mode,self.kind,self.fee=mode,kind,fee
        self.sides=[side]
        self.created=time.monotonic()
        self.playing=False
        self.done=False
        self.code=''.join(R.choices(CODES,k=6))
        self.season=None
        self.solo=kind in ('solo','season')
        self.clock=0
        self.scores=[0,0]
        self.progress=[0,0]
        self.moves=[0,0]
        self.last=[0,0]
        self.winner=None

    def begin(self,store):
        with store.transaction() as db:
            for side in self.sides:
                if not side['uid']:continue
                if self.fee:
                    if self.solo:
                        midnight=int(datetime.now(EAST).replace(hour=0,minute=0,second=0,microsecond=0).timestamp())
                        played=one(db,"SELECT count(*) FROM journal WHERE owner=? AND ts>=? AND reason='Solo challenge'",side['uid'],midnight)[0]
                        require(played<12,'Solo challenge limit reached. Free play is still open.')
                    move(db,side['uid'],-self.fee,'Solo challenge' if self.solo else 'Arcade entry')
                db.execute('INSERT INTO pending VALUES(?,?,?,?,?)',(side['key'],side['uid'],self.fee,self.mode,now()))
        self.playing=True
        self.started=time.monotonic()
        if self.mode=='seven':self.seven=Seven(self.sides,self.solo)
        if self.mode=='dash':self.text=phrase()
        if self.mode in ('kick','read'):
            self.round=0
            self.points=0
            self.new_round()

    def new_round(self):
        self.feedback=''
        self.open_at=self.clock+(1.1 if self.round else 2.1)
        self.target=R.uniform(.19,.81)
        self.wind=R.choice((-1,1))*R.uniform(.02,.12)
        self.free=R.randrange(3)
        self.signal=R.uniform(.6,1.8)
        self.fired=False

    def meter(self):
        return .5+.49*math.sin(max(0,self.clock-self.open_at)*(3.4+self.round*.46)-1.57)

    def attempt(self,n):
        if self.fired or self.clock<self.open_at:return
        self.fired=True
        self.next_at=self.clock+1.15
        if self.mode=='kick':
            self.mark=self.meter()+self.wind
            err=abs(self.mark-self.target)
            made=err<=.105
            self.feedback=('Good!' if made else 'Wide left' if self.mark<self.target else 'Wide right')
            if made:self.points+=3
        else:
            lag=self.clock-self.open_at-self.signal
            made=n==self.free and 0<=lag<=1.5
            self.feedback=(f'Complete · {round(lag*1000)} ms' if made else 'Too early' if lag<0 else 'Covered')
            if made:self.points+=max(10,100-round(lag*60))
        self.scores[0]=self.points

    def input(self,i,data):
        if not self.playing or self.done:return
        op=data.get('op')
        n=data.get('n')
        if type(n) is not int:n=-2
        self.moves[i]+=1
        if self.mode=='seven':self.seven.input(i,op,n)
        elif self.mode=='dash' and op=='type':
            elapsed=time.monotonic()-self.started-3
            j=self.progress[i]
            if elapsed<0 or j>=40 or data.get('at')!=j or self.text[j]!=data.get('key'):return
            if elapsed<(j+1)*.045 or elapsed-self.last[i]<.012:return
            self.last[i]=elapsed
            self.progress[i]+=1
            if j==39:
                self.scores[i]=max(1,90000-round(1000*elapsed))
                self.winner=1 if self.solo and self.fee and elapsed>15 else i
                self.done=True
        elif op=='tap' and self.mode in ('kick','read'):self.attempt(n)

    def tick(self,dt):
        self.clock=time.monotonic()-self.started
        if self.mode=='seven':
            game=self.seven
            game.tick(dt)
            if game.final:
                self.scores=game.score[:]
                outcome=[(v,game.yards[i]) for i,v in enumerate(game.score)]
                self.winner=None if outcome[0]==outcome[1] else int(outcome[1]>outcome[0])
                self.done=True
        if self.mode=='dash' and self.clock>=93:
            if not self.solo and self.progress[0]!=self.progress[1]:self.winner=int(self.progress[1]>self.progress[0])
            self.done=True
        if self.mode in ('kick','read'):
            if not self.fired and self.clock>self.open_at+(5 if self.mode=='kick' else self.signal+1.5):
                self.fired=True
                self.feedback='Time expired'
                self.next_at=self.clock+1
                self.mark=-1
            if self.fired and self.clock>self.next_at:
                self.round+=1
                if self.round>=5:
                    self.winner=0 if self.points>=(9 if self.mode=='kick' else 225) else 1
                    self.done=True
                else:self.new_round()

    def view(self,i,initial=False):
        if not self.playing:return dict(type='wait',code=self.code if self.kind=='private' else '',mode=self.mode,fee=self.fee)
        output=dict(type='game',mode=self.mode,side=i,solo=self.solo,fee=self.fee)
        if initial:
            output['sides']=[dict(name=s['name'],team=s['team'],away=s['away'],
                cards=[c['id'] for c in arrange(s['players'])] if s['players'] else []) for s in self.sides]
        if self.mode=='seven':output.update(self.seven.view(i))
        elif self.mode=='dash':output.update(text=self.text if self.clock>=3 else '',progress=self.progress,time=round(self.clock-3,2))
        else:
            elapsed=self.clock-self.open_at
            output.update(turn=min(5,self.round+1),points=self.points,message=self.feedback,
                ready=elapsed>=0 and not self.fired,wait=round(-elapsed,1),target=self.target,wind=self.wind,meter=self.meter(),
                mark=getattr(self,'mark',-1) if self.fired else -1,free=self.free if elapsed>=self.signal else -1)
        return output

    def finish(self,store,league,forfeit=None,refund=False):
        self.done=True
        if forfeit is not None:self.winner=1-forfeit
        results=[]
        with store.transaction() as db:
            for i,side in enumerate(self.sides):
                uid=side['uid']
                if not uid:continue
                require(db.execute('DELETE FROM pending WHERE id=?',(side['key'],)).rowcount==1)
                won=self.winner==i
                draw=self.winner is None
                earned=0
                if self.mode=='seven':
                    self.scores=self.seven.score[:]
                    desc=f"{self.scores[i]} – {self.scores[1-i]} vs {self.sides[1-i]['name']}"
                    value=self.scores[i]
                elif self.mode=='dash':
                    value=self.scores[i]
                    desc=f"{(90000-value)/1000:.3f} s" if value else f'{self.progress[i]} of 40 yards'
                else:
                    value=self.scores[0]
                    desc=str(value)+' pts'
                if refund:earned=self.fee
                elif self.fee and won:earned=2*self.fee
                elif draw and self.fee and self.mode=='seven':earned=self.fee
                if not refund and forfeit is None and self.moves[i] and (value or won):
                    db.execute('INSERT INTO records(owner,mode,score,ts,detail) VALUES(?,?,?,?,?)',(uid,self.mode,value,now(),desc))
                    midnight=int(datetime.now(EAST).replace(hour=0,minute=0,second=0,microsecond=0).timestamp())
                    paid=one(db,"SELECT COALESCE(SUM(amount),0) FROM journal WHERE owner=? AND ts>=? AND reason='Arcade reward'",uid,midnight)[0]
                    if not self.fee:
                        bonus=(65 if self.mode=='seven' else 25) if won else 10 if value else 0
                        earned=min(max(0,300-paid),bonus)
                if earned:
                    reason=('Entry returned' if refund or draw else 'Arcade prize') if self.fee else 'Arcade reward'
                    move(db,uid,earned,reason,'game:'+side['key'])
                if self.season and not refund:
                    advance(self.season,won,self.scores,league)
                    db.execute('UPDATE members SET campaign=? WHERE id=?',(json.dumps(self.season),uid))
                    if self.season['final']:desc+=' · '+self.season['final']
                title='Interrupted' if refund else 'Draw' if draw else 'Victory' if won else 'Missed the time' if self.mode=='dash' and self.solo else 'Defeat'
                if forfeit is not None:title='Forfeit' if i==forfeit else 'Opponent left'
                results.append(dict(type='end',title=title,detail=desc,earned=earned,mode=self.mode))
        return results


class Arena:
    def __init__(self,club):
        self.club=club
        self.sockets={}
        self.games={}
        self.left={}
        self.initial=set()
        self.tasks=set()

    def enter(self,token,d):
        league=self.club.league
        mode,kind=d.get('mode'),d.get('kind')
        with self.club.store.transaction() as db:
            u=member(db,token)
            uid=u['id']
            if uid in self.games:return uid
            require(mode in MODES and kind in ('solo','season','quick','private','join'))
            require(kind=='solo' or mode in ('dash','seven'))
            require(kind!='season' or mode=='seven')
            fee=25 if d.get('paid') is True else 0
            require(u['balance']>=fee,'This event needs 25 coins.')
            require(mode!='seven' or u['favorite'],'Choose your free starters first.')
            side=dict(uid=uid,key=mint(),name=u['handle'],team=u['kit'],away=u['away'],
                      players=get_lineup(db,u,league) if mode=='seven' else [])
            match=Match(mode,kind,fee,side)
            if kind=='season':
                match.season=campaign(db,u,league)
                opponent=match.season['teams'][len(match.season['results'])]
            else:opponent=d.get('team')
            if match.solo and mode=='seven':
                require(opponent in league.alltime,'Select an opponent.')
                match.sides.append(dict(uid=None,name=league.teams[opponent]['name'],team=opponent,
                    away=not u['away'],players=[league.cards[k] for k in league.alltime[opponent]]))
            if kind in ('quick','join'):
                code=str(d.get('code','')).strip().upper()
                for other in set(self.games.values()):
                    if other.playing or other.mode!=mode or other.fee!=fee:continue
                    if (kind=='join' and other.kind=='private' and code==other.code) or (kind==other.kind=='quick'):
                        if other.sides[0]['uid'] not in self.sockets:continue
                        match=other
                        break
                require(kind!='join' or match.kind=='private','Check the code, game and entry amount.')
        if match.sides[0]['uid']!=uid:
            match.sides.append(side)
            try:match.begin(self.club.store)
            except Exception:
                match.sides.pop()
                raise
            self.initial.add(match.sides[0]['uid'])
        elif match.solo:match.begin(self.club.store)
        self.games[uid]=match
        return uid

    async def socket(self,request):
        ws=web.WebSocketResponse(heartbeat=15,max_msg_size=4096)
        await ws.prepare(request)
        uid=None
        try:
            d=await ws.receive_json(timeout=8)
            require(isinstance(d,dict))
            token=str(d.get('token',''))
            uid=self.enter(token,d)
            old=self.sockets.get(uid)
            self.sockets[uid]=ws
            self.left.pop(uid,None)
            self.initial.add(uid)
            if old:await old.close()
            async for msg in ws:
                if msg.type!=WSMsgType.TEXT or self.sockets.get(uid)!=ws or uid not in self.games:break
                self.club.limit(('ws',uid),90,1)
                d=msg.json()
                require(isinstance(d,dict))
                match=self.games[uid]
                i=int(match.sides[0]['uid']!=uid)
                if d.get('op')=='leave':
                    self.close(match,i)
                    break
                match.input(i,d)
        except Problem as e:
            if not ws.closed:await ws.send_json(dict(type='error',message=str(e)))
        except (ValueError,TypeError,TimeoutError,ConnectionError,asyncio.TimeoutError):pass
        finally:
            if self.sockets.get(uid)==ws:
                self.sockets.pop(uid,None)
                if uid in self.games:self.left[uid]=time.monotonic()
            await ws.close()
        return ws

    def close(self,match,forfeit=None,refund=False):
        results=match.finish(self.club.store,self.club.league,forfeit,refund) if match.playing else [{'type':'error','message':'Search ended. No coins were taken.'}]
        for side,r in zip(match.sides,results):
            uid=side['uid']
            self.games.pop(uid,None)
            self.left.pop(uid,None)
            self.initial.discard(uid)
            if uid in self.sockets:
                task=asyncio.create_task(self.send(self.sockets[uid],r,True))
                self.tasks.add(task)
                task.add_done_callback(self.tasks.discard)

    async def send(self,ws,data,end=False):
        try:
            if not ws.closed:await asyncio.wait_for(ws.send_json(data),.25)
            if end:await ws.close()
        except (ConnectionError,RuntimeError,asyncio.TimeoutError):pass

    async def run(self):
        last=time.monotonic()
        while True:
            await asyncio.sleep(.05)
            current=time.monotonic()
            dt=min(current-last,.12)
            last=current
            send=[]
            for match in set(self.games.values()):
                try:
                    absent=[i for i,s in enumerate(match.sides) if current-self.left.get(s['uid'],current)>15]
                    if absent or (not match.playing and current-match.created>180):
                        self.close(match,absent[0] if absent else None,len(absent)==2)
                        continue
                    if match.playing:
                        if not match.done:match.tick(dt)
                        if match.done:
                            self.close(match)
                            continue
                    for i,side in enumerate(match.sides):
                        uid=side['uid']
                        if uid not in self.sockets:continue
                        initial=uid in self.initial
                        if initial or match.playing:send.append(self.send(self.sockets[uid],match.view(i,initial)))
                        self.initial.discard(uid)
                except Exception as e:
                    print('Club game interrupted',type(e).__name__,flush=True)
                    with suppress(Exception):self.close(match,refund=True)
            if send:await asyncio.gather(*send,return_exceptions=True)
