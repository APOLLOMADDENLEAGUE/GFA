"""Transactional GFA Club accounts, collections, market and play-only picks."""
from signatures import UNIQUE
import hashlib
import hmac
import json
import math
import os
import random
import re
import secrets
import sqlite3
import time
from contextlib import contextmanager
from datetime import datetime

from club_league import EAST, squad

PRIZES={'plate:collector':('Master Collector','Nameplate',-1),'bg:rush':('Rush · Silver','Background',-1),'bg:cup':('Christmas Cup','Background',-1),
        'plate:elite':('Champion','Nameplate',-1)}
COSMETICS = {
    **PRIZES,
    'bg:night':('Midnight','Background',0),'bg:ember':('Heat check','Background',220),
    'bg:aurora':('Northern lights','Background',320),'bg:gold':('Championship gold','Background',600),
    'bg:ice':('Ice storm','Background',300),'bg:team':('Home colors','Background',240),
    'plate:base':('Rookie','Nameplate',0),'plate:clutch':('Clutch','Nameplate',150),
    'plate:lock':('Lockdown','Nameplate',230),'plate:allpro':('All-Pro','Nameplate',400),
    'plate:legend':('Legend','Nameplate',900),'plate:speed':('Speedster','Nameplate',180)}
DEFAULTS=['bg:night','plate:base']
GEAR={
    'shell':{'team':('Team shell',0),'glacier':('Glacier white',90),'carbon':('Carbon stripe',150),
             'royal':('Gilded crown',330),'nova':('Supernova',420),
             'falcon':('Silver wings',375),'comet':('Comet tail',325),'ronin':('Crimson crest',450),
             'orca':('Riptide fin',340),'circuit':('Night circuit',285),
             'ram':('Iron horns',395),'cherry':('Cherry blossom',245),
             'champion':('Champion',1),'ice':('Zero Below',1)},
    'mask':{'team':('Standard',0),'cage':('Steel grid',110),'fang':('Fangs',175),
            'gilt':('Gold bars',225),'voltage':('Volt guard',180)},
    'visor':{'clear':('Clear',0),'black':('Smoke',75),'ice':('Blue mirror',140),'flare':('Solar flare',170),
             'prism':('Prism',220),'toxic':('Acid green',150),'rose':('Rose tint',125),'violet':('Ultraviolet',175),
             'chrome':('Quicksilver',185),'sunset':('Sunset',200),'aurora':('Aurora',220)},
    'gloves':{'standard':('Team gloves',0),'lemon':('Volt',65),'candy':('Bubblegum',95),'gold':('24K',160),
              'plasma':('Plasma',125),'glacier':('Frostbite',90),'ember':('Hot hands',110),'midnight':('Midnight',80)},
    'sleeves':{'team':('Standard',0),'black':('Blackout',90),'arctic':('Polar stripe',145),
               'wrap':('Wrist tape',60),'blaze':('Embers',175),'pulse':('Electric',165)},
    'cleats':{'team':('Classic',0),'neon':('Lime flash',115),'ice':('Ice blue',125),
              'rose':('Bubblegum',120),'eclipse':('Deep space',190),'flame':('Afterburn',155),
              'mint':('Sea glass',155),'onyx':('Onyx',140)},
    'tattoo':{'team':('No ink',0),'bands':('Black bands',80),'bolt':('Bolt',120),
              'waves':('Tidal ink',150),'scales':('Dragon scales',180)},
    'towel':{'team':('No towel',0),'snow':('Classic white',60),'fire':('Fire trail',100),
             'check':('Checkered',140),'volt':('Volt bolt',125)},
    'plate':{'team':('No plate',0),'chrome':('Steel',110),'gold':('Gold star',240),
             'pixel':('Bit crush',180),'flame':('Redline',160)},
    'number':{'team':('Original number',0)},
    'stride':{'team':('Classic',0),'dash':('Track star',160),'high':('High step',190),'power':('Freight train',185)},
    'dance':{'team':('Classic',0),'spike':('Spike',160),'shuffle':('Shuffle',195),
             'spin':('Sky spin',210),'snowball':('Snowball',1)},
    'aura':{'team':('Original',0),'solar':('Sunburst',225),'orbit':('Ion orbit',240),
            'bloom':('Cherry haze',215),'ghost':('Spectral',225)}}
