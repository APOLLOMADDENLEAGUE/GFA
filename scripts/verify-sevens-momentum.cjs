'use strict';
// Replay the real broadcast observers against a frozen live feed. Athletics,
// score and timing are deliberately immutable here.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const source=file=>fs.readFileSync(path.resolve(__dirname,'../club',file+'.js'),'utf8');
const noop=()=>{},tag=()=>({children:[],append(...nodes){this.children.push(...nodes)},setAttribute:noop,dataset:{}});
const gradient=()=>({addColorStop:noop});
let draws=[],actors=0,clock=0,muted=false,reduced=false;
const paint=new Proxy({globalAlpha:1,createLinearGradient:gradient,createRadialGradient:gradient,
  createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
  drawImage(image,x,y,w,h){draws.push([y,h,this.globalAlpha])}
},{get:(obj,key)=>obj[key]??noop});
const document={hidden:false,createElement:t=>t==='canvas'?{getContext:()=>paint}:tag()};
const cards=Array.from({length:7},(_,i)=>({name:'Player '+i}));
const sides=[0,1].map(i=>({team:i,name:'Side '+i,cards:cards.map((_,k)=>k)}));
const ctx={document,window:{matchMedia:()=>({matches:reduced})},performance:{now:()=>clock},esc:String,
  clearTimeout:noop,setTimeout:noop,L:{cards},team:()=>({color:'#226677'}),
  SevensVenues:{info:()=>({src:''})},Stadium:{picture:noop,drawPlayer(){actors++}}};
const modules=['momentum','grandstand','booth','spotlight'].map(source).join('\n');
const {SevensMomentum:M,SevensBooth:B,SevensSpotlight:S}=vm.runInNewContext(modules+'\n;({SevensMomentum,SevensBooth,SevensSpotlight})',ctx);
let starts=0,cuts=0,buffers=0;
const gains=[];
const audio={
  state:'running',currentTime:0,
  createBuffer(channels,size,hz){
    buffers++;assert.equal(channels,2);assert.equal(size/hz,2);
    const samples=Array.from({length:channels},()=>new Float32Array(size));
    return {getChannelData:i=>samples[i]};
  },
  createBufferSource:()=>({connect:noop,start(){
    starts++;const data=this.buffer.getChannelData(0);
    assert.ok(data.every(x=>Number.isFinite(x)&&Math.abs(x)<=1));
    assert.ok(data.some(x=>x>.1));
  },stop(when){if(when===undefined)cuts++}}),
  createGain(){
    const ramp=[];gains.push(ramp);
    return {connect:noop,gain:{setValueAtTime:noop,linearRampToValueAtTime:value=>ramp.push(value)}};
  }
};
const host=tag(),desk=B.create(host,sides,()=>!muted,null,()=>audio);
const line=()=>host.children[0].children[1].textContent;
let prev;
function frame(stage,patch={}){
  clock+=5200;
  const g=Object.freeze({q:1,t:.8,side:0,attack:0,score:Object.freeze([0,0]),down:1,stage,...patch});
  desk.observe(g,prev,false);
  prev=g;return g;
}
function play(patch){frame('live');return frame('whistle',patch)}
frame('huddle');
const first=play({note:'First down  +21 yd'});
assert.equal(M.at(first).level,1);
frame('whistle',{note:'First down  +21 yd'});
assert.equal(starts,1);
const big=play({note:'First down  +34 yd'});
assert.equal(M.at(big).level,2);
const td=play({note:'Touchdown!  +6',score:[6,0],celebrate:[0,1,'TD']});
assert.equal(M.at(td).level,3);
assert.match(line(),/shaking/);
assert.ok(gains[0][0]<gains[1][0]&&gains[1][0]<gains[2][0]);
assert.equal(buffers,1,'crowd bed was generated more than once');
assert.equal(M.at(first).level,1,'a later snap rewrote the first reaction');
assert.equal(M.at({...td}).level,0,'no synthetic crowd replay from copied frames');
const pick=play({note:'Intercepted!',celebrate:[1,2,'PICK']});
assert.equal(M.at(pick).side,1);assert.match(line(),/sideline erupts/);
const next=frame('huddle');
assert.equal(M.at(next).side,1);
assert.equal(M.at(play({note:'Incomplete'})).level,2);
assert.equal(M.at(play({note:'Incomplete'})).level,1);
assert.equal(M.at(frame('halftime')).level,0);
assert.equal(starts,4);
muted=true;const playsBeforeMute=starts;
assert.equal(M.at(play({celebrate:[0,1,'TD']})).level,2);
assert.equal(starts,playsBeforeMute);assert.ok(cuts>=1);
muted=false;document.hidden=true;play({note:'First down  +21 yd'});document.hidden=false;
assert.equal(starts,playsBeforeMute);
const practice=play({drill:'duel',celebrate:[0,1,'TD']});
assert.equal(M.at(practice).level,0);assert.equal(starts,playsBeforeMute);
const decks=ctx.window.SevensGrandstand.create('classic',sides,true);
function draw(g,now){
  draws=[];
  decks.draw(paint,{g,now,W:740,X:x=>x*7.4,Y:y=>50+y*7,top:44,bottom:44});
  return draws;
}
const hot=draw(td,0);
assert.deepEqual(hot,draw(td,1300),'reduced motion should freeze the lights and stands');
assert.ok(hot.some(([y,h,a])=>h===33&&a>.5&&a<1),'scoring section lights');
assert.ok(draw(next,0).some(([y,h])=>y>=6*33+8*13&&h===13),'crowd ribbon');
assert.ok(draw(practice,0).every(([, ,a])=>a===1));
const paintSideline=g=>{
  actors=0;
  const clip=S.create(sides,sides.map(s=>s.cards),()=>false,()=>audio);
  clip.paint({width:900,height:450,getContext:()=>paint},g,0,null,0);
  return actors;
};
assert.equal(paintSideline(td),5);
assert.equal(paintSideline({...td}),2);
reduced=true;assert.equal(paintSideline(td),0);
const count=starts;
desk.finish({});play({note:'First down  +32 yd'});assert.equal(starts,count);
console.log('Momentum, crowd levels, sideline reactions, swings, decay, reduced motion, replay isolation and mute passed.');
