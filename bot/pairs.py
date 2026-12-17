"""One activation per pair, per team, per Sevens match.

Only the match's actual offense slots can unlock a combo. Alias and slot
metadata also drives the lineup preview. Card objects are always read-only.
"""
from math import dist
from club_league import clamp

WR=(1,2,3)
SKILL=(0,*WR)
CSN=('csn','chazz')
PAIRS={
    'thunder':dict(name='Thunder Down Under',color='#8eeaff',players=('ColeWorld','CSN'),
        aliases=(('coleworld','cole'),CSN),slots=(SKILL,WR),
        description='Catch once with CSN or Chazz. His next target becomes a lightning lob with 1.45 extra yards of reach, faster tracking and stronger hands.'),
    'hexxed':dict(name='Hexxed Connection',color='#c4a4ff',players=('MvP','Dong'),
        aliases=(('mvp',),('dong','dongfrog')),slots=(SKILL,WR),
        description='Catch once with Dong or DongFrog, then call Fly. He cuts inside and fades out for half a second as he turns upfield.'),
    'chip':dict(name='Chip & Drag',color='#ff9ad4',players=('Icczz','CSN'),
        aliases=(('icczz',),CSN),slots=(WR,WR),
        description='Catch once with CSN or Chazz, then call Mesh. Icczz chips the first defender he reaches while CSN runs a shallow drag.'),
    'dna':dict(name='Championship DNA',color='#ffda79',players=('Kreck','Seen'),
        aliases=(('kreck',),('seen',)),slots=(SKILL,WR),
        description='Pick off a pass or recover an opponent’s loose ball. Kreck and Seen gain a two-second burst on the next offensive snap.')
}
FLY,MESH=1,2
THUNDER=dict(track=1.33,reach=1.45,grip=.13)
BURST=.18
DURATION={'thunder':3.5,'hexxed':2.,'chip':2.8,'dna':2.}


def lineup(cards):
    """A redundant edition cannot grant extra uses. First matching slot wins."""
    names=[(c.get('name') or '').strip().lower() for c in cards]
    result={}
    for key,spec in PAIRS.items():
        a,b=(next((i for i in slots if i<len(names) and names[i] in aliases),None)
             for slots,aliases in zip(spec['slots'],spec['aliases']))
        if a is not None and b is not None:result[key]=(a,b)
    return result


