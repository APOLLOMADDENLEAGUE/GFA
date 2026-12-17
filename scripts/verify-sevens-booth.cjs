'use strict';
// Replay representative *live* inputs into the booth with a deterministic
// clock and a speech stub. Nothing here talks to a browser or a real account.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const read=file=>fs.readFileSync(path.join(__dirname,'../club',file),'utf8');
const cards=['ColeWorld','CSN','Chazz','Eden','Resp','Seen','<Player>'].map(name=>({name}));
const sides=['Home','Away'].map(name=>({name,cards:cards.map((_,i)=>i)}));
let now=0,volume=true,cancelled=0;
const stored=new Map(),storage={getItem:k=>stored.get(k),setItem:(k,v)=>stored.set(k,v)};
const messages=[],local=[{localService:true,lang:'en-US',name:'A'},{localService:true,lang:'en-GB',name:'B'}];
const window={speechSynthesis:{speak:u=>messages.push(u),cancel:()=>cancelled++,getVoices:()=>local},
  SpeechSynthesisUtterance:class{constructor(line){this.text=line}}};
const tag=()=>({children:[],append(...children){this.children.push(...children)},setAttribute(a,b){this[a]=b},dataset:{}});
const me={id:123,handle:'Home'};
const ctx={me,L:{cards},document:{createElement:tag},window,localStorage:storage,
  setTimeout:()=>1,clearTimeout:()=>{},performance:{now:()=>now},esc:s=>String(s).replaceAll('<','&lt;')};
