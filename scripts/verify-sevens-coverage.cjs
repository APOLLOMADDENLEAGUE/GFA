'use strict';
// Run the client editor and in-game controls against the actual server playbook
// and huddle snapshots. No browser account, writes to Club, or network needed.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const read=file=>fs.readFileSync(path.join(root,'club',file),'utf8');
const {book,defense,held,offense,live,zone}=JSON.parse(require('node:child_process').execFileSync('python3',['-B','-c',`
import json,sys
sys.path.insert(0,'bot')
sys.path.insert(0,'bot/tests')
from sevens import Seven,BOOK
from test_sevens_balance import squad
g=Seven([squad(),squad()],False)
g.kickoff(0,'Open')
g.huddle(winding=True)
def show(i):
    return json.loads(json.dumps(dict(side=i,**g.view(i))))
data=dict(book=BOOK,defense=show(1))
g.input(0,'snap')
data.update(held=show(1),offense=show(0))
g.input(1,'ready')
for _ in range(20):
    g.tick(.05)
    if g.stage=='live':break
data['live']=show(1)
g=Seven([squad(),squad()],True)
g.practice('zone')
g.snap()
g.tick(.05)
data['zone']=show(0)
print(json.dumps(data))
`],{cwd:root}));
assert.equal(book.cover.length,8);assert.equal(held.waitDefense,true);
assert(!held.clockRunning);assert.equal(live.stage,'live');
const noop=()=>{},el=()=>({style:{setProperty:noop},classList:{toggle:noop},querySelectorAll:()=>[],querySelector:()=>null,
  focus:noop,replaceWith:noop,setPointerCapture:noop,getBoundingClientRect:()=>({width:100,height:100,left:0,top:0})});
const local=new Map(),nodes={},listeners={},out=[];
const storage={setItem:(k,v)=>local.set(k,v),getItem:k=>local.get(k)??null,removeItem:k=>local.delete(k)};
const $=q=>nodes[q]??=el(),panel=el(),clock=el();
panel.querySelector=q=>q==='.sv-cover-clock'?panel.innerHTML?.includes('sv-cover-clock')?clock:null:$(q);
const modal={open:false,close(){this.open=false},querySelector(q){
  if(q==='.sv-cover-editor')return panel;
  if(!this.html?.includes('sv-cover-live'))return null;
  return q==='.sv-cover-live .sv-cover-clock'?clock:q==='.sv-cover-live'?panel:null;
}};
const esc=t=>String(t??'').replaceAll('<','&lt;').replaceAll('"','&quot;');
const cards=Array.from({length:7},(_,i)=>({name:'<Test '+i+'>'}));
const sides=['fang','ghost'].map(team=>({team,name:team,cards:cards.map((c,i)=>i)}));
let client;
const ctx={L:{playbook:book,cards},window:{addEventListener:(name,f)=>listeners[name]=f,removeEventListener:noop},
  document:{addEventListener:noop,removeEventListener:noop},modal,dialog:(t,html)=>{modal.html=html;modal.open=true;panel.innerHTML=''},
  localStorage:storage,sessionStorage:storage,toast:assert.fail,confirm:()=>true,esc,performance,logo:String,team:()=>({color:'#fff'}),
  opt:(i,t,b)=>'<option value="'+i+'"'+(b?' selected':'')+'>'+esc(t)+'</option>',SEVENS_VERSION:book.version,
  Stadium:{field:()=>({update:noop,stamp:noop})},SevensVenues:{info:()=>({name:'Field',id:'classic'})},
  sevensBroadcast:()=>({update:noop,spotlight:{observe:noop}}),
  gameLink:(entry,message)=>client={message,readyState:1,send:s=>out.push(JSON.parse(s)),close:noop}};
