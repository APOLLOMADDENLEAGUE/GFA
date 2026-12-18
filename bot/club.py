"""GFA Club API. Keeps its own database, separate from official league data."""
import asyncio
from collections import defaultdict, deque
from contextlib import suppress
import hashlib
import json
import re
import secrets
import time
from pathlib import Path

import aiohttp
from aiohttp import web

import club_store as s
import competition
from club_store import Problem, require, now, rows, one
from club_league import League
import deep_cuts, cuts_questions
import extra_modes
import sets_sevens
import community, identity, island, showcase
from club_games import Arena
from sevens import BOOK

SITE='https://officialgfa.com'
SOURCES=[SITE,'https://raw.githubusercontent.com/APOLLOMADDENLEAGUE/GFA/main']
FILES=('current-season.json','data.json','champions.json')


def load_local(folder):
    return League(*(json.loads((folder/f).read_text(encoding='utf-8')) for f in FILES))


def login_email(value):
    email=value.strip().lower() if isinstance(value,str) else ''
    require(4<len(email)<=254 and re.fullmatch(r'[^@\s]+@[^@\s]+\.[^@\s]+',email),'Enter your email address.')
    return email


class Club:
    def __init__(self,server):
        self.server=server
        self.store=s.Store(server.db_path.with_name('club.sqlite3'))
        self.path=self.store.path.with_name('club-cache.json')
        self.league=None
        self.synced=0
        self.challenges={}
        self.rates=defaultdict(deque)
        self.work=asyncio.Semaphore(2)
        self.arena=Arena(self)
        self.cuts=deep_cuts.Game(self.store)
        self.cuts_cache=(None,None)
        self.cuts_lock=asyncio.Lock()

    def mount(self,app):
        app.router.add_route('*','/club/{path}',self.serve)
        app.cleanup_ctx.append(self.life)

    async def life(self,app):
        tasks=[asyncio.create_task(self.arena.run())]
        if self.server.secure:tasks.append(asyncio.create_task(self.refresh()))
        try:yield
        finally:
            for task in tasks:task.cancel()
            for task in tasks:
                with suppress(asyncio.CancelledError):await task

    def install(self,league,ts):
        require(len(league.current)==16 and len(league.cards)>500 and len(league.games)==120,'Incomplete league feed')
        if self.league:
            require(all(g['id'] in league.games for g in self.league.games.values()),'Season change requires review.')
        with self.store.transaction() as db:
            cards=competition.public_cards(db,league.cards)
            s.grade(db,league)
            s.settle_market(db)
            db.execute('DELETE FROM sessions WHERE expires<=?',(now(),))
            db.execute('DELETE FROM actions WHERE ts<?',(now()-86400*14,))
        self.league=league
        self.synced=ts
        self.catalog=dict(arcade=2,champions=league.champions,venueCosts=competition.VENUES,showcases=league.showcases,teams=league.teams,cards=cards,alltime=league.alltime,current=league.current,
            board=[{k:v for k,v in g.items() if k!='props'} for g in league.board],
            futures=league.futures,synced=ts,playbook=BOOK,gear=s.GEAR,packs=s.PACKS,packBands=s.PACK_BANDS,cosmetics=s.COSMETICS,pack=s.PACK_COST,kit=s.KIT_COST,start=s.START)
        self.catalog['sets']=sets_sevens.catalog(league)
        self.catalog['extraModes']=extra_modes.catalog(league)
        self.catalog['showcase']=showcase.catalog(league)
        self.events={g['id']:g for g in league.board}

    async def refresh(self):
        if self.path.exists():
            try:
                old=json.loads(self.path.read_text())
                self.install(await asyncio.to_thread(League,*old['data']),old['ts'])
            except Exception as e:print('GFA Club cache',type(e).__name__,flush=True)
        async with aiohttp.ClientSession(timeout=aiohttp.ClientTimeout(total=22)) as client:
            async def fetch(base,f):
                async with client.get(base+'/'+f+'?v='+str(now()//90)) as r:
                    r.raise_for_status()
                    return await r.json(content_type=None)
            while True:
                for base in SOURCES:
                    try:
                        data=await asyncio.gather(*(fetch(base,f) for f in FILES))
                        league=await asyncio.to_thread(League,*data)
                        self.install(league,now())
                        temp=self.path.with_suffix('.tmp')
                        temp.write_text(json.dumps({'data':data,'ts':self.synced}))
                        temp.replace(self.path)
                        break
                    except Exception as e:print('GFA Club feed',type(e).__name__,flush=True)
                await asyncio.sleep(180 if self.league else 20)

    def limit(self,key,count=90,window=60):
        if len(self.rates)>8000:
            self.rates=defaultdict(deque,{k:q for k,q in self.rates.items() if q and q[-1]>now()-600})
            require(key in self.rates or len(self.rates)<8000,'Try again shortly.',429)
        q=self.rates[key]
        while q and q[0]<=now()-window:q.popleft()
        require(len(q)<count,'Too many requests. Try again shortly.',429)
        q.append(now())

    def discord_return(self,session):
        self.challenges={k:v for k,v in self.challenges.items() if v[0]>now()}
        code=s.mint()
        self.challenges[s.hashed(code)]=(now()+300,session['draft']['challenge'],session.pop('user'))
        session['expires']=0
        return web.Response(status=302,headers={'Location':SITE+'/club/#discord='+code})

    def admin(self,u):
        return u['via']=='discord' and u['discord'] in self.server.admin_ids

    async def auth(self,d,token,ip):
        op=d.get('op')
        self.limit(('auth',ip),24,300)
        handle=d.get('handle','')
        recovery=None
        require(isinstance(handle,str))
        if op=='discord':
            code,verifier=str(d.get('code','')),str(d.get('verifier',''))
            proof=self.challenges.get(s.hashed(code))
            require(proof and proof[0]>now() and secrets.compare_digest(proof[1],s.hashed(verifier)),
                    'Restart Discord sign-in in this tab.',403)
            discord=proof[2]['id']
            with self.store.transaction() as db:
                account=one(db,'SELECT id FROM members WHERE discord=?',discord)
                if d.get('link') is True:
                    u=s.member(db,token)
                    require(not account and not u['discord'],'This Discord or profile is already linked.')
                    uid=u['id']
                    db.execute('UPDATE members SET discord=? WHERE id=?',(discord,uid))
                    db.execute('DELETE FROM sessions WHERE token=?',(s.hashed(token),))
                elif account:uid=account['id']
                elif not handle:return {'choose':True,'suggestion':proof[2]['username']}
                else:uid,_=s.create(db,handle,discord=discord)
                result=s.session(db,uid,'discord')
            self.challenges.pop(s.hashed(code),None)
            return {'token':result}
        if op=='logout':
            with self.store.transaction() as db:db.execute('DELETE FROM sessions WHERE token=?',(s.hashed(token),))
            return {}
        require(op in ('signup','login','recover'))
        reset=op=='recover' and 'identity' in d
        identity=d.get('identity') if reset else d.get('email')
        require(isinstance(identity,str),'Enter your username or email.')
        by_name=reset and re.fullmatch(r'[a-zA-Z0-9_]{3,20}',identity.strip())
        login=identity.strip().lower() if by_name else login_email(identity)
        replacement=login_email(d['newEmail']) if reset and 'newEmail' in d else None
        password=d.get('password')
        require(isinstance(password,str) and 10<=len(password)<=128,'Use a password of 10–128 characters.')
        self.limit(('account',s.hashed(login),ip),10,300)
        if op=='signup':self.limit(('create',ip),8,600)
        async with self.work:
            if op=='login':
                with self.store.transaction() as db:
                    before=one(db,'SELECT password FROM members WHERE email=?',login)
                require(await asyncio.to_thread(s.verify,password,before and before['password']),'Email or password did not match.',403)
            else:stored=await asyncio.to_thread(s.password_hash,password)
        with self.store.transaction() as db:
            if op=='signup':uid,recovery=s.create(db,handle,login,stored)
            else:
                m=one(db,'SELECT * FROM members WHERE handle=?' if by_name else
                         'SELECT * FROM members WHERE email=?',login)
                if op=='recover':
                    # The link supplies only a public identifier. Check the saved secret
                    # and rotate it inside this same write transaction, including on retries.
                    key=d.get('key')
                    digest=s.hashed(key.strip().lower() if isinstance(key,str) else '')
                    expected=(m and m['recovery']) or '0'*64
                    require(secrets.compare_digest(expected,digest) and m and m['recovery'],
                            'Check your username or email and your one-use recovery code.',403)
                    if replacement:
                        require(not one(db,'SELECT 1 FROM members WHERE email=? AND id<>?',replacement,m['id']),
                                'That email is unavailable. Try another or keep your current email.',409)
                    recovery=secrets.token_hex(12)
                    db.execute('UPDATE members SET password=?, recovery=?, email=COALESCE(?,email) WHERE id=?',
                               (stored,s.hashed(recovery),replacement,m['id']))
                    db.execute('DELETE FROM sessions WHERE owner=?',(m['id'],))
                    # New clients sign in normally after saving the replacement code.
                    # Older clients still expect a session after email-only recovery.
                    if reset:return {'recovery':recovery}
                else:require(m and before['password']==m['password'],'Sign in again.',403)
                uid=m['id']
            return {'token':s.session(db,uid,'email'),'recovery':recovery}

    def state(self,db,token):
        s.settle_market(db)
        u=s.member(db,token) if token else None
        if u:community.touch(self,u['id'])
        market=rows(db,"""SELECT l.id,l.seller,l.buyer,l.bid,l.buyout,l.ends,i.card,m.handle FROM listings l
                JOIN inventory i ON i.id=l.asset JOIN members m ON m.id=l.seller
                WHERE l.status='live' ORDER BY l.ends""")
        boards={}
        for key in ('dash','seven','kick','read','pick'):
            inner=("SELECT owner,COUNT(*) score FROM picks WHERE result='won' GROUP BY owner" if key=='pick' else
                   "SELECT owner,max(score) score FROM records WHERE mode=? GROUP BY owner")
            boards[key]=rows(db,"SELECT m.handle,m.plate,m.banner,m.kit,t.score FROM ("+inner+
                ") t JOIN members m ON m.id=t.owner ORDER BY t.score DESC, m.handle LIMIT 20",*(() if key=='pick' else (key,)))
        return dict(island=island.board(db,u['id'] if u else None),identity=identity.get(db,u['id']) if u else None,
                    competitions=competition.status(db,u['id'] if u else None,self.arena),me=self.store.profile(db,u['id'],self.admin(u)) if u else None,market=market,boards=boards,issued=s.issued(db),
                    locks=s.locks(db,self.league),now=now(),synced=self.synced,stale=now()-self.synced>900)

    async def cut_bank(self):
        # Build lazily in a worker so normal game ticks and league feed
        # installation never depend on a trivia refresh.
        async with self.cuts_lock:
            league=self.league
            if self.cuts_cache[0] is not league:
                bank=await asyncio.to_thread(cuts_questions.build,league.season,league.archive,league.champions)
                self.cuts_cache=(league,bank)
            return self.cuts_cache[1]

    async def serve(self,r):
        origin=r.headers.get('Origin','')
        allowed=origin in (SITE,SITE.replace('://','://www.')) or (
            not self.server.secure and re.fullmatch(r'http://(localhost|127\.0\.0\.1):[0-9]+',origin))
        if origin and not allowed:return web.json_response({'error':'Invalid origin'},status=403)
        headers={'Vary':'Origin','Cache-Control':'no-store'}
        if allowed:headers.update({'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'Authorization, Content-Type',
                      'Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Max-Age':'3600'})
        if r.method=='OPTIONS':return web.Response(status=204,headers=headers)
        path=r.match_info['path']
        ip=r.headers.get('X-Forwarded-For',r.remote or 'local').split(',')[-1].strip()
        token=r.headers.get('Authorization','').removeprefix('Bearer ')
        try:
            # Only established HTTPS game seats can poll at game frequency.
            if path in ('link','frame','input'):
                require(allowed and self.league,'Game connection unavailable.',403)
                require(r.method=='POST' and r.content_type=='application/json')
                d=await r.json()
                require(isinstance(d,dict))
                if path=='link' or not isinstance(d.get('link'),str) or d['link'] not in self.arena.links:
                    self.limit(('api',ip),360)
                out=await self.arena.relay(path,d)
                return web.json_response(out,headers=headers)
            # A full 12-seat trivia room may share an IP. Polls have a
            # separate allowance plus a per-seat limit after authentication.
            if path=='cuts' and r.method=='POST':
                self.limit(('cuts',ip),1500)
            else:
                self.limit(('api',ip),360)
            if path=='version' and r.method=='GET':
                return web.json_response({'sevens':BOOK['version']},headers=headers)
            if path=='discord' and r.method=='GET':
                challenge=r.query.get('challenge','')
                require(re.fullmatch('[a-f0-9]{64}',challenge))
                return self.server.new_session(r,{'challenge':challenge},'club')
            if path=='live' and r.method=='GET':
                require(allowed and self.league,'Game connection unavailable.',403)
                return await self.arena.socket(r)
            if r.method=='POST':
                require(r.content_type=='application/json','Send JSON.')
                d=await r.json()
                require(isinstance(d,dict))
                if path=='cuts':
                    require(allowed and self.league,'Loading Deep Cuts. Try again shortly.',503)
                    if d.get('op') in ('host','join'):self.limit(('cutsroom',ip),60)
                    if d.get('op') in ('daily','unlimited','submit'):self.limit(('cutssolo',ip),100)
                    if d.get('op')!='poll':self.limit(('api',ip),360)
                    bank=await self.cut_bank()
                    with self.store.transaction() as db:
                        user=s.member(db,token) if token else None
                        if d.get('op')=='poll':
                            self.limit(('cutspoll',deep_cuts.player_key(user,d)),160)
                        out=self.cuts.request(db,user,d,bank,time.time())
                elif path=='auth':out=await self.auth(d,token,ip)
                elif path=='action':
                    require(self.league,'Loading league data.',503)
                    with self.store.transaction() as db:
                        u=s.member(db,token)
                        self.limit(('action',u['id']),60)
                        if d.get('op') in ('tradeLookup','tradeOffer','tradeCounter'):self.limit(('trade',u['id']),15)
                        nonce=d.get('nonce','')
                        require(isinstance(nonce,str) and re.fullmatch('[a-f0-9-]{20,70}',nonce))
                        if d.get('op')=='pack':
                            require(d.get('sevens')==BOOK['version'],'Refresh this page to open packs with the new card odds.',409)
                        if d.get('op') in ('ticket','pick','control'):
                            require(now()-self.synced<=900,'Picks paused until the league feed refreshes.',503)
                        require(db.execute('INSERT OR IGNORE INTO actions VALUES(?,?,?)',(u['id'],nonce,now())).rowcount,
                                'Already submitted. Refresh to see the result.',409)
                        s.settle_market(db)
                        if d.get('op')=='clubhouse':result=community.action(db,u,d,self)
                        elif d.get('op')=='identity':result=identity.save(db,u,d)
                        else:result=self.store.action(db,u,d,self.league,self.admin(u))
                        out=dict(result=result,**self.state(db,token))
                else:raise Problem('No action.',404)
            else:
                require(self.league,'GFA is updating the league feed. Try again in a moment.',503)
                if path=='catalog':
                    out=self.catalog
                    # A client may open a gift between the midnight reveal and the next league sync.
                    if competition.local_day()>=competition.REVEAL and self.catalog['cards'] is not self.league.cards:
                        out=dict(self.catalog,cards=self.league.cards)
                elif path=='event':
                    event=self.events.get(r.query.get('id'))
                    require(event,'That game is no longer listed.',404)
                    out=event
                elif path=='state':
                    with self.store.transaction() as db:out=self.state(db,token)
                elif path=='circuit':
                    with self.store.transaction() as db:out=competition.circuit.status(db,s.member(db,token)['id'],self.arena)
                elif path=='community':
                    with self.store.transaction() as db:out=community.status(db,s.member(db,token),self)
                elif path=='presence':
                    with self.store.transaction() as db:out=community.presence(db,s.member(db,token),self)
                elif path=='profile':
                    with self.store.transaction() as db:
                        m=one(db,'SELECT handle,plate,banner,kit,created,lineup,id FROM members WHERE handle=?',r.query.get('name',''))
                        require(m,'No profile by that name.',404)
                        owned={a['id']:a['card'] for a in s.inventory(db,m['id'])}
                        out={k:m[k] for k in ('handle','plate','banner','kit','created')}
                        out['cards']=[owned.get(i) for i in json.loads(m['lineup'])]
                        out['best']={v[0]:v[1] for v in db.execute('SELECT mode,max(score) FROM records WHERE owner=? GROUP BY mode',(m['id'],))}
                else:raise Problem('Not found.',404)
            response=web.json_response(out,headers=headers)
            if path in ('catalog','state','event'):response.enable_compression()
            return response
        except Problem as e:return web.json_response({'error':str(e)},status=e.status,headers=headers)
        except (TypeError,ValueError,KeyError,IndexError,RecursionError):
            return web.json_response({'error':'Invalid request. Refresh and try again.'},status=400,headers=headers)
