'use strict';
// Run from GFA repo: node scripts/verify-game-link.cjs. No real network, timers, accounts, or fees.
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const stages={0:'kickoff',4:'huddle',6:'live'};
const script = new vm.Script(fs.readFileSync('club/link.js', 'utf8')+'\nglobalThis.openGame=gameLink;', {filename:'club/link.js'});
const API = 'https://example.invalid/club/', LIVE = 'wss://example.invalid/club/live';
const ticket = 'simulated-opaque-ticket-12345678901234567890';
const paid = {kind:'solo',mode:'seven',sevens:11,team:'fang',home:'mine',token:'fake',paid:true};
const demo = {...paid,kind:'demo',home:'pink-kangaroos',drill:'lab',paid:false,token:''};
const frame = i => ({stage:stages[i],mode:'seven',type:'game',solo:true,demo:false,fee:25});
const rejection = {type:'error',message:'Not enough GFA coins for that.'};
const copy = x=>JSON.parse(JSON.stringify(x));
const settle = ()=>new Promise(r=>setImmediate(r));
function setup(request=demo,opts={}) {
  let time=0,id=0,seq=0,closed=0,ack=1;
  const tasks=new Map(),sockets=[],http=[],frames=[],status=[],errors=[];
  const schedule=(fn,ms,repeat,...args)=>{
    const n=++id; ms=Math.max(0,Number(ms)||0);
    tasks.set(n,{run:()=>fn(...args),when:time+ms,repeat:repeat?Math.max(1,ms):0});
    return n;
  };
  async function advance(ms){
    const until=time+ms;
    await settle();
    for(let cycle=0;;cycle++){
      assert(cycle<10000,'timer loop did not settle');
      const pair=[...tasks].sort((a,b)=>a[1].when-b[1].when)[0];
      if(!pair||pair[1].when>until)break;
      const [key,t]=pair;
      time=t.when;
      if(t.repeat)t.when+=t.repeat;else tasks.delete(key);
      t.run();
      await settle();
    }
    time=until;
    assert.deepEqual(errors,[]);
  }
  class WebSocket extends EventTarget{
    static CONNECTING=0;static OPEN=1;static CLOSING=2;static CLOSED=3;
    constructor(url){
      super();assert.equal(String(url),LIVE);
      if(opts.throwOnOpen)throw new Error('Socket unavailable');
      this.sent=[];this.readyState=0;this.url=url;sockets.push(this);
    }
    event(type,fields={}){
      const e=Object.assign(new Event(type),fields);
      this.dispatchEvent(e);this['on'+type]?.(e);
    }
    open(){this.readyState=1;this.event('open')}
    send(text){assert.equal(this.readyState,1,'send while not open');this.sent.push(JSON.parse(text))}
    receive(data){this.event('message',{data:JSON.stringify(data)})}
    drop(code=1006){
      this.readyState=3;
      this.event('close',{code,reason:'',wasClean:code!==1006});
    }
    close(code=1000){
      if(this.readyState>=2)return;
      this.readyState=2;queueMicrotask(()=>this.drop(code));
    }
  }
  async function mockFetch(url,init={}){
    const path=String(url).slice(API.length);
    if(!String(url).startsWith(API)||!['link','frame','input'].includes(path)||init.method!=='POST'){
      errors.push('Unexpected '+String(init.method)+' '+String(url));throw Error('Unexpected request');
    }
    const body=JSON.parse(init.body);
    http.push({path,body});
    if(http.length>2000)throw Error('poll storm');
    let payload={ok:true},code=200;
    if(path==='link'){
      if(opts.hangLink)return new Promise((_,reject)=>init.signal.addEventListener('abort',()=>reject(new DOMException('aborted','AbortError')),{once:true}));
      if(opts.waitForLink)await opts.waitForLink;
      if(opts.rejectLink){code=400;payload={error:rejection.message}}
      else payload={link:ticket,ack,frame:opts.reply??frame(4)};
    }else{
      if(path==='input'&&opts.lostInput){opts.lostInput=false;throw new Error('input receipt dropped')}
      if(body.link!==ticket)errors.push('wrong HTTP game ticket');
      if(path==='frame'){
        // Simulate long polling once there are no new frames to deliver.
        if(body.ack!==ack)errors.push('bad player frame acknowledgement');
        if(opts.polls?.length){
          const update=opts.polls.shift();
          if(update)ack++;
          payload={frame:update,ack};
        }
        else return new Promise((_,reject)=>init.signal?.addEventListener('abort',()=>reject(new DOMException('aborted','AbortError')),{once:true}));
      }
    }
    return {ok:code===200,status:code,json:async()=>copy(payload)};
  }
  const setTimeout=(fn,ms,...args)=>schedule(fn,ms,false,...args);
  const clearTimeout=n=>tasks.delete(n);
  class DateMock extends Date {static now(){return 1760000000000+time}}
  const random=()=> '10000000-0000-4000-9000-'+String(++seq).padStart(12,'0');
  const ctx=vm.createContext({WebSocket,API,console,random,crypto:{randomUUID:random},AbortController,DOMException,
    fetch:mockFetch,token:()=>request.token,SEVENS_VERSION:11,Date:DateMock,performance:{now:()=>time},
    setTimeout,clearTimeout,setInterval:(fn,ms,...a)=>schedule(fn,ms,true,...a),clearInterval:clearTimeout,
    navigator:{onLine:true},document:{hidden:false},queueMicrotask,URL,addEventListener(){},removeEventListener(){}});
  if(opts.https)ctx.location={href:'https://example.invalid/club/?connection=https#sevens'};
  if(opts.noWebSocket)delete ctx.WebSocket;
  ctx.crypto.getRandomValues=arr=>require('node:crypto').randomFillSync(arr);
  if(opts.noUUID)delete ctx.crypto.randomUUID;
  ctx.window=ctx;
  script.runInContext(ctx);
  const game=ctx.openGame(copy(request),m=>frames.push(copy(m)),()=>closed++,msg=>status.push(msg));
  return {game,ws:sockets[0],sockets,frames,http,status,advance,closed:()=>closed,entries:()=>http.filter(x=>x.path==='link').map(x=>x.body),
    commands:()=>http.filter(x=>x.path==='input').flatMap(x=>x.body.inputs)};
}
const tests=[];
function check(label,fn){tests.push([label,fn])}
for(const request of [demo,paid,{...paid,kind:'season',paid:false},...['dash','kick','read'].map(mode=>({mode,arcade:2,kind:'demo',token:'',paid:false}))]){
  check('WebSocket '+request.mode+' '+request.kind, async()=>{
    const x=setup(request);
    x.ws.open();await x.advance(30);
    assert.equal(x.ws.sent.length,1);
    for(const [k,v] of Object.entries(request))assert.equal(x.ws.sent[0][k],v,k);
    const first=request.mode==='seven'?frame(4):{type:'game',mode:request.mode,side:0,progress:[0,0]};
    x.ws.receive(first);await x.advance(6000);
    assert.equal(x.game.readyState,1);
    assert.equal(x.frames.length,1);assert.equal(x.frames[0].type,'game');
    assert.equal(x.http.length,0,'healthy game should never hit fallback');
    x.game.send(JSON.stringify({op:'snap',n:0}));
    assert.equal(x.ws.sent[1]?.op,'snap');x.game.close();
  });
}
check('Wait lobby holds without re-entering',async()=>{
  const x=setup({...paid,kind:'private'});
  x.ws.open();x.ws.receive({type:'wait',mode:'seven',code:'ABC123',fee:25});
  await x.advance(6000);assert.equal(x.entries().length,0);
  x.ws.receive(frame(0));assert.deepEqual(x.frames.map(f=>f.type),['wait','game']);x.game.close();
});
check('Handshake stuck, switch to HTTP once, poll, then deliver snap and dash',async()=>{
  const x=setup(demo,{polls:[null,frame(6)]});
  await x.advance(3200);assert.equal(x.entries().length,0);
  await x.advance(2400);assert.equal(x.entries().length,1);
  assert.deepEqual(x.frames.map(f=>f.stage),['huddle','live']);
  assert.equal(x.game.readyState,1);assert.equal(x.closed(),0);
  const commands=[{op:'snap',n:0},{op:'dash',n:0}];
  for(const cmd of commands)x.game.send(JSON.stringify(cmd));
  await x.advance(500);assert.deepEqual(x.commands(),commands);
  x.game.close();
});
check('No first reply after paid WS request, reuse admission marker, ignore late WS response',async()=>{
  const x=setup(paid);
  x.ws.open();await x.advance(5600);
  const [a]=x.ws.sent,[b]=x.entries();assert.equal(x.entries().length,1);
  assert.ok(a.attempt,'WebSocket must include an admission marker');
  assert.equal(b.attempt,a.attempt);assert.equal(b.kind,a.kind);assert.equal(b.paid,a.paid);
  x.ws.receive(frame(0));await x.advance(1800);
  assert.deepEqual(x.frames.map(f=>f.stage),['huddle']);
  assert.equal(x.entries().length,1);x.game.close();
});
check('Authenticated disconnect resumes without a second paid start',async()=>{
  const x=setup(paid);
  x.ws.open();x.ws.receive(frame(0));x.ws.drop();await x.advance(5900);
  assert.equal(x.entries().length,1);const [resume]=x.entries();
  assert.equal(resume.kind,'resume');assert.equal(resume.token,'fake');
  assert.deepEqual(x.frames.map(f=>f.stage),['kickoff','huddle']);x.game.close();
});
check('New device replaced connection, old device must not reconnect',async()=>{
  const x=setup(paid);
  x.ws.open();x.ws.receive(frame(0));x.ws.drop(4001);await x.advance(10000);
  assert.equal(x.entries().length,0);assert.equal(x.sockets.length,1);
  assert.equal(x.closed()+x.frames.filter(f=>f.type==='error').length,1);
});
check('Game rejection gets delivered once and never falls back',async()=>{
  const x=setup(paid);
  x.ws.open();x.ws.receive(rejection);x.ws.drop(1000);await x.advance(10000);
  assert.deepEqual(x.frames,[rejection]);assert.equal(x.entries().length,0);assert.equal(x.sockets.length,1);
});
check('Cancel before connection abandons the pending handshake',async()=>{
  const x=setup(paid);x.game.close();await x.advance(10000);
  assert.equal(x.http.length,0);assert.equal(x.frames.length,0);assert.equal(x.ws.sent.length,0);
});
check('Cancel during HTTP fallback ignores a late fetched game',async()=>{
  let release;const waitForLink=new Promise(resolve=>release=resolve);
  const x=setup(demo,{waitForLink});x.ws.drop();await x.advance(4600);
  assert.equal(x.entries().length,1);
  x.game.close();release();await x.advance(5000);
  assert.equal(x.frames.length,0);assert.equal(x.entries().length,1);
  assert.equal(x.http.filter(r=>r.path==='frame').length,0);
});
check('Unavailable WS constructor falls back to HTTP',async()=>{
  const x=setup(demo,{throwOnOpen:true});
  await x.advance(5100);assert.equal(x.frames[0]?.stage,'huddle');x.game.close();
});
check('No WebSocket global, still reaches huddle and sends controls',async()=>{
  const x=setup(demo,{noWebSocket:true});
  await x.advance(100);assert.equal(x.frames[0]?.stage,'huddle');
  x.game.send(JSON.stringify({op:'snap'}));await x.advance(100);
  assert.equal(x.commands()[0]?.op,'snap');x.game.close();
});
check('No randomUUID, generate admission marker with browser crypto',async()=>{
  const x=setup(paid,{noUUID:true});
  x.ws.open();await x.advance(5000);
  assert.ok(x.ws.sent[0].attempt);
  assert.equal(x.entries()[0]?.attempt,x.ws.sent[0].attempt);x.game.close();
});
check('Explicit HTTPS link starts immediately with no WebSocket attempt',async()=>{
  const x=setup(demo,{https:true});
  await x.advance(100);assert.equal(x.sockets.length,0);assert.equal(x.frames[0]?.stage,'huddle');x.game.close();
});
check('Stalled HTTPS admission exits after timeout without repeating a paid launch',async()=>{
  const x=setup(paid,{hangLink:true});await x.advance(12000);
  assert.equal(x.entries().length,1);assert.equal(x.closed(),1);
});
check('Lost HTTP controls receipt retries with identical sequence',async()=>{
  const x=setup(demo,{https:true,lostInput:true});await x.advance(20);
  x.game.send(JSON.stringify({op:'snap',n:0}));await x.advance(500);
  const writes=x.http.filter(h=>h.path==='input');
  assert.equal(writes.length,2);assert.ok(writes[0].body.seq);
  assert.deepEqual(writes[0].body,writes[1].body);x.game.close();
});
check('HTTP rejection does not retry an entry',async()=>{
  const x=setup(paid,{rejectLink:true});x.ws.drop();await x.advance(11000);
  assert.equal(x.entries().length,1);
  assert.equal(x.frames.filter(f=>f.type==='error').length+x.closed(),1);
});
(async()=>{
  let passed=0;
  for(const [label,fn] of tests){
    try{await fn();passed++;console.log('PASS',label)}
    catch(e){process.exitCode=1;console.log('FAIL',label,'\n',e.stack.slice(0,700))}
  }
  console.log('Game link checks',passed+'/'+tests.length);
})();
