'use strict';
// Exercise the browser draft against the actual server catalog and offer generator.
// No browser engine, club account, network, or saved game is needed.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const path=require('node:path'),root=path.join(__dirname,'..');
const read=file=>fs.readFileSync(path.join(root,'club',file),'utf8');
const picks=[0,2,1,0,2,1,2],seed=4294967295;
const {L,roster}=JSON.parse(require('node:child_process').execFileSync('python3',['-B','-c',`
import sys,json
from pathlib import Path
sys.path.insert(0,'bot')
from club import load_local
import showcase
from extra_modes import catalog,draft_roster
from sevens import BOOK
league=load_local(Path('.'))
menu=catalog(league)
print(json.dumps(dict(
 L=dict(extraModes=menu,showcase=showcase.catalog(league),showcases=league.showcases,teams=league.teams,cards=league.cards,alltime=league.alltime,playbook=BOOK,gear={},current=league.current),
 roster=draft_roster(league,menu['draft'],${seed},${JSON.stringify(picks)}))))
`],{cwd:root,maxBuffer:8*1024*1024}));
const store=()=>{const s=new Map();return {getItem:key=>s.get(key),setItem:(k,v)=>s.set(k,v),removeItem:k=>s.delete(k)}};
const window={sessionStorage:store(),localStorage:store()};
const load=()=>vm.runInNewContext(read('modes.js')+'\nSevensModes',{
    L,window,document:{getElementById:()=>null},crypto:{getRandomValues:b=>{b[0]=seed;return b}},
    esc:String,team:key=>L.teams[key]||{name:"GFA"},opt:String,card:key=>'<card>'+key+'</card>',logo:key=>L.teams[key].name
});
let menu=load(),request;
const click=v=>menu.click(v,()=>menu.page(),d=>{request={kind:'demo',...d}});
assert.equal((menu.page().match(/ex-tile/g)||[]).length,6);
click('draft');click('new');
for(const [i,pick] of picks.entries()){
  const offers=Array.from(menu.page().matchAll(/<card>(.*?)<\/card>/g),m=>m[1]);
  assert.equal(offers.length,3);
  assert.equal(offers[pick],roster[i]);
  click('pick-'+pick);
}
for(const [i,opponent] of L.extraModes.ladder.entries()){
  click('play');
  assert.equal(request.team,opponent.team);
  if(i)assert.equal(request.continuation,'ticket-'+i);
  else assert.deepEqual([...request.picks],picks);
  menu.enter(request,[{cards:roster}]);
  menu.finish(request,{continuation:opponent.boss?null:'ticket-'+(i+1),won:true});
  menu=load();
  click('draft');
  assert(menu.page().includes(opponent.boss?'Start a draft':'Win to advance'));
}
click('moment');click('story-0');
assert.equal(request.story,'i-r04-g03');
menu.finish(request,{won:true});
assert(menu.page().includes('✓ WON'));
for(const mode of ['mayhem','gauntlet','yard','night']){
  click(mode);click('play');assert.equal(request.variant,mode);
}
menu.finish(request,{won:true,reward:'ultraviolet'});
menu=load();
assert(menu.page().includes('Ultraviolet kit • On'));
const sides=[{},{}];
menu.enter({kind:'demo'},sides);
assert.equal(sides[0].neon,'ultraviolet');
assert.equal(menu.kit({},sides[0].neon).kit,'#c782ff');
click('ultraviolet');
assert(menu.page().includes('Ultraviolet kit • Off'));
console.log('Six mode menus, server draft parity, all six rounds, reloads and local uniform checked.');

