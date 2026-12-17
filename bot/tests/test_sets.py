"""Set exchanges spend the confirmed bench copies, never a starter or another asset."""
import sys
import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'bot'))
from club import load_local
import club_store as store
import sets_sevens as sets


class CollectionTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.league = load_local(ROOT)
        cls.book = {s['id']: s for s in sets.catalog(cls.league)}

    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.store = store.Store(Path(tmp.name) / 'club.db')
        with self.store.transaction() as db:
            self.coach, _ = store.create(db, 'Collectors', discord='1')
            self.other, _ = store.create(db, 'Rivals', discord='2')
            self.token = store.session(db, self.coach, 'discord')
            self.rival = store.session(db, self.other, 'discord')
            for token in (self.token, self.rival):
                self.store.action(db, store.member(db, token),
                                  dict(op='starter', team='fang', cards=['I:matteh', 'I:death']), self.league)

    def copies(self, team='fang'):
        with self.store.transaction() as db:
            return [store.add_card(db, self.coach, key) for key in self.book[team]['required']]

    def profile(self):
        with self.store.transaction() as db:
            return self.store.profile(db, self.coach)

    def act(self, op, token=None, **fields):
        with self.store.transaction() as db:
            return self.store.action(db, store.member(db, token or self.token), dict(op=op, **fields), self.league)

    def redeem(self, assets, team='fang', **extra):
        return self.act('redeemSet', id=team, assets=assets, **extra)

    def test_all_sets_obtainable_and_one_prize_each(self):
        self.assertEqual(len(self.book), 16)
        self.assertEqual(self.book['fang']['reward'], 'legend:scrim')
        original = self.profile()
        for team, entry in self.book.items():
            with self.subTest(team=team):
                required = entry['required']
                self.assertEqual(len(required), len(set(required)))
                for key in required:
                    c = self.league.cards[key]
                    self.assertEqual(c['season'], 'I')
                    self.assertNotIn('edition', c)
                    # Including the two 55 OVR players on Fang's release roster.
                    def possible(pack):
                        lo, hi = pack['base']
                        return lo <= c['ovr'] <= hi or any(
                            w and a <= c['ovr'] <= b for w, (a, b) in zip(pack['weights'], store.PACK_BANDS))
                    self.assertTrue(any(map(possible, store.PACKS.values())), key)
                result = self.redeem(self.copies(team), team)
                self.assertEqual(result['cards'], [entry['reward']])
                self.assertIn('set:I:' + team, self.profile()['items'])
        after = self.profile()
        self.assertEqual(len(after['inventory']), 7 + len(self.book))
        for field in ('balance', 'lineup', 'favorite', 'campaign', 'history'):
            self.assertEqual(after[field], original[field])

    def test_roster_frozen_on_transfer_and_paused_on_missing_edition(self):
        fixture = SimpleNamespace(cards=self.league.cards.copy(), teams=self.league.teams)
        fixture.cards['I:death'] = dict(fixture.cards['I:death'], team='mambas')
        self.assertEqual(sets.catalog(fixture), sets.catalog(self.league))
        del fixture.cards['I:death']
        self.assertNotIn('fang', [s['team'] for s in sets.catalog(fixture)])
        del fixture.cards['legend:banned']
        self.assertEqual(len(sets.catalog(fixture)), 14)

    def test_select_exact_copies_clear_equipment_keep_unlocks(self):
        selected = self.copies()
        spare = self.copies()
        for asset in (selected[0], spare[0]):
            self.act('gear', asset=asset, slot='gloves', style='lemon', buy=True)
        before = self.profile()
        result = self.redeem(selected[::-1], reward='legend:spot')
        self.assertEqual(result['cards'], ['legend:scrim'])
        after = self.profile()
        by_id = {a['id']: a for a in after['inventory']}
        self.assertEqual(set(by_id), set(spare + before['lineup'] + [result['asset']]))
        self.assertFalse(by_id[result['asset']]['bound'])
        self.assertNotIn(str(selected[0]), after['gear'])
        self.assertEqual(after['gear'][str(spare[0])], {'gloves': 'lemon'})
        self.assertTrue(set(before['items']).issubset(after['items']))
        with self.assertRaises(store.Problem):
            self.act('list', asset=selected[0], price=10, buyout=20, hours=1)
        with self.assertRaises(store.Problem):
            self.redeem(spare)
        self.assertEqual(after['inventory'], self.profile()['inventory'])

    def test_reject_invalid_proof_without_spending_anything(self):
        chosen = self.copies()
        with self.store.transaction() as db:
            other = store.add_card(db, self.other, 'I:matteh')
            bound = store.add_card(db, self.coach, 'I:matteh', 1)
            wrong = store.add_card(db, self.coach, 'I:death')
            special = store.add_card(db, self.coach, 'legend:scrim')
        before = self.profile()
        for bad in (None, {}, [], chosen[:-1], chosen + [other], [chosen[1]] + chosen[1:]):
            with self.assertRaises(store.Problem):
                self.redeem(bad)
        for first in (other, bound, wrong, special, True, 2**80, [], -1, '1', 1.0):
            with self.assertRaises(store.Problem):
                self.redeem([first] + chosen[1:])
        with self.assertRaises(store.Problem):
            self.redeem(chosen, team=['fang'])
        self.assertEqual(self.profile(), before)

    def test_lineup_and_open_auction_protected_even_after_preview(self):
        chosen = self.copies()
        lineup = self.profile()['lineup']
        self.act('lineup', cards=[chosen[0]] + lineup[1:])
        with self.assertRaises(store.Problem):
            self.redeem(chosen)
        self.act('lineup', cards=lineup)
        self.act('list', asset=chosen[1], price=10, buyout=20, hours=1)
        with self.assertRaises(store.Problem):
            self.redeem(chosen)
        listing = next(a['listing'] for a in self.profile()['inventory'] if a['id'] == chosen[1])
        self.act('cancel', id=listing)
        self.redeem(chosen)

    def test_sold_card_can_be_spent_and_trade_is_invalidated(self):
        chosen = self.copies()
        with self.store.transaction() as db:
            auctioned = store.add_card(db, self.other, 'I:matteh')
            rival_card = store.add_card(db, self.other, 'I:death')
        self.act('list', self.rival, asset=auctioned, price=10, buyout=20, hours=1)
        with self.store.transaction() as db:
            listing = store.one(db, 'SELECT id FROM listings WHERE asset=?', auctioned)[0]
        self.act('buyout', id=listing)
        deal = dict(give=[dict(id=auctioned, card='I:matteh')], take=[dict(id=rival_card, card='I:death')])
        offer = self.act('tradeOffer', handle='Rivals', **deal)
        self.redeem([auctioned] + chosen[1:])
        with self.assertRaises(store.Problem):
            self.act('tradeAccept', self.rival, id=offer['id'], **deal)
        with self.store.transaction() as db:
            self.assertEqual(store.one(db, 'SELECT status FROM listings WHERE id=?', listing)[0], 'sold')
            self.assertEqual(store.one(db, 'SELECT status FROM trade_offers WHERE id=?', offer['id'])[0], 'unavailable')
            self.assertFalse(db.execute('PRAGMA foreign_key_check').fetchall())

    def test_atomic_if_award_fails_and_single_claim_under_contention(self):
        selected = self.copies()
        extras = self.copies()
        before = self.profile()
        with patch.object(store, 'add_card', side_effect=RuntimeError('injected failure')):
            with self.assertRaises(RuntimeError):
                self.redeem(selected)
        self.assertEqual(self.profile(), before)

        def attempt(cards):
            try:
                return self.redeem(cards)['cards']
            except store.Problem:
                return None

        with ThreadPoolExecutor(2) as pool:
            results = list(pool.map(attempt, (selected, extras)))
        self.assertEqual(results.count(['legend:scrim']), 1)
        left = [a['id'] for a in self.profile()['inventory'] if a['id'] in selected + extras]
        self.assertIn(left, [selected, extras])
