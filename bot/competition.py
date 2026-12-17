"""Sevens competitions use Club accounts only. No player progression or league writes."""
from datetime import datetime, date, timedelta
import random

from club_league import EAST
import club_store as store
import circuit

VENUES=dict(classic=0,moon=0,reef=0,backyard=300,tokyo=600,valhalla=700,underworld=800,void=900,gfa=1000)
RANKS=('Bronze','Silver','Gold','Platinum','Diamond','Champion')
START=date(2026,12,14)
WINTER=('winter:csn','winter:pulzy','winter:jett')
EVENT_GOAL=50
PRICE=450
SCHEMA="""
CREATE TABLE IF NOT EXISTS home_fields(owner INTEGER PRIMARY KEY REFERENCES members, venue TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS standings(
 season INTEGER, owner INTEGER REFERENCES members, rating INTEGER NOT NULL DEFAULT 250,
 wins INTEGER NOT NULL DEFAULT 0, losses INTEGER NOT NULL DEFAULT 0,
 PRIMARY KEY(season,owner));
CREATE INDEX IF NOT EXISTS league_order ON standings(season,rating DESC,wins DESC);
CREATE TABLE IF NOT EXISTS snowfall(
 year INTEGER, owner INTEGER REFERENCES members, touchdowns INTEGER DEFAULT 0,
 wins INTEGER DEFAULT 0, cup INTEGER DEFAULT 0, attempts INTEGER DEFAULT 0,
 PRIMARY KEY(year,owner));
CREATE TABLE IF NOT EXISTS match_receipts(
 id TEXT PRIMARY KEY, season INTEGER, a INTEGER, b INTEGER, played INTEGER);
CREATE INDEX IF NOT EXISTS recent_date ON match_receipts(played);
CREATE INDEX IF NOT EXISTS recent_rivals ON match_receipts(a,b,played);
"""
SCHEMA += circuit.SCHEMA

def local_day():
    return datetime.fromtimestamp(store.now(),EAST).date()

REVEAL=date(2026,12,25)

def sealed(key):
    return key in WINTER and local_day()<REVEAL

def public_cards(db,cards):
    """Keep the mystery out of the public catalog, preserving already circulating copies."""
    if local_day()>=REVEAL:return cards
    released={r[0] for r in db.execute("SELECT DISTINCT card FROM inventory WHERE card LIKE 'winter:%'")}
    return {k:c for k,c in cards.items() if k not in WINTER or k in released}

