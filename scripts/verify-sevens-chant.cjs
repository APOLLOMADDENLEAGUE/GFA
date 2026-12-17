'use strict';
// Exercise both live match observers with an in-memory Web Audio sink.
// No browser, accounts or network requests are required.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const file=name=>path.resolve(__dirname,'../club',name);
const read=name=>fs.readFileSync(file(name),'utf8');
const L={teams:{},playbook:{signatures:{}},cards:{}};
for(const name of ['Echo','Foxtrot','Taylor'])L.cards[name]={name};
for(const id of ['I:csn','winter:csn','legend:chazz','2:chazz','3:chazz','4:chazz'])
  L.cards[id]={name:id.endsWith('csn')?'CSN':'Chazz'};
const sides=[{cards:['Echo','I:csn','3:chazz','Taylor','4:chazz']},
  {cards:['Foxtrot','2:chazz','legend:chazz','winter:csn','Taylor']}];
const noop=()=>{};
let decoded=0,plays=0,stopped=0,muted=false,receive;
const context={state:'running',async decodeAudioData(bytes){
  assert.equal(bytes.subarray(0,3).toString(),'ID3');
  decoded++;return bytes;
},createBufferSource:()=>({start(){assert(this.buffer);plays++},stop(){stopped++},connect:g=>g}),
  createGain:()=>({gain:{},connect:noop})};
const window={matchMedia:()=>({matches:true}),addEventListener:noop};
const {SevensSpotlight:scene,SevensIsland:island}=vm.runInNewContext(
  read('spotlight.js')+'\n'+read('island.js')+'\n;({SevensSpotlight,SevensIsland})',{
    window,L,SevensVenues:{info:noop},fetch:async url=>({ok:true,arrayBuffer:()=>fs.readFileSync(file(url.split('?')[0]))}),
    S:{},token:noop,esc:String,AbortController,cancelAnimationFrame:noop,requestAnimationFrame:noop,clearInterval:noop,
    setInterval:noop,performance,sessionStorage:{setItem:noop},Stadium:{uniform:noop},
    gameLink:(_,onMessage)=>{receive=onMessage}
  });
async function test(){
  const view=scene.create(sides,[[],[]],()=>!muted,()=>context);
  let old={stage:'huddle',catchId:0};
  async function frame(catchId,attack,catchSlot,stage='live',runner=catchSlot){
    const g={catchId,attack,catchSlot,runner,stage,catch:'Catch',t:1};
    view.observe(g,old);old=g;await new Promise(resolve=>setImmediate(resolve));
  }
  await frame(1,0,1);
  await frame(1,0,1);
  await frame(1,0,1,'whistle');
  assert.equal(plays,1,'Repeated snapshots of one catch');
  await frame(2,1,2,'whistle');
  assert.equal(plays,2,'Touchdown with no live catch frame');
  await frame(3,0,3,'live',1);
  assert.equal(plays,2,'A lateral to CSN is not a reception');
  await frame(4,1,3,'live',4);
  assert.equal(plays,3,'Credit the receiver after he pitches the ball');
  for(const [id,side,slot] of [[5,1,1],[6,0,2],[7,0,4]])await frame(id,side,slot);
  assert.equal(plays,6,'All Chazz archive editions');
  assert.equal(decoded,1);
  muted=true;scene.stopChant();
  assert.equal(stopped,6);
  await frame(8,0,1);
  muted=false;
  await frame(8,0,1);
  assert.equal(plays,6,'Unmuting does not replay a muted catch');

  const calls=[];
  const host={querySelector(){return this},querySelectorAll:()=>[],children:[],style:{},classList:{toggle:noop},addEventListener:noop};
  island.open(host,noop,true,event=>calls.push(event));
  const game={type:'game',side:0,wr:0,rep:1,p:[[0,0],[0,0]],jump:[-1,-1],burst:[-1,-1]};
  receive({...game,stage:'set',sides:[{look:'I:csn'},{look:'Taylor'}]});
  for(const [wr,owner,points] of [[0,0,1],[0,0,2],[0,1,1],[1,1,1],[1,0,1],[0,null,0]]){
    receive({...game,wr,stage:'live'});
    const review={...game,wr,stage:'review',last:{points,owner}};
    receive(review);receive(review);
  }
  assert.equal(calls.filter(k=>k==='csn').length,2,'Island receptions and TDs, excluding picks and breakups');
  console.log('CSN chants passed for standard, winter, legend, archives, Island, deduplication and mute.');
}
test().catch(e=>{console.error(e);process.exitCode=1});
