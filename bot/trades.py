"""Coach-to-coach exchanges of owned Sevens bench cards.

Offers never escrow cards. On acceptance the Club write transaction validates both
sides again, then moves the original inventory rows together. Equipment stays with
the coach. Trade history records the agreed editions even after a later exchange.
"""
import json
import re

import club_store as store
import competition
from club_store import integer, one, require, rows

DAY = 86400
MAX_SENT, MAX_RECEIVED, HISTORY = 12, 20, 20
SCHEMA = """
CREATE TABLE IF NOT EXISTS trade_offers(
 id INTEGER PRIMARY KEY, sender INTEGER NOT NULL REFERENCES members,
 recipient INTEGER NOT NULL REFERENCES members, created INTEGER NOT NULL,
 expires INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'pending',
 CHECK(sender <> recipient),
 CHECK(status IN ('pending','accepted','declined','cancelled','expired','unavailable')));
CREATE TABLE IF NOT EXISTS counteroffers(
 offer INTEGER PRIMARY KEY REFERENCES trade_offers, original INTEGER UNIQUE NOT NULL REFERENCES trade_offers);
CREATE INDEX IF NOT EXISTS trade_sent ON trade_offers(sender,recipient,created);
CREATE INDEX IF NOT EXISTS trade_received ON trade_offers(recipient,id);
CREATE UNIQUE INDEX IF NOT EXISTS trade_pair ON trade_offers(sender,recipient) WHERE status='pending';
CREATE INDEX IF NOT EXISTS trade_deadline ON trade_offers(expires) WHERE status='pending';
CREATE TABLE IF NOT EXISTS trade_assets(
 offer INTEGER NOT NULL REFERENCES trade_offers, asset INTEGER NOT NULL,
 side TEXT NOT NULL CHECK(side IN ('give','take')), card TEXT NOT NULL,
 PRIMARY KEY(offer,asset));
CREATE INDEX IF NOT EXISTS trade_card ON trade_assets(asset,offer);

-- A cancelled listing, a second change to the lineup or a card coming back
-- from someone else must never bring an old agreement back into effect.
CREATE TRIGGER IF NOT EXISTS trade_owner_changed AFTER UPDATE OF owner,card,bound ON inventory
WHEN OLD.owner<>NEW.owner OR OLD.card<>NEW.card OR OLD.bound<>NEW.bound
BEGIN UPDATE trade_offers SET status='unavailable' WHERE status='pending'
 AND id IN (SELECT offer FROM trade_assets WHERE asset=OLD.id); END;
CREATE TRIGGER IF NOT EXISTS trade_removed AFTER DELETE ON inventory
BEGIN UPDATE trade_offers SET status='unavailable' WHERE status='pending'
 AND id IN (SELECT offer FROM trade_assets WHERE asset=OLD.id); END;
CREATE TRIGGER IF NOT EXISTS trade_listing AFTER INSERT ON listings WHEN NEW.status='live'
BEGIN UPDATE trade_offers SET status='unavailable' WHERE status='pending'
 AND id IN (SELECT offer FROM trade_assets WHERE asset=NEW.asset); END;
CREATE TRIGGER IF NOT EXISTS trade_starter AFTER UPDATE OF lineup ON members
BEGIN UPDATE trade_offers SET status='unavailable' WHERE status='pending'
 AND id IN (SELECT offer FROM trade_assets WHERE asset IN (SELECT value FROM json_each(NEW.lineup))); END;
"""

def expire(db,stamp):
    db.execute("UPDATE trade_offers SET status='expired' WHERE status='pending' AND expires<=?",(stamp,))

def terms(db,offers):
    """Load immutable confirmations in one query, including for a full inbox."""
    result={key:dict(give=[],take=[]) for key in offers}
    if not result:return result
    placeholders=','.join('?' for _ in result)
    query=f'SELECT offer,side,asset,card FROM trade_assets WHERE offer IN ({placeholders}) ORDER BY offer,asset'
    for offer,side,asset,key in db.execute(query,tuple(result)):
        result[offer][side].append(dict(id=asset,card=key))
    return result

def inbox(db,user):
    """All open offers plus the most recent closed trades. Private profile only."""
    expire(db,store.now())
    offers=rows(db,'''SELECT o.id, a.handle AS "from", b.handle AS "to", o.created,o.expires,
        CASE WHEN replaced.offer IS NULL THEN o.status ELSE 'countered' END AS status,
        link.original AS counterTo
        FROM trade_offers o JOIN members a ON a.id=o.sender JOIN members b ON b.id=o.recipient
        LEFT JOIN counteroffers link ON link.offer=o.id LEFT JOIN counteroffers replaced ON replaced.original=o.id
        WHERE o.sender=? OR o.recipient=?
        ORDER BY (o.status='pending') DESC, o.id DESC LIMIT ?''',user,user,MAX_SENT+MAX_RECEIVED+HISTORY)
    offers=offers[:HISTORY+sum(o['status']=='pending' for o in offers)]
    cards=terms(db,[o['id'] for o in offers])
    for offer in offers:
        offer.update(cards[offer['id']])
    return offers

def eligible(db,user,league):
    """Return only handles' exchangeable card IDs and editions, never full profiles."""
    lineup=set(json.loads(one(db,'SELECT lineup FROM members WHERE id=?',user)[0]))
    cards=rows(db,"""SELECT id,card FROM inventory i WHERE owner=? AND bound=0
        AND NOT EXISTS (SELECT 1 FROM card_locks WHERE asset=i.id)
        AND NOT EXISTS (SELECT 1 FROM listings WHERE asset=i.id AND status='live') ORDER BY id""",user)
    return [c for c in cards if c['id'] not in lineup and c['card'] in league.cards
            and not competition.sealed(c['card'])]

