"""Party Sevens. Every command is bound to a member's server-side seat.

No buy-in, rewards, permanent lineup changes or ranked records. A different,
read-only code lets friends watch without receiving either team's playbook.
"""
import asyncio
import math
import secrets
import time

from club_league import arrange, clamp
from club_store import require
from sevens import Seven, axis, distance


def _code():
    return ''.join(secrets.choice('ABCDEFGHJKLMNPQRSTUVWXYZ23456789') for _ in range(6))


class PartySeven(Seven):
    """Keep normal football rules, but deliver one stick per occupied position."""
    def __init__(self,sides,seats):
        self.seats=seats
        super().__init__(sides,False)

    def reset(self,stage,seconds):
        super().reset(stage,seconds)
        self.vectors={}
        self.manual_routes=set()
        self.calls={}

    def controller(self,s,i):
        # The captain steers an unoccupied receiver after a throw or a handoff.
        if s==self.attack and i==0:
            target=self.control(s)
            if target and (s,target) not in self.seats:return target
        return i

    def ai_dash(self,s,i,reason,quality=1):
        if (s,i) not in self.seats:super().ai_dash(s,i,reason,quality)

    def path(self,i,t):
        # A tap throw leads actual human movement rather than the original route.
        if i not in self.manual_routes:return super().path(i,t)
        x,y=self.o[i]
        dx,dy=self.vectors.get((self.attack,i),(0,0))
        amount=max(0,t-self.t)*self.speed(i)*self.boost(self.attack,i)
        return [clamp(x+dx*amount,-9,108),clamp(y+dy*amount,.1,49.9)]

    def steer_offense(self,i,dt):
        s=self.attack
        # On a WR pass the captain may already be steering the passer.
        # Keep the QB on his outlet route unless the captain controls him.
        if i==0 and self.passer and self.pocket() and self.controller(s,0)!=0:return False
        vx,vy=self.vectors.get((s,i),(0,0))
        if not (vx or vy):return i in self.manual_routes and not (self.ball or self.runner or self.scramble)
        if self.ball and self.portal and self.ball[0]==i:return False
        self.manual_routes.add(i)
        scale=self.speed(i)*self.boost(s,i)*dt
        p=self.o[i]
        p[0]=clamp(p[0]+vx*scale,-9,108)
        p[1]=clamp(p[1]+vy*scale,.1,49.9)
        return True

    def catch_stick(self,i):
        s=self.attack
        return self.vectors.get((s,i if (s,i) in self.seats else 0),(0,0))

    def defender_input(self,i):
        return self.vectors.get((1-self.attack,i),(0,0))

    def human_defender(self,i):
        return (1-self.attack,i) in self.seats

    def pressure(self,i,p,carrier,manual,dt):
        if self.engaged(i):
            j=self.blocks[i]['ol']
            # A lineman running away cannot keep an invisible block on the rush.
            if j in self.manual_routes and distance(p,self.o[j])>4:
                self.blocks[i]['release']=self.t
        return super().pressure(i,p,carrier,manual,dt)

    def live(self,dt):
        slot=self.runner if (self.attack,self.runner) in self.seats else 0
        self.sticks[self.attack]=self.vectors.get((self.attack,slot),(0,0))
        # In a handoff to another user the captain remains the off-ball QB.
        if slot and not self.pile and not self.loose and not self.trapped(0) and not (self.exchanging() or self.passer and self.pocket()):self.steer_offense(0,dt)
        super().live(dt)

    def command(self,s,i,data):
        op=data.get('op')
        if not isinstance(op,str) or self.final:return
        n=data.get('n') if type(data.get('n')) is int else -1
        if op in ('select','switch'):return
        if op=='move' and (self.stage=='live' or self.stage=='huddle' and s!=self.attack):
            x,y=axis(data.get('x'),1),axis(data.get('y'),1)
            norm=max(1,math.hypot(x,y))
            self.vectors[s,i]=(x/norm,y/norm)
            return
        if self.stage!='live':
            if i==0:super().input(s,op,n,data)
            return
        slot=self.controller(s,i)
        if self.loose or self.bound[s]==slot:return
        if op=='dash':return self.dash(s,slot)
        if s!=self.attack:
            if op in ('jump','dive','swim','spin','bull','speed','swat','pick','wrap','hitstick','strip','ankle'):
                # The original simulation reads the selected defender during the
                # command. Never let this request control a teammate's avatar.
                prev=self.selected
                self.selected=slot
                try:super().input(s,op,n,data)
                finally:self.selected=prev
            return
        if op=='callBall' and i in self.receivers() and not self.ball and self.pocket() and not self.exchanging():
            if self.t>=self.calls.get(i,-2)+1.4:self.calls[i]=self.t
            return
        if self.control(s)!=slot:return
        super().input(s,op,n,data)


