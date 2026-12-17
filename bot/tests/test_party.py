"""Mixed WebSocket + HTTPS checks against an isolated Club database."""
import asyncio
import copy
import unittest

import test_club as fixture
import club_store as store
from sevens import BOOK

ENTRY=dict(mode='seven',kind='party',sevens=BOOK['version'])


class PartyTest(unittest.IsolatedAsyncioTestCase):
    asyncSetUp=fixture.ClubTest.asyncSetUp
    call=fixture.ClubTest.call
    act=fixture.ClubTest.act
    join=fixture.ClubTest.join
    relay=fixture.ClubTest.relay
    start=fixture.ClubTest.start

    async def prepare(self,total):
        with self.store.transaction() as db:
            for i in range(len(self.tokens),total):
                uid,_=store.create(db,'Friend'+str(i),discord=str(i+1))
                self.tokens.append(store.session(db,uid,'discord'))
            for token in self.tokens:
                store.lineup_action(db,store.member(db,token),dict(team='pink-kangaroos',cards=['I:csn','I:lunar']),self.club.league,'starter')
        self.arena=self.club.arena

    async def link(self,n,status=200,**d):
        return await self.relay('link',dict(ENTRY,token=self.tokens[n],attempt=store.mint(),**d),status)

    async def test_fourteen_players_one_field_and_personal_controls(self):
        await self.prepare(15)
        host,lobby=await self.join(0,**ENTRY,create=True,size=7)
        self.assertNotEqual(lobby['watch'],lobby['code'])
        room=self.arena.games[1]
        for n in range(1,14):
            response=await self.link(n,code=lobby['code'],side=n//7)
            self.assertEqual(response['frame']['seat'],[n//7,n%7])
        await self.link(14,400,code=lobby['code'],side=0)
        await self.link(14,400,code=lobby['watch'],side=1)
        await self.link(14,400,code=lobby['code'],watch=True)
        spectator=await self.link(14,code=lobby['watch'],watch=True)
        self.assertFalse(spectator['frame']['code'])
        self.assertFalse(spectator['frame']['choices'])
        for uid in (2,8,15):self.arena.control(uid,{'op':'launch'})
        self.assertFalse(room.playing)
        self.arena.control(2,dict(op='player',n=0))
        self.arena.control(3,dict(op='player',n=0))
        self.assertTrue(room.view(3)['message'])
        self.arena.control(1,dict(op='launch'))
        g=room.seven
        self.assertEqual(g.cards[0][1]['id'],'I:csn')
        self.assertEqual(len(set(c['id'] for c in g.cards[0])),7)
        self.assertEqual(len(self.arena.games),15)
        for uid in range(1,15):
            frame=room.view(uid,True)
            self.assertEqual(frame['party']['seat'],(uid-1)%7)
            self.assertEqual(frame['sides'][0]['cards'],[c['id'] for c in g.cards[0]])
            self.assertNotIn('uid',frame['sides'][0])
        g.attack=0
        g.x=30
        g.huddle()
        self.arena.control(1,dict(op='play',n=4))
        for uid in (2,9,15):
            self.arena.control(uid,dict(op='play',n=3))
            self.arena.control(uid,dict(op='snap'))
        self.assertFalse(g.queued)
        self.assertEqual(g.play,4)
        self.assertTrue(room.view(2)['routes'])
        self.assertFalse(room.view(8)['routes'])
        self.assertFalse(room.view(15)['routes'])
        for k in ('play','call','meter','depth','selected'):self.assertIsNone(room.view(15)[k])
        self.arena.control(1,dict(op='snap'))
        self.arena.control(8,dict(op='ready'))
        g.tick(.05)
        self.assertEqual(g.stage,'live')
        self.arena.control(2,dict(op='callBall'))
        self.assertEqual(room.view(1)['party']['calls'],[1])
        self.assertFalse(room.view(8)['party']['calls'])
        self.assertFalse(room.view(15)['party']['calls'])
        self.arena.control(2,dict(op='throw',n=2))
        self.arena.control(15,dict(op='throw',n=2))
        self.assertIsNone(g.ball)
        for uid in (2,3,9,10,15):
            self.arena.control(uid,dict(op='move',x=0,y=1 if uid in (2,10) else -1))
            self.arena.control(uid,dict(op='dash',n=0))
        orig=copy.deepcopy([g.o,g.d])
        g.tick(.05)
        for s,row in enumerate((g.o,g.d)):
            self.assertEqual(g.charges[s][:3],[2,1,1])
            self.assertEqual(row[1][1]>orig[s][1][1],s==0)
            self.assertEqual(row[2][1]>orig[s][2][1],s==1)
        self.arena.control(1,dict(op='throw',n=1))
        self.assertEqual(g.ball[0],1)
        for uid in (1,2,3,9,15):self.arena.control(uid,dict(op='jump'))
        self.assertEqual(set(g.leaps),{(0,1),(1,1)})
        self.arena.control(15,dict(op='leave'))
        self.assertEqual(len(self.arena.games),14)
        g.score=[7,0]
        g.final=True
        await asyncio.sleep(.18)
        self.assertFalse(self.arena.games)
        with self.store.transaction() as db:
            self.assertEqual(db.execute('SELECT count(*) FROM records').fetchone()[0],0)
            self.assertEqual(db.execute('SELECT count(*) FROM pending').fetchone()[0],0)
            self.assertEqual(db.execute('SELECT count(*) FROM members WHERE balance<>1000').fetchone()[0],0)
        await host.close()

    async def test_party_reconnect_promotion_and_early_departure(self):
        await self.prepare(5)
        await self.link(0,400,create=True,size=8)
        await self.link(0,400,create=True,size=2,paid=True)
        lobby=(await self.link(0,create=True,size=2))['frame']
        code=lobby['code']
        await self.link(1,code=code,side=1)
        await self.link(2,code=code,side=0)
        room=self.arena.games[1]
        self.arena.control(3,dict(op='seat',n=4))
        self.assertEqual(room.view(3)['seat'],(0,4))
        self.arena.control(1,dict(op='launch'))
        await self.link(3,400,code=code,side=1)
        watcher=await self.link(4,code=lobby['watch'],watch=True)
        self.assertTrue(watcher['frame']['party']['watch'])
        self.assertTrue(watcher['frame']['sides'])
        g=room.seven
        g.attack=0
        g.x=40
        g.huddle()
        g.snap()
        self.arena.control(3,dict(op='move',x=1,y=0))
        self.assertIn((0,4),g.vectors)
        self.arena.detach(3,self.arena.sockets[3])
        self.assertNotIn((0,4),g.vectors)
        reconnect=await self.link(2,kind='resume')
        self.assertEqual(reconnect['frame']['party']['slot'],4)
        self.arena.detach(1,self.arena.sockets[1])
        self.arena.left[1]-=16
        await asyncio.sleep(.16)
        self.assertNotIn(1,self.arena.games)
        self.assertEqual(room.host,3)
        self.assertTrue(room.view(3)['party']['captain'])
        self.assertNotIn((0,4),room.seats)
        self.arena.control(3,dict(op='throw',n=1))
        self.assertIsNotNone(g.ball)
        # A captain controls the unoccupied target while the pass is in flight.
        self.assertEqual(room.view(3)['party']['slot'],1)
        self.arena.control(2,dict(op='leave'))
        await asyncio.sleep(.07)
        self.assertFalse(self.arena.games)

    async def test_match_two_complete_parties_preserving_seats_and_spectators(self):
        await self.prepare(7)
        home=(await self.link(0,create=True,size=2))['frame']
        away=(await self.link(2,create=True,size=2))['frame']
        self.arena.control(1,dict(op='searchParty'))
        self.assertFalse(self.arena.games[1].queued)
        await self.link(1,code=home['code'],side=0)
        await self.link(3,code=away['code'],side=0)
        await self.link(4,code=away['watch'],watch=True)
        self.arena.control(2,dict(op='seat',n=6))
        self.arena.control(1,dict(op='searchParty'))
        self.assertTrue(self.arena.games[1].queued)
        await self.link(5,400,code=home['code'],side=1)
        self.arena.control(1,dict(op='searchParty'))
        self.assertFalse(self.arena.games[1].queued)
        self.arena.control(1,dict(op='searchParty'))
        self.arena.control(3,dict(op='searchParty'))
        room=self.arena.games[1]
        self.assertTrue(room.playing)
        self.assertIs(room,self.arena.games[3])
        self.assertIs(room,self.arena.games[5])
        self.assertEqual(room.position(2),(1,6))
        self.assertEqual(room.position(4),(0,1))
        self.assertTrue(room.view(5)['party']['watch'])
        for i,team in enumerate((home,away),5):
            frame=(await self.link(i,code=team['watch'],watch=True))['frame']
            self.assertTrue(frame['party']['watch'])
            self.assertEqual(frame['party']['viewers'],i-3)
