"""Air-ball duels. Each action spends one opportunity on this snap.

Only the server's flight clock, positions, stat grades and current controller
are used. A defender choosing to swat gives up the chance to intercept.
"""
from math import dist, hypot
from club_league import clamp

APPROACHES = ('auto','secure','attack','rac','onehand','toe')
EDGE = 2.75
RIP_WINDOW = .18
DIVE_TIME = .34


class CatchSkills:
    def reset_skills(self):
        self.catch_dive = None
        self.rip_eta = None
        self.ball_plays = {}
        self.duel = None
        self.landing_until = -1
        self.air_read = False
        self.cpu_move = None

    def ball_skill(self,s,op):
        if self.stage!='live' or not self.ball or self.loose:return
        i = self.control(s)
        target,start,_,point,flight = self.ball
        eta = start+flight-self.t
        if eta<=0 or self.bound[s]==i or i not in self.on_field(s):return
        if s!=self.attack:
            if (op not in ('pick','swat') or (s,i) in self.leaps or
                    self.t<self.stunned.get(i,-1) or self.engaged(i)):return
            self.jump(s,i)
            if (s,i) in self.leaps:self.ball_plays[i]=op
            return
        if i!=target or self.trapped(i) or self.portal:return
        if op=='rip':
            if self.rip_eta is None:self.rip_eta=round(eta,6)
            return
        if op!='catchDive' or self.catch_dive or (s,i) in self.leaps:return
        # A neutral stick dives along the route to the catch point. A manual
        # aim commits to a world-space vector, even if the user lets go.
        vx,vy = self.catch_stick(i)
        automatic = hypot(vx,vy)<.1
        if automatic:
            vx,vy = point[0]-self.o[i][0],point[1]-self.o[i][1]
        length = max(.001,hypot(vx,vy))
        self.catch_dive = (i,self.t,vx/length,vy/length,automatic)

    def cpu_duel(self,random):
        """One decision by the solo opponent, using only the visible flight.

        A late read or a bad takeoff can lose the play. The CPU never sees
        the user's catch choice, button timing or a prospective outcome.
        """
        if not self.solo or self.locks[1] is not None or self.seal or self.portal:return
        wr,start,_,point,flight=self.ball
        eta=start+flight-self.t
        if eta<=0 or eta>.40 or self.t-start<.13:return
        if not self.air_read:
            self.air_read=True
            if eta<.09:return
            defenders=(k for k in self.on_field(1-self.attack) if k!=self.bound[1-self.attack]
                       and self.t>=self.stunned.get(k,-1))
            db=min(defenders,key=lambda k:dist(self.d[k],point),default=None)
            if db is None or dist(self.d[db],point)>2.15+9*eta:return
            if dist(self.o[wr],point)>3+self.speed(wr)*eta:return
            i=wr if self.attack==1 else db
            read=clamp((self.grade(1,i,'Awareness')-55)/45,0,1)
            chance=.15+.20*read+.08*(self.arc==2)+.07*(point[0]>=100)
            if random()>=chance:return
            # Allow about half a tick for scheduling. A young defender can
            # leave the ground considerably earlier or later than intended.
            lead=.24+(random()-.5)*(.34-.19*read)
            intent=None
            if self.attack==0:
                choose=random()
                if choose<(.65 if self.down==4 else .19):intent='swat'
                elif choose>.80:intent='pick'
            self.cpu_move=(i,lead,intent)
        if self.cpu_move is None:return
        i,lead,intent=self.cpu_move
        if eta>lead:return
        self.cpu_move=None
        if (1,i) in self.leaps or (self.attack==0 and self.t<self.stunned.get(i,-1)):return
        self.jump(1,i)
        if intent and (1,i) in self.leaps:self.ball_plays[i]=intent

    def catch_stick(self,i):
        return self.sticks[self.attack]

    def diving_for_pass(self,i):
        return self.catch_dive is not None and self.catch_dive[0]==i and self.t-self.catch_dive[1]<.56

    def track_dive(self,i,dt):
        if not self.ball or not self.catch_dive or self.catch_dive[0]!=i:return False
        _,start,vx,vy,automatic = self.catch_dive
        age = self.t-start
        if age>=.56:return False
        # Integrate the part of this tick before landing. Keep feet planted
        # during recovery instead of letting tracking snap back to the ball.
        active = clamp(age,0,DIVE_TIME)-clamp(age-dt,0,DIVE_TIME)
        step = active*self.speed(i)*1.34
        p = self.o[i]
        if automatic:step=min(step,dist(p,self.ball[3]))
        p[0]=clamp(p[0]+step*vx,-9,108)
        p[1]=clamp(p[1]+step*vy,.1,49.9)
        return True

    def contest_defender(self,point):
        # Resolve one contest even if multiple defenders converge. Compare
        # active reach first so a closer, mistimed jump cannot replace a swat.
        s=1-self.attack
        choices=[]
        for k in self.on_field(s):
            if k==self.bound[s] or self.t<self.stunned.get(k,-1):continue
            gap=dist(self.d[k],point)
            jump=self.jump_value(s,k)
            reach=1.85+.77*jump
            if self.ball_plays.get(k)=='swat':reach+=.28+.2*max(0,jump)
            if self.dive and k==self.tackle:reach=2.7
            choices.append((gap-reach,gap,k))
        # The matchup code reads a valid slot for base attributes even when
        # there is no eligible defender (e.g. a frozen single defender).
        if not choices:return 1,99,False
        margin,gap,k=min(choices)
        return k,gap,margin<0

    def record_duel(self,k,point,result,collision=False,jump=None):
        self.duel=dict(slot=self.ball[0],defender=k,point=[round(v,2) for v in point],
                       result=result,collision=collision,jump=jump)
        self.duel_time=self.t

    def duel_view(self,side):
        if self.stage not in ('live','whistle'):return None
        if self.duel:
            age = self.t-self.duel_time if self.stage=='live' else self.t+self.catch_offset
            if age>.70:return None
            row=dict(self.duel,age=round(age,3))
            now=self.duel_time+age
        elif self.stage=='live' and self.ball:
            now=self.t
            row=dict(slot=self.ball[0],point=[round(v,2) for v in self.ball[3]],age=0,
                     result='',defender=None,collision=False,jump=None)
        else:return None
        dive=None
        if self.catch_dive:
            i,start,x,y,_=self.catch_dive
            if now-start<.56:dive=[i,round(now-start,3),round(x,3),round(y,3)]
        db=[[k,move,round(now-self.leaps[1-self.attack,k],3)] for k,move in self.ball_plays.items()]
        return dict(row,dive=dive,db=db,rip=self.rip_eta is not None and (side==self.attack or bool(self.duel)))

    def resolve_duel(self,i,k,miss,gap,covered,kind,radius,pick,drop,random):
        """Award at most one outcome. Never undo an already credited pick."""
        a=self.attack
        point=self.ball[3]
        live=covered and miss<=radius
        wr=self.jump_value(a,i)
        db=self.jump_value(1-a,k)
        # A timing battle only happens if both players can play this ball.
        jump=None
        if live and (a,i) in self.leaps and (1-a,k) in self.leaps:
            margin=wr-db+clamp((gap-miss)*.06,-.12,.12)
            jump='won' if margin>.14 else 'lost' if margin<-.14 else 'even'
            pick=clamp(pick-.09*margin,.02,.54)
            drop=clamp(drop-.07*margin,.015,.58)
        collision=(live and dist(self.o[i],self.d[k])<2.1 and
                   (wr>.14 or db>.14 or self.diving_for_pass(i) or self.dive>0 and k==self.tackle))
        strength=clamp((self.grade(a,i,'Strength')-self.grade(1-a,k,'Strength'))*.003,-.1,.1)
        if collision:
            # A clean high point beats contact. Equal jumps favor the stronger
            # player. A hit can jolt a catch loose or slow the first steps.
            drop=clamp(drop+.06-strength-.055*max(0,wr-db),.025,.6)
        intent=self.ball_plays.get(k)
        def result(name):
            self.record_duel(k if covered else None,point,name,collision,jump)
            return name
        if covered and intent=='swat':
            touch=clamp((self.grade(1-a,k,'Ball skills')-80)*.0025,-.08,.08)
            chance=clamp(.48+.34*db-.17*wr-.065*gap+touch,.15,.9)
            if miss>radius or random()<chance:return result('Swatted')
            # Missing the swat leaves the receiver an easier catch.
            drop*=.52
        elif covered:
            if intent=='pick':
                pick=clamp(pick+.16*db,.025,.62)
                drop*=.67
            # Getting to the spot on time earns a chance to bat it away.
            # Securing a passive interception takes ball skills. A deliberate
            # pick or timed jump keeps the full interception window.
            roll = 0 if miss>radius else random()
            if live and intent is None and (1-a,k) not in self.leaps:
                skill = self.grade(1-a,k,'Ball skills')
                hands = self.grade(a,i,'Contested catch')
                secure = clamp(.57+(skill-82)*.017,.36,1)
                tight = clamp(1-gap/1.85,0,1)
                breakup = tight*clamp(.13+(skill-hands)*.003,.025,.21)
                if 'High Point' in self.effects:breakup *= .5
                if pick*secure <= roll < pick+breakup:return result('Swatted')
            if miss>radius or roll<pick:
                # The hands meet once. Losing this contest credits only the
                # interception. A successful rip keeps the ball with the WR.
                if miss<=radius and self.rip_eta is not None and self.rip_eta<=RIP_WINDOW:
                    timing=max(0,1-abs(self.rip_eta-.1)/.1)
                    chance=clamp(.26+.31*timing+strength+.09*(wr-db),.1,.72)
                    if random()<chance:
                        self.landing_until=self.t+.3
                        return result('Ripped back')
                return result('Picked')
        if miss>radius:return result('Incomplete')
        if drop and random()<drop:return result('Dropped')
        if collision:
            self.landing_until=self.t+clamp(.23-strength+.06*(db-wr),.12,.37)
            self.stunned[k]=max(self.stunned.get(k,-1),self.t+clamp(.22+strength+.08*(wr-db),.10,.4))
            return result('Won in traffic')
        return result(kind)