# These require a grant in the items table. A shop request can never grant one.
REWARD_GEAR={'gear:shell:champion','gear:shell:ice','gear:dance:snowball'}
ARM_GEAR=('gloves','sleeves','tattoo')
PERFORMANCE_GEAR=('stride','dance','aura')  # Movement and effects only. No attribute changes.

# One weighted feature roll in basis points. Two lower base slots can
# never smuggle an elite card into a pack outside the displayed odds.
PACK_BANDS=((100,100),(99,99),(96,98),(90,95),(85,89),(80,84),(75,79))
PACKS={
    'gameday':dict(name='Game Day',cost=250,base=[55,74],weights=[1,10,19,170,600,2200,7000]),
    'pro':dict(name='Pro',cost=500,base=[64,79],weights=[2,25,53,520,2400,7000,0]),
    'elite':dict(name='Elite',cost=900,base=[70,84],weights=[5,60,185,1750,8000,0,0]),
    'dynasty':dict(name='Dynasty',cost=1500,base=[75,89],weights=[10,125,565,9300,0,0,0])}
PACK_COST=PACKS['gameday']['cost']
KIT_COST=160
START=1000
RNG=random.SystemRandom()
SCHEMA="""
CREATE TABLE IF NOT EXISTS members(
 id INTEGER PRIMARY KEY, handle TEXT NOT NULL UNIQUE COLLATE NOCASE,
 email TEXT UNIQUE COLLATE NOCASE, password TEXT, discord TEXT UNIQUE,
 balance INTEGER NOT NULL DEFAULT 0 CHECK(balance>=0), created INTEGER NOT NULL,
 favorite TEXT, lineup TEXT NOT NULL DEFAULT '[]', banner TEXT NOT NULL DEFAULT 'bg:night',
 plate TEXT NOT NULL DEFAULT 'plate:base', kit TEXT, away INTEGER DEFAULT 0,
 campaign TEXT, recovery TEXT);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, owner INTEGER NOT NULL REFERENCES members,
 expires INTEGER NOT NULL, via TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS journal(id INTEGER PRIMARY KEY,owner INTEGER NOT NULL REFERENCES members,
 amount INTEGER NOT NULL, reason TEXT NOT NULL, ts INTEGER NOT NULL, ref TEXT, UNIQUE(owner,ref));
CREATE INDEX IF NOT EXISTS journal_owner ON journal(owner,id);
CREATE TABLE IF NOT EXISTS items(owner INTEGER NOT NULL REFERENCES members,item TEXT NOT NULL, PRIMARY KEY(owner,item));
CREATE TABLE IF NOT EXISTS inventory(id INTEGER PRIMARY KEY,owner INTEGER NOT NULL REFERENCES members,
 card TEXT NOT NULL,bound INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS equipment(owner INTEGER NOT NULL REFERENCES members,
 asset INTEGER NOT NULL REFERENCES inventory, slot TEXT NOT NULL, style TEXT NOT NULL,
 PRIMARY KEY(owner,asset,slot));
CREATE INDEX IF NOT EXISTS inventory_owner ON inventory(owner);
CREATE INDEX IF NOT EXISTS inventory_edition ON inventory(card);
CREATE TRIGGER IF NOT EXISTS one_of_one BEFORE INSERT ON inventory
WHEN NEW.card IN ('legend:eclipse','legend:spot','legend:creator') AND EXISTS(SELECT 1 FROM inventory WHERE card=NEW.card)
BEGIN SELECT RAISE(ABORT,'Edition already issued'); END;
CREATE TABLE IF NOT EXISTS listings(id INTEGER PRIMARY KEY,seller INTEGER NOT NULL REFERENCES members,
 asset INTEGER NOT NULL REFERENCES inventory,bid INTEGER NOT NULL,buyer INTEGER REFERENCES members,
 buyout INTEGER NOT NULL,ends INTEGER NOT NULL,status TEXT NOT NULL DEFAULT 'live');
CREATE UNIQUE INDEX IF NOT EXISTS live_listings ON listings(asset) WHERE status='live';
CREATE TABLE IF NOT EXISTS tickets(id INTEGER PRIMARY KEY,owner INTEGER NOT NULL REFERENCES members,
 legs TEXT NOT NULL,stake INTEGER NOT NULL,ts INTEGER NOT NULL,price REAL NOT NULL,
 status TEXT NOT NULL DEFAULT 'open',paid INTEGER DEFAULT 0);
CREATE INDEX IF NOT EXISTS open_tickets ON tickets(status);
CREATE TABLE IF NOT EXISTS picks(owner INTEGER NOT NULL REFERENCES members, event TEXT NOT NULL,
 team TEXT NOT NULL,week INTEGER NOT NULL,result TEXT NOT NULL DEFAULT 'open', PRIMARY KEY(owner,event));
CREATE TABLE IF NOT EXISTS controls(event TEXT PRIMARY KEY, deadline INTEGER,result TEXT,admin INTEGER,updated INTEGER);
CREATE TABLE IF NOT EXISTS actions(owner INTEGER, nonce TEXT,ts INTEGER, PRIMARY KEY(owner,nonce));
CREATE TABLE IF NOT EXISTS records(id INTEGER PRIMARY KEY,owner INTEGER REFERENCES members,
 mode TEXT NOT NULL,score INTEGER NOT NULL,ts INTEGER NOT NULL,detail TEXT);
CREATE INDEX IF NOT EXISTS record_mode ON records(mode,score);
CREATE TABLE IF NOT EXISTS pending(id TEXT PRIMARY KEY,owner INTEGER,fee INTEGER,mode TEXT,ts INTEGER);
"""
class Problem(Exception):
    def __init__(self,message,status=400):
        self.status=status
        super().__init__(message)