class Party:
    """One lobby and its running fixture. Spectators never occupy a seat."""
    demo_key=None
    mode='seven'
    kind='party'
    playing=demo=done=solo=False
    fee=0

    def __init__(self,side,size,used):
        self.created=time.monotonic()
        self.size=size
        self.code,self.watchcode=_code(),_code()
        while self.code in used:self.code=_code()
        while self.watchcode in used or self.watchcode==self.code:self.watchcode=_code()
        self.watchcodes={self.watchcode}
        self.queued=None
        self.host=side['uid']
        self.seats={(0,0):self.host}
        self.members={self.host:side}
        self.chosen={}
        self.notice={}
        self.sequence=0
        self.sent={}

    @classmethod
    def enter(cls,arena,side,d):
        uid=side['uid']
        require(not d.get('paid'),'Parties are free.')
        rooms={code:p for p in set(arena.games.values()) if isinstance(p,cls) for code in (p.code,*p.watchcodes)}
        code=str(d.get('code','')).strip().upper()
        if d.get('create') is True:
            size=d.get('size')
            require(not code and type(size) is int and 1<=size<=7,'Choose 1 to 7 players per team.')
            party=cls(side,size,rooms)
        else:
            party=rooms.get(code)
            require(party is not None,'Check your party or spectator code.')
            require((code in party.watchcodes)==bool(d.get('watch')),'Select Spectate for a watch code, or Join for a player code.')
            if code in party.watchcodes:
                require(len(party.members)-len(party.seats)<12*len(party.watchcodes),'Spectator seats are full.')
            else:
                require(not party.playing,'Kickoff already happened. Ask for the watch code.')
                require(not party.queued,'The party is looking for a match.')
                team=d.get('side')
                require(type(team) is int and team in (0,1),'Select home or away.')
                require(party.count(team)<party.size,'That side is full. Try the other side.')
                pos=next(j for j in range(7) if (team,j) not in party.seats)
                party.seats[team,pos]=uid
            party.members[uid]=side
            party.sequence+=1
        arena.games[uid]=party
        return uid

    def count(self,s):return sum(t==s for t,i in self.seats)

    def position(self,uid):
        return next((key for key,u in self.seats.items() if u==uid),None)

    def lineup(self,s):
        captain=self.seats.get((s,0))
        if captain is None:return []
        roster=arrange(self.members[captain]['players'])
        # Only accept an edition from this participant's snapshotted lineup.
        # If a starter already occupies another slot, swap the displaced card.
        for (team,i),u in self.seats.items():
            if team!=s or u not in self.chosen:continue
            card=self.chosen[u]
            j=next((k for k,c in enumerate(roster) if c['id']==card['id']),None)
            if j is not None:roster[j]=roster[i]
            roster[i]=card
        return roster

    def wait(self,uid):
        pos=self.position(uid)
        teams=[]
        for s in (0,1):
            captain=self.members.get(self.seats.get((s,0)))
            teams.append(dict(team=captain['team'] if captain else None,
                cards=[c['id'] for c in self.lineup(s)],
                names=[self.members[self.seats[s,j]]['name'] if (s,j) in self.seats else None for j in range(7)]))
        return dict(type='wait',mode='seven',party=True,size=self.size,teams=teams,seat=pos,host=uid==self.host,queued=bool(self.queued),
                    reserved=bool(getattr(self,'invitee',None)),declined=bool(getattr(self,'declined',False)),
                    listed=getattr(self,'listed_by',None)==self.host,
                    watch=self.watchcode,code=self.code if pos else '',viewers=len(self.members)-len(self.seats),
                    choices=[c['id'] for c in self.members[uid]['players']] if pos else [],
                    chosen=self.chosen[uid]['id'] if uid in self.chosen else '',message=self.notice.get(uid,''))

    def action(self,arena,uid,d):
        pos=self.position(uid)
        if not pos:return
        if self.playing:return self.seven.command(*pos,d)
        s,i=pos
        op=d.get('op')
        n=d.get('n')
        if op not in ('seat','player','launch','searchParty'):return
        if self.queued and op!='searchParty':return
        self.sequence+=1
        self.notice.pop(uid,None)
        if op=='seat' and type(n) is int and 0<=n<14:
            t,j=divmod(n,7)
            if not i or (t,j) in self.seats or not j or not (t,0) in self.seats:return
            if t!=s and self.count(t)>=self.size:return
            del self.seats[pos]
            self.seats[t,j]=uid
            self.chosen.pop(uid,None)
        elif op=='player' and type(n) is int and -1<=n<7:
            if n==-1:
                self.chosen.pop(uid,None)
                return
            c=self.members[uid]['players'][n]
            if (c['role']=='QB')!=(i==0):
                self.notice[uid]='Choose a QB for the captain and a non-QB for outfield slots.'
                return
            if any(team==s and u!=uid and self.chosen.get(u,{}).get('id')==c['id'] for (team,j),u in self.seats.items()):
                self.notice[uid]='That edition is already claimed. Choose another card.'
                return
            self.chosen[uid]=c
        elif op=='launch' and self.host==uid:
            if not self.count(1) or any(u not in arena.sockets for u in self.seats.values()):
                self.notice[uid]='Both captains and all players need to be connected.'
                return
            self.launch(arena)
        elif op=='searchParty' and self.host==uid:
            if getattr(self, 'invitee', None) or getattr(self, 'listed_by', None):
                self.notice[uid]='This room is reserved. Use Online → Party football for matchmaking.'
                return
            if self.queued:
                self.queued=None
            elif self.count(0)!=self.size or self.count(1) or any(u not in arena.sockets for u in self.seats.values()):
                self.notice[uid]='Fill your home team and leave the away side empty to find another party.'
            else:
                self.search(arena)

    def search(self,arena):
        # Pair complete squads in arrival order. Lobby invites never expose an
        # open away seat during search. Both read-only codes stay valid.
        rival=min((p for p in set(arena.games.values()) if isinstance(p,Party)
                   and p is not self and p.queued and p.size==self.size
                   and all(u in arena.sockets for u in p.seats.values())),
                  key=lambda p:p.queued,default=None)
        if rival is None:
            self.queued=time.monotonic()
            return
        self.seats.update({(1,i):u for (_,i),u in rival.seats.items()})
        self.members.update(rival.members)
        self.chosen.update(rival.chosen)
        self.watchcodes.update(rival.watchcodes)
        for u in rival.members:arena.games[u]=self
        rival.done=True
        self.launch(arena)

    def launch(self,arena):
        self.queued=None
        self.sides=[dict(self.members[self.seats[t,0]],players=self.lineup(t),lockedSlots=True) for t in (0,1)]
        self.card_owners={seat:self.members[uid] for seat,uid in self.seats.items() if uid in self.chosen}
        self.seven=PartySeven(self.sides,self.seats)
        self.started=time.monotonic()
        self.playing=True
        arena.initial.update(self.members)

    def view(self,uid,initial=False,frames=None):
        if not self.playing:return self.wait(uid)
        pos=self.position(uid)
        s,i=pos or (0,0)
        g=self.seven
        slot=g.controller(s,i)
        atk=s==g.attack
        calls=[j for j,t in g.calls.items() if t<=g.t<t+1.05] if pos and atk and g.stage=='live' and not g.ball else []
        party=dict(captain=bool(pos and not i),watch=not pos,slot=slot if pos else None,seat=i if pos else None,
                   calls=calls,watchCode=self.watchcode,viewers=len(self.members)-len(self.seats))
        # Pack positions, markers and abilities once per side, not per socket.
        # Always copy before redacting the spectator view or adding seat data.
        if frames is None:frames={}
        if s not in frames:frames[s]=g.view(s)
        output=dict(type='game',mode='seven',side=s,solo=False,fee=0,demo=False,party=party,**frames[s])
        if pos:
            output.update(dashes=g.charges[s][slot],canDash=g.can_dash(s,slot),selected=None if atk else slot,
                          engaged=not atk and g.engaged(slot) and g.stage=='live',spent=not atk and slot in g.moves)
            if i:output.update(canTimeout=False,caster=None,hexPick=None,tricks=[],canSlide=False)
            if output.get('trick') and slot!=g.runner:
                output['trick']=dict(output['trick'],ready=False)
        else:
            output.update(routes=[],abilities=[],pairs=[],eligible=[],play=None,call=None,jobs=None,disguise=None,plan=None,waitDefense=False,hexPick=None,caster=None,selected=None,
                          depth=None,shade=None,approach='auto',ready=False,tempo=False,canDash=False,canTimeout=False,
                          meter=None,foot=None,onside=False,lane=1)
            output.update(tricks=[],canSlide=False,baseRoutes=[],releases={},readsLive={},jamRead=None)
            if output.get('qbMove'):
                output.update(qbMove=g.delivery_view(1-g.attack),reach=g.reach())
            if output.get('trick'):
                output['trick']=None if g.stage=='huddle' else dict(output['trick'],ready=False)
            if output.get('storm') and g.stage=='huddle':output['storm']=dict(output['storm'],mode=None)
            if output.get('duel') and not output['duel']['result']:
                output['duel']=dict(output['duel'],rip=False)
            if output.get('contact'):
                output['contact']=dict(output['contact'],arc=g.arc if g.ball else None,pitch=None,ready=False)
        if initial:
            output['sides']=[dict(name=t['name'],team=t['team'],away=t['away'],identity=t.get('identity'),
                cards=[c['id'] for c in t['players']],gear=[c.get('gear',{}) for c in t['players']]) for t in self.sides]
        return output

    def disconnect(self,uid):
        pos=self.position(uid)
        if self.queued and pos:
            self.queued=None
            self.sequence+=1
            self.notice[self.host]='Search stopped because a player disconnected.'
        if self.playing and pos:
            self.seven.vectors.pop(pos,None)
            if pos[0]==self.seven.attack:
                self.seven.calls.pop(pos[1],None)
                self.seven.manual_routes.discard(pos[1])

    def discard(self,arena,uid):
        self.disconnect(uid)
        self.members.pop(uid,None)
        self.chosen.pop(uid,None)
        self.notice.pop(uid,None)
        self.sent.pop(uid,None)
        arena.games.pop(uid,None)
        arena.left.pop(uid,None)
        arena.initial.discard(uid)
        self.sequence+=1

    def leave(self,arena,uid):
        pos=self.position(uid)
        self.discard(arena,uid)
        if not pos:return
        s,i=pos
        del self.seats[pos]
        if i==0:
            replacement=next((key for key in self.seats if key[0]==s),None)
            if replacement:
                promoted=self.seats.pop(replacement)
                self.seats[pos]=promoted
                self.chosen.pop(promoted,None)
                if self.playing:
                    self.seven.vectors.pop(replacement,None)
                    self.seven.revision+=1
                if not s:
                    self.host=promoted
                    self.listed_by=None
            elif self.playing or not s:self.finish(arena,'A team left the party.')

    def finish(self,arena,reason=''):
        if not reason and self.playing:
            import community
            community.party_result(self, arena)
        self.done=True
        for uid in list(self.members):
            if self.playing:
                g=self.seven
                pos=self.position(uid)
                tie=g.score[0]==g.score[1]
                title='Party ended' if reason else 'Final' if not pos else 'Draw' if tie else 'Victory' if g.score[pos[0]]>g.score[1-pos[0]] else 'Defeat'
                label='Public party' if getattr(self,'listed_by',None) else 'Private party'
                msg=dict(type='end',mode='seven',title=title,earned=0,detail=reason or label+' • Free play',
                         score=g.score,stats=g.stats,scoring=g.scoring,analytics=g.analytics)
            else:msg=dict(type='error',message=reason or 'This party closed.')
            self.discard(arena,uid)
            peer=arena.sockets.get(uid)
            if peer:
                task=asyncio.create_task(arena.send(peer,msg,True))
                arena.tasks.add(task)
                task.add_done_callback(arena.tasks.discard)

    def pump(self,arena,current,dt,send):
        for uid in list(self.members):
            if current-arena.left.get(uid,current)>15:self.leave(arena,uid)
            if self.done:return
        if not self.playing and current-self.created>600:return self.finish(arena,'Lobby expired after 10 minutes.')
        if self.playing:
            if current-self.started>2700:return self.finish(arena,'Party time limit reached.')
            self.seven.tick(dt)
            if self.seven.final:return self.finish(arena)
        frames={}
        for uid in self.members:
            if uid not in arena.sockets:continue
            initial=uid in arena.initial
            if self.playing:
                g=self.seven
                if g.stage in ('halftime','call','choose','huddle') and g.meter is None:
                    key=(g.stage,g.revision,int(g.t),math.ceil(g.time),self.sequence)
                else:key=None
            else:key=('wait',self.sequence)
            if not initial and key and self.sent.get(uid)==key:continue
            self.sent[uid]=key
            send.append(arena.send(arena.sockets[uid],self.view(uid,initial,frames)))
            arena.initial.discard(uid)
