'use strict';
// Run with node scripts/verify-sevens-art.cjs. Read the same catalog used
// by the game without connecting to a service or touching an account.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {execFileSync} = require('node:child_process');
const root = path.resolve(__dirname,'..');
const read = file => fs.readFileSync(path.join(root,'club',file),'utf8');
const cards = JSON.parse(execFileSync('python3',['-B','-c',`
import json, sys
sys.path.insert(0,'bot')
from club_league import catalog, legends
_, cards = catalog(*(json.load(open(name, encoding='utf-8')) for name in
                     ('current-season.json', 'data.json', 'champions.json')))
legends(cards)
print(json.dumps([dict(id=c['id'], foil=c.get('foil'), name=c['name'], role=c['role'],
                       num=c.get('num'), ovr=c['ovr']) for c in cards.values()]))
`],{cwd:root,encoding:'utf8'}));
const order = [...read('index.html').matchAll(/<script defer src="([^"?]+)/g)].map(m=>m[1]);
const sources = order.filter(file=>['helmets.js','kits.js','editions.js','players.js','stadium.js'].includes(file));
const {S,P,K,E} = vm.runInNewContext(sources.map(read).join('\n')+
  '\n;({S:Stadium,P:SevensPlayers,K:SevensKit,E:SevensEditions})',
  {team:()=>({color:'#831297',trim:'#ffffff'})});
function image(name){
  const data = fs.readFileSync(path.join(root,'club/art',name+'.webp'));
  assert.equal(data.toString('ascii',8,12),'WEBP',name);
  assert.equal(data.readUInt32LE(4)+8,data.length,name);
}
for(const sheet of ['helmets','uniform','eclipse-field'])image(sheet);
const unique = new Set(), sheets = new Set();
let regular=0, shared=0;
for(const c of cards){
  const u=Object.freeze(S.uniform('test',false,{shell:'nova'},c.num,c.ovr,c.foil,c));
  if(!c.foil){
    assert.equal(u.gear.shell,'nova');
    assert.ok(K.key(u)&&P.key(u)===K.key(u),c.id);
    regular++;
    continue;
  }
  image(c.foil==='eclipse'?'eclipse-cover':'covers/'+c.id.split(':')[1]);
  assert.equal(P.key(u),c.foil);
  assert.equal(u.goldCleats,c.ovr>=99);
  assert.equal(Object.keys(u.gear).length,0);
  if(c.foil==='eclipse')continue;
  const kit=E.resolve(u);
  assert.equal(kit.skin,null,c.id);
  assert.ok(K.key(kit),c.id);
  if(['halloween','turkey','icczz'].includes(c.foil)){
    assert.equal(kit.art,undefined,c.id);
    shared++;
    continue;
  }
  const a=kit.art;
  assert.equal(a.key,c.foil);
  assert.ok(!unique.has(a.sheet+'/'+a.index),c.id);
  unique.add(a.sheet+'/'+a.index);
  assert.ok(a.index>=0 && a.index<a.offset && a.head.length===4 && a.body.length===2,c.id);
  sheets.add(a.sheet);
  if(['spot','confidence'].includes(c.foil)){
    const active=E.resolve({...u,awake:true}).art;
    assert.equal(active.key,c.foil+'Active');
    assert.notEqual(active.index,a.index);
  }
}
for(const sheet of sheets)image(sheet);
assert.equal(shared,12);
console.log(regular,'regular,',shared,'shared tournament,',unique.size+1,'custom models');