def require(ok,msg='Check the selection and try again.',status=400):
    if not ok:raise Problem(msg,status)

def integer(x,low=1,high=100000000):
    require(type(x) is int and low<=x<=high,f'Enter a whole number between {low:,} and {high:,}.')
    return x

def hashed(raw):
    return hashlib.sha256(raw.encode()).hexdigest()

def password_hash(password,salt=None):
    salt=salt or secrets.token_hex(16)
    key=hashlib.scrypt(password.encode(),salt=bytes.fromhex(salt),n=32768,r=8,p=1,maxmem=64*1024*1024,dklen=32)
    return salt+':'+key.hex()

def verify(password,stored):
    check=password_hash(password,stored.split(':')[0] if stored else None)
    return bool(stored and hmac.compare_digest(stored,check))

def now():return int(time.time())
def today():return datetime.now(EAST).date().isoformat()
def rows(db,sql,*args):return [dict(r) for r in db.execute(sql,args)]
def one(db,sql,*args):return db.execute(sql,args).fetchone()
def mint():return secrets.token_urlsafe(32)

def move(db,user,amount,reason,ref=None):
    if ref and one(db,'SELECT 1 FROM journal WHERE owner=? AND ref=?',user,ref):return False
    changed=db.execute('UPDATE members SET balance=balance+? WHERE id=? AND balance+?>=0',(amount,user,amount))
    require(changed.rowcount,'Not enough GFA coins for that.')
    db.execute('INSERT INTO journal(owner,amount,reason,ts,ref) VALUES(?,?,?,?,?)',(user,amount,reason,now(),ref))
    return True