class Combos:
    def __init__(self,cards):
        self.members=[lineup(team) for team in cards]
        self.ready=set()
        self.used=set()
        self.reset()

    def reset(self):
        self.active={}
        self.offset=0
        self.hit=None

    @staticmethod
    def normal(g):
        return (not g.trying and not g.returning and g.drill!='duel'
                and not getattr(g,'trick_id',0))

    def catch(self,g,i):
        if not self.normal(g):return
        s=g.attack
        for key,(_,target) in self.members[s].items():
            if target==i and key!='dna' and (s,key) not in self.used:
                self.ready.add((s,key))

    def whistle(self,g,action):
        self.offset=g.t
        # A fourth-down stop and an own fumble recovery aren't takeaways.
        if action!='change' or not g.celebrate or g.trying or g.returning:return
        s,_,kind=g.celebrate
        if (s!=g.attack and kind in ('PICK','RECOVERY') and 'dna' in self.members[s]
                and (s,'dna') not in self.used):
            self.ready.add((s,'dna'))

    def eligible(self,g,key):
        if (g.attack,key) not in self.ready or not self.normal(g):return False
        a,b=self.members[g.attack][key]
        return not (g.trapped(a) or g.trapped(b))

    def activate(self,g,key):
        self.ready.remove((g.attack,key))
        self.used.add((g.attack,key))
        self.active[key]=g.t

    def route_call(self,g):
        key='hexxed' if g.play==FLY else 'chip' if g.play==MESH else None
        if not key or not self.eligible(g,key):return None
        a,b=self.members[g.attack][key]
        # Never replace a hand-drawn route or take the stick from a user.
        changed=(b,) if key=='hexxed' else (a,b)
        if any(i in g.custom or i in g.releases or g.locks[g.attack]==i for i in changed):return None
        return key

    def routes(self,g,key):
        """Generate the same geometry for the private huddle preview and snap."""
        if not key:return g.paths
        paths=g.paths[:]
        a,b=self.members[g.attack][key]
        y=g.origins[b][1]
        inside=1 if y<25 else -1
        point=lambda dx,lane:[min(g.x+dx,107),clamp(lane,1,49)]
        if key=='hexxed':
            paths[b-1]=[point(3,y),point(5,y+inside*3.5),point(40,y-inside*2)]
        else:
            # Chip the near edge of the pocket, then leak to the flat.
            edge=20 if g.origins[a][1]<25 else 30
            paths[a-1]=[point(-.7,edge),point(3,edge),point(6,3 if edge==20 else 47)]
            paths[b-1]=[point(2,y),point(3,y+inside*34)]
        return paths

    def snap(self,g):
        if not self.ready:return
        key=self.route_call(g)
        if key:
            g.paths=self.routes(g,key)
            self.activate(g,key)
        if self.eligible(g,'dna'):self.activate(g,'dna')

    def lob(self,g,i):
        if self.eligible(g,'thunder') and self.members[g.attack]['thunder'][1]==i:
            self.activate(g,'thunder')
            g.arc=2
            return True
        return False

    def boost(self,g,s,i):
        if ('dna' in self.active and g.stage=='live' and g.t<DURATION['dna']
                and s==g.attack and i in self.members[s]['dna']):return BURST
        return 0

    def decoy(self,g,seen,earlier):
        # AI keeps reading the inside break. Human DBs retain full control.
        if 'hexxed' not in self.active or not .62<=g.t<1.12:return seen,earlier
        b=self.members[g.attack]['hexxed'][1]
        if g.trapped(b):return seen,earlier
        seen=list(seen)
        earlier=list(earlier)
        seen[b]=earlier[b]=g.paths[b-1][1]
        return seen,earlier

    def chip(self,g):
        # Only actual contact can trigger a chip. No remote stun or
        # forced defender movement. A defender can sidestep the block.
        if ('chip' not in self.active or self.hit or g.t>2.35 or g.runner or g.scramble
                or g.ball or g.loose):return
        a,_=self.members[g.attack]['chip']
        if g.trapped(a):return
        p=g.o[a]
        available=(i for i in g.on_field(1-g.attack)
                   if g.bound[1-g.attack]!=i and g.t>=g.stunned.get(i,-1))
        j=min(available,key=lambda i:dist(p,g.d[i]),default=None)
        if j is None or dist(p,g.d[j])>1.9:return
        self.hit=(j,g.t)
        g.stunned[j]=g.t+.34
        if g.engaged(j):g.blocks[j]['release']+=.34
        g.hit('chip',p,[j])

    def view(self,g,side):
        fx=[]
        if g.stage in ('live','whistle'):
            for key,start in self.active.items():
                age=g.t+self.offset-start
                if age>=DURATION[key]:continue
                if key=='thunder' and not g.ball and (g.caught_at is None or g.t+self.offset-g.caught_at>.6):
                    continue
                a,b=self.members[g.attack][key]
                mark,hit=self.hit if key=='chip' and self.hit else (None,None)
                fx.append(dict(id=key,side=g.attack,a=a,b=b,age=round(age,3),mark=mark,
                               hitAge=round(g.t+self.offset-hit,3) if hit is not None else None))
        active={e['id'] for e in fx if e['side']==side}
        rows=[]
        for key,(a,b) in self.members[side].items():
            state=('active' if key in active else 'spent' if (side,key) in self.used
                   else 'ready' if (side,key) in self.ready else 'charging')
            rows.append(dict(id=key,a=a,b=b,state=state))
        return dict(pairs=rows,pairFx=fx)
