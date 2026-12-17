'use strict';
// Exercise match.js with server play calls and controlled flight-clock samples.
// No account, network, timers or browser runtime needed.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'..');
const read=file=>fs.readFileSync(path.join(root,'club',file),'utf8');
const {book,pre,live,exchange,pocket,flight}=JSON.parse(execFileSync('python3',['-B','-c',`
import json,sys
sys.path[:0]=['bot','bot/tests']
from sevens import Seven,BOOK
from test_sevens_balance import squad
g=Seven([squad(),squad()],False)
g.kickoff(0,'Open')
g.huddle()
def frame():
    return json.loads(json.dumps(dict(side=0,**g.view(0))))
pre=frame()
g.snap()
live=frame()
g.huddle()
g.input(0,'trick',2)
g.snap()
exchange=frame()
for _ in range(14):g.tick(.05)
pocket=frame()
g.input(0,'throw',1)
print(json.dumps(dict(book=BOOK,pre=pre,live=live,exchange=exchange,pocket=pocket,flight=frame())))
`],{cwd:root}));
const noop=()=>{},events={},elements=new Map(),sent=[];
const button=(s,label,v='',cls='')=>`<button data-s="${s}" data-v="${v}" class="${cls}">${label}</button>`;
const panel=()=>({
  controls:[],style:{setProperty:noop},classList:{toggle:noop},setPointerCapture:noop,remove:noop,
  set innerHTML(html){
    this.content=html;
    this.controls=[...html.matchAll(/<button data-s="([^"]+)" data-v="([^"]*)"[^>]*>/g)].map(m=>({
      dataset:{s:m[1],v:m[2]},disabled:m[0].includes('disabled'),
      insertAdjacentHTML(_,text){this.keys=text},setAttribute(k,v){this[k]=v}
    }));
  },
  get innerHTML(){return this.content},
  querySelectorAll(q){return q==='[data-s]'?this.controls:[]},
  querySelector(q){return this.controls.find(b=>q==='[data-s="'+b.dataset.s+'"]'||q==='.sv-dash'&&b.dataset.s==='dash')||null}
});
const $=q=>{if(!elements.has(q))elements.set(q,panel());return elements.get(q)};
const cards=Array.from({length:7},(_,i)=>({name:'Receiver '+i}));
const sides=['fang','ghost'].map(team=>({team,name:team,cards:cards.map((_,i)=>i)}));
let update,paint,now=0;
const ctx={L:{playbook:book,cards},esc:String,logo:String,team:()=>({color:'#fff'}),
  performance:{now:()=>now},SEVENS_VERSION:book.version,
  window:{addEventListener:(k,fn)=>events[k]=fn,removeEventListener:noop},
  document:{addEventListener:noop,removeEventListener:noop},modal:{open:false,querySelector:()=>null},
  sessionStorage:{removeItem:noop},localStorage:{getItem:k=>k==='gfa-seven-keys-1'?'{"action":"Digit7"}':null},
  SevensVenues:{info:()=>({name:'Field',id:'classic'})},
  Stadium:{colors:['#fc0','#cf0','#0cf'],field:()=>({paint:noop,point:()=>[45,11],update:noop,stamp:noop})},
  sevensBroadcast:()=>({update:noop,spotlight:{observe:noop,paint:noop}}),
  gameLink:(_,msg)=>{update=msg;return {readyState:1,send:s=>sent.push(JSON.parse(s)),close:noop}}};
const {match,keys}=vm.runInNewContext(['coverage.js','party.js','playbooks.js','match.js'].map(read).join('\n')+
  '\n;({match:sevensMatch,keys:SevensKeys})',ctx);
