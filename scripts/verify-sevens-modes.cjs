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
from extra_modes import catalog,draft_roster
league=load_local(Path('.'))
menu=catalog(league)
print(json.dumps(dict(
 L=dict(extraModes=menu,teams=league.teams,cards=league.cards,alltime=league.alltime),
 roster=draft_roster(league,menu['draft'],${seed},${JSON.stringify(picks)}))))
`],{cwd:root,maxBuffer:8*1024*1024}));
const store=()=>{const s=new Map();return {getItem:key=>s.get(key),setItem:(k,v)=>s.set(k,v)}};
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