def create(db,name,email=None,password=None,discord=None):
    name=name.strip()
    require(re.fullmatch('[a-zA-Z0-9_]{3,20}',name),'Use 3–20 letters, numbers or underscores for your username.')
    require(name.casefold() not in ('admin','officialgfa','commissioner','gfa','moderator','support'),'Choose another username.')
    require((email and password) or discord)
    try:
        recovery=secrets.token_hex(12) if email else None
        user=db.execute('INSERT INTO members(handle,email,password,discord,created,recovery) VALUES(?,?,?,?,?,?)',
                        (name,email,password,discord,now(),hashed(recovery) if recovery else None)).lastrowid
    except sqlite3.IntegrityError:raise Problem('This username or sign-in is in use. Try another name or sign in.',409)
    move(db,user,START,'Welcome to GFA','welcome')
    return user,recovery

def session(db,user,via):
    token=mint()
    db.execute('INSERT INTO sessions VALUES(?,?,?,?)',(hashed(token),user,now()+14*86400,via))
    return token

def member(db,token):
    u=one(db,'SELECT m.*,s.via FROM sessions s JOIN members m ON s.owner=m.id WHERE s.token=? AND s.expires>?',hashed(token),now())
    require(u,'Sign in to continue.',401)
    return dict(u)

def settle_market(db):
    for item in rows(db,"SELECT * FROM listings WHERE status='live' AND ends<=?",now()):
        sale(db,item,item['buyer'],item['bid'])

def sale(db,item,buyer,amount):
    if buyer:
        db.execute('DELETE FROM equipment WHERE asset=?',(item['asset'],))
        db.execute('UPDATE inventory SET owner=? WHERE id=?',(buyer,item['asset']))
        move(db,item['seller'],amount,'Auction sale',f"sale:{item['id']}")
    db.execute("UPDATE listings SET buyer=?,bid=?,status=? WHERE id=?",(buyer,amount,'sold' if buyer else 'expired',item['id']))

def bid(db,user,data,op):
    listing=one(db,"SELECT * FROM listings WHERE id=? AND status='live'",integer(data.get('id')))
    require(listing and listing['ends']>now(),'That auction has closed.',409)
    if op=='cancel':
        require(listing['seller']==user and not listing['buyer'],'Only unbid listings can be withdrawn.')
        db.execute("UPDATE listings SET status='withdrawn' WHERE id=?",(listing['id'],))
        return
    require(listing['seller']!=user,'You already own this card.')
    amount=listing['buyout'] if op=='buyout' else integer(data.get('amount'),1,100000)
    minimum=listing['bid']+int(bool(listing['buyer']))
    require(minimum<=amount<=listing['buyout'],'Bid has changed. Refresh the auction.')
    if listing['buyer']:move(db,listing['buyer'],listing['bid'],'Bid returned')
    move(db,user,-amount,'Card purchase' if amount==listing['buyout'] else 'Auction bid held')
    if amount==listing['buyout']:sale(db,listing,user,amount)
    else:db.execute("UPDATE listings SET buyer=?,bid=? WHERE id=?",(user,amount,listing['id']))

def inventory(db,user):
    return rows(db,"""SELECT i.id,i.card,i.bound,l.id listing,k.asset IS NOT NULL AS locked
                  FROM inventory i LEFT JOIN card_locks k ON k.asset=i.id LEFT JOIN listings l
                  ON l.asset=i.id AND l.status='live' WHERE i.owner=? AND i.bound<>2 ORDER BY i.id""",user)

def add_card(db,user,key,bound=0):
    return db.execute('INSERT INTO inventory(owner,card,bound) VALUES(?,?,?)',(user,key,bound)).lastrowid

def issued(db):
    return [key for key in UNIQUE if one(db,'SELECT 1 FROM inventory WHERE card=?',key)]

