"""Server-only Sevens contact rules. Coordinates are in yards, time in seconds.

The motion samples are taken across a single simulation tick. No client supplies
velocity, tackle outcomes, ball coordinates for laterals, or action timestamps.
"""
from sevens_stats import credit
from math import dist, hypot
from club_league import clamp
from catch_skills import CatchSkills
from tackling import Tackling

TECHNIQUES=('stiff','hurdle','cutspin')
ARC_SPEED=(1,1.22,.78)  # touch, bullet, lob


class Contact(Tackling,CatchSkills):
    def reset_contact(self):
        self.reset_skills()
        self.tackling={}
        self.pile=None
        self.arc=0
        self.leaps={}
        self.bumped=set()
        self.jam_delay={}
        self.stunned={}
        self.trick=None
        self.impact=None
        self.loose=None
        self.pitch_count=0
        self.pitch_time=-10
        self.last_escape=-10
        self.escapes=0

    def jump(self,s,i):
        if (self.stage!='live' or not self.ball or (s,i) in self.leaps or
                self.bound[s]==i or i not in self.on_field(s)):return
        if s==self.attack:
            if i!=self.ball[0] or self.trapped(i) or self.catch_dive:return
        elif self.t<self.stunned.get(i,-1) or (i==self.tackle and self.recover>0):return
        self.leaps[s,i]=self.t

    def on_field(self,s):
        if self.drill=='duel':return (0,1) if s==self.attack else (1,)
        return range(self.slots)

    def jump_value(self,s,i):
        # A jump peaks after 0.22s. A mistimed jump leaves the player landing.
        if (s,i) not in self.leaps:return 0
        dt=self.t-self.leaps[s,i]
        return clamp(1-abs(dt-.22)*3.45,-.65,1)*(.56+.005*self.grade(s,i,'Jump'))

    def cut_off_bullet(self):
        # A user can jump a flat throw *along its path*, before the catch
        # point. Touch and lofted throws clear this window.
        if self.arc!=1 or self.portal or not self.leaps:return False
        _,start,a,b,duration=self.ball
        f=(self.t-start)/duration
        if f<.15 or f>.84:return False
        s=1-self.attack
        point=[x+(y-x)*f for x,y in zip(a,b)]
        for i in self.on_field(s):
            if self.bound[s]==i or self.t<self.stunned.get(i,-1):continue
            timing=self.jump_value(s,i)
            if timing>.40 and dist(self.d[i],point)<.78+.80*timing:
                if self.ball_plays.get(i)=='swat':
                    self.record_duel(i,point,'Swatted')
                    self.end('Pass swatted!')
                else:self.interception(i,point,'Jumped the pass!')
                return True
        return False

    def interception(self,k,point,note='Intercepted!'):
        s=1-self.attack
        if self.ball and not self.duel:self.record_duel(k,point,'Picked')
        self.celebrate=[s,k,'PICK']
        if not self.trying:
            self.stats[s]['picks']+=1
            credit(self,s,k,'int')
            credit(self,self.attack,self.passer,'passINT')
        self.earn(s,k,'Lockout')
        self.earn(s,k,'Rune Prison')
        return self.end(note,turn=20 if point[0]>=100 else 100-point[0])

    def release_contact(self,i):
        """One legal jam per route in the first five yards of press coverage."""
        if self.call!=3 or i in self.bumped or self.t>1.1 or self.ball:return
        s=self.attack
        p=self.o[i]
        if p[0]>self.x+5:return
        defender=min(self.jammers(i),key=lambda j:dist(self.d[j],p),default=None)
        if defender is None or dist(self.d[defender],p)>1.75:return
        self.bumped.add(i)
        technique=(.60*self.grade(s,i,'Release')+.25*self.grade(s,i,'Routes')
                   +.15*self.grade(s,i,'Agility'))
        jam=(.60*self.grade(1-s,defender,'Press')+.25*self.grade(1-s,defender,'Strength')
             +.15*self.grade(1-s,defender,'Awareness'))
        edge=clamp((technique+self.release_edge(i)-jam)*.016,-.42,.42)
        # Route distance is integrated, so the receiver cannot snap ahead
        # again on the next frame. Better technique loses less time at contact.
        self.jam_delay[i]=.085-.14*edge
        self.stunned[defender]=self.t+.09+.17*edge
        self.hit('release' if edge>0 else 'jam',p,[defender])

    def release_step(self,i,dt):
        self.release_contact(i)
        extra=self.release_stride(i,self.t-dt,self.t)
        if extra:
            self.route_bonus[i]+=extra
            dt+=extra
        # Apply the jam as a reduction in stride, never a backward teleport.
        # A co-op receiver pays the same cost when steering manually.
        delay=min(self.jam_delay.get(i,0),dt*.72)
        if delay:
            self.jam_delay[i]-=delay
            self.route_bonus[i]-=delay*self.boost(self.attack,i)
        return dt-delay

    def run_move(self,kind):
        if (kind not in TECHNIQUES or not (self.runner or self.scramble) or self.trapped(self.runner)
                or self.loose or self.ball or self.evade>0 or self.t-self.pitch_time<.42
                or self.bursting(self.attack,self.runner) or not self.move_ready()):return
        self.trick=(kind,self.t)

    def move_ready(self):
        return self.trick is None or self.t-self.trick[1]>=1.21

    def move_frame(self):
        if self.trick:
            kind,start=self.trick
            if self.t-start<.59:return kind
        return ''

    def move_speed(self):
        if self.move_frame()=='slide':return .48 if self.t-self.trick[1]<.25 else 1.10
        # Committing too early costs speed. No move makes the carrier intangible.
        return {'stiff':.93,'hurdle':.98,'cutspin':.84}.get(self.move_frame(),1)

    def move_edge(self,i,diving,angle):
        kind=self.move_frame()
        if not kind:return 0
        if kind=='slide':return -.24
        timing=clamp(1-abs(self.t-self.trick[1]-.245)*3.65,0,1)
        s,j=self.attack,self.runner
        trait={'stiff':'Strength','hurdle':'Jump','cutspin':'Agility'}[kind]
        skill=clamp((self.grade(s,j,trait)-self.grade(1-s,i,'Awareness'))*.008,-.28,.28)
        # Spins beat a square hit, arm extension beats side contact. Hurdling
        # a standing tackler is risky, but it can clear a low diving challenge.
        effect={'stiff':.84-.50*angle,'hurdle':1.46 if diving else .09,
                'cutspin':.50+.59*angle if not diving else .19}[kind]
        return (effect+skill)*timing

    def hit(self,what,p,slots=None):
        self.impact=(what,self.t,p[:],slots or [])

    def impact_view(self,side):
        if self.stage!='live':return {}
        hit=None
        if self.impact:
            what,start,p,slots=self.impact
            if self.t-start<.49:hit=[what,round(self.t-start,2),round(p[0],2),round(p[1],2),slots]
        jumps=[[s,i,round(self.t-start,2)] for (s,i),start in self.leaps.items() if self.t-start<.54]
        move=self.move_frame()
        return dict(**self.tackle_view(),arc=self.arc if side==self.attack or self.ball else None,hit=hit,
                    eta=round(max(0,self.ball[1]+self.ball[4]-self.t),3) if self.ball else None,
                    action=[move,round(self.t-self.trick[1],2)] if move else None,
                    jumps=jumps,free='pitch' if self.trick_lob else self.loose and self.loose['kind'],
                    pitch=self.pitch_target() if side==self.attack else None,
                    ready=not self.pile and self.move_ready() and not self.evade and not self.bursting(self.attack,self.runner)
                    and self.t-self.pitch_time>=.42 and not self.trapped(self.runner))

    def contact(self,hits,carrier_start,defense_start,dt,random):
        """Combine simultaneous hits into one impulse, one roll and one result."""
        a=self.attack
        j=self.runner
        p=self.o[j]
        vel=lambda q,old:[(x-y)/max(.001,dt) for x,y in zip(q,old)]
        vx,vy=vel(p,carrier_start)
        pace=clamp(hypot(vx,vy)/11,0,1.22)
        resistance=(.60*self.grade(a,j,'Break tackle')+.27*self.grade(a,j,'Strength')
                    +.13*self.grade(a,j,'Agility'))
        def force(i):
            q=self.d[i]
            u,v=vel(q,defense_start[i])
            # Positive closing speed on the collision normal penalizes contact
            # head-on, while an ankle grab from behind is much easier to shed.
            dx,dy=(q[0]-p[0],q[1]-p[1])
            # On the first step after a catch, players can cross centers
            # before this frame resolves. Score the angle they came in on.
            ox=defense_start[i][0]-carrier_start[0]
            oy=defense_start[i][1]-carrier_start[1]
            if dx*ox+dy*oy<=0 and (ox or oy):dx,dy=ox,oy
            closing=((vx-u)*dx+(vy-v)*dy)/max(.15,hypot(dx,dy))
            angle=clamp(closing/21,0,1)
            drive=(.60*self.grade(1-a,i,'Tackling')+.27*self.grade(1-a,i,'Strength')
                   +.13*self.cards[1-a][i]['def'])
            kind=self.tackle_frame(i)
            diving=(i==self.tackle and self.dive>0) or kind=='ankle'
            power=.42+.55*angle+.16*diving+.14*self.bursting(1-a,i)-.27*pace
            power+=clamp((drive-resistance)*.010,-.42,.42)
            edge=self.move_edge(i,diving,angle)
            if kind=='wrap':
                power+=.18
                edge*=.51
            elif kind=='hitstick':
                # Reward a square collision. Charging across the runner's
                # shoulder or past the target leaves almost no grip.
                direct=clamp(-(dx*u+dy*v)/max(.01,hypot(dx,dy)*hypot(u,v)),0,1)
                power+=.58*direct+.38*angle-.62
            elif kind=='strip':
                power-=.31
            elif kind=='ankle':
                power+=.27 if dx<0 else -.18
            return power-edge,i,angle
        power,i,angle=max(map(force,hits))
        help_count=min(2,len(hits)-1)
        power+=.43*help_count+.20*min(2,self.escapes)
        row=self.stats[a]
        if power<0:
            if not self.trying:row['broken']+=1
            self.last_escape=self.t
            self.escapes+=1
            for k in hits:self.stunned[k]=self.t+.66
            self.hit('broken',p,hits)
            self.note='Broken tackle'
            return None
        kind=self.tackle_frame(i)
        if kind=='wrap' and not help_count:
            return self.begin_pile(i)
        # A coordinated strip can come from a second defender. Resolve the
        # strongest strip and the collision together in just one roll.
        if help_count and not self.trying:self.stats[1-a]['gang']+=1
        if not self.trying and 3<p[0]<98 and self.drill!='duel':
            risk=power+.18*self.bursting(a,j)+.22*(self.move_frame()=='hurdle')
            security=.80*self.grade(a,j,'Carrying')+.20*self.grade(a,j,'Awareness')
            risk+=self.conditions.get('amount',0)*.08+(80-security)*.004
            if kind=='hitstick':risk+=.35*angle
            chance=clamp((risk-1)*.16,.01,.13) if risk>1 and kind!='ankle' else 0
            striker=i
            strip=max((k for k in hits if self.tackle_frame(k)=='strip'),
                      key=lambda k:self.grade(1-a,k,'Tackling'),default=None)
            if strip is not None:
                punch=.13+.0035*(self.grade(1-a,strip,'Tackling')-security)
                punch+=.04*help_count+.04*self.conditions.get('amount',0)
                if punch>chance:chance,striker=clamp(punch,.025,.32),strip
            if chance and random()<chance:
                row['fumbles']+=1
                credit(self,1-a,striker,'ff')
                q=self.d[striker]
                bounce=[clamp(p[0]-1.6-1.5*angle,.5,99),clamp(p[1]+(3 if q[1]<=p[1] else -3),.5,49.5)]
                self.start_loose('fumble',bounce,j,.40)
                self.stunned[striker]=self.t+.33
                self.note='Stripped!' if self.tackle_frame(striker)=='strip' else 'Fumble!'
                return None
        # Forward lean capped at 1.25 yards. Preserve forward progress.
        p[0]+=clamp((vx/10)*(.85-angle*.54)+.23-.34*help_count-.30*power,0,1.25)
        return i

    def pitch_target(self,preferred=None):
        if (self.loose or self.ball or self.pile or self.pocket() or self.trapped(self.runner)
                or self.pitch_count>=5 or self.t-self.pitch_time<.9 or self.move_frame() or self.t>13
                or self.drill=='duel' or self.evade>0 or self.t<self.phantom_until):return None
        p=self.o[self.runner]
        # No forward pass disguised as a lateral. Require a clear yard of
        # depth, a reachable teammate and an in-bounds receiving spot.
        choices=[i for i in self.on_field(self.attack) if not self.trapped(i)
                 and 0<self.o[i][0]<=p[0]-1 and 0<self.o[i][1]<50 and dist(self.o[i],p)<=16]
        if preferred is not None:return preferred if preferred in choices else None
        return min(choices,key=lambda i:dist(self.o[i],p),default=None)

    def pitch_back(self,preferred=None):
        i=self.pitch_target(preferred)
        if i is None:return
        self.pitch_time=self.t
        self.pitch_count+=1
        p,q=self.o[self.runner],self.o[i]
        self.start_loose('pitch',q[:],i,.11+dist(p,q)/25)
        self.note='Lateral'
        if not self.trying:self.stats[self.attack]['pitches']+=1

    def start_loose(self,kind,q,target,duration):
        self.loose=dict(kind=kind,p=self.o[self.runner][:],q=q,start=self.t,duration=duration,target=target)
        self.evade=0
        self.trick=None
        self.blocks.clear()
        self.measure_dashes(True)
        self.hit(kind,self.o[self.runner])

    def free_ball(self):
        b=self.loose
        f=clamp((self.t-b['start'])/b['duration'],0,1)
        return [round(x+(y-x)*f,2) for x,y in zip(b['p'],b['q'])]+[round(4*f*(1-f),3)]

    def recover_ball(self,dt):
        """AI pursues while users steer. Backward throws can be cut out in flight."""
        b=self.loose
        p=self.free_ball()[:2]
        pitch=b['kind']=='pitch'
        elapsed=self.t-b['start']
        landed=elapsed>=b['duration']
        choices=[]
        for s,team in ((self.attack,self.o),(1-self.attack,self.d)):
            offense=s==self.attack
            for i in self.on_field(s):
                if (self.trapped(i) if offense else self.bound[s]==i or self.t<self.stunned.get(i,-1)):continue
                if offense and i==self.runner and not landed:continue
                q=team[i]
                speed=7.1+.105*(self.cards[s][i]['speed']-55)
                manual=self.locks[s]==i if offense else self.human_defender(i)
                if manual:
                    vx,vy=self.sticks[s] if offense else self.defender_input(i)
                    q[0]=clamp(q[0]+vx*speed*dt,-9,108)
                    q[1]=clamp(q[1]+vy*speed*dt,0,50)
                gap=dist(q,p)
                # Resolve by time to ball, not iteration order.
                reach=1.32 if landed else .87
                if landed or (pitch and not offense and elapsed>=.08):
                    if gap<reach+(0 if manual else speed*dt):
                        time=(gap-reach)/speed
                        choices.append((time,-self.grade(s,i,'Awareness'),s,i))
                if manual:continue
                dx,dy=b['q'][0]-q[0],b['q'][1]-q[1]
                step=min(1,speed*dt/max(.001,hypot(dx,dy)))
                q[0]+=step*dx
                q[1]+=step*dy
        if not choices and elapsed<1.9:return
        self.loose=None
        if not choices:return self.end('Loose ball out',p[0])
        _,_,s,i=min(choices)
        if s!=self.attack:
            if not self.trying:
                self.stats[s]['recoveries']+=1
                if not pitch:self.stats[self.attack]['lost']+=1
            self.celebrate=[s,i,'RECOVERY']
            return self.end('Lateral stolen!' if pitch else 'Fumble lost!',p[0],turn=100-p[0])
        self.runner=i
        self.scramble=True
        self.evade=.12
        self.note='Lateral caught' if pitch else 'Recovered!'
        self.hit('secure',self.o[i])
