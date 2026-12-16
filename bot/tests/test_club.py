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


    async def test_live_editions_and_history(self):
        import json
        from club_league import League
        season,archive,champs=[json.loads((ROOT/k).read_text()) for k in ('current-season.json','data.json','champions.json')]
        stars={k:c['edition'] for k,c in league.cards.items() if c['ovr']==99}
        self.assertEqual(stars,{'legend:shaq':'MVP','legend:mvp':'Champion',
                               'legend:mai':'Triple Crown','legend:dootmean':'All-Time'})
        self.assertFalse(any(k in stars for team in league.alltime.values() for k in team))
        me=await self.start()
        first=me['lineup'][0]
        self.assertEqual(next(a['card'] for a in me['inventory'] if a['id']==first),'I:csn')
        player=next(p for p in season['players'] if p['id']=='csn')
        player['stats']['Games Played']+=5
        updated=League(season,archive,champs)
        with self.store.transaction() as db:
            updated_card=s.get_lineup(db,s.member(db,self.tokens[0]),updated)[0]
        self.assertLess(updated_card['ovr'],league.cards['I:csn']['ovr'])
        self.assertTrue(all(updated.cards[k]==v for k,v in league.cards.items() if v['season']!='I'))

    async def test_special_packs_and_gear(self):
        me=await self.start()
        a,b=me['lineup'][:2]
        with patch.object(s.RNG,'randrange',return_value=0):
            pack=await self.act('pack')
        drawn=pack['result']['cards']
        self.assertEqual(len(set(drawn)),3)
        self.assertEqual(sum(k.startswith('legend:') for k in drawn),1)
        special=pack['me']['inventory'][-3]['id']
        await self.act('gear',slot='shell',style='royal',asset=a,status=400)
        await self.act('gear',slot='shell',style='royal',asset=a,buy=True,user=1,status=400)
        await self.act('gear',slot='shell',style='royal',asset=a,buy=True)
        result=await self.act('gear',slot='shell',style='royal',asset=b,buy=True)
        self.assertEqual(result['me']['balance'],420)
        self.assertEqual(result['me']['gear'][str(b)],{'shell':'royal'})
        await self.act('gear',slot='visor',style='ice',asset=b,buy=True)
        await self.act('gear',slot='visor',style='nova',asset=b,buy=True,status=400)
        await self.act('gear',slot='shell',style='nova',asset=b,buy=True,status=400)
        ws,frame=await self.join(0,mode='seven',kind='solo',team='fang')
        home=frame['sides'][0]
        self.assertEqual(home['gear'][home['cards'].index('I:lunar')],{'shell':'royal','visor':'ice'})
        await ws.send_json({'op':'leave'})
        await self.act('gear',slot='shell',style='royal',asset=special)
        market=(await self.act('list',asset=special,price=5,buyout=10,hours=1))['market'][0]
        buyer=(await self.act('buyout',1,id=market['id']))['me']
        self.assertNotIn(str(special),buyer['gear'])
        self.assertNotIn('gear:shell:royal',buyer['items'])
        seller=(await self.call(path='state'))['me']
        self.assertIn('gear:shell:royal',seller['items'])
        self.assertNotIn(str(special),seller['gear'])

    async def test_guest_exhibition_is_isolated(self):
        d=dict(mode='seven',kind='demo',home='pink-kangaroos',team='fang',showcase='mvp')
        ws=await self.client.ws_connect('/club/live',headers={'Origin':SITE})
        self.addAsyncCleanup(ws.close)
        await ws.send_json(d)
        f=await ws.receive_json(timeout=3)
        self.assertEqual(f['sides'][0]['cards'][0],'legend:mvp')
        self.assertIn('legend:mai',f['sides'][0]['cards'])
        self.assertEqual(f['fee'],0)
        self.assertEqual(f['time'],45)
        self.assertFalse(f['sides'][0]['away'])
        room=next(iter(self.club.arena.games.values()))
        room.seven.score=[28,0]
        room.seven.final=True
        final=await ws.receive_json(timeout=3)
        self.assertEqual(final['earned'],0)
        self.assertEqual(final['title'],'Victory')
        with self.store.transaction() as db:
            self.assertFalse(s.one(db,'SELECT 1 FROM pending'))
            self.assertFalse(s.one(db,'SELECT 1 FROM records'))
        with self.assertRaises(s.Problem):self.club.arena.enter('',dict(d,paid=True))

    def simulation(self):
        return Seven([dict(players=[league.cards[k] for k in league.alltime[t]]) for t in ['fang','ghost']],True)

    async def test_play_design_control_and_pause(self):
        g=self.simulation()
        g.input(0,'form',1)
        g.input(0,'play',2)
        g.input(0,'route',1,{'points':[[3,3],[12,6],[21,48]]})
        self.assertEqual(g.view(0)['routes'][0],[[28,3],[37,6],[46,48]])
        self.assertEqual(g.view(1)['routes'],[])
        self.assertIsNone(g.view(1)['play'])
        g.input(1,'route',1,{'points':[[17,24]]})
        self.assertEqual(g.paths[0][0],[28,3])
        g.input(0,'snap')
        g.tick(.05)
        g.input(0,'pause',1)
        g.tick(.25)
        self.assertEqual(g.t,0)
        g.input(0,'pause',0)
        g.input(1,'select',3)
        g.input(1,'move',0,{'x':0,'y':1})
        y=g.d[3][1]
        g.solo=False
        g.tick(.05)
        self.assertGreater(g.d[3][1],y)
        g.input(1,'switch')
        self.assertNotEqual(g.selected,3)
        g.input(1,'dive')
        self.assertGreater(g.dive,0)
        g.input(0,'aim',0,dict(x=33,y=9))
        self.assertAlmostEqual(g.ball[3][0],33)
        self.assertAlmostEqual(g.ball[3][1],9)
        self.assertEqual(g.stats[0]['attempts'],1)
        g.input(0,'throw',1)
        self.assertEqual(g.stats[0]['attempts'],1)

    async def test_pass_first_down_halftime_and_clock(self):
        g=self.simulation()
        g.snap()
        g.d=[[95,20] for _ in range(7)]
        g.input(0,'throw',1)
        for _ in range(32):g.tick(.05)
        self.assertEqual(g.runner,1)
        self.assertFalse(g.scramble)
        g.end('Tackle',40);g.tick(2)
        self.assertEqual((g.down,g.line,g.x),(1,50,40))
        self.assertEqual(g.stats[0]['passYds'],15)
        self.assertEqual(g.stats[0]['rushYds'],0)
        g.q=2;g.time=1
        g.snap();g.end('Score',100);g.tick(2)
        self.assertEqual(g.score,[7,0])
        self.assertEqual((g.q,g.attack,g.down,g.x),(3,1,1,25))
        g.q=4;g.time=1
        g.x=75;g.kick('kick',0);g.tick(2)
        self.assertTrue(g.final)
        self.assertEqual(g.score,[7,3])

    async def test_fourth_and_turnover(self):
        g=self.simulation()
        g.down=4
        g.end('Incomplete')
        g.tick(2)
        self.assertEqual((g.x,g.attack,g.down,g.line),(75,1,1,85))
        g.end('Sack',0);g.tick(2)
        self.assertEqual(g.score,[2,0])
        self.assertEqual(g.attack,0)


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
