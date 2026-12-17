"""Authoritative two-player route battles, carried by the Club game transport."""
from math import hypot, isfinite
import secrets
import time

from club_store import member, mint, now, one, require, rows

RANKED = 'island-ranked'
ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
GOAL = 30


# Each side starts at 1000. No rewards, player attributes, or Sevens ladder changes.
def _tables(db):
    db.execute("""CREATE TABLE IF NOT EXISTS island_ratings(
        owner INTEGER PRIMARY KEY REFERENCES members, rating INTEGER NOT NULL DEFAULT 1000,
        wins INTEGER NOT NULL DEFAULT 0, losses INTEGER NOT NULL DEFAULT 0,
        ties INTEGER NOT NULL DEFAULT 0)""")
    db.execute("""CREATE TABLE IF NOT EXISTS island_games(
        game TEXT PRIMARY KEY, a INTEGER, b INTEGER, ts INTEGER)""")
    db.execute('CREATE INDEX IF NOT EXISTS island_recent ON island_games(a,b,ts)')


def board(db, owner):
    _tables(db)
    mine = one(db, 'SELECT rating,wins,losses,ties FROM island_ratings WHERE owner=?', owner)
    top = rows(db, """SELECT handle,rating,wins,losses,ties FROM island_ratings
        JOIN members ON members.id=owner ORDER BY rating DESC,wins DESC,handle LIMIT 20""")
    return dict(mine=dict(mine) if mine else None, top=top)


def _rate(db, game, forfeit):
    _tables(db)
    uids = [s['uid'] for s in game.sides]
    a, b = sorted(uids)
    # Limit traded wins and keep a dropped connection from paying out an instant win.
    if one(db, 'SELECT count(*) FROM island_games WHERE a=? AND b=? AND ts>?', a,b,now()-3600)[0] >= 3:
        return None
    if not db.execute('INSERT OR IGNORE INTO island_games VALUES(?,?,?,?)',
                      (game.key,a,b,now())).rowcount:
        return None
    ratings = []
    for uid in uids:
        r = one(db, 'SELECT rating FROM island_ratings WHERE owner=?',uid)
        ratings.append(r[0] if r else 1000)
    expected = 1/(1+10**(min(1200,max(-1200,ratings[1]-ratings[0]))/400))
    change = round(32*((.5 if game.winner is None else int(game.winner==0))-expected))
    results = []
    for i, uid in enumerate(uids):
        if i != forfeit and (not all(game.engaged) or (forfeit is not None and not game.history)):
            results.append(None)
            continue
        outcome = 'ties' if game.winner is None else 'wins' if game.winner==i else 'losses'
        delta = max(-ratings[i],change if i==0 else -change)
        db.execute('INSERT OR IGNORE INTO island_ratings(owner) VALUES(?)',(uid,))
        db.execute(f'UPDATE island_ratings SET rating=rating+?,{outcome}={outcome}+1 WHERE owner=?',(delta,uid))
        results.append(dict(rating=ratings[i]+delta,delta=delta))
    return results


def enter(arena, token, data, demo_key):
    kind = data.get('kind')
    require(kind in ('demo',RANKED,'private','join','resume') and not data.get('paid'),
            'The Island is free to play.')
    look = data.get('look','I:csn')
    require(isinstance(look,str) and look.startswith('I:') and
            arena.club.league.cards.get(look,{}).get('team') in arena.club.league.current,
            'Pick an active Season I player.')
    if kind == 'demo':
        require(sum(m.demo for m in arena.games.values())<64,'Practice fields are busy.')
        uid = 'practice-'+mint()
        game = Island(kind,dict(uid=uid,name='You',look=look))
        game.demo_key = demo_key
        game.begin(dict(uid=None,name='CPU',look='I:avatard' if look!='I:avatard' else 'I:csn'))
    else:
        with arena.club.store.transaction() as db:
            user = member(db,token)
            uid = user['id']
            if uid in arena.games:
                require(arena.games[uid].mode=='island','Finish your other game first.')
                return uid
            require(kind!='resume','Your duel has ended.')
            if data.get('attempt'):
                require(db.execute('INSERT OR IGNORE INTO actions VALUES(?,?,?)',
                      (uid,'game:'+data['attempt'],now())).rowcount,'That duel has ended.',409)
        side = dict(uid=uid,name=user['handle'],look=look)
        code = str(data.get('code','')).strip().upper()
        candidates = [m for m in set(arena.games.values()) if m.mode=='island' and not m.playing
                      and time.monotonic()-m.created<180 and m.sides[0]['uid'] in arena.sockets
                      and (kind==m.kind==RANKED or (kind=='join' and m.kind=='private' and m.code==code))]
        if candidates:
            game = min(candidates,key=lambda m:m.created)
            game.begin(side)
            arena.initial.add(game.sides[0]['uid'])
        else:
            require(kind!='join','Check your Island code. The host must be in the room.')
            game = Island(kind,side)
            while any(m.mode=='island' and m.code==game.code for m in arena.games.values()):
                game.code = _code()
    arena.games[uid] = game
    return uid


