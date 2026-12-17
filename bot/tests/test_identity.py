import copy
from pathlib import Path
import sqlite3
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import club_store as store
import identity


class IdentityTest(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(':memory:')
        self.addCleanup(self.db.close)
        self.db.row_factory = sqlite3.Row
        self.db.executescript(store.SCHEMA)
        self.uid, _ = store.create(self.db, 'Coach01', discord='101')
        self.other, _ = store.create(self.db, 'Coach02', discord='102')
        self.user = {'id': self.uid}
        self.design = dict(name='Ice Breakers', initials='ice', zone='GO ICE',
                           crest='bolt', pattern='checker', color='#ffAAAA',
                           trim='#99ffaa', pants='#fafffa',
                           moves=dict(TD='classic', PICK='hurdle', SACK='classic'))

    def balance(self):
        return store.one(self.db, 'SELECT balance FROM members WHERE id=?', self.uid)['balance']

    def save(self, cost=0):
        return identity.save(self.db, self.user, {'design': self.design, 'confirmCost': cost})

    def test_account_bound_free_branding(self):
        self.assertIsNone(identity.get(self.db, self.uid))
        self.design['untrusted'] = 'unused'
        self.save()
        saved = identity.get(self.db, self.uid)
        self.assertNotIn('untrusted', saved)
        self.assertEqual(saved['initials'], 'ICE')
        self.assertEqual(saved['color'], '#ffaaaa')
        self.assertEqual(saved['moves'], self.design['moves'])
        self.assertIsNone(identity.get(self.db, self.other))
        self.assertEqual(self.balance(), store.START)

    def test_duplicate_unlocks_are_never_double_billed(self):
        self.design['moves'] = dict(TD='orbit', PICK='orbit', SACK='impact')
        amount = identity.COST['orbit'] + identity.COST['impact']
        with self.assertRaises(store.Problem):
            self.save(amount - 1)
        self.assertIsNone(identity.get(self.db, self.uid))
        self.assertEqual(self.balance(), store.START)
        self.assertEqual(self.save(amount), {'cost': amount})
        self.assertEqual(self.balance(), store.START - amount)
        self.assertEqual(self.save(), {'cost': 0})
        identity.save(self.db, self.user, {'reset': True})
        self.assertIsNone(identity.get(self.db, self.uid))
        self.save()
        self.assertEqual(self.balance(), store.START - amount)
        self.assertEqual(self.db.execute('SELECT count(*) FROM items').fetchone()[0], 2)
        self.assertEqual(self.db.execute('SELECT count(*) FROM inventory').fetchone()[0], 0)

    def test_invalid_values_cannot_charge_or_change_a_design(self):
        self.save()
        before = identity.get(self.db, self.uid)
        original = copy.deepcopy(self.design)
        for key, value in (('initials', '<'), ('name', '<script>'), ('zone', 'a' * 19),
                           ('pattern', []), ('trim', '#abcdef;url(a)'), ('crest', {}),
                           ('moves', dict(SACK='orbit', PICK='bogus', TD=[]))):
            with self.subTest(key=key):
                self.design = dict(original, **{key: value})
                with self.assertRaises(store.Problem):
                    self.save()
        self.assertEqual(identity.get(self.db, self.uid), before)
        self.assertEqual(self.balance(), store.START)

    def test_insufficient_balance_grants_nothing(self):
        store.move(self.db, self.uid, -store.START, 'Zero for test')
        self.design['moves']['TD'] = 'slide'
        with self.assertRaises(store.Problem):
            self.save(identity.COST['slide'])
        self.assertIsNone(identity.get(self.db, self.uid))
        self.assertEqual(self.db.execute('SELECT count(*) FROM items').fetchone()[0], 0)
