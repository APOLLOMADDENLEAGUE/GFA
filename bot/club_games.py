"""Authoritative short-field football, live races and timing games."""
import asyncio
import math
import json
import random
import secrets
from contextlib import suppress
import time
from datetime import datetime
from aiohttp import web, WSMsgType

import extra_modes
from club_league import arrange, EAST
import competition
import community, circuit, identity, island, showcase
import logging
from sevens import BOOK,Seven
from club_arcade import Series, phrase
from party import Party
from club_store import member, move, now, one, require, get_lineup, Problem, mint, hashed

R=random.SystemRandom()
CODES='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
MODES=('seven','dash','kick','read')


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


def choose_rules(match,side,d):
    mode=d.get('rules','')
    lock=d.get('lockSlot')
    require(mode in ('','redzone','sudden') and (not mode or not match.fee),
            'Short formats are free play only.')
    require(lock is None or type(lock) is int and 0<=lock<7,'Select a position on the field.')
    side['lockSlot']=lock
    match.rules=mode
    match.penalties=match.kind=='private' and d.get('penalties') is True


class Match:
    def __init__(self,mode,kind,fee,side):
        self.mode,self.kind,self.fee=mode,kind,fee
        self.sides=[side]
        self.created=time.monotonic()
        self.playing=False
        self.done=False
        self.code=''.join(R.choices(CODES,k=6))
        self.season=None
        self.demo=kind=='demo'
        self.demo_key=None
        self.solo=kind in ('solo','season','demo')
        self.clock=0
        self.scores=[0,0]
        self.progress=[0,0]
        self.moves=[0,0]
        self.next_key=[0,0]
        self.typed=[0,0]
        self.clean=[0,0]
        self.winner=None
        self.sent={}
        self.splits=[[],[]]
        self.typos=[0,0]
        self.rules=''
        self.penalties=False

    def begin(self,store):
        with store.transaction() as db:
            if self.kind=='circuit':circuit.begin(db,self)
            for side in self.sides:
                if not side['uid']:continue
                if self.fee:
                    if self.solo:
                        midnight=int(datetime.now(EAST).replace(hour=0,minute=0,second=0,microsecond=0).timestamp())
                        played=one(db,"SELECT count(*) FROM journal WHERE owner=? AND ts>=? AND reason='Solo challenge'",side['uid'],midnight)[0]
                        require(played<12,'Solo challenge limit reached. Free play is still open.')
                    move(db,side['uid'],-self.fee,'Solo challenge' if self.solo else 'Arcade entry')
                db.execute('INSERT INTO pending VALUES(?,?,?,?,?)',(side['key'],side['uid'],self.fee,self.mode,now()))
            if self.kind=='circuit':
                try:self.start()
                except Exception:
                    self.playing=False
                    raise
        if self.kind!='circuit':self.start()

    def start(self):
        self.playing=True
        self.started=time.monotonic()
        if self.mode=='seven':
            self.seven=getattr(self,'engine',Seven)(self.sides,self.solo)
            locks=[side.get('lockSlot') for side in self.sides]
            if self.rules or self.penalties or any(slot is not None for slot in locks):
                self.seven.configure_rules(self.rules,self.penalties,locks)
        if self.kind=='winter':
            self.seven.winter=True
            self.seven.conditions=self.seven.forecast()
        if self.mode=='dash':self.text=phrase()
        if self.mode in ('kick','read'):
            self.series=Series(self.mode,len(self.sides),self.scores)

    def input(self,i,data):
        if not self.playing or self.done:return
        op=data.get('op')
        n=data.get('n')
        if type(n) is not int:n=-2
        if self.mode=='seven':
            self.moves[i]+=1
            self.seven.input(i,op,n,data)
        elif self.mode=='dash' and op=='type':
            elapsed=time.monotonic()-self.started-3
            j=self.progress[i]
            if not 0<=elapsed<90 or j>=40:return
            self.typed[i]+=1
            if data.get('at')!=j:return
            if self.text[j]!=data.get('key'):
                self.typos[i]+=1
                self.clean[i]=0
                return
            # Allow a few keys to arrive in the same packet without permitting
            # a whole phrase at once. Keep the overall speed ceiling.
            if elapsed<(j+1)*.045 or self.next_key[i]>elapsed+.135:return
            self.moves[i]+=1
            self.next_key[i]=max(elapsed,self.next_key[i])+.045
            self.clean[i]+=1
            self.progress[i]+=1
            self.clock=elapsed+3
            if self.progress[i]%10==0:self.splits[i].append(round(1000*elapsed))
            if j==39:
                self.scores[i]=max(1,90000-round(1000*elapsed))
                self.winner=1 if self.solo and self.fee and elapsed>15 else i
                self.done=True
        elif self.mode in ('kick','read') and self.series.input(i,data,time.monotonic()-self.started):
            self.moves[i]+=1

    def tick(self,dt):
        self.clock=time.monotonic()-self.started
        if self.mode=='seven':
            game=self.seven
            game.tick(dt)
            if getattr(self,'variant',None)=='night':
                game.timeouts=[min(1,v) for v in game.timeouts]
                if max(game.score)>=21 and game.stage=='whistle' and game.t>=.5:game.final=True
            if game.final:
                self.scores=game.score[:]
                self.winner=None if game.score[0]==game.score[1] else int(game.score[1]>game.score[0])
                self.done=True
        if self.mode=='dash' and self.clock>=93:
            if self.solo:self.winner=1
            if not self.solo and self.progress[0]!=self.progress[1]:self.winner=int(self.progress[1]>self.progress[0])
            self.done=True
        if self.mode in ('kick','read') and self.series.tick(self.clock):
            self.winner=self.series.winner()
            self.done=True

    def view(self,i,initial=False):
        if not self.playing:return dict(type='wait',code=self.code if self.kind=='private' else '',mode=self.mode,fee=self.fee)
        output=dict(type='game',mode=self.mode,side=i,solo=self.solo,fee=self.fee,demo=self.demo)
        if initial:
            # Reconnects enter via 'resume' without the original mode selection.
            if self.kind=='winter':output['venue']='valhalla'
            elif getattr(self,'variant',None)=='night':output['venue']='tokyo'
            output['sides']=[]
            for s in self.sides:
                lineup=s['players']
                if lineup and not s.get('lockedSlots'):lineup=arrange(lineup)
                output['sides'].append(dict(name=s['name'],team=s['team'],away=s['away'],identity=s.get('identity'),
                    cards=[c['id'] for c in lineup],gear=[c.get('gear',{}) for c in lineup]))
            if hasattr(self,'feature'):output['feature']=self.feature
        if self.mode=='seven':output.update(self.seven.view(i))
        elif self.mode=='dash':
            output.update(text=self.text if self.clock>=3 else '',progress=self.progress,time=round(self.clock-3,3),
                          splits=self.splits[i],typos=self.typos[i],typed=self.typed[i],clean=self.clean[i])
        else:output.update(self.series.view(i,self.clock))
        if getattr(self,'variant',None):
            output['variant']=self.variant
            if initial:
                for view,side in zip(output['sides'],self.sides):
                    for key in ('cards','gear'):view[key]=view[key][:self.seven.slots]
                    if 'neon' in side:view['neon']=side['neon']
        return output

    def recap(self,i):
        if self.mode=='dash':
            return dict(progress=self.progress,typos=self.typos[i],splits=self.splits[i],
                        time=round(max(0,self.clock-3),3))
        return dict(rounds=self.series.history[i],scores=self.scores)

    def finish(self,store,league,forfeit=None,refund=False):
        self.done=True
        if forfeit is not None:self.winner=1-forfeit
        results=[]
        if self.demo and self.mode!='seven':
            return [dict(type='end',mode=self.mode,title='Practice complete',demo=True,
                         detail='',earned=0,**self.recap(0))]
        if self.demo and getattr(self,'variant',None):return extra_modes.result(self,forfeit,refund)
        if self.demo and self.seven.drill:
            return [dict(type='end',title='Practice complete',earned=0,mode='seven',demo=True,
                         detail=BOOK['drills'][self.seven.drill][0]+' • Training only',
                         stats=self.seven.stats,analytics=self.seven.analytics,scoring=self.seven.scoring)]
        if self.demo:
            title='Exhibition over' if forfeit is not None else 'Victory' if self.winner==0 else 'Defeat' if self.winner==1 else 'Draw'
            return [dict(type='end',title=title,earned=0,mode='seven',detail=getattr(self,'feature','Free exhibition'),
                         score=self.seven.score,stats=self.seven.stats,scoring=self.seven.scoring,analytics=self.seven.analytics)]
        with store.transaction() as db:
            awards=competition.record(db,self,forfeit,refund)
            community.record(db,self,league,forfeit,refund)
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
                    value=self.scores[i]
                    desc=str(value)+' pts'
                if refund:earned=self.fee
                elif self.fee and won:earned=2*self.fee
                elif draw and self.fee and (not self.solo or self.mode=='seven'):earned=self.fee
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
                if self.mode=='dash' and self.solo and not self.fee and won and not refund:title='Finished'
                if self.mode=='dash' and self.solo and not value and not refund:title='Time expired'
                if forfeit is not None:title='Forfeit' if i==forfeit else 'Opponent left'
                if awards[i]:desc+=' • '+awards[i].lstrip(' •')
                results.append(dict(type='end',title=title,detail=desc,earned=earned,mode=self.mode))
                if self.mode=='seven':results[-1].update(score=self.seven.score,stats=self.seven.stats,scoring=self.seven.scoring,analytics=self.seven.analytics)
                else:results[-1].update(**self.recap(i))
        return results


