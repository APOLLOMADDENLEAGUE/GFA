import asyncio
from copy import deepcopy
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch
from urllib.parse import urlsplit, parse_qs
import aiohttp
from aiohttp.test_utils import TestClient, TestServer
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from test_tournament import FakeDiscordHTTP
from club import load_local,SITE
from club_games import Seven,Match,advance
from tournament import TournamentServer
import club_store as s

ROOT=Path(__file__).resolve().parents[2]
league=load_local(ROOT)
FUTURE=league.future_lock-3600


class ClubTest(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.server=TournamentServer(None,1,database=Path(tmp.name)/'gfa.db',public_origin='https://example.test',secure=False)
        self.server.initialize_database()
        self.server.client=FakeDiscordHTTP()
        self.server.client.scope='identify'
        self.client=TestClient(TestServer(self.server.make_app()),cookie_jar=aiohttp.CookieJar(unsafe=True))
        self.club=self.server.club
        self.club.install(league,s.now())
        self.store=self.club.store
        await self.client.start_server()
        self.addAsyncCleanup(self.client.close)
        self.tokens=[]
        with self.store.transaction() as db:
            for i in range(3):
                uid,_=s.create(db,'Tester'+str(i),discord=str(i+1))
                self.tokens.append(s.session(db,uid,'discord'))

    async def call(self,d=None,user=0,path='action',status=200,token=None):
        h={'Origin':SITE,'Authorization':'Bearer '+(token or self.tokens[user])}
        r=await (self.client.get('/club/'+path,headers=h) if d is None else self.client.post('/club/'+path,json=d,headers=h))
        self.assertEqual(r.headers.get('Access-Control-Allow-Origin'),SITE)
        result=await r.json()
        self.assertEqual(r.status,status,result.get('error'))
        return result

    async def act(self,op,user=0,status=200,**d):
        d.setdefault('nonce',s.secrets.token_hex(16))
        return await self.call(dict(op=op,**d),user,status=status)

    async def start(self,user=0):
        return (await self.act('starter',user,team='pink-kangaroos',cards=['I:csn','I:lunar']))['me']

    async def test_accounts(self):
        email='example@example.test'
        password=s.mint()
        d=dict(email=email,handle='MyCoach',password=password)
        reg=await self.call(dict(op='signup',**d),path='auth')
        await self.call(dict(op='signup',**d),path='auth',status=409)
        self.assertEqual((await self.call(dict(op='login',**d),path='auth')).keys(),reg.keys())
        await self.call(dict(op='recover',key=reg['recovery'],**d),path='auth')
        await self.call(dict(op='recover',key=reg['recovery'],**d),path='auth',status=403)
        await self.call(path='state',token=reg['token'],status=401)
        r=await self.client.get('/club/state',headers={'Origin':'https://other.example'})
        self.assertEqual(r.status,403)
        profile=await self.call(path='profile?name=MyCoach')
        self.assertFalse(set(profile)&{'email','password','discord','balance','tickets','recovery'})
        await self.act('control',status=403,event='future:Bowl',deadline=0)

    async def test_discord_pkce(self):
        verifier=s.mint()
        start=await self.client.get('/club/discord?challenge='+s.hashed(verifier),allow_redirects=False)
        qs=parse_qs(urlsplit(start.headers['Location']).query)
        self.assertEqual(qs['scope'],['identify'])
        response=await self.client.get('/auth/discord/callback?code=example&state='+qs['state'][0],allow_redirects=False)
        self.assertEqual(response.status,302)
        dest=response.headers['Location']
        self.assertTrue(dest.startswith(SITE+'/club/#discord='))
        data={'op':'discord','code':dest.split('=')[-1],'verifier':verifier}
        await self.call(dict(data,verifier='wrong'),path='auth',status=403)
        self.assertTrue((await self.call(data,path='auth'))['choose'])
        await self.call(dict(data,handle='AnotherCoach'),path='auth')
        await self.call(data,path='auth',status=403)
        self.assertFalse(self.server.client.joins)

    async def test_starter_and_market(self):
        me=await self.start()
        self.assertEqual(len(me['inventory']),7)
        self.assertEqual(sorted(c['card'] for c in me['inventory'] if league.cards[c['card']]['ovr']>68),['I:csn','I:lunar'])
        self.assertIn('kit:pink-kangaroos',me['items'])
        await self.act('starter',status=409)
        await self.act('list',asset=me['lineup'][0],price=10,buyout=200,hours=1,status=400)
        pack=await self.act('pack',nonce='ab'*16)
        await self.act('pack',nonce='ab'*16,status=409)
        self.assertEqual(pack['me']['balance'],750)
        item=pack['me']['inventory'][-1]['id']
        market=(await self.act('list',asset=item,price=5,buyout=140,hours=1))['market'][0]
        self.assertEqual((await self.act('bid',1,id=market['id'],amount=80))['me']['balance'],920)
        await self.act('cancel',id=market['id'],status=400)
        self.assertEqual((await self.act('buyout',2,id=market['id']))['me']['balance'],860)
        await self.act('buyout',1,id=market['id'],status=409)
        self.assertEqual((await self.call(path='state',user=1))['me']['balance'],1000)
        self.assertEqual((await self.call(path='state'))['me']['balance'],890)
        self.assertEqual((await self.call(path='state',user=2))['me']['inventory'][0]['id'],item)

    async def test_locks_and_settlement(self):
        self.club.league=deepcopy(league)
        l=self.club.league
        g,h=l.board[-2:]
        first=g['markets'][0][0]
        second=h['markets'][1][1]
        with self.store.transaction() as db:
            for z in (g,h):
                s.control(db,1,l,{'event':z['id'],'deadline':s.now()+500})
        await self.act('ticket',stake=80,legs=[first,second])
        await self.act('ticket',stake=70,legs=[dict(first,odds=11)],status=409)
        await self.act('pick',team=g['home'],event=g['id'])
        await self.act('ticket',stake=80,legs=[first,first],status=400)
        with self.store.transaction() as db:
            s.control(db,1,l,dict(event=g['id'],deadline=0))
        await self.act('ticket',stake=30,legs=[first],status=409)
        l.games[g['id']].update(status='final',homeScore=27,awayScore=13)
        l.games[h['id']].update(status='final',statsStatus='void')
        with self.store.transaction() as db:
            s.grade(db,l);s.grade(db,l)
        me=(await self.call(path='state'))['me']
        self.assertEqual(me['balance'],935+int(80*first['odds']+.5))
        self.assertEqual(me['tickets'][0]['status'],'won')
        self.assertEqual(l.result(g['props'][0]['choices'][0],{}),'void')

    async def test_awards(self):
        event='future:MVP'
        leg=league.futures['MVP'][0]
        self.server.admin_ids.add('1')
        await self.act('control',event=event,deadline=s.now()+200)
        await self.act('ticket',stake=10,legs=[leg])
        await self.act('control',event=event,confirm=event,result=leg['side'])
        await self.act('ticket',stake=10,legs=[leg],status=409)
        me=(await self.call(path='state'))['me']
        self.assertEqual(me['balance'],990+int(10*leg['odds']+.5))

    async def join(self,user,**d):
        ws=await self.client.ws_connect('/club/live',headers={'Origin':SITE})
        self.addAsyncCleanup(ws.close)
        await ws.send_json(dict(token=self.tokens[user],**d))
        return ws,await ws.receive_json(timeout=3)

    async def test_room_race(self):
        a,wait=await self.join(0,mode='dash',kind='private',paid=True)
        self.assertEqual(wait['type'],'wait')
        b,frame=await self.join(1,mode='dash',kind='join',code=wait['code'],paid=True)
        self.assertEqual(frame['type'],'game')
        match=self.club.arena.games[1]
        self.assertEqual(match,self.club.arena.games[2])
        await a.send_json(dict(op='type',key=match.text[0],at=0))
        await asyncio.sleep(.1)
        self.assertEqual(match.progress,[0,0])
        match.started-=3
        for i,key in enumerate(match.text):
            match.started-=.12
            match.input(0,dict(op='type',key=key,at=i))
        await asyncio.sleep(.16)
        self.assertEqual((await self.call(path='state'))['me']['balance'],1025)
        self.assertEqual((await self.call(user=1,path='state'))['me']['balance'],975)

    async def test_live_match(self):
        await self.start(0);await self.start(1)
        a,wait=await self.join(0,mode='seven',kind='quick')
        b,frame=await self.join(1,mode='seven',kind='quick')
        self.assertEqual(len(frame['o']),7)
        self.assertEqual(len(frame['d']),7)
        match=self.club.arena.games[1]
        with patch('club_games.R.randrange',return_value=0):
            for _ in range(6000):
                if match.done:break
                g=match.seven
                if g.stage=='huddle':match.input(g.attack,{'op':'snap'})
                if g.stage=='live' and g.t>1.5:match.input(g.attack,{'op':'throw','n':2})
                match.tick(.1)
        self.assertTrue(match.done)
        await asyncio.sleep(.15)
        self.assertNotIn(1,self.club.arena.games)

    async def test_campaign(self):
        await self.start(0)
        uid=self.club.arena.enter(self.tokens[0],dict(mode='seven',kind='season'))
        match=self.club.arena.games[uid]
        self.assertEqual(len(set(match.season['teams'])),15)
        match.winner=0
        match.seven.score=[14,7]
        match.finish(self.store,league)
        c=(await self.call(path='state'))['me']['campaign']
        for i in range(17):advance(c,True,[7,0],league)
        self.assertEqual(c['final'],'GFA champions')

    async def test_challenges(self):
        for mode in ('kick','read'):
            uid=self.club.arena.enter(self.tokens[0],dict(mode=mode,kind='solo',paid=True))
            match=self.club.arena.games[uid]
            for _ in range(5):
                match.clock=match.open_at+match.signal+.25
                match.target=match.meter()+match.wind
                match.input(0,dict(op='tap',n=match.free))
                match.started-=10
                match.tick(.1)
            self.assertTrue(match.done)
            self.assertEqual(match.winner,0)
            self.club.arena.close(match)
        self.assertEqual((await self.call(path='state'))['me']['balance'],1050)
