"""Two-seat Sevens circuit tests with isolated Club accounts and real matches."""
import sys
import tempfile
import time
import unittest
from datetime import datetime
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'bot'))
from club import Club, load_local
from sevens import BOOK
import circuit
import club_store as s

league=load_local(ROOT)


class CircuitTests(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.club=Club(SimpleNamespace(db_path=Path(tmp.name)/'circuit.db',admin_ids=[]))
        self.club.install(league,s.now())
        self.store=self.club.store
        self.arena=self.club.arena
        self.tokens={}
        with self.store.transaction() as db:
            for i in range(1,17):
                uid,_=s.create(db,'Coach'+str(i),discord=str(i))
                self.tokens[uid]=s.session(db,uid,'discord')
                s.lineup_action(db,s.member(db,self.tokens[uid]),dict(team='pink-kangaroos',
                                cards=['I:csn','I:lunar']),league,'starter')
        clock=patch('circuit.now',return_value=int(datetime(2026,12,18,12,tzinfo=circuit.EAST).timestamp()))
        self.now=clock.start()
        self.addCleanup(clock.stop)

    def profile(self,uid=1):
        with self.store.transaction() as db:return self.club.state(db,self.tokens[uid])

    def state(self,uid=1):
        return self.profile(uid)['competitions']['circuit']

    def act(self,user,task,**kwargs):
        with self.store.transaction() as db:
            return self.store.action(db,s.member(db,self.tokens[user]),dict(op='circuit',task=task,**kwargs),league)

    def enter(self,user,event,**kwargs):
        uid=self.arena.enter(self.tokens[user],dict(mode='seven',sevens=BOOK['version'],kind='circuit',
                                                  event=event,**kwargs))
        self.arena.sockets[uid]=object()
        return self.arena.games[uid]

    def finish(self,match,winner=0,forfeit=None,refund=False,seconds=70):
        self.assertTrue(match.playing)
        match.clock=seconds
        match.moves=[15,15]
        match.seven.score=[7,7] if winner is None else [14,7] if winner==0 else [7,14]
        match.winner=winner
        out=match.finish(self.store,league,forfeit,refund)
        for side in match.sides:
            self.arena.games.pop(side['uid'],None)
        return out

    def test_weekend_only_and_pair_limit(self):
        self.now.return_value+=3*86400
        self.assertFalse(self.state()['weekend']['active'])
        with self.assertRaises(s.Problem):self.enter(1,'weekend')
        self.now.return_value-=3*86400
        for _ in range(3):
            a=self.enter(1,'weekend')
            self.assertIs(a,self.enter(2,'weekend'))
            self.finish(a)
        self.assertIsNot(self.enter(2,'weekend'),self.enter(1,'weekend'))
        self.assertEqual(self.state()['weekend']['board'][0]['wins'],3)

    def test_weekend_full_run_pays_each_tier_once(self):
        for i in range(15):
            game=self.enter(1,'weekend')
            self.assertIs(game,self.enter(2+i//3,'weekend'))
            self.finish(game)
        with self.assertRaises(s.Problem):self.enter(1,'weekend')
        profile=self.profile()
        self.assertEqual(profile['competitions']['circuit']['weekend']['wins'],15)
        credits=[j['amount'] for j in profile['me']['journal'] if j['reason'].startswith('Weekend League')]
        self.assertEqual(sorted(credits),[t[2] for t in circuit.TIERS])
        self.now.return_value+=7*86400
        self.assertEqual(self.state()['weekend']['wins'],0)

    def test_weekend_no_quit_farming(self):
        game=self.enter(1,'weekend')
        self.enter(2,'weekend')
        self.finish(game,forfeit=1,seconds=2)
        self.assertEqual(self.state()['weekend']['games'],0)
        self.assertEqual(self.state(2)['weekend']['games'],1)
        game=self.enter(1,'weekend')
        self.enter(2,'weekend')
        self.finish(game,refund=True)
        self.assertEqual(self.state()['weekend']['games'],0)

    def test_wager_must_be_mutual_and_never_debits_in_search(self):
        for data in [dict(stake=25),dict(acceptStake=True,stake=15),dict(acceptStake=True,stake=25.0),
                     dict(acceptStake=True,stake=25,target='Coach1'),dict(acceptStake=True,stake=25,paid=True)]:
            with self.assertRaises(s.Problem):self.enter(1,'wager',**data)
        a=self.enter(1,'wager',acceptStake=True,stake=50,target='coach2')
        self.assertIsNot(a,self.enter(3,'wager',acceptStake=True,stake=50,target='Coach1'))
        self.assertIsNot(a,self.enter(4,'wager',acceptStake=True,stake=50))
        self.assertFalse(a.playing)
        self.assertEqual(self.profile()['me']['balance'],s.START)
        self.assertIs(a,self.enter(2,'wager',acceptStake=True,stake=50,target='Coach1'))
        self.assertEqual(self.profile()['me']['balance'],s.START-50)
        self.assertEqual(self.state()['remaining'],circuit.LIMIT-50)
        self.assertEqual(self.finish(a,forfeit=1)[0]['earned'],100)
        self.assertEqual(self.profile()['me']['balance'],s.START+50)
        self.assertEqual(self.profile(2)['me']['balance'],s.START-50)
        with self.assertRaises(s.Problem):a.finish(self.store,league)
        self.assertEqual(self.profile()['me']['balance'],s.START+50)

    def test_wager_daily_limit_draw_and_interruptions(self):
        for stake,outcome in [(100,'draw'),(100,'refund'),(100,'win'),(100,'win'),(50,'win')]:
            a=self.enter(1,'wager',acceptStake=True,stake=stake)
            self.assertIs(a,self.enter(2,'wager',acceptStake=True,stake=stake))
            self.finish(a,winner=None if outcome=='draw' else 0,refund=outcome=='refund')
        self.assertEqual(self.state()['remaining'],0)
        self.assertEqual(self.profile()['me']['balance'],s.START+250)
        with self.assertRaises(s.Problem):self.enter(1,'wager',acceptStake=True,stake=10)
        self.now.return_value+=86400
        self.assertEqual(self.state()['remaining'],250)

    def test_wager_restart_and_atomic_start(self):
        a=self.enter(1,'wager',acceptStake=True,stake=100)
        with patch.object(a,'start',side_effect=RuntimeError('test failure')):
            with self.assertRaises(RuntimeError):self.enter(2,'wager',acceptStake=True,stake=100)
        self.assertEqual(len(a.sides),1)
        self.assertFalse(a.playing)
        self.assertEqual(self.profile()['me']['balance'],s.START)
        self.assertIs(a,self.enter(2,'wager',acceptStake=True,stake=100))
        s.Store(self.store.path)
        self.assertEqual(self.profile()['me']['balance'],s.START)
        self.assertEqual(self.profile(2)['me']['balance'],s.START)
        self.assertEqual(self.state()['remaining'],circuit.LIMIT)

    def test_cap_is_separate_and_uses_only_owned_cards(self):
        before=self.profile()['me']
        for options in (dict(paid=True),dict(stake=25),dict(rules='redzone'),dict(capLineup=None),
                        dict(capLineup=self.profile(2)['me']['lineup'])):
            with self.assertRaises(s.Problem):self.enter(1,'cap',**options)
        with self.store.transaction() as db:
            keys=[k for k,c in league.cards.items() if c['role']=='QB' and c['ovr']>85][:7]
            ids=[s.add_card(db,1,k,1) for k in keys]
        self.assertEqual(len(ids),7)
        with self.assertRaisesRegex(s.Problem,'exceed'):self.enter(1,'cap',capLineup=ids)
        a=self.enter(1,'cap',capLineup=before['lineup'][::-1])
        self.assertIs(a,self.enter(2,'cap'))
        self.finish(a)
        self.assertEqual(before['lineup'],self.profile()['me']['lineup'])

    def draft(self,uid):
        self.act(uid,'draft')
        for position in circuit.POSITIONS:
            with self.store.transaction() as db:run=circuit.draft(db,uid)
            self.assertEqual(len(set(run['offers'])),3)
            self.assertTrue(all(league.cards[k]['role']==position for k in run['offers']))
            self.act(uid,'pick',card=run['offers'][0],code=run['code'])
        return run['code']

    def test_draft_loans_and_champion(self):
        before=self.profile()['me']
        with self.assertRaises(s.Problem):self.enter(1,'draft',code='forged')
        key=self.draft(1)
        with self.assertRaises(s.Problem):self.act(1,'draft')
        with self.assertRaises(s.Problem):self.act(1,'pick',code=key,card='I:csn')
        for user in range(2,5):
            rival=self.draft(user)
            a=self.enter(1,'draft',code=key)
            self.assertIs(a,self.enter(user,'draft',code=rival))
            self.assertEqual(a.sides[0]['assetIds'],{})
            self.assertEqual(a.view(0,True)['sides'][0]['cards'],self.state()['draft']['picks'])
            self.finish(a)
            self.assertEqual(self.state(user)['draft']['outcome'],'Eliminated')
        self.assertEqual(self.state()['draft']['outcome'],'Champion')
        self.assertEqual(before['inventory'],self.profile()['me']['inventory'])
        self.assertEqual(before['lineup'],self.profile()['me']['lineup'])
        self.act(1,'draft')
        self.assertNotEqual(key,self.state()['draft']['code'])

    def test_hill_defense_fifo_and_expiry(self):
        a=self.enter(1,'hill')
        self.enter(2,'hill')
        c=self.enter(3,'hill')
        circuit.pump(self.arena,time.monotonic())
        self.assertTrue(a.playing)
        self.assertFalse(c.playing)
        self.assertEqual(self.state()['hill']['battle']['names'],['Coach1','Coach2'])
        self.finish(a)
        self.assertEqual(self.state()['hill']['holder'],1)
        self.enter(4,'hill')
        circuit.pump(self.arena,time.monotonic())
        self.assertFalse(c.playing)
        b=self.enter(1,'hill')
        circuit.pump(self.arena,time.monotonic())
        self.assertIs(self.arena.games[3],b)
        self.finish(b)
        self.assertEqual(self.state()['hill']['streak'],2)
        self.enter(5,'hill')
        self.now.return_value+=circuit.CROWN_WINDOW+1
        circuit.pump(self.arena,time.monotonic())
        self.assertIs(self.arena.games[4],self.arena.games[5])
        self.finish(self.arena.games[4])
        self.assertEqual(self.state()['hill']['holder'],4)

    def bracket(self,size):
        code=self.act(1,'host',size=size)['code']
        for uid in range(2,size+1):self.act(uid,'enter',code=code)
        return code

    def test_live_bracket_score_order_and_champion(self):
        code=self.bracket(8)
        with self.assertRaises(s.Problem):self.act(2,'withdraw',code=code)
        with self.assertRaises(s.Problem):self.enter(9,'cup',code=code,slot=4)
        for slot in [4,5,6,7,2,3,1]:
            a,b=self.state()['cup']['bracket']['games'][str(slot)]['players']
            game=self.enter(b,'cup',code=code,slot=slot)
            self.assertIs(game,self.enter(a,'cup',code=code,slot=slot))
            game.seven.score=[14,7]
            self.assertEqual(self.state()['cup']['bracket']['games'][str(slot)]['live'],[7,14])
            self.finish(game)
        self.assertEqual(self.state()['cup']['state'],'done')
        with self.store.transaction() as db:
            prize=s.one(db,'SELECT label FROM coach_prizes WHERE owner=?',b)
            self.assertEqual(prize[0],'Tournament champion')

    def test_tournament_walkover_bye_and_no_shows(self):
        code=self.bracket(16)
        first=self.state()['cup']['bracket']['games']['8']['players'][0]
        game=self.enter(first,'cup',code=code,slot=8)
        game.created-=160
        with patch.object(self.arena,'close') as close:
            circuit.expire_rounds(self.arena,[game])
            close.assert_called_once_with(game)
        self.assertEqual(self.state()['cup']['bracket']['games']['8']['winner'],first)
        self.now.return_value+=circuit.CHECK_IN+1
        circuit.expire_rounds(self.arena,[])
        final=self.state()['cup']
        self.assertEqual(final['state'],'done')
        self.assertEqual(final['bracket']['games']['1']['winner'],first)
        with self.store.transaction() as db:
            self.assertFalse(s.one(db,'SELECT * FROM coach_prizes WHERE owner=?',first))

    def test_tournament_replay_and_restart(self):
        code=self.bracket(8)
        a,b=self.state()['cup']['bracket']['games']['4']['players']
        for mode in ('draw','refund','restart'):
            game=self.enter(a,'cup',code=code,slot=4)
            self.enter(b,'cup',code=code,slot=4)
            self.now.return_value+=circuit.CHECK_IN+1
            circuit.expire_rounds(self.arena,[game])
            if mode=='restart':
                self.arena.games.clear()
                s.Store(self.store.path)
                circuit.expire_rounds(self.arena,[])
            else:self.finish(game,winner=None,refund=mode=='refund')
            g=self.state()['cup']['bracket']['games']['4']
            self.assertNotIn('winner',g)
            self.assertGreater(g['due'],circuit.now())

    def test_signup_withdraw_cancel_and_expiry(self):
        code=self.act(1,'host',size=8)['code']
        self.act(2,'enter',code=code)
        self.assertEqual(self.state()['cups'][0]['seats'],2)
        with self.assertRaises(s.Problem):self.act(2,'host',size=16)
        self.act(2,'withdraw',code=code)
        self.assertEqual(self.state()['cups'][0]['seats'],1)
        self.act(1,'withdraw',code=code)
        self.assertIsNone(self.state()['cup'])
        code=self.act(1,'host',size=8)['code']
        self.now.return_value+=circuit.SIGN_UP+1
        circuit.expire_rounds(self.arena,[])
        with self.assertRaises(s.Problem):self.act(2,'enter',code=code)

    def test_only_named_rival_can_accept_an_active_invitation(self):
        a=self.enter(1,'wager',acceptStake=True,stake=25,target='Coach2')
        self.assertFalse(self.state(3)['challenges'])
        self.assertEqual(self.state(2)['waiting']['wager'],0)
        challenge=self.state(2)['challenges'][0]
        self.assertEqual(challenge['handle'],'Coach1')
        invitation=dict(acceptStake=True,stake=25,target='Coach1',invite=challenge['invite'])
        with self.assertRaises(s.Problem):self.enter(3,'wager',**invitation)
        self.arena.games.pop(1)
        with self.assertRaises(s.Problem):self.enter(2,'wager',**invitation)
        a=self.enter(1,'wager',acceptStake=True,stake=25,target='Coach2')
        with self.assertRaises(s.Problem):self.enter(2,'wager',**invitation)
        invitation['invite']=self.state(2)['challenges'][0]['invite']
        self.assertIs(a,self.enter(2,'wager',**invitation))
        self.assertFalse(self.state(2)['challenges'])

    def test_waiting_opponents_reconnect_without_third_player(self):
        a=self.enter(1,'cap')
        self.arena.sockets.pop(1)
        b=self.enter(2,'cap')
        self.assertIsNot(a,b)
        self.arena.sockets[1]=object()
        circuit.pump_searches(self.arena,time.monotonic(),[a,b])
        self.assertTrue(a.playing)
        self.assertIs(a,self.arena.games[2])
        self.finish(a)

    def test_stale_funds_end_only_the_unfunded_search(self):
        a=self.enter(1,'wager',acceptStake=True,stake=25)
        with self.store.transaction() as db:s.move(db,1,-s.START,'Spent elsewhere')
        b=self.enter(2,'wager',acceptStake=True,stake=25)
        self.assertFalse(b.playing)
        with patch.object(self.arena,'close') as close:
            circuit.pump_searches(self.arena,time.monotonic(),[a,b])
            close.assert_called_once_with(a)
        self.assertEqual(self.profile(2)['me']['balance'],s.START)
        self.assertIs(b,self.enter(3,'wager',acceptStake=True,stake=25))

    def test_defender_keeps_place_after_waiting(self):
        a=self.enter(1,'hill')
        self.enter(2,'hill')
        circuit.pump(self.arena,time.monotonic())
        self.finish(a)
        b=self.enter(1,'hill')
        self.now.return_value+=circuit.CROWN_WINDOW+10
        self.assertTrue(self.state()['hill']['queued'])
        self.enter(2,'hill')
        circuit.pump(self.arena,time.monotonic())
        self.finish(b)
        self.assertEqual(self.state()['hill']['streak'],2)
