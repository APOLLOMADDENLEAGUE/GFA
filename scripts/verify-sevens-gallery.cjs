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

// The same labels should appear on the card and in the server grades. A
// miniature modal exercises actual category switching without browser APIs.
const groups=run('Object.keys(ratingGroups)');
const controls=Array.from(groups,textContent=>({textContent,focus:noop,setAttribute(k,v){this[k]=v}}));
const area={innerHTML:''},compare={value:''},overview={innerHTML:''};
dialog.querySelectorAll=()=>controls;
dialog.querySelector=sel=>({'.sv-grade-list':area,'.sv-compare':compare,'.sv-rating-overview':overview})[sel]||controls[0];
for(const [id,start] of [['I:csn','Receiving'],['legend:storm','Passing'],['legend:kreck','Running'],
                         ['legend:sealer','Defense'],['legend:flavor','Line'],['legend:fear','Receiving']]){
  const c=catalog.cards[id];
  run(`inspect('${id}')`);
  assert.match(dialog.innerHTML,/sv-show-grades/);
  run(`playerRatings(L.cards['${id}'])`);
  assert.ok(dialog.innerHTML.includes('aria-pressed="true">'+start+'</button>'));
  const values={};
  for(const btn of controls){
    btn.onclick();
    assert.equal(btn['aria-pressed'],'true');
    assert.equal(controls.filter(b=>b['aria-pressed']==='true').length,1);
    for(const [,label,v] of area.innerHTML.matchAll(/data-grade="([^"]+)">\s*<strong>[^<]+<\/strong><b>(\d+)<\/b>/g)){
      assert.equal(values[label],undefined,'Repeated '+label);
      values[label]=Number(v);
    }
  }
  assert.equal(Object.keys(c.ratings).length,17);
  assert.deepEqual(values,{...c.attributes,...c.ratings,'Throw power':c.power??c.skill});
}
run("playerRatings(L.cards['I:csn'],423)");
assert.match(dialog.innerHTML,/data-a="asset" data-v="423"[^>]*>Back to card/);
console.log('Gameplay ratings, position defaults, categories and return to owned copy passed.');

// Comparing two cards preserves the active category, ownership and the
// original player's column. Hidden rewards must stay out of the picker.
run("playerRatings(L.cards['legend:sparks'],423)");
assert.match(dialog.innerHTML,/Deep threat/);
assert.doesNotMatch(dialog.innerHTML,/winter:|value="legend:sparks"/);
assert.match(dialog.innerHTML,/value="legend:bullfrog"/);
assert.match(dialog.innerHTML,/value="I:csn"/);
assert.equal([...dialog.innerHTML.matchAll(/<option value="[^"]+"/g)].length,
  Object.values(catalog.cards).filter(p=>p.drop!=='winter'&&p.id!=='legend:sparks').length);
compare.value='legend:bullfrog';
compare.onchange();
assert.match(overview.innerHTML,/Jump ball specialist/);
assert.match(overview.innerHTML,/aria-label="Sparks Speed 99".*aria-label="DongFrog Speed 92"/);
assert.match(area.innerHTML,/class="sv-higher" aria-label="DongFrog Contested catch 99"/);
assert.match(area.innerHTML,/aria-label="Sparks Contested catch 86"/);
controls.find(tab=>tab.textContent==='Running').onclick();
assert.match(area.innerHTML,/class="sv-higher" aria-label="DongFrog Jump 99"/);
compare.value='legend:yac';
compare.onchange();
assert.match(area.innerHTML,/class="sv-higher" aria-label="BonillaX Break tackle 99"/);
compare.value='';
compare.onchange();
assert.doesNotMatch(area.innerHTML,/sv-pair-row/);
assert.match(overview.innerHTML,/data-a="asset" data-v="423"/);
assert.match(area.innerHTML,/data-grade="Carrying"/);
assert.ok(run('filter="Jump ball specialist";results()').includes('legend:bullfrog'));
console.log('Card comparison, role search, highlighted winners and sealed rewards passed.');