const game=match({querySelector:$},{button,sound:noop,assist:()=>true,volume:()=>false,animate:fn=>paint=fn},{kind:'demo'});
const key=code=>events.keydown({code,type:'keydown',preventDefault:noop,target:{matches:()=>false}});
const last=(op,n=0)=>assert.deepEqual(sent.pop(),{op,n});
const tap=op=>{
  const b=$('.sv-buttons').querySelector('[data-s="'+op+'"]');
  assert.ok(b&&!b.disabled,op);
  let stopped=false;
  b.onpointerdown({button:0,preventDefault:noop});
  b.onclick({detail:1,stopPropagation(){stopped=true}});
  assert.ok(stopped,op+' click would have sent a duplicate');
  last(op);
};
// Saved bindings from before this release cannot silently steal a new action.
assert.equal(keys.action('Digit7'),'action');assert.equal(keys.action('Space'),'onehand');
assert.match(keys.list(),/Rip/);
const huddle={...pre,sides};
update(huddle);
assert.match($('.sv-book').innerHTML,/data-s="tricks"/);
key('KeyY');
assert.equal(($('.sv-book').innerHTML.match(/data-s="trick"/g)||[]).length,6);
assert.match($('.sv-book').innerHTML,/data-v="4" disabled/);
assert.equal(($('.sv-book').innerHTML.match(/<svg/g)||[]).length,5);
assert.doesNotMatch($('.sv-book').innerHTML,/NaN|undefined/);
key('Digit4');assert.equal(sent.length,0);
key('Digit2');last('trick',2);
assert.ok($('.sv-book').hidden);
const trick={id:2,name:'Double Pass',phase:'set',passer:2,ready:false};
update({...huddle,trick});
assert.match($('.sv-actions').innerHTML,/Clear trick/);
assert.doesNotMatch($('.sv-actions').innerHTML,/data-s="draw"/);
game.click('trick',0);last('trick');
update({...huddle,x:58,tricks:[1,2,3,4,5]});game.click('tricks');
game.click('trick',4);last('trick',4);
assert.equal(exchange.trick.phase,'exchange');update(exchange);
key('Digit1');key('KeyR');assert.equal(sent.length,0);
assert.equal(pocket.trick.ready,true);assert.equal(pocket.runner,2);
update(pocket);
const buttons=$('.sv-buttons');
assert.match(buttons.innerHTML,/data-s="throw" data-v="0"/);
key('Digit0');last('throw',0);
key('Digit2');assert.equal(sent.length,0);
key('Digit1');last('throw',1);
update({...pocket,lockSlot:0,trick:{...pocket.trick,ready:false}});
assert.match(buttons.innerHTML,/Call for pass/);
key('Digit7');last('callBall');
const party={seat:2,slot:2,captain:false,calls:[],watch:false};
update({...pocket,party});
const field=$('.sv-grass canvas'),e={pointerId:1,button:0,clientX:50,clientY:50};
field.onpointerdown(e);last('focus',1);field.onpointerup(e);assert.equal(sent.pop().op,'throw');
update({...pocket,party:{...party,seat:0,slot:0,captain:true},trick:{...trick,phase:'throw'}});
assert.doesNotMatch(buttons.innerHTML,/data-s="throw"/);
key('Digit0');assert.equal(sent.length,0);
assert.match(buttons.innerHTML,/Call for ball/);
key('Digit7');last('callBall');
assert.ok(flight.duel&&flight.contact.eta>0);
const pass={...flight,contact:{...flight.contact,eta:.22}};
update(pass);
assert.equal($('.sv-catch-clock strong').textContent,'Jump or dive');
assert.match(buttons.innerHTML,/One hand/);assert.match(buttons.innerHTML,/Toe tap/);
key('Space');last('onehand');key('Digit8');last('toe');
key('KeyE');last('catchDive');tap('catchDive');tap('jump');
now=60;paint(now);assert.equal($('.sv-catch-clock strong').textContent,'Rip now');
key('KeyF');last('rip');tap('rip');
update({...pass,duel:{rip:true}});
assert.ok(buttons.querySelector('[data-s="rip"]').disabled);
const defense={...pass,side:1,selected:1};
update(defense);assert.equal($('.sv-catch-clock strong').textContent,'Swat or pick');
key('KeyZ');last('swat');key('KeyX');last('pick');tap('pick');tap('swat');
update({...defense,ball:null,engaged:true});
key('KeyZ');last('swim');key('KeyX');last('spin');
update({...pass,lockSlot:3});
assert.ok($('.sv-catch-clock').hidden);key('KeyF');key('KeyE');assert.equal(sent.length,0);
update({...pass,contact:{free:'pitch',eta:.15}});
assert.ok($('.sv-catch-clock').hidden);assert.doesNotMatch(buttons.innerHTML,/data-s="jump"/);
update({...live,scramble:true,canSlide:true,contact:{ready:true,pitch:1}});
tap('slide');key('KeyN');last('slide');key('KeyO');last('pitch');key('KeyF');last('stiff');
update({...live,scramble:true,canSlide:false});
key('KeyN');assert.equal(sent.length,0);
update({...defense,party:{...party,watch:true,slot:null,seat:null}});
assert.ok($('.sv-drive').hidden&&$('.sv-catch-clock').hidden);
key('KeyZ');assert.equal(sent.length,0);
console.log('Trick calls, WR passing, QB target, catch timing, touches, remaps, party and spectator restrictions passed.');
