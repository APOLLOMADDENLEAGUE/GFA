"""Collection tools and trade block with real inventory and transaction boundaries."""
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'bot'))
from club import load_local
import club_store as store
import sets_sevens
import competition


class ExchangePlus(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.league=load_local(ROOT)

    def setUp(self):
        root=tempfile.TemporaryDirectory()
        self.addCleanup(root.cleanup)
        self.store=store.Store(Path(root.name)/'exchange.db')
        self.keys={}
        with self.store.transaction() as db:
            for i,handle in enumerate(('Blue','Gold','Red'),1):
                uid,_=store.create(db,handle,discord=str(i))
                self.keys[i]=store.session(db,uid,'discord')
                self.store.action(db,store.member(db,self.keys[i]),dict(op='starter',team='fang',cards=['I:matteh','I:death']),self.league)
        self.a=self.asset(1,'I:csn')
        self.b=self.asset(2,'I:qwack')
        self.c=self.asset(1,'I:icczz')
        self.terms=dict(give=[self.a],take=[self.b])

    def asset(self,uid,key):
        with self.store.transaction() as db:
            return dict(id=store.add_card(db,uid,key),card=key)

    def act(self,uid,op,**args):
        with self.store.transaction() as db:
            return self.store.action(db,store.member(db,self.keys[uid]),dict(op=op,**args),self.league)

    def me(self,uid=1):
        with self.store.transaction() as db:return self.store.profile(db,uid)

    def list_auction(self,uid=1):
        self.act(uid,'list',asset=self.a['id'],price=11,buyout=45,hours=1)
        return next(r['listing'] for r in self.me(uid)['inventory'] if r['id']==self.a['id'])

    def test_lock_and_public_post_lifecycle(self):
        aid=self.a['id']
        self.act(1,'tradePost',asset=aid,wanted='I:qwack')
        self.assertFalse(self.act(1,'tradeBoard')['posts'])
        post,=self.act(2,'tradeBoard')['posts']
        self.assertEqual((post['id'],post['handle'],post['wanted']),(aid,'Blue','I:qwack'))
        self.assertEqual(set(post),{'handle','wanted','id','card','posted'})
        self.act(1,'tradeOffer',handle='Gold',**self.terms)
        with self.assertRaises(store.Problem):self.act(2,'cardLock',asset=aid,locked=True)
        self.act(1,'cardLock',asset=aid,locked=True)
        self.assertFalse(self.act(2,'tradeBoard')['posts'])
        self.assertEqual(self.me(2)['trades'][0]['status'],'unavailable')
        self.assertNotIn(self.a,self.act(2,'tradeLookup',handle='Blue')['cards'])
        with self.assertRaises(store.Problem):self.list_auction()
        with self.assertRaises(store.Problem):self.act(1,'tradeOffer',handle='Gold',**self.terms)
        with self.assertRaises(store.Problem):self.act(1,'tradePost',asset=aid)
        self.act(1,'cardLock',asset=aid,locked=False)
        self.act(1,'tradePost',asset=aid)
        self.list_auction()
        self.assertFalse(self.me()['tradePosts'])
        with self.assertRaises(store.Problem):self.act(1,'cardLock',asset=aid,locked=True)
        self.act(1,'tradePost',asset=self.c['id'])
        lineup=self.me()['lineup']
        self.act(1,'lineup',cards=lineup[:1]+[self.c['id']]+lineup[2:])
        self.assertFalse(self.me()['tradePosts'])

    def test_expired_post_does_not_expose_prior_owners(self):
        self.act(1,'tradePost',asset=self.a['id'])
        post,=self.me()['tradePosts']
        with patch.object(store,'now',return_value=post['posted']+3*86400):
            self.assertFalse(self.me()['tradePosts'])
            self.assertFalse(self.act(2,'tradeBoard')['posts'])
            with self.assertRaises(store.Problem):
                self.act(2,'cardHistory',card=self.a['card'],asset=self.a['id'])
            self.assertEqual(self.act(1,'cardHistory',card=self.a['card'],asset=self.a['id'])['owners'],[])

    def test_counter_offer_needs_fresh_consent(self):
        tid=self.act(1,'tradeOffer',handle='Gold',**self.terms)['id']
        counter=dict(give=[self.b],take=[self.c])
        for uid in (1,3):
            with self.assertRaises(store.Problem):self.act(uid,'tradeCounter',id=tid,**counter)
        with self.assertRaises(store.Problem):self.act(2,'tradeCounter',id=tid,give=[self.b],take=[self.b])
        self.assertEqual(self.me()['trades'][0]['status'],'pending')
        reply=self.act(2,'tradeCounter',id=tid,**counter)['id']
        with self.assertRaises(store.Problem):self.act(2,'tradeAccept',id=tid,**self.terms)
        latest,original=self.me()['trades']
        self.assertEqual((latest['counterTo'],original['status']),(tid,'countered'))
        self.act(1,'tradeAccept',id=reply,**counter)
        self.assertEqual(self.act(1,'cardHistory',card='I:qwack',asset=self.b['id'])['owners'],[dict(handle='Gold',transfers=1)])
        self.assertEqual(self.act(2,'cardHistory',card='I:icczz',asset=self.c['id'])['owners'],[dict(handle='Blue',transfers=1)])

    def test_alerts_sale_history_and_private_copies(self):
        self.act(2,'wish',card='I:csn',add=True)
        self.act(1,'wish',card='I:csn',add=True)
        listing=self.list_auction()
        self.assertEqual(self.me()['wishlist'][0]['alerts'],0)
        self.assertFalse(self.me(3)['wishlist'])
        self.assertEqual(self.act(2,'cardHistory',card='I:csn',asset=self.a['id'])['owners'],[])
        self.act(3,'buyout',id=listing)
        self.assertEqual(self.me(2)['wishlist'][0]['alerts'],1)
        self.act(2,'wishRead',card='I:csn',latest=listing)
        self.assertEqual(self.me(2)['wishlist'][0]['alerts'],0)
        with self.assertRaises(store.Problem):self.act(2,'cardHistory',card='I:csn',asset=self.a['id'])
        self.act(3,'list',asset=self.a['id'],price=51,buyout=65,hours=1)
        latest=self.me(2)['wishlist'][0]
        self.act(2,'buyout',id=latest['latest'])
        self.act(2,'wishRead',card='I:csn',latest=listing)
        self.assertEqual(self.me(2)['wishlist'][0]['alerts'],1)
        history=self.act(2,'cardHistory',card='I:csn',asset=self.a['id'])
        self.assertEqual([x['handle'] for x in history['owners']],['Blue','Red'])
        self.assertEqual([history[k] for k in ('sales','average','highest')],[2,55.0,65])
        self.assertGreaterEqual(history['copies'],1)
        self.act(2,'wish',card='I:csn',add=False)
        self.assertFalse(self.me(2)['wishlist'])

    def test_duplicate_exchange_cannot_take_only_copy_or_locked_copy(self):
        ids=[self.asset(1,'legend:shaq')['id'] for _ in range(5)]
        for selection in (ids,ids[:4]+ids[:1],ids[:4]+[self.b['id']]):
            with self.assertRaises(store.Problem):self.act(1,'recycle',tier='pro',assets=selection)
        keeper=self.asset(1,'legend:shaq')
        self.act(1,'cardLock',asset=ids[0],locked=True)
        with self.assertRaises(store.Problem):self.act(1,'recycle',tier='pro',assets=ids)
        self.act(1,'cardLock',asset=ids[0],locked=False)
        self.act(1,'tradePost',asset=ids[0])
        before=self.me()
        with patch.object(store,'add_card',side_effect=RuntimeError('testing transaction rollback')):
            with self.assertRaises(RuntimeError):self.act(1,'recycle',tier='pro',assets=ids)
        self.assertEqual(self.me()['inventory'],before['inventory'])
        pack=self.act(1,'recycle',tier='pro',assets=ids)
        updated=self.me()
        self.assertEqual((len(pack['cards']),updated['balance']),(3,before['balance']))
        self.assertEqual([r['card'] for r in updated['inventory'][-3:]],pack['cards'])
        self.assertFalse(updated['tradePosts'])
        self.assertTrue(any(a['id']==keeper['id'] for a in updated['inventory']))
        with self.assertRaises(store.Problem):self.act(1,'recycle',tier='pro',assets=ids)

    def test_protected_sets_master_and_no_card_changes(self):
        cards=set(self.league.cards)
        with self.assertRaises(store.Problem):self.act(1,'claimMaster')
        for entry in sets_sevens.catalog(self.league):
            assets=[self.asset(1,k)['id'] for k in entry['required']]
            if entry['id']=='primetime':
                self.assertIn('I:qwack',entry['required'])
                self.assertIn('I:sean706',entry['required'])
                self.act(1,'cardLock',asset=assets[0],locked=True)
                with self.assertRaises(store.Problem):self.act(1,'redeemSet',id=entry['id'],assets=assets)
                self.act(1,'cardLock',asset=assets[0],locked=False)
            self.act(1,'redeemSet',id=entry['id'],assets=assets)
        before=self.me()
        reward=self.act(1,'claimMaster')
        self.assertEqual(reward['cards'],['legend:yac'])
        self.assertEqual(set(self.league.cards),cards)
        self.assertEqual(self.me()['balance'],before['balance']+5000)
        self.assertIn('plate:collector',self.me()['items'])
        with self.assertRaises(store.Problem):self.act(1,'claimMaster')
        with self.assertRaises(store.Problem):self.act(2,'claimMaster')

    def test_sealed_and_invalid_values(self):
        with patch.object(competition,'sealed',side_effect=lambda x:x in competition.WINTER):
            for key in (competition.WINTER[0],[],{},None,'not:a:card'):
                with self.assertRaises(store.Problem):self.act(1,'wish',card=key,add=True)
                with self.assertRaises(store.Problem):self.act(1,'cardHistory',card=key)
                if key is not None:
                    with self.assertRaises(store.Problem):self.act(1,'tradePost',asset=self.a['id'],wanted=key)
