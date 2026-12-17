"""Clubhouse access, invitations, permanent copy history and server-side awards."""
import json
import unittest
from datetime import date
from aiohttp import web
from aiohttp.test_utils import TestClient, TestServer

import test_club as api
import test_competition as fixture
import club_store as store
import community
from sevens_stats import credit


class ClubhouseApi(unittest.IsolatedAsyncioTestCase):
    setUp = fixture.CompetitionTests.setUp
    call = api.ClubTest.call
    act = api.ClubTest.act
    relay = api.ClubTest.relay

    async def asyncSetUp(self):
        app=web.Application()
        app.router.add_route('*','/club/{path}',self.club.serve)
        self.client=TestClient(TestServer(app))
        await self.client.start_server()
        self.addAsyncCleanup(self.client.close)

    async def test_signed_in_only_and_mutual_presence(self):
        for path in ('community','presence'):
            await self.call(path=path, token='missing', status=401)
        await self.act('clubhouse', task='request', name='Coach0', status=400)
        await self.act('clubhouse', task='request', name='coach1')
        await self.act('clubhouse', task='accept', name='Coach1', status=400)
        self.assertEqual((await self.call(path='presence',user=1)),dict(requests=1,invites=[]))
        data=await self.call(path='community',user=1)
        self.assertEqual(data['friends'],[dict(handle='Coach0',kit=data['friends'][0]['kit'],state='received')])
        await self.act('clubhouse', user=1, task='accept', name='Coach0')
        self.assertEqual((await self.call(path='community'))['friends'][0]['online'],'Online')
        self.assertFalse((await self.call(path='community',user=2))['friends'])
        await self.act('clubhouse', task='remove', name='Coach1')
        self.assertFalse((await self.call(path='community',user=1))['friends'])

    async def test_admin_role_is_not_client_supplied(self):
        await self.act('clubhouse',user=1,task='create',title='Big game',metric='games',goal=1,
                       hours=24,coins=10,admin=True,status=403)

    async def test_direct_invite_over_https(self):
        await self.act('clubhouse',task='request',name='Coach1')
        await self.act('clubhouse',task='accept',user=1,name='Coach0')
        def request(user,**data):
            return dict(mode='seven',kind='party',community=True,sevens=fixture.BOOK['version'],
                        token=self.tokens[user],attempt=store.mint(),**data)
        host=await self.relay('link',request(0,create=True,size=1,invite='Coach1'))
        self.assertTrue(host['frame']['reserved'])
        invite=(await self.call(path='presence',user=1))['invites'][0]
        self.assertEqual(invite['code'],host['frame']['code'])
        await self.relay('link',request(2,code=invite['code'],side=1),403)
        guest=await self.relay('link',request(1,code=invite['code'],side=1))
        self.assertEqual(guest['frame']['seat'],[1,0])
        self.assertFalse((await self.call(path='presence',user=1))['invites'])