// Run the actual delegated clicks, game exits and result screen in a single
// page lifetime. Opening the six tiles must never depend on a reload.
const noop=()=>{},events={},nodes={};
const shell={
  addEventListener:(type,handler)=>events[type]=handler,setAttribute:noop,
  querySelector:selector=>selector.startsWith('#')?null:(nodes[selector]??={style:{}}),querySelectorAll:()=>[]
};
const browser={localStorage:store(),sessionStorage:store(),addEventListener:noop,removeEventListener:noop};
let link;
const context={
  L,S:{competitions:{winter:{sealed:true}}},SEVENS_VERSION:L.playbook.version,me:null,window:browser,...browser,
  document:{createElement:()=>shell,body:{append:noop,classList:{add:noop}},
    getElementById:k=>k==='sevens'?shell:null,addEventListener:noop,removeEventListener:noop},
  modal:{open:false,addEventListener:noop,close:noop,querySelector:()=>null},location:{hash:'#sevens'},
  setInterval:noop,requestAnimationFrame:noop,cancelAnimationFrame:noop,matchMedia:()=>({matches:true}),performance,
  team:k=>L.teams[k]||{name:"GFA"},esc:String,logo:String,opt:String,card:String,crypto:{getRandomValues:b=>{b[0]=seed;return b}},
  toast:assert.fail,Stadium:{uniform:()=>({}),banner:()=>noop,picture:noop,field:()=>({update:noop,stamp:noop})},
  sevensBroadcast:()=>({update:noop,spotlight:{observe:noop,desk:{interview:noop,portrait:noop}}}),
  hasAbility:()=>false,SevensVenues:{picker:()=>'',info:()=>({name:'Stadium'}),camera:()=>'',force:noop},
  SevensExchange:{hidden:c=>c.drop==='winter',label:()=> 'Trades'},
  gameLink:(entry,message)=>link={entry,message,close:noop}
};
const game=vm.runInNewContext(['exchange.js','modes.js','coverage.js','showcase.js','match.js','sevens.js'].map(read).join('\n')+'\nSevens',context);
const act=(s,v='',html=shell.innerHTML)=>{
  assert(html.includes('data-s="'+s+'" data-v="'+v+'"'),'Missing '+s+'/'+v);
  events.click({target:{closest:()=>({dataset:{s,v}})}});
};
const choices=()=>assert.equal((shell.innerHTML.match(/class="ex-tile /g)||[]).length,6);
const launch=k=>{
  act('modes',k);
  if(k==='draft'){
    act('modes','new');
    for(const i of picks)act('modes','pick-'+i);
  }
  act('modes',k==='moment'?'story-0':'play');
  assert.equal(link.entry.variant,k);
  link.message({type:'state',side:0,solo:true,show:{},stats:[{},{}],stage:'intro',sides:['pink-kangaroos','fang'].map(team=>({team,cards:roster}))});
};
const finish=extra=>link.message({type:'end',title:'Final',detail:'Game over',stats:[{},{}],...extra});
game.open();
act('mode','modes');choices();
for(const k of ['moment','night','mayhem','yard','gauntlet','draft']){
  launch(k);finish({won:false});
  assert(shell.innerHTML.indexOf('All modes')<shell.innerHTML.indexOf('TEAM STATS'));
  act('mode','modes');choices();
}
launch('moment');finish({won:true});
act('modes','moment');assert.match(shell.innerHTML,/✓ WON/);
act('modes','all');choices();
launch('yard');finish();act('back');act('mode','modes');choices();
launch('gauntlet');finish({won:true,continuation:'advance'});
assert.match(shell.innerHTML,/Next round/);
act('modes','gauntlet');assert.match(shell.innerHTML,/Win to advance/);
act('modes','all');choices();
launch('night');act('pause');act('quit','',nodes['.sv-pause'].innerHTML);choices();
act('modes','gauntlet');act('modes','play');
assert.equal(link.entry.continuation,'advance');
act('exitmatch');choices();
console.log('Mode switching, replay, next round, main menu re-entry, end exhibition and cancelled launch passed without reloading.');
act('mode','showcase');
for(const row of L.showcase){
  if(!shell.innerHTML.includes('data-v="set/'+row.id+'"')){
    const first=L.showcase.find(q=>q.group===row.group);
    act('showcase','set/'+first.id);
  }
  act('showcase','set/'+row.id);
  assert(shell.innerHTML.includes(row.name));
}
act('showcase','set/what-if');
act('showcase','slot/4');act('showcase','slot/0');act('showcase','go');
assert.equal(link.entry.feature,'what-if');
assert.equal(link.entry.slots[0],'I:mvp');
assert.equal(link.entry.slots[4],'I:csn');
assert.equal(link.entry.paid,false);
act('exitmatch');
act('back');
for(const mode of ['sudden','redzone','lock']){
  act('mode','modes');act('format',mode);act('join','demo');
  assert.equal(link.entry.rules,mode==='lock'?'':mode);
  assert.equal(link.entry.lockSlot,mode==='lock'?1:null);
  assert.equal(link.entry.paid,false);
  act('exitmatch');
}
console.log('Showcase navigation, position swaps and free short formats checked.');
