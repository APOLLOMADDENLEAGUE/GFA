"""The Sevens clubhouse. All progress is owned by a coach and lives in Club."""
import json
from datetime import timedelta

import club_store as store
from club_store import now, one, rows, require, integer
import competition

SCHEMA = """
CREATE TABLE IF NOT EXISTS coach_links (
 low INTEGER REFERENCES members, high INTEGER REFERENCES members, sender INTEGER NOT NULL,
 accepted INTEGER NOT NULL DEFAULT 0, changed INTEGER NOT NULL,
 PRIMARY KEY (low,high), CHECK(low < high));
CREATE INDEX IF NOT EXISTS link_other ON coach_links(high);
CREATE TABLE IF NOT EXISTS coach_h2h (
 owner INTEGER REFERENCES members, rival INTEGER REFERENCES members,
 wins INTEGER DEFAULT 0, losses INTEGER DEFAULT 0, draws INTEGER DEFAULT 0,
 last_game INTEGER, PRIMARY KEY(owner,rival));
CREATE TABLE IF NOT EXISTS coach_cards (
 owner INTEGER REFERENCES members, asset INTEGER REFERENCES inventory, totals TEXT NOT NULL,
 PRIMARY KEY(owner,asset));
CREATE TABLE IF NOT EXISTS coach_counters (
 owner INTEGER REFERENCES members, period TEXT NOT NULL, totals TEXT NOT NULL,
 PRIMARY KEY(owner,period));
CREATE TABLE IF NOT EXISTS coach_prizes (
 owner INTEGER REFERENCES members, code TEXT NOT NULL, label TEXT NOT NULL,
 detail TEXT NOT NULL, earned INTEGER NOT NULL, PRIMARY KEY(owner,code));
CREATE TABLE IF NOT EXISTS coach_challenges (
 id INTEGER PRIMARY KEY, creator INTEGER NOT NULL REFERENCES members, title TEXT NOT NULL,
 metric TEXT NOT NULL, target INTEGER NOT NULL, coins INTEGER NOT NULL,
 starts INTEGER NOT NULL, ends INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS active_challenges ON coach_challenges(ends);
"""


def trophy(db, user, code, label, detail=''):
    return db.execute('INSERT OR IGNORE INTO coach_prizes VALUES(?,?,?,?,?)',
                      (user, code, label, detail, now())).rowcount


# A private list of recently seen accounts. Expose presence only after both coaches agree.
def touch(club, uid):
    seen = getattr(club, '_coach_seen', {})
    stamp = now()
    if len(seen) > 1000:
        seen = {k: v for k, v in seen.items() if stamp - v < 75}
    seen[uid] = stamp
    club._coach_seen = seen


def _member(db, handle):
    require(isinstance(handle, str) and 3 <= len(handle.strip()) <= 20, 'Enter a Club username.')
    coach = one(db, 'SELECT id FROM members WHERE handle=?', handle.strip())
    require(coach, 'No coach found with that username.', 404)
    return coach[0]


def _friends(db, a, b):
    return bool(one(db, 'SELECT 1 FROM coach_links WHERE low=? AND high=? AND accepted=1',
                    min(a,b), max(a,b)))


def _friend_action(db, uid, data, task):
    other = _member(db, data.get('name'))
    require(uid != other, 'Choose another coach.')
    pair = tuple(sorted((uid, other)))
    if task == 'request':
        require(not one(db, 'SELECT 1 FROM coach_links WHERE low=? AND high=?', *pair),
                'Check your current friends and requests first.')
        for player in pair:
            count = one(db, 'SELECT count(*) FROM coach_links WHERE low=? OR high=?', player, player)[0]
            require(count < 200, 'Friends list full.')
        db.execute('INSERT INTO coach_links VALUES(?,?,?,0,?)', (*pair, uid, now()))
    elif task == 'accept':
        require(db.execute('''UPDATE coach_links SET accepted=1,changed=?
                   WHERE low=? AND high=? AND sender=? AND accepted=0''',
                   (now(), *pair, other)).rowcount, 'No incoming request from that coach.')
    else:
        require(db.execute('DELETE FROM coach_links WHERE low=? AND high=?', pair).rowcount,
                'This request or friendship has already ended.')
    return other


def _parties(arena):
    from party import Party
    return [p for p in set(arena.games.values()) if isinstance(p, Party) and not p.done]


def _invites(db, club, uid):
    return [dict(host=p.members[p.host]['name'], code=p.code)
            for p in _parties(club.arena)
            if not p.playing and not p.queued and not p.count(1) and not getattr(p,'declined',False)
            and getattr(p, 'invitee', None) == uid and _friends(db, uid, p.host)]


