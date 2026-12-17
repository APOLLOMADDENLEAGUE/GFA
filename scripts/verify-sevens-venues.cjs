'use strict';
// Offline checks for shop eligibility, server prices, account switching and
// temporary fields imposed by a featured mode. Run from any working directory.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const path=require('node:path'),root=path.join(__dirname,'..');
const read=file=>fs.readFileSync(path.join(root,'club',file),'utf8');
const keys=new Map(),calls=[];
const node={querySelector:()=>null,querySelectorAll:()=>[]};
const env={window:{},matchMedia:()=>({matches:false}),requestAnimationFrame(){},busy:false,
  toast(){},confirm:()=>true,
  localStorage:{getItem:k=>keys.get(k),setItem:(k,v)=>keys.set(k,v)},
  action:(op,{id,buy})=>{
    assert.equal(op,'venue');calls.push([id,buy]);
    if(buy)env.me.items.push('venue:'+id);
    env.me.venue=id;
  }};
const src=read('destinations.js')+'\n'+read('venues.js')+'\nSevensVenues';
const prices=JSON.parse(require('node:child_process').execFileSync('python3',['-B','-c',
  "import sys,json;sys.path.insert(0,'bot');from competition import VENUES;print(json.dumps(VENUES))"],{cwd:root}));
const V=vm.runInNewContext(src,env);
(async()=>{
  assert.equal((V.picker().match(/data-s="venue"/g)||[]).length,3);
  assert.equal((V.picker(true).match(/data-s="venue"/g)||[]).length,9);
  await V.choose(node,'reef');
  assert.equal(V.current(),'reef');
  await V.choose(node,'tokyo');
  assert.equal(V.current(),'reef');
  assert.equal(calls.length,0);
  env.me={id:1,items:[],venue:'classic'};
  for(const [id,price] of Object.entries(prices)){
    V.force(id);
    const world=V.info();
    assert.equal(world.id,id);
    assert.equal(world.price||0,price);
    const bytes=fs.readFileSync(path.join(root,'club',world.src.split('?')[0]));
    assert.equal(bytes.toString('ascii',8,12),'WEBP');
    assert.equal(bytes.readUInt32LE(4)+8,bytes.length);
    V.force(null);
    const start=V.current();
    if(price){
      await V.choose(node,id);
      assert.equal(V.current(),start);
      await V.buy(node,id);
      await V.buy(node,id);
      assert.equal(calls.filter(([k,b])=>k===id&&b).length,1);
    }
    await V.choose(node,id);
    assert.equal(V.current(),id);
  }
  assert.equal((V.picker().match(/data-s="venue"/g)||[]).length,9);
  V.style(node,'aurora');
  assert.notEqual(V.info().mode,'aurora');
  env.me.items.push('stadium:aurora');
  V.style(node,'aurora');
  assert.equal(V.info().mode,'aurora');
  V.force('valhalla');
  assert.equal(V.current(),'valhalla');
  V.force(null);
  assert.equal(V.info().mode,'aurora');
  env.me={id:2,items:[],venue:'moon'};
  assert.equal(V.current(),'moon');
  assert.notEqual(V.info().mode,'aurora');
  V.style(node,'winter');
  assert.equal(V.info().mode,'winter');
  console.log('Nine stadiums, tour, prices, previews, unlocks, styles and temporary mode venues passed.');
})().catch(err=>{console.error(err);process.exitCode=1});
