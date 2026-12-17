'use strict';
// Interact with the real match controls using authoritative snaps and local
// browser stand-ins. No browser dependencies, login or live game writes.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const fixture=JSON.parse(require('node:child_process').execFileSync('python3',['-B','-c',`
import json,sys
sys.path[:0]=['bot','bot/tests']
from sevens import Seven, BOOK
from test_sevens_balance import squad
g=Seven([squad(),squad()],False)
g.kickoff(0,'Open')
g.huddle()
def frame(side=0):
    return json.loads(json.dumps(dict(side=side,**g.view(side))))
data=dict(book=BOOK,pre=frame())
g.input(1,'defend',3)
data['press']=frame(1)
g.input(0,'release',1,dict(style=4,option=True))
g.input(0,'delivery',1)
data['set']=frame()
g.snap()
data['live']=frame()
g.input(0,'pump')
data['pump']=frame()
for i in range(8):g.tick(.05)
data['reset']=frame()
g.input(0,'run')
data['defense']=frame(1)
g.input(1,'wrap')
data['wrap']=frame(1)
print(json.dumps(data))
`],{cwd:root}));
const {book,pre,press,set,live,pump,reset,defense,wrap}=fixture;
const noop=()=>{},events={},sent=[],els=new Map(),audioContext=()=>null;
const button=(s,label,v='',cls='')=>`<button data-s="${s}" data-v="${v}" class="${cls}">${label}</button>`;
const node=()=>({
  style:{setProperty:noop},classList:{toggle:noop},setPointerCapture:noop,focus:noop,replaceWith:noop,remove:noop,
  controls:[],
  set innerHTML(html){
    this.content=html;
    this.controls=[...html.matchAll(/<button data-s="([^"]+)" data-v="([^"]*)"/g)].map(([,s,v])=>({
      dataset:{s,v},setAttribute(key,value){this[key]=value},insertAdjacentHTML(_pos,txt){this.keys=txt}
    }));
  },
  get innerHTML(){return this.content},
  querySelectorAll(q){return q==='[data-s]'?this.controls:[]},
  querySelector(q){return this.controls.find(b=>q==='[data-s="'+b.dataset.s+'"]'||q==='.sv-dash'&&b.dataset.s==='dash')}
});
const $=q=>{if(!els.has(q))els.set(q,node());return els.get(q)};
const panel=node();panel.querySelector=$;
const modal={open:false,close(){this.open=false},querySelector(q){
  return q==='.sv-adjust'||q==='.sv-cover-editor'?panel:this.open&&q.includes('.sv-cover-clock')?$('.sv-cover-clock'):null;
}};
const esc=str=>String(str).replaceAll('<','&lt;');
const cards=Array.from({length:7},(_,i)=>({name:'<WR '+i+'>'}));
const sides=['fang','ghost'].map(team=>({team,name:team,cards:cards.map((_,i)=>i)}));
let update,boothContext;
const context={L:{playbook:book,cards},esc,performance,logo:String,team:()=>({color:'#fff'}),SEVENS_VERSION:book.version,
  opt:(v,t,selected)=>'<option value="'+v+'"'+(selected?' selected':'')+'>'+esc(t)+'</option>',
  window:{addEventListener:(type,fn)=>events[type]=fn},document:{addEventListener:noop},modal,
  dialog:(_t,html)=>{panel.innerHTML=html;modal.open=true},
  sessionStorage:{removeItem:noop},localStorage:{getItem:k=>k==='gfa-seven-keys-1'?'{"arc":"Digit9","stiff":"KeyU","swim":"KeyB"}':null},
  SevensVenues:{info:()=>({id:'classic',name:'Practice'})},
  Stadium:{colors:['#ff0','#0ff','#f0f'],field:()=>({update:noop,stamp:noop,point:()=>[44,8]})},
  sevensBroadcast:()=>({update:noop,spotlight:{observe:noop}}),
  SevensBooth:{create:(...args)=>{boothContext=args[4];return {observe:noop}}},
  gameLink:(_entry,callback)=>{update=callback;return {readyState:1,send:data=>sent.push(JSON.parse(data))}}};
const {match,keys,books}=vm.runInNewContext(['coverage','party','playbooks','match'].map(name=>
  fs.readFileSync(path.join(root,'club',name+'.js'),'utf8')).join('\n')+'\n;({match:sevensMatch,keys:SevensKeys,books:SevensBooks})',context);
const game=match({querySelector:$},{button,sound:noop,animate:noop,assist:()=>true,volume:()=>true,audioContext},{kind:'demo'});
const key=code=>events.keydown({code,type:'keydown',preventDefault:noop,target:{matches:()=>false}});
const control=op=>$('.sv-buttons').querySelector('[data-s="'+op+'"]');
const take=(op,n=0)=>assert.deepEqual(sent.shift(),{op,n});
function tap(op,n){
  const b=control(op);assert(b&&!b.disabled,op);
  b.onpointerdown({button:0,preventDefault:noop});
  let blocked=false;b.onclick({detail:1,stopPropagation:()=>{blocked=true}});
  assert(blocked);take(op,n);assert.equal(sent.length,0);
}
update({...pre,sides});
assert.equal(boothContext,audioContext);
assert.equal(keys.action('Digit9'),'arc');
assert.equal(keys.action('KeyH'),'delivery');
assert.equal(keys.action('KeyU'),'stiff');
key('KeyM');assert(modal.open);
assert.doesNotMatch(panel.innerHTML,/<WR /);
assert.equal((panel.innerHTML.match(/name="release/g)||[]).length,3);
for(const [name,value] of Object.entries({release1:4,release2:0,release3:0,delivery:1,catch:'auto'}))$('[name="'+name+'"]').value=value;
for(const i of [1,2,3])$('[name="option'+i+'"]').checked=i===1;
$('button').onclick();take('delivery',1);
assert.deepEqual(sent.shift(),{op:'release',n:1,style:4,option:true});
update(set);assert.match($('.sv-hint').textContent,/Split.*Option/);
key('KeyM');assert.match(panel.innerHTML,/option1" checked/);
$('button').onclick();assert.equal(sent.length,0);
books.load=cb=>cb({form:0,play:1,routes:[[[6,10]]],releases:{1:[2,true]}});
game.click('load');assert.deepEqual(sent.splice(0).map(m=>m.op),['form','play','route','release']);
update({...set,trick:{id:2,name:'Double pass',phase:'set'}});game.click('adjust');
assert.doesNotMatch(panel.innerHTML,/name="release/);modal.close();
update(press);key('KeyM');assert.match(panel.innerHTML,/data-rule="jamRead"/);
const select=(rule,value)=>panel.onchange({target:{dataset:{rule},value}});
select('jamRead',3);take('jamRead',3);
select('shell',1);assert.equal(sent.shift().op,'scheme');assert.doesNotMatch(panel.innerHTML,/data-rule="jamRead"/);modal.close();
update(live);
assert.equal(live.qbMove.style,1);
assert.match($('.sv-buttons').innerHTML,/Sidearm/);
key('KeyH');take('delivery',-1);tap('delivery',-1);
key('KeyU');take('pump');tap('pump');
update(pump);assert(control('pump').disabled&&control('throw').disabled);
key('Digit1');key('KeyR');key('KeyH');key('KeyU');game.click('throw',1);assert.equal(sent.length,0);
update({...reset,readsLive:{2:'Slant'},heat:0});
assert.match($('.sv-hint').textContent,/WR2 · Slant/);
assert(control('pump').disabled&&!control('throw').disabled);
key('Digit1');take('throw',1);
update({...live,lockSlot:1});key('KeyU');key('KeyH');
assert(!control('pump')&&!control('delivery'));assert.equal(sent.length,0);
assert(defense.contact.canTackle);update(defense);
for(const [code,op] of Object.entries({KeyB:'wrap',KeyX:'hitstick',KeyC:'strip',KeyZ:'ankle'})){
  key(code);take(op);tap(op);
}
assert.equal(wrap.contact.tackles[0][1],'wrap');update(wrap);
assert(control('wrap').disabled&&control('ankle').disabled);
key('KeyB');game.click('strip');assert.equal(sent.length,0);
update({...defense,contact:{...defense.contact,canTackle:false,pile:[0,0,.2]}});
assert.match($('.sv-hint').textContent,/pile/);
key('ArrowRight');assert.equal(sent.shift().x,1);assert(!control('wrap'));
update({...defense,party:{slot:null,seat:null,watch:true,captain:false}});
assert($('.sv-drive').hidden);key('KeyB');game.click('wrap');assert.equal(sent.length,0);
console.log('Pre-snap releases, option restoration, press reads, delivery, pump lockout, tackles, pile motion, remaps and crowd audio hookup passed.');
