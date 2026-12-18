"""Deep Cuts. Only canonical, server-matched answers enter the game database."""
from collections import Counter, defaultdict
from datetime import datetime, timedelta
import json
import random
import re
import secrets

from club_league import EAST
from club_store import hashed, move, one, require, rows
from cuts_party import Rooms
from cuts_questions import match

SCHEMA = """
CREATE TABLE IF NOT EXISTS cuts_days(day TEXT PRIMARY KEY, deck TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS cuts_daily(
 day TEXT NOT NULL REFERENCES cuts_days, player TEXT NOT NULL, owner INTEGER REFERENCES members,
 picks TEXT NOT NULL, yards INTEGER NOT NULL, complete INTEGER NOT NULL, earned INTEGER NOT NULL,
 PRIMARY KEY(day,player));
CREATE INDEX IF NOT EXISTS cuts_member ON cuts_daily(player,day);
CREATE TABLE IF NOT EXISTS cuts_form(
 player TEXT PRIMARY KEY, games INTEGER NOT NULL, correct INTEGER NOT NULL,
 perfect INTEGER NOT NULL, last_seen INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS cuts_practice(
 question TEXT NOT NULL, player TEXT NOT NULL, pick TEXT NOT NULL, ts INTEGER NOT NULL,
 PRIMARY KEY(question,player));
CREATE INDEX IF NOT EXISTS cuts_expiry ON cuts_practice(ts);
"""
ROOM_OPS = ('host','join','start','poll','lock','leave')
SIZE = 7


def yards(count, total):
    """Integer boundaries keep exact 2, 5, 15 and 30 percent cutoffs."""
    if count < 1 or total < 1:
        return 0
    if count == 1:
        return 99
    return next(value for pct, value in ((30,5),(15,15),(5,35),(2,60),(0,85))
                if 100 * count >= pct * total)


def draw(bank, rng, avoid=()):
    # The live log and archive have very different numbers of possible prompts.
    # Give each an explicit place in the lineup, even early in the season.
    buckets = defaultdict(list)
    for q in bank:
        buckets[q['category']].append(q)
    deck, used = [], set()
    def take(names):
        names = list(names)
        rng.shuffle(names)
        for fresh in (True,False):
            for name in names:
                pool = [q for q in buckets[name] if q['id'] not in used
                        and (not fresh or q['id'] not in avoid)]
                if pool:
                    q = rng.choice(pool)
                    deck.append(q)
                    used.add(q['id'])
                    return
        if len(names) < len(buckets):
            take(buckets)
    take(['Rosters'])
    take(['Offense','In the trenches'])
    take(['Teams'])
    take(['Game day'])
    take(['Throwbacks'])
    take(['Defense'])
    take(['Playoffs','Champions','Awards','Throwbacks'])
    require(len(deck)==SIZE, 'More league questions are loading. Please try again.',503)
    return deck


def player_key(user, d):
    if user:
        return 'm'+str(user['id'])
    guest = d.get('guest')
    require(isinstance(guest,str) and re.fullmatch(r'[a-f0-9-]{32,64}',guest),
            'Open the game again for a guest seat.')
    return 'g'+hashed(guest)


def deck_for(db, day, bank, stamp):
    saved = one(db, 'SELECT deck FROM cuts_days WHERE day=?', day)
    if saved:
        return json.loads(saved[0])
    avoid = {q['id'] for r in db.execute('SELECT deck FROM cuts_days ORDER BY day DESC LIMIT 10')
             for q in json.loads(r[0])}
    deck = draw(bank, random.Random('Deep Cuts '+day), avoid)
    # Freeze the actual answers and aliases with the questions. A feed refresh,
    # transfer or server restart must never give a later visitor a different key.
    db.execute('INSERT INTO cuts_days VALUES(?,?)',(day,json.dumps(deck)))
    db.execute("DELETE FROM cuts_form WHERE player LIKE 'g%' AND last_seen < ?",(stamp-30*86400,))
    db.execute("""DELETE FROM cuts_daily WHERE owner IS NULL AND day < date(?, '-2 days')
                  AND (complete=0 OR player NOT IN (SELECT player FROM cuts_form))""",(day,))
    db.execute('DELETE FROM cuts_practice WHERE ts < ?',(stamp-90*86400,))
    return deck


