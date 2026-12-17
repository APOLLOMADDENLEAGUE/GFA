"""Real Club endpoint, fresh SQLite database, no external network."""
import asyncio
from datetime import date
from pathlib import Path
import sqlite3
import sys
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import patch
from uuid import uuid4

from aiohttp import web
from aiohttp.test_utils import TestClient, TestServer

ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'bot'))
from club import Club, SITE, load_local
import club_store as store
import competition
import trades

league=load_local(ROOT)


class TradeTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.club=Club(SimpleNamespace(db_path=Path(tmp.name)/'test.db',admin_ids=[],secure=False))
        self.club.install(league,store.now())
        self.store=self.club.store
        app=web.Application()
        app.router.add_route('*','/club/{path}',self.club.serve)
        self.client=TestClient(TestServer(app))
        await self.client.start_server()
        self.addAsyncCleanup(self.client.close)
        self.tokens=[]
        with self.store.transaction() as db:
            for i in range(4):
                user,_=store.create(db,'Coach_'+str(i),discord=str(i+1))
                token=store.session(db,user,'discord')
                self.tokens.append(token)
                if i<3:
                    store.lineup_action(db,store.member(db,token),
                        dict(team='pink-kangaroos',cards=['I:csn','I:lunar']),league,'starter')
        self.a=self.card(0,'legend:eclipse')
        self.b=self.card(1,'legend:shaq')
        self.c=self.card(2,'legend:chazz')
        self.deal=dict(give=[self.a],take=[self.b])

    def card(self,user,key,bound=0):
        self.assertIn(key,league.cards)
        with self.store.transaction() as db:
            return dict(id=store.add_card(db,user+1,key,bound),card=key)

    def me(self,user):
        with self.store.transaction() as db:
            return self.club.state(db,self.tokens[user])['me']

    async def act(self,user,op,status=200,**data):
        data.setdefault('nonce',uuid4().hex)
        response=await self.client.post('/club/action',json=dict(op=op,**data),
            headers={'Origin':SITE,'Authorization':'Bearer '+self.tokens[user]})
        body=await response.json()
        if status is None:return response.status
        self.assertEqual(response.status,status,body.get('error'))
        return body

    async def send(self):
        return (await self.act(0,'tradeOffer',handle='coach_1',**self.deal))['result']['id']

    async def test_lookup_exact_private_and_sealed(self):
        self.card(1,'legend:glitch',bound=1)
        self.card(1,'legend:creator',bound=2)
        self.card(1,competition.WINTER[0])
        listing=self.card(1,'legend:spot')
        await self.act(1,'list',asset=listing['id'],price=50,buyout=100,hours=1)
        with patch('competition.local_day',return_value=date(2026,12,16)):
            lookup=await self.act(0,'tradeLookup',handle='  cOACH_1 ')
            self.assertEqual(lookup['result'],dict(handle='Coach_1',cards=[self.b]))
        await self.act(3,'tradeLookup',handle='Coach_0',status=400)
        await self.act(0,'tradeLookup',handle='Coach_0',status=400)
        await self.act(0,'tradeLookup',handle='Coach_3',status=404)
        await self.act(0,'tradeLookup',handle='Coach_%',status=400)
        await self.act(0,'tradeLookup',handle='Coach',status=404)
        await self.send()
        self.assertEqual(self.me(2)['trades'],[])
        profile=await self.client.get('/club/profile?name=Coach_1')
        self.assertNotIn('trades',await profile.json())

    async def test_multi_card_swap_preserves_assets_gear_wallet_and_one_of_one(self):
        extra=self.card(0,'legend:spot')
        # Both sides can offer different copies of the same edition.
        dual=self.card(0,'legend:shaq')
        self.deal['give'] += [extra,dual]
        with self.store.transaction() as db:
            for owner,card in [(1,self.a),(2,self.b)]:
                db.execute("INSERT INTO items VALUES(?,'gear:aura:solar')",(owner,))
                db.execute("INSERT INTO equipment VALUES(?,?,'aura','solar')",(owner,card['id']))
        before=[self.me(i) for i in (0,1)]
        tid=await self.send()
        offer=self.me(1)['trades'][0]
        self.assertEqual(offer,self.me(0)['trades'][0])
        self.assertEqual((offer['from'],offer['to'],offer['status']),('Coach_0','Coach_1','pending'))
        self.assertEqual(offer['expires']-offer['created'],86400)
        nonce=uuid4().hex
        result=await self.act(1,'tradeAccept',id=tid,nonce=nonce,**self.deal)
        self.assertEqual(result['result'],dict(id=tid,status='accepted'))
        await self.act(1,'tradeAccept',id=tid,nonce=nonce,status=409,**self.deal)
        await self.act(1,'tradeAccept',id=tid,status=409,**self.deal)
        for i,expected in enumerate([[self.b],[self.a,extra,dual]]):
            me=self.me(i)
            self.assertEqual(me['trades'][0]['status'],'accepted')
            self.assertEqual(me['gear'],{})
            for k in ('balance','items','lineup','campaign','journal'):
                self.assertEqual(me[k],before[i][k])
            self.assertEqual([dict(id=c['id'],card=c['card']) for c in me['inventory'] if not c['bound']],expected)
        with self.assertRaises(sqlite3.IntegrityError):
            self.card(0,'legend:eclipse')

    async def test_strict_envelopes_and_consent(self):
        for give,take,status in [
                ([],[self.b],400),([self.a,self.a],[self.b],400),([self.a]*6,[self.b],400),
                ([self.a],[self.a],400),([self.c],[self.b],409),([self.a],[self.c],409),
                ([dict(self.a,id=True)],[self.b],400),([dict(self.a,card='legend:shaq')],[self.b],409)]:
            await self.act(0,'tradeOffer',handle='Coach_1',give=give,take=take,status=status)
        tid=await self.send()
        for i in (0,2):
            await self.act(i,'tradeAccept',id=tid,status=409,**self.deal)
            await self.act(i,'tradeDecline',id=tid,status=409)
        await self.act(1,'tradeCancel',id=tid,status=409)
        await self.act(1,'tradeAccept',id=tid,status=400)
        await self.act(1,'tradeAccept',id=tid,give=[self.a],take=[self.c],status=409)
        await self.act(1,'tradeAccept',id=tid,give=[self.b],take=[self.a],status=409)
        self.assertEqual(self.me(0)['trades'][0]['status'],'pending')

    async def test_listing_lineup_and_set_redemption_invalidate_offer(self):
        tid=await self.send()
        starter=self.me(0)['lineup']
        await self.act(0,'lineup',cards=[self.a['id']]+starter[1:])
        await self.act(0,'lineup',cards=starter)
        await self.act(1,'tradeAccept',id=tid,status=409,**self.deal)
        tid=await self.send()
        market=(await self.act(1,'list',asset=self.b['id'],price=10,buyout=100,hours=1))['market']
        await self.act(1,'cancel',id=market[0]['id'])
        await self.act(1,'tradeAccept',id=tid,status=409,**self.deal)
        tid=await self.send()
        with self.store.transaction() as db:
            db.execute('UPDATE inventory SET bound=2 WHERE id=?',(self.a['id'],))
        await self.act(1,'tradeAccept',id=tid,status=409,**self.deal)
        self.assertEqual([t['status'] for t in self.me(0)['trades']],['unavailable']*3)
        self.assertFalse((await self.act(1,'tradeLookup',handle='Coach_0'))['result']['cards'])

    async def test_offer_checks_unavailable_cards_on_both_benches(self):
        retired=self.card(1,'legend:glitch',bound=2)
        bound=self.card(0,'legend:mai',bound=1)
        winter=self.card(1,competition.WINTER[0])
        listed=self.card(1,'legend:spot')
        await self.act(1,'list',asset=listed['id'],price=50,buyout=100,hours=1)
        await self.act(0,'lineup',cards=[self.a['id']]+self.me(0)['lineup'][1:])
        spare=self.card(0,'legend:shaq')
        with patch('competition.local_day',return_value=date(2026,12,16)):
            for give,take in [(bound,self.b),(self.a,self.b),(spare,listed),(spare,retired),(spare,winter)]:
                await self.act(0,'tradeOffer',handle='Coach_1',give=[give],take=[take],status=409)
        self.assertEqual(self.me(1)['trades'],[])

    async def test_full_five_for_five_and_reordered_confirmation(self):
        self.deal['give'] += [self.card(0,'legend:chazz') for _ in range(4)]
        self.deal['take'] += [self.card(1,'legend:chazz') for _ in range(4)]
        tid=await self.send()
        await self.act(1,'tradeAccept',id=tid,give=self.deal['give'][::-1],take=self.deal['take'][::-1])
        for user,side in [(0,'take'),(1,'give')]:
            observed={c['id'] for c in self.me(user)['inventory'] if not c['bound']}
            self.assertEqual(observed,{c['id'] for c in self.deal[side]})

    async def test_concurrent_competing_accepts_transfer_once(self):
        first=await self.send()
        other=dict(give=[self.a],take=[self.c])
        second=(await self.act(0,'tradeOffer',handle='Coach_2',**other))['result']['id']
        statuses=await asyncio.gather(self.act(1,'tradeAccept',id=first,status=None,**self.deal),
                                      self.act(2,'tradeAccept',id=second,status=None,**other))
        self.assertEqual(sorted(statuses),[200,409])
        self.assertEqual(sorted(t['status'] for t in self.me(0)['trades']),['accepted','unavailable'])
        self.assertEqual(sum(c['card']=='legend:eclipse' for i in range(3) for c in self.me(i)['inventory']),1)

    async def test_failed_second_transfer_rolls_back_first(self):
        tid=await self.send()
        with self.store.transaction() as db:
            db.execute("""CREATE TRIGGER prevent_move BEFORE UPDATE OF owner ON inventory
                        WHEN OLD.owner=2 BEGIN SELECT RAISE(IGNORE); END;""")
        before=[self.me(i) for i in (0,1)]
        await self.act(1,'tradeAccept',id=tid,status=409,**self.deal)
        for i in (0,1):
            after=self.me(i)
            for k in ('trades','inventory','gear'):self.assertEqual(before[i][k],after[k])

    async def test_decline_cancel_and_offer_limits(self):
        tid=await self.send()
        await self.act(0,'tradeOffer',handle='Coach_1',status=409,**self.deal)
        await self.act(1,'tradeDecline',id=tid)
        await self.act(1,'tradeAccept',id=tid,status=409,**self.deal)
        tid=await self.send()
        await self.act(0,'tradeCancel',id=tid)
        await self.act(1,'tradeAccept',id=tid,status=409,**self.deal)
        self.assertEqual([t['status'] for t in self.me(1)['trades']],['cancelled','declined'])
        await self.act(1,'tradeDecline',id=await self.send())
        await self.act(0,'tradeOffer',handle='Coach_1',status=429,**self.deal)

    async def test_expiry_and_restart(self):
        tid=await self.send()
        deadline=self.me(0)['trades'][0]['expires']
        with store.Store(self.store.path).transaction() as db:
            self.assertEqual(trades.inbox(db,1)[0]['id'],tid)
        with patch('club_store.now',return_value=deadline):
            await self.act(1,'tradeAccept',id=tid,status=409,**self.deal)
            self.assertEqual(self.me(0)['trades'][0]['status'],'expired')
            await self.send()

    async def test_throttle_failed_lookups(self):
        for _ in range(15):
            await self.act(0,'tradeLookup',handle='Missing',status=404)
        await self.act(0,'tradeLookup',handle='Missing',status=429)