def selected(data):
    """Require the exact asset and edition of every card in both confirmations."""
    result={}
    seen=set()
    for side in ('give','take'):
        cards=data.get(side)
        require(isinstance(cards,list) and 1<=len(cards)<=5,'Select 1 to 5 cards on each side.')
        for item in cards:
            require(isinstance(item,dict) and isinstance(item.get('card'),str),'Check your trade selection.')
            key=integer(item.get('id'))
            require(key not in seen,'Choose each card only once.')
            seen.add(key)
        result[side]=sorted([dict(id=i['id'],card=i['card']) for i in cards],key=lambda i:i['id'])
    return result

def validate(db,sender,recipient,deal,league):
    for uid,side in ((sender,'give'),(recipient,'take')):
        available={c['id']:c['card'] for c in eligible(db,uid,league)}
        require(all(available.get(i['id'])==i['card'] for i in deal[side]),
                'A card is no longer available. Refresh and check both benches.',409)

def propose(db,sender,recipient,data,league,stamp):
    require(not one(db,"SELECT 1 FROM trade_offers WHERE sender=? AND recipient=? AND status='pending'",sender,recipient),
            'You already sent this coach a trade. Cancel it first.',409)
    require(one(db,"SELECT count(*) FROM trade_offers WHERE sender=? AND status='pending'",sender)[0]<MAX_SENT,
            f'You have {MAX_SENT} open offers. Cancel an offer before sending another.',429)
    require(one(db,"SELECT count(*) FROM trade_offers WHERE recipient=? AND status='pending'",recipient)[0]<MAX_RECEIVED,
            'This coach has a full trade inbox.',429)
    require(one(db,'SELECT count(*) FROM trade_offers WHERE sender=? AND recipient=? AND created>?',
                sender,recipient,stamp-3600)[0]<3,'You can send up to three trades per hour to the same coach.',429)
    deal=selected(data)
    validate(db,sender,recipient,deal,league)
    offer=db.execute('INSERT INTO trade_offers(sender,recipient,created,expires) VALUES(?,?,?,?)',
                     (sender,recipient,stamp,stamp+DAY)).lastrowid
    db.executemany('INSERT INTO trade_assets(offer,asset,side,card) VALUES(?,?,?,?)',
                   [(offer,i['id'],side,i['card']) for side in deal for i in deal[side]])
    return dict(id=offer)

def action(db,u,data,league):
    """Called inside Store.transaction after authentication and a fresh action nonce."""
    require(u['favorite'],'Open your starter pack first.')
    op=data.get('op')
    user=u['id']
    stamp=store.now()
    expire(db,stamp)
    if op in ('tradeLookup','tradeOffer'):
        handle=data.get('handle')
        require(isinstance(handle,str) and re.fullmatch(r'[A-Za-z0-9_]{3,20}',handle.strip()),
                'Enter the exact GFA username.')
        partner=one(db,'SELECT id,handle FROM members WHERE handle=? AND favorite IS NOT NULL',handle.strip())
        require(partner,'No matching coach with a starter pack.',404)
        require(partner['id']!=user,'Choose another coach.')
        if op=='tradeLookup':
            return dict(handle=partner['handle'],cards=eligible(db,partner['id'],league))
        return propose(db,user,partner['id'],data,league,stamp)

    require(op in ('tradeAccept','tradeDecline','tradeCancel','tradeCounter'))
    offer=integer(data.get('id'))
    row=one(db,"SELECT sender,recipient FROM trade_offers WHERE id=? AND status='pending' AND expires>?",offer,stamp)
    require(row and user==row['sender' if op=='tradeCancel' else 'recipient'],
            'This trade is no longer available. Refresh your inbox.',409)
    if op=='tradeCounter':
        # The existing status constraint is preserved for upgraded databases.
        # Neither side moves until the original sender accepts the new terms.
        reply = propose(db,user,row['sender'],data,league,stamp)
        db.execute('INSERT INTO counteroffers VALUES(?,?)',(reply['id'],offer))
        db.execute("UPDATE trade_offers SET status='declined' WHERE id=?",(offer,))
        return reply
    if op!='tradeAccept':
        status='cancelled' if op=='tradeCancel' else 'declined'
        db.execute('UPDATE trade_offers SET status=? WHERE id=?',(status,offer))
        return dict(id=offer,status=status)

    deal=terms(db,[offer])[offer]
    require(deal==selected(data),'Review the exact cards on both sides before accepting.',409)
    sender,recipient=row
    validate(db,sender,recipient,deal,league)
    # This trade must be closed before the first transfer invalidates competing
    # offers. The entire transaction rolls back on even one missed transfer.
    require(db.execute("""UPDATE trade_offers SET status='accepted'
        WHERE id=? AND status='pending' AND expires>?""",(offer,store.now())).rowcount==1,'Trade expired.',409)
    for owner,buyer,side in ((sender,recipient,'give'),(recipient,sender,'take')):
        for card in deal[side]:
            db.execute('DELETE FROM equipment WHERE asset=?',(card['id'],))
            require(db.execute("""UPDATE inventory SET owner=? WHERE id=? AND owner=? AND card=? AND bound=0""",
                       (buyer,card['id'],owner,card['card'])).rowcount==1,'A card is no longer available.',409)
    return dict(id=offer,status='accepted')
