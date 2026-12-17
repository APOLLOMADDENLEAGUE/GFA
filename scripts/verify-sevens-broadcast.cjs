'use strict';
// Offline smoke test. Verify the presentation only reads the server's data.
// The media API stand-in checks start/stop, cancellation and format handling.
// Device encoders and the system share sheet still require a browser check.
const fs=require('node:fs'),assert=require('node:assert/strict'),vm=require('node:vm'),path=require('node:path');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
const order=read('club/index.html');
assert(order.includes('spotlight.js?')&&order.indexOf('spotlight.js?')<order.indexOf('broadcast.js?'));
let muted=false,reduced=false,raf,recording=false,clips=0,notes=0,visible=true,revoked=0;
const log=[];
const pen=new Proxy({createLinearGradient:()=>({addColorStop(){}}),createRadialGradient:()=>({addColorStop(){}}),
  fillText:t=>log.push(t)}, {get:(o,k)=>o[k]??(()=>{})});
class Element{
  constructor(tag){this.tag=tag;this.children=[];this.style={setProperty(){}};this.isConnected=true}
  getContext(){return pen}
  append(...items){this.children.push(...items)}
  setAttribute(){}
  replaceChildren(...items){this.children=items}
  remove(){this.isConnected=false}
  captureStream(){return {getTracks:()=>[{stop(){clips++}}]}}
}
class Recorder{
  static isTypeSupported(name){return name==='video/webm;codecs=vp8'}
  constructor(stream,{mimeType}){this.mimeType=mimeType}
  start(){this.state='recording';recording=true}
  stop(){
    recording=false;this.state='inactive';
    this.ondataavailable({data:new Blob(['mock-video'])});
    this.onstop();
  }
}
const node=tag=>new Element(tag);
const context={
  currentTime:5,state:'running',createOscillator(){return {
    frequency:{setValueAtTime(){},exponentialRampToValueAtTime(){}},
    connect:o=>o,start(){notes++},stop(){}}},createGain(){return {gain:{
    setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){}}}
};
const names=['Lunar','CSN','MvP','Mai','Sebb','Icczz','Pulzy'];
const L={teams:{test:{name:'Test Team',color:'#54cffd'}},champions:JSON.parse(read('champions.json')),
  cards:Object.fromEntries([...names,'Mvp'].map(name=>[name,{name,teams:['test'],ovr:92}])),
  playbook:{signatures:{'Twin Eclipse':{fx:'eclipse',color:'#ffcc32'}}}};
const sides=[0,1].map(i=>({team:'test',cards:names,gear:[],name:'Team '+i}));
const snapshot=JSON.stringify([L,sides]);
const source=read('club/spotlight.js')+'\n'+read('club/broadcast.js')+'\n;({SevensSpotlight,sevensBroadcast})';
const {SevensSpotlight,sevensBroadcast}=vm.runInNewContext(source,{
  L,esc:String,logo:()=>'',team:()=>L.teams.test,Blob,File,clearTimeout,setTimeout,performance,
  window:{MediaRecorder:Recorder,matchMedia:()=>({matches:reduced})},HTMLCanvasElement:Element,
  SevensVenues:{info:()=>({name:'Arena'}),current:()=>'classic'},
  Stadium:{uniform:()=>({}),drawPlayer(){},picture(){},field:()=>({update(){},stamp(){},paint(){}})},
  URL:{createObjectURL:()=>'/blob',revokeObjectURL:()=>revoked++},
  MutationObserver:class{observe(){}},navigator:{},document:{createElement:node,get hidden(){return !visible}},
  requestAnimationFrame:f=>{raf=f;return 1},cancelAnimationFrame:()=>{raf=null}
});
const links=keys=>SevensSpotlight.links(keys);
assert.match(links(names),/Moonshot/);
assert.match(links(names),/Shinigami/);
assert.match(links(names),/crest walkout/);
assert.doesNotMatch(links(['MvP','Mvp']),/Shinigami/);
assert.doesNotMatch(links(Array(7).fill('Lunar')),/crest walkout/);
const live={side:0,attack:0,stage:'live',q:1,t:0,runner:0,o:[[20,1],[50,1]],x:20,score:[0,0],fx:[[0,2,'Twin Eclipse']]};
const field=node('canvas');field.width=1000;field.height=500;field.parentElement=node('div');
const scene=()=>SevensSpotlight.create(sides,[names,names],()=>!muted,()=>context);
const shot=scene();
shot.observe(live);shot.observe({...live,t:.05},live);assert.equal(notes,4);
shot.paint(field,{...live,t:.55},1000,null,1000);assert(log.includes('TWIN ECLIPSE'));
muted=true;reduced=true;log.length=0;
const limited=scene();limited.observe(live);limited.paint(field,live,1000,null,1000);
assert.equal(notes,4);assert.equal(log.length,0);reduced=false;
const caught={...live,t:2,runner:1,catch:'Secure',fx:[]};
shot.observe(caught,live);shot.paint(field,{...caught,t:2.4},1000,null,1000);
assert(log.includes('MOONSHOT'));
const scored={...caught,stage:'whistle',score:[6,0],celebrate:[0,1,'TD'],highlight:'30 yd • Lunar → CSN',stats:[{},{}]};
shot.observe(scored,caught);shot.observe(scored,scored);
const interview=shot.desk.interview(scored);
assert.match(interview,/CSN/);assert.match(interview,/1 TD/);
const host=node('section');
const attach=()=>{
  shot.exportReel(host,[{frames:[live,caught,scored],label:'First score'},{frames:[caught,scored],label:'Second score'}]);
  return host.children.at(-1);
};
let bar=attach();const button=bar.children[0];button.onclick();assert(recording);
button.onclick();assert(!recording);assert.equal(clips,1);
button.onclick();visible=false;raf(100);assert(!recording);assert.equal(clips,2);visible=true;
button.onclick();for(let t=0;t<2000&&raf;t+=40)raf(200+t);
assert(log.includes('FIRST SCORE')&&log.includes('SECOND SCORE'));
assert(!recording);assert.match(bar.children[0].download,/\.webm$/);assert.equal(clips,3);
const panel=node('div'),slots={};
panel.querySelector=k=>slots[k]??=node('div');panel.querySelectorAll=()=>[];
const booth=sevensBroadcast(panel,sides,action=>'<button>'+action+'</button>');
for(const stage of ['call','choose','halftime']){
  booth.update({...live,stage,show:{captains:[[0,1,2],[0,1,2]],coin:'heads',winner:0,receiver:0,votes:[]},
    party:{watch:true,captain:false},yards:[0,0],stats:[{},{}]});
  assert.doesNotMatch(slots[stage==='halftime'?'.sv-vote':'.sv-toss'].innerHTML,/<button/);
}
assert.equal(snapshot,JSON.stringify([L,sides]));
console.log('Broadcast checks passed for chemistry, sound, motion, interviews, reel controls, spectator permissions and read-only rosters.');