def draw_pack(league,pack,claimed=()):
    roll=RNG.randrange(10000)
    for (lo,hi),weight in zip(PACK_BANDS,pack['weights']):
        if roll<weight:break
        roll-=weight
    else:raise ValueError('Incomplete pack odds')
    a,b=pack['base']
    pool=[k for k,c in league.cards.items() if a<=c['ovr']<=b and 'edition' not in c]
    if lo==100 and all(k in claimed for k in UNIQUE):lo=hi=99
    feature=[k for k,c in league.cards.items() if lo<=c['ovr']<=hi and not c.get('drop') and k not in claimed]
    require(len(pool)>=2 and feature,'This pack is unavailable while cards refresh.',409)
    return RNG.sample(pool,2)+[RNG.choice(feature)]

def get_lineup(db,u,league,lineup=None):
    ids=json.loads(u['lineup']) if lineup is None else lineup
    require(isinstance(ids,list) and len(ids)==7 and all(type(i) is int for i in ids) and len(set(ids))==7,'Choose seven different cards.')
    available={r['id']:r['card'] for r in inventory(db,u['id']) if not r['listing']}
    cards=[league.cards[available[i]] for i in ids if available.get(i) in league.cards]
    require(len({c['id'] for c in cards})==7,'Select seven different player editions from your collection.')
    require(any(c['role']=='QB' for c in cards),'Your seven need a quarterback.')
    worn=equipment(db,u['id'])
    return [dict(c,gear=worn.get(str(i),{})) for c,i in zip(cards,ids)]

def equipment(db,user):
    worn={}
    for i,slot,style in db.execute('SELECT asset,slot,style FROM equipment WHERE owner=?',(user,)):
        worn.setdefault(str(i),{})[slot]=style
    return worn

