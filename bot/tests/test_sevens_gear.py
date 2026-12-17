"""Cosmetics change a card instance's presentation only."""
from pathlib import Path
import sys
import tempfile
import unittest

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import club_store as store
from club import load_local


class LockerTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.league=load_local(Path(__file__).resolve().parents[2])

    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.store=store.Store(Path(tmp.name)/'locker.db')
        with self.store.transaction() as db:
            self.uid,_=store.create(db,'KitCoach',discord='1')
            self.key=store.session(db,self.uid,'discord')
            store.lineup_action(db,store.member(db,self.key),
                dict(team='pink-kangaroos',cards=['I:csn','I:lunar']),self.league,'starter')
            self.star=store.add_card(db,self.uid,'legend:eclipse')
            self.a,self.b=self.store.profile(db,self.uid)['lineup'][:2]

    def equip(self,slot,style,card=None,**params):
        with self.store.transaction() as db:
            self.store.action(db,store.member(db,self.key),
                dict(op='gear',asset=card or self.a,slot=slot,style=style,**params),self.league)
            return self.store.profile(db,self.uid)

    def test_side_overrides_and_account_unlock(self):
        a=self.equip('gloves','lemon',hand='left',buy=True)
        b=self.equip('gloves','lemon',self.b,hand='right')
        self.assertEqual(a['balance'],b['balance'])
        c=self.equip('gloves','candy',hand='right',buy=True)
        self.assertEqual(c['gear'][str(self.a)],{'left:gloves':'lemon','right:gloves':'candy'})
        d=self.equip('gloves','lemon')
        self.assertEqual(d['gear'][str(self.a)],{'gloves':'lemon'})
        self.assertEqual(d['gear'][str(self.b)],{'right:gloves':'lemon'})
        with self.assertRaises(store.Problem):self.equip('cleats','ice',hand='left',buy=True)
        with self.assertRaises(store.Problem):self.equip('tattoo','bolt',hand='other',buy=True)

    def test_number_and_identity(self):
        for n in ['0','00','1','99','team']:
            self.assertEqual(self.equip('number',n)['gear'][str(self.a)]['number'],n)
        for n in ['-1','100','05','lol','5\n',5,None]:
            with self.assertRaises(store.Problem):self.equip('number',n)
        for slot,style in [('mask','fang'),('number','77'),('cleats','ice')]:
            with self.assertRaises(store.Problem):self.equip(slot,style,self.star,buy=True)
        for slot,style in [('stride','high'),('aura','orbit'),('dance','spike')]:
            p=self.equip(slot,style,self.star,buy=True)
            self.assertEqual(p['gear'][str(self.star)][slot],style)

    def test_seasonal_rewards_cannot_be_bought(self):
        for key in store.REWARD_GEAR:
            _,slot,style=key.split(':')
            with self.assertRaises(store.Problem):self.equip(slot,style,buy=True)
            with self.store.transaction() as db:
                db.execute('INSERT INTO items VALUES(?,?)',(self.uid,key))
            p=self.equip(slot,style)
            self.assertEqual(p['gear'][str(self.a)][slot],style)
            self.assertEqual(p['balance'],store.START)

    def test_lineup_has_gear_without_mutating_card_or_stats(self):
        for slot,style in [('mask','cage'),('plate','pixel'),('towel','volt'),('number','00'),('tattoo','bolt')]:
            self.equip(slot,style,buy=True)
        with self.store.transaction() as db:
            cards=store.get_lineup(db,store.member(db,self.key),self.league)
            equipped=next(c for c in cards if c['gear'])
            self.assertEqual(equipped.pop('gear'),dict(mask='cage',plate='pixel',towel='volt',number='00',tattoo='bolt'))
            self.assertEqual(equipped,self.league.cards[equipped['id']])
