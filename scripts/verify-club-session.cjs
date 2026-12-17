'use strict';
// Run from the repo root. Use the local Club API with a disposable SQLite database.
// Each tab is a fresh JS realm. Simulate Web Storage and IndexedDB, clone all values
// including Web Crypto keys, and use Node's actual SubtleCrypto and HTTP stack.
const {spawn}=require('node:child_process');
const {once}=require('node:events'),{createInterface}=require('node:readline');
const assert=require('node:assert/strict'),{webcrypto:crypto,randomBytes}=require('node:crypto');
const fs=require('node:fs'),vm=require('node:vm');
const py=String.raw`
import sys, asyncio, tempfile
from pathlib import Path
from aiohttp import web
sys.path[:0]=['bot','bot/tests']
from test_tournament import FakeDiscordHTTP
from tournament import TournamentServer
from club import load_local, Club
import club_store
async def run():
    with tempfile.TemporaryDirectory() as tmp:
        server=TournamentServer(None,1,database=Path(tmp)/'local.db',public_origin='https://example.test',secure=False)
        server.initialize_database()
        server.client=FakeDiscordHTTP()
        server.client.scope='identify'
        app=web.Application()
        app.router.add_get('/auth/discord/callback',server.callback)
        server.club=Club(server)
        app.router.add_route('*','/club/{path}',server.club.serve)
        server.club.install(load_local(Path.cwd()),club_store.now())
        runner=web.AppRunner(app,access_log=None)
        await runner.setup()
        await web.TCPSite(runner,'127.0.0.1',0).start()
        print(runner.addresses[0][1],flush=True)
        while (command:=await asyncio.to_thread(sys.stdin.readline)):
            if command.strip()=='expire':
                with server.club.store.transaction() as db:
                    db.execute('UPDATE sessions SET expires=0')
                print('expired',flush=True)
        await runner.cleanup()
asyncio.run(run())
`;
const root=require('node:path').resolve(__dirname,'..');
const source=fs.readFileSync(root+'/club/club.js','utf8');
const noop=()=>{};
class Storage {
  values=new Map();
  getItem(k){return this.values.get(k)??null}
  setItem(k,v){this.values.set(k,String(v))}
  removeItem(k){this.values.delete(k)}
}
function fakeIDB(){
  const databases=new Map();
  return {
    open(name){
      const req={};
      setImmediate(()=>{
        const fresh=!databases.has(name);
        if(fresh)databases.set(name,new Map());
        const stores=databases.get(name);
        req.result={
          close:noop,
          createObjectStore(key){stores.set(key,new Map())},
          transaction(key){
            const entries=stores.get(String(key));
            let pending=0;
            const tx={
              objectStore(){
                function op(run){
                  ++pending;
                  const result={};
                  setImmediate(()=>{
                    try{result.result=run();result.onsuccess?.({target:result})}
                    catch(e){result.error=tx.error=e;result.onerror?.({target:result});tx.onerror?.();tx.onabort?.();return}
                    if(!--pending)setImmediate(()=>{if(!pending)tx.oncomplete?.()});
                  });
                  return result;
                }
                return {
                  get:key=>op(()=>structuredClone(entries.get(key))),
                  put:(value,key)=>op(()=>entries.set(key,structuredClone(value))),
                  delete:key=>op(()=>entries.delete(key)),
                  clear:()=>op(()=>entries.clear())
                }
              }
            };
            return tx;
          }
        };
        if(fresh)req.onupgradeneeded?.({target:req});
        req.onsuccess?.({target:req});
      });
      return req;
    }
  };
}
function blockedStorage(){return {open(){throw new Error('Storage blocked')}}}
function browser(){return {localStorage:new Storage(),indexedDB:fakeIDB()}}
function tab(origin,profile,sessionStorage=new Storage(),hash='#profile'){
  const nodes={},listeners={};
  const query=sel=>nodes[sel]??={style:{},open:false,checked:true,innerHTML:'',addEventListener:noop,querySelector:query,querySelectorAll:()=>[],close(){this.open=false},showModal(){this.open=true},remove:noop};
  const location={hostname:'127.0.0.1',origin,hash,reload(){this.reloading=true},assign(dest){this.target=dest}};
  const requested=[];
  const context=vm.createContext({crypto,TextEncoder,TextDecoder,structuredClone,atob,btoa,URL,Uint8Array,ArrayBuffer,Response,console,
    location,sessionStorage,...profile,history:{replaceState:(_,__,hash)=>location.hash=hash},
    setTimeout,clearTimeout,setInterval:noop,clearInterval:noop,
    clearSlip:noop,starter:noop,Arcade:{valid:()=>false},SevensExchange:{reset:noop},
    document:{querySelector:query,addEventListener:noop,createElement:()=>query('.new'),body:{classList:{contains:()=>false}}},
    addEventListener(name,fn){listeners[name]=fn},
    async fetch(url,opts={}){
      assert.equal(new URL(url).origin,origin);
      const path=new URL(url).pathname;
      requested.push(path);
      if(test.fault){
        const response=await test.fault(path,opts);
        if(response)return response;
      }
      const r=await fetch(url,{...opts,headers:{...opts.headers,Origin:origin}});
      if(path==='/club/auth'&&r.ok){
        const data=await r.clone().json();
        if(data.recovery)test.recovery=data.recovery;
      }
      if(path==='/club/state'&&r.status===401)test.rejected++;
      return r;
    }});
  context.window=context;
  const run=code=>vm.runInContext(code,context);
  run(source+'\n;render=()=>{};starter=()=>{};toast=()=>{};');
  const test={location,sessionStorage,run,query,requested,listeners,rejected:0,
    user:()=>run('me?.handle||null'),
    boot:async()=>{await run('boot()');assert.ok(run('S!==undefined'),'Club state initialized')},
    login:async(data,remember=true)=>{
      query('#club-remember').checked=remember;
      context.input=data;context.remember=remember;
      await run('auth(input,remember)');
      delete context.input;
    }
  };
  return test;
}
async function test(){
  const server=spawn('python3',['-B','-c',py],{cwd:root,stdio:['pipe','pipe','inherit'],env:{PATH:process.env.PATH}});
  const lines=createInterface({input:server.stdout});
  try{
    const [port]=await Promise.race([once(lines,'line'),once(server,'exit').then(()=>{throw Error('Local API stopped')})]);
    assert.match(port,/^\d+$/);
    const origin='http://127.0.0.1:'+port;
    const fresh=async(profile,session,hash)=>{const t=tab(origin,profile,session,hash);await t.boot();return t};
    const privateText=()=>randomBytes(20).toString('hex');
    const profile=browser(),coach='LocalCoach',credentials={email:'localcoach@example.test',password:privateText()};
    const signup=await fresh(profile);
    assert.equal(signup.user(),null);
    signup.run("signIn('login')");
    assert.match(signup.query('#modal').innerHTML,/id="club-remember" checked/);
    signup.query('#club-remember').checked=false;
    signup.run("signIn('signup')");
    assert.doesNotMatch(signup.query('#modal').innerHTML,/id="club-remember" checked/);
    await signup.login({op:'signup',handle:coach,...credentials});
    assert.equal(signup.user(),coach);
    assert.ok(signup.recovery,'Recovery issued');
    const restricted=await fresh({...profile,indexedDB:blockedStorage()});
    assert.equal(restricted.user(),null,'Temporary storage restrictions still allow guest access');
    const restored=await fresh(profile);
    const oldSession=restored.run('token()');
    assert.ok(!Array.from(profile.localStorage.values.values()).some(v=>v.includes(oldSession)||v.includes(signup.recovery)||v.includes(credentials.password)));
    assert.ok(!Array.from(signup.sessionStorage.values.values()).some(v=>v.includes(oldSession)));
    const previous=browser(),oldTab=new Storage();
    oldTab.setItem('gfa-club-v1',oldSession);
    assert.equal((await fresh(previous,oldTab)).user(),coach,'Legacy tab session survives refresh');
    assert.equal((await fresh(previous)).user(),null,'Legacy session stays tab-only');
    assert.equal(restored.user(),coach,'Account restored after closing tab');
    assert.ok(!restored.requested.includes('/club/auth'),'No credentials resubmitted on reopen');
    assert.ok(restored.run('!!token()'),'Game connections have a session');
    console.log('Remembered signup restored in a new browser tab.');
    await restored.login({op:'logout'});
    const denied=await fetch(origin+'/club/state',{headers:{Origin:origin,Authorization:'Bearer '+oldSession}});
    assert.equal(denied.status,401,'Logout revoked the original session on the server');
    signup.listeners.storage({key:'gfa-club-login'});
    assert.ok(signup.location.reloading&&!signup.run('token()'),'Other signed-in tab cleared and reloading');
    const guest=await fresh(profile);
    assert.equal(guest.user(),null);
    assert.equal(guest.rejected,0,'No invalid credential on next visit');
    await guest.login({op:'login',...credentials},false);
    assert.equal(guest.user(),coach);
    assert.equal((await fresh(profile,guest.sessionStorage)).user(),coach,'Tab login survives refresh');
    assert.equal((await fresh(profile)).user(),null,'Tab login ends on close');
    console.log('Legacy tab retained. Server and cross-tab logout and tab-only opt-out passed.');
    const blocked=browser();
    blocked.indexedDB=blockedStorage();
    const fallback=await fresh(blocked);
    await fallback.login({op:'login',...credentials});
    assert.equal(fallback.user(),coach);
    assert.equal((await fresh(blocked,fallback.sessionStorage)).user(),coach);
    assert.equal((await fresh(blocked)).user(),null);
    console.log('Disabled IndexedDB allows tab-only access.');
    const partial=browser();
    const broken=await fresh(partial);
    await broken.login({op:'login',...credentials});
    partial.localStorage.setItem('gfa-club-login','unknown');
    assert.equal((await fresh(partial)).user(),null);
    assert.equal(partial.localStorage.getItem('gfa-club-login'),null,'Bad pointer cleared');
    console.log('Missing stored record degrades to guest.');
    const signedIn=await fresh(profile);
    await signedIn.login({op:'login',...credentials});
    for(const fault of [()=>Response.json({error:'Service busy'},{status:503}),()=>{throw new TypeError('Offline')}]){
      const t=tab(origin,profile);
      t.fault=path=>path==='/club/state'?fault():null;
      await t.run('boot()');
      assert.equal((await fresh(profile)).user(),coach,'Retain login on transient failures');
    }
    console.log('HTTP 503 and offline startup preserved the login.');
    const stale=await fresh(profile),prior=await fresh(profile);
    let release,arrived;
    const waiting=new Promise(res=>arrived=res);
    stale.fault=path=>path==='/club/state'?new Promise(res=>{release=()=>res(Response.json({error:'Expired'},{status:401}));arrived()}):null;
    const late=stale.run("api('state')").catch(noop);
    await waiting;
    await prior.login({op:'logout'});
    const renewal=await fresh(profile);
    await renewal.login({op:'login',...credentials});
    release();await late;
    assert.equal((await fresh(profile)).user(),coach,'Delayed 401 must not erase a newer login');
    console.log('Stale 401 preserved a newer sign-in.');
    const offline=await fresh(profile);
    offline.fault=()=>{throw new TypeError('Offline')};
    await offline.login({op:'logout'});
    assert.equal(offline.user(),null,'Offline logout clears in-memory identity');
    const next=await fresh(profile);
    assert.equal(next.user(),null,'Offline logout clears persisted sign-in');
    console.log('Offline logout cleared this browser.');
    await next.login({op:'login',...credentials});
    const expired=once(lines,'line');
    server.stdin.write('expire\n');
    await expired;
    const after=await fresh(profile);
    assert.equal(after.user(),null);
    assert.equal(after.rejected,1);
    assert.equal((await fresh(profile)).rejected,0,'Expired credential removed');
    console.log('Expired login removed after server rejection.');
    await after.login({op:'login',...credentials});
    const newer=privateText();
    const reset=await fetch(origin+'/club/auth',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},
      body:JSON.stringify({op:'recover',identity:coach,key:signup.recovery,password:newer})});
    assert.equal(reset.status,200);
    const revoked=await fresh(profile);
    assert.equal(revoked.user(),null);
    assert.equal(revoked.rejected,1);
    assert.equal((await fresh(profile)).rejected,0);
    console.log('Password reset invalidated and cleared the remembered account.');
    const discord=async(remember)=>{
      const context=browser();
      const start=await fresh(context);
      start.query('#club-remember').checked=remember;
      await start.run('discord()');
      const url=new URL(start.location.target);
      assert.equal(url.origin,origin);
      const r=await fetch(url,{redirect:'manual'});
      assert.equal(r.status,302);
      const state=new URL(r.headers.get('location')).searchParams.get('state');
      const cookie=r.headers.getSetCookie()[0].split(';')[0];
      const returned=await fetch(origin+'/auth/discord/callback?code=simulated&state='+encodeURIComponent(state),
        {redirect:'manual',headers:{cookie}});
      assert.equal(returned.status,302);
      const hash=new URL(returned.headers.get('location')).hash;
      const t=await fresh(context,start.sessionStorage,hash);
      if(!t.user())await t.login({op:'discord',handle:'FakeDiscord'},remember);
      assert.equal(t.user(),'FakeDiscord');
      assert.equal((await fresh(context)).user(),remember?'FakeDiscord':null,'Discord remember setting');
      assert.equal(start.sessionStorage.getItem('club-verifier'),null);
    };
    await discord(true);
    await discord(false);
    console.log('Fake Discord callback, username creation and existing account opt-out passed.');
  }finally{
    server.stdin.end();
    if(server.exitCode===null)await once(server,'exit');
    lines.close();
  }
}
test().catch(err=>{console.error(err.name,err.message.split('\n')[0],err.stack.split('\n').find(line=>line.includes('verify-club-session.cjs')));process.exitCode=1});
