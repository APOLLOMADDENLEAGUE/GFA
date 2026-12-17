"""Live two-coach competitions. Results are committed with the parent Match receipt.

No league writes. Loan picks are catalog references, never inventory records.
The Arena holds live seats; Cup brackets, win streaks and drafts survive restarts.
"""
import json
import logging
import secrets
import time
from datetime import datetime, timedelta

import club_store as store
from club_store import one, rows, require
from club_league import EAST

SCHEMA = """
CREATE TABLE IF NOT EXISTS circuit_weekend(
 friday TEXT NOT NULL, owner INTEGER REFERENCES members, games INTEGER DEFAULT 0,
 wins INTEGER DEFAULT 0, PRIMARY KEY(friday,owner), CHECK(games BETWEEN 0 AND 15));
CREATE TABLE IF NOT EXISTS circuit_events(
 id TEXT PRIMARY KEY, event TEXT, a INTEGER, b INTEGER, stake INTEGER,
 started INTEGER, week TEXT, state TEXT DEFAULT 'playing');
CREATE INDEX IF NOT EXISTS circuit_pair ON circuit_events(event,week,a,b);
CREATE INDEX IF NOT EXISTS circuit_stakes ON circuit_events(event,started);
CREATE TABLE IF NOT EXISTS circuit_drafts(
 owner INTEGER PRIMARY KEY REFERENCES members, code TEXT NOT NULL, wins INTEGER NOT NULL,
 picks TEXT NOT NULL, offers TEXT NOT NULL, outcome TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS circuit_hill(
 id INTEGER PRIMARY KEY CHECK(id=1), holder INTEGER REFERENCES members, streak INTEGER DEFAULT 0,
 until INTEGER DEFAULT 0);
INSERT OR IGNORE INTO circuit_hill(id) VALUES(1);
CREATE TABLE IF NOT EXISTS circuit_best(
 owner INTEGER PRIMARY KEY REFERENCES members, best INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS circuit_cups(
 code TEXT PRIMARY KEY, host INTEGER REFERENCES members, created INTEGER NOT NULL, state TEXT NOT NULL,
 size INTEGER NOT NULL, bracket TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS circuit_running ON circuit_cups(state,created);
CREATE TABLE IF NOT EXISTS circuit_entries(
 code TEXT REFERENCES circuit_cups ON DELETE CASCADE, owner INTEGER REFERENCES members,
 PRIMARY KEY(code,owner));
CREATE INDEX IF NOT EXISTS circuit_coach ON circuit_entries(owner);
"""
EVENTS = ('weekend','draft','hill','cup','cap','wager')
POSITIONS = ['QB','WR','WR','WR','OL','OL','OL']
CAP = 560
STAKES = (10,25,50,100)
LIMIT = 250
TIERS = [(3,'Bronze',100),(6,'Silver',150),(9,'Gold',200),(12,'Elite',250),(15,'Perfect',300)]
WEEK_LIMIT = 15
PAIR_LIMIT = 3
CROWN_WINDOW = 120
CHECK_IN = 600
SIGN_UP = 1800
log = logging.getLogger(__name__)


def now():
    return store.now()


def award(db,user,key,title,note):
    from community import trophy
    trophy(db,user,'cup:'+key,title,note)


def weekend():
    """Friday midnight through Sunday night, including DST weekends."""
    day = datetime.fromtimestamp(now(),EAST).date()
    elapsed=(day.weekday()-4)%7
    start=day-timedelta(days=elapsed)
    return start.isoformat(), elapsed<3, (start+timedelta(days=7)).isoformat()


def record_week(db,uid,week):
    row=one(db,'SELECT games,wins FROM circuit_weekend WHERE friday=? AND owner=?',week,uid)
    return dict(row) if row else dict(games=0,wins=0)


def remaining(db,uid):
    start=int(datetime.fromtimestamp(now(),EAST).replace(hour=0,minute=0,second=0,microsecond=0).timestamp())
    used=one(db,"""SELECT coalesce(sum(stake),0) FROM circuit_events
      WHERE event='wager' AND started>=? AND (a=? OR b=?) AND
      (state='decided' OR (state='playing' AND id IN (SELECT id FROM pending)))""",start,uid,uid)[0]
    return max(LIMIT-used,0)


