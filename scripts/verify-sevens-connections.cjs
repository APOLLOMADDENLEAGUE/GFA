'use strict';
// Exercise the same catalog and huddle assignments the server sends to Club.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const L=JSON.parse(execFileSync('python3',['-B','-c',`
from pathlib import Path
import sys,json
sys.path.insert(0,'bot')
from club import load_local
from sevens import BOOK
from club_league import arrange
import showcase
from pairs import lineup
league=load_local(Path.cwd())
rows=[entry for entry in showcase.catalog(league) if entry['id'].startswith('pair-')]
cards={k:league.cards[k] for entry in rows for k in entry['lineup']}
links=[]
for r in rows:
    team=[cards[k] for k in reversed(r['lineup'])]
    links.append(lineup(arrange(team)))
print(json.dumps(dict(playbook=dict(pairs=BOOK['pairs']),showcase=rows,cards=cards,links=links)))
`],{encoding:'utf8'}));
const esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;');
const code=fs.readFileSync('club/connections.js','utf8');
const api=vm.runInNewContext(code+'\nSevensConnections',{L,esc});
const button=(action,title,path)=>'<button data-v="'+path+'">'+title+'</button>';
const guide=api.guide({button});
assert.equal(L.showcase.length,4);
assert.equal(guide.match(/Try this duo/g).length,4);
assert.equal(api.guide({progress:[],onlyLinked:true}),'');
let echoes=0;
const canvas=new Proxy({},{get:(obj,k)=>obj[k]||(()=>{})});
for(const [i,row] of L.showcase.entries()){
  const id=row.id.slice(5),name=L.playbook.pairs[id].name;
  assert.ok(guide.includes(esc(name))&&guide.includes('set/'+row.id));
  const cards=row.lineup.map(k=>L.cards[k]).reverse();
  const links=api.links(cards);
  assert.deepEqual(Object.fromEntries(links.map(r=>[r.id,[r.a,r.b]])),L.links[i]);
  const p={id,state:'ready',a:0,b:1};
  const g={side:0,attack:0,pairs:[p]};
  assert.ok(api.cues(g).ready[0].startsWith(name));
  assert.equal(api.cues({...g,side:1}).ready.length,0);
  assert.match(api.guide({progress:[p],onlyLinked:true}),/>Ready</);
  const fx={...p,age:.85,mark:4,hitAge:.05,slot:1};
  assert.equal(api.cues({...g,pairFx:[fx]}).active[0],name);
  for(const quiet of [true,false]){
    const alpha=api.linkFX(canvas,fx,{},100,100,72,3,'run',false,false,()=>echoes++,quiet);
    assert.ok(id==='hexxed'&&!quiet?alpha>.2&&alpha<.4:alpha===1);
  }
}
assert.equal(echoes,2);
let label;
const duel={result:'Swatted',point:[24,15],age:.4};
api.duel(canvas,{duel},x=>x,y=>y,45,12,960,540,x=>label=x,false);
assert.equal(label,'SWATTED');
api.duel(canvas,{duel:{...duel,result:'Caught',jump:'won'}},x=>x,y=>y,45,12,960,540,x=>label=x,true);
assert.equal(label,'WR WINS THE JUMP');
const html=fs.readFileSync('club/index.html','utf8');
for(const name of ['personality.js','connections.js','booth.js','skills.css','connections.css','booth.css']){
  const hash=require('node:crypto').createHash('sha256').update(fs.readFileSync('club/'+name)).digest('hex').slice(0,10);
  assert.ok(html.includes('"'+name+'?v='+hash+'"'),name+' cache version');
}
console.log('All four duos, assignment parity, ready and active cues, reduced motion and duel highlights passed.');