def profile(db, player, today):
    form = one(db,'SELECT games,correct,perfect FROM cuts_form WHERE player=?',player)
    streak = 0
    target = today
    for row in db.execute('SELECT day FROM cuts_daily WHERE player=? AND complete=1 ORDER BY day DESC',(player,)):
        if not streak and row[0] != today.isoformat():
            target -= timedelta(days=1)
        if row[0] != target.isoformat():
            break
        streak += 1
        target -= timedelta(days=1)
    return dict(games=form[0] if form else 0, correct=form[1] if form else 0,
                perfect=form[2] if form else 0, streak=streak)


def award(db, player, owner, picks, day, midnight):
    correct = sum(bool(p) for p in picks)
    if not correct or not owner:
        return 0
    paid = one(db, """SELECT coalesce(sum(amount),0) FROM journal
                   WHERE owner=? AND reason='Arcade reward' AND ts>=?""",owner,midnight)[0]
    bonus = min(50,max(0,300-paid))
    if bonus and move(db,owner,bonus,'Arcade reward','cuts:'+day):
        return bonus
    return 0


def boards(db, player, day):
    def ranked(where, *params):
        table = rows(db, """WITH totals AS (
            SELECT player,handle,sum(yards) yards,count(*) games
            FROM cuts_daily d JOIN members m ON m.id=d.owner
            WHERE complete=1 """+where+""" GROUP BY player,handle),
            scores AS (SELECT *,rank() OVER (ORDER BY yards DESC) place,
            row_number() OVER (ORDER BY yards DESC,handle) pos FROM totals)
            SELECT handle,yards,games,place,player=? me FROM scores
            WHERE pos<=25 OR player=? ORDER BY pos""",*params,player,player)
        return table
    return dict(daily=ranked('AND day=?',day), alltime=ranked(''),
                yesterday=ranked("AND day=date(?, '-1 day')",day))


def public(q):
    return {'category':q['category'],'prompt':q['prompt']}


def result(q, pick, count, total):
    return dict(**public(q),answer=pick,answers=sorted(q['answers'],key=str.casefold),
                count=count,total=total,yards=yards(count,total))


def check(d, session, index, q):
    require(d.get('session')==session and type(d.get('round')) is int and
            d['round']==index and index<SIZE, 'This snap has closed. Resume your game.',409)
    text = d.get('text')
    require(isinstance(text,str) and len(text)<=96, 'Enter one name, up to 96 characters.')
    return match(q,text.strip()) or ''


def daily(db, player, owner, d, deck, day, midnight):
    row = one(db,'SELECT picks,earned FROM cuts_daily WHERE day=? AND player=?',day,player)
    picks, earned = (json.loads(row[0]),row[1]) if row else ([],0)
    if d['op']=='submit':
        index = len(picks)
        require(index<SIZE, 'Daily already complete. View your result.',409)
        picks.append(check(d,day,index,deck[index]))
        if len(picks)==SIZE:
            earned = award(db,player,owner,picks,day,midnight)
        db.execute("""INSERT INTO cuts_daily VALUES(?,?,?,?,0,?,?)
                   ON CONFLICT(day,player) DO UPDATE SET picks=excluded.picks,
                   complete=excluded.complete, earned=excluded.earned""",
                   (day,player,owner,json.dumps(picks),int(len(picks)==SIZE),earned))

    # Signed-in votes are the sole source of ranked rarity. A guest gets a
    # personal preview against the same pool without moving anybody's score.
    ranked = {r[0]:json.loads(r[1]) for r in db.execute(
        'SELECT player,picks FROM cuts_daily WHERE day=? AND owner IS NOT NULL',(day,))}
    counts = [Counter() for _ in deck]
    for entry in ranked.values():
        for i,pick in enumerate(entry):
            counts[i][pick] += 1
    totals = [sum(c.values()) for c in counts]
    if owner and d['op']=='submit':
        # Reprice completed runs for everyone at once.
        # Scores freeze naturally when the server date moves to the next deck.
        changes = [(sum(yards(counts[i][p],totals[i]) for i,p in enumerate(entry) if p),day,key)
                   for key,entry in ranked.items() if len(entry)==SIZE]
        db.executemany('UPDATE cuts_daily SET yards=? WHERE day=? AND player=? AND yards<>?',
                       ((v,date,key,v) for v,date,key in changes))
    results = [result(deck[i],p,counts[i][p]+int(not owner) if p else 0,totals[i]+int(not owner))
               for i,p in enumerate(picks)]
    return deck,results,day,earned