class GameFeed:
    """HTTPS seat for networks that stall or reject a WebSocket upgrade.

    Retain just the newest snapshot. A slow device can skip positions, but
    must still receive the starting roster and the final result.
    """
    def __init__(self,uid,attempt):
        self.uid=uid
        self.attempt=attempt
        self.last=time.monotonic()
        self.event=asyncio.Event()
        self.closed=False
        self.reading=False
        self.seq=self.version=self.roster_version=0
        self.frame=self.roster=None

    async def send_json(self,data):
        if self.closed:return
        self.version+=1
        self.frame=data
        if 'sides' in data:
            self.roster=data['sides']
            self.roster_version=self.version
        self.event.set()

    async def close(self,code=1000):
        if code==4001:
            await self.send_json(dict(type='error',message='Game opened in another tab.'))
        self.closed=True
        self.event.set()

    async def read(self,ack):
        require(type(ack) is int and 0<=ack<=self.version and not self.reading,'Invalid game update.',409)
        self.reading=True
        try:
            if ack==self.version and not self.closed:
                self.event.clear()
                try:await asyncio.wait_for(self.event.wait(),1)
                except asyncio.TimeoutError:pass
            frame=self.frame if ack<self.version else None
            if frame and frame['type']=='game' and ack<self.roster_version:
                frame=dict(frame,sides=self.roster)
            return dict(ack=self.version,frame=frame)
        finally:
            self.reading=False