def draft(db,uid):
    row=one(db,'SELECT * FROM circuit_drafts WHERE owner=?',uid)
    if row:
        return dict(code=row['code'],picks=json.loads(row['picks']),offers=json.loads(row['offers']),
                    wins=row['wins'],outcome=row['outcome'])


def offer(league,picks):
    if len(picks)==7:return []
    chosen={league.cards[key]['name'].lower() for key in picks}
    choices=[]
    for i in range(3):
        pool=[k for k,c in league.cards.items() if c['role']==POSITIONS[len(picks)] and
              not c.get('drop') and c.get('team') and c['ovr']>=78 and c['name'].lower() not in chosen]
        require(pool,'Draft is being refreshed. Try again shortly.')
        featured=[k for k in pool if league.cards[k].get('foil')]
        key=secrets.choice(featured if i==0 and featured else pool)
        choices.append(key)
        chosen.add(league.cards[key]['name'].lower())
    return choices


def pick(db,uid,d,league):
    run=draft(db,uid)
    if d['task']=='draft':
        require(not run or run['outcome'],'Finish this draft first.')
        code=secrets.token_hex(8)
        db.execute("INSERT OR REPLACE INTO circuit_drafts VALUES(?,?,0,'[]',?,'')",
                   (uid,code,json.dumps(offer(league,[]))))
        return
    require(run and not run['outcome'] and run['code']==d.get('code') and
            d.get('card') in run['offers'],'Choose one of your current three offers.')
    picks=run['picks']+[d['card']]
    require(all(k in league.cards for k in picks),'Draft roster unavailable. Refresh your catalog.')
    db.execute('UPDATE circuit_drafts SET picks=?,offers=? WHERE owner=?',
               (json.dumps(picks),json.dumps(offer(league,picks)),uid))


def load_cup(db,code):
    require(isinstance(code,str) and len(code)==6,'Enter a six-character bracket code.')
    row=one(db,'SELECT * FROM circuit_cups WHERE code=?',code)
    require(row,'No bracket with that code.')
    return dict(row,bracket=json.loads(row['bracket']))


def save(db,cup):
    db.execute('UPDATE circuit_cups SET state=?,bracket=? WHERE code=?',
               (cup['state'],json.dumps(cup['bracket']),cup['code']))


def member_cup(db,uid,active=True):
    return one(db,"""SELECT c.code FROM circuit_entries e JOIN circuit_cups c ON e.code=c.code
        WHERE owner=? AND (c.state IN ('open','live') OR ?) ORDER BY c.created DESC,c.rowid DESC LIMIT 1""",
               uid,int(not active))