def presence(db, u, club):
    uid = u['id']
    touch(club, uid)
    inbox = one(db, '''SELECT COUNT(*) FROM coach_links WHERE (low=? OR high=?)
                        AND accepted=0 AND sender<>?''', uid, uid, uid)[0]
    return dict(requests=inbox, invites=_invites(db, club, uid))


def party(arena, db, side, data):
    """Publish only opt-in parties, and keep direct match seats reserved."""
    from party import Party
    invite = data.get('invite')
    public = data.get('public') is True
    target = None
    if invite is not None or public:
        require(data.get('create') is True, 'Host a new party first.')
    if invite is not None:
        require(not public and data.get('size') == 1, 'Invites are private, one coach per side.')
        target = _member(db, invite)
        require(_friends(db, side['uid'], target), 'Invite an accepted friend.')
        require(target not in arena.games, 'This coach is already in a game.')
    if data.get('create') is not True:
        code = str(data.get('code', '')).strip().upper()
        room = next((p for p in _parties(arena) if p.code == code), None)
        if getattr(room, 'invitee', None):
            require(not getattr(room,'declined',False) and room.invitee == side['uid'] and _friends(db, room.host, side['uid']),
                    'This seat is reserved for an invited friend.', 403)
    uid = Party.enter(arena, side, data)
    if data.get('create') is True:
        room = arena.games[uid]
        room.invitee = target
        room.listed_by = uid if public else None
    return uid


def _rooms(arena):
    result = []
    for p in sorted(_parties(arena), key=lambda p: p.created, reverse=True):
        if p.queued or getattr(p, 'listed_by', None) != p.host:
            continue
        # An invite-only team matched by the queue did not opt in to broadcasting.
        if len(p.watchcodes) > 1:
            continue
        names = [p.members.get(p.seats.get((s, 0)), {}).get('name', '') for s in (0,1)]
        result.append(dict(names=names, size=p.size, counts=[p.count(0), p.count(1)],
                           viewers=len(p.members)-len(p.seats), watch=p.watchcode,
                           code='' if p.playing else p.code, live=p.playing,
                           score=p.seven.score if p.playing else []))
    return result[:60]


def _h2h(db, a, b, score):
    for i, (uid, rival) in enumerate(((a,b), (b,a))):
        pts, against = score[i], score[1-i]
        db.execute('''INSERT INTO coach_h2h VALUES(?,?,?,?,?,?) ON CONFLICT(owner,rival)
            DO UPDATE SET wins=wins+excluded.wins,losses=losses+excluded.losses,
            draws=draws+excluded.draws,last_game=excluded.last_game''',
            (uid, rival, int(pts > against), int(pts < against), int(pts == against), now()))


def _add(db, table, uid, key, line):
    column = {'coach_cards':'asset', 'coach_counters':'period'}[table]
    before = one(db, f'SELECT totals FROM {table} WHERE owner=? AND {column}=?', uid, key)
    totals = json.loads(before[0]) if before else {}
    for metric, value in line.items():
        totals[metric] = totals.get(metric, 0) + value
    db.execute(f'INSERT OR REPLACE INTO {table} VALUES(?,?,?)', (uid, key, json.dumps(totals)))


def _card_lines(db, game, i, side, party_room=None):
    # Card IDs identify editions. Inventory IDs identify particular copies at kickoff.
    for slot, card in enumerate(game.original[i]):
        owner = party_room.card_owners.get((i,slot), side) if party_room else side
        asset = owner.get('assetIds', {}).get(card['id'])
        if asset is None:
            continue  # Draft loans do not belong to the coach.
        line = getattr(game, 'box', {}).get((i, slot), {})
        _add(db, 'coach_cards', owner['uid'], asset, dict(line, games=1))


def party_result(room, arena):
    """Parties count toward personal history only. No XP, coins or rank."""
    if room.done or not room.seven.final:
        return
    with arena.club.store.transaction() as db:
        if room.size == 1:
            _h2h(db, room.sides[0]['uid'], room.sides[1]['uid'], room.seven.score)
        for i, side in enumerate(room.sides):
            _card_lines(db, room.seven, i, side, room)


def _periods(day):
    return ('day:' + day.isoformat(), 'week:' + (day-timedelta(days=day.weekday())).isoformat(),
            'season:' + str(competition.season(day)))


