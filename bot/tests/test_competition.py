"""Sevens rank, play-only winter rewards and venue ownership."""
import sys
import tempfile
import unittest
from datetime import date
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch
ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'bot'))
from club import Club, load_local
from sevens import BOOK
import competition as cp
import club_store as s
league=load_local(ROOT)

class CompetitionTests(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.club=Club(SimpleNamespace(db_path=Path(tmp.name)/'test.db',admin_ids=[]))
        self.club.install(league,s.now())
        self.arena=self.club.arena
        self.store=self.club.store
        self.tokens=[]
        with self.store.transaction() as db:
            for n in range(3):
                uid,_=s.create(db,'Coach'+str(n),discord=str(n+1))
                token=s.session(db,uid,'discord')
                s.lineup_action(db,s.member(db,token),dict(team='pink-kangaroos',cards=['I:csn','I:lunar']),league,'starter')
                self.tokens.append(token)
        day=patch('competition.local_day',return_value=date(2026,12,16))
        self.day=day.start()
        self.addCleanup(day.stop)

    def profile(self,user=0):
        with self.store.transaction() as db:return self.club.state(db,self.tokens[user])

    def play(self,kind='ranked',user=0,**kwargs):
        uid=self.arena.enter(self.tokens[user],dict(kind=kind,mode='seven',sevens=BOOK['version'],**kwargs))
        self.arena.sockets[uid]=object()
        return self.arena.games[uid]

    def complete(self,game,forfeit=None,refund=False):
        game.moves=[5,5]
        game.winner=0
        game.seven.score=[14,7]
        game.seven.stats[0]['td']=2
        results=game.finish(self.store,league,forfeit,refund)
        for side in game.sides:self.arena.games.pop(side['uid'],None)
        return results

    def act(self,op,**data):
        with self.store.transaction() as db:
            return self.store.action(db,s.member(db,self.tokens[0]),dict(op=op,**data),league)

    def test_rank_only_online_and_not_cards(self):
        with self.assertRaises(s.Problem):self.play(paid=True)
        before=self.profile()['me']
        a=self.play()
        self.assertIsNot(a,self.play('quick',1))
        self.assertIs(a,self.play('ranked',2))
        self.assertEqual(a.view(0)['stage'],'midfield')
        self.complete(a)
        state=self.profile()
        self.assertEqual(state['competitions']['ranked']['rating'],340)
        self.assertEqual(self.profile(2)['competitions']['ranked']['rating'],180)
        self.assertEqual(self.profile(1)['competitions']['ranked']['rating'],250)
        for k in ('lineup','inventory','campaign'):self.assertEqual(before[k],state['me'][k])
        self.assertEqual(state['competitions']['ranked']['place'],1)
        self.day.return_value=date(2027,2,8)
        self.assertEqual(self.profile()['competitions']['ranked']['rating'],250)

    def test_no_farm_or_refund_points(self):
        a=self.play()
        self.play(user=1)
        self.complete(a,refund=True)
        self.assertEqual(self.profile()['competitions']['ranked']['wins'],0)
        a=self.play()
        self.play(user=1)
        a.clock=1
        self.complete(a,forfeit=1)
        self.assertEqual(self.profile()['competitions']['ranked']['wins'],0)
        self.assertEqual(self.profile(1)['competitions']['ranked']['losses'],1)
        self.assertNotIn('gear:dance:snowball',self.profile()['me']['items'])

    def test_reward_once_and_no_store_bypass(self):
        with self.store.transaction() as db:
            for user in (1,2):db.execute('insert into standings values(1,?,2495,30,4)',(user,))
        for _ in range(2):
            a=self.play()
            self.play(user=1)
            self.complete(a)
        profile=self.profile()['me']
        self.assertTrue({'bg:rush','stadium:aurora','gear:shell:champion','plate:elite'}<=set(profile['items']))
        self.assertEqual(1,sum(i['card']=='ranked:lunar' for i in profile['inventory']))
        with self.assertRaises(s.Problem):self.act('buy',item='bg:cup')

    def test_snow_pack_gifts_and_community(self):
        self.assertEqual(self.act('advent')['coins'],50)
        with self.assertRaises(s.Problem):self.act('advent')
        self.club.install(league,s.now())
        self.assertTrue(self.profile()['competitions']['winter']['sealed'])
        self.assertFalse(self.profile()['competitions']['winter']['cards'])
        self.assertTrue(all(k not in self.club.catalog['cards'] for k in cp.WINTER))
        before=self.profile()['me']['balance']
        with self.assertRaises(s.Problem):self.act('snowpack',cost=1)
        self.assertEqual(before,self.profile()['me']['balance'])
        with self.store.transaction() as db:
            s.add_card(db,1,cp.WINTER[0])
        self.club.install(league,s.now())
        self.assertIn(cp.WINTER[0],self.club.catalog['cards'])
        self.assertNotIn(cp.WINTER[1],self.club.catalog['cards'])
        self.day.return_value=date(2026,12,25)
        self.club.install(league,s.now())
        self.assertFalse(self.profile()['competitions']['winter']['sealed'])
        self.assertTrue(all(k in self.club.catalog['cards'] for k in cp.WINTER))
        keys=self.act('snowpack',cost=1)['cards']
        self.assertIn(keys[-1],cp.WINTER)
        self.assertEqual(len(set(keys)),3)
        self.assertEqual(self.profile()['me']['balance'],600)
        with self.assertRaises(s.Problem):self.act('community')
        with self.store.transaction() as db:
            db.execute('INSERT INTO snowfall VALUES(2026,1,50,2,0,0)')
        self.act('community')
        self.assertIn('gear:shell:ice',self.profile()['me']['items'])
        self.day.return_value=date(2026,12,25)
        self.assertIn(self.act('advent')['cards'][0],cp.WINTER)
        self.day.return_value=date(2026,12,26)
        for fn in [lambda:self.play('winter'),lambda:self.act('snowpack'),lambda:self.act('advent')]:
            with self.assertRaises(s.Problem):fn()

    def test_christmas_cup(self):
        self.day.return_value=date(2026,12,25)
        for _ in range(3):
            a=self.play('winter')
            self.assertIs(a,self.play('winter',1))
            self.assertTrue(a.view(0)['weather']['snow'])
            self.assertEqual(a.view(0,True)['venue'],'valhalla')
            self.complete(a)
        state=self.profile()
        w=state['competitions']['winter']
        self.assertEqual((w['attempts'],w['cup'],w['total']),(3,3,6))
        self.assertEqual(w['board'][0]['handle'],'Coach0')
        self.assertTrue({'bg:cup','gear:dance:snowball'}<=set(state['me']['items']))
        self.assertEqual(state['competitions']['ranked']['wins'],0)

    def test_matchmaking_widens_without_another_entry(self):
        with self.store.transaction() as db:
            db.execute('insert into standings values(1,1,1300,10,3)')
        a,b=self.play(),self.play(user=1)
        self.assertIsNot(a,b)
        self.arena.expand_search(a.created+10)
        self.assertFalse(a.playing)
        self.arena.expand_search(a.created+32)
        self.assertTrue(a.playing)
        self.assertIs(self.arena.games[2],a)
        self.complete(a)

    def test_venues(self):
        with self.assertRaises(s.Problem):self.act('venue',id='void')
        self.act('venue',id='tokyo',buy=True,price=1)
        self.act('venue',id='classic')
        self.act('venue',id='tokyo',buy=True)
        profile=self.profile()['me']
        self.assertEqual((profile['balance'],profile['venue']),(400,'tokyo'))
        self.assertEqual(profile['items'].count('venue:tokyo'),1)
        with self.assertRaises(s.Problem):self.act('venue',id='gfa',buy=True)
        self.assertEqual(self.profile()['me']['venue'],'tokyo')
