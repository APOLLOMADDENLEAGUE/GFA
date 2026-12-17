"""Public trade listings and private collection tools, under the Club transaction."""
from collections import Counter

import club_store as store
import competition
import trades
from club_store import integer, one, require, rows

OPS = ('cardLock', 'wish', 'wishRead', 'cardHistory', 'tradePost', 'tradeUnpost', 'tradeBoard', 'recycle')
PACK_COSTS = {'pro': 5, 'elite': 9, 'dynasty': 14}
BLOCK_LIMIT = 8
SCHEMA = """
CREATE TABLE IF NOT EXISTS card_locks(asset INTEGER PRIMARY KEY REFERENCES inventory ON DELETE CASCADE);
CREATE TABLE IF NOT EXISTS trade_posts(
 asset INTEGER PRIMARY KEY REFERENCES inventory ON DELETE CASCADE, wanted TEXT, posted INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS trade_posts_recent ON trade_posts(posted);
CREATE TABLE IF NOT EXISTS wishlist(owner INTEGER NOT NULL REFERENCES members, card TEXT NOT NULL,
 seen INTEGER NOT NULL, PRIMARY KEY(owner,card));
CREATE INDEX IF NOT EXISTS listings_asset_history ON listings(asset,status);
CREATE TRIGGER IF NOT EXISTS unpost_transfer AFTER UPDATE OF owner,card,bound ON inventory
BEGIN DELETE FROM trade_posts WHERE asset=NEW.id; END;
CREATE TRIGGER IF NOT EXISTS unpost_starter AFTER UPDATE OF lineup ON members
BEGIN DELETE FROM trade_posts WHERE asset IN (SELECT value FROM json_each(NEW.lineup)); END;
CREATE TRIGGER IF NOT EXISTS unpost_listing AFTER INSERT ON listings WHEN NEW.status='live'
BEGIN DELETE FROM trade_posts WHERE asset=NEW.asset; END;
CREATE TRIGGER IF NOT EXISTS protect_copy AFTER INSERT ON card_locks
BEGIN
 DELETE FROM trade_posts WHERE asset=NEW.asset;
 UPDATE trade_offers SET status='unavailable' WHERE status='pending'
 AND id IN (SELECT offer FROM trade_assets WHERE asset=NEW.asset);
END;
"""


def profile(db, user):
    # Use listing IDs as watermarks. A sale made before the user's next visit
    # still leaves an alert without writing a notification to every account.
    watches = rows(db, """SELECT w.card, COUNT(l.id) AS alerts, max(l.id) AS latest
        FROM wishlist w LEFT JOIN inventory i ON i.card=w.card
        LEFT JOIN listings l ON l.asset=i.id AND l.seller<>w.owner AND l.id>w.seen
        WHERE w.owner=? GROUP BY w.card ORDER BY latest DESC,w.card""", user)
    posts = rows(db, """SELECT p.asset AS id,i.card,p.wanted,p.posted FROM trade_posts p
        JOIN inventory i ON p.asset=i.id WHERE i.owner=? AND p.posted>? ORDER BY p.posted DESC""", user, store.now()-3*trades.DAY)
    return dict(wishlist=watches, tradePosts=posts, recycleCosts=PACK_COSTS)


def visible(league, key):
    return isinstance(key, str) and key in league.cards and not competition.sealed(key)


def history(db, user, data, key):
    stats = dict(one(db, """SELECT COUNT(*) sales, MAX(l.bid) highest, ROUND(AVG(l.bid),2) average
        FROM inventory i JOIN listings l ON l.asset=i.id WHERE i.card=? AND l.status='sold'""", key))
    stats['copies'] = one(db, 'SELECT COUNT(*) FROM inventory WHERE card=? AND bound<>2', key)[0]
    if data.get('asset') is not None:
        asset = integer(data.get('asset'))
        # Never expose owners of arbitrary guessed asset IDs. Only reveal previous
        # handles for a personal copy or a publicly offered one, never login data.
        require(one(db, """SELECT 1 FROM inventory WHERE id=? AND card=? AND bound<>2 AND
            (owner=? OR EXISTS(SELECT 1 FROM trade_posts WHERE asset=inventory.id AND posted>?)
             OR EXISTS(SELECT 1 FROM listings WHERE asset=inventory.id AND status='live'))""",
            asset, key, user, store.now()-3*trades.DAY), 'This copy is no longer on display.', 409)
        # Older trades record offer time but not acceptance time. Group by owner
        # rather than inventing a chronology. Assets are retired in place.
        stats['owners'] = rows(db, """SELECT m.handle,COUNT(*) transfers FROM (
            SELECT seller AS owner FROM listings WHERE asset=? AND status='sold'
            UNION ALL SELECT CASE a.side WHEN 'give' THEN o.sender ELSE o.recipient END
            FROM trade_assets a JOIN trade_offers o ON o.id=a.offer
            WHERE a.asset=? AND o.status='accepted'
        ) old JOIN members m ON m.id=old.owner GROUP BY m.id ORDER BY m.handle""", asset, asset)
    return stats