def signup(db,uid,d):
    task=d['task']
    if task=='withdraw':
        cup=load_cup(db,d.get('code'))
        require(cup['state']=='open','This bracket has already started.')
        require(db.execute('DELETE FROM circuit_entries WHERE code=? AND owner=?',(cup['code'],uid)).rowcount)
        del cup['bracket']['seeds'][str(uid)]
        if uid==cup['host']:
            db.execute('DELETE FROM circuit_cups WHERE code=?',(cup['code'],))
        else:save(db,cup)
        return
    db.execute("DELETE FROM circuit_cups WHERE state='open' AND created<=?",(now()-SIGN_UP,))
    require(not member_cup(db,uid),'You are already in a bracket.')
    if task=='host':
        size=d.get('size')
        require(type(size) is int and size in (8,16),'Choose eight or sixteen players.')
        code=''.join(secrets.choice('ABCDEFGHJKLMNPQRSTUVWXYZ23456789') for _ in range(6))
        db.execute("INSERT INTO circuit_cups VALUES(?,?,?,'open',?,?)",
                   (code,uid,now(),size,json.dumps(dict(seeds={},games={}))))
    else:
        code=d.get('code')
    cup=load_cup(db,code)
    seeds=cup['bracket']['seeds']
    require(cup['state']=='open' and len(seeds)<cup['size'],'This bracket is closed.')
    db.execute('INSERT INTO circuit_entries VALUES(?,?)',(code,uid))
    seeds[str(uid)]=one(db,'SELECT handle FROM members WHERE id=?',uid)[0]
    if len(seeds)==cup['size']:
        cup['state']='live'
        players=[int(n) for n in seeds]
        secrets.SystemRandom().shuffle(players)
        for index in range(0,len(players),2):
            pair(cup,(cup['size']+index)//2,players[index:index+2])
    save(db,cup)
    return dict(code=code)


def pair(cup,slot,players):
    cup['bracket']['games'][str(slot)]=dict(players=players,due=now()+CHECK_IN)


def advance(db,cup,slot,winner,scores=None,reason='Final'):
    """Binary tree. Pair the next round as soon as both feeder matches resolve."""
    games=cup['bracket']['games']
    game=games[str(slot)]
    require('winner' not in game and winner in [None,*game['players']],'Already settled.')
    game.update(winner=winner,scores=scores,reason=reason)
    if slot==1:
        cup['state']='done'
        if winner and any(g.get('reason') in ('Final','Forfeit') and g.get('winner')==winner for g in games.values()):
            award(db,winner,'bracket:'+cup['code'],'Tournament champion',f"{cup['size']}-team bracket")
    elif 'winner' in games.get(str(slot^1),{}):
        parent=slot//2
        players=[games[str(n)]['winner'] for n in (2*parent,2*parent+1)]
        pair(cup,parent,players)
        if None in players:
            advance(db,cup,parent,players[0] or players[1],None,'Bye' if any(players) else 'No show')


def action(db,u,d,league):
    require(u['favorite'],'Open your starter first.')
    task=d.get('task')
    if task in ('host','enter','withdraw'):return signup(db,u['id'],d)
    require(task in ('draft','pick'),'Choose a competition action.')
    return pick(db,u['id'],d,league)


def hill(db):
    r=one(db,'SELECT m.handle,h.* FROM circuit_hill h LEFT JOIN members m ON m.id=h.holder')
    return dict(r) if r['until']>now() else dict(holder=None,streak=0,until=0,handle=None)


def arena_games(arena):
    return [m for m in set(arena.games.values()) if getattr(m,'kind',None)=='circuit'] if arena else []



def status(db,uid,arena=None):
    week,active,opens=weekend()
    w=record_week(db,uid,week)
    w.update(friday=week,active=active,opens=opens,tiers=TIERS,limit=WEEK_LIMIT,pairLimit=PAIR_LIMIT)
    w['board']=rows(db,"""SELECT m.handle,w.games,w.wins FROM circuit_weekend w
          JOIN members m ON m.id=w.owner WHERE w.friday=? ORDER BY w.wins DESC,w.games,m.handle LIMIT 10""",week)
    games=arena_games(arena)
    line={event:sum(m.event==event and not m.playing and not m.sides[0].get('target')
                    and m.sides[0]['uid'] in arena.sockets for m in games) for event in EVENTS}
    challenges=[dict(invite=m.sides[0]['invite'],stake=m.fee,handle=m.sides[0]['name'])
                for m in games if uid and m.event=='wager' and not m.playing
                and m.sides[0]['target']==uid and m.sides[0]['uid'] in arena.sockets
                and time.monotonic()-m.created<180]
    throne=hill(db)
    if any(m.event=='hill' and not m.playing and m.sides[0].get('defending') for m in games):
        throne=dict(one(db,'SELECT m.handle,h.* FROM circuit_hill h JOIN members m ON m.id=h.holder'),queued=True)
    throne.update(board=rows(db,"""SELECT m.handle,b.best FROM circuit_best b JOIN members m
                              ON b.owner=m.id ORDER BY b.best DESC,m.handle LIMIT 10"""))
    battle=next((m for m in games if m.event=='hill' and m.playing),None)
    if battle:throne['battle']=dict(names=[s['name'] for s in battle.sides],scores=battle.seven.score)
    invites=rows(db,"""SELECT c.code,c.size,m.handle,count(e.owner) AS seats FROM circuit_cups c
          JOIN members m ON c.host=m.id JOIN circuit_entries e ON c.code=e.code
          WHERE c.state='open' AND c.created>? GROUP BY c.code ORDER BY c.created DESC LIMIT 12""",now()-SIGN_UP)
    entry=member_cup(db,uid) or member_cup(db,uid,False)
    mine=None
    if entry:
        cup=load_cup(db,entry[0])
        if cup['state']!='open' or cup['created']+SIGN_UP>now():
            mine=dict(cup,closes=cup['created']+SIGN_UP)
            for m in games:
                if m.event!='cup' or m.sides[0]['cup']!=cup['code']:continue
                match=mine['bracket']['games'].get(str(m.sides[0]['slot']))
                if not match or 'winner' in match:continue
                if m.playing:
                    match['live']=score_order(m,match)
                elif m.sides[0]['uid'] in arena.sockets:
                    match['waiting']=m.sides[0]['name']
    return dict(weekend=w,hill=throne,cap=CAP,draft=draft(db,uid),cups=invites,cup=mine,
                stakes=STAKES,limit=LIMIT,remaining=remaining(db,uid),waiting=line,challenges=challenges)


def score_order(match,pairing):
    return [match.seven.score[int(match.sides[0]['uid']!=uid)] for uid in pairing['players']]


def eligible_week(db,uid,week):
    require(weekend()[:2]==(week,True),'Weekend League is open Friday through Sunday Eastern.')
    require(record_week(db,uid,week)['games']<WEEK_LIMIT,'All 15 weekend entries have been used.')


def eligible_wager(db,uid,stake):
    require(type(stake) is int and stake in STAKES,'Select an available entry amount.')
    require(remaining(db,uid)>=stake,'Daily play coin entry limit reached.')
    require(one(db,'SELECT balance FROM members WHERE id=?',uid)[0]>=stake,'Not enough play coins.')


def within_limit(db,week,a,b):
    return one(db,"""SELECT count(*) FROM circuit_events WHERE event='weekend' AND week=?
        AND a=? AND b=? AND state='decided'""",week,min(a,b),max(a,b))[0]<PAIR_LIMIT


def matches(kind,a,b,db):
    if kind=='cup':return a['cup']==b['cup'] and a['slot']==b['slot']
    if kind=='wager':
        return ((not a['target'] and not b['target']) or
                (a['target']==b['uid'] and b['target']==a['uid']))
    if kind=='weekend':
        return a['week']==b['week'] and within_limit(db,a['week'],a['uid'],b['uid'])
    return True


def current_pair(cup,user):
    require(cup['state']=='live','Bracket not in progress.')
    for slot,game in cup['bracket']['games'].items():
        if 'winner' not in game and user in game['players']:
            return int(slot),game
    require(False,'Wait for your next opponent or check the final bracket.')


def admit(db,arena,match,d,league):
    """The server chooses the opponent, loan roster and fee before any debit."""
    require(match.mode=='seven' and not match.fee and not d.get('paid') and d.get('event') in EVENTS)
    event=match.event=d['event']
    a=match.sides[0]
    uid=a['uid']
    require(event=='wager' or not any(k in d for k in ('stake','target','acceptStake','invite')))
    require(event=='cap' or 'capLineup' not in d)
    require(event=='cup' or 'slot' not in d)
    require(d.get('lockSlot') is None and not any(d.get(k) for k in ('rules','penalties','variant','drill')))
    if event=='cap':
        if 'capLineup' in d:
            user=one(db,'SELECT * FROM members WHERE id=?',uid)
            ids=d['capLineup']
            require(isinstance(ids,list))
            a['players']=store.get_lineup(db,user,league,ids)
            a['assetIds']={c['id']:n for c,n in zip(a['players'],ids)}
        require(sum(c['ovr'] for c in a['players'])<=CAP,'Your starting seven exceed the cap.')
    if event=='wager':
        stake=d.get('stake')
        require(d.get('acceptStake') is True,'Confirm the same play coin amount on both sides.')
        eligible_wager(db,uid,stake)
        target=d.get('target','')
        require(isinstance(target,str) and len(target)<=20,'Enter an exact username.')
        rival=one(db,'SELECT id FROM members WHERE handle=?',target) if target else None
        require(not target or rival and rival[0]!=uid,'Choose another Club username.')
        if 'invite' in d:require(target and isinstance(d['invite'],str))
        a.update(stake=stake,target=rival[0] if target else None,invite=secrets.token_hex(12))
        match.fee=stake
    if event=='draft':
        run=draft(db,uid)
        require(run and not run['outcome'] and len(run['picks'])==7 and d.get('code')==run['code'],
                'Complete your current seven draft picks first.')
        require(all(k in league.cards for k in run['picks']),'Draft unavailable while players refresh.')
        a.update(draft=run['code'],assetIds={},lockedSlots=True,players=[dict(league.cards[k]) for k in run['picks']])
    if event=='weekend':
        a['week']=weekend()[0]
        eligible_week(db,uid,a['week'])
    if event=='cup':
        cup=load_cup(db,d.get('code'))
        slot,game=current_pair(cup,uid)
        require(game['due']>now() and type(d.get('slot')) is int and slot==d.get('slot'),'This matchup has expired.')
        a.update(cup=cup['code'],slot=slot)
    if event=='hill':
        match.search_seconds=2700
        a['defending']=hill(db)['holder']==uid
        # The pump also pairs challengers after a crown expires or is vacated.
        return match
    for other in sorted((m for m in arena_games(arena) if m.event==event and not m.playing),key=lambda m:m.created):
        b=other.sides[0]
        if (other.fee==match.fee and uid!=b['uid'] and b['uid'] in arena.sockets and
            time.monotonic()-other.created<180 and matches(event,a,b,db)):
            if 'invite' in d and d['invite']!=b['invite']:continue
            try:seat_valid(db,other)
            except store.Problem:continue
            return other
    require('invite' not in d,'This challenge has ended. Refresh to see new challenges.')
    return match


def seat_valid(db,match):
    # Recheck resources that can change in a second browser during search.
    side=match.sides[0]
    uid=side['uid']
    if match.event=='wager':eligible_wager(db,uid,match.fee)
    if match.event=='weekend':eligible_week(db,uid,side['week'])
    if match.event=='cap':held(db,side)


def held(db,side):
    owned={r['id']:r['card'] for r in store.inventory(db,side['uid']) if not r['listing']}
    require(all(owned.get(i)==key for key,i in side['assetIds'].items()),
            'A Salary Cap starter is no longer available. Choose seven again.')


def begin(db,match):
    """Recheck both waiting seats inside the same transaction as pending + journal."""
    event=match.event
    a,b=match.sides
    require(a['uid']!=b['uid'] and (event=='wager' or not match.fee))
    for side in (a,b):
        uid=side['uid']
        if event=='wager':
            require(side['stake']==match.fee,'Both coaches must agree.')
            eligible_wager(db,uid,match.fee)
        if event=='cap':held(db,side)
        if event=='weekend':eligible_week(db,uid,side['week'])
        if event=='cup':
            slot,pairing=current_pair(load_cup(db,side['cup']),uid)
            require(slot==side['slot'] and pairing['due']>now(),'This bracket pairing has changed.')
        if event=='draft':
            run=draft(db,uid)
            require(run and run['code']==side['draft'] and not run['outcome'],'This draft has ended.')
    require(matches(event,a,b,db),'That pairing is unavailable.')
    if event=='cup':
        cup=load_cup(db,a['cup'])
        cup['bracket']['games'][str(a['slot'])]['started']=True
        save(db,cup)
    db.execute("""INSERT INTO circuit_events(id,event,a,b,stake,started,week) VALUES(?,?,?,?,?,?,?)""",
               (a['key'],event,min(a['uid'],b['uid']),max(a['uid'],b['uid']),match.fee,now(),a.get('week')))


def settle_week(db,side,win):
    uid,week=side['uid'],side['week']
    db.execute("""INSERT INTO circuit_weekend VALUES(?,?,1,?) ON CONFLICT(friday,owner)
        DO UPDATE SET games=games+1,wins=wins+excluded.wins""",(week,uid,int(win)))
    row=record_week(db,uid,week)
    note=f"Weekend • {row['wins']} wins in {row['games']}/{WEEK_LIMIT}"
    for need,title,prize in TIERS:
        if win and row['wins']==need:
            if store.move(db,uid,prize,'Weekend League · '+title,f'weekend:{week}:{need}'):
                note+=f' • {title} +{prize} coins'
            if need==WEEK_LIMIT:award(db,uid,'weekend:'+week,'Perfect weekend',week)
    return note


def settle_draft(db,side,win):
    uid=side['uid']
    run=draft(db,uid)
    wins=run['wins']+int(win)
    outcome=('Champion' if wins==3 else '') if win else 'Eliminated'
    db.execute('UPDATE circuit_drafts SET wins=?,outcome=? WHERE owner=? AND code=?',
               (wins,outcome,uid,side['draft']))
    if wins==3:award(db,uid,'draft:'+run['code'],'Draft champion','Three straight online wins')
    return 'Draft Champions • '+(outcome or f'{wins}/3 wins')


def record(db,match,forfeit,refund):
    event=match.event
    sides=match.sides
    draw=match.winner is None
    names=['','']
    state='return' if refund or (draw and event=='wager') else 'decided'
    require(db.execute("UPDATE circuit_events SET state=? WHERE id=? AND state='playing'",
                       (state,sides[0]['key'])).rowcount==1,'Result already posted.')
    if refund and event!='cup':return names
    if event=='wager':
        # Match.finish handles the two pending debits and the full pot or a draw refund.
        return [f'{match.fee} entry • Play coins only']*2
    if event=='hill':
        if draw:return ['Draw • Challenge again']*2
        holder=sides[match.winner]['uid']
        prior=one(db,'SELECT * FROM circuit_hill')
        streak=1+(prior['streak'] if sides[match.winner].get('defending') and prior['holder']==holder else 0)
        db.execute('UPDATE circuit_hill SET holder=?,streak=?,until=?',(holder,streak,now()+CROWN_WINDOW))
        db.execute("""INSERT INTO circuit_best VALUES(?,?) ON CONFLICT(owner)
                      DO UPDATE SET best=max(best,excluded.best)""",(holder,streak))
        if streak==5:award(db,holder,'hill:5','King of the Hill','Five wins in a row')
        names[match.winner]=f'Crown retained for 2 min • {streak} straight • Rejoin to defend'
        names[1-match.winner]='Join the challenger queue to try again'
    if event=='cup':
        side=sides[0]
        cup=load_cup(db,side['cup'])
        slot=side['slot']
        pairing=cup['bracket']['games'][str(slot)]
        pairing.pop('started',None)
        if draw or refund:
            pairing['due']=now()+CHECK_IN
            if not refund:names=['Draw • Return to your bracket and replay']*2
        else:
            advance(db,cup,slot,sides[match.winner]['uid'],score_order(match,pairing),
                    'Forfeit' if forfeit is not None else 'Final')
            names[match.winner]='Tournament champion' if slot==1 else 'Advanced • Open your bracket'
            names[1-match.winner]='Eliminated • View the live bracket'
        save(db,cup)
    if event in ('draft','weekend'):
        for i,side in enumerate(sides):
            # Quitting always charges the leaver. Rapid forfeits cannot earn prizes.
            if forfeit is not None and forfeit!=i and (match.clock<30 or not match.moves[i]):
                names[i]='Early quit • Entry kept'
            elif event=='weekend':
                names[i]=settle_week(db,side,match.winner==i)
            elif not draw:
                names[i]=settle_draft(db,side,match.winner==i)
    return names


def pump_hill(arena,current,games):
    if any(g.playing for g in games):return
    queue=sorted((m for m in games if m.sides[0]['uid'] in arena.sockets
                  and current-m.created<m.search_seconds),key=lambda m:m.created)
    if len(queue)<2:return
    # Joining within the two-minute window preserves the crown for as
    # long as its owner stays in the queue, even during quiet periods.
    holder=next((m.sides[0]['uid'] for m in games if m.sides[0].get('defending')),None)
    if holder is None:
        with arena.club.store.transaction() as db:holder=hill(db)['holder']
    if holder is not None:
        first=next((m for m in queue if m.sides[0]['uid']==holder),None)
        if not first:return
        queue.remove(first)
        first.sides[0]['defending']=True
    else:first=queue.pop(0)
    pair_waiters(arena,first,queue[0])


def pair_waiters(arena,first,second):
    first.sides.append(second.sides[0])
    try:first.begin(arena.club.store)
    except Exception:
        first.sides.pop()
        raise
    arena.games[second.sides[0]['uid']]=first
    arena.initial.update(s['uid'] for s in first.sides)


def pump_searches(arena,current,games):
    # A tab can lose its socket while a compatible opponent checks in.
    # Reconsider both seats on reconnect even when no third user arrives.
    waiting=sorted((m for m in games if not m.playing and m.event!='hill'
                    and m.sides[0]['uid'] in arena.sockets and current-m.created<180),
                   key=lambda m:m.created)
    if not waiting:return
    close=[]
    pairs=[]
    pending={}
    with arena.club.store.transaction() as db:
        for m in waiting:
            try:seat_valid(db,m)
            except store.Problem as problem:
                m.search_message=str(problem)
                close.append(m)
                continue
            side=m.sides[0]
            if m.event=='cup':
                cup=load_cup(db,side['cup'])
                game=cup['bracket']['games'][str(side['slot'])]
                if 'winner' in game:
                    m.search_message='Check-in ended. Open the bracket for results.'
                    close.append(m)
                    continue
                if game['due']<=now():continue
            pool=pending.setdefault((m.event,m.fee),[])
            first=next((a for a in pool if matches(m.event,a.sides[0],side,db)),None)
            if first:
                pool.remove(first)
                pairs.append((first,m))
            else:pool.append(m)
    for m in close:arena.close(m)
    for first,second in pairs:pair_waiters(arena,first,second)


def expire_rounds(arena,games):
    # An active game is never advanced by the no-show timer. A waiting coach
    # gets a walkover if still connected after 150 seconds. An unattended pair
    # becomes a bye for the neighbouring winner after the full check-in window.
    stamp=now()
    queued={(g.sides[0]['cup'],g.sides[0]['slot']):g for g in games if g.playing or
            g.sides[0]['uid'] in arena.sockets}
    closing=[]
    with arena.club.store.transaction() as db:
        db.execute("DELETE FROM circuit_cups WHERE state='open' AND created<=?",(stamp-SIGN_UP,))
        db.execute("DELETE FROM circuit_events WHERE started<?",(stamp-86400*16,))
        for r in rows(db,"SELECT * FROM circuit_cups WHERE state='live'"):
            bracket=json.loads(r['bracket'])
            cup=dict(r,bracket=bracket)
            changed=False
            for slot,pairing in list(bracket['games'].items()):
                if 'winner' in pairing:continue
                game=queued.get((cup['code'],int(slot)))
                if game and game.playing:continue
                if pairing.pop('started',None):
                    # Restart interrupted a live game. Give the pair a fresh check-in.
                    pairing['due']=stamp+CHECK_IN
                    changed=True
                if pairing['due']>stamp and (not game or time.monotonic()-game.created<150):continue
                if game:
                    closing.append(game)
                    winner=game.sides[0]['uid']
                else:winner=None
                advance(db,cup,int(slot),winner,None,'Walkover' if winner else 'No show')
                changed=True
            if changed:save(db,cup)
    for game in closing:
        game.search_message='Walkover • You advanced. Open your bracket for the next round.'
        arena.close(game)


def pump(arena,current):
    # Isolate housekeeping from all other live matches, even on temporary DB errors.
    try:
        games=arena_games(arena)
        pump_hill(arena,current,[m for m in games if m.event=='hill'])
        pump_searches(arena,current,games)
        if current>=getattr(arena,'circuit_scan',0):
            arena.circuit_scan=current+10
            expire_rounds(arena,[m for m in arena_games(arena) if m.event=='cup'])
    except Exception:
        log.exception('Circuit maintenance deferred')
