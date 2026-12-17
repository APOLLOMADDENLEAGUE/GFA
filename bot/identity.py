"""Account-bound Sevens branding and cosmetic moves. Never changes card data."""
import json
import re

from club_store import move, one, require

COST = {'classic': 0, 'hurdle': 0, 'orbit': 125, 'impact': 175, 'slide': 150}
EVENTS = ('TD', 'SACK', 'PICK')
CRESTS = ('shield', 'bolt', 'wings', 'star')
PATTERNS = ('stripe', 'checker', 'chevron', 'solid')


def _ensure(db):
    db.execute('''CREATE TABLE IF NOT EXISTS sevens_identity(
        owner INTEGER PRIMARY KEY REFERENCES members(id) ON DELETE CASCADE,
        design TEXT NOT NULL)''')


def get(db, uid):
    _ensure(db)
    row = one(db, 'SELECT design FROM sevens_identity WHERE owner=?', uid)
    return json.loads(row['design']) if row else None


def save(db, user, payload):
    """Called inside the same BEGIN IMMEDIATE as the Club action receipt."""
    uid = user['id']
    _ensure(db)
    if payload.get('reset') is True:
        db.execute('DELETE FROM sevens_identity WHERE owner=?', (uid,))
        return {'cost': 0}
    data = payload.get('design')
    require(isinstance(data, dict), 'Missing team design.')
    design = {}
    for field in ('name', 'zone'):
        value = data.get(field)
        require(isinstance(value, str) and re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9 .&'_-]{1,17}", value.strip()),
                'Use 2–18 letters, numbers, spaces or simple punctuation for the team and end zone.')
        design[field] = value.strip()
    initials = data.get('initials')
    require(isinstance(initials, str) and re.fullmatch('[a-zA-Z0-9]{1,3}', initials),
            'Use 1–3 letters or numbers for your crest.')
    design['initials'] = initials.upper()
    for field in ('color', 'trim', 'pants'):
        value = data.get(field)
        require(isinstance(value, str) and re.fullmatch('#[0-9a-fA-F]{6}', value),
                'Choose a valid uniform color.')
        design[field] = value.lower()
    for key, allowed in (('crest', CRESTS), ('pattern', PATTERNS)):
        require(data.get(key) in allowed, 'Choose a crest and an end zone pattern.')
        design[key] = data[key]
    moves = data.get('moves')
    require(isinstance(moves, dict), 'Choose your celebrations.')
    design['moves'] = {}
    for event in EVENTS:
        choice = moves.get(event)
        require(isinstance(choice, str) and choice in COST, 'Choose a listed celebration.')
        design['moves'][event] = choice
    new = [name for name in sorted(set(design['moves'].values())) if COST[name] and
           not one(db, 'SELECT 1 FROM items WHERE owner=? AND item=?', uid, 'celebration:' + name)]
    cost = sum(COST[name] for name in new)
    require(type(payload.get('confirmCost')) is int and payload['confirmCost'] == cost,
            'Your unlock total changed. Refresh the team studio and try again.')
    if cost:
        move(db, uid, -cost, 'Sevens celebrations • ' + ', '.join(new))
        db.executemany('INSERT INTO items(owner,item) VALUES(?,?)',
                       [(uid, 'celebration:' + name) for name in new])
    db.execute('''INSERT INTO sevens_identity(owner,design) VALUES(?,?)
        ON CONFLICT(owner) DO UPDATE SET design=excluded.design''', (uid, json.dumps(design)))
    return {'cost': cost}