def record(db, match, league, forfeit, refund):
    """Runs in the same transaction that consumes each seat's pending receipt."""
    if refund or forfeit is not None or match.mode != 'seven' or match.demo:
        return
    game = match.seven
    if not getattr(game, 'final', False) or not any(match.moves):
        return
    a, b = match.sides
    if a['uid'] and b['uid']:
        _h2h(db, a['uid'], b['uid'], game.score)
    for i, side in enumerate(match.sides):
        uid = side['uid']
        if not uid:
            continue
        if getattr(match, 'event', None) != 'draft' and hasattr(game, 'original'):
            _card_lines(db, game, i, side)
        if (match.kind not in ('quick','ranked','winter','season','solo')
                or getattr(match,'rules','') or getattr(match,'practice',False)
                or not match.moves[i] or not any(r.get('plays') for r in game.stats)):
            continue
        won = int(game.score[i] > game.score[1-i])
        if match.season and len(match.season['results']) == 17 and won:
            trophy(db, uid, 'champ:' + side['key'], 'GFA champion', 'Season • 18 games')
        stats = game.stats[i]
        earned = {'games': 1, 'wins': won, 'points': game.score[i],
                  'xp': 25 + won * 10 + min(3, stats.get('td',0)) * 5}
        for key in ('td', 'sacks', 'picks', 'completions', 'firsts'):
            earned[key] = stats.get(key, 0)
        for period in _periods(competition.local_day()):
            _add(db, 'coach_counters', uid, period, earned)
        for item in _events(db):
            _add(db, 'coach_counters', uid, item['period'], earned)


METRICS = dict(games='games completed', wins='wins', points='points scored',
               td='touchdowns', picks='interceptions made', sacks='sacks',
               completions='completed passes', firsts='first downs')
DAILY = [('Move the chains','firsts',3), ('Air it out','completions',8),
         ('Pay dirt','td',3), ('On the board','points',21), ('Pressure','sacks',2)]
WEEKLY = [('Five wins','wins',5), ('Take it away','picks',6),
          ('End zone club','td',18), ('Two-minute drill','completions',40)]
# Rewards come from the existing inventory and cosmetic pools.
PASS = [(100,'100 coins',100), (250,'Glacier white shell','gear:shell:glacier'),
        (450,'Game Day pack','gameday'), (700,'Northern lights background','bg:aurora'),
        (1000,'Pro pack','pro'), (1400,'All-Pro nameplate','plate:allpro'),
        (1850,'Elite pack','elite'), (2400,'Dynasty pack','dynasty')]


def _events(db):
    return [dict(id='event:'+str(r['id']), period='event:'+str(r['id']), title=r['title'],
                 goal=r['target'], metric=r['metric'], prize=r['coins'], ends=r['ends'], kind='Commissioner')
            for r in rows(db, 'SELECT * FROM coach_challenges WHERE starts<=? AND ends>? ORDER BY ends', now(), now())]