const {cover,match}=vm.runInNewContext(['coverage.js','party.js','playbooks.js','powers.js','match.js'].map(read).join('\n')+'\n;({cover:SevensCoverage,match:sevensMatch})',ctx);
const change=(rule,v)=>panel.onchange({target:{dataset:{rule},value:String(v)}});
const command=command=>panel.onclick({target:{closest:()=>({dataset:{command}})}});
const type=value=>panel.oninput({target:{matches:()=>true,value}});
for(const n of [4,7]){
  const schemes=book.cover.map((c,i)=>cover.diagram(i,n));
  assert.equal(new Set(schemes).size,8);
  assert(schemes.every(s=>!s.match(/NaN|undefined/)));
  cover.library();change('size',n);change('shell',5);change('depth',-1);change('shade',1);
  assert.equal((panel.innerHTML.match(/data-rule="j/g)||[]).length,n);
  change('j0',1);change('t0',n-1);
  change('j1',6);change('t1',4);change('j2',2);change('j3',3);
  type('Robber <'+n+'>');command('save');
  assert(!panel.innerHTML.includes('Robber <'));
  change('saved',0);command('save');
  assert.equal(cover.read(n).length,1);
  assert.deepEqual(JSON.parse(JSON.stringify(cover.read(n)[0].jobs.slice(0,4))),[[1,n-1],[6,4],[2,0],[3,0]]);
  modal.close();
}
// Draw only the explicitly matched defenders in the new solo drill.
const lines=[];
const trace=(points,color,width,dash)=>{if(width<4)lines.push(JSON.stringify(points))};
assert.equal(zone.zonePairs.length,3);
cover.training(zone,zone.o,zone.d,trace);
assert.deepEqual(lines,zone.zonePairs.map(([i,j])=>JSON.stringify([zone.d[i],zone.o[j]])));
for(const patch of [{side:1},{party:{watch:true}},{drill:''},{ball:[48,25]},{stage:'whistle'}]){
  cover.training({...zone,...patch},zone.o,zone.d,assert.fail);
}
// Exercise the real thunder envelope without starting browser audio.
let soundOn=true,thunderCount=0;
const param={setValueAtTime:noop,linearRampToValueAtTime:noop,exponentialRampToValueAtTime:noop};
const node={connect:n=>n,frequency:param,gain:param,start:()=>thunderCount++};
const audio={state:'running',sampleRate:8000,currentTime:0,destination:{},
  createBuffer:(_,n)=>({getChannelData:()=>new Float32Array(n)}),
  createBufferSource:()=>({...node}),createGain:()=>({...node}),createBiquadFilter:()=>({...node})};
const opts={button:(s,label,v='')=>'<button data-s="'+s+'" data-v="'+v+'">'+label+'</button>',sound:noop,assist:()=>true,volume:()=>soundOn,audioContext:()=>audio,animate:noop};
const game=match({querySelector:$},opts,{kind:'demo'});
client.message({...defense,sides});
assert.equal(($('.sv-book').innerHTML.match(/data-s="defend"/g)||[]).length,8);
game.click('defend','5');
assert.deepEqual(out.pop(),{op:'defend',n:5});
assert(!$('.sv-drive').hidden);
assert.match($('.sv-buttons').innerHTML,/Assignments/);
game.click('assignments');
assert(modal.open&&!panel.innerHTML.includes('<Test '));
change('saved',0);
const scheme=out.pop();
assert.equal(scheme.op,'scheme');assert.equal(scheme.n,5);assert.equal(scheme.jobs.length,7);
assert.equal(scheme.shade,1);assert.equal(scheme.depth,-1);
change('j2',4);change('t2',0);
assert.deepEqual(out.pop(),{op:'assign',n:2,job:4,target:0});
client.message(held);
assert.match(clock.textContent,/Game clock held/);
command('lock');assert.equal(out.pop().op,'ready');assert(!modal.open);
const key=(code,type='keydown')=>listeners[type]({code,type,preventDefault:noop,target:{matches:()=>false}});
key('KeyQ');assert.equal(out.pop().op,'select');
key('ArrowLeft');
assert.equal(out.pop().x,-1);
client.message(live);
assert.equal(out.pop().x,-1);
key('ArrowLeft','keyup');assert.equal(out.pop().x,0);
client.message(defense);game.click('assignments');client.message(live);
assert(!modal.open);
client.message(offense);
assert.match($('.sv-desk').innerHTML,/Offense locked/);assert.equal($('.sv-actions').innerHTML,'');
// The captain can change hammer moves by key or tap until the play locks.
const storm={plays:2,mode:0,slot:null,age:null};
client.message({...offense,ready:false,waitDefense:false,storm});
assert.match($('.sv-desk').innerHTML,/data-s="hammer"/);
key('Digit2');assert.deepEqual(out.pop(),{op:'hammer',n:1});
game.click('hammer','2');assert.deepEqual(out.pop(),{op:'hammer',n:2});
client.message({...offense,storm:{...storm,mode:2}});
assert.doesNotMatch($('.sv-desk').innerHTML,/data-s="hammer"/);
client.message({...defense,storm:{...storm,mode:null}});
assert.doesNotMatch($('.sv-desk').innerHTML,/data-s="hammer"/);
assert.equal(thunderCount,1);
const strike={...live,storm:{...storm,mode:1,slot:3,age:0}};
client.message(strike);client.message(strike);
assert.equal(thunderCount,2); // Once per snap, even on repeated live packets.
soundOn=false;client.message(defense);client.message(strike);assert.equal(thunderCount,2);
const party={watch:false,slot:1,seat:1,captain:false,calls:[]};
client.message({...defense,selected:1,party});
assert(!$('.sv-drive').hidden&&!$('.sv-buttons').innerHTML.includes('Assignments'));
game.click('assignments');assert(!modal.open);
const stick=$('.sv-stick');stick.onpointerdown({pointerId:3,clientX:50,clientY:100});assert.equal(out.pop().y,1);
stick.onlostpointercapture({pointerId:3});assert.equal(out.pop().y,0);
client.message({...defense,party:{...party,watch:true,seat:null,slot:null},selected:null,plan:null,jobs:null,call:null});
assert($('.sv-drive').hidden);
cover.library();change('saved',0);command('remove');assert.equal(cover.read(7).length,0);assert.equal(cover.read(4).length,1);
storage.setItem('gfa-defenses-1',JSON.stringify([{...cover.read(4)[0],jobs:[[1,7],[4,99],[0,0],[1,0]]}]));
assert.equal(cover.read().length,0);
console.log('Eight defensive shells, 4v4 and 7v7 saves, man and zone edits, clock lock, continued movement, hammer choices and thunder, party controls and spectator restrictions passed.');