def season(day):
    return max(1,1+(day-START).days//56)

def rank(rating):
    return RANKS[min(len(RANKS)-1,rating//500)]

def grant(db,user,item):
    return db.execute('INSERT OR IGNORE INTO items VALUES(?,?)',(user,item)).rowcount

def profile(db,user):
    row=store.one(db,'SELECT venue FROM home_fields WHERE owner=?',user)
    return row[0] if row else None

def table(db,s):
    return store.rows(db,'''SELECT m.handle,m.kit,rating,wins,losses FROM standings
        JOIN members m ON owner=m.id WHERE season=? AND wins>0
        ORDER BY rating DESC,wins DESC,losses,m.handle LIMIT 25''',s)

def ladder(db,user,s):
    row=store.one(db,'SELECT rating,wins,losses FROM standings WHERE season=? AND owner=?',s,user)
    return dict(row) if row else dict(rating=250,wins=0,losses=0)

def status(db,user,arena=None):
    day=local_day()
    s=season(day)
    record=ladder(db,user,s)
    board=table(db,s)
    handle=store.one(db,'SELECT handle FROM members WHERE id=?',user) if user else None
    pos=next((n for n,r in enumerate(board,1) if handle and r['handle']==handle[0]),None)
    # Only December games contribute. Leave the board and community claim open into January.
    year=day.year-int(day.month==1)
    row=store.one(db,'SELECT touchdowns,wins,cup,attempts FROM snowfall WHERE year=? AND owner=?',year,user)
    event=dict(row) if row else dict(touchdowns=0,wins=0,cup=0,attempts=0)
    total=store.one(db,'SELECT coalesce(sum(touchdowns),0) FROM snowfall WHERE year=?',year)[0]
    top=store.rows(db,'''SELECT m.handle,m.kit,cup,wins,touchdowns FROM snowfall JOIN members m ON owner=m.id
        WHERE year=? AND attempts=3 ORDER BY cup DESC,touchdowns DESC,m.handle LIMIT 25''',year)
    claims=[r[0] for r in db.execute("SELECT item FROM items WHERE owner=? AND item LIKE ?",(user,f'winter:{year}:%'))]
    record.update(tier=rank(record['rating']),season=s,place=pos,board=board,
                  ends=(START+timedelta(days=56*s-1)).isoformat(),tiers=RANKS)
    event.update(active=day.month==12 and day.day<=25,day=day.day if day.month==12 else 0,
                 claimable=day.month==12 or day.month==1 and day.day<=7,total=total,goal=EVENT_GOAL,
                 year=year,board=top,price=PRICE,sealed=day<REVEAL,cards=() if day<REVEAL else WINTER,claims=[x.split(':')[-1] for x in claims])
    return dict(ranked=record,winter=event,circuit=circuit.status(db,user,arena))

def claim(db,user,key):
    store.require(grant(db,user,key),'Already collected.',409)

def award(db,user,tag,card):
    if grant(db,user,tag):
        store.add_card(db,user,card)
        return True
    return False

def action(db,u,d,league):
    user=u['id']
    op=d.get('op')
    if op=='venue':
        v=d.get('id')
        store.require(isinstance(v,str) and v in VENUES,'Choose a stadium.')
        item='venue:'+v
        if VENUES[v] and not store.one(db,'SELECT 1 FROM items WHERE owner=? AND item=?',user,item):
            store.require(d.get('buy') is True,'Unlock this stadium first.')
            store.move(db,user,-VENUES[v],'Home field · '+v.title(),item)
            grant(db,user,item)
        db.execute('INSERT OR REPLACE INTO home_fields VALUES(?,?)',(user,v))
        return
    store.require(u['favorite'],'Open your starter first.')
    event=status(db,user)['winter']
    prefix=f"winter:{event['year']}:"
    if op=='community':
        store.require(event['claimable'] and event['total']>=EVENT_GOAL and event['touchdowns']>0,
                      'Score a touchdown and reach the community goal first.')
        claim(db,user,prefix+'goal')
        grant(db,user,'gear:shell:ice')
        return
    store.require(event['active'],'Zero Below runs December 1–25 Eastern.')
    if op=='advent':
        day=event['day']
        claim(db,user,prefix+str(day))
        if day==25:
            key=random.SystemRandom().choice(WINTER)
            store.add_card(db,user,key)
            return dict(cards=[key])
        coins=100 if day%5==0 else 50
        store.move(db,user,coins,'Zero Below · Day '+str(day),prefix+str(day))
        return dict(coins=coins)
    store.require(op=='snowpack')
    store.require(local_day()>=REVEAL,'Mystery cards open December 25 Eastern.',409)
    store.move(db,user,-PRICE,'Zero Below pack')
    pool=[key for key,c in league.cards.items() if 'edition' not in c and 66<=c['ovr']<=82]
    rng=random.SystemRandom()
    keys=rng.sample(pool,2)+[rng.choice(WINTER)]
    for k in keys:store.add_card(db,user,k)
    return dict(cards=keys)

def prepare(db,side,kind):
    day=local_day()
    if kind=='ranked':
        side['seasonId']=season(day)
        side['rating']=ladder(db,side['uid'],side['seasonId'])['rating']
    if kind=='winter':
        store.require(day.month==12 and day.day<=25,'Zero Below runs December 1–25 Eastern.')
        side['cupDay']=day.isoformat()

def in_range(difference,age):
    return age>=90 or difference<=300+300*int(age//10)

def find(games,sockets,side,kind,clock):
    # Always look for the closest coach first. The waiting coach's range
    # expands every ten seconds to avoid stranding a small population.
    candidates=[]
    for other in games:
        if other.kind!=kind or other.playing or other.mode!='seven' or other.fee:continue
        first=other.sides[0]
        if first['uid'] not in sockets or first['uid']==side['uid']:continue
        if first.get('seasonId')!=side.get('seasonId') or first.get('cupDay')!=side.get('cupDay'):continue
        difference=abs(first.get('rating',0)-side.get('rating',0))
        age=clock-other.created
        if in_range(difference,age):
            candidates.append((difference,other.created,other))
    return min(candidates,key=lambda x:x[:2])[2] if candidates else None

def record(db,match,forfeit,refund):
    """Only settle results from the running match in the pending-entry transaction."""
    if match.kind=='circuit':return circuit.record(db,match,forfeit,refund)
    notes=['','']
    if refund or match.mode!='seven' or match.demo:return notes
    if match.kind not in ('ranked','winter','quick','season'):return notes
    day=local_day()
    cupday=date.fromisoformat(match.sides[0]['cupDay']) if match.kind=='winter' else day
    if match.kind!='ranked' and not (cupday.month==12 and cupday.day<=25):return notes
    a,b=[side['uid'] for side in match.sides]
    s=match.sides[0].get('seasonId',season(day))
    stamp=store.now()
    key=match.sides[0]['key']
    # No points or loot for two accounts trading quick forfeits.
    if forfeit is not None and match.kind not in ('ranked','winter'):return notes
    if b:
        lo,hi=sorted([a,b])
        repeat=store.one(db,'SELECT COUNT(*) FROM match_receipts WHERE a=? AND b=? AND played>?',
                         lo,hi,stamp-3600)[0]>=3
        if not db.execute('INSERT OR IGNORE INTO match_receipts VALUES(?,?,?,?,?)',(key,s,lo,hi,stamp)).rowcount:return notes
        db.execute('DELETE FROM match_receipts WHERE played<?',(stamp-86400,))
        if repeat:
            match.practice=True
            return ['Practice result • Three ranked or event meetings per hour per pair']*2
    played=forfeit is None and sum(match.moves)>0
    if match.kind=='ranked' and match.winner is not None:
        ratings=[side['rating'] for side in match.sides]
        for i,user in enumerate((a,b)):
            win=i==match.winner
            initial=ratings[i]
            # A narrow spread for evenly matched coaches, capped upset adjustment.
            diff=max(-400,min(400,ratings[1-i]-initial))
            delta=(90 if win else -70)+round(diff/10)
            if win and not played and (not match.moves[i] or match.clock<30):continue
            if not win and forfeit is None and not played:continue
            result=max(0,initial+delta)
            db.execute('''INSERT INTO standings VALUES(?,?,?,?,?) ON CONFLICT(season,owner) DO UPDATE SET
                rating=excluded.rating,wins=wins+excluded.wins,losses=losses+excluded.losses''',
                (s,user,result,int(win),int(not win)))
            notes[i]=f'{rank(result)} • {result:,} RP ({result-initial:+})'
            if win and played:
                for need,item,label in [(500,'bg:rush','Rush banner'),(1000,'gear:shell:champion','Champion helmet'),
                                        (1500,'stadium:aurora','Aurora lighting')]:
                    if result>=need and grant(db,user,item):notes[i]+=' • '+label
                if result>=2000 and award(db,user,f'prize:{s}:lunar','ranked:lunar'):notes[i]+=' • Lunar'
                if result>=2500:grant(db,user,'plate:elite')
    if cupday.month==12 and cupday.day<=25:
        for i,user in enumerate((a,b)):
            if not user:continue
            cup=match.kind=='winter' and cupday.day==25
            if not played and (not cup or i!=forfeit):continue
            if played and not match.moves[i]:continue
            tds=int(match.seven.stats[i]['td']) if played else 0
            win=played and match.winner==i
            db.execute('INSERT OR IGNORE INTO snowfall(year,owner) VALUES(?,?)',(cupday.year,user))
            row=store.one(db,'SELECT attempts FROM snowfall WHERE year=? AND owner=?',cupday.year,user)
            entry=cup and row[0]<3
            db.execute('''UPDATE snowfall SET touchdowns=touchdowns+?,wins=wins+?,cup=cup+?,attempts=attempts+?
                          WHERE year=? AND owner=?''',(tds,int(win),int(entry and win),int(entry),cupday.year,user))
            if entry:notes[i]+=' • Christmas Cup '+str(row[0]+1)+'/3'
            if entry and row[0]==2:
                score=store.one(db,'SELECT cup FROM snowfall WHERE year=? AND owner=?',cupday.year,user)[0]
                if score>=2:grant(db,user,'bg:cup')
            if tds and grant(db,user,'gear:dance:snowball'):notes[i]+=' • Snowball celebration'
    return notes