def lineup_action(db,u,data,league,op):
    user=u['id']
    tid=data.get('team')
    if op=='starter':
        require(not u['favorite'],'Starter pack already opened.',409)
        keys=data.get('cards')
        require(tid in league.current and isinstance(keys,list) and len(keys)==2 and keys[0]!=keys[1],'Select one current team and two players.')
        stars=[league.cards[k] for k in keys if k in league.cards and league.cards[k]['team']==tid and league.cards[k]['season']=='I']
        require(len(stars)==2,'Pick two players on this roster.')
        pool=[c for c in league.cards.values() if 55<c['ovr']<=68 and c['id'] not in keys]
        chosen=squad(pool,stars,True)
        require(len(chosen)==7 and any(league.cards[k]['role']=='QB' for k in chosen),'Not enough players in the starter pool.')
        lineup=[add_card(db,user,k,1) for k in chosen]
        db.execute('INSERT INTO items VALUES(?,?)',(user,'kit:'+tid))
        db.execute('UPDATE members SET lineup=?,favorite=?,kit=? WHERE id=?',(json.dumps(lineup),tid,tid,user))
        return {'cards':chosen}
    if op=='lineup':
        get_lineup(db,u,league,data.get('cards',[]))
        db.execute('UPDATE members SET lineup=? WHERE id=?',(json.dumps(data['cards']),user))
    if op=='pack':
        require(u['favorite'],'Open your free starter first.')
        tier=data.get('tier','gameday')
        require(isinstance(tier,str) and tier in PACKS,'Choose a pack tier.')
        pack=PACKS[tier]
        move(db,user,-pack['cost'],pack['name']+' pack')
        drawn=draw_pack(league,pack,issued(db))
        for key in drawn:add_card(db,user,key)
        return {'cards':drawn,'tier':tier}
    if op=='gear':
        asset=integer(data.get('asset'))
        slot,style=data.get('slot'),data.get('style')
        require(isinstance(slot,str) and isinstance(style,str))
        hand=data.get('hand','both')
        require(hand=='both' or (hand in ('left','right') and slot in ARM_GEAR))
        custom_number=slot=='number' and re.fullmatch(r'(?:00|[1-9]?[0-9])',style)
        require(custom_number or style in GEAR.get(slot,{}))
        owned=next((i for i in inventory(db,user) if i['id']==asset and not i['listing']),None)
        require(owned and owned['card'] in league.cards,'Choose a card in your locker.')
        card=league.cards[owned['card']]
        require(not card.get('foil') or slot in PERFORMANCE_GEAR,'Signature editions keep their own outfit.')
        require(slot!='cleats' or card['ovr']<99,'Gold cleats stay on 99 and 100 OVR cards.')
        title,cost=('Jersey number',0) if custom_number else GEAR[slot][style]
        key='gear:'+slot+':'+style
        if cost and not one(db,'SELECT 1 FROM items WHERE owner=? AND item=?',user,key):
            require(key not in REWARD_GEAR,'Earn this reward in the event first.')
            require(data.get('buy') is True,'Unlock this gear first.')
            move(db,user,-cost,'Gear · '+title,key)
            db.execute('INSERT INTO items VALUES(?,?)',(user,key))
        if hand!='both':
            slot=hand+':'+slot
        elif slot in ARM_GEAR:
            # 'Both' replaces any previous pair of per-arm overrides.
            db.execute('DELETE FROM equipment WHERE owner=? AND asset=? AND slot IN (?,?)',
                       (user,asset,'left:'+slot,'right:'+slot))
        db.execute('INSERT OR REPLACE INTO equipment VALUES(?,?,?,?)',(user,asset,slot,style))
    if op in ('buy','equip'):
        key=data.get('item')
        require(isinstance(key,str) and (key in COSMETICS or (key.startswith('kit:') and key[4:] in league.teams)))
        cost=COSMETICS[key][2] if key in COSMETICS else KIT_COST
        owned=key in DEFAULTS or one(db,'SELECT 1 FROM items WHERE owner=? AND item=?',user,key)
        if op=='buy':
            require(key not in PRIZES,'Earn this in Sevens.')
            require(not owned,'Already in your locker.')
            move(db,user,-cost,COSMETICS[key][0] if key in COSMETICS else 'Uniforms · '+league.teams[key[4:]]['name'])
            db.execute('INSERT INTO items VALUES(?,?)',(user,key))
        else:
            require(owned,'Unlock this item first.')
            if key.startswith('kit:'):
                db.execute('UPDATE members SET kit=?,away=? WHERE id=?',(key[4:],int(data.get('away') is True),user))
            elif key.startswith('plate:'):db.execute('UPDATE members SET plate=? WHERE id=?',(key,user))
            else:db.execute('UPDATE members SET banner=? WHERE id=?',(key,user))
    if op=='list':
        asset=integer(data.get('asset'))
        require(asset not in json.loads(u['lineup']),'Move this card to the bench before listing it.')
        from competition import sealed
        own=one(db,'SELECT card FROM inventory WHERE owner=? AND id=? AND bound=0',user,asset)
        require(own,'Starter cards stay with your team.')
        require(not one(db,'SELECT 1 FROM card_locks WHERE asset=?',asset),'Unlock this copy before listing it.',409)
        require(not sealed(own['card']),'Winter trading opens December 25.')
        price=integer(data.get('price'),5,99999)
        buyout=integer(data.get('buyout'),price+1,100000)
        hours=data.get('hours')
        require(hours in (1,6,24))
        require(not one(db,"SELECT 1 FROM listings WHERE asset=? AND status='live'",asset),'Already listed.')
        db.execute('INSERT INTO listings(seller,asset,bid,buyout,ends) VALUES(?,?,?,?,?)',(user,asset,price,buyout,now()+hours*3600))

def locks(db,league):
    result=league.events.copy()
    for row in db.execute('SELECT * FROM controls'):
        if row['event'] in result:result[row['event']]=0 if row['result'] else row['deadline']
    return result

