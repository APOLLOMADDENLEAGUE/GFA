'use strict';
// Run with node scripts/verify-sevens-art.cjs. Read the same catalog used
// by the game without connecting to a service or touching an account.
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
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
const sources = order.filter(file=>['helmets.js','kits.js','editions.js','players.js','powers.js','stadium.js'].includes(file));
const {S,P,K,E} = vm.runInNewContext(sources.map(read).join('\n')+
  '\n;({S:Stadium,P:SevensPlayers,K:SevensKit,E:SevensEditions})',
  {team:()=>({color:'#831297',trim:'#ffffff'})});
const fingerprints=new Map();
function image(name, width, height){
  const data = fs.readFileSync(path.join(root,'club/art',name+'.webp'));
  assert.equal(data.toString('ascii',8,12),'WEBP',name);
  assert.equal(data.readUInt32LE(4)+8,data.length,name);
  if(width){
    assert.equal(data.toString('ascii',12,16),'VP8X',name);
    assert.ok(data[20]&16,name+' is missing alpha');
    assert.equal(1+data.readUIntLE(24,3),width,name);
    assert.equal(1+data.readUIntLE(27,3),height,name);
    const hash=createHash('sha256').update(data).digest('hex');
    assert.ok(!fingerprints.has(hash),name+' duplicates '+fingerprints.get(hash));
    fingerprints.set(hash,name);
  }
}
for(const sheet of ['helmets','uniform','eclipse-field','csn-field'])image(sheet);
image('mjolnir',108,138);
const unique = new Set(), sheets = new Set(['skill','power','woman','womanPower']);
const additions = new Set(['edenup','mr200','frames','sealer','kreck','tasmanian',
  'flavor','tech','next','fear','storm','jd11']);
const captain=S.uniform('pink-kangaroos',false,{},11,95,null,{id:'I:csn',role:'WR'});
captain.kit='#ff0066';
assert.equal(P.key(captain),'csn');
assert.equal(P.key({...captain,gear:{shell:'cherry'}}),'skill');
assert.equal(P.key({...captain,kit:'#f0f7ff'}),'skill');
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
  if(additions.has(c.foil)){
    assert.equal(kit.outfit,undefined,c.id);
    assert.equal(kit.kit,E.palettes[c.foil][0],c.id);
    assert.equal(u.kit,kit.kit,c.id);
    if(c.foil==='jd11')assert.equal(kit.num,'11');
    if(c.foil==='kreck')assert.equal(kit.num,'1');
  }
  if(['halloween','turkey','icczz'].includes(c.foil)){
    assert.equal(kit.art,undefined,c.id);
    shared++;
    continue;
  }
  const a=kit.art;
  assert.equal(a?.key,c.foil,c.id);
  assert.ok(!unique.has(a.key),c.id);
  unique.add(a.key);
  assert.ok(a.head.length===4 && a.body.length===2,c.id);
  sheets.add(a.key);
  const active=E.resolve({...u,awake:true});
  const alternate=['spot','confidence'].includes(c.foil);
  assert.equal(active.art?.key,alternate?c.foil+'Active':c.foil,c.id+' when awake');
  if(c.foil==='storm')assert.ok(active.awake);
  sheets.add(active.art.key);
}
for(const key of sheets){
  image('athletes/'+key,1024,1024);
  image('athletes/'+key+'-run',896,448);
}
// A full roster must resolve even when none of its images are cached.
// Catch an edition with files on disk but no registered sprint geometry.
const loads=new Map();
const runtime=vm.runInNewContext(sources.map(read).join('\n')+
  '\n;SevensPlayers',{Image:class{set src(url){this.file=url.split("?")[0];loads.set(this.file,this)}}});
for(const c of cards){
  const kit=S.uniform('test',false,{},c.num,c.ovr,c.foil,c);
  runtime.ready(kit,()=>{});
}
runtime.ready({...captain,role:'OL',model:'female',gear:{visor:'ice'}},()=>{});
for(const key of sheets)for(const suffix of ['','-run']){
  assert.ok(loads.has('art/athletes/'+key+suffix+'.webp'),key+suffix);
}
// Load just the raised pose and hammer. The glove has to paint over the
// grip in both directions. An open hand or a disabled power has no prop.
const metal='art/mjolnir.webp',body='art/athletes/storm.webp';
for(const [file,w,h] of [[metal,108,138],[body,1024,1024]]){
  const img=loads.get(file);
  assert.ok(img,file);
  img.naturalWidth=w;img.naturalHeight=h;img.onload();
}
const cole=cards.find(c=>c.foil==='storm');
const storm=S.uniform('test',false,{},cole.num,cole.ovr,cole.foil,cole);
const layers=[];
const ink=new Proxy({
  drawImage(img){layers.push(img.file)},
  createLinearGradient:()=>({addColorStop(){}}),
  createRadialGradient:()=>({addColorStop(){}})
},{get:(o,k)=>o[k]??(()=>{})});
for(const flip of [false,true]){
  for(const [awake,pose,held,grip] of [[true,'celebrate',true,true],[false,'celebrate',true,false],
    [true,'celebrate',false,false],[true,'pass',true,false],[true,'release',false,false]]){
    layers.length=0;
    assert.ok(runtime.draw(ink,{...storm,awake},96,2,pose,held,false,flip));
    assert.deepEqual(layers,grip?[metal,body]:[body]);
  }
}
for(const key of additions)assert.ok(unique.has(key),key+' needs its own model');
assert.equal(sheets.size,44);
assert.equal(unique.size,38);
assert.equal(shared,12);
console.log(regular,'regular,',shared,'shared tournament,',unique.size+1,'custom models,',sheets.size,'sheet pairs');
