'use strict';
// Render the live catalog through the Club and Sevens UI with no account,
// remote services, or graphics driver. verify-sevens-art checks image files.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {execFileSync}=require('node:child_process');
const root=require('node:path').resolve(__dirname,'..');
const load=file=>fs.readFileSync(root+'/club/'+file+'.js','utf8');
const catalog=JSON.parse(execFileSync('python3',['-B','-c',`
import sys,json
from pathlib import Path
sys.path.insert(0,'bot')
from club import load_local
from sevens import BOOK
l=load_local(Path('.'))
print(json.dumps(dict(cards=l.cards,teams=l.teams,playbook=BOOK,current=l.current,gear={},
                      showcases=l.showcases,alltime=l.alltime)))
`],{cwd:root,maxBuffer:8*1024*1024}));
const noop=()=>{},events={};
const shell={setAttribute:noop,addEventListener:(type,handler)=>events[type]=handler,
  querySelector:()=>({style:{}}),querySelectorAll:()=>[]};
const dialog={addEventListener:noop,showModal(){this.open=true},close(){this.open=false}};
const context=vm.createContext({
  document:{addEventListener:noop,body:{append:noop,classList:{add:noop}},
    querySelector:s=>s==='#modal'?dialog:{},createElement:s=>s==='canvas'?{toDataURL:()=>''}:shell},
  window:{addEventListener:noop},localStorage:{getItem:()=>null},sessionStorage:{getItem:()=>null},
  location:{hostname:'localhost',hash:'#sevens'},performance,setInterval:noop,setTimeout:noop,
  matchMedia:()=>({matches:true}),cancelAnimationFrame:noop,requestAnimationFrame:noop,
  SevensCompetition:{mystery:()=>'<sealed>'},SevensVenues:{picker:()=>'',force:noop},
  SevensExchange:{hidden:c=>c.drop==='winter',tools:()=>''},
  Stadium:{picture:noop,uniform:()=>({}),banner:()=>noop,edition:noop},catalog
});
const run=code=>vm.runInContext(code,context);
run(load('club')+'\n'+load('sevens')+`
  L=catalog;S={competitions:{winter:{sealed:true}}};
  wireCard=()=>{};Sevens.open('legends');
`);
const gallery=shell.innerHTML;
assert.match(gallery,/Out of Position/);
assert.match(gallery,/Showtime/);
assert.ok(!gallery.includes('winter:')&&gallery.includes('<sealed>'));
const previews=new Set();
for(const tag of ['edenup','mr200','frames','sealer','kreck','tasmanian','flavor','tech','next','fear','storm','jd11']){
  const id='legend:'+tag,c=catalog.cards[id],power=catalog.playbook.signatures[c.signature];
  assert.equal(gallery.split('data-v="'+id+'"').length,2,id+' must appear exactly once');
  const button=run('card("'+id+'")');
  assert.ok(button.includes('art/covers/'+tag+'.webp?')&&button.includes('foil-'+tag),tag);
  if(tag==='kreck')assert.ok(button.includes('/club/art/philly.svg'));
  if(tag==='fear')assert.ok(button.includes('/assets/logo.png')&&button.includes('In Memory'));
  assert.ok(button.includes('data-series="'+c.series+'"'));
  run('inspect("'+id+'")');
  assert.ok(dialog.innerHTML.includes(power.name)&&dialog.innerHTML.includes(power.description),id);
  const key=dialog.innerHTML.match(/data-a="try-edition" data-v="([^"]+)"/)?.[1];
  assert.ok(key&&gallery.includes('data-s="try" data-v="'+key+'"'),id+' trial missing');
  previews.add(key);
  if(power.frames)assert.doesNotMatch(dialog.innerHTML,/Once per game/);
  if(power.yards)assert.doesNotMatch(dialog.innerHTML,/200 catches/);
}
assert.deepEqual([...previews].sort(),['breakout','champions','oop','tribute']);
for(const key of previews){
  run('Sevens.tryStars("'+key+'")');
  const html=shell.innerHTML;
  assert.match(html,/Start exhibition/);
  assert.ok(html.includes('value="'+key+'" selected'));
  assert.doesNotMatch(html,/id="sv-fee"/);
}
assert.match(run('card("legend:live")'),/live\.webp\?v=2/);
const jimmy=run('card("legend:glitch")');
assert.ok(jimmy.includes(catalog.teams.spartans.logo)&&!jimmy.includes(catalog.teams.apollo.logo));
assert.ok(run('filter="Out of Position";results()').includes('2 player editions'));
assert.ok(run('filter="Eden \'em";results()').includes('legend:edenup'));
console.log('Special card gallery, 12 powers, four exhibition lineups, team logos, search and sealed rewards passed.');