def place(db,user,league,data,op):
    deadlines=locks(db,league)
    if op=='pick':
        event=data.get('event')
        g=league.games.get(event)
        require(g and deadlines.get(event,0)>now() and data.get('team') in (g['homeTeamId'],g['awayTeamId']),'Picks are closed for that game.')
        db.execute("""INSERT INTO picks(owner,event,team,week) VALUES(?,?,?,?)
                      ON CONFLICT(owner,event) DO UPDATE SET team=excluded.team WHERE result='open'""",(user,event,data['team'],g['week']))
        return
    stake=integer(data.get('stake'),1,1000)
    choices=data.get('legs')
    require(isinstance(choices,list) and 1<=len(choices)<=6,'Choose between one and six legs.')
    legs=[]
    for choice in choices:
        require(isinstance(choice,dict))
        leg=league.book.get(choice.get('id'))
        require(leg and choice.get('line')==leg['line'] and choice.get('odds')==leg['odds'],'A line moved. Refresh and check the new price.',409)
        require(deadlines.get(leg['event'],0)>now(),'Picks have closed for this event.',409)
        require(not any(prev['event']==leg['event'] and
                        (leg['kind']!='prop' or prev['kind']!='prop' or prev['player']==leg['player'])
                        for prev in legs),'Use one leg per game, or combine props from different players.')
        require(leg['kind']!='future' or len(choices)==1,'Season futures are singles.')
        legs.append(leg)
    odds=math.prod(l['odds'] for l in legs)
    require(odds<=300,'Maximum combined return is 300×. Remove a leg.')
    move(db,user,-stake,'Picks · '+('Parlay' if len(legs)>1 else 'Single'))
    db.execute('INSERT INTO tickets(owner,legs,stake,ts,price) VALUES(?,?,?,?,?)',(user,json.dumps(legs),stake,now(),odds))

def grade(db,league):
    """Settle from trusted league results only. Missing appearances and void games refund."""
    outcomes={r['event']:r['result'] for r in db.execute('SELECT * FROM controls WHERE result IS NOT NULL')}
    for t in rows(db,"SELECT * FROM tickets WHERE status='open'"):
        legs=json.loads(t['legs'])
        for l in legs:l['result']=league.result(l,outcomes)
        results={l['result'] for l in legs}
        state='lost' if 'lost' in results else 'open' if 'open' in results else 'won' if 'won' in results else 'void'
        payout=0
        if state in ('won','void'):
            payout=math.floor(t['stake']*math.prod(l['odds'] for l in legs if l['result']=='won')+.5)
            move(db,t['owner'],payout,'Ticket '+state,'ticket:'+str(t['id']))
        db.execute('UPDATE tickets SET legs=?,status=?,paid=? WHERE id=?',(json.dumps(legs),state,payout,t['id']))
    for p in rows(db,"SELECT * FROM picks WHERE result='open'"):
        result=league.result({'kind':'win','event':p['event'],'side':p['team'],'line':0},outcomes)
        if result=='open':continue
        if result=='won':move(db,p['owner'],15,'Pick’em win','pick:'+p['event'])
        db.execute('UPDATE picks SET result=? WHERE owner=? AND event=?',(result,p['owner'],p['event']))

def control(db,user,league,data):
    event=data.get('event')
    require(event in league.events,'Event is no longer open.')
    old=one(db,'SELECT * FROM controls WHERE event=?',event)
    require(not old or not old['result'],'Already settled.')
    outcome=data.get('result')
    if outcome:
        require(event.startswith('future:') and (outcome=='void' or
                any(x['side']==outcome for x in league.futures[event[7:]])))
        require(data.get('confirm')==event,'Confirm the award before settling.')
        deadline=0
    else:
        deadline=integer(data.get('deadline'),0,now()+366*86400)
        if deadline:
            require(deadline>now(),'Choose a future closing time.')
            if not event.startswith('future:'):
                game=league.games[event]
                if any(game.get(k) for k in ('kickoff','scheduledAt','kickoffAt')):
                    require(deadline<=league.events[event],'Picks must close by the official kickoff.')
    db.execute('INSERT OR REPLACE INTO controls VALUES(?,?,?,?,?)',(event,deadline,outcome or None,user,now()))
    if outcome:grade(db,league)

