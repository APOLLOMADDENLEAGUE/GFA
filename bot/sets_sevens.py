"""One-time Sevens exchanges. The December 16 rosters stay fixed after transfers."""
import json

import club_store as store

# Season I player IDs, including substitutes. Only a base print from that season
# can fill each slot. A set keeps its original checklist as ratings change.
ROSTERS = {
    'fang': ('legend:scrim',
             'matteh death mai oskeet yams divinerloco lus75 bigbrobanana pulzy juice tcraft'),
    'mambas': ('legend:banned',
               'jipper sebb ak41 devil dongabe eden flashover whitey meritor milky manwich01 bous'),
    'ghost': ('legend:gunslinger',
              'gunslinger dootmean juju ralstoc jbl onkey cheesecake deion rj avrell-reese'),
    'hexxed': ('legend:mvp',
               'mvp dong conr avatard resp chicken azzeatinszn the-dave vishy thatonenajeep'),
    'pink-kangaroos': ('legend:sparks',
                       'lunar csn coleworld spxrks icczz ganstagary punisher yfi chrispnutts thee-ticklebutt marrero'),
    'rat-pack': ('event:jbx',
                 'jbx kenny matt quan sethj4 sushi humble hab chaunce munk xenial-stratos'),
    'alien': ('legend:confidence',
              'skitso flows creamy ambition vanco loba jarebear halo cambria djkay bball'),
    'tapirs': ('event:velcarus',
               'spoof crims twhy goodbadugly kasper lt-dan dome briggs velacrus cbz shaggy-tapir'),
    'old-timers': ('event:stach',
                   'how11e club aquas jig ethan gumey stach kalios degradation novatera pants'),
    'primetime': ('legend:chazz',
                  'yoloswag randy-newman qwack nick-chubb tco papa-shock light-skin-bandit sean706 '
                  'fitz-jiffy srt-omg-ryu-line aiden-washed buff-bagwell mayo hamps'),
    'pink-flamingos': ('legend:mai',
                       'leadoffplague jantz airman fenchii venomous itachi ty meat kulstar charlemagne demystify stimp'),
    'red-clover': ('legend:reaper',
                   'blurry gardner captain-smith-njigba bo-blazin cj bobby-shmurda bubblegum neymaur-sr '
                   'cornman jbknuckles alexander jibbs'),
    'hellhounds': ('legend:bullfrog',
                   'darksubject davante gaminbruh esitt veresed black-fish major-syn rocket-man exceptionally-medicore the-guy'),
    'nobles': ('legend:shaq', 'luck astro twix adriano vxie gxld pawny folapa jelato itskorr seen'),
    'spartans': ('legend:viking', 'lyndeaux numms salty hypers visc alto uki xtails dank'),
    'the-burger-people': ('legend:world',
                          'miskie jett hyreek thunder bobbittoo levelingleo 2tacos angy muddy mcburger teatree'),
}

MASTER = 'legend:yac'
MASTER_COINS = 5000


def catalog(league):
    """Omit an unavailable set rather than dropping a requirement or changing its prize."""
    sets = []
    for team, (reward, roster) in ROSTERS.items():
        prize = league.cards.get(reward)
        if (team not in league.teams or not prize or prize.get('season') != 'special'
                or prize.get('ovr', 100) >= 100 or prize.get('drop')):
            continue
        required = ['I:' + player for player in roster.split()]
        inputs = [league.cards.get(key) for key in required]
        if all(c and c.get('season') == 'I' and 'edition' not in c and not c.get('drop') for c in inputs):
            sets.append(dict(id=team, team=team, required=required, reward=reward))
    return sets


def action(db, u, data, league):
    """Validate and turn in exactly the confirmed copies in Store's write transaction."""
    user = u['id']
    team = data.get('id')
    entry = next((s for s in catalog(league) if s['id'] == team), None)
    store.require(entry, 'That collection is unavailable. Refresh your sets.', 409)
    member = store.one(db, 'SELECT favorite,lineup FROM members WHERE id=?', user)
    store.require(member and member['favorite'], 'Open your starter pack first.')
    assets = data.get('assets')
    n = len(entry['required'])
    store.require(isinstance(assets, list) and len(assets) == n
                  and all(type(a) is int and 0 < a < 2**53 for a in assets)
                  and len(set(assets)) == n, 'Select one copy of every player in this set.')
    store.require(set(assets).isdisjoint(json.loads(member['lineup'])),
                  'Move these players to the bench before turning them in.', 409)

    marks = ','.join('?' for _ in assets)
    params = (user, *assets)
    available = db.execute(f"""
        SELECT card FROM inventory AS i
        WHERE owner=? AND bound=0 AND id IN ({marks})
        AND NOT EXISTS (SELECT 1 FROM card_locks WHERE asset=i.id)
        AND NOT EXISTS (SELECT 1 FROM listings WHERE asset=i.id AND status='live')
        """, params)
    store.require(sorted(row[0] for row in available) == sorted(entry['required']),
                  'Use one tradable Season I bench card per player. Refresh to check availability.', 409)
    # Items has a unique (owner, item) key. The claim survives selling the reward.
    claimed = db.execute('INSERT OR IGNORE INTO items VALUES(?,?)', (user, 'set:I:' + team))
    store.require(claimed.rowcount, 'You already completed this collection.', 409)
    db.execute(f'DELETE FROM equipment WHERE owner=? AND asset IN ({marks})', params)
    # Retire the instance in place. Prior sales reference its ID and stale trade
    # proposals must never become valid again through SQLite row-ID reuse.
    retired = db.execute(f'UPDATE inventory SET bound=2 WHERE owner=? AND bound=0 AND id IN ({marks})', params)
    store.require(retired.rowcount == n, 'Your collection changed. Refresh your sets.', 409)
    asset = store.add_card(db, user, entry['reward'])
    return dict(id=team, asset=asset, cards=[entry['reward']])


def master(db, u, league):
    # Use the original claim badges. Prior rewards can be traded or sold freely.
    user = u['id']
    claims = {row[0] for row in db.execute("SELECT item FROM items WHERE owner=? AND item LIKE 'set:I:%'", (user,))}
    store.require(all('set:I:'+team in claims for team in ROSTERS), 'Complete all 16 team collections first.')
    card = league.cards.get(MASTER)
    store.require(card and not card.get('drop') and card['ovr'] == 99, 'Master reward unavailable.', 409)
    claimed = db.execute("INSERT OR IGNORE INTO items VALUES(?, 'set:master:I')", (user,))
    store.require(claimed.rowcount, 'Master Collection already claimed.', 409)
    db.execute("INSERT OR IGNORE INTO items VALUES(?, 'plate:collector')", (user,))
    store.move(db, user, MASTER_COINS, 'Master Collection', 'master:I')
    asset = store.add_card(db, user, MASTER)
    return dict(cards=[MASTER], asset=asset, coins=MASTER_COINS)
