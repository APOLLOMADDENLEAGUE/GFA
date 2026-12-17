import asyncio
import random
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
from sevens import BOOK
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
        if op=='pack':d.setdefault('sevens',BOOK['version'])
        d.setdefault('nonce',s.secrets.token_hex(16))
        return await self.call(dict(op=op,**d),user,status=status)

    async def start(self,user=0):
        return (await self.act('starter',user,team='pink-kangaroos',cards=['I:csn','I:lunar']))['me']

    async def test_reset_by_username_preserves_club_and_rotates_code(self):
        name='DemoReceiver'
        old='old@example.test'
        new='new@example.test'
        original=s.mint()
        reg=await self.call(dict(op='signup',email=old,handle=name,password=original),path='auth')
        self.tokens.append(reg['token'])
        before=await self.start(3)
        other=await self.call(dict(op='signup',email='taken@example.test',handle='OtherTeam',password=s.mint()),path='auth')
        change=dict(op='recover',identity=name.lower(),key=reg['recovery'],newEmail=new.upper(),password=s.mint())
        for fields in (dict(key=''),dict(key=other['recovery']),dict(identity='NoSuchAccount'),
                       dict(identity='Tester0'),dict(key=None,newEmail='taken@example.test')):
            await self.call({**change,**fields},path='auth',status=403)
        await self.call(dict(change,newEmail='broken'),path='auth',status=400)
        await self.call(dict(change,newEmail='TAKEN@example.test'),path='auth',status=409)
        await self.call(path='state',token=reg['token'])
        result=await self.call(change,path='auth')
        self.assertEqual(set(result),{'recovery'})
        self.assertNotEqual(result['recovery'],reg['recovery'])
        await self.call(change,path='auth',status=403)
        await self.call(path='state',token=reg['token'],status=401)
        await self.call(path='state',token=other['token'])
        await self.call(dict(op='login',email=old,password=original),path='auth',status=403)
        await self.call(dict(op='login',email=new,password=original),path='auth',status=403)
        fresh=await self.call(dict(op='login',email=new,password=change['password']),path='auth')
        after=(await self.call(path='state',token=fresh['token']))['me']
        for k in ('id','handle','inventory','lineup','balance'):
            self.assertEqual(before[k],after[k])
        # The replacement code also works with the email, without an email change.
        another=s.mint()
        await self.call(dict(op='recover',identity=new,key=result['recovery'],password=another),path='auth')
        await self.call(dict(op='login',email=new,password=another),path='auth')

    async def test_one_code_can_only_reset_once(self):
        reg=await self.call(dict(op='signup',email='old@example.test',handle='Practice',password=s.mint()),path='auth')
        async def reset(email):
            r=await self.client.post('/club/auth',json=dict(op='recover',identity='Practice',newEmail=email,
                                      password=s.mint(),key=reg['recovery']),headers={'Origin':SITE})
            self.assertIn('no-store',r.headers['Cache-Control'])
            await r.read()
            return r.status
        statuses=await asyncio.gather(reset('one@example.test'),reset('two@example.test'))
        self.assertEqual(sorted(statuses),[200,403])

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

    async def relay(self,path,data,status=200):
        r=await self.client.post('/club/'+path,json=data,headers={'Origin':SITE})
        self.assertEqual(r.headers.get('Access-Control-Allow-Origin'),SITE)
        self.assertEqual(r.headers.get('Cache-Control'),'no-store')
        out=await r.json()
        self.assertEqual(status,r.status,out.get('error'))
        return out

    async def test_https_takeover_once_and_late_ws_no_double_entry(self):
        await self.start()
        data=dict(kind='solo',team='fang',mode='seven',sevens=BOOK['version'],attempt=s.mint(),paid=True)
        ws,first=await self.join(0,**data)
        match=self.club.arena.games[1]
        request=dict(data,token=self.tokens[0])
        reply=await self.relay('link',request)
        self.assertEqual(reply['frame']['sides'],first['sides'])
        self.assertIs(match,self.club.arena.games[1])
        self.assertEqual((await self.call(path='state'))['me']['balance'],975)
        link=reply['link']
        # A late socket for the same attempt may not take over the HTTP seat.
        late=await self.client.ws_connect('/club/live',headers={'Origin':SITE})
        self.addAsyncCleanup(late.close)
        await late.send_json(request)
        self.assertEqual((await late.receive(timeout=2)).data,4001)
        self.assertIs(self.club.arena.sockets[1],self.club.arena.links[link])
        await self.relay('input',dict(link=link,inputs=[dict(op='leave')]))
        await self.relay('link',request,409)
        self.assertEqual((await self.call(path='state'))['me']['balance'],975)
        self.assertNotIn(1,self.club.arena.games)
        await ws.close()

    async def test_https_resume_own_season_and_reject_stale_commands(self):
        await self.start()
        ws,first=await self.join(0,kind='season',mode='seven',sevens=BOOK['version'],attempt=s.mint())
        match=self.club.arena.games[1]
        match.seven.sticks=[[1,0],[0,0]]
        await ws.close()
        for _ in range(20):
            if 1 not in self.club.arena.sockets:break
            await asyncio.sleep(.01)
        self.assertEqual(match.seven.sticks[0],[0,0])
        request=dict(mode='seven',sevens=BOOK['version'],kind='resume',attempt=s.mint(),token=self.tokens[0])
        reply=await self.relay('link',request)
        self.assertEqual(reply['frame']['sides'],first['sides'])
        self.assertIs(self.club.arena.games[1],match)
        other=await self.relay('link',dict(request,attempt=s.mint()))
        await self.relay('input',dict(link=reply['link'],inputs=[dict(op='leave')]),410)
        self.assertIs(self.club.arena.games[1],match)
        self.assertNotEqual(other['link'],reply['link'])
        self.assertFalse(match.season['results'])

    async def test_https_demo_snap_and_ordered_input(self):
        await self.start()
        request=dict(kind='demo',home='mine',team='fang',mode='seven',sevens=BOOK['version'],drill='lab',
                     attempt=s.mint(),token=self.tokens[0])
        ws,first=await self.join(0,**{k:v for k,v in request.items() if k!='token'})
        await ws.close()
        reply=await self.relay('link',request)
        self.assertEqual(len(self.club.arena.games),1)
        self.assertEqual(reply['frame']['sides'],first['sides'])
        link=reply['link']
        self.assertEqual(reply['frame']['stage'],'huddle')
        game=next(iter(self.club.arena.games.values()))
        command=dict(link=link,seq=1,inputs=[dict(op='play',n=1),dict(op='snap')])
        await self.relay('input',dict(command,seq=3),400)
        await self.relay('input',command)
        await self.relay('input',command)
        self.assertEqual(game.moves[0],2)
        for _ in range(4):
            reply=await self.relay('frame',dict(link=link,ack=reply['ack']))
            if (reply['frame'] or {}).get('stage')=='live':break
        self.assertEqual(reply['frame']['stage'],'live')
        await self.relay('input',dict(link=link,seq=2,inputs=[dict(op='finish')]))
        for _ in range(4):
            reply=await self.relay('frame',dict(link=link,ack=reply['ack']))
            if (reply['frame'] or {}).get('type')=='end':break
        self.assertEqual(reply['frame']['title'],'Practice complete')
        self.assertFalse(self.club.arena.games)
        self.assertEqual((await self.call(path='state'))['me']['balance'],1000)

    async def test_https_mixed_private_room_and_expiry(self):
        await self.start()
        await self.start(1)
        request=dict(kind='private',mode='seven',sevens=BOOK['version'],token=self.tokens[0],attempt=s.mint())
        reply=await self.relay('link',request)
        self.assertEqual(reply['frame']['type'],'wait')
        ws,first=await self.join(1,kind='join',mode='seven',sevens=BOOK['version'],code=reply['frame']['code'])
        # A missed first update must not drop the other player's roster.
        await asyncio.sleep(.16)
        link=reply['link']
        snap=await self.relay('frame',dict(link=link,ack=reply['ack']))
        self.assertEqual(snap['frame']['sides'],first['sides'])
        self.assertEqual((snap['frame']['side'],first['side']),(0,1))
        arena=self.club.arena
        arena.links[link].last-=10
        await asyncio.sleep(.12)
        self.assertIn(1,arena.left)
        self.assertNotIn(link,arena.links)
        self.assertIn(2,arena.sockets)
        await self.relay('frame',dict(link=link,ack=0),410)
        await ws.close()

    async def test_https_arcade_and_restrictions(self):
        for mode in ('dash','kick','read'):
            request=dict(kind='demo',mode=mode,arcade=2,attempt=s.mint())
            reply=await self.relay('link',request)
            self.assertEqual(reply['frame']['mode'],mode)
            self.assertTrue(reply['frame']['demo'])
            self.assertIn('sides',reply['frame'])
            await self.relay('input',dict(link=reply['link'],inputs=[dict(op='leave')]))
        self.assertFalse(self.club.arena.games)
        await self.relay('link',dict(request,paid=True,attempt=s.mint()),400)
        await self.relay('link',dict(request,kind='solo',attempt=s.mint()),401)
        await self.relay('frame',dict(link=s.mint(),ack=0),410)
        for headers in ({},{'Origin':'https://other.invalid'}):
            self.assertEqual((await self.client.post('/club/link',headers=headers,json=request)).status,403)
        self.assertFalse(self.club.arena.games)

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
        a,wait=await self.join(0,mode='seven',sevens=BOOK['version'],kind='quick')
        b,frame=await self.join(1,mode='seven',sevens=BOOK['version'],kind='quick')
        self.assertEqual(len(frame['o']),7)
        self.assertEqual(len(frame['d']),7)
        match=self.club.arena.games[1]
        with patch('sevens.R',random.Random(827)):
            for _ in range(12000):
                if match.done:break
                g=match.seven
                if g.stage=='huddle':
                    match.input(1-g.attack,{'op':'ready'})
                    match.input(g.attack,{'op':'snap'})
                elif g.stage=='kickoff':g.kick('kickoff',0)
                elif g.stage=='try':g.kick('pat',0)
                if g.stage=='live' and g.t>1.5:match.input(g.attack,{'op':'throw','n':2})
                match.tick(.1)
        self.assertTrue(match.done)
        await asyncio.sleep(.15)
        self.assertNotIn(1,self.club.arena.games)

    async def test_campaign(self):
        await self.start(0)
        uid=self.club.arena.enter(self.tokens[0],dict(mode='seven',sevens=BOOK['version'],kind='season'))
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
                               'legend:mai':'Triple Crown','legend:dootmean':'All-Time',
                               'legend:gunslinger':'Champion','legend:sparks':'2× Champion',
                               'legend:reaper':'Rookie of the Year','legend:bullfrog':'PubSmasher',
                               'legend:world':'Never Miss a Pug','legend:sandal':'Sandals','legend:yac':'YAC God',
                               'legend:flavor':'Flavortown','legend:next':'Thank You Next','legend:fear':'In Memory'})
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

    async def test_unique_supply_including_listings(self):
        import sqlite3
        await self.start()
        with self.store.transaction() as db, patch.object(s.RNG,'randrange',return_value=0):
            for _ in s.UNIQUE:
                k=s.draw_pack(league,s.PACKS['pro'],s.issued(db))[-1]
                self.assertIn(k,s.UNIQUE)
                s.add_card(db,1,k)
                with self.assertRaises(sqlite3.IntegrityError):s.add_card(db,1,k)
            self.assertEqual(set(s.issued(db)),set(s.UNIQUE))
            self.assertEqual(league.cards[s.draw_pack(league,s.PACKS['pro'],s.issued(db))[-1]]['ovr'],99)

    async def test_version_gate_and_mythic(self):
        self.assertEqual((await self.call(path='version'))['sevens'],BOOK['version'])
        await self.start()
        await self.act('pack',tier='pro',sevens=6,status=409)
        with self.assertRaises(s.Problem):
            self.club.arena.enter(self.tokens[0],dict(mode='seven',kind='quick',sevens=6))
        self.assertEqual((await self.call(path='state'))['me']['balance'],1000)
        for tier,odds in zip(s.PACKS.values(),[1,2,5,10]):
            self.assertEqual(tier['weights'][0],odds)
            with patch.object(s.RNG,'randrange',return_value=odds-1):
                self.assertIn(s.draw_pack(league,tier)[-1],s.UNIQUE)
        self.assertEqual(league.cards['legend:mvp']['ovr'],99)
        self.assertEqual(league.cards['legend:eclipse']['ovr'],100)
        self.assertEqual(league.cards['legend:reaper']['team'],'apollo')
        self.assertTrue(all(not league.cards[k].get('foil') for keys in league.alltime.values() for k in keys))

    async def test_pack_tiers(self):
        await self.start()
        await self.act('pack',tier='fake',status=400)
        await self.act('pack',tier=[],status=400)
        await self.act('pack',tier='dynasty',cost=1,status=400)
        with self.store.transaction() as db:
            s.move(db,1,3000,'Test coins')
        balance=4000
        last=0
        for tier,pack in s.PACKS.items():
            self.assertGreater(sum(pack['weights'][:3]),last)
            last=sum(pack['weights'][:3])
            start=0
            for (lo,hi),weight in zip(s.PACK_BANDS,pack['weights']):
                if not weight:continue
                for end in (start,start+weight-1):
                    with patch.object(s.RNG,'randrange',return_value=end):
                        keys=s.draw_pack(league,pack)
                    self.assertEqual(len(set(keys)),3)
                    self.assertTrue(lo<=league.cards[keys[-1]]['ovr']<=hi)
                    self.assertTrue(all(pack['base'][0]<=league.cards[k]['ovr']<=pack['base'][1]<lo for k in keys[:2]))
                start+=weight
            self.assertEqual(start,10000)
            result=await self.act('pack',tier=tier,cost=1)
            balance-=pack['cost']
            self.assertEqual(result['me']['balance'],balance)
            self.assertEqual(result['result']['tier'],tier)
            self.assertEqual([x['card'] for x in result['me']['inventory'][-3:]],result['result']['cards'])

    async def test_shop_styles_are_bound_to_account_and_equipped_per_card(self):
        me=await self.start()
        a,b=me['lineup'][:2]
        cost=0
        outfit=dict(shell='falcon',visor='prism',gloves='glacier',sleeves='wrap',cleats='rose')
        for slot,style in outfit.items():
            cost+=s.GEAR[slot][style][1]
            first=await self.act('gear',slot=slot,style=style,asset=a,buy=True)
            self.assertEqual(first['me']['balance'],me['balance']-cost)
            again=await self.act('gear',slot=slot,style=style,asset=b,buy=True)
            self.assertEqual(again['me']['balance'],me['balance']-cost)
        self.assertEqual(again['me']['gear'][str(a)],outfit)
        for slot,items in s.GEAR.items():
            reset=await self.act('gear',slot=slot,style=next(iter(items)),asset=b)
        self.assertEqual(reset['me']['balance'],me['balance']-cost)
        self.assertEqual(reset['me']['gear'][str(a)],outfit)
        self.assertTrue(all(s.GEAR[k][v][1]==0 for k,v in reset['me']['gear'][str(b)].items()))
        ws,frame=await self.join(0,mode='seven',sevens=BOOK['version'],kind='solo',team='fang')
        home=frame['sides'][0]
        self.assertEqual(home['gear'][home['cards'].index('I:csn')],outfit)

    async def test_special_packs_and_gear(self):
        me=await self.start()
        a,b=me['lineup'][:2]
        with patch.object(s.RNG,'randrange',return_value=0):
            pack=await self.act('pack')
        drawn=pack['result']['cards']
        self.assertEqual(len(set(drawn)),3)
        self.assertEqual(sum(k.startswith('legend:') for k in drawn),1)
        special=pack['me']['inventory'][-1]['id']
        regular=pack['me']['inventory'][-3]['id']
        await self.act('gear',slot='shell',style='royal',asset=special,buy=True,status=400)
        await self.act('gear',slot='shell',style='royal',asset=a,status=400)
        await self.act('gear',slot='shell',style='royal',asset=a,buy=True,user=1,status=400)
        await self.act('gear',slot='shell',style='royal',asset=a,buy=True)
        result=await self.act('gear',slot='shell',style='royal',asset=b,buy=True)
        self.assertEqual(result['me']['balance'],420)
        self.assertEqual(result['me']['gear'][str(b)],{'shell':'royal'})
        await self.act('gear',slot='visor',style='ice',asset=b,buy=True)
        await self.act('gear',slot='visor',style='nova',asset=b,buy=True,status=400)
        await self.act('gear',slot='shell',style='nova',asset=b,buy=True,status=400)
        ws,frame=await self.join(0,mode='seven',sevens=BOOK['version'],kind='solo',team='fang')
        home=frame['sides'][0]
        self.assertEqual(home['gear'][home['cards'].index('I:lunar')],{'shell':'royal','visor':'ice'})
        await ws.send_json({'op':'leave'})
        await self.act('gear',slot='shell',style='royal',asset=regular)
        market=(await self.act('list',asset=regular,price=5,buyout=10,hours=1))['market'][0]
        buyer=(await self.act('buyout',1,id=market['id']))['me']
        self.assertNotIn(str(regular),buyer['gear'])
        self.assertNotIn('gear:shell:royal',buyer['items'])
        seller=(await self.call(path='state'))['me']
        self.assertIn('gear:shell:royal',seller['items'])
        self.assertNotIn(str(regular),seller['gear'])

    async def test_showtime_and_out_of_position(self):
        expected={'edenup':('Eden','WR',93),'mr200':('Eden','WR',90),'frames':('Eden','WR',91),
                  'sealer':('Seen','RB',95),'kreck':('Kreck','RB',96),'tasmanian':('DEVIL','WR',93),
                  'flavor':('Resp','OL',99),'tech':('Bloopy','WR',96),'next':('Quan','WR',99),
                  'fear':('Fear','FLEX',99),'storm':('ColeWorld','QB',93),'jd11':('MvP','WR',92)}
        catalog=await self.call(path='catalog')
        cards=catalog['cards']
        self.assertEqual(cards['legend:glitch']['teams'],['spartans'])
        self.assertEqual(cards['legend:glitch']['team'],'spartans')
        self.assertEqual(cards['legend:sealer']['team'],'shinigami')
        self.assertEqual(cards['legend:tech']['team'],'san-diego-samurai')
        self.assertEqual(cards['legend:jd11']['num'],11)
        self.assertEqual(cards['legend:kreck']['num'],1)
        self.assertEqual(cards['legend:next']['num'],18)
        self.assertEqual(cards['legend:storm']['edition'],'Captain America')
        self.assertEqual(cards['legend:storm']['signature'],'Mjolnir')
        self.assertEqual(cards['legend:fear']['teams'],[])
        philly=catalog['teams'][cards['legend:kreck']['team']]
        self.assertEqual((philly['name'],philly['logo']),('Philly Cheesesteaks','/club/art/philly.svg'))
        self.assertNotIn(philly['id'],catalog['current'])
        self.assertNotIn(philly['id'],catalog['alltime'])
        self.assertEqual([cards[k]['role'] for k in ['I:coleworld','I:mvp','event:quan']],['WR','QB','QB'])
        trials={'champions':'shinigami','breakout':'mambas','oop':'pink-kangaroos','tribute':'pink-kangaroos'}
        for preset,home in trials.items():
            request=dict(mode='seven',sevens=BOOK['version'],kind='demo',home=home,team='fang',showcase=preset)
            uid=self.club.arena.enter('',request)
            frame=self.club.arena.games[uid].view(0,True)
            self.assertEqual(frame['sides'][0]['cards'],catalog['showcases'][preset][home])
        for tag,(name,pos,ovr) in expected.items():
            key='legend:'+tag
            c=cards[key]
            self.assertEqual((c['name'],c['pos'],c['ovr'],c['foil']),(name,pos,ovr,tag))
            self.assertEqual(c['series'],'Out of Position' if tag in ('storm','jd11') else 'Showtime')
            self.assertEqual((c['season'],c['stats'],c['gp']),('special',{},0))
            self.assertIn(c['signature'],catalog['playbook']['signatures'])
            for team in catalog['alltime']:
                previews=[catalog['showcases'][k][team] for k in trials]
                self.assertEqual(sum(key in r for r in previews),1)
                roster=next(r for r in previews if key in r)
                slot=roster.index(key)
                self.assertEqual('QB' if not slot else 'WR' if slot<4 else 'OL',c['role'])
            # Exercise the real feature pool at the first roll of this
            # card's band. No special odds or second feature roll.
            band=next(i for i,(lo,hi) in enumerate(s.PACK_BANDS) if lo<=ovr<=hi)
            def choose(pool):
                self.assertIn(key,pool)
                return key
            for pack in s.PACKS.values():
                self.assertGreater(pack['weights'][band],0)
                with patch.object(s.RNG,'randrange',return_value=sum(pack['weights'][:band])), \
                     patch.object(s.RNG,'choice',side_effect=choose):
                    self.assertEqual(s.draw_pack(league,pack)[-1],key)

    async def test_event_cards_in_packs_and_exhibition(self):
        expected={'jbx':(96,'QB','Halloween MVP'),'quan':(94,'QB','Minions Edition'),
                  'kenny':(88,'FLEX','Turkey Bowl')}
        for name,info in expected.items():
            c=league.cards['event:'+name]
            self.assertEqual((c['ovr'],c['pos'],c['edition']),info)
            self.assertEqual(c['stats'],{})
        self.assertEqual(league.cards['I:quan']['role'],'WR')
        for squads in league.showcases.values():
            for roster in squads.values():
                self.assertEqual(len({league.cards[k]['name'].casefold() for k in roster}),7)
        await self.start()
        with patch.object(s.RNG,'randrange',return_value=11), patch.object(s.RNG,'choice',return_value='event:icczz'):
            pack=await self.act('pack')
        self.assertEqual(pack['result']['cards'][-1],'event:icczz')
        for tag,team in [('turkey','no-feast-no-peace'),('halloween','samhain-syndicate')]:
            roster=league.showcases[tag]['rat-pack']
            self.assertEqual(len(roster),7)
            self.assertTrue(all(league.cards[key]['team']==team for key in roster))
        for tag,ovr in [('event:icczz',93),('event:jipper',97),('legend:gunslinger',99),('legend:sparks',99)]:
            self.assertEqual(league.cards[tag]['ovr'],ovr)
            self.assertTrue(any(tag in v['rat-pack'] for v in league.showcases.values()))
        for qb in ('jbx','quan'):
            d=dict(mode='seven',sevens=BOOK['version'],kind='demo',home='rat-pack',team='fang',showcase=qb)
            uid=self.club.arena.enter('',d)
            match=self.club.arena.games[uid]
            frame=match.view(0,True)
            self.assertEqual(frame['stage'],'kickoff')
            self.assertEqual(frame['sides'][0]['cards'][0],'event:'+qb)
            self.assertIn('event:kenny',frame['sides'][0]['cards'][1:4])
            self.assertEqual([a[1] for a in frame['abilities'] if a[0]==0],
                             ['Jackfire','Phantom'] if qb=='jbx' else ['Overclock'])
            for side,team in enumerate(frame['sides']):
                for i,key in enumerate(team['cards']):
                    self.assertEqual(frame['markers'][side][i],int('signature' in league.cards[key] or league.cards[key]['ovr']>=96))

    async def test_online_special_teams(self):
        await self.start(0)
        await self.start(1)
        with self.assertRaises(s.Problem):
            self.club.arena.enter(self.tokens[0],dict(mode='seven',kind='private',paid=True))
        a,lobby=await self.join(0,mode='seven',sevens=BOOK['version'],kind='private')
        b,frame=await self.join(1,mode='seven',sevens=BOOK['version'],kind='join',code=lobby['code'])
        self.assertEqual((frame['stage'],frame['timeouts']),('midfield',[3,3]))
        match=self.club.arena.games[1]
        match.tick(4)
        match.input(1,{'op':'heads','n':0})
        match.tick(2)
        match.input(match.seven.winner,{'op':'receive','n':0})
        match.tick(2)
        frame=match.view(1,True)
        self.assertEqual(frame['stage'],'kickoff')
        kicker=(a,b)[1-frame['attack']]
        await kicker.send_json(dict(op='lane',n=2))
        await kicker.send_json(dict(op='meter'))
        async def until(sock,predicate):
            for _ in range(30):
                packet=await sock.receive_json(timeout=2)
                if predicate(packet):return packet
            self.fail('No matching game frame')
        sample=await until(kicker,lambda x:x.get('meter') is not None)
        self.assertEqual(sample['lane'],2)
        await kicker.send_json(dict(op='power'))
        await until(kicker,lambda x:x.get('foot') is not None)
        await kicker.send_json(dict(op='kick',n=0))
        p,q=await asyncio.gather(*(until(ws,lambda x:x['stage']=='flight') for ws in (a,b)))
        self.assertEqual((p['boot'],p['land']),('kickoff',q['land']))
        self.assertEqual(p['attack'],q['attack'])
        self.assertEqual(p['markers'],q['markers'])
        for side,team in enumerate(frame['sides']):
            self.assertEqual(p['markers'][side],[int('signature' in league.cards[key] or league.cards[key]['ovr']>=96) for key in team['cards']])

    async def test_drills_use_free_socket_and_no_persistent_stats(self):
        await self.start()
        d=dict(mode='seven',sevens=BOOK['version'],kind='demo',home='mine',team='fang',drill='rush')
        with self.assertRaises(s.Problem):self.club.arena.enter('',d)
        with self.assertRaises(s.Problem):self.club.arena.enter(self.tokens[0],dict(d,kind='season'))
        with self.assertRaises(s.Problem):self.club.arena.enter('',dict(d,home='fang',drill='invalid'))
        before=(await self.call(path='state'))['me']
        sock,frame=await self.join(0,**d)
        self.assertEqual((frame['rep'],frame['selected'],frame['fee']),(1,5,0))
        self.assertIn('I:csn',frame['sides'][0]['cards'])
        await sock.send_json(dict(op='finish'))
        out=await sock.receive_json(timeout=3)
        self.assertEqual(out['title'],'Practice complete')
        self.assertEqual(out['earned'],0)
        self.assertIn('analytics',out)
        after=(await self.call(path='state'))['me']
        for key in ('balance','campaign','inventory','gear','lineup'):
            self.assertEqual(before.get(key),after.get(key))
        with self.store.transaction() as db:
            for t in ('records','pending'):
                self.assertFalse(s.one(db,'SELECT 1 FROM '+t))

    async def test_guest_exhibition_is_isolated(self):
        d=dict(mode='seven',sevens=BOOK['version'],kind='demo',home='pink-kangaroos',team='fang',showcase='mvp')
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
        g=Seven([dict(players=[league.cards[k] for k in league.alltime[t]]) for t in ['fang','ghost']],True)
        g.huddle()
        return g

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
        g.input(1,'select',2)  # A free defender can dive. Engaged rushers must shed first.
        g.input(1,'dive')
        self.assertGreater(g.dive,0)
        g.conditions['wind']=0  # Exact aim in still air.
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
        g.end('Tackle',45);g.tick(3)
        self.assertEqual((g.down,g.line,g.x),(1,65,45))
        self.assertEqual(g.stats[0]['passYds'],20)
        self.assertEqual(g.stats[0]['rushYds'],0)
        g.q=2;g.time=1
        g.snap();g.time=0;g.end('Score',100);g.tick(2)
        self.assertEqual((g.score,g.stage),([6,0],'try'))
        g.kick('pat',0);g.tick(2);g.tick(2)
        self.assertEqual(g.score,[7,0])
        self.assertEqual(g.stage,'halftime')
        g.input(0,'continue')
        self.assertEqual((g.q,g.attack,g.down,g.x),(3,1,1,25))
        self.assertEqual(g.stage,'kickoff')
        g.kick('kickoff',0);g.tick(2);g.tick(2)
        g.q=4;g.time=1
        g.x=75;g.kick('kick',0);g.tick(2);g.tick(2)
        self.assertTrue(g.final)
        self.assertEqual(g.score,[7,3])

    async def test_fourth_and_turnover(self):
        g=self.simulation()
        g.down=4
        g.end('Incomplete')
        g.tick(2)
        self.assertEqual((g.x,g.attack,g.down,g.line),(75,1,1,95))
        g.end('Sack',0);g.tick(2)
        self.assertEqual(g.score,[2,0])
        self.assertEqual(g.attack,0)


    @staticmethod
    def play_round(match, i, good=True):
        game=match.series
        if match.mode=='kick':
            game.input(i,dict(turn=game.turn,op='charge'),game.open+.25)
            game.input(i,dict(turn=game.turn,op='kick',n=-120*game.wind if good else 1000),
                       game.open+.25+game.period*game.ideal)
        else:
            game.input(i,dict(turn=game.turn,op='throw',n=game.free if good else (game.free+1)%3),
                       game.open+game.signal+.25)
        match.moves[i]+=1

    async def test_challenges(self):
        for mode in ('kick','read'):
            uid=self.club.arena.enter(self.tokens[0],dict(mode=mode,kind='solo',paid=True,arcade=2))
            match=self.club.arena.games[uid]
            for _ in range(5):
                self.play_round(match,0)
                match.started-=10
                match.tick(.1)
            self.assertTrue(match.done)
            self.assertEqual(match.winner,0)
            self.club.arena.close(match)
        self.assertEqual((await self.call(path='state'))['me']['balance'],1050)

    async def test_two_station_duels(self):
        for mode in ('kick','read'):
            async def join(i,**kw):
                return await self.join(i,mode=mode,paid=True,arcade=2,**kw)
            a,wait=await join(0,kind='private')
            b,first=await join(1,kind='join',code=wait['code'])
            m=self.club.arena.games[1]
            self.assertEqual(first['side'],1)
            self.assertFalse(first['solo'])
            # Neither a guest nor the other game can enter a paid room.
            self.assertRaises(s.Problem,self.club.arena.enter,'',dict(mode=mode,kind='demo',paid=True,arcade=2))
            self.assertRaises(s.Problem,self.club.arena.enter,self.tokens[2],dict(mode='dash',kind='join',code=wait['code'],paid=True))
            for turn in range(5):
                self.assertEqual(m.view(0)['turn'],turn+1)
                self.play_round(m,1)
                self.assertFalse(m.series.tick(m.series.open+2))
                self.play_round(m,0,False)
                m.started-=10
                m.tick(.1)
            self.assertTrue(m.done)
            self.assertEqual(m.winner,1)
            self.club.arena.close(m)
            for client,wins in ((a,False),(b,True)):
                while True:
                    out=await client.receive_json(timeout=2)
                    if out['type']=='end':break
                self.assertEqual(out['earned'],50 if wins else 0)
                self.assertEqual(len(out['rounds']),5)
                self.assertEqual(out['detail'],f"{out['scores'][int(wins)]} pts")
        self.assertEqual((await self.call(path='state'))['me']['balance'],950)
        self.assertEqual((await self.call(user=1,path='state'))['me']['balance'],1050)

    async def test_practice_and_ties(self):
        for mode in ('kick','read','dash'):
            ws,state=await self.join(0,mode=mode,kind='demo',arcade=2)
            self.assertTrue(state['demo'])
            self.assertTrue(state['solo'])
            await ws.close()
        a,wait=await self.join(0,mode='kick',kind='quick',paid=True,arcade=2)
        b,frame=await self.join(1,mode='kick',kind='quick',paid=True,arcade=2)
        m=self.club.arena.games[1]
        for turn in range(5):
            self.play_round(m,0)
            self.play_round(m,1)
            m.started-=8
            m.tick(.1)
        self.assertIsNone(m.winner)
        self.assertTrue(m.done)
        self.club.arena.close(m)
        for user in (0,1):
            profile=(await self.call(user=user,path='state'))['me']
            self.assertEqual(profile['balance'],1000)
            self.assertEqual(profile['best'],{'kick':15})

    async def test_arcade_controls_over_socket(self):
        async def until(ws,ready):
            for _ in range(30):
                msg=await ws.receive_json(timeout=2)
                if ready(msg):return msg
            self.fail('No matching frame')

        kick,state=await self.join(0,mode='kick',kind='solo',arcade=2)
        m=self.club.arena.games[1]
        m.started-=m.series.open+.1
        await kick.send_json(dict(op='charge',turn=1))
        charge=await until(kick,lambda f:f.get('held') is not None)
        m.started-=state['ideal']*state['period']-charge['held']
        await kick.send_json(dict(op='kick',turn=1,n=-120*state['wind']))
        made=await until(kick,lambda f:f.get('result'))
        self.assertEqual(made['scores'],[3,0])
        self.assertEqual(made['result']['label'],'Good!')
        await kick.send_json(dict(op='leave'))
        await kick.receive(timeout=1)

        read,state=await self.join(1,mode='read',kind='solo',arcade=2)
        m=self.club.arena.games[2]
        self.assertEqual(state['free'],-1)
        m.started-=m.series.open+m.series.signal+.15
        frame=await until(read,lambda f:f['free']>=0)
        await read.send_json(dict(op='throw',turn=1,n=frame['free']))
        done=await until(read,lambda f:f.get('result'))
        self.assertEqual(done['result']['label'],'Complete')
        self.assertGreater(done['scores'][0],0)
        self.assertEqual(done['rounds'],[done['scores'][0]])

    async def test_dash_bursts_and_stats(self):
        uid=self.club.arena.enter(self.tokens[0],dict(mode='dash',kind='solo'))
        m=self.club.arena.games[uid]
        m.started-=4
        for i,ch in enumerate(m.text):m.input(0,dict(op='type',key=ch,at=i))
        self.assertTrue(3<=m.progress[0]<=5)
        self.assertEqual(m.view(0)['typed'],40)
        n=m.progress[0]
        m.input(0,dict(op='type',key='?',at=n))
        self.assertEqual((m.typos[0],m.clean[0]),(1,0))
        m.started-=15
        for i in range(n,40):
            m.started-=.12
            m.input(0,dict(op='type',key=m.text[i],at=i))
        self.assertTrue(m.done)
        self.assertEqual(m.progress,[40,0])
        self.assertEqual(len(m.splits[0]),4)
        self.assertEqual(m.clean[0],40-n)
        self.assertEqual(m.finish(self.club.store,self.club.league)[0]['title'],'Finished')
        self.club.arena.games.pop(uid)

    async def test_round_boundaries(self):
        from club_arcade import Series,phrase
        for _ in range(100):
            text=phrase()
            self.assertEqual((len(text),len(text.split()),text.strip()),(40,8,text))
            self.assertEqual(text[19],' ')
        r=Series('read',2,[0,0])
        self.assertEqual(r.view(0,r.open+.5)['free'],-1)
        self.assertIsNone(r.view(0,r.open+.5)['gap'])
        self.assertEqual(r.view(1,r.open+r.signal+.02)['free'],r.free)
        self.assertFalse(r.input(0,dict(op='throw',n=4,turn=1),r.open+.01))
        self.assertTrue(r.input(0,dict(op='throw',n=r.free,turn=1),r.open+.01))
        self.assertFalse(r.input(0,dict(op='throw',n=r.free,turn=1),r.open+r.signal+.1))
        self.assertFalse(r.input(1,dict(op='throw',n=r.free,turn=1),r.open+r.limit+.1))
        r.tick(r.open+4)
        self.assertEqual([x['label'] for x in r.replies],['Too early','Sacked'])
        r.tick(r.complete_at+.01)
        self.assertFalse(r.input(0,dict(op='throw',n=r.free,turn=1),r.open+1))
        k=Series('kick',1,[0,0])
        self.assertFalse(k.input(0,dict(op='kick',n=0,turn=1),k.open+1))
        self.assertTrue(k.input(0,dict(op='charge',turn=1),k.open+1))
        self.assertFalse(k.input(0,dict(op='charge',turn=1),k.open+1))
        self.assertFalse(k.input(0,dict(op='kick',n=1500,turn=1),k.open+1))
        self.assertTrue(k.input(0,dict(op='kick',n=0,turn=1),k.open+1.01))
        self.assertEqual(k.replies[0]['label'],'Short')
        k.tick(k.complete_at+.01)
        k.input(0,dict(op='charge',turn=2),k.open+1)
        k.input(0,dict(op='kick',n=0,turn=2),k.open+1+k.period)
        self.assertEqual(k.replies[0]['label'],'Overhit')
