'use strict';
// Exercise the production client actions with two coaches on an isolated Club API.
const {spawn}=require('node:child_process');
const {once}=require('node:events'),{createInterface}=require('node:readline');
const assert=require('node:assert/strict'),crypto=require('node:crypto'),fs=require('node:fs'),vm=require('node:vm');
const root=require('node:path').resolve(__dirname,'..');
const py=String.raw`
from aiohttp import web
import asyncio, json, sys, tempfile
from datetime import date
from pathlib import Path
from types import SimpleNamespace
sys.path.insert(0,"bot")
import club_store as store, competition
from club import Club, load_local
competition.local_day=lambda:date(2026,12,16)
async def main():
  with tempfile.TemporaryDirectory() as folder:
    club=Club(SimpleNamespace(db_path=Path(folder)/"local.db",secure=False,admin_ids=[]))
    league=load_local(Path.cwd())
    club.install(league,store.now())
    app=web.Application()
    app.router.add_route('*','/club/{path}',club.serve)
    runner=web.AppRunner(app)
    await runner.setup()
    await web.TCPSite(runner,'127.0.0.1',0).start()
    logins=[]
    with club.store.transaction() as db:
      for i,name in enumerate(("Swapper","Collector")):
        uid,_=store.create(db,name,discord=str(i+1))
        k=store.session(db,uid,'discord')
        logins.append(k)
        store.lineup_action(db,store.member(db,k),dict(team="pink-kangaroos",cards=["I:csn","I:lunar"]),league,"starter")
        if i==0:
          store.add_card(db,uid,"I:matteh")
          store.add_card(db,uid,"I:dong")
        else:
          roster=next(s["required"] for s in club.catalog["sets"] if s["id"]=="fang")
          for key in roster[1:]+["I:pulzy","I:csn"]:store.add_card(db,uid,key)
    print(json.dumps(dict(port=runner.addresses[0][1],logins=logins)),flush=True)
    await asyncio.to_thread(sys.stdin.readline)
    await runner.cleanup()
asyncio.run(main())
`;
function coach(origin,token){
  const nodes={},noop=()=>{};
  const query=k=>nodes[k]??={style:{},addEventListener:noop,querySelectorAll:()=>[],closest(){return this},
    querySelector:query,showModal(){this.open=true},close(){this.open=false}};
  const location={hostname:'127.0.0.1',origin,hash:'#trades'};
  const context=vm.createContext({crypto,fetch,location,window:{addEventListener:noop,scrollTo:noop},setTimeout:noop,clearTimeout:noop,
    document:{addEventListener:noop,querySelector:query},history:{pushState:(a,b,h)=>location.hash=h},
    sessionStorage:{getItem:()=>token},picks:noop,Arcade:{close:()=>true},Sevens:{close:()=>true,foilArt:()=>''}});
  const source=['club','exchange','competition'].map(n=>fs.readFileSync(root+'/club/'+n+'.js','utf8')).join('\n');
  vm.runInContext(source,context);
  return {run:code=>vm.runInContext(code,context),body:()=>query('#main').innerHTML,modal:()=>query('#modal').innerHTML,
    click:(op,arg='')=>context.click('ex-'+op,String(arg)),id:k=>vm.runInContext('me.inventory.find(x=>!x.bound&&x.card==='+JSON.stringify(k)+').id',context)};
}
(async()=>{
  const p=spawn('python3',['-c',py],{cwd:root,stdio:['pipe','pipe','inherit']});
  const rl=createInterface({input:p.stdout});
  try{
    const [msg]=await Promise.race([once(rl,'line'),once(p,'exit').then(()=>{throw Error('Local Club did not start')})]);
    const {port,logins}=JSON.parse(msg),[a,b]=logins.map(k=>coach('http://127.0.0.1:'+port,k));
    for(const u of [a,b]){
      await u.run("(async()=>{L=await api('catalog');await refresh();go('trades')})()");
      assert.match(u.body(),/Trade with a coach/);
      assert(!u.run("Object.keys(L.cards).some(k=>k.startsWith('winter:'))"));
      const winter=u.run('SevensCompetition.winter(btn)');
      assert(winter.includes('Mystery editions')&&!winter.includes('snowpack'));
    }
    const x=a.id('I:matteh'),y=b.id('I:csn');
    await a.run("SevensExchange.lookup('collector')");
    await a.click('choose','give.'+x);await a.click('choose','take.'+y);
    await a.click('review');assert.match(a.modal(),/Send offer to Collector/);
    assert(a.modal().includes('#'+x)&&a.modal().includes('#'+y));
    await a.click('confirm');assert.match(a.body(),/Withdraw offer/);
    await b.click('refresh');assert.match(b.body(),/Trades \(1\)/);
    await b.click('accept',b.run('me.trades[0].id'));
    assert.match(b.modal(),/Accept trade from Swapper/);
    assert(b.modal().indexOf('#'+y)<b.modal().indexOf('#'+x));
    await b.click('confirm');assert.equal(b.id('I:matteh'),x);
    await a.click('refresh');assert.equal(a.id('I:csn'),y);
    b.run("go('sets')");assert.equal((b.body().match(/View set/g)||[]).length,16);
    await b.click('roster','fang');assert.match(b.body(),/11 \/ 11 ready/);
    const pulzy=b.id('I:pulzy'),dupe=b.run("me.inventory.filter(x=>x.card==='I:pulzy').at(-1).id");
    assert.notEqual(dupe,pulzy);
    b.run("SevensExchange.copy({dataset:{copy:'I:pulzy'},value:"+dupe+"})");
    await b.click('submit','fang');assert.match(b.modal(),/11 cards will be removed/);
    assert(b.modal().includes('#'+dupe));
    await b.click('confirm');assert.match(b.modal(),/Set complete/);
    assert(b.id('legend:scrim'));assert.equal(b.id('I:pulzy'),pulzy);
    assert.match(b.body(),/Reward claimed/);assert.equal(b.run('me.lineup.length'),7);
    // Sell one traded copy, then verify a persistent alert and the combined ownership trail.
    await b.click('wish','I:csn');
    await a.run("action('list',{asset:"+y+",price:25,buyout:50,hours:1})");
    await b.click('refresh');
    assert.match(b.run("SevensExchange.alerts()"),/1 new/);
    await b.click('alerts');assert.match(b.body(),/1 new listing/);
    await b.click('read','I:csn');assert.equal(b.run("SevensExchange.alerts()"),'');
    await b.run("action('buyout',{id:S.market[0].id})");
    await b.click('history',y+'|I:csn');
    assert.match(b.modal(),/Highest sale/);assert.match(b.modal(),/Swapper/);assert.match(b.modal(),/Collector/);
    b.run("go('trades')");
    const z=a.id('I:dong');
    await a.click('lock',z);assert(a.run("me.inventory.find(x=>x.id==="+z+").locked"));
    await a.click('lock',z);assert(!a.run("me.inventory.find(x=>x.id==="+z+").locked"));
    await a.run("action('tradePost',{asset:"+z+",wanted:'I:csn'})");
    await b.click('view','board');assert.match(b.body(),/On your bench/);
    await b.click('offer',z);assert.match(b.body(),/Offer to Swapper/);
    await b.click('choose','give.'+pulzy);await b.click('review');await b.click('confirm');
    await a.click('refresh');assert.match(a.body(),/Counter/);
    await a.click('counter',a.run("me.trades[0].id"));
    await a.click('choose','take.'+pulzy);await a.click('choose','take.'+y);
    await a.click('review');assert.match(a.modal(),/Send counteroffer to Collector/);await a.click('confirm');
    await b.click('refresh');assert.match(b.body(),/Counteroffer/);
    await b.click('accept',b.run("me.trades[0].id"));await b.click('confirm');
    assert.equal(b.id('I:dong'),z);
    await a.click('refresh');assert.equal(a.id('I:csn'),y);
    assert.equal(a.run("me.tradePosts.length"),0);
    console.log('Club API + client passed sealed cards, two-way trade, 16 sets, duplicate choice, wishlist, history, locks, block and counteroffers.');
  }finally{rl.close();p.stdin.end('\n')}
})().catch(e=>{console.error(e);process.exitCode=1});
