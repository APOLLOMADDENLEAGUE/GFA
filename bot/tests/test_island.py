"""Live WR/DB mechanics, transport, and isolation from collection and Sevens records."""
import asyncio
from math import hypot
from pathlib import Path
import sys
import tempfile
from types import SimpleNamespace
import unittest

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'bot'))
from club import Club, load_local
import club_store as store
import island

league = load_local(ROOT)


class IslandTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.club = Club(SimpleNamespace(db_path=Path(tmp.name)/'test.db',admin_ids=[]))
        self.club.install(league,store.now())
        self.arena = self.club.arena
        self.tokens = []
        with self.club.store.transaction() as db:
            for i in range(3):
                uid,_ = store.create(db,'Island'+str(i),discord=str(i+1))
                self.tokens.append(store.session(db,uid,'discord'))

    def profile(self,i=0):
        with self.club.store.transaction() as db:
            return self.club.state(db,self.tokens[i])

    def enter(self,kind,i=0,**kwargs):
        uid = self.arena.enter(self.tokens[i] if i is not None else '',
                               dict(mode='island',kind=kind,**kwargs))
        self.arena.sockets[uid] = object()
        return self.arena.games[uid]

    def duel(self):
        game = self.enter(island.RANKED)
        self.assertIs(game,self.enter(island.RANKED,1))
        return game

    def finish(self,game,**kwargs):
        results = game.finish(self.club.store,league,**kwargs)
        for side in game.sides:
            self.arena.games.pop(side['uid'],None)
        return results

    def test_guest_practice_ten_routes_and_role_swap(self):
        before = self.profile()['island']
        with self.assertRaises(store.Problem): self.enter(island.RANKED,None)
        with self.assertRaises(store.Problem): self.enter('demo',None,look='legend:eclipse')
        with self.assertRaises(store.Problem): self.enter('demo',None,paid=True)
        game = self.enter('demo',None,attempt='A'*24)
        self.assertIs(game,self.enter('demo',None,attempt='A'*24))
        self.assertEqual(game.view(0,True)['sides'][1]['name'],'CPU')
        for _ in range(1800):
            game.input(0,dict(op='move',rep=game.rep,x=1,y=0))
            if game.ball and sum(game.ball[2:])-game.t<.21:
                game.input(0,dict(op='jump',rep=game.rep))
            game.tick(.05)
            if game.done:break
        self.assertTrue(game.done)
        self.assertEqual([r['wr'] for r in game.history],[0]*5+[1]*5)
        self.assertGreater(game.scores[0],0)
        self.assertGreater(game.scores[1],0)
        result, = self.finish(game)
        self.assertFalse(result['ranked'])
        self.assertEqual(before,self.profile()['island'])

    def test_private_room_reconnect_and_isolation(self):
        game = self.enter('private',look='I:avatard')
        code = game.view(0)['code']
        self.assertRegex(code,r'^[A-Z2-9]{6}$')
        with self.assertRaises(store.Problem): self.enter('join',1,code='BAD')
        self.assertIsNot(game,self.enter(island.RANKED,2))
        self.assertIs(game,self.enter('join',1,code=code.lower()))
        self.assertIs(game,self.enter('resume',1))
        self.assertEqual(len(game.sides),2)
        frame = game.view(1,True)
        self.assertEqual(frame['side'],1)
        self.assertNotIn('uid',frame['sides'][0])
        self.assertFalse(frame['ranked'])
        self.finish(game,forfeit=1)
        self.assertFalse(self.profile()['island']['top'])

    def test_input_limits_call_and_expiring_controls(self):
        game = self.duel()
        while game.stage=='set':game.tick(.05)
        game.input(1,dict(op='call',rep=1))
        self.assertFalse(game.call)
        game.input(0,dict(op='move',rep=1,x=1,y=1))
        self.assertAlmostEqual(hypot(*game.stick[0]),1)
        for x in [float('inf'),float('nan'),None,True,10**300]:
            game.input(0,dict(op='move',rep=1,x=x,y=1))
            self.assertEqual(game.stick[0],(0,0))
        game.input(0,dict(op='move',rep=2,x=1,y=0))
        self.assertEqual(game.stick[0],(0,0))
        game.input(0,dict(op='burst',rep=1))
        game.input(0,dict(op='call',rep=1))
        game.input(0,dict(op='move',rep=1,x=1,y=0))
        game.tick(.05)
        game.input(0,dict(op='burst',rep=1))
        self.assertEqual(game.burst[0],0)
        self.assertFalse(game.ball)
        for _ in range(19):game.tick(.05)
        self.assertIsNotNone(game.ball)
        self.assertGreater(game.ball[0],11)
        self.assertLess(hypot(*game.v[0]),.2)

    def test_timed_pick_breakup_catch_and_score(self):
        game = self.duel()
        def result(x,dbx,jumps):
            game.ball = (x,10,2,.75)
            game.p = [[x,10],[dbx,10]]
            game.jump = jumps
            game._resolve()
            return game.history[-1]['result']
        self.assertEqual(result(22,22,[-1,-1]),'Breakup')
        self.assertEqual(result(22,22,[2.55,-1]),'High point')
        self.assertEqual(result(22,22,[-1,2.55]),'Interception')
        self.assertEqual(result(22,19,[-1,-1]),'Catch')
        self.assertEqual(result(30,25,[-1,-1]),'Touchdown')
        self.assertEqual(game.scores,[4,1])

    def test_ranked_only_once_per_match_and_capped_per_pair(self):
        before = self.profile()
        for n in range(4):
            game = self.duel()
            game.winner = 0
            game.engaged = [True,True]
            results = self.finish(game)
            if not n:
                self.assertEqual([r['change']['delta'] for r in results],[16,-16])
                self.assertEqual(self.finish(game)[0]['change'],None)
        after = self.profile()
        self.assertEqual(after['island']['mine']['wins'],3)
        self.assertEqual(self.profile(1)['island']['mine']['losses'],3)
        self.assertEqual(after['island']['top'][0]['handle'],'Island0')
        for key in ['balance','inventory','lineup']:
            self.assertEqual(before['me'][key],after['me'][key])
        self.assertEqual(before['competitions']['ranked'],after['competitions']['ranked'])

    def test_online_equal_routes_end_in_rated_draw(self):
        game = self.duel()
        for _ in range(1800):
            # With no coverage and equal routes, both players get five TDs.
            game.input(game.wr,dict(op='move',rep=game.rep,x=1,y=0))
            game.input(1-game.wr,dict(op='move',rep=game.rep,x=0,y=1))
            game.tick(.05)
            if game.done:break
        self.assertTrue(game.done)
        self.assertEqual(game.scores,[10,10])
        for result in self.finish(game):
            self.assertIsNone(result['winner'])
            self.assertEqual(result['change'],dict(delta=0,rating=1000))
        self.assertEqual(self.profile()['island']['mine']['ties'],1)

    def test_no_free_win_on_disconnect_or_refund(self):
        self.finish(self.duel(),refund=True)
        self.assertEqual(self.profile()['island']['top'],[])
        game = self.duel()
        game.engaged = [True,True]
        self.finish(game,forfeit=1)
        self.assertIsNone(self.profile()['island']['mine'])
        self.assertEqual(self.profile(1)['island']['mine']['losses'],1)

    def test_transport_control_and_close(self):
        async def run():
            async def seat(i):
                return await self.arena.relay('link',dict(mode='island',token=self.tokens[i],
                    kind=island.RANKED,attempt=store.mint()))
            host = await seat(0)
            self.assertEqual(host['frame']['type'],'wait')
            guest = await seat(1)
            self.assertEqual(guest['frame']['side'],1)
            task = asyncio.create_task(self.arena.run())
            try:
                update = await self.arena.relay('frame',dict(link=host['link'],ack=host['ack']))
                self.assertEqual(update['frame']['side'],0)
                self.assertEqual(len(update['frame']['sides']),2)
            finally:
                task.cancel()
                await asyncio.gather(task,return_exceptions=True)
            await self.arena.relay('input',dict(link=guest['link'],seq=1,
                inputs=[dict(op='move',rep=1,x=0,y=1)]))
            game = next(iter(self.arena.games.values()))
            self.assertEqual(game.stick[1],(0,1))
            await self.arena.relay('input',dict(link=guest['link'],inputs=[dict(op='leave')]))
            await asyncio.gather(*self.arena.tasks)
            end = await self.arena.relay('frame',dict(link=host['link'],ack=host['ack']))
            self.assertEqual(end['frame']['winner'],0)
            self.assertFalse(self.arena.games)
        asyncio.run(run())


if __name__=='__main__':
    unittest.main()