class Store:
    def __init__(self,path):
        self.path=path
        path.parent.mkdir(exist_ok=True,parents=True)
        with self.transaction() as db:
            from competition import SCHEMA as COMPETITIONS
            from trades import SCHEMA as TRADES
            from exchange_plus import SCHEMA as EXCHANGE
            from community import SCHEMA as COMMUNITY
            db.executescript(SCHEMA+COMPETITIONS+TRADES+EXCHANGE+COMMUNITY)
            for r in rows(db,'SELECT * FROM pending'):
                if r['fee']:move(db,r['owner'],r['fee'],'Interrupted game refund','refund:'+r['id'])
            db.execute('DELETE FROM pending')
        os.chmod(path,0o600)

    @contextmanager
    def transaction(self):
        db=sqlite3.connect(self.path,timeout=3)
        db.row_factory=sqlite3.Row
        try:
            db.execute('PRAGMA foreign_keys=ON')
            db.execute('BEGIN IMMEDIATE')
            yield db
            db.commit()
        finally:db.close()

    def action(self,db,u,data,league,admin=False):
        user=u['id']
        op=data.get('op')
        import exchange_plus
        if op=='circuit':
            import circuit
            return circuit.action(db,u,data,league)
        if op in exchange_plus.OPS:
            return exchange_plus.action(db,u,data,league)
        if op=='claimMaster':
            import sets_sevens
            return sets_sevens.master(db,u,league)
        if op=='redeemSet':
            import sets_sevens
            return sets_sevens.action(db,u,data,league)
        if op in ('tradeLookup','tradeOffer','tradeCounter','tradeAccept','tradeDecline','tradeCancel'):
            import trades
            return trades.action(db,u,data,league)
        if op in ('venue','snowpack','advent','community'):
            import competition
            return competition.action(db,u,data,league)
        if op=='daily':
            require(move(db,user,100,'Daily bonus','daily:'+today()),'Bonus already collected today.')
        elif op in ('pack','starter','gear','buy','equip','lineup','list'):
            return lineup_action(db,u,data,league,op)
        elif op in ('bid','buyout','cancel'):bid(db,user,data,op)
        elif op in ('ticket','pick'):place(db,user,league,data,op)
        elif op=='control':
            require(admin,'Commissioner access required.',403)
            control(db,user,league,data)
        else:raise Problem('Unknown action.')

    def profile(self,db,user,admin=False):
        u=dict(one(db,'SELECT id,handle,balance,favorite,lineup,banner,plate,kit,away,campaign,discord IS NOT NULL AS linked FROM members WHERE id=?',user))
        for key in ('lineup','campaign'):u[key]=json.loads(u[key] or 'null')
        from competition import profile
        import trades
        import exchange_plus
        u['trades']=trades.inbox(db,user)
        u.update(exchange_plus.profile(db,user))
        u.update(venue=profile(db,user),admin=admin,gear=equipment(db,user),inventory=inventory(db,user),items=DEFAULTS+[r[0] for r in db.execute('SELECT item FROM items WHERE owner=?',(user,))],
            journal=rows(db,'SELECT amount,reason,ts FROM journal WHERE owner=? ORDER BY id DESC LIMIT 35',user),
            daily=not one(db,'SELECT 1 FROM journal WHERE owner=? AND ref=?',user,'daily:'+today()),
            history=rows(db,'SELECT mode,score,ts,detail FROM records WHERE owner=? ORDER BY id DESC LIMIT 15',user),
            best={r[0]:r[1] for r in db.execute('SELECT mode,max(score) FROM records WHERE owner=? GROUP BY mode',(user,))},
            picks=rows(db,'SELECT event,team,week,result FROM picks WHERE owner=?',user),
            tickets=rows(db,"SELECT * FROM tickets WHERE owner=? ORDER BY (status='open') DESC,id DESC LIMIT 100",user))
        for t in u['tickets']:t['legs']=json.loads(t['legs'])
        return u