class Game:
    def __init__(self,store):
        with store.transaction() as db:
            db.executescript(SCHEMA)
        self.rooms = Rooms()
        self.practice = {}

    def unlimited(self, db, player, d, bank, now):
        if d['op']=='unlimited':
            if len(self.practice)>=512:
                self.practice={k:v for k,v in self.practice.items() if v['until']>now}
            require(player in self.practice or len(self.practice)<1024,'Try again shortly.',503)
            old = self.practice.get(player,{})
            if not old or d.get('new') is True or old['until']<=now:
                recent = old.get('recent',[])[-98:]
                deck = draw(bank,secrets.SystemRandom(),set(recent))
                self.practice[player]=dict(session=secrets.token_hex(16),deck=deck,results=[],
                    recent=recent+[q['id'] for q in deck],until=now+3600)
        game = self.practice.get(player)
        require(game and game['until']>now, 'Practice ended. Start another run.',409)
        deck, results = game['deck'], game['results']
        if d['op']=='submit':
            index = len(results)
            require(index<SIZE,'Run complete. Play again for new questions.',409)
            q = deck[index]
            pick = check(d,game['session'],index,q)
            # One sample per player and question. Replays compare the new
            # guess against other people, never against the player's own guess.
            count,total = one(db, """SELECT coalesce(sum(pick=?),0),count(*)
                    FROM cuts_practice WHERE question=? AND player<>?""",pick,q['id'],player)
            db.execute('INSERT OR IGNORE INTO cuts_practice VALUES(?,?,?,?)',
                       (q['id'],player,pick,now))
            results.append(result(q,pick,count+1 if pick else 0,total+1))
            game['until']=now+3600
        return deck,results,game['session'],0

    def request(self,db,user,d,bank,stamp):
        op = d.get('op')
        require(isinstance(op,str))
        player = player_key(user,d)
        owner = user['id'] if user else None
        if op in ROOM_OPS:
            return dict(self.rooms.request(player,user['handle'] if user else None,d,
                        lambda:draw(bank,secrets.SystemRandom()),yards,stamp),now=stamp)
        local = datetime.fromtimestamp(stamp,EAST)
        today = local.date()
        day = today.isoformat()
        midnight = local.replace(hour=0,minute=0,second=0,microsecond=0)
        out = dict(day=day,now=stamp,reset=(midnight+timedelta(days=1)).timestamp())
        if op=='board':
            return dict(out,**boards(db,player,day))
        if op=='home':
            r = one(db,'SELECT picks FROM cuts_daily WHERE day=? AND player=?',day,player)
            return dict(out,profile=profile(db,player,today),played=len(json.loads(r[0])) if r else 0,
                        bank=len(bank),ranked=bool(user))
        require(op in ('daily','unlimited','submit'))
        mode = d.get('mode') if op=='submit' else op
        require(mode in ('daily','unlimited'))
        if mode=='daily':
            deck = deck_for(db,day,bank,int(stamp))
            deck,results,session,earned = daily(db,player,owner,d,deck,day,int(midnight.timestamp()))
        else:
            deck,results,session,earned = self.unlimited(db,player,d,bank,int(stamp))
        n = len(results)
        if n==SIZE and op=='submit':
            correct = sum(bool(r['answer']) for r in results)
            db.execute("""INSERT INTO cuts_form VALUES(?,1,?,?,?)
                ON CONFLICT(player) DO UPDATE SET games=games+1,correct=correct+excluded.correct,
                perfect=perfect+excluded.perfect,last_seen=excluded.last_seen""",
                (player,correct,int(correct==SIZE),int(stamp)))
        return dict(out,mode=mode,session=session,round=n,results=results,earned=earned,
                    ranked=bool(user) and mode=='daily',done=n==SIZE,
                    balance=one(db,'SELECT balance FROM members WHERE id=?',owner)[0] if owner else None,
                    profile=profile(db,player,today),yards=sum(r['yards'] for r in results),
                    question=public(deck[n]) if n<SIZE else None)