class Arena:
    def __init__(self,club):
        self.club=club
        self.sockets={}
        self.games={}
        self.left={}
        self.initial=set()
        self.tasks=set()
        self.links={}
        self.runs=extra_modes.Runs()

    def enter(self,token,d):
        league=self.club.league
        mode,kind=d.get('mode'),d.get('kind')
        attempt=d.get('attempt')
        require(attempt is None or isinstance(attempt,str) and 24<=len(attempt)<=64)
        # A demo has no account id. The random attempt plus its original
        # credential binds a retry to the same temporary game.
        demo_key=hashed(token+'|'+attempt) if attempt and kind=='demo' else None
        if demo_key:
            for uid,game in self.games.items():
                if game.demo_key==demo_key:
                    require(mode==game.mode)
                    return uid
        if mode=='island':return island.enter(self,token,d,demo_key)
        if mode=='seven':
            require(d.get('sevens')==BOOK['version'],'Refresh GFA Club for the new Sevens controls.')
        if mode in ('kick','read') and kind!='resume':
            require(d.get('arcade')==2,'Refresh GFA Club for the new arcade controls.')
        if mode in ('dash','kick','read') and kind=='demo':
            require(not d.get('paid') and sum(g.demo for g in self.games.values())<64,
                    'Practice is full. Try again soon.')
            uid='practice-'+mint()
            team=d.get('team') if d.get('team') in league.current else 'pink-kangaroos'
            match=Match(mode,kind,0,dict(uid=uid,name='Guest',team=team,away=False,players=[]))
            match.start()
            match.demo_key=demo_key
            self.games[uid]=match
            return uid
        if mode=='seven' and kind=='demo':
            # Guest games have no member, stakes, journal, record or progress.
            require(sum(g.demo for g in self.games.values())<64,'Practice fields are full. Try again soon.')
            tid,opponent=d.get('home'),d.get('team')
            drill=d.get('drill','')
            require(isinstance(drill,str) and (not drill or drill in BOOK['drills']))
            require(isinstance(tid,str) and isinstance(opponent,str) and opponent in league.alltime and not d.get('paid'))
            require(tid in league.alltime or (drill and tid=='mine'))
            uid='practice-'+mint()
            def exhibition(team,owner):
                if owner and team=='mine':
                    with self.club.store.transaction() as db:
                        user=member(db,token)
                        return dict(uid=owner,name=user['handle'],team=user['kit'],away=user['away'],
                                    players=get_lineup(db,user,league),identity=identity.get(db,user['id']))
                show=str(d.get('showcase','')) if owner else ''
                roster=league.showcases.get(show,league.alltime)[team]
                players=arrange([league.cards[k] for k in roster])
                return dict(uid=owner,name=league.teams[team]['name'],team=team,away=not owner,players=players)
            match=Match(mode,kind,0,exhibition(tid,uid))
            match.sides.append(exhibition(opponent,None))
            if d.get('feature'):
                require(not drill and not d.get('variant') and not d.get('showcase'))
                showcase.prepare(match,d,league,self.club.catalog['showcase'])
            if not drill and not d.get('variant'):choose_rules(match,match.sides[0],d)
            if d.get('variant'):
                extra_modes.launch(match,d,league,self.club.catalog['extraModes'],self.runs)
            else:
                match.start()
                match.seven.coach(d)
                if drill:match.seven.practice(drill)
            match.demo_key=demo_key
            self.games[uid]=match
            return uid
        if mode=='seven':require(not d.get('drill') and not d.get('variant') and not d.get('feature'))
        with self.club.store.transaction() as db:
            u=member(db,token)
            uid=u['id']
            if uid in self.games:
                require(mode==self.games[uid].mode,'Finish your other game first.')
                return uid
            require(kind!='resume','That game has ended. Choose a new game.')
            require(mode in MODES and kind in ('solo','season','quick','private','join','party','ranked','winter','circuit'))
            if attempt:
                # Even if the game ended or the service restarted before an
                # acknowledgement arrived, never charge or start this entry twice.
                require(db.execute('INSERT OR IGNORE INTO actions VALUES(?,?,?)',
                        (uid,'game:'+attempt,now())).rowcount,'That game has ended. Choose a new game.',409)
            require(kind!='season' or mode=='seven')
            fee=25 if d.get('paid') is True else 0
            require(u['balance']>=fee,'This event needs 25 coins.')
            require(mode!='seven' or u['favorite'],'Choose your free starters first.')
            side=dict(uid=uid,key=mint(),name=u['handle'],team=u['kit'],away=u['away'],
                      players=get_lineup(db,u,league) if mode=='seven' else [])
            if mode=='seven':
                side['identity']=identity.get(db,uid)
                side['assetIds']={c['id']:asset for c,asset in zip(side['players'],json.loads(u['lineup']))}
            if mode!='seven' and u['favorite']:
                with suppress(Problem):side['players']=get_lineup(db,u,league)
            if kind in ('ranked','winter'):
                require(mode=='seven' and not fee,'Competitive games are free.')
                competition.prepare(db,side,kind)
            if kind=='party':
                require(mode=='seven')
                return community.party(self,db,side,d)
            match=Match(mode,kind,fee,side)
            if kind=='circuit':match=circuit.admit(db,self,match,d,league)
            if mode=='seven' and kind in ('solo','private','join','quick'):choose_rules(match,side,d)
            if kind=='season':
                match.season=campaign(db,u,league)
                opponent=match.season['teams'][len(match.season['results'])]
            else:opponent=d.get('team')
            if match.solo and mode=='seven':
                require(opponent in league.alltime,'Select an opponent.')
                match.sides.append(dict(uid=None,name=league.teams[opponent]['name'],team=opponent,
                    away=not u['away'],players=[league.cards[k] for k in league.alltime[opponent]]))
            if kind in ('ranked','winter'):
                match=competition.find(set(self.games.values()),self.sockets,side,kind,time.monotonic()) or match
            if kind in ('quick','join'):
                code=str(d.get('code','')).strip().upper()
                for other in set(self.games.values()):
                    if other.playing or other.mode!=mode or other.fee!=fee:continue
                    if kind=='quick' and other.kind=='quick' and match.rules!=other.rules:continue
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
        elif match.solo:
            match.begin(self.club.store)
            if mode=='seven' and kind=='solo':match.seven.coach(d)
        self.games[uid]=match
        return uid

    def attach(self,uid,peer):
        old=self.sockets.get(uid)
        self.sockets[uid]=peer
        self.left.pop(uid,None)
        self.initial.add(uid)
        if old:
            task=asyncio.create_task(old.close(code=4001))
            self.tasks.add(task)
            task.add_done_callback(self.tasks.discard)

    def detach(self,uid,peer):
        if self.sockets.get(uid) is not peer:return
        self.sockets.pop(uid,None)
        if uid in self.games:
            game=self.games[uid]
            if isinstance(game,Party):game.disconnect(uid)
            elif game.mode=='seven' and game.playing and hasattr(game.seven,'sticks'):
                # The old peer can no longer send its keyup or touch-release event.
                game.seven.sticks[int(game.sides[0]['uid']!=uid)]=[0,0]
            if game.demo and not game.demo_key:self.close(game,0)
            else:self.left[uid]=time.monotonic()

    def control(self,uid,d):
        require(isinstance(d,dict))
        self.club.limit(('ws',uid),90,1)
        match=self.games[uid]
        if isinstance(match,Party):
            if d.get('op')=='leave':
                match.leave(self,uid)
                return False
            match.action(self,uid,d)
            return True
        i=int(match.sides[0]['uid']!=uid)
        if d.get('op')=='leave':
            self.close(match,i)
            return False
        match.input(i,d)
        return True

    async def relay(self,path,d):
        if path=='link':
            require(d.get('attempt') and len(self.links)<256,'Try connecting again in a moment.',503)
            uid=self.enter(str(d.get('token','')),d)
            peer=GameFeed(uid,d['attempt'])
            key=mint()
            self.links[key]=peer
            self.attach(uid,peer)
            # Return the full initial view immediately, even in a paused huddle.
            match=self.games[uid]
            seat=uid if isinstance(match,Party) else int(match.sides[0]['uid']!=uid)
            await peer.send_json(match.view(seat,True))
            return dict(link=key,**await peer.read(0))
        key=d.get('link')
        peer=self.links.get(key) if isinstance(key,str) else None
        require(peer,'Game connection expired.',410)
        uid=peer.uid
        self.club.limit(('feed',uid),80,1)
        if not peer.closed:peer.last=time.monotonic()
        if path=='frame':
            return await peer.read(d.get('ack'))
        require(self.sockets.get(uid) is peer and uid in self.games and not peer.closed,
                'Game connection expired.',410)
        inputs=d.get('inputs')
        require(isinstance(inputs,list) and 0<len(inputs)<=32 and all(isinstance(i,dict) for i in inputs))
        if len(inputs)==1 and inputs[0].get('op')=='leave':
            self.control(uid,inputs[0])
        else:
            seq=d.get('seq')
            require(type(seq) is int and 0<seq<=peer.seq+1)
            if seq==peer.seq+1:
                for command in inputs:
                    if not self.control(uid,command):break
                peer.seq=seq
        return dict(ok=True)

    async def socket(self,request):
        ws=web.WebSocketResponse(heartbeat=15,max_msg_size=4096)
        await ws.prepare(request)
        uid=None
        try:
            d=await ws.receive_json(timeout=8)
            require(isinstance(d,dict))
            token=str(d.get('token',''))
            uid=self.enter(token,d)
            # A delayed upgrade must not steal a game from its HTTPS fallback.
            peer=self.sockets.get(uid)
            if isinstance(peer,GameFeed) and d.get('attempt')==peer.attempt:
                uid=None
                await ws.close(code=4001)
                return ws
            self.attach(uid,ws)
            async for msg in ws:
                if msg.type!=WSMsgType.TEXT or self.sockets.get(uid)!=ws or uid not in self.games:break
                if not self.control(uid,msg.json()):break
        except Problem as e:
            if not ws.closed:await ws.send_json(dict(type='error',message=str(e)))
        except (ValueError,TypeError,TimeoutError,ConnectionError,asyncio.TimeoutError):pass
        finally:
            self.detach(uid,ws)
            await ws.close()
        return ws

    def close(self,match,forfeit=None,refund=False):
        if isinstance(match,Party):return match.finish(self,'Party interrupted.')
        results=match.finish(self.club.store,self.club.league,forfeit,refund) if match.playing else [{'type':'error','message':getattr(match,'search_message','Search ended. No coins were taken.')}]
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

    def expand_search(self,current):
        waiting={m for m in self.games.values() if m.kind=='ranked' and not m.playing
                 and m.sides[0]['uid'] in self.sockets and current-m.created<180}
        for first in sorted(waiting,key=lambda m:m.created):
            if first not in waiting:continue
            waiting.remove(first)
            # Give the longest-waiting coach the widest search. Re-evaluate
            # queued players even if no additional coach joins.
            eligible=[m for m in waiting if m.sides[0]['seasonId']==first.sides[0]['seasonId']]
            if not eligible:continue
            def gap(other):return abs(other.sides[0]['rating']-first.sides[0]['rating'])
            other=min(eligible,key=lambda m:(gap(m),m.created))
            age=current-first.created
            if not competition.in_range(gap(other),age):continue
            waiting.remove(other)
            side=other.sides[0]
            first.sides.append(side)
            try:first.begin(self.club.store)
            except Exception:
                first.sides.pop()
                self.close(first)
                self.close(other)
                continue
            self.games[side['uid']]=first
            self.initial.update(s['uid'] for s in first.sides)

    async def run(self):
        last=time.monotonic()
        search_at=last
        while True:
            await asyncio.sleep(.05)
            current=time.monotonic()
            dt=min(current-last,.12)
            last=current
            send=[]
            for key,peer in list(self.links.items()):
                if current-peer.last>6:
                    self.links.pop(key,None)
                    self.detach(peer.uid,peer)
            if current>=search_at:
                self.expand_search(current)
                try:circuit.pump(self,current)
                except Exception:logging.exception('Sevens circuit matchmaking failed')
                search_at=current+1
            for match in set(self.games.values()):
                try:
                    if isinstance(match,Party):
                        match.pump(self,current,dt,send)
                        continue
                    absent=[i for i,s in enumerate(match.sides) if current-self.left.get(s['uid'],current)>15]
                    if match.playing and match.mode=='seven' and current-match.started>2700:
                        self.close(match,0 if match.solo else None,not match.solo)
                        continue
                    if absent or (not match.playing and current-match.created>getattr(match,'search_seconds',180)):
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
                        if match.playing and match.mode=='seven':
                            game=match.seven
                            # A stationary huddle only needs new data on input or clock change.
                            key=(game.stage,game.revision,int(game.t),math.ceil(game.time),game.paused)
                            if not initial and (game.paused or game.stage in ('halftime','call','choose') or (game.stage=='huddle' and game.meter is None)) and match.sent.get(uid)==key:continue
                            match.sent[uid]=key
                        if initial or match.playing:send.append(self.send(self.sockets[uid],match.view(i,initial)))
                        self.initial.discard(uid)
                except Exception as e:
                    print('Club game interrupted',type(e).__name__,flush=True)
                    with suppress(Exception):self.close(match,refund=True)
            if send:await asyncio.gather(*send,return_exceptions=True)
