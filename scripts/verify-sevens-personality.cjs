'use strict';
// Run with node scripts/verify-sevens-personality.cjs from any directory.
// No browser, credentials or native canvas packages required.
const assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs'),vm=require('node:vm');
const {execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'..');
const club=file=>path.join(root,'club',file);
const sheet=fs.readFileSync(club('art/personality.webp'));
assert.equal(sheet.toString('ascii',8,12),'WEBP');
assert.equal(sheet.readUInt32LE(4)+8,sheet.length);
assert.equal(sheet.toString('ascii',12,16),'VP8X');
assert.ok(sheet[20]&16,'gesture sheet needs alpha');
const width=1+sheet.readUIntLE(24,3),height=1+sheet.readUIntLE(27,3);
assert.deepEqual([width,height],[1024,1024]);
const specials=JSON.parse(execFileSync('python3',['-B','-c',`
import json,sys
sys.path.insert(0,'bot')
from club_league import catalog,legends
_,cards=catalog(*(json.load(open(n)) for n in ('current-season.json','data.json','champions.json')))
legends(cards)
print(json.dumps([dict(skin=c['foil'],editionId=c['id']) for c in cards.values() if c.get('foil')]))
`],{cwd:root,encoding:'utf8'}));
const frames=[],commands=[],actors=[],motion={matches:false};
let pending,depth=0,ready=0;
class Picture{
  set src(url){
    assert.equal(url.split('?')[0],'art/personality.webp');
    this.naturalWidth=width;this.naturalHeight=height;
    pending=()=>this.onload();
  }
}
const A=vm.runInNewContext(fs.readFileSync(club('personality.js'),'utf8')+'\n;SevensPersonality',{
  Image:Picture,matchMedia:()=>motion,Stadium:{football:()=>commands.push('football')}
});
const save=()=>{depth++};
const restore=()=>{assert.ok(--depth>=0,'unbalanced restore')};
const c=new Proxy({
  save,restore,globalAlpha:1,createRadialGradient:()=>({addColorStop(){}}),
  drawImage(image,x,y,w,h){
    assert.ok(x>=0&&y>=0&&x+w<=width&&y+h<=height);
    frames.push((x>>8)+4*(y>>8));
  }
},{get:(target,k)=>target[k]??((...args)=>{
  assert.ok(args.every(n=>typeof n!=='number'||Number.isFinite(n)),k);
  commands.push(k);
})});
const draw=(pen,suit,x,y,h,frame,pose,held,flip)=>{
  assert.ok([x,y,h,frame].every(Number.isFinite),pose);
  assert.ok(suit.finish,'avoid applying idle effects twice');
  actors.push([suit.skin,pose,held,flip,suit.recall,x,y]);
};
const kit=skin=>Object.freeze({skin});
assert.equal(A.ready(()=>ready++),false);
A.signature(c,kit('flavor'),0,0,.5,draw);
assert.ok(actors.length>0,'fallback pose while loading');
pending();
assert.ok(A.ready());assert.equal(ready,1);
function shots(skin,times,kind,clutch=true){
  actors.length=commands.length=frames.length=0;
  for(const t of times){
    const ok=kind?A.celebrate(c,kit(skin),kind,90,110,90,t,draw,clutch):A.signature(c,kit(skin),90,110,t,draw);
    assert.ok(ok,skin+' '+kind);assert.equal(depth,0,skin);
  }
  return frames.slice();
}
assert.deepEqual(shots('flavor',[0,.2,.45,1],'SACK'),[0,1,2,3]);
assert.deepEqual(shots('sealer',[0,.2,.38,1],'PICK'),[4,5,6,7]);
assert.deepEqual(shots('sealer',[1],'PICK',false),[]);
assert.deepEqual(shots('sealer',[1],'TD'),[]);
const turns=shots('tasmanian',Array.from({length:52},(_,i)=>i/60),'TD');
assert.deepEqual([...new Set(turns)].sort((a,b)=>a-b),[8,9,10,11,12,13,14,15]);
shots('storm',[0,.27,.81]);
assert.deepEqual(actors.map(a=>a[4]),[0,.5,1]);
const hit=()=>commands.push('catch');
commands.length=0;A.recall(c,.32,4,hit);
assert.equal(commands.at(-1),'catch');assert.ok(commands.includes('rotate'));assert.equal(depth,0);
commands.length=0;A.recall(c,1,4,hit);
assert.deepEqual(commands,['catch']);
for(const k of ['edenup','mr200','frames']){
  shots(k,[.3],'DROP');
  assert.ok(commands.includes('football')&&actors.length>1,k+' skips a frame on a drop');
}
assert.equal(A.celebrate(c,kit('storm'),'DROP',0,0,100,.34,draw),false);
assert.equal(A.celebrate(c,kit(null),'TD',0,0,100,.4,draw),false);
const near=Object.freeze({phase:1,lean:17,neck:0,nod:1,swing:.95,hip:-100,x:3,y:-10});
for(const u of specials){
  Object.freeze(u);
  assert.ok(A.signature(c,u,0,0,.57,draw),u.editionId);
  for(const kind of ['TD','PICK','SACK']){
    for(const age of [0,.2,.5,.84,1.13,1.55,1.85]){
      assert.ok(A.celebrate(c,u,kind,0,0,100,age,draw),u.editionId+' '+kind);
      assert.equal(depth,0);
    }
  }
  for(const pose of ['idle','run','pass'])A.motion(c,u,100,2,pose,false);
  const step=A.stride(u,near);
  assert.ok([step.lean,step.neck,step.nod,step.swing].every(Number.isFinite));
  assert.notEqual(step.swing,near.swing);
  for(const k of ['hip','x','y','phase'])assert.equal(step[k],near[k]);
  assert.equal(A.stride({...u,gear:{stride:'high'}},near),near);
}
motion.matches=true;
assert.deepEqual(shots('flavor',[.1,.8]),[2,2]);
assert.deepEqual(shots('sealer',[.1,.8]),[7,7]);
assert.equal(A.stride(kit('jd11'),near),near);
commands.length=0;A.recall(c,.2,3,hit);
assert.deepEqual(commands,['catch']);
assert.equal(depth,0);
console.log(specials.length,'editions, reactions, sprint joints, hammer arrival, reduced motion and atlas bounds verified.');