def _tasks(db, uid):
    day = competition.local_day()
    daily, weekly, season = _periods(day)
    counters = {r[0]: json.loads(r[1]) for r in db.execute(
        'SELECT period,totals FROM coach_counters WHERE owner=? AND period IN (?,?,?)', (uid,daily,weekly,season))}
    rewards = {r[0] for r in db.execute('SELECT code FROM coach_prizes WHERE owner=?', (uid,))}
    tasks = []
    for kind, key, pool, index, count, prize in [
            ('Daily',daily,DAILY,day.toordinal(),2,40),
            ('Weekly',weekly,WEEKLY,(day.toordinal()-1)//7,2,160)]:
        for offset in range(count):
            title, metric, goal = pool[(index + offset) % len(pool)]
            tasks.append(dict(id=key+':'+metric, period=key, title=title, metric=metric, goal=goal,
                              prize=prize, kind=kind))
    for item in _events(db):
        row = one(db,'SELECT totals FROM coach_counters WHERE owner=? AND period=?',uid,item['period'])
        counters[item['period']] = json.loads(row[0]) if row else {}
        tasks.append(item)
    for index, (goal, label, prize) in enumerate(PASS, 1):
        tasks.append(dict(id=season+':'+str(index), period=season, title=label, goal=goal,
                          metric='xp', prize=prize, kind='Pass', tier=index))
    for task in tasks:
        task['progress'] = counters.get(task['period'], {}).get(task['metric'],0)
        task['claimed'] = task['id'] in rewards
    return tasks


def _claim(db, uid, league, code):
    item = next((t for t in _tasks(db, uid) if t['id'] == code), None)
    require(item and not item['claimed'] and item['progress'] >= item['goal'],
            'Finish the challenge first or check your claimed rewards.',409)
    label = item['title'] if item['kind'] != 'Pass' else 'Season '+item['period'].split(':')[-1]+' • Tier '+str(item['tier'])
    reward = item['prize']
    reward_name = str(reward)+' coins' if isinstance(reward,int) else item['title']
    require(trophy(db, uid, code, label, reward_name), 'Already claimed.',409)
    if reward in store.PACKS:
        keys = store.draw_pack(league, store.PACKS[reward], store.issued(db))
        for key in keys:
            store.add_card(db, uid, key)
        return dict(cards=keys, tier=reward, message=reward_name)
    if isinstance(reward, int):
        store.move(db, uid, reward, item['kind']+' reward', 'clubhouse:'+code)
    elif not competition.grant(db, uid, reward):
        store.move(db, uid, 100, 'Duplicate cosmetic', 'clubhouse:'+code)
        reward_name = 'Already owned • 100 coins'
        db.execute('UPDATE coach_prizes SET detail=? WHERE owner=? AND code=?',(reward_name,uid,code))
    return dict(message=reward_name)


def _commission(db, u, d, club, task):
    require(club.admin(u), 'Sign in as a GFA commissioner through Discord.', 403)
    stamp = now()
    if task == 'close':
        require(db.execute('UPDATE coach_challenges SET ends=? WHERE id=? AND ends>?',
                           (stamp, integer(d.get('id')), stamp)).rowcount, 'That challenge has ended.')
        return dict(message='Challenge closed')
    name = d.get('title')
    metric = d.get('metric')
    require(isinstance(name, str) and name.isprintable() and 3 <= len(name.strip()) <= 48,
            'Use a 3–48 character title.')
    require(isinstance(metric, str) and metric in METRICS, 'Choose a stat.')
    require(len(_events(db)) < 8, 'Close one of the eight active events first.')
    values = (u['id'], name.strip(), metric, integer(d.get('goal'),1,5000),
              integer(d.get('coins'),1,1000), stamp, stamp+3600*integer(d.get('hours'),1,720))
    db.execute('''INSERT INTO coach_challenges(creator,title,metric,target,coins,starts,ends)
                  VALUES(?,?,?,?,?,?,?)''', values)
    return dict(message='Challenge is live')


def action(db, u, d, club):
    task, uid = d.get('task'), u['id']
    if task == 'decline':
        room = next((p for p in _parties(club.arena) if p.code == d.get('code')
                     and getattr(p,'invitee',None) == uid and not p.playing and not p.count(1)), None)
        require(room and not getattr(room,'declined',False), 'This invitation is no longer active.')
        room.declined = True
        room.sequence += 1
        return dict(message='Invitation declined')
    if task in ('request','remove','accept'):
        other = _friend_action(db, uid, d, task)
        if task == 'remove':
            for p in _parties(club.arena):
                if not p.playing and not p.count(1) and {p.host,getattr(p,'invitee',None)} == {uid,other}:
                    p.declined = True
                    p.sequence += 1
        return dict(message={'request':'Request sent','remove':'Removed','accept':'Friend added'}[task])
    if task in ('create','close'):
        return _commission(db, u, d, club, task)
    require(task == 'claim' and u['favorite'], 'Choose your free starters first.')
    return _claim(db, uid, club.league, d.get('code'))


def status(db, u, club):
    uid = u['id']
    output = presence(db, u, club)
    friends = rows(db, '''SELECT m.id,m.handle,m.kit,l.accepted,l.sender FROM coach_links l
          JOIN members m ON m.id=CASE WHEN low=? THEN high ELSE low END
          WHERE low=? OR high=? ORDER BY m.handle''', uid, uid, uid)
    for friend in friends:
        other = friend.pop('id')
        accepted = friend.pop('accepted')
        outgoing = friend.pop('sender') == uid
        friend['state'] = 'friends' if accepted else 'sent' if outgoing else 'received'
        if accepted:
            friend['online'] = ('Playing' if other in club.arena.games else
                                'Online' if club._coach_seen.get(other,0) > now()-75 else 'Offline')
    ranked = rows(db, '''SELECT season,rating,wins,losses FROM standings WHERE owner=?
                      ORDER BY season DESC''', uid)
    for row in ranked:
        row['tier'] = competition.rank(row['rating'])
    results = rows(db, '''SELECT m.handle,m.kit,h.wins,h.losses,h.draws FROM coach_h2h h
                          JOIN members m ON h.rival=m.id WHERE h.owner=? ORDER BY h.last_game DESC''', uid)
    cards = [dict(asset=r['asset'], card=r['card'], owned=r['owner']==uid and r['bound']!=2,
                  stats=json.loads(r['totals']))
             for r in db.execute('''SELECT c.asset,c.totals,i.card,i.owner,i.bound FROM coach_cards c
                           JOIN inventory i ON i.id=c.asset WHERE c.owner=? ORDER BY c.asset''',(uid,))]
    prizes = rows(db, '''SELECT code,label,detail,earned FROM coach_prizes WHERE owner=?
                  ORDER BY earned DESC, code DESC''', uid)
    output.update(friends=friends, rooms=_rooms(club.arena), h2h=results, cards=cards, prizes=prizes,
                  ranks=ranked, tasks=_tasks(db,uid), metrics=METRICS)
    return output