def recycle(db, user, data, league):
    tier = data.get('tier')
    require(isinstance(tier, str) and tier in PACK_COSTS, 'Choose an exchange pack.')
    assets = data.get('assets')
    count = PACK_COSTS[tier]
    require(isinstance(assets, list) and len(assets) == count and
            all(type(x) is int and 0 < x < 2**53 for x in assets) and len(set(assets)) == count,
            f'Select {count} different duplicate copies.')
    eligible = {x['id']:x['card'] for x in trades.eligible(db, user, league)}
    require(all(x in eligible for x in assets), 'Only unlocked, unlisted bench cards can be exchanged.', 409)
    remaining = Counter(r['card'] for r in store.inventory(db, user) if not r['listing'] and r['id'] not in assets)
    require(all(remaining[eligible[x]] > 0 for x in assets),
            'Keep at least one unlisted copy of each edition.', 409)
    pack = store.draw_pack(league, store.PACKS[tier], store.issued(db))
    marks = ','.join('?' for x in assets)
    db.execute(f'DELETE FROM equipment WHERE owner=? AND asset IN ({marks})', (user, *assets))
    updated = db.execute(f'UPDATE inventory SET bound=2 WHERE bound=0 AND owner=? AND id IN ({marks})',
                         (user, *assets))
    require(updated.rowcount == count, 'Your bench changed. Check these cards again.', 409)
    for key in pack:
        store.add_card(db, user, key)
    return dict(tier=tier, cards=pack)


def action(db, u, data, league):
    op, user = data['op'], u['id']
    if op in ('wish', 'wishRead', 'cardHistory'):
        key = data.get('card')
        require(visible(league, key), 'Choose an available edition.')
        if op == 'cardHistory':
            return history(db, user, data, key)
        if op == 'wishRead':
            # Mark only alerts the caller actually saw.
            seen = integer(data.get('latest'))
            require(one(db, """SELECT 1 FROM listings l JOIN inventory i ON i.id=l.asset
                     WHERE l.id=? AND i.card=? AND l.seller<>?""", seen, key, user), 'Invalid alert.')
            db.execute('UPDATE wishlist SET seen=MAX(seen,?) WHERE owner=? AND card=?', (seen, user, key))
        elif data.get('add') is True:
            require(one(db, 'SELECT COUNT(*) FROM wishlist WHERE owner=?', user)[0] < 64,
                    'Your wishlist is full. Remove an edition to add another.')
            db.execute('INSERT OR IGNORE INTO wishlist VALUES(?,?,(SELECT COALESCE(max(id),0) FROM listings))',
                       (user, key))
        else:
            require(data.get('add') is False)
            db.execute('DELETE FROM wishlist WHERE owner=? AND card=?', (user, key))
        return
    require(u['favorite'], 'Open your starter pack first.')
    if op == 'recycle':
        return recycle(db, user, data, league)
    if op == 'tradeBoard':
        offset = integer(data.get('offset', 0), 0, 10000000)
        cards = rows(db, """SELECT p.asset AS id,i.card,m.handle,p.wanted,p.posted FROM trade_posts p
          JOIN inventory i ON i.id=p.asset JOIN members m ON m.id=i.owner
          WHERE i.owner<>? AND p.posted>? ORDER BY p.posted DESC,p.asset DESC LIMIT 33 OFFSET ?""",
                     user, store.now()-3*trades.DAY, offset)
        return dict(posts=[p for p in cards[:32] if visible(league, p['card']) and
                           (not p['wanted'] or visible(league, p['wanted']))], more=len(cards)>32, offset=offset)

    asset = integer(data.get('asset'))
    copy = one(db, 'SELECT card FROM inventory WHERE owner=? AND id=? AND bound=0', user, asset)
    require(copy and visible(league, copy['card']), 'Choose a tradable copy from your collection.', 409)
    if op == 'cardLock':
        if data.get('locked') is True:
            require(not one(db, "SELECT 1 FROM listings WHERE asset=? AND status='live'", asset),
                    'Withdraw the auction first.', 409)
            db.execute('INSERT OR IGNORE INTO card_locks VALUES(?)', (asset,))
        else:
            require(data.get('locked') is False)
            db.execute('DELETE FROM card_locks WHERE asset=?', (asset,))
    elif op == 'tradeUnpost':
        db.execute('DELETE FROM trade_posts WHERE asset=?', (asset,))
    else:
        require(op == 'tradePost')
        wanted = data.get('wanted')
        require(wanted is None or visible(league, wanted), 'Choose an available edition.')
        require(any(x['id']==asset for x in trades.eligible(db, user, league)),
                'Choose an unlocked, unlisted bench card.', 409)
        stamp = store.now()
        db.execute('DELETE FROM trade_posts WHERE posted<=?', (stamp-3*trades.DAY,))
        require(one(db, """SELECT COUNT(*) FROM trade_posts p JOIN inventory i ON i.id=p.asset
                WHERE i.owner=? AND p.asset<>?""", user, asset)[0] < BLOCK_LIMIT, 'You can post up to 8 copies.')
        db.execute('INSERT OR REPLACE INTO trade_posts VALUES(?,?,?)', (asset, wanted, stamp))
