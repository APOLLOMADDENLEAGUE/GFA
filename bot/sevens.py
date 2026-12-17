"""GFA Sevens. Authoritative simulation in yards, always facing the right end zone."""
import math
import random

from collections import deque
from club_league import arrange, clamp, football
from match_ratings import match_ratings
from signatures import BY_NAME, signature
from pairs import Combos, PAIRS, THUNDER
from sevens_stats import credit
from trick_plays import TrickPlays, TRICKS, TRICK_ROUTES
from route_reads import RouteReads, DOUBLE
from contact import Contact, ARC_SPEED, TECHNIQUES
from tackling import TACKLES
from zone_match import MatchCoverage, JOBS, AUTO, MAN, RUSH_JOB, SPY, FLAT, HOOK, DEEP, ZONE_DEPTH
from catch_skills import APPROACHES, EDGE, RIP_WINDOW
from qb_moves import QuarterbackMoves, OFF_PLATFORM, DELIVERIES

R=random.SystemRandom()
# Receiver offsets relative to the ball, with fixed sideline coordinates.
FORMATIONS={
    'Spread':[[-1,6],[-2,32],[-1,44]],
    'Trips':[[-1,6],[-2,11],[-1,16]],
    'Stack':[[-1,16],[-2,34],[-4,37]],
    'Pistol':[[-1,8],[-8,25],[-1,42]],
    'Bunch':[[-2,35],[-1,39],[-3,43]],
    'Minions':[[-1,6],[-8,25],[-1,33]],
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
COVER=['Man','Shell','Blitz','Press','Cover 2','Cover 3','Quarters','Robber']
# [job, receiver or lane]. Defense is always ordered S, CBs 1–3, then line.
# A four-player game uses just the first four assignments.
_BASE_MAN=[(DEEP,2),(MAN,1),(MAN,2),(MAN,3)]
BASE_PLANS=[back+[(RUSH_JOB,0)]*3 for back in [
    _BASE_MAN,
    [(DEEP,2),(HOOK,0),(HOOK,2),(HOOK,4)],
    [(RUSH_JOB,0),*_BASE_MAN[1:]],
    _BASE_MAN,
    [(DEEP,1),(FLAT,0),(DEEP,3),(FLAT,4)],
    [(DEEP,2),(DEEP,0),(HOOK,2),(DEEP,4)],
    [(DEEP,1),(DEEP,0),(DEEP,3),(DEEP,4)],
    [(HOOK,2),*_BASE_MAN[1:]],
]]
QUARTER=45
ONLINE_QUARTER=60
FIRST_DOWN=20
PLAY_CLOCK=12
ONSIDE_ZONE=18
DASH_DURATION=.4
DASH_RECOVERY=1.15

def pick_chance(rating,hands,gap,protection=0):
    # Even matchups gain 2–4 points at the catch point. Strong hands and
    # signature powers can still beat a DB with superior ball skills.
    return clamp(.16+.02*max(0,1-gap/1.85)+(rating-hands)*.0065-protection,.05,.37)

def sticks(x):
    return min(100,x+FIRST_DOWN)

def recovery_chance(offset):
    # Accuracy is signed and computed on the server. Even a perfect kick is a long shot.
    return .12*max(0,1-abs(offset)/ONSIDE_ZONE)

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
GOALS.update({name:p['goal'] for name,p in BY_NAME.items()})
INTERMISSIONS=('midfield','call','flip','choose','decision','halftime')
DRILLS={
    'lab':('Playbook','Pick any formation. Draw routes and repeat the play.',0,0,None,35),
    'duel':('WR vs DB','Isolate receiver 1. Beat man coverage off the line.',0,4,0,38),
    'pocket':('QB accuracy','Step away from the blitz and lead the target.',0,3,2,30),
    'hands':('Contested catches','Choose your catch against press near the goal line.',0,0,3,86),
    'dash':('Dash timing','Sweep and save a burst for the second level.',0,6,1,32),
    'rush':('Pass rush','Beat the blocker and close on the QB.',1,1,0,40),
    'reads':('Option routes','Read WR1 after the snap. The corner changes leverage each rep.',0,1,0,38),
    'delivery':('QB motions','Try each throwing motion. Fake once, reset, then lead a receiver.',0,0,1,36),
    'tackle':('Open-field tackles','Set defense, steer toward the runner and time a tackle. Wrap is safest.',1,6,0,42),
    'zone':('Zone coverage','Play safety. Dashed lines show who your zone teammates pick up.',1,1,1,35),
}
BOOK=dict(tricks=TRICKS,trickRoutes=TRICK_ROUTES,version=13,drills={k:v[:2] for k,v in DRILLS.items()},offense=['Balanced','Pass first','Run heavy'],
          defense=['Balanced','Man','Zone','Blitz','Conservative'],playClock=PLAY_CLOCK,onsideZone=ONSIDE_ZONE,signatures=BY_NAME,forms=FORMATIONS,plays=PLAYS,cover=COVER,jobs=JOBS,basePlans=BASE_PLANS,goals=GOALS,abilityOvr=ABILITY_OVR)

BOOK['pairs']=PAIRS

def abilities_for(card,slot):
    # The actual assignment matters for reserves and out-of-position starters.
    p=signature(card,slot)
    if p:
        return (p['name'],'Phantom') if slot==0 and card['ovr']>=ABILITY_OVR else (p['name'],)
    if card.get('ovr',0)<ABILITY_OVR:return ()
    if slot==0:return ('Cannon','Phantom')
    return ('High Point',) if slot<4 else ('Surge',)

def stats():
    return dict(plays=0,passYds=0,rushYds=0,completions=0,attempts=0,firsts=0,sacks=0,
                picks=0,td=0,fg=0,pat=0,two=0,returns=0,returnYds=0,
                broken=0,gang=0,fumbles=0,lost=0,recoveries=0,pitches=0)

def analysis():
    return dict(targets=0,separation=0,under=0,underCaught=0,drops=0,yac=0,
                attemptsDive=0,tacklesDive=0,dashes=0,distance=0,contested=0,won=0,
                moves=0,sheds=0,dropbacks=0,pressures=0,calls=[[0,0] for _ in COVER])

def pace(card):
    return 7.1+.105*(card['speed']-55)

def window(x):
    return round(max(12,47-(100-x)*.81))

class Seven(TrickPlays, Contact, RouteReads, QuarterbackMoves, MatchCoverage):
    slots=7

    def __init__(self,sides,solo):
        self.cards=[s['players'][:self.slots] if s.get('lockedSlots') else arrange(s['players'])[:self.slots] for s in sides]
        self.original=self.cards
        self.match_cards=self.cards
        self.combos=Combos(self.cards)
        self.catch_id=0
        self.beat_id=0
        self.storm_left=[0,0]
        self.clear_sky=0.
        def grades(c):
            core=c.get('attributes') or football(c)
            return {**core,**(c.get('ratings') or match_ratings(c,core))}
        self.grades=[[grades(c) for c in team] for team in self.cards]
        self.analytics=[analysis(),analysis()]
        self.tape=[deque(maxlen=6),deque(maxlen=6)]
        self.coaching=(0,0)
        self.last_play=[None,None]
        self.last_releases=[{},{}]
        self.tempo=[False,False]
        self.drill=''
        self.rep=0
        self.climate=R.randrange(8)
        self.weather_age=0.
        self.seated={}
        self.earned_drive={}
        self.transform={}
        self.abilities=[[abilities_for(c,i) for i,c in enumerate(team)] for team in self.cards]
        self.powers=[[signature(c,i) for i,c in enumerate(team)] for team in self.cards]
        self.fps={(s,i):30 for s,row in enumerate(self.powers) for i,p in enumerate(row) if p and p.get('frames')}
        self.solo=solo
        self.score=[0,0]
        self.yards=[0,0]
        self.stats=[stats(),stats()]
        self.progress=[[{} for _ in range(self.slots)] for _ in sides]
        self.used=set()
        self.period=QUARTER if solo else ONLINE_QUARTER
        self.q=1
        self.time=self.period
        self.timeouts=[3,3]
        self.ot_drives=0
        self.start=0
        self.captains=[sorted(range(self.slots),key=lambda i:(-team[i]['ovr'],-team[i]['skill'],i))[:3]
                       for team in self.cards]
        self.coin=self.coin_call=self.winner=None
        self.votes=set()
        self.drive=1
        self.paused=self.final=False
        self.scoring=[]
        self.revision=0
        self.rules=''
        self.penalties=False
        self.locks=[None,None]
        self.kickoff(self.start,'Opening kickoff')
        if not solo:self.break_stage('midfield',4)

    def configure_rules(self,mode='',penalties=False,locks=None):
        """Apply the room settings once, before the opening snap."""
        self.penalties=penalties is True
        if isinstance(locks,(list,tuple)) and len(locks)==2:
            self.locks=[i if type(i) is int and 0<=i<self.slots and not (self.solo and side)
                        else None for side,i in enumerate(locks)]
        self.selected=self.locks[1-self.attack] or 0
        if mode not in ('sudden','redzone'):return
        self.rules=mode
        self.time=0
        self.timeouts=[0,0]
        self.attack=self.start=0 if self.solo else R.randrange(2)
        self.x=80 if mode=='redzone' else 25
        self.line=100 if mode=='redzone' else sticks(self.x)
        self.down=1
        self.note='Red Zone Royale • Each team gets a drive' if mode=='redzone' else 'Sudden Death • First TD wins'
        self.huddle()

    def break_stage(self,stage,seconds):
        # Run presentations on the match clock so a reconnect cannot replay
        # a flip, vote for an opponent, or start a possession early.
        self.stage=stage
        self.t=0
        self.play_clock=seconds
        self.votes.clear()
        self.revision+=1

    def broadcast(self,side=None,op=None):
        auto=side is None
        if self.stage=='midfield' and auto:
            self.break_stage('call',6)
        elif self.stage=='call' and (auto or side==1 and op in ('heads','tails')):
            self.coin_call=op or 'heads'
            self.coin=R.choice(('heads','tails'))
            self.winner=int(self.coin==self.coin_call)
            self.break_stage('flip',2)
        elif self.stage=='flip' and auto:
            self.break_stage('choose',6)
        elif self.stage=='choose' and (auto or side==self.winner and op in ('receive','kickfirst')):
            self.start=1-self.winner if op=='kickfirst' else self.winner
            self.break_stage('decision',2)
        elif self.stage=='decision' and auto:
            self.kickoff(self.start,'Opening kickoff')
        elif self.stage=='halftime':
            if op=='continue':self.votes.add(side)
            if auto or len(self.votes)>=(1 if self.solo else 2):
                self.kickoff(1-self.start,'Second half')

    def show(self):
        if self.stage not in INTERMISSIONS:return None
        if self.stage=='halftime':
            return dict(receiver=1-self.start,votes=sorted(self.votes),
                        last=next((r for r in reversed(self.scoring) if ' yd' in r['line']),None))
        settled=self.stage in ('choose','decision')
        return dict(captains=self.captains,call=self.coin_call,coin=self.coin if settled else None,
                    winner=self.winner if settled else None,receiver=self.start if self.stage=='decision' else None)


    def forecast(self):
        # One moving front per match. Intensity crosses four bands gradually;
        # changes in precipitation never change a ball already in flight.
        if self.storm_plays():
            return dict(wind=0,rain=True,snow=False,level=4,label='Thunderstorm',amount=1)
        if self.clear_sky>0:return dict(wind=0,rain=False,snow=False,level=0,label='Sunny',amount=0)
        if self.drill:return dict(wind=0,rain=False,snow=False,level=0,label='Training',amount=0)
        if getattr(self,'winter',False):
            strength=.66+.27*math.sin(self.weather_age/20)
            level=math.ceil(strength*4)
            return dict(wind=round(.19*math.sin(self.weather_age/17),3),rain=False,snow=True,level=level,
                        label=('Light snow','Snow','Heavy snow','Blizzard')[level-1],amount=round(strength,2))
        zone=(self.climate+self.q-1)%8
        f=(zone*24+self.weather_age)%192
        n=int(f//24)
        u=f/24-n
        def blend(values):
            return values[n]*(1-u)+values[(n+1)%8]*u
        wet=blend((0,0,0,1,.63,0,0,0))
        snow=blend((.11,0,0,0,0,0,.38,1))
        wind=blend((0,.20,.36,.50,.27,0,-.32,-.18))
        amount=max(wet,snow)
        level=math.ceil(amount*4)
        dry='Mist' if n==1 and u<.45 else 'Breezy' if abs(wind)>.18 else 'Sunny'
        names=('Light snow','Snow','Heavy snow','Blizzard') if snow else ('Light rain','Rain','Heavy rain','Downpour')
        return dict(wind=round(wind,3),rain=bool(wet),snow=bool(snow),level=level,
                    label=names[level-1] if level else dry,amount=round(amount,2))

    def reset(self,stage,seconds):
        self.reset_delivery()
        self.reset_contact()
        self.reset_releases()
        self.reset_tricks()
        self.combos.reset()
        self.stage=stage
        self.play_clock=seconds
        self.t=0
        self.form=self.play=self.call=self.selected=self.runner=0
        self.sticks=[[0,0],[0,0]]
        self.custom={}
        self.scramble=self.returning=self.trying=False
        self.ball=self.boot=self.meter=None
        self.queued=self.ready=self.aiming=self.onside=self.delay=False
        self.evade=self.dive=self.recover=0
        self.winding=False
        self.tackle=self.timeout_by=-1
        self.moves={}
        self.blocks={}
        self.triggered={}
        self.caught_at=self.catch_x=None
        self.under=self.hurried=self.diving=False
        self.dash_start={}
        self.depth=self.shade=0
        self.jobs=[(AUTO,0)]*self.slots
        self.alignments={}
        self.dive_vector=(0,0)
        self.locked_at=None
        self.support={}
        self.approach='auto'
        self.catch_kind=''
        self.catch_slot=None
        self.catch_offset=0
        self.motion=None
        self.shifted={}
        self.disguise=-1
        self.pass_gap=0
        self.frames=deque(maxlen=18)
        self.zone_matches=None
        self.error=self.bias=0
        self.celebrate=None
        self.beat=None
        self.hammer_mode=0
        self.struck=None
        self.seal=None
        self.conditions=self.forecast()
        self.foot=None
        self.bench=None
        self.hex_pick=[None,None]
        self.bound=[None,None]
        self.lane=1
        self.charges=[[2]*self.slots for _ in range(2)]
        self.last_dash=[[-10.]*self.slots for _ in range(2)]
        self.reads=set()
        self.cards=self.match_cards
        self.cage=self.portal=None
        self.route_bonus=[0.]*self.slots
        self.phantom_until=0
        self.launch=0

    def huddle(self,trying=False,winding=False):
        self.reset('huddle',16 if self.solo else PLAY_CLOCK)
        self.selected=self.locks[1-self.attack] or 0
        self.winding=winding and not trying and self.q<=4 and not self.rules
        self.trying=trying
        if trying:self.conditions=self.forecast()
        self.form=R.randrange(5) if self.solo and self.attack else 0
        self.play=R.randrange(8) if self.solo and self.attack else 0
        self.call=R.randrange(len(COVER)) if self.solo and not self.attack else 0
        self.ai_throw=R.uniform(1.15,2.48)
        self.bias=self.tendency(self.attack)
        if self.solo:self.choose_call()
        last=self.last_play[self.attack]
        if self.tempo[self.attack] and last and not trying:
            self.form,self.play,paths=last
            self.custom={i:[[self.x+x,y] for x,y in pts] for i,pts in paths.items()}
        if not trying and self.drill not in ('duel','reads'):self.prepare_bench()
        self.plan_releases(self.tempo[self.attack] and last and not trying)
        self.set_lines()

    def prepare_bench(self):
        s=self.attack
        for i in range(1,self.slots):
            rule=self.signature_rule(s,i)
            if i==self.locks[s] or not rule.get('bench'):continue
            if self.seated.get(s)==self.drive or (self.earned_drive.get(s,self.drive)<self.drive
                    and self.charged(s,i,rule['name'])):
                self.bench=i
                break

    def caster(self,s):
        if self.trying or self.drill=='duel':return None
        return next((i for i,p in enumerate(self.powers[s]) if p and p.get('chains')
                     and self.charged(s,i,p['name'])),None)

    def special_snap(self):
        s=self.attack
        if self.bench is not None:
            i=self.bench
            self.seated[s]=self.drive
            self.used.add((s,i,'Six Strong'))
            self.triggered[s,i]='Six Strong'
            self.cards=[list(team) for team in self.match_cards]
            for j,c in enumerate(self.cards[s]):
                if j!=i:self.cards[s][j]={**c,**{k:c[k]+18 for k in ('skill','speed','def','power') if k in c}}
        for side,target in enumerate(self.hex_pick):
            if target is None:continue
            i=self.caster(side)
            if i is not None:
                self.used.add((side,i,'Rune Prison'))
                self.triggered[side,i]='Rune Prison'
                self.bound[1-side]=target

    def frame_catch(self,s,i):
        # Refresh the match baseline and the current snap separately so that
        # a temporary Six Strong boost cannot be carried into the next play.
        self.fps[s,i]+=10
        self.progress[s][i]['Frame Rate']=(self.fps[s,i]-30)//10
        grades={k:v+1 for k,v in self.grades[s][i].items()}
        self.grades[s][i]=grades
        def raised(teams):
            updated=[list(team) for team in teams]
            c=teams[s][i]
            changed={k:c[k]+1 for k in ('skill','speed','def','power') if k in c}
            updated[s][i]={**c,**changed,'attributes':{k:grades[k] for k in c.get('attributes',grades)},
                           'ratings':{k:grades[k] for k in c.get('ratings',())}}
            return updated
        boosted=self.cards is not self.match_cards
        self.match_cards=raised(self.match_cards)
        self.cards=raised(self.cards) if boosted else self.match_cards

    def storm_plays(self):
        if self.stage not in ('huddle','live') or self.trying or self.returning:return 0
        s=self.attack
        if not self.signature_rule(s,0).get('storm'):return 0
        if self.stage=='live':return self.storm_left[s]+1 if self.magic(s,0).get('storm') else 0
        return self.storm_left[s] or (2 if self.charged(s,0,'Mjolnir') else 0)

    def storm_snap(self):
        s=self.attack
        if self.activate(s,0,'Mjolnir'):self.storm_left[s]=2
        if not self.storm_left[s]:return
        self.storm_left[s]-=1
        self.triggered[s,0]='Mjolnir'
        self.conditions=self.forecast()
        if self.hammer_mode==1:
            # A direct strike prefers an actual rusher over a coverage player.
            targets=[i for i in self.on_field(1-s) if i!=self.bound[1-s]]
            if targets:
                i=min(targets,key=lambda j:(self.job(j)[0]!=RUSH_JOB,distance(self.d[j],self.o[0])))
                self.struck=i
                self.stunned[i]=self.t+1.25
        elif self.hammer_mode==2:
            self.evade=1.

    def flight_run(self):
        return (self.stage=='live' and self.hammer_mode==2 and self.scramble and not self.runner and self.t<1
                and self.magic(self.attack,0).get('storm',False))

    def interception(self,k,point,note='Intercepted!'):
        self.earn(1-self.attack,k,'Lockdown')
        return super().interception(k,point,note)

    def seal_pass(self):
        # Jump the assigned route, or a ball thrown within the defender's
        # five-yard zone. Resolve from the same landing point all clients see.
        s=1-self.attack
        receiver,start,_,point,duration=self.ball
        if self.seal is None:
            for i in self.on_field(s):
                if i==self.bound[s] or not self.magic(s,i).get('lockdown'):continue
                if self.job(i)!=(MAN,receiver) and distance(self.d[i],point)>5:continue
                self.seal=(i,self.d[i][:],point,max(self.t,start+duration-.36))
                break
        if self.seal is None:return False
        i,origin,point,begin=self.seal
        if self.t<begin:
            # Follow the developing route until the short diving animation.
            self.seal=(i,self.d[i][:],point,begin)
            return False
        end=start+duration
        f=1 if self.t>=end else (self.t-begin)/(end-begin)
        self.d[i][:]=[x+(y-x)*f for x,y in zip(origin,point)]
        if self.t<end:return False
        self.interception(i,point,'Lockdown • Diving interception!')
        return True

    def seal_view(self):
        if self.seal is None:return None
        i,_,point,begin=self.seal
        if self.stage=='live' and self.ball and self.t>=begin:
            f=clamp((self.t-begin)/max(.001,self.ball[1]+self.ball[4]-begin),0,1)
        elif self.stage=='whistle' and self.celebrate==[1-self.attack,i,'PICK'] and self.t<.55:f=1
        else:return None
        return [i,round(point[0],2),round(point[1],2),round(f,3)]

    def tornado(self):
        return (self.stage=='live' and self.caught_at is not None and self.runner==self.catch_slot
                and not self.loose and self.magic(self.attack,self.runner).get('tornado')
                and self.t<self.caught_at+self.magic(self.attack,self.runner)['burst'])

    def grade(self,s,i,key):
        bonus=18 if s==self.attack and self.bench is not None and i!=self.bench else 0
        if self.magic(s,i).get('transform'):bonus+=14
        return self.grades[s][i][key]+bonus

    def style(self,s,i):
        return self.cards[s][i].get('styles',('',''))[int(s!=self.attack)]

    def practice(self,drill):
        self.drill=drill
        self.rep+=1
        _,_,self.attack,play,call,self.x=DRILLS[drill]
        self.line,self.down,self.time=sticks(self.x),1,self.period
        self.tempo=[drill=='lab',False]
        self.huddle()
        self.play_clock=90
        self.conditions=self.forecast()
        if not self.tempo[0] or not self.last_play[0]:self.play=play
        if call is not None:self.call=call
        if drill=='rush':
            self.selected=5
            self.ai_throw=3.3
        if drill=='hands':self.depth=-1
        if drill=='reads':
            # Present the same branch choices as live coverage. The actual
            # read still happens after the snap from the corner's footwork.
            turn=(self.rep-1)%3
            self.call=(5,0,3)[turn]
            self.alignments[1]=[[self.x+15,6],[self.x+4,1],[self.x+2,6]][turn]
            self.call_release(1,dict(style=0,option=True))
        if drill=='delivery':self.select_delivery(self.rep%len(DELIVERIES))
        if drill=='zone':
            # Rotate between verticals, crossing routes and a sideline flood.
            self.form,self.play,self.call=((0,1,1),(1,2,5),(0,3,4))[(self.rep-1)%3]
            self.ai_throw=1.68
        if drill=='tackle':
            # Give the user the first shot at the runner before help arrives.
            self.form=0
            self.play=6 if self.rep%2 else 7
            self.alignments={i:[self.x+16,5+6*i] for i in range(1,self.slots)}
            self.alignments[0]=[self.x+8,27 if self.play==6 else 25]
        self.note=DRILLS[drill][0]
        self.set_lines()

    def coach(self,settings):
        def option(key):
            n=settings.get(key)
            return n if type(n) is int and 0<=n<len(BOOK[key]) else 0
        self.coaching=option('offense'),option('defense')

    def urgent(self,s):
        return self.q in (2,4) and self.time<=min(24,self.period/2) and self.score[s]<=self.score[1-s]

    def tendency(self,s):
        recent=self.tape[s]
        if len(recent)<3:return 0
        return sum(1 if d>=16 else -1 if d<=8 else 0 for d in recent)/len(recent)

    def choose_call(self):
        attack,defense=self.coaching
        if not self.attack:
            if defense:self.call=R.choice({1:(0,0,7,3),2:(1,4,5,6),3:(2,2,2,3),4:(1,5,6,1)}[defense])
            if defense==4:self.depth=1
            if self.bias>.45 or self.down>=3 and self.line-self.x>=14:self.call=R.choice((1,5,6))
            elif self.bias<-.45:self.call=R.choice((0,2,3))
            return
        if self.urgent(1) or self.down>=3 and self.line-self.x>=10:
            self.play=R.choice((1,3,5,3,0))
            self.ai_throw=R.uniform(1.36,1.88 if self.urgent(1) else 2.38)
        elif self.bias>.52:self.play=R.choice((2,4,6))
        elif self.bias<-.52:self.play=R.choice((3,5,1))
        elif attack==1:self.play=R.choice((0,1,2,3,5,1,4))
        elif attack==2:self.play=R.choice((6,7,6,4,2,6,7))

    def kickoff(self,receiver,note):
        # The receiving team travels right, as it will throughout its drive.
        self.reset('kickoff',10)
        self.tempo=[False,False]
        self.attack=receiver
        self.selected=self.locks[1-receiver] or 0
        self.x,self.line,self.down=25,sticks(25),1
        self.note=note
        self.runner=max(range(1,4),key=lambda i:self.speed(i))
        self.o=[[15,25],[12,8],[5,25],[12,42],[26,13],[29,25],[26,37]]
        self.o[2],self.o[self.runner]=self.o[self.runner],[4,25]
        self.d=[[67,25],[65,5],[65,15],[65,21],[65,29],[65,35],[65,45]]
        self.returning=self.scramble=True

    def conversion(self):
        self.reset('try',14)
        self.selected=self.locks[1-self.attack] or 0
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
        return (name in self.abilities[s][i] and not self.signature_rule(s,i).get('frames')
                and not self.trying and not self.returning and (s,i,name) not in self.used
                and self.progress_for(s,i,name)>=self.goal(s,i,name))

    def earn(self,s,i,name,count=1):
        if self.trying or self.returning or name not in self.abilities[s][i]:return
        if name=='Six Strong':self.earned_drive.setdefault(s,self.drive)
        p=self.progress[s][i]
        p[name]=min(self.goal(s,i,name),p.get(name,0)+count)

    def signature_rule(self,s,i):
        return self.powers[s][i] or {}

    def goal(self,s,i,name):
        p=self.signature_rule(s,i)
        return p['goal'] if p.get('name')==name else GOALS[name]

    def move_name(self,s,i,normal):
        return self.signature_rule(s,i).get('name',normal)

    def magic(self,s,i):
        if (s,i) in self.triggered and self.triggered[s,i] in BY_NAME:
            return self.signature_rule(s,i)
        return {}

    def activate(self,s,i,name):
        if not self.charged(s,i,name):return False
        rule=self.signature_rule(s,i)
        if rule.get('chains') or rule.get('bench'):return False
        # A manually blitzing receiver must not spend a charged offensive
        # ability when a blocker picks them up.
        if s!=self.attack and rule.get('role') in ('QB','WR'):return False
        if (rule.get('cage') or rule.get('lockdown')) and s==self.attack:return False
        if rule.get('storm') and (s!=self.attack or self.stage!='live' or self.t>0):return False
        if rule.get('flash') and not self.bursting(s,i):return False
        if rule.get('transform') and (self.stage!='live' or self.t>0):return False
        self.used.add((s,i,name))
        self.triggered[s,i]=name
        return True

    def active(self,s,i):
        if self.stage!='live':return False
        name=self.triggered.get((s,i))
        if name in BY_NAME:
            p=self.magic(s,i)
            if p.get('transform') or p.get('bench') or p.get('chains') or p.get('storm') or p.get('lockdown'):return True
            if p.get('sweep') and self.play==6:return self.runner==i and self.t<p['burst']
            if p.get('cage'):return self.t<1.25
            if p.get('flash'):return self.bursting(s,i) and self.last_dash[s][i]==self.flash_at
            if i>=4:return self.t<3.5 and not self.ball
            if self.ball:return True
            p=self.magic(s,i)
            return (self.caught_at is not None and
                    self.t<self.caught_at+max(p.get(k,0) for k in ('phase','burst','chill')))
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
        if self.stage=='huddle' and self.caster(s)==i:return 2
        rule=self.signature_rule(s,i)
        offense=i<4 and not (rule.get('cage') or rule.get('lockdown'))
        if (self.stage in ('huddle','live') and (s==self.attack)==offense
                and any(self.charged(s,i,name) for name in names)):return 2
        return 1

    def can_minions(self):
        return self.cards[self.attack][0].get('id')=='event:quan'

    def minions(self):
        return self.form==5 and self.can_minions()

    def receivers(self):
        if self.drill=='duel':return [1]
        eligible=[1,2,3]+([i for i in range(4,self.slots) if i in self.custom] if self.minions() else [])
        if self.passer and self.pocket():eligible=[0]+[i for i in eligible if i!=self.passer]
        return [i for i in eligible if i!=self.bench and i!=self.bound[self.attack]]

    def trapped(self,i):
        return i in (self.bench,self.bound[self.attack]) or self.cage==i and self.t<1.25

    def power(self):
        qb=self.cards[self.attack][self.passer]
        return min(100,qb.get('power',qb['skill'])+(5 if self.minions() else 0))

    def reach(self):
        if self.passer:return round(26+(self.power()-55)*.6)
        name=self.move_name(self.attack,0,'Cannon')
        bonus=12 if name=='Cannon' else self.signature_rule(self.attack,0).get('range',0)
        return round(30+(self.power()-55)*.68)+(bonus if self.charged(self.attack,0,name) else 0)

    def job(self,i):
        return self.jobs[i] if self.jobs[i][0]!=AUTO else BASE_PLANS[self.call][i]

    def jammers(self,receiver):
        if self.call!=3:return ()
        return tuple(i for i in self.on_field(1-self.attack)
                     if self.bound[1-self.attack]!=i and self.job(i)==(MAN,receiver))

    def valid_job(self,pair):
        if not isinstance(pair,list) or len(pair)!=2:return False
        job,target=pair
        if type(job) is not int or type(target) is not int or not 0<=job<len(JOBS):return False
        return 0<=target<(self.slots if job==MAN else 5 if job in ZONE_DEPTH else 1)

    def defense_call(self,op,n,data):
        if self.ready:return
        if op=='ready':
            self.ready=True
            return
        if type(n) is not int:return
        if op=='jamRead' and self.call==3 and 0<=n<=DOUBLE:
            self.jam_read=n
            return
        if op=='disguise' and -1<=n<len(COVER):
            self.disguise=n
            self.alignments.clear()
        elif op=='assign' and 0<=n<self.slots:
            pair=[data.get('job'),data.get('target',0)]
            if not self.valid_job(pair):return
            self.jobs[n]=tuple(pair)
            self.alignments.pop(n,None)
        elif op in ('defend','scheme') and 0<=n<len(COVER):
            if op=='scheme':
                # A partial or malformed import must leave the existing defense intact.
                jobs=data.get('jobs')
                shade,depth=data.get('shade'),data.get('depth')
                if any(type(a) is not int or abs(a)>1 for a in (shade,depth)):return
                if not isinstance(jobs,list) or len(jobs)!=self.slots or not all(map(self.valid_job,jobs)):return
                front=data.get('disguise',-1)
                if type(front) is not int or not -1<=front<len(COVER):return
                self.disguise=front
                self.jobs=list(map(tuple,jobs))
                self.shade,self.depth=shade,depth
            else:self.jobs=[(AUTO,0)]*self.slots
            self.call=n
            if n!=3:self.jam_read=0
            self.alignments.clear()
        elif op in ('depth','shade') and n in (-1,0,1):
            setattr(self,op,n)
        else:return
        self.set_lines()

    def move_before_snap(self,dt):
        if self.motion:
            i,target=self.motion
            y=self.o[i][1]
            step=self.speed(i)*dt
            self.shifted[i]=y+clamp(target-y,-step,step)
            if abs(target-y)<=step:self.motion=None
            self.set_lines()
            self.revision+=1
        for i in self.on_field(1-self.attack):
            vx,vy=self.defender_input(i)
            if not vx and not vy:continue
            p=self.d[i]
            prev=p[:]
            step=dt*pace(self.cards[1-self.attack][i])
            cushion=-1 if self.penalties and not self.trying else 1
            p[0]=clamp(p[0]+vx*step,self.x+cushion,108)
            p[1]=clamp(p[1]+vy*step,0,50)
            if p!=prev:
                # The arena suppresses unchanged huddles, including those with
                # a held stick. Publish each position change to all viewers.
                self.revision+=1
                self.alignments[i]=p[:]

    def set_lines(self):
        x=self.x
        formation=list(FORMATIONS.values())[self.form]
        self.o=[[x-4,25]]+[[x+dx,y] for dx,y in formation]+[[x-1,y] for y in (20,25,30)]
        self.d=[[x+1,25+(i-5)*5] for i in range(self.slots)]
        if self.play==6 and not self.minions():self.o[2]=[x-4,27]
        for i,y in self.shifted.items():self.o[i][1]=y
        self.trick_alignment()
        masked=self.disguise>=0 and self.stage=='huddle'
        front=self.disguise if masked else self.call
        for i in range(self.slots):
            if i in self.alignments:
                self.d[i]=self.alignments[i][:]
                continue
            role,target=BASE_PLANS[front][i] if masked else self.job(i)
            if role==MAN and target:
                self.d[i]=[x+(2 if front==3 else 5),self.o[target][1]]
            elif role==SPY or role==MAN:
                self.d[i]=[x+6,25]
            elif role in ZONE_DEPTH:
                self.d[i]=[x+ZONE_DEPTH[role],5+target*10]
            elif i<4:
                self.d[i]=[x+4,25] if not i else [x+3,self.o[i][1]]
            if i<4 or role!=RUSH_JOB:
                self.d[i][0]=clamp(self.d[i][0]+self.depth*3,self.x+1,108)
                self.d[i][1]=clamp(self.d[i][1]+self.shade*3,1,49)
        self.origins=[p[:] for p in self.o]
        self.paths=[]
        choices=list(PLAYS.values())[self.play]+([[],[],[]] if self.minions() else [])
        for i,points in enumerate(choices,1):
            ox,oy=self.o[i]
            path=self.custom.get(i,[[ox+dx,oy+dy] for dx,dy in points])
            self.paths.append([[clamp(px,x-8,107),clamp(py,1,49)] for px,py in path])

        self.trick_routes()
        if self.trick_id or self.play>=6:self.releases.clear()

    def speed(self,i):
        return pace(self.cards[self.attack][i])*(1.05 if i==0 and self.minions() else 1)

    def path(self,i,t):
        if i==self.locks[self.attack]:
            x,y=self.o[i]
            dx,dy=self.sticks[self.attack]
            step=max(0,t-self.t)*self.speed(i)*self.boost(self.attack,i)
            return [clamp(x+dx*step,-9,108),clamp(y+dy*step,.1,49.9)]
        # Integrate the extra route distance so the receiver never snaps back.
        last=self.last_dash[self.attack][i]
        remaining=last+DASH_DURATION-self.t
        bonus=self.route_bonus[i]+(self.boost(self.attack,i)-1)*max(0,min(t-self.t,remaining))
        if t>self.t:bonus+=self.release_stride(i,self.t,t)
        # The opening burst and a dash overlap rather than multiply.
        extra=self.combos.boost(self,self.attack,i)
        if extra:bonus+=extra*max(0,min(t,2)-self.t-max(0,remaining))
        # Charge for cuts, not for subdividing straight segments.
        a=self.grade(self.attack,i,'Routes')
        release=(100-a)*(.004 if self.jammers(i) else .0016)
        agility=a*.75+self.grade(self.attack,i,'Agility')*.25
        stride=self.speed(i)*max(0,t+bonus-release)
        path=self.receiver_path(i)
        start=self.origins[i]
        for j,end in enumerate(path):
            length=distance(start,end)
            if stride<length or j==len(path)-1:return route(start,[end],stride)
            stride-=length
            nxt=path[j+1]
            run=distance(end,nxt)
            if length*run>.0001:
                cosine=sum((end[k]-start[k])*(nxt[k]-end[k]) for k in (0,1))/(length*run)
                cost=(1-clamp(cosine,-1,1))**.5*max(0,100-agility)*.068
                if stride<cost:return end[:]
                stride-=cost
            start=end
        return start[:]

    def heat(self):
        if self.drill=='duel' or not self.pocket() or self.stage!='live':return 0
        threats=[distance(p,self.o[self.runner]) for i,p in enumerate(self.d) if not self.engaged(i) and i!=self.bound[1-self.attack]
                 and self.t>=self.stunned.get(i,-1)]
        return clamp((6.4-min(threats,default=10))/4.9,0,1)

    def observe(self):
        self.frames.append((self.t,[tuple(p) for p in self.o]))

    def coverage_read(self,i):
        # Use the snap assignment, not the shell shown in the huddle or the
        # player's lineup slot. A benched receiver frees his man to play hook.
        role,j=self.job(i)
        if role==MAN and j==self.bench:role,j=HOOK,2
        side=1-self.attack
        iq=self.grade(side,i,'Awareness')
        if role in ZONE_DEPTH:skill=self.grade(side,i,'Zone coverage')
        elif role==MAN and j:skill=self.grade(side,i,'Man coverage')
        else:return role,j,iq,1  # Rushers and QB spies keep normal reads and pace.
        return role,j,.4*iq+.6*skill,1+clamp((skill-80)*.0016,-.05,.035)

    def adjust_route(self,i,dt):
        point=self.path(i,self.t)
        iq=self.grade(self.attack,i,'Awareness')
        off_script=self.o[self.runner][1]-25
        done=distance(point,self.receiver_path(i)[-1])<.12
        if not done and not (abs(off_script)>5 and self.t>1.38) and i not in self.support:return point
        if i not in self.support or self.t>=self.support[i][0]:
            x,y=point
            margin=clamp((iq-42)/55,.13,1)
            drift=clamp(off_script*.68,-8,8)
            if self.down>=3 and 0<self.line-x<7:x=self.line+1
            if self.urgent(self.attack) and (y<12 or y>38):drift=-7 if y<12 else 7
            spots=[[clamp(x+dx,self.x-4,106),clamp(y+drift+dy,1,49)]
                   for dx,dy in ((0,0),(0,-5),(0,5),(4,0),(-2,0))]
            style=self.style(self.attack,i)
            def value(q):
                space=min(distance(q,p) for p in (self.d[1:2] if self.drill=='duel' else self.d[:4]))
                lean={'Deep threat':(q[0]-x)*.35,'Slot receiver':abs(q[1]-y)*.2,
                      'Route technician':.32*space,'Possession':-abs(self.line-q[0])*.18}.get(style,0)
                return lean+space*margin-distance(q,point)*.28+(1 if self.down>=3 and q[0]>=self.line else 0)
            self.support[i]=(self.t+.26+(1-margin)*.5,max(spots,key=value))
        result=self.o[i][:]
        chase(result,self.support[i][1],self.speed(i)*self.boost(self.attack,i),dt)
        return result

    def read_field(self):
        grade=self.grade(self.attack,0,'Awareness')
        def score(j):
            p=self.o[j]
            gap=min(distance(p,q) for q in self.d)
            depth=p[0]-self.x
            risk=clamp((grade-47)/53,.1,1)
            value=clamp(gap,0,10)*(.65+.4*risk)
            value+=min(25,depth)*(.19 if self.urgent(self.attack) else .062)
            if self.down>=3 and p[0]>=self.line-4:value+=risk*3.5
            if self.urgent(self.attack) and min(p[1],50-p[1])<9:value+=1.6*risk
            if distance(p,self.o[self.runner])>self.reach():value-=6
            return value+R.uniform(0,1.5-risk)
        target=max(self.receivers(),key=score)
        gap=min(distance(self.o[target],q) for q in self.d)
        if gap<2.5 and self.down<4 and self.heat()>.48 and grade>77:
            self.attempt(self.heat())
            return self.end('Thrown away')
        if gap<(3.8 if self.style(self.attack,0)=='Scrambler' else 3) and self.line-self.x<8 and self.heat()<.16 and not self.urgent(self.attack):
            return self.start_run()
        self.throw(target)

    def bursting(self,s,i):
        return self.stage=='live' and self.t-self.last_dash[s][i]<DASH_DURATION

    def can_dash(self,s,i):
        if s==self.attack and i==self.passer and self.delivery_busy():return False
        if self.pile or s!=self.attack and self.tackle_frame(i):return False
        if s==self.attack and self.exchanging() and i in (0,self.exchange_slot):return False
        if self.loose or (s==self.attack and i==self.runner and self.move_frame()):return False
        if self.t-self.leaps.get((s,i),-10)<.54 or s==self.attack and self.diving_for_pass(i):return False
        if s!=self.attack and self.t<self.stunned.get(i,-1):return False
        if self.bound[s]==i or (s==self.attack and i==self.bench):return False
        if self.stage!='live' or not self.charges[s][i] or self.t-self.last_dash[s][i]<DASH_RECOVERY:return False
        if s!=self.attack and (self.engaged(i) or (i==self.tackle and self.recover>0)):return False
        return True

    def dash(self,s,i):
        if self.can_dash(s,i):
            self.charges[s][i]-=1
            if not self.trying and not self.returning:
                self.analytics[s]['dashes']+=1
                self.dash_start[s,i]=(self.o if s==self.attack else self.d)[i][:]
            self.last_dash[s][i]=self.t
            if s==self.attack and self.signature_rule(s,i).get('flash') and (s,i) not in self.triggered:
                self.activate(s,i,self.move_name(s,i,''))
                if self.magic(s,i):self.flash_at=self.t

    def measure_dashes(self,flush=False):
        for (s,i),start in list(self.dash_start.items()):
            if flush or not self.bursting(s,i):
                p=(self.o if s==self.attack else self.d)[i]
                self.analytics[s]['distance']+=round(distance(start,p),2)
                del self.dash_start[s,i]

    def ai_dash(self,s,i,reason,quality=1):
        if self.locks[s]==i:return
        # Roll once for each situation, not once per frame. A failed read is
        # meaningful even at high tick rates. Leave manually selected players alone.
        if s==self.attack:
            if self.locks[s] is None and not (self.solo and s==1) and i==self.runner:return
        elif self.human_defender(i):return
        key=(s,i,reason)
        if key in self.reads or not self.can_dash(s,i):return
        self.reads.add(key)
        iq=clamp((.68*self.cards[s][i]['ovr']+.32*self.grade(s,i,'Awareness')-50)/50,0,1)
        if reason=='separate' and self.charges[s][i]==1 and self.down<3:quality*=1-.52*iq
        if R.random()<(.26+.7*iq)*quality:self.dash(s,i)

    def control(self,side):
        if self.locks[side] is not None:return self.locks[side]
        if side!=self.attack:return self.selected
        return self.ball[0] if self.ball and self.stage=='live' else self.runner

    def boost(self,s,i):
        if not self.bursting(s,i):return 1+self.combos.boost(self,s,i)
        if s==self.attack:
            return 2.84 if self.magic(s,i).get('flash') and self.last_dash[s][i]==self.flash_at else 1.42
        return 1.22 if i>=4 or i in self.blocks else 1.34

    def can_timeout(self):
        return not self.rules and not self.drill and self.timeout_by<0 and ((self.stage=='huddle' and not self.trying)
                                    or (self.stage=='whistle' and self.winding and self.time>0))

    def timeout(self,side):
        if not self.timeouts[side] or not self.can_timeout():return
        self.timeouts[side]-=1
        self.timeout_by=side
        self.winding=False
        if self.stage=='huddle':
            self.queued=self.ready=False
            self.locked_at=None
            self.meter=None
            self.t=0
        else:self.t=0

    def lock_offense(self,op):
        # The offense cannot change its call once locked. Only the huddle
        # timer continues until the opposing coach sets the defense.
        self.queued=op
        self.revision+=1
        self.locked_at=self.t
        self.winding=False

    def wait_defense(self):
        return bool(self.stage=='huddle' and self.queued and not self.ready and (not self.solo or self.attack))

    def deadline(self):
        # A very late offense lock still gives the defense three seconds.
        # Repeated input cannot extend this deadline.
        if self.wait_defense():return max(self.play_clock,self.locked_at+3)
        return self.play_clock

    def kick_input(self,op,n):
        # The caller has already checked possession and play state.
        if self.stage=='kickoff' and self.meter is None and op=='onside' and self.q<5:
            self.onside=bool(n)
        elif self.stage=='kickoff' and self.meter is None and op=='lane' and 0<=n<=2:self.lane=n
        elif self.stage=='try' and op=='two' and self.meter is None:self.two()
        elif op=='cancel' and self.stage!='kickoff':self.meter=None
        elif op=='meter' and self.meter is None:
            self.meter=round(self.t,3)
            self.foot=None
        elif op=='power' and self.meter is not None and self.foot is None:
            self.foot=round(50-50*math.cos((self.t-self.meter)*math.pi/.85))
            self.meter=round(self.t,3)
        elif op=='kick' and self.meter is not None and self.foot is not None:
            # Ignore client accuracy. Start on a post, sweep through center.
            offset=100*math.cos((self.t-self.meter)*2.65)
            self.meter=None
            if self.stage=='huddle':
                self.lock_offense('kick')
                self.launch=offset
            else:self.kick('pat' if self.stage=='try' else 'kickoff',offset)

    def switch_defender(self):
        # Pick a playable angle, without moving the selected defender or
        # reading the ball carrier's stick. A pass has a fixed landing point.
        side=1-self.attack
        target=self.ball[3] if self.ball else self.trick_lob['q'] if self.trick_lob else self.o[self.runner]
        chasing=self.tackle_play()
        ahead=[min(100,target[0]+2.5),target[1]]
        def available(i):
            if i in (self.selected,self.bound[side]) or self.t<self.stunned.get(i,-1):return False
            if self.engaged(i) or self.tackle_frame(i):return False
            if self.pile and (i==self.pile['lead'] or i in self.pile['helpers']):return False
            return not (self.seal and i==self.seal[0] and self.t>=self.seal[3])
        def angle(i):
            gap=distance(self.d[i],target)
            # A defender already in wrap range beats an upfield pursuit angle.
            if not chasing or gap<=TACKLES['wrap'].reach:return (0,gap)
            return (1,distance(self.d[i],ahead))
        options=(i for i in self.on_field(side) if available(i))
        self.selected=min(options,key=angle,default=self.selected)

    def input(self,side,op,n=-1,data=None):
        data=data or {}
        atk=side==self.attack
        if self.final or side not in (0,1) or not isinstance(op,str):return
        self.revision+=1
        if self.drill and side==0:
            if op=='finish':
                self.measure_dashes(True)
                self.final=True
                return
            if op in ('tempo','kick','meter','punt','timeout'):return
            if self.drill=='duel' and (op=='play' and n>=6 or op=='route' and n!=1):return
        if op=='pause' and self.solo:
            self.paused=bool(n)
            self.sticks=[[0,0],[0,0]]
            self.aiming=False
            return
        if self.paused:return
        if self.stage in INTERMISSIONS:return self.broadcast(side,op)
        if self.rules and op in ('meter','kick','power','punt'):return
        lock=self.locks[side]
        if op=='lock':
            if (self.solo and side==0 and self.stage=='huddle' and not self.drill
                    and lock is None and type(n) is int and 0<=n<self.slots
                    and not (atk and n==self.bench)):
                self.locks[side]=n
                if not atk:self.selected=n
            return
        if lock is not None and op in ('select','switch'):return
        if op=='timeout':return self.timeout(side)
        if op=='tempo' and atk and not self.trying and not self.returning and self.stage in ('huddle','whistle'):
            self.tempo[side]=bool(n)
            return
        if self.stage in ('try','kickoff'):
            if atk==(self.stage=='try'):self.kick_input(op,n)
            return
        if self.stage not in ('huddle','live'):return
        if op=='move':
            x,y=axis(data.get('x'),1),axis(data.get('y'),1)
            length=max(1,math.hypot(x,y))
            self.sticks[side]=[x/length,y/length]
        if not atk and op=='select' and 0<=n<self.slots and self.recover<=0:
            self.selected=n
        if self.stage=='huddle':
            if (atk and self.queued) or (not atk and self.ready):return
            if op=='rune' and self.caster(side) is not None:
                if n==-1:self.hex_pick[side]=None
                elif 0<=n<self.slots and (atk or n!=self.bench):self.hex_pick[side]=n
                return
            if not atk:
                self.defense_call(op,n,data)
            elif op in ('meter','cancel','power','kick'):
                if self.x>=57 and not self.trying:
                    if op=='meter' and self.trick_id:self.call_trick(0)
                    self.kick_input(op,n)
            elif self.meter is not None:return
            elif op=='delivery':
                if lock is None or lock==self.passer:self.select_delivery(n)
            elif op=='release':return self.call_release(n,data)
            elif op=='trick':return self.call_trick(n)
            elif op=='hammer' and type(n) is int and n in (0,1,2) and self.storm_plays():
                if n==2 and self.trick_id:self.call_trick(0)
                self.hammer_mode=n
            elif op=='motion' and not self.trick_id and not self.drill and self.play<6 and type(n) is int and n in (1,2,3) and n in self.receivers():
                lane=data.get('lane')
                if type(lane) is int and 0<=lane<=4:self.motion=(n,5+lane*10)
            elif op in APPROACHES:
                self.approach=op
            elif op in ('snap','punt'):
                if op=='punt' and (self.down!=4 or self.trying):return
                self.lock_offense(op)
            elif op=='form' and 0<=n<len(FORMATIONS) and (n!=5 or self.can_minions()):
                self.trick_id=0
                self.form=n
                self.custom.clear()
                self.releases.clear()
                self.motion=None
                self.shifted.clear()
                self.set_lines()
            elif op=='play' and 0<=n<len(PLAYS):
                self.trick_id=0
                self.play=n
                self.custom.clear()
                self.releases.clear()
                self.motion=None
                self.shifted.clear()
                self.set_lines()
            elif op=='route' and n!=self.bench and 1<=n<=(6 if self.minions() else 3) and self.play<6:
                pts=data.get('points')
                if not isinstance(pts,list) or len(pts)>32:return
                path=[]
                for p in pts:
                    if not isinstance(p,list) or len(p)!=2:return
                    path.append([self.x+axis(p[0],50),axis(p[1],50)])
                self.trick_id=0
                if path:self.custom[n]=path
                else:self.custom.pop(n,None)
                if n in self.releases:
                    self.call_release(n,dict(style=self.releases[n][0],option=False))
                self.set_lines()
            return
        if self.stage!='live':return
        if self.bound[side]==self.control(side) and op not in ('switch','select'):return
        if self.loose:return
        if self.pile and op!='switch':return
        if not atk and self.tackle_frame(self.selected) and op!='switch':return
        if op in ('catchDive','rip','pick','swat'):return self.ball_skill(side,op)
        if op=='jump':return self.jump(side,self.control(side))
        if op=='dash':
            return self.dash(side,self.control(side))
        if not atk:
            if op in TACKLES:return self.commit_tackle(op)
            if op in ('spin','swim','speed','bull') and self.recover<=0:self.rush_move(self.selected,op)
            if op=='switch' and self.recover<=0:self.switch_defender()
            if (op=='dive' and self.recover<=0 and not self.engaged(self.selected)
                    and self.t-self.leaps.get((side,self.selected),-10)>=.54 and not self.bursting(side,self.selected)):
                self.tackle=self.selected
                # Commit to a direction once. Never pull an idle defender
                # toward the runner or track new cuts after a voluntary dive.
                vx,vy=self.defender_input(self.tackle)
                if not vx and not vy:
                    origin=self.d[self.tackle]
                    target=self.ball[3] if self.ball else self.o[self.runner]
                    vx,vy=target[0]-origin[0],target[1]-origin[1]
                length=max(.001,math.hypot(vx,vy))
                self.dive_vector=vx/length,vy/length
                self.diving=not (self.trying or self.returning or self.ball) and distance(
                    self.d[self.selected],self.o[self.runner])<9
                if self.diving:self.analytics[side]['attemptsDive']+=1
                self.dive=.34
                self.recover=1.05
            return
        if op in APPROACHES:
            if self.caught_at is not None:return
            if lock is None or (self.ball and lock==self.ball[0]) or not self.ball and lock in self.receivers():
                self.approach=op
            return
        if self.ball or self.exchanging():return
        if lock is not None and lock!=self.runner:
            if op=='callBall' and self.pocket() and lock in self.receivers():
                self.throw(lock)
            return
        if op=='slide':return self.fake_slide()
        if not self.pocket():
            if op in TECHNIQUES:return self.run_move(op)
            if op=='pitch':return self.pitch_back()
            return
        if self.delivery_busy():return
        if op=='delivery':return self.select_delivery(n)
        if op=='pump':return self.pump_fake(R.random,MAN,ZONE_DEPTH)
        if op=='arc':
            self.arc=(self.arc+1)%len(ARC_SPEED)
            return
        if op=='away':
            self.attempt(self.heat())
            return self.end('Thrown away')
        if op=='focus':self.aiming=bool(n)
        if op=='run':self.start_run()
        if op=='throw' and n in self.receivers():self.throw(n)
        if op=='aim':
            px=clamp(axis(data.get('x'),110),self.x-5,108)
            py=clamp(axis(data.get('y'),50),0,50)
            self.throw(None,[px,py])

    def start_run(self):
        self.scramble=True
        if not self.trying:self.tape[self.attack].append(-1)
        self.aiming=False
        if not self.runner and self.activate(self.attack,0,'Phantom'):
            self.evade=.55
            self.phantom_until=self.t+.55

    def pressure_seen(self):
        if not self.hurried and not self.trying:
            self.analytics[1-self.attack]['pressures']+=1
            self.hurried=True

    def attempt(self,heat,target=None):
        if self.trying:return
        s=self.attack
        row=self.analytics[s]
        self.stats[s]['attempts']+=1
        credit(self,s,self.passer,'attempts')
        self.analytics[1-s]['calls'][self.call][1]+=1
        self.under=heat>.18
        if self.under:
            self.pressure_seen()
            row['under']+=1
        if target is not None:
            row['targets']+=1
            field=self.d[1:2] if self.drill=='duel' else self.d
            self.pass_gap=round(min(distance(self.o[target],p) for p in field),2)
            row['separation']+=self.pass_gap

    def throw(self,i,point=None,*,released=False,moving=False):
        if self.ball or self.exchanging() or not self.pocket() or self.loose or self.trapped(self.passer):return
        if i is not None and i not in self.receivers():return
        if not released and self.begin_delivery(i,point):return
        qb=self.o[self.passer][:]
        reach=self.delivery_range(self.reach())
        name=self.move_name(self.attack,0,'Cannon')
        fired=not self.passer and self.activate(self.attack,0,name)
        arm={} if self.passer else self.magic(self.attack,0)
        velocity=24+.4*(self.power()-55)+(6 if fired and name=='Cannon' else arm.get('velocity',0))
        lightning=self.hammer_mode==0 and arm.get('storm')
        velocity=136 if lightning else velocity*ARC_SPEED[self.arc]
        release_time=0 if released else .05 if lightning else .13
        def duration(p):return max(.06,release_time+distance(qb,p)/velocity)
        if point is None:
            point=self.o[i]
            for _ in range(4):
                point=self.path(i,self.t+duration(point))
        target=qb[:]
        chase(target,point,reach,1)
        heat=self.heat()
        pocket=self.grade(self.attack,self.passer,'Pocket')
        # Use the reachable depth beyond the line, not the distance across
        # the field. Blend the bands so moving the aim a pixel has no cliff.
        depth=target[0]-self.x
        short=self.grade(self.attack,self.passer,'Short accuracy')
        mid=self.grade(self.attack,self.passer,'Mid accuracy')
        deep=self.grade(self.attack,self.passer,'Deep accuracy')
        accuracy=short+(mid-short)*clamp((depth-8)/6,0,1)+(deep-mid)*clamp((depth-20)/8,0,1)
        precision=.68*pocket+.32*accuracy
        self.error=heat*(.6+max(0,100-precision)*.096)*(.62+.38*distance(qb,target)/reach)
        self.error=self.placement_error(self.error,depth,moving)
        if self.arc==1:self.error*=1.17
        focus=lightning or arm.get('focus')
        if focus:self.error=0
        if self.error:
            target[0]=clamp(target[0]-self.error*.55,self.x-9,108)
            target[1]=clamp(target[1]+self.error*(1 if target[1]>=25 else -1),0,50)
        drift=self.conditions['wind']*min(1.5,duration(target)**2)
        drift*=clamp(1+(80-accuracy)*.009,.7,1.3)
        if drift and not focus:target[1]=clamp(target[1]+drift,.1,49.9)
        flight=duration(target)
        if i is None:i=min(self.receivers(),key=lambda j:distance(self.path(j,self.t+flight),target))
        # Apply the lob only after a free-aim pass has resolved its intended
        # receiver. The extra tracking covers the slightly quicker arrival.
        if self.combos.lob(self,i):flight*=.92
        if i:self.activate(self.attack,i,self.move_name(self.attack,i,'High Point'))
        if self.magic(self.attack,i).get('portal'):
            self.portal=[i,self.o[i][:],target[:]]
            flight=max(.45,flight)
        self.ball=(i,self.t,qb,target,flight)
        self.seal_pass()
        if not self.trying:self.tape[self.attack].append(target[0]-self.x)
        self.attempt(heat,i)
        self.aiming=False
        self.note=DELIVERIES[self.delivery] if self.delivery else 'Pass away'

    def flag(self,name,spot,automatic=False):
        # A defensive foul cannot end a period or consume a down.
        spot=int(clamp(round(spot),1,99))
        first=automatic or spot>=self.line
        self.winding=False
        if not self.rules and self.q<=4:self.time=max(.1,self.time)
        mark=' • First down' if first else ' • Replay down'
        state=(self.attack,spot,1 if first else self.down,sticks(spot) if first else self.line)
        self.whistle(f'Flag • {name}  +{spot-self.x} yd'+mark,'scrimmage',state)

    def interference(self):
        # A deliberate early dive through a receiver on a catchable forward pass.
        # Late hits at the catch point are normal contests.
        if not (self.penalties and self.ball and self.dive and not self.trying):return False
        i,start,_,point,duration=self.ball
        eta=start+duration-self.t
        if eta<.14 or point[0]<=self.x or self.o[i][0]<=self.x:return False
        if distance(self.o[i],point)>self.speed(i)*eta+3.5:return False
        if distance(self.o[i],self.d[self.tackle])>1.6:return False
        s=self.attack
        self.stats[s]['attempts']-=1
        self.stats[s]['plays']-=1
        credit(self,s,self.passer,'attempts',-1)
        self.analytics[1-s]['calls'][self.call][1]-=1
        self.analytics[1-s]['dropbacks']-=1
        self.analytics[s]['targets']-=1
        self.analytics[s]['separation']-=self.pass_gap
        if self.under:self.analytics[s]['under']-=1
        if self.hurried:self.analytics[1-s]['pressures']-=1
        if self.tape[s]:self.tape[s].pop()
        self.flag('Pass interference',self.o[i][0],True)
        return True

    def snap(self):
        if self.penalties and not self.trying and self.x<99 and any(p[0]<self.x for p in self.d):
            return self.flag('Offside',self.x+max(1,min(5,(100-self.x)//2)))
        if self.storm_plays() and self.hammer_mode==2:self.play=7
        if self.play>=6:self.releases.clear()
        self.stage='live'
        if not self.trying:
            self.last_releases[self.attack]=self.releases.copy()
            self.last_play[self.attack]=(self.form,self.play,{i:[[x-self.x,y] for x,y in pts] for i,pts in self.custom.items()})
        self.winding=False
        self.t=0
        self.meter=None
        self.note='Live'
        self.timeout_by=-1
        # Transient modifiers are local to this snap. Never mutate a catalog card.
        if not self.trying:
            self.stats[self.attack]['plays']+=1
            if self.play<6:self.analytics[1-self.attack]['dropbacks']+=1
            s=self.attack
            self.special_snap()
            if self.signature_rule(s,0).get('storm'):self.storm_snap()
            for i in range(self.slots):
                if self.drill=='duel' and i>1:continue
                rule=self.signature_rule(1-s,i)
                if rule.get('lockdown'):self.activate(1-s,i,rule['name'])
                if rule.get('cage') and self.activate(1-s,i,rule['name']):
                    self.cage=min((j for j in range(self.slots) if j!=self.bench),key=lambda j:distance(self.o[j],self.d[i]))
                rule=self.signature_rule(s,i)
                if not rule.get('transform'):continue
                if self.activate(s,i,rule['name']):self.transform[s,i]=2
                if self.transform.get((s,i),0):
                    self.transform[s,i]-=1
                    self.triggered[s,i]=rule['name']
                    self.cards=[list(team) for team in self.cards]
                    c=self.cards[s][i]
                    self.cards[s][i]={**c,**{k:c[k]+14 for k in ('skill','speed','def')}}
        self.exchange_start()
        self.combos.snap(self)
        self.paths=self.release_paths(self.paths)
        if self.play>=6:
            if self.play==6:
                rushers=[j for j in (2,3,1) if j in self.receivers()]
                self.runner=next((j for j in rushers if self.signature_rule(self.attack,j).get('sweep')),
                                 rushers[0] if rushers else 0)
                self.o[self.runner]=[self.x-4,27]
                rule=self.signature_rule(self.attack,self.runner)
                if rule.get('sweep'):
                    if self.activate(self.attack,self.runner,rule['name']):self.evade=rule['phase']
                    self.earn(self.attack,self.runner,rule['name'])
            self.start_run()
            self.note='Sweep' if self.runner else 'QB draw'
        self.set_blocks()
        self.observe()

    def kick(self,op,accuracy):
        self.winding=False
        if op=='kickoff' and self.onside and self.q<5:op='onside'
        self.stage='flight'
        self.t=0
        self.meter=None
        self.boot=op
        self.timeout_by=-1
        self.note={'kickoff':'Kickoff','onside':'Onside kick','pat':'Extra point','kick':'Field goal','punt':'Punt'}[op]
        effort=self.foot if self.foot is not None else 100
        if op=='onside':
            accuracy=math.copysign(abs(accuracy)+.55*(100-effort),accuracy)
            p=[65,25]
            q=[54+min(5,int(abs(accuracy)/18)),10+15*self.lane]
            self.onside_odds=recovery_chance(accuracy)
            for i in range(self.slots):
                self.o[i]=[43,4+i*7]
                # Keep the kicker over the tee and fan the other six out by lane.
                self.d[(1,2,3,0,4,5,6)[i]]=[65,4+i*7]
            flight=1.05
        elif op=='kickoff':
            p=[65,25]
            q=[round(-2+abs(accuracy)*.20+(100-effort)*.23),clamp(9+16*self.lane+accuracy*.04,3,47)]
            flight=1.9
        else:
            if op!='pat':
                self.stats[self.attack]['plays']+=1
            p=[self.x-7,25]
            self.o[0]=p[:]
            if op=='punt':
                q=[self.x+R.randint(38,51),R.randint(8,42)]
                flight=1.55
            else:
                q=[min(110,self.x-7+26+.4*effort),25+accuracy*3.1/window(self.x)]
                flight=.78+(100-self.x)*.017
        self.ball=(0,0,p,q,flight)

    def flight(self,dt):
        _,_,_,q,flight=self.ball
        if self.boot in ('kick','punt') and self.q<=4:
            self.time=max(0,self.time-min(dt,max(0,flight-(self.t-dt))))
        if self.boot=='onside':
            for i in range(self.slots):
                for line in (self.o,self.d):chase(line[i],q,11,dt)
            if self.t<flight:return
            s=self.attack
            if q[0]>55:
                return self.whistle('Onside short • Receiving team ball','scrimmage',(s,q[0],1,sticks(q[0])))
            if R.random()<self.onside_odds:
                s=1-s
                x=100-q[0]
                return self.whistle('Onside recovered by kicking team!','scrimmage',(s,x,1,sticks(x)))
            return self.whistle('Onside secured by receiving team','scrimmage',(s,q[0],1,sticks(q[0])))
        if self.boot=='kickoff':
            chase(self.o[self.runner],[max(1,q[0]),q[1]],self.speed(self.runner)*1.35,dt)
            for i,p in enumerate(self.d):
                chase(p,[q[0],q[1]+(i-3)*4],pace(self.cards[1-self.attack][i])*(.6 if not i else 1),dt)
        if self.t<flight:return
        s=self.attack
        if self.boot=='kickoff':
            if q[0]<=0:return self.whistle('Touchback • Own 25','scrimmage',(s,25,1,sticks(25)))
            self.note='Kick return'
            self.o[self.runner]=q[:]
            self.stats[s]['returns']+=1
            self.return_start=q[0]
            self.stage='live'
            self.t=0
            self.ball=self.boot=None
            lock=self.locks[1-s]
            self.selected=lock if lock is not None else min(range(self.slots),key=lambda j:distance(self.d[j],q))
            return
        if self.boot=='punt':
            return self.end('Punt',turn=20 if q[0]>=100 else 100-q[0])
        made=q[0]>=110 and abs(q[1]-25)<=3.10001
        if self.boot=='pat':return self.after_try(1 if made else 0,'Extra point' if made else 'PAT short' if q[0]<110 else 'PAT wide')
        if made:
            desc=f'{117-self.x} yd field goal'
            self.stats[s]['fg']+=1
            self.points(s,3,desc)
            self.whistle(desc+'  +3','kickoff')
        else:self.end('Kick short' if q[0]<110 else 'Kick wide',turn=max(20,100-self.x+7))

    def points(self,s,value,desc):
        self.score[s]+=value
        entry=dict(side=s,q=self.q,line=desc,score=self.score[:])
        if self.drill:entry['rep']=self.rep
        if self.rules:entry.update(rules=self.rules,roundNo=(self.drive+1)//2)
        self.scoring.append(entry)

    def moment(self,kind,side,slot,note):
        """Keep the player who actually made the play across the whistle."""
        self.beat_id+=1
        clutch=kind=='pick' and (self.rules=='sudden' or self.q>=5 or
                self.q==4 and self.time<=30 and 0<=self.score[side]-self.score[1-side]<=8)
        self.beat=dict(id=self.beat_id,type=kind,side=side,slot=slot,note=note,clutch=clutch,age=0.)

    def hit(self,what,p,slots=None):
        super().hit(what,p,slots)
        if what=='broken':self.moment('break',self.attack,self.runner,'Broken tackle')

    def whistle(self,note,action,state=None):
        if self.celebrate:
            s,i,event=self.celebrate
            self.moment('touchdown' if event=='TD' else event.lower(),s,i,note)
        elif self.duel and self.duel['result']=='Dropped':
            self.moment('drop',self.attack,self.duel['slot'],note)
        self.combos.whistle(self,action)
        if self.catch_slot is not None:self.catch_offset=self.t-self.caught_at
        self.loose=self.trick_lob=None
        self.measure_dashes(True)
        storm=self.storm_plays()
        self.stage='whistle'
        if storm:
            if storm==1:self.clear_sky=5.
            self.conditions=self.forecast()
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
                if 0<x<100 and turn is None:
                    return self.whistle(f'Return • Own {x}' if x<=50 else f'Return • Opp {100-x}',
                                        'scrimmage',(s,x,1,sticks(x)))
            else:
                self.yards[s]+=gain
                if self.catch_x is not None or self.runner and not self.scramble and not self.trick_id:
                    row['passYds']+=gain
                    receiver=self.catch_slot if self.catch_slot is not None else self.runner
                    credit(self,s,self.passer,'passYds',gain)
                    credit(self,s,receiver,'recYds',gain)
                    rule=self.signature_rule(s,receiver)
                    if rule.get('yards') and not self.charged(s,receiver,rule['name']):
                        self.earn(s,receiver,rule['name'],gain)
                    if x>=100:
                        credit(self,s,self.passer,'passTD')
                        credit(self,s,self.runner,'recTD')
                    if self.catch_x is not None:self.analytics[s]['yac']+=x-self.catch_x
                    desc=f"{gain} yd • {self.cards[s][self.passer]['name']} → {name}"
                else:
                    row['rushYds']+=gain
                    credit(self,s,self.runner,'rushYds',gain)
                    if x>=100:credit(self,s,self.runner,'rushTD')
                    desc=f'{gain} yd rush • {name}'
                    if not self.runner and self.scramble:self.earn(s,0,'Phantom',max(0,gain))
            if x>=100:
                self.celebrate=[s,self.runner,'TD']
                self.points(s,6,desc)
                row['td']+=1
                credit(self,s,self.runner,'td')
                # A walk-off score needs no conversion.
                walkoff=self.q==5 and self.ot_drives>=1 and self.score[s]>self.score[1-s]
                return self.whistle('Touchdown!  +6','final' if walkoff else 'try')
            if x<=0:
                if self.rules=='sudden':
                    return self.whistle('Safety • Change of possession','kickoff')
                self.points(1-s,2,'Safety')
                return self.whistle('Safety!  +2','kickoff')
            self.winding=not self.drill and note!='Out of bounds' and self.q<=4 and self.time>0
            note+=f'  {gain:+d} yd'
            if x>=line and turn is None:
                row['firsts']+=1
                down=1
                line=sticks(x)
                note=f'First down  {gain:+d} yd'
        if turn is None and down>4:
            turn=100-x
            note='Turnover on downs'
        if turn is not None:
            self.winding=False
            x=int(clamp(turn,1,99))
            return self.whistle(note,'change',(1-s,x,1,sticks(x)))
        self.whistle(note,'scrimmage',(s,x,down,line))

    def advance(self):
        action,state=self.next
        if action=='final':
            self.final=True
            return
        if self.rules:
            if action=='try':
                if self.rules=='redzone':return self.two()
                self.final=True
                return
            if action in ('change','kickoff'):
                self.tempo=[False,False]
                self.drive+=1
                if self.rules=='redzone':
                    # Resolve only after the answering drive, including its try.
                    if self.drive%2 and self.score[0]!=self.score[1]:
                        self.final=True
                        return
                    state=(1-self.attack,80,1,100)
                    self.note='Red Zone Royale • '+('New round' if self.drive%2 else 'Answering drive')
                elif action=='kickoff':
                    state=(1-self.attack,25,1,sticks(25))
            self.attack,self.x,self.down,self.line=state
            self.huddle()
            self.delay=action=='delay'
            return
        # Untimed conversion belongs to the scoring period, even at 0:00.
        if action=='try':return self.conversion()

        if self.q<=4 and self.time<=0:
            if self.q==4:
                if self.score[0]!=self.score[1]:
                    self.final=True
                    return
                self.weather_age-=24
                self.q=5
                self.drive+=1
                self.timeouts=[2,2]
                return self.kickoff(R.randrange(2),'Overtime • First drive')
            self.winding=False
            self.weather_age-=24
            self.q+=1
            self.time=self.period
            if self.q==3:
                self.timeouts=[3,3]
                self.drive+=1
                self.kickoff(1-self.start,'Second half')
                return self.break_stage('halftime',14)
            self.note=f'Quarter {self.q}'
        if action in ('kickoff','change'):
            self.tempo=[False,False]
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
        self.huddle(winding=self.winding)
        self.delay=action=='delay'

    def run_clock(self,dt):
        if not self.winding:return False
        self.time=max(0,self.time-dt)
        if self.time<=0:
            if self.stage=='huddle':
                self.next=('scrimmage',(self.attack,self.x,self.down,self.line))
            self.advance()
            return True
        if (self.solo and self.q in (2,4) and self.time<=15 and
                self.score[1]<self.score[0] and self.timeouts[1]):
            self.timeout(1)
        return False

    def tick(self,dt):
        if self.final or self.paused:return
        if self.aiming and self.solo and self.attack==0 and self.t<4:dt*=.48
        if self.beat:self.beat['age']+=dt
        self.t+=dt
        if self.stage in INTERMISSIONS:
            if self.t>=self.play_clock:self.broadcast()
            return
        self.clear_sky=max(0,self.clear_sky-dt)
        if not self.drill:
            self.weather_age+=dt
            self.conditions=self.forecast()
        if self.stage in ('whistle','huddle') and self.run_clock(dt):return
        if self.stage=='whistle':
            if self.drill:
                if self.t>=1.5:self.practice(self.drill)
                return
            hurry=self.tempo[self.attack] or self.solo and self.attack and self.urgent(1)
            if self.t>=(.65 if hurry and self.next[0]=='scrimmage' else 1.65):self.advance()
            return
        if self.stage=='flight':return self.flight(dt)
        if self.stage=='kickoff':
            if self.t>=self.play_clock or self.solo and not self.attack and self.t>=1.9:
                if self.solo and not self.attack:
                    self.lane=R.randrange(3)
                    self.onside=self.q==4 and self.time<25 and self.score[1]<self.score[0]
                    return self.kick('kickoff',R.uniform(-17,17) if self.onside else R.uniform(-66,66))
                # Letting the meter expire cannot be used to roll a free recovery.
                self.kick('kickoff',100 if self.onside else R.uniform(-66,66))
            return
        if self.stage=='try':
            if self.solo and self.attack and self.t>=1.65:
                deficit=self.score[0]-self.score[1]
                if deficit==2 or (self.q==4 and deficit in (5,10,13)):return self.two()
                self.kick('pat',R.uniform(-38,38))
            elif self.t>=self.play_clock:self.kick('pat',R.uniform(-50,50))
            return
        if self.stage=='huddle':
            if self.drill and self.t>=self.play_clock:return self.practice(self.drill)
            self.move_before_snap(dt)
            if self.solo and self.attack and not self.queued:
                if self.drill and not self.ready:return
                if self.t>=min(self.play_clock,1.8 if self.urgent(1) else 5.5) or self.ready and self.t>.75 or self.winding and self.time<4 and self.t>.75:
                    diff=self.score[0]-self.score[1]
                    need_td=(self.q==5 and self.ot_drives==1 or self.q==4 and self.time<10) and diff>3
                    last=self.q in (2,4) and self.time<=4 or self.q==5 and self.ot_drives>0 and diff<3
                    if not self.rules and not self.trying and not need_td and self.x>=57 and (self.down==4 or last):
                        self.launch=R.uniform(-32,32)
                        self.lock_offense('kick')
                    elif not self.rules and self.down==4 and self.x<57 and not need_td and self.q!=5:self.lock_offense('punt')
                    else:self.lock_offense('snap')
            if self.wait_defense() and self.t<self.deadline():return
            if self.t>=self.play_clock and not self.queued and not self.delay and not self.trying:
                # A second expiry forces the snap instead of stalling a match forever.
                x=max(1,self.x-min(5,self.x//2))
                self.winding=False
                return self.whistle(f'Delay of game • −{self.x-x} yd','delay',(self.attack,x,self.down,self.line))
            if self.t>=self.play_clock or self.queued:
                if self.queued in ('kick','punt'):self.kick(self.queued,self.launch)
                else:self.snap()
            return
        self.live(dt)

    def set_blocks(self):
        # Assignments survive switches, steering and dives.
        self.blocks={}
        if self.drill=='duel':return
        for i in range(4,self.slots):
            if self.job(i)[0]!=RUSH_JOB or self.bound[1-self.attack]==i:continue
            if i in self.alignments and distance(self.d[i],self.o[i])>4:continue
            if not self.trapped(i) and i not in self.receivers():self.assign(i,i)

    def assign(self,i,j):
        block=self.cards[self.attack][j]['skill']
        if not self.scramble:
            block=.4*block+.6*self.grade(self.attack,j,'Pass block')
        edge=clamp((block-self.cards[1-self.attack][i]['def'])/44,-1,1)
        hold=R.uniform(2.02,2.79)+.69*edge
        if i<4:hold=R.uniform(1.87,2.5)+.42*edge
        if self.scramble:hold=.92+.38*edge+R.uniform(-.14,.18)
        if self.activate(1-self.attack,i,self.move_name(1-self.attack,i,'Surge')):
            hold-=self.magic(1-self.attack,i).get('shed',0 if self.powers[1-self.attack][i] else .52)
        quick=self.magic(1-self.attack,i).get('shed',0)>1
        self.blocks[i]=dict(ol=j,edge=edge,release=max(.75 if quick else .5 if self.scramble else 1.53,hold),
                            auto=R.uniform(.37,.94))

    def engaged(self,i):
        return (i in self.blocks and self.t<self.blocks[i]['release'] and not self.ball and
                not self.returning and (self.pocket() or self.scramble))

    RUSH={'speed':(.04,.46,.49),'bull':(.34,.98,.57),'swim':(.12,.65,.52),'spin':(.52,1.2,.64)}

    def rush_options(self,i):
        s=1-self.attack
        j=self.blocks[i]['ol']
        r,b=self.cards[s][i],self.cards[1-s][j]
        power=self.grade(s,i,'Strength')-self.grade(1-s,j,'Strength')
        burst=r['speed']-b['speed']
        agility=self.grade(s,i,'Agility')-self.grade(1-s,j,'Agility')
        read=self.grade(s,i,'Awareness')-self.grade(1-s,j,'Awareness')
        block=b['skill'] if self.scramble else self.grade(1-s,j,'Pass block')
        rush=self.grade(s,i,'Rush')-block
        bull=self.grade(s,i,'Power moves')-block
        finesse=self.grade(s,i,'Finesse moves')-block
        return {'speed':.36*burst+.24*agility+.4*finesse+(3 if i!=5 else -4),
                'bull':.43*power+.17*rush+.4*bull+(4 if i==5 else 0),
                'swim':.34*rush+.26*read+.4*finesse,
                'spin':.43*agility+.17*read+.4*finesse}

    def rush_move(self,i,move):
        if not self.engaged(i) or i in self.moves:return
        b=self.blocks[i]
        lo,hi,win=self.RUSH[move]
        odds=(.72 if lo<=self.t<=hi else .24)-.23*b['edge']+.009*self.rush_options(i)[move]
        success=self.magic(1-self.attack,i).get('rip',False) or R.random()<clamp(odds,.1,.93)
        change=-win if success else .24
        floor=.75 if self.magic(1-self.attack,i).get('shed',0)>1 else .45 if self.scramble else 1.43 if i>=4 else 1.75
        if b.get('chip'):floor=1.26
        b['release']=max(floor,self.t+.18,b['release']+change)
        self.moves[i]=(move,self.t,success)
        if not self.trying and self.play<6 and not self.scramble:
            row=self.analytics[1-self.attack]
            row['moves']+=1
            row['sheds']+=int(success)
            if not success:credit(self,self.attack,b['ol'],'blk')

    def defender_input(self,i):
        return self.sticks[1-self.attack] if i==self.selected and not (self.solo and self.attack==0) else (0,0)

    def human_defender(self,i):
        return i==self.selected and not (self.solo and self.attack==0)

    def steer_offense(self,i,dt):
        if i!=self.locks[self.attack] or self.ball and self.portal and self.ball[0]==i:return False
        vx,vy=self.sticks[self.attack]
        step=self.speed(i)*self.boost(self.attack,i)*dt
        p=self.o[i]
        p[0]=clamp(p[0]+vx*step,-9,108)
        p[1]=clamp(p[1]+vy*step,.1,49.9)
        return True

    def pressure(self,i,p,carrier,manual,dt):
        # A safety or corner cutting straight through the pocket gets chipped.
        if self.drill=='duel':return False
        if not manual and self.job(i)[0]!=RUSH_JOB:return False
        if self.pocket() and not self.ball and i not in self.blocks:
            line=[j for j in range(4,self.slots) if j not in self.receivers() and not self.trapped(j)]
            if not line:return False
            busy={b['ol'] for k,b in self.blocks.items() if self.engaged(k)}
            free=[j for j in line if j not in busy and distance(p,self.o[j])<3.8]
            nearest=min(free or line,key=lambda j:distance(p,self.o[j]))
            if p[0]<=self.x+3 and (distance(p,self.o[nearest])<3.8 or abs(p[1]-25)<6.5):
                self.assign(i,nearest)
                if nearest in busy:
                    # A blocker already occupied by the front can only chip
                    # an extra rusher. Keep enough time to throw a quick pass.
                    block=self.blocks[i]
                    block['chip']=True
                    block['release']=max(1.31,self.t+.48+.16*block['edge'])
        if not self.engaged(i):return False
        b=self.blocks[i]
        j=b['ol']
        if self.locks[self.attack]==j and distance(p,self.o[j])>4:
            b['release']=self.t
            return False
        if not manual and self.t>=b['auto'] and i not in self.moves:
            options=self.rush_options(i)
            for key,(lo,hi,_) in self.RUSH.items():
                if not lo<=self.t<=hi:options[key]-=12
            style=self.style(1-self.attack,i)
            if style=='Speed rusher':options['speed']+=5
            if style=='Power rusher':options['bull']+=5
            self.rush_move(i,max(options,key=options.get))
        if self.scramble and not self.runner and self.play<6:
            if abs(carrier[1]-25)>8 or carrier[0]>self.x+1:return False
        if manual:
            # Offensive line contact restricts forward progress only. A user
            # can backpedal, slide off the edge or stand still without the AI
            # pulling them toward a target. Do not pull the blocker to them.
            vx,vy=self.defender_input(i)
            step=pace(self.cards[1-self.attack][i])*dt
            p[1]=clamp(p[1]+vy*step,0,50)
            x=p[0]+vx*step
            if vx<0 and (abs(p[1]-self.o[j][1])<3.7 or abs(p[1]-25)<6.5):
                limit=self.x+.45-min(2.55,self.t*(1.26-.54*b['edge']))
                if i<4 and not b.get('chip'):limit+=1.4
                if i in self.moves and self.moves[i][2] and self.moves[i][0]=='bull':limit-=.42
                x=max(x,min(p[0],limit))
                if i==j and not self.scramble and self.locks[self.attack]!=j:
                    chase(self.o[j],[min(self.x-1,x-1.38),self.o[j][1]],5,dt)
            p[0]=clamp(x,-9,108)
            return True
        if self.scramble and self.play>=6:
            mark=[self.o[j][0]+1.15,self.o[j][1]]
        else:
            lane=25+(j-5)*5
            shift=0
            if i in self.moves:
                kind,start,won=self.moves[i]
                if won:shift=(1 if j!=4 else -1)*{'spin':1.8,'swim':1.1,'speed':2.35,'bull':0}[kind]
            if i<4:
                # Work around the center once. Adding a new lateral shift
                # every step used to send the blitzer away from the pocket.
                lane=self.o[j][1]
                shift=clamp(shift+1.7,-3,3)
            mark=[self.x+.45-min(2.55,self.t*(1.26-.54*b['edge'])),lane+shift]
            if i<4 and not b.get('chip'):mark[0]+=1.4
            if i in self.moves and kind=='bull' and won:mark[0]-=.42
            if i==j and self.locks[self.attack]!=j:chase(self.o[j],[min(self.x-1,mark[0]-1.38),lane],5,dt)
        chase(p,mark,pace(self.cards[1-self.attack][i]),dt)
        return True

    def catch_matchup(self,i,k,miss,gap,covered,boosted,extra,grip):
        a=self.attack
        hand=.35*self.cards[a][i]['skill']+.65*self.grade(a,i,'Catching')
        coverage=self.cards[1-a][k]['def']
        jump=self.grade(a,i,'Jump')-self.grade(1-a,k,'Jump')
        body=self.grade(a,i,'Strength')-self.grade(1-a,k,'Strength')
        iq=self.grade(a,i,'Awareness')-self.grade(1-a,k,'Awareness')
        mode=self.approach
        y=self.ball[3][1]
        if self.catch_dive:mode='dive'
        elif mode=='toe':mode='toe' if min(y,50-y)<=EDGE else 'secure'
        elif mode=='auto':
            if y<1.6 or y>48.4:mode='sideline'
            elif miss>2.35:mode='dive'
            elif covered:mode='attack' if jump>=5 or boosted else 'secure'
            else:mode='rac'
        kind={'attack':'High point' if miss>1 or jump>3 or boosted else 'Aggressive',
              'secure':'Possession','rac':'Catch & run','sideline':'Toe tap',
              'toe':'Toe tap','onehand':'One-handed','dive':'Diving'}[mode]
        bonus={'secure':.1,'rac':-.15,'attack':.39,'dive':.63,'sideline':.18,
               'onehand':.72,'toe':.45}[mode]
        if self.catch_dive:
            timing=clamp(1-abs(self.t-self.catch_dive[1]-.25)*4,-1,1)
            bonus=.63*timing
        radius=1.26+hand*.018+boosted*1.18+extra+bonus+clamp(jump*.005,-.14,.14)
        edge=clamp((gap-miss)*.036+body*.0017+jump*.0018+iq*.001,-.13,.13)
        shield=max(grip,.13 if boosted else 0)
        lift=self.jump_value(a,i)
        swat=self.jump_value(1-a,k) if covered else 0
        if lift>0 and mode not in ('onehand','toe'):
            kind='High point'
            mode='attack'
        radius+=lift*.99
        edge+=lift*.12-swat*.18
        if self.arc==1:radius-=.23
        if self.arc==2:radius+=.13
        # Committing to the strip too soon leaves both hands exposed.
        if self.rip_eta is not None and self.rip_eta>RIP_WINDOW:edge-=.08
        if mode=='onehand':edge-=.04
        # Hands set reach. Only a defender in range can turn the play
        # into a fight for possession, without changing anyone's reach.
        if covered:
            hand=.5*hand+.5*self.grade(a,i,'Contested catch')
            coverage=.35*coverage+.65*self.grade(1-a,k,'Ball skills')
        pick=pick_chance(coverage,hand,gap,shield+edge+(.045 if mode=='attack' else 0))
        drop=(.21+(coverage-hand)*.004-shield-edge if covered else 0)
        if covered:drop+=dict(secure=-.09,rac=.095,attack=.01,dive=.05,sideline=-.04,toe=-.095,onehand=.09)[mode]
        elif mode=='onehand':drop+=.04
        drop+=self.conditions.get('amount',0)*(.025 if covered else .007)
        return kind,radius,pick,clamp(drop,.03 if covered else 0,.47)

    def live(self,dt):
        if not self.drill and not self.trying and self.q<=4:self.time=max(0,self.time-dt)
        self.evade=max(0,self.evade-dt)
        self.dive=max(0,self.dive-dt)
        self.recover=max(0,self.recover-dt)
        if self.dash_start:self.measure_dashes()
        dt*=1-self.conditions.get('amount',0)*(.026 if self.conditions.get('snow') else .018)
        if self.ladder_at is not None:self.ladder_step()
        if self.loose:return self.recover_ball(dt)
        if self.pile:return self.advance_pile(dt)
        if self.exchanging():
            self.exchange_step(dt)
            if self.stage!='live':return
        if self.ball and self.seal_pass():return
        if self.ball and self.solo:self.cpu_duel(R.random)
        if self.ball and self.seal is None and self.cut_off_bullet():return
        off=self.cards[self.attack]
        defense=self.cards[1-self.attack]
        lock=self.locks[self.attack]
        ai=self.solo and self.attack==1 or lock is not None and lock!=self.runner
        if lock==0 and not (self.exchanging() or self.passer and self.pocket()) and (self.runner or self.ball) and not self.trapped(0):self.steer_offense(0,dt)
        t=self.t
        carrier=self.o[self.runner]
        running=not self.pocket()
        hits=[]
        start=carrier[:]
        defense_start=[q[:] for q in self.d]
        target=self.ball[0] if self.ball else self.runner
        # Resolve the QB and target jointly. Stack complementary powers, but
        # never multiply two speed boosts, shields or coverage penalties.
        powers=[self.magic(self.attack,i) for i in (0,target)] if target else []
        if self.passer:powers=[self.magic(self.attack,target) if target else {}]
        if self.ball and 'thunder' in self.combos.active:powers.append(THUNDER)
        elapsed=t-self.caught_at if self.caught_at is not None else math.inf
        if self.play==6 and self.magic(self.attack,self.runner).get('sweep'):elapsed=t
        rushers={i:self.magic(1-self.attack,i) for i in range(4,self.slots) if self.active(1-self.attack,i)}
        if not running:
            self.observe()
            self.read_options()
            if not self.ball:self.zone_matches=self.match_zones()
            if not self.ball and self.heat()>.18:self.pressure_seen()
        if not self.ball and not self.exchanging():
            dx,dy=(0,0) if ai else self.sticks[self.attack]
            if running:
                if ai:
                    nearest=min(self.d,key=lambda p:distance(p,carrier))
                    dx,dy=.88,clamp((carrier[1]-nearest[1])*.28,-.63,.63) if 5<carrier[1]<45 else (25-carrier[1])*.025
                    if not self.returning and self.grade(self.attack,self.runner,'Awareness')>68:
                        if self.urgent(self.attack) and min(carrier[1],50-carrier[1])<11:
                            dx,dy=.72,(-.68 if carrier[1]<25 else .68)
                        elif 0<self.line-carrier[0]<4:dx,dy=1,0
                    if 2<distance(nearest,carrier)<7:
                        self.ai_dash(self.attack,self.runner,'escape' if t<2 else 'breakaway')
                    if 2.4<distance(nearest,carrier)<4.6 and self.move_ready():
                        key=(self.attack,self.runner,'evade',self.escapes)
                        if key not in self.reads:
                            self.reads.add(key)
                            if R.random()<(self.grade(self.attack,self.runner,'Awareness')-40)*.009:
                                self.run_move('hurdle' if self.dive else 'cutspin' if nearest[0]>carrier[0]+2 else 'stiff')
                elif lock is None and dx==dy==0:
                    if self.play==6 and t<.87:dx,dy=.67,.74
                    elif self.play==7 and t<.52:dx,dy=.91,-.41
                    else:dx=1
            elif not self.windup and (ai or lock is None) and dx==dy==0:
                dx=1 if self.bursting(self.attack,0) else -.42 if t<.62 else 0
            if ai and not running and self.heat()>.53-(self.grade(self.attack,0,'Pocket')-55)*.008:
                close=min((p for j,p in enumerate(self.d) if not self.engaged(j)),key=lambda p:distance(p,carrier))
                dy=.55 if close[1]<carrier[1] else -.55
                self.ai_throw=min(self.ai_throw,t+.12)
                if not dx:dx=-.4
                self.ai_dash(self.attack,0,'pressure')
            # Dashes move the player. Only powers can phase through a tackle.
            multiplier=max(self.boost(self.attack,self.runner),1.57 if t<self.phantom_until else 1)
            if self.flight_run():multiplier=1.65
            speed=self.speed(self.runner)*multiplier*(1 if running else .72)
            if self.windup and self.delivery!=OFF_PLATFORM:speed=0
            speed*=self.move_speed()
            if elapsed<.65 and self.approach=='rac':speed*=1.14
            if self.t<self.landing_until:speed*=.61
            if t-self.last_escape<.27:speed*=.65
            for power in powers:
                if elapsed<power.get('burst',0):
                    speed=max(speed,self.speed(self.runner)*power['speed'])
            if elapsed<.32 and not any(p.get('burst') for p in powers) and self.catch_kind in ('Possession','Diving','Toe tap'):speed*=.32
            if any('snare' in p and distance(self.d[i],carrier)<6 for i,p in rushers.items()):speed*=.6
            if self.trapped(self.runner):speed=0
            carrier[0]=max(-9,carrier[0]+dx*dt*speed)
            carrier[1]+=dy*dt*speed
            if not running and carrier[0]>self.x:
                self.start_run()
                running=True
            if carrier[0]>=100 or not 0<carrier[1]<50:return self.end('Out of bounds',carrier[0])
        eligible=self.receivers()
        # A trailing receiver stays available for a legal backward pitch.
        outlet=next((j for j in (2,3,1) if j!=self.runner and j in eligible),None)
        for i in eligible:
            if self.runner==i or self.exchange_slot==i:continue
            if self.trapped(i):
                self.route_bonus[i]-=dt
                continue
            p=self.o[i]
            stride=self.release_step(i,dt) if not running and not self.ball else dt
            if self.track_dive(i,stride) or self.steer_offense(i,stride):continue
            if self.ball and i==self.ball[0]:
                target=self.ball[3]
                eta=max(0,self.ball[1]+self.ball[4]-t)
                if self.portal:
                    if eta<=self.ball[4]*.48:
                        if (self.attack,i) in self.dash_start:self.dash_start[self.attack,i]=target[:]
                        p[:]=target
                    else:chase(p,self.portal[1],self.speed(i),dt)
                    continue
                gap=distance(p,target)
                # Tracking helps close on a lead pass. A signature boost
                # still uses its full speed and never stacks with this bonus.
                tracking=self.grade(self.attack,i,'Ball tracking')
                track=1+clamp((tracking-50)*.00125,0,.075)
                track=max(track,1.04*max(q.get('track',0) for q in powers))
                if gap>1 and gap>self.speed(i)*track*eta*.92:
                    self.ai_dash(self.attack,i,'track')
                chase(p,target,self.speed(i)*max(track,self.boost(self.attack,i)),dt)
            elif running:
                if i==outlet:
                    mark=[max(0,carrier[0]-3.6),carrier[1]+(5 if carrier[1]<25 else -5)]
                else:mark=[min(105,carrier[0]+4),clamp(carrier[1]+(i-2)*6,1,49)]
                chase(p,mark,self.speed(i)*self.boost(self.attack,i),dt)
            else:
                if (.48<t<2.7 and distance(p,self.receiver_path(i)[-1])>4 and
                        min(distance(p,q) for q in self.d[:4])<3.2):
                    self.ai_dash(self.attack,i,'separate',.85)
                self.route_bonus[i]+=dt*(self.boost(self.attack,i)-1)
                self.o[i]=self.adjust_route(i,dt)
        self.combos.chip(self)
        # Blockers turn upfield for the runner once the pocket breaks.
        for i in range(4,self.slots):
            if self.drill=='duel':break
            if i==self.runner or i in eligible or self.trapped(i):continue
            p=self.o[i]
            if self.steer_offense(i,dt):continue
            if running:
                if not self.engaged(i) and p[0]<carrier[0]-1:
                    self.ai_dash(self.attack,i,'lead',.73)
                advance=self.speed(i)*self.boost(self.attack,i)
                if self.play>=6 and t<1.1:
                    chase(p,[self.x+4,25+(i-5)*5+(3 if i==5 else 0)],advance,dt)
                elif self.returning:
                    ahead=[q for q in self.d if q[0]>carrier[0]]
                    if ahead:
                        threat=min(ahead,key=lambda q:distance(p,q))
                        chase(p,[threat[0]-.8,threat[1]],advance,dt)
                elif not self.engaged(i):
                    chase(p,[carrier[0]+4,carrier[1]+(i-5)*4],advance,dt)
        for i,p in enumerate(self.d):
            if self.t<self.stunned.get(i,-1):continue
            if self.seal and self.seal[0]==i and self.t>=self.seal[3]:continue
            if self.bound[1-self.attack]==i or self.drill=='duel' and i!=1:continue
            sp=pace(defense[i])*.93+defense[i]['def']*.007
            mark=carrier
            # A neutral stick means stop. It never hands the avatar back to AI.
            manual=self.human_defender(i)
            if self.pressure(i,p,carrier,manual,dt):continue
            read=self.coverage_read(i)
            role,_,reaction,footwork=read
            rushing=role==RUSH_JOB
            gap=distance(p,carrier)
            # Only scale footwork while covering a pass. User direction and
            # a neutral stick still come entirely from the controller.
            if not running:sp*=footwork
            elif p[0]<carrier[0] and gap<12:
                # Carry pursuit through contact. A trailing defender used to
                # slow down just beyond tackle range, even at equal speed.
                vx,vy=self.defender_input(i) if manual else (1,0)
                if vx*(carrier[0]-p[0])+vy*(carrier[1]-p[1])>0:
                    sp*=1+clamp((self.grade(1-self.attack,i,'Tackling')-45)*.0012,.022,.065)
            rusher=rushers.get(i,{})
            lag=clamp(.14+(95-reaction)*.005,.115,.39)
            if self.ball and not rushing:
                left=max(0,self.ball[1]+self.ball[4]-t)
                if t-self.ball[1]>lag and 2<distance(p,self.ball[3])<left*sp+3:
                    self.ai_dash(1-self.attack,i,'close',.67)
            elif not running and not self.ball and not manual and not rushing:
                # Spend a real dash to recover against a visible vertical.
                # Never use the receiver's route plan or his dash input.
                assignment=read[1] if role==MAN else self.zone_matches.get(i)
                if assignment and t>.5:
                    x,y=self.snapshot(reaction)[0][assignment]
                    if x>p[0]-.25 and abs(y-p[1])<6:
                        self.ai_dash(1-self.attack,i,'recover',.87)
            elif running and 2.5<gap<10:
                self.ai_dash(1-self.attack,i,'pursuit',.8)
            elif not self.ball and rushing and 2.3<gap<9 and t>1.45:
                self.ai_dash(1-self.attack,i,'rush',.66)
            sp*=max(self.boost(1-self.attack,i),rusher.get('chase',1))
            drag=1
            for power in powers:
                if 'drag' in power and (self.ball or elapsed<power.get('chill',0)):
                    if 'zone' not in power or distance(p,self.ball[3] if self.ball else carrier)<power['zone']:
                        drag=min(drag,power['drag'])
            sp*=drag
            if not manual and self.move_frame()=='slide' and 1.55<gap<6.5:
                sp*=.20 if self.t-self.trick[1]<.34 else .72
            technique=self.tackle_frame(i)
            if technique=='recovery':continue
            if manual or technique:
                if technique:
                    sp*=TACKLES[technique].speed
                    vx,vy=self.tackling[i][2] or self.defender_input(i)
                elif i==self.tackle and self.recover>0:
                    if not self.dive:continue
                    sp*=1.65
                    vx,vy=self.dive_vector
                else:vx,vy=self.defender_input(i)
                p[0]+=vx*sp*dt
                p[1]+=vy*sp*dt
            elif self.selling_fake(i):
                mark=self.pump_bite[1]
            elif self.ball and (not rushing or distance(p,self.ball[3])<6):
                if t-self.ball[1]<lag:
                    mark=self.cover_mark(i,read) if not rushing else self.o[0]
                else:
                    point=self.ball[3]
                    eta=max(0,self.ball[1]+self.ball[4]-t)
                    reach_ball={'Ball hawk':3.4,'Shutdown corner':1.9}.get(self.style(1-self.attack,i),2.2)
                    mark=point if distance(p,point)<eta*sp+reach_ball else [point[0]+1.4,point[1]]
            elif running:
                lead=clamp((p[0]-carrier[0])*.62,0,5)
                drift=(carrier[1]-start[1])*min(6,lead/max(.01,dt*12))
                mark=[carrier[0]+lead,clamp(carrier[1]+drift,0,50)]
                if any(distance(p,b)<1.65 for j,b in enumerate(self.o[4:],4) if not self.trapped(j)):sp*=.58
                if self.play==6 and i==3 and t<1:sp*=.55
            elif rushing:
                mark=carrier
            else:
                mark=self.cover_mark(i,read)
                sp*=1.04 if self.call==3 and t<1.45 else .985
            if not manual and not technique:chase(p,mark,sp,dt)
            p[0]=clamp(p[0],-9,108)
            p[1]=clamp(p[1],0,50)
            reach=TACKLES[technique].reach if technique else 2.9 if self.dive and self.tackle==i else 1.55
            reach+=rusher.get('radius',0)
            if not self.ball and not self.trick_lob and distance(p,carrier)<reach and not self.evade:
                hits.append(i)
        if hits:
            if self.tornado():
                # Count the actual collision and stagger all tacklers once.
                self.stats[self.attack]['broken']+=1
                self.escapes+=1
                for k in hits:self.stunned[k]=self.t+.72
                self.hit('broken',carrier,hits)
                self.note='Twister • Broken tackle'
                return
            i=self.contact(hits,start,defense_start,dt,R.random) if running else hits[0]
            if i is None:return
            self.credit_tackle(i,hits)
            if not running:
                if not self.trying:
                    self.pressure_seen()
                    self.celebrate=[1-self.attack,i,'SACK']
                    self.stats[1-self.attack]['sacks']+=1
                    credit(self,1-self.attack,i,'sacks')
                    if i>=4:self.earn(1-self.attack,i,'Surge')
                return self.end('Sack',carrier[0])
            finish={'hitstick':'Hit stick','ankle':'Ankle tackle','strip':'Strip denied'}
            return self.end('Gang tackled' if len(hits)>1 else finish.get(self.tackle_frame(i),'Tackled'),carrier[0])
        if self.windup:
            self.finish_delivery()
            if self.windup:return
        if self.interference():return
        if self.ball and t>=self.ball[1]+self.ball[4]:
            i,_,_,point,_=self.ball
            if self.seal_pass():return
            k,gap,covered=self.contest_defender(point)
            miss=distance(self.o[i],point)
            boosted='High Point' in self.effects
            extra=max(q.get('reach',0) for q in powers)
            grip=max(q.get('grip',0) for q in powers)
            kind,radius,pick,drop=self.catch_matchup(i,k,miss,gap,covered,boosted,extra,grip)
            row=self.analytics[self.attack]
            contest=covered and (miss<=radius or self.portal is not None) and not self.trying
            if contest:row['contested']+=1
            if self.portal:
                self.o[i][:]=point
                if not any(p.get('fx')=='admin' for p in powers) and R.random()>=.97:
                    if not self.trying:row['drops']+=1
                    self.record_duel(None,point,'Dropped')
                    return self.end('Incomplete')
                miss=0
                covered=False
            if self.catch_dive:kind='Diving'
            elif self.approach not in ('toe','onehand'):
                if min(point[1],50-point[1])<1.6:kind='Toe tap'
                elif covered and kind=='High point' and (boosted or self.jump_value(self.attack,i)>.42):kind='Moss'
                elif miss>2.35 and kind!='High point':kind='Diving'
                elif miss>1.45 and (self.approach=='attack' or covered):kind='One-handed'
            result=self.resolve_duel(i,k,miss,gap,covered,kind,radius,pick,0 if self.portal else drop,R.random)
            if result=='Picked':return self.interception(k,point)
            if result=='Swatted':return self.end('Pass swatted!')
            if result in ('Incomplete','Dropped'):
                if result=='Dropped' and not self.trying:row['drops']+=1
                return self.end('Incomplete')
            self.catch_kind=kind
            self.catch_slot=i
            self.catch_id+=1
            rule=self.signature_rule(self.attack,i)
            if rule.get('frames'):self.frame_catch(self.attack,i)
            if kind=='Toe tap':self.o[i][1]=clamp(point[1],.22,49.78)
            self.runner=i
            if not i:self.scramble=True
            self.ball=None
            if not self.trying:
                self.stats[self.attack]['completions']+=1
                credit(self,self.attack,i,'rec')
                credit(self,self.attack,self.passer,'cmp')
                if self.under:row['underCaught']+=1
                if contest:row['won']+=1
                self.catch_x=round(clamp(self.o[i][0],0,100))
                self.analytics[1-self.attack]['calls'][self.call][0]+=1
                if not self.passer:self.earn(self.attack,0,self.move_name(self.attack,0,'Cannon'))
                if i and not (rule.get('cage') or rule.get('yards') or rule.get('lockdown') or rule.get('frames')):
                    self.earn(self.attack,i,self.move_name(self.attack,i,'High Point'))
            self.combos.catch(self,i)
            self.caught_at=self.t
            # Ordinary catches are live on the next step. Preserve special
            # powers and the short window for a designed hook-and-ladder.
            grace=.14 if self.trick_id==5 and i==1 else 0
            self.evade=max(grace,*(p.get('phase',0) for p in powers))
            self.note='Ripped back!' if result=='Ripped back' else kind+'!'
            if point[0]>=100:return self.end('Touchdown',100)
            if self.approach=='toe' and kind=='Toe tap':return self.end('Out of bounds',self.o[i][0])
            if self.approach in ('secure','toe'):return self.end(kind,self.o[i][0])
            if self.trick_id==5 and i==1:self.ladder_at=self.t+.14
        elif ai and not running and not self.ball and not self.exchanging() and t>=self.ai_throw and self.bound[self.attack]!=self.passer:
            self.read_field()
        if t>14 and not self.ball:self.end('Whistle',carrier[0])

    def view(self,side):
        ball=None
        if self.ball:
            _,start,p,q,duration=self.ball
            f=clamp((self.t-start)/duration,0,1)
            ball=[round(x+(y-x)*f,2) for x,y in zip(p,q)]+[round(4*f*(1-f),3)]
        if self.loose:ball=self.free_ball()
        if self.trick_lob:ball=self.lob_position()
        loose=self.loose or self.trick_lob
        def packed(arr):return [[round(x,2),round(y,2)] for x,y in arr]
        abilities=[]
        for i,names in enumerate(self.abilities[side]):
            for name in names:
                abilities.append([i,name,self.progress_for(side,i,name),(side,i,name) in self.used,self.goal(side,i,name)])
        markers=[[self.marker(s,i) for i in range(self.slots)] for s in range(2)]
        moves={i:[m,round(self.t-t,2),won] for i,(m,t,won) in self.moves.items()
               if self.stage=='live' and self.t-t<.62}
        fx=[[s,i,name] for (s,i),name in self.triggered.items() if name in BY_NAME and markers[s][i]==3]
        controlled=self.control(side)
        burst=[[s,i] for s in (0,1) for i in range(self.slots) if self.bursting(s,i)]
        private_kick=self.stage=='huddle' and side!=self.attack
        catch_fx=None
        if self.catch_slot is not None:
            age=self.t+self.catch_offset if self.stage=='whistle' else self.t-self.caught_at
            if age<.62:catch_fx=dict(side=self.attack,slot=self.catch_slot,kind=self.catch_kind,age=round(age,3))
        seal=self.seal_view()
        plays=self.storm_plays()
        storm=dict(plays=plays,mode=self.hammer_mode if side==self.attack or self.stage=='live' else None,
                   slot=self.struck,age=round(self.t,3) if self.stage=='live' else None) if plays else None
        plan=self.stage=='huddle' and self.attack==side and self.play<6
        routes=self.release_paths(self.combos.routes(self,self.combos.route_call(self))) if plan else []
        training={}
        if (self.drill=='zone' and self.solo and side!=self.attack and self.stage=='live'
                and self.pocket() and not self.ball and self.zone_matches):
            training['zonePairs']=[[i,j] for i,j in self.zone_matches.items() if not self.human_defender(i)]
        return dict(stage=self.stage,**training,show=self.show(),fx=fx,burst=burst,**self.combos.view(self,side),
            releases=self.releases.copy() if plan else {},
            baseRoutes=(self.paths[:1] if self.drill=='duel' else self.paths) if plan and self.releases else None,
            jamRead=self.jam_read if side!=self.attack and self.stage=='huddle' else None,
            readsLive=self.option_reads.copy() if side==self.attack and self.stage=='live' else {},
            trick=self.trick_view(side),tricks=self.trick_choices() if side==self.attack else [],
            canSlide=side==self.attack and controlled==0 and self.can_slide(),
            storm=storm,seal=seal,fps=[[s,i,value] for (s,i),value in self.fps.items()],
            tornado=[self.attack,self.runner] if self.tornado() else None,catchId=self.catch_id,catchSlot=self.catch_slot,
            rules=self.rules,roundNo=(self.drive+1)//2,penalties=self.penalties,lockSlot=self.locks[side],
            disguise=self.disguise if side!=self.attack else None,catchFx=catch_fx,
            minions=self.can_minions(),eligible=self.receivers() if side==self.attack else [],
            cage=self.cage if self.stage=='live' and self.t<1.25 else None,
            portal=self.portal if self.stage=='live' and self.ball else None,
            dashes=self.charges[side][controlled],canDash=self.can_dash(side,controlled),attack=self.attack,score=self.score,yards=self.yards,stats=self.stats,
            x=self.x,line=self.line,down=self.down,o=packed(self.o),d=packed(self.d),runner=self.runner,
            drill=self.drill,rep=self.rep,weather=self.conditions,celebrate=self.celebrate,
            tempo=self.tempo[side],depth=self.depth if side!=self.attack else None,shade=self.shade if side!=self.attack else None,
            heat=round(self.heat(),2) if not ball else 0,approach=self.approach if side==self.attack else 'auto',catch=self.catch_kind,
            catching=self.caught_at is not None and self.stage=='live' and self.t-self.caught_at<.34,
            contact=self.impact_view(side),duel=self.duel_view(side),qbMove=self.delivery_view(side),
            beat=dict(self.beat,age=round(self.beat['age'],3)) if self.beat and self.stage in ('live','whistle') and self.beat['age']<1.7 else None,
            ballStart=loose['start'] if loose else round(self.ball[1],3) if ball else None,
            target=loose['target'] if loose else self.ball[0] if ball else None,ball=ball,
            land=loose['q'] if loose else self.ball[3] if ball else None,
            origin=loose['p'] if loose else self.ball[2] if ball else None,
            t=round(self.t,3),note=self.note,boot=self.boot,returning=self.returning,trying=self.trying,
            highlight=self.scoring[-1]['line'] if self.scoring and self.stage=='whistle' and self.note.startswith('Touchdown') else '',
            q=self.q,time=math.ceil(self.time),paused=self.paused,remaining=max(0,math.ceil(self.deadline()-self.t)),
            timeouts=self.timeouts,timeoutBy=self.timeout_by,canTimeout=self.can_timeout() and self.timeouts[side]>0,
            clockRunning=not self.drill and not self.paused and self.time>0 and self.q<=4 and (self.winding or
                self.stage=='live' and not self.trying or self.stage=='flight' and self.boot in ('kick','punt')),
            onside=self.onside and (side!=self.attack or self.stage!='kickoff'),delay=self.delay,ot=self.ot_drives,
            reach=self.delivery_range(self.reach()) if side==self.attack else self.reach(),abilities=abilities,effects=self.effects,markers=markers,
            bench=self.bench,bound=self.bound,caster=self.caster(side) if self.stage=='huddle' else None,
            hexPick=self.hex_pick[side],foot=None if private_kick else self.foot,lane=self.lane,
            meter=None if private_kick else self.meter,window=window(self.x),moves=moves,
            phantom=self.t<self.phantom_until and self.stage=='live',phase=round(clamp(self.t/self.ball[4],0,1),3) if self.stage=='flight' else 0,
            engaged=self.engaged(self.selected) and self.stage=='live',spent=self.selected in self.moves,
            call=self.call if side!=self.attack else None,form=self.form,ready=self.ready if side!=self.attack else bool(self.queued),
            waitDefense=self.wait_defense(),
            jobs=[list(p) for p in self.jobs] if side!=self.attack and self.stage=='huddle' else None,
            plan=[list(self.job(i)) for i in range(self.slots)] if side!=self.attack and self.stage=='huddle' else None,
            play=self.play if side==self.attack else None,evade=self.evade>0,
            selected=self.selected if side!=self.attack else None,dive=seal[0] if seal and self.stage=='live' else self.tackle if self.dive else -1,
            scramble=self.scramble,routes=routes[:1] if self.drill=='duel' else routes)