class ClubhouseTests(unittest.TestCase):
    setUp=fixture.CompetitionTests.setUp
    play=fixture.CompetitionTests.play
    complete=fixture.CompetitionTests.complete
    profile=fixture.CompetitionTests.profile

    def read(self,user=0):
        with self.store.transaction() as db:
            return community.status(db,store.member(db,self.tokens[user]),self.club)

    def change(self,task,user=0,**data):
        with self.store.transaction() as db:
            return community.action(db,store.member(db,self.tokens[user]),dict(task=task,**data),self.club)

    def invite(self):
        self.change('request',name='Coach1')
        self.change('accept',1,name='Coach0')
        return self.play('party',create=True,size=1,invite='coach1')

    def test_private_invite_cannot_be_bypassed(self):
        with self.assertRaises(store.Problem):
            self.play('party',create=True,size=1,invite='Coach1')
        room=self.invite()
        self.assertFalse(self.read(2)['rooms'])
        self.assertFalse(self.read(2)['invites'])
        self.assertEqual(self.read(1)['invites'],[dict(host='Coach0',code=room.code)])
        self.assertEqual(self.read(1)['friends'][0]['online'],'Playing')
        for override in ({},{'create':1}):
            with self.assertRaises(store.Problem):
                self.play('party',2,code=room.code,side=1,**override)
        room.action(self.arena,1,dict(op='searchParty'))
        self.assertFalse(room.queued)
        self.assertIs(self.play('party',1,code=room.code,side=1),room)
        self.assertFalse(self.read(1)['invites'])

    def test_decline(self):
        room=self.invite()
        with self.assertRaises(store.Problem):self.change('decline',2,code=room.code)
        self.change('decline',1,code=room.code)
        self.assertTrue(room.wait(1)['declined'])
        self.assertFalse(self.read(1)['invites'])
        with self.assertRaises(store.Problem):self.play('party',1,code=room.code,side=1)

    def test_public_watch_code_and_private_card_history(self):
        room=self.play('party',create=True,public=True,size=1)
        data=self.read(1)['rooms'][0]
        self.assertEqual(data['counts'],[1,0])
        self.assertNotEqual(data['code'],data['watch'])
        self.play('party',1,code=data['code'],side=1)
        room.action(self.arena,1,dict(op='launch'))
        live=self.read(2)['rooms'][0]
        self.assertTrue(live['live'])
        self.assertFalse(live['code'])
        self.play('party',2,code=live['watch'],watch=True)
        self.assertTrue(room.view(3)['party']['watch'])
        room.seven.final=True
        room.seven.score=[7,7]
        credit(room.seven,0,1,'rec')
        self.arena.sockets.clear()
        room.finish(self.arena)
        self.assertEqual(self.read()['h2h'][0]['draws'],1)
        self.assertEqual(sum(c['stats'].get('rec',0) for c in self.read()['cards']),1)
        self.assertFalse(self.read(2)['h2h'])
        self.assertFalse(self.read(2)['cards'])
        self.assertFalse(any(t['progress'] for t in self.read()['tasks']))

    def game(self,kind='quick',**data):
        game=self.play(kind,**data)
        if not game.solo:self.assertIs(game,self.play(kind,1,**data))
        game.seven.stats[0].update(plays=12,completions=10,picks=7,sacks=3,firsts=8)
        game.seven.final=True
        return game

    def test_stats_belong_to_coach_and_exact_copy(self):
        game=self.game()
        key=game.seven.original[0][0]['id']
        uid=game.sides[0]['uid']
        asset=game.sides[0]['assetIds'][key]
        credit(game.seven,0,0,'passYds',101)
        credit(game.seven,0,0,'passYds',-1)
        credit(game.seven,0,0,'passTD',2)
        self.complete(game)
        self.assertEqual(self.read(1)['h2h'][0]['losses'],1)
        self.assertEqual(self.read()['h2h'][0]['wins'],1)
        self.assertEqual(len(self.read()['cards']),7)
        with self.store.transaction() as db:
            new=store.add_card(db,uid,key)
            db.execute('UPDATE inventory SET owner=3 WHERE id=?',(asset,))
            u=store.member(db,self.tokens[0])
            lineup=json.loads(u['lineup'])
            lineup[lineup.index(asset)]=new
            db.execute('UPDATE members SET lineup=? WHERE id=?',(json.dumps(lineup),uid))
        self.complete(self.game())
        lines={c['asset']:c for c in self.read()['cards']}
        self.assertFalse(lines[asset]['owned'])
        self.assertEqual(lines[asset]['stats'],dict(games=1,passYds=100,passTD=2))
        self.assertEqual(lines[new]['stats'],dict(games=1))
        self.assertFalse(self.read(2)['cards'])

    def test_no_free_progress(self):
        self.complete(self.game(),forfeit=1)
        self.complete(self.game(),refund=True)
        self.assertFalse(self.read()['cards'])
        self.complete(self.game(rules='sudden'))
        practice=self.game()
        practice.practice=True
        self.complete(practice)
        self.assertFalse(any(t['progress'] for t in self.read()['tasks']))
        with self.assertRaises(store.Problem):
            self.change('claim',code=self.read()['tasks'][0]['id'],progress=9999)

    def test_teammate_on_own_copy_at_kickoff(self):
        room=self.play('party',create=True,public=True,size=2)
        self.play('party',1,code=room.code,side=0)
        self.play('party',2,code=room.code,side=1)
        room.action(self.arena,2,dict(op='player',n=0))
        room.action(self.arena,1,dict(op='launch'))
        game=room.seven
        game.final=True
        credit(game,0,1,'recYds',45)
        self.arena.sockets.clear()
        room.leave(self.arena,2)
        room.finish(self.arena)
        self.assertEqual(len(self.read()['cards']),6)
        self.assertEqual(self.read(1)['cards'][0]['stats'],dict(games=1,recYds=45))
        self.assertFalse(self.read()['h2h'])

    def test_commissioner_challenge_after_publication_only(self):
        self.complete(self.game())
        self.club.server.admin_ids=['1']
        options=dict(title='Passing clinic',metric='completions',goal=10,hours=2,coins=125)
        for invalid in [dict(goal=0),dict(hours=0),dict(coins=1001),dict(metric='xp')]:
            with self.assertRaises(store.Problem):self.change('create',**{**options,**invalid})
        self.change('create',**options)
        event=next(t for t in self.read()['tasks'] if t['kind']=='Commissioner')
        self.assertEqual(event['progress'],0)
        self.complete(self.game())
        before=self.profile()['me']['balance']
        with self.assertRaises(store.Problem):self.change('claim',1,code=event['id'])
        self.change('claim',code=event['id'])
        with self.assertRaises(store.Problem):self.change('claim',code=event['id'])
        self.assertEqual(self.profile()['me']['balance'],before+125)
        self.change('close',id=int(event['id'].split(':')[1]))
        self.assertFalse(any(t['id']==event['id'] for t in self.read()['tasks']))

    def test_pass_and_calendar(self):
        for _ in range(3):self.complete(self.game())
        data=self.read()['tasks']
        daily=next(t for t in data if t['kind']=='Daily' and t['progress']>=t['goal'])
        self.change('claim',code=daily['id'])
        tiers=[t for t in data if t['kind']=='Pass']
        self.assertEqual(tiers[0]['progress'],135)
        self.change('claim',code=tiers[0]['id'])
        with self.assertRaises(store.Problem):self.change('claim',code=tiers[0]['id'])
        for _ in range(7):self.complete(self.game('solo',team='pink-kangaroos'))
        self.change('claim',code=tiers[1]['id'])
        self.assertIn('gear:shell:glacier',self.profile()['me']['items'])
        before=len(self.profile()['me']['inventory'])
        self.change('claim',code=tiers[2]['id'])
        self.assertEqual(len(self.profile()['me']['inventory']),before+3)
        self.day.return_value=date(2026,12,17)
        tomorrow=self.read()['tasks']
        self.assertFalse(any(t['progress'] for t in tomorrow if t['kind']=='Daily'))
        self.assertTrue(any(t['progress'] for t in tomorrow if t['kind']=='Weekly'))
        self.day.return_value=date(2027,2,10)
        self.assertFalse(any(t['progress'] for t in self.read()['tasks']))
        self.assertEqual(len(self.read()['prizes']),4)
        with self.assertRaises(store.Problem):self.change('claim',code=tiers[3]['id'])

    def test_campaign_and_rank_trophies(self):
        self.complete(self.game('ranked'))
        self.assertEqual(self.read()['ranks'][0]['wins'],1)
        game=self.game('season')
        game.season['results']=[[7,0]]*17
        self.complete(game)
        self.assertEqual(self.read()['prizes'][0]['label'],'GFA champion')