const desk=vm.runInNewContext(read('booth.js')+'\nSevensBooth',ctx);
const blank={q:1,time:50,side:0,attack:0,stage:'huddle',score:[0,0],down:1,catchId:0};
const button={parentElement:{querySelectorAll:()=>[]},closest:()=>null};
function game(teams=sides,rival=null){
  const grass=tag(),b=desk.create(grass,teams,()=>volume,rival),panel=grass.children[0];
  let g;
  const step=(next,delta=5000,paused=false)=>{
    const old=g;g={...blank,...next};now+=delta;
    const snapshot=JSON.stringify(g);
    b.observe(g,old,paused);
    assert.equal(JSON.stringify(g),snapshot,'commentary changed live state');
    return panel.hidden?'':panel.children[1].textContent;
  };
  return {b,step,panel,host:()=>panel.children[0].textContent};
}
const {b,step,panel,host}=game();
assert.match(b.settings(),/data-v="text" aria-pressed="true"/);
step({});
function reception(id,slot=1,kind='Catch & run',attempts=id){
  return {stage:'live',catchId:id,catchSlot:slot,catch:kind,stats:[{attempts},{}]};
}
assert.equal(step(reception(1)),'CSN AGAIN?!');
assert.equal(host(),'Marrero');
assert.equal(messages.length,0,'voices must be opt-in');
b.quiet();assert.ok(panel.hidden);
assert.equal(step(reception(1)),'','duplicate catch');
assert.match(step(reception(2)),/crowd/);
assert.match(step(reception(3)),/3 straight/);
assert.equal(host(),'Aidan');
assert.doesNotMatch(step(reception(4,1,'Catch & run',6)),/4 straight/,'a missed attempt resets streak');
assert.match(step(reception(5,2)),/CSN|C! S! N!/);
for(const [kind,text] of [['Moss',/HE JUST MOSSED HIM!/],['One-handed',/ONE HAND/],['Toe tap',/feet/],['Diving',/lays out/]]){
  step({});assert.match(step(reception(now,3,kind)),text);
}
step({});
const aerial={slot:3,defender:5,age:0,collision:true};
assert.match(step({...reception(now,3),duel:{...aerial,result:'Ripped back'}}),/ripped it right back/);
step({stage:'live'});
assert.match(step({stage:'whistle',duel:{...aerial,result:'Swatted'}}),/Seen bats it down/);
step({stage:'live'});
assert.match(step({stage:'whistle',duel:{...aerial,result:'Dropped'}}),/Midair contact/);
const beat=(id,type,side,slot)=>({id,type,side,slot,age:.04,clutch:false});
step({stage:'live'});
assert.match(step({stage:'whistle',beat:beat(1,'sack',1,4)}),/Somebody get this man some help. Resp/);
step({stage:'live'});
assert.match(step({stage:'whistle',beat:beat(2,'pick',1,5)}),/YOU CANNOT THROW THAT!/);
const loose=game();
loose.step({stage:'live'});
assert.match(loose.step({stage:'whistle',beat:{...beat(1,'recovery',1,4),note:'Lateral stolen!'}}),/Resp steals the lateral/);
loose.step({stage:'live'});
assert.match(loose.step({stage:'whistle',beat:{...beat(2,'recovery',0,3),note:'Fumble lost!'}}),/Eden recovers the fumble/);
loose.step({stage:'live'});assert.match(loose.step({stage:'whistle',note:'First down  +37 yd'}),/37 yards/);
step({stage:'live'});
assert.match(step({stage:'whistle',celebrate:[0,1,'TD'],score:[6,0]}),/TOUCHDOWN, CSN!/);
step({});
step(reception(now,3));
assert.match(step({stage:'whistle',beat:beat(3,'touchdown',0,3),score:[6,3],q:4},10),/Eden puts them in front/);
b.quiet();
assert.equal(step({stage:'whistle',beat:beat(3,'touchdown',0,3),score:[6,3],q:4}),'');
for(const [id,line] of Object.entries({thunder:'Thunder Down Under',chip:'Chip and drag',hexxed:'Hexxed Connection',dna:'Championship DNA'})){
  step({});const combo={stage:'live',pairFx:[{id,age:0,side:0}]};
  assert.ok(step(combo).includes(line));
  b.quiet();assert.equal(step(combo),'');
}
for(const [i,call] of [/Flea flicker/,/backwards/,/reverse/,/FAKED THE KICK/,/Hook and ladder/].entries()){
  step({});
  assert.match(step({stage:'live',trick:{id:i+1,phase:'exchange'},contact:{free:i===4?'pitch':null}}),call);
}
step({stage:'live'});assert.match(step({stage:'live',contact:{action:['slide',.05]}}),/faked the slide/);
step({});step(reception(now,6));assert.match(b.log(),/&lt;Player>/);assert.doesNotMatch(b.log(),/<Player>/);
assert.equal((b.log().match(/<div>/g)||[]).length,6,'short transcript');
b.set('voice',button);assert.equal(messages.length,1);
assert.equal(messages[0].voice,local[0]);b.quiet();assert.equal(cancelled,1);
step({stage:'live'});step({stage:'whistle',beat:beat(4,'pick',1,5)});
assert.equal(messages.at(-1).voice,local[1]);
step({});step(reception(now));assert.match(messages.at(-1).text,/C S N|crowd/);
const count=messages.length;
const lastCancel=cancelled;
volume=false;step({});
assert.equal(cancelled,lastCancel+1,'mute cancels a call already in progress');
b.set('voice',button);assert.equal(messages.length,count,'mute blocks the pause menu voice preview too');
assert.match(step(reception(now,3,'Toe tap')),/feet|toes/);assert.equal(messages.length,count);
volume=true;ctx.document.hidden=true;
step(reception(now));assert.equal(messages.length,count);assert.ok(panel.hidden);
ctx.document.hidden=false;
step(reception(now),5000,true);assert.equal(messages.length,count);
b.set('off',button);step(reception(now));assert.equal(messages.length,count);assert.ok(panel.hidden);
b.set('text',button);
b.finish({title:'Victory',score:[28,14]});b.finish({title:'Victory',score:[28,14]});
const switched=game([...sides].reverse());
assert.match(switched.step({stage:'kickoff',side:1}),/won the last meeting 28–14/);
switched.b.finish({title:'Opponent left',score:[3,7]});
for(const item of [{solo:true},{demo:true},{party:{watch:true}}]){
  const test=game();
  assert.doesNotMatch(test.step({stage:'kickoff',...item}),/28–14/);
  test.b.finish({title:'Defeat',score:[7,34]});
}
for(let i=0;i<2;i++){
  const test=game();
  assert.match(test.step({stage:'kickoff'}),/won the last meeting 28–14/);
  test.b.finish({title:'Victory',score:[28,14]});
}
assert.match(game().step({stage:'kickoff'}),/won 3 straight/);
me.id=555;assert.doesNotMatch(game().step({stage:'kickoff'}),/won 3/);
const initial=game();initial.step({});const before=new Map(stored);
me.id=888;initial.b.finish({title:'Victory',score:[41,21]});
assert.deepEqual(stored,before,'no history is written after changing accounts');
const reconnect=game();
const frame={stage:'live',catchId:9,catchSlot:1,fx:[[0,2,'High Point']],pairFx:[{id:'chip',side:0,age:.1}]};
assert.equal(reconnect.step(frame),'');
assert.equal(reconnect.step(frame),'');
window.speechSynthesis=null;
ctx.localStorage={getItem(){throw Error('private')},setItem(){throw Error('blocked')}};
const fallback=game(sides,{title:'Deep threat duel'});
assert.match(fallback.b.settings(),/Voice playback is unavailable/);
assert.match(fallback.step({stage:'kickoff'}),/Deep threat duel/);
fallback.b.finish({title:'Defeat',score:[7,14]});
console.log('Live booth, play reactions, streaks, commentary controls, replay suppression and local rematches passed.');
