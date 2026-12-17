'use strict';
// Execute the actual Clubhouse controller with a small in-memory Club session.
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const source=fs.readFileSync(path.resolve(__dirname,'../club/community.js'),'utf8');
const data={
  friends:[{state:'friends',handle:'River',kit:'demo',online:'Online'}],requests:0,invites:[],
  rooms:[{names:['Lake',''],size:2,counts:[1,0],live:false,viewers:0,watch:'BBBBBB',code:'AAAAAA'}],
  ranks:[],prizes:[{code:'cup:hill',label:'King of the Hill',detail:'Five wins',earned:1}],
  tasks:[{kind:'Commissioner',id:'event:12',goal:2,title:'<img src=x>',metric:'games',progress:2,prize:120,ends:12},
    {kind:'Pass',id:'season:1:1',goal:100,title:'100 coins',tier:1,progress:110,prize:100}],
  cards:[{asset:27,card:'qb',stats:{games:4,passYds:512,recYds:99,blk:2},owned:true}],
  h2h:[{handle:'River',kit:'demo',wins:3,losses:1,draws:0}],metrics:{games:'games completed'}
};
const B=(action,text,value)=>`<button data-s="${action}" data-v="${value}">${text}</button>`;
const noop=()=>{},nodes={},events=[],matches=[],actions=[];
const ctx=vm.createContext({queueMicrotask,window:{},me:null,busy:false,document:{
  addEventListener:noop,getElementById:id=>nodes[id]},sessionStorage:{getItem:()=>null},setInterval:fn=>ctx.tick=fn,
  toast:t=>events.push(t),modal:{open:false},fmt:String,coins:String,logo:String,dateTime:String,
  esc:t=>String(t).replaceAll('<','&lt;'),opt:String,confirm:()=>true,
  S:{competitions:{ranked:{season:1,ends:'2027-02-07'}}},
  L:{cards:{qb:{name:'Gunner',role:'QB',ovr:96}}},SevensExchange:{hidden:()=>false},
  api:async()=>data,action:async(op,payload)=>{actions.push({op,...payload});return {message:'Saved'}}
});
const community=vm.runInContext(source+'\nSevensCommunity',ctx);
const enter=()=>nodes['sv-community']={isConnected:true,querySelector:()=>null,contains:()=>false,innerHTML:''};
const settle=()=>new Promise(resolve=>setImmediate(resolve));
const click=v=>community.click(v,noop,(type,fields)=>matches.push({type,...fields}));
async function test(){
  assert.match(community.page(B),/Sign in/);
  ctx.me={id:1};
  assert.match(community.page(B),/Choose starters/);
  Object.assign(ctx.me,{handle:'Coach',admin:true,favorite:'demo',inventory:[{id:27,card:'qb'}]});
  const line={};
  const detail=nodes['ch-card-27']={isConnected:true,open:true,querySelector:()=>line};
  assert.match(community.cardStats(ctx.me.inventory[0]),/Copy #27/);
  await settle();
  await detail.ontoggle();
  assert.match(line.innerHTML,/512/);
  const host=enter();
  community.page(B);
  await settle();
  assert.match(host.innerHTML,/Invite 1v1/);
  await click('invite:River');
  assert.deepEqual(matches.pop(),{type:'party',community:true,paid:false,code:'',create:true,size:1,invite:'River'});
  await click('panel:rooms');
  assert.match(host.innerHTML,/watch:BBBBBB/);
  await click('watch:BBBBBB');
  assert.equal(matches.pop().watch,true);
  await click('away:AAAAAA');
  assert.equal(matches.pop().side,1);
  nodes['ch-size']={value:'7'};
  await click('public');
  assert.equal(matches.pop().size,7);
  await click('panel:challenges');
  assert.match(host.innerHTML,/Create a commissioner challenge/);
  assert.match(host.innerHTML,/&lt;img/);
  assert.doesNotMatch(host.innerHTML,/<img src=x>/);
  await click('panel:pass');
  assert.match(host.innerHTML,/110 XP/);
  await click('claim:season:1:1');
  assert.deepEqual(actions.pop(),{op:'clubhouse',task:'claim',code:'season:1:1'});
  await click('panel:trophies');
  assert.match(host.innerHTML,/King of the Hill/);
  await click('panel:stats');
  assert.match(host.innerHTML,/512/);
  assert.match(host.innerHTML,/3 W · 1 L/);
  await click('stats:defense');
  assert.match(host.innerHTML,/Block wins/);
  assert.match(host.innerHTML,/Tackle assists/);
  assert.match(host.innerHTML,/Forced fumbles/);
  await click('stats:rushing');
  assert.match(host.innerHTML,/99/);
  const before=host.innerHTML;
  let resolve;
  ctx.api=()=>new Promise(done=>resolve=done);
  community.page(B);
  await settle();
  host.isConnected=false;
  delete nodes['sv-community'];
  resolve({...data,cards:[]});
  await settle();
  assert.equal(host.innerHTML,before,'A late response cannot overwrite another screen');
  ctx.api=async()=>({...data,invites:[{host:'River',code:'AAAAAA'}]});
  await ctx.tick();
  await ctx.tick();
  assert.equal(events.filter(t=>t.includes('invited')).length,1);
  ctx.me={id:2,handle:'NewCoach',favorite:'demo',inventory:[]};
  const next=enter();
  community.page(B);
  await settle();
  assert.match(next.innerHTML,/Join now/);
  await click('panel:challenges');
  assert.doesNotMatch(next.innerHTML,/Publish challenge/);
  ctx.api=async()=>{ctx.me=null;throw new Error('Sign in to continue.')};
  await ctx.tick();
  assert.match(next.innerHTML,/Sign in/);
  assert.doesNotMatch(next.innerHTML,/Claim/);
  console.log('Clubhouse sign-in, friends, matches, progress, privacy and stale navigation passed.');
}
test().catch(e=>{console.error(e);process.exitCode=1});