def _code():
    return ''.join(secrets.choice(ALPHABET) for _ in range(6))


def _clamp(value, lo, hi):
    return min(hi,max(lo,value))


def _stick(x,y):
    if any(type(v) not in (int,float) or not -2<=v<=2 or not isfinite(v) for v in (x,y)):
        return (0,0)
    size = max(1,hypot(x,y))
    return (x/size,y/size)


class Island:
    """One scoring chance per rep. Move to the landing point and time the leap."""
    mode = 'island'
    fee = 0
    done = playing = False
    demo_key = winner = None

    def __init__(self,kind,side):
        self.kind = kind
        self.solo = self.demo = kind=='demo'
        self.sides = [side]
        self.created = time.monotonic()
        self.code, self.key = _code(), mint()
        self.history, self.scores = [], [0,0]
        self.engaged = [False,False]

    def begin(self,side):
        self.sides.append(side)
        self.playing = True
        self.started = time.monotonic()
        self._reset()

    def _reset(self):
        self.rep = len(self.history)+1
        self.wr = int(self.rep>5)
        self.stage = 'set'
        self.t = 0
        self.wait = 2.8 if self.rep in (1,6) else 1.4
        self.p = [[7,11],[10.5,11]][::(-1 if self.wr else 1)]
        self.v = [[0,0],[0,0]]
        self.stick = [(0,0),(0,0)]
        self.seen = [-1,-1]
        self.jump = [-1,-1]
        self.burst = [-1,-1]
        self.ball = None
        self.call = False
        self.cpu_read = (.12,.25,.33,.39,.21)[(self.rep-1)%5]

    def input(self,i,d):
        if not self.playing or self.done or self.stage=='review' or d.get('rep')!=self.rep:
            return
        op = d.get('op')
        if op=='move':
            axis = _stick(d.get('x'),d.get('y'))
            self.stick[i] = axis
            self.seen[i] = self.t
            if any(axis):self.engaged[i]=True
        elif self.stage=='live':
            if op=='burst' and self.burst[i]<0:
                self.burst[i] = self.t
            elif op=='jump' and self.ball and self.jump[i]<0:
                self.jump[i] = self.t
            elif op=='call' and i==self.wr and not self.ball:
                self.call = True

    def _cpu(self):
        t = self.t
        if self.ball:
            bx,by,release,flight = self.ball
            if not self.wr and t-release<.17:
                return self._toward(*self.p[0])
            if flight+release-t <= self.cpu_read and self.jump[1]<0:self.jump[1]=t
            return self._toward(bx,by)
        if self.wr:
            cut,dx,dy = ((1.0,1,-.62),(1.8,.24,1),(1.6,-.42,-1),(1.9,1,0),(1.7,.8,-1))[self.rep-6]
            if t<cut:return (1,.0)
            if self.burst[1]<0:self.burst[1]=t
            return _stick(dx,dy)
        # Play a cushion and read the receiver's hips. React to the throw only after release.
        if t<.22:return (0,0)
        wx,wy = self.p[0]
        return self._toward(wx+1.1,wy)

    def _toward(self,x,y):
        dx, dy = x-self.p[1][0], y-self.p[1][1]
        scale = max(.85,hypot(dx,dy))
        return dx/scale, dy/scale

    def _move(self,i,dt):
        axis = self._cpu() if self.solo and i==1 else self.stick[i] if self.t-self.seen[i]<.55 else (0,0)
        speed = 10.2 if i==self.wr else 10.45
        if self.solo and i==1:speed*=.91
        if self.t-self.burst[i]<.29:speed*=1.68
        for j,maximum in enumerate((37,21.4)):
            v = self.v[i][j]
            self.v[i][j] += (speed*axis[j]-v)*min(1,dt*9)
            self.p[i][j] = _clamp(self.p[i][j]+dt*self.v[i][j],4 if j==0 else .6,maximum)

    def _quarterback(self):
        x,y = self.p[self.wr]
        dx,dy = self.p[1-self.wr]
        vx,vy = self.v[self.wr]
        open_lane = hypot(x-dx,y-dy)>3.4 and x>=14 and self.t>=2.15
        if self.t<3.1 and not open_lane and not (self.call and x>=11):return
        # Lead the current route. A covered receiver gets the ball on the opposite shoulder.
        flight = .48+.011*hypot(x-2,y-11)
        lead = flight*.95
        offset = _clamp((y-dy)*.42,-.65,.65)
        self.ball = (_clamp(x+vx*lead,11,37),_clamp(y+vy*lead+offset,.6,21.4),self.t,flight)

    def _resolve(self):
        x,y,release,flight = self.ball
        def grade(i):
            error = abs((release+flight)-self.jump[i]-.20)
            lift = max(0,1-error/.28) if self.jump[i]>=release else 0
            separation = hypot(x-self.p[i][0],y-self.p[i][1])
            return 1.30 + 1.45*lift - separation, lift
        wr, db = self.wr, 1-self.wr
        attack, hands = grade(wr)
        defend, leap = grade(db)
        if defend>=0 and defend>attack+.08 and leap>.26:
            result,owner,pts = 'Interception',db,1
        elif attack<0:
            result,owner,pts = 'Incomplete',None,0
        elif defend>=0 and defend>=attack-.16:
            result,owner,pts = 'Breakup',None,0
        elif x>=GOAL:
            result,owner,pts = 'Touchdown',wr,2
        else:
            result,owner,pts = ('High point' if hands>.58 else 'Catch'),wr,1
        if pts:self.scores[owner]+=pts
        self.history.append(dict(rep=self.rep,wr=wr,result=result,points=pts,owner=owner))
        self.stage = 'review'
        self.t = 0

    def tick(self,dt):
        if self.done or not self.playing:return
        dt = _clamp(dt,0,.12)
        self.t += dt
        if self.stage=='set':
            if self.t>=self.wait:
                self.stage = 'live'
                self.t = 0
                self.seen = [0 if self.wait-k<.55 else -1 for k in self.seen]
            return
        if self.stage=='review':
            if self.t>=1.48:
                if self.rep==10:
                    self.done = True
                    if self.scores[0]!=self.scores[1]:self.winner=int(self.scores[1]>self.scores[0])
                else:self._reset()
            return
        self._move(0,dt)
        self._move(1,dt)
        if not self.ball:self._quarterback()
        elif self.t>=self.ball[2]+self.ball[3]:self._resolve()

    def view(self,i,initial=False):
        if not self.playing:
            return dict(type='wait',mode=self.mode,code=self.code if self.kind=='private' else '',fee=0)
        value = dict(type='game', mode=self.mode, side=i, solo=self.solo, ranked=self.kind==RANKED,
                     rep=self.rep, wr=self.wr, stage=self.stage, scores=self.scores[:], t=round(self.t,3),
                     wait=self.wait, called=self.call, burst=self.burst[:], jump=self.jump[:],
                     p=[[round(x,3),round(y,3)] for x,y in self.p],
                     v=[[round(x,3),round(y,3)] for x,y in self.v],
                     ball=self.ball, last=self.history[-1] if self.history else None)
        if initial:
            value['sides']=[dict(name=s['name'],look=s['look']) for s in self.sides]
        return value

    def finish(self,store,league,forfeit=None,refund=False):
        self.done = True
        if forfeit is not None:self.winner = 1-forfeit
        ratings = None
        if not refund and self.kind==RANKED:
            with store.transaction() as db:ratings=_rate(db,self,forfeit)
        return [dict(type='end',mode=self.mode,side=i,history=self.history,scores=self.scores,
                     winner=self.winner,ranked=self.kind==RANKED,void=refund,forfeit=forfeit,
                     change=ratings[i] if ratings else None,earned=0)
                for i,s in enumerate(self.sides) if s['uid'] is not None]
