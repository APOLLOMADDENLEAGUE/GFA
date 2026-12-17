'use strict';
// Check the same atlas joints used on the field, plus live action routing.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const read=name=>fs.readFileSync(path.join(__dirname,'..','club',name+'.js'),'utf8');
const uploads=new Map(),actors=[];
let depth=0,elbows=0,leather=0;
const finite=args=>assert(args.every(x=>typeof x!=='number'||Number.isFinite(x)));
const pixels=(w,h)=>({data:new Uint8ClampedArray(w*h*4)});
const gradient=()=>({addColorStop(){}});
const c=new Proxy({
  save(){depth++},restore(){assert(--depth>=0)},clip(){elbows++},
  ellipse(...args){finite(args);if(args[2]===17&&args[3]===10)leather++},
  createLinearGradient:gradient,createRadialGradient:gradient,
  getImageData:(x,y,w,h)=>pixels(w,h),createImageData:pixels,measureText:()=>({width:30})
},{get:(o,k)=>o[k]??((...args)=>finite(args))});
const canvas=()=>({clientWidth:840,clientHeight:444,getContext:()=>c});
const env={
  L:{cards:{qb:{name:'QB',role:'QB',ovr:81}},playbook:{}},
  team:()=>({name:'Team',color:'#891153',trim:'#ffffff'}),
  SevensHelmets:{loaded:()=>true,ready:()=>{},draw:()=>{}},
  SevensGrandstand:{create:()=>({draw(){}})},SevensAtmosphere:{create:()=>({sky(){},ground(){},overlay(){}})},
  Image:class{set src(url){uploads.set(url.split('?')[0],this)}},
  document:{createElement:canvas},localStorage:{getItem:()=>null},matchMedia:()=>({matches:false})
};
env.window=env;
const {S,R,P}=vm.runInNewContext(['kits','editions','players','destinations','venues','stadium'].map(read).join('\n')+
  '\n;({S:Stadium,R:SevensStride,P:SevensPlayers})',env);
const arms=new Set();
for(const style of [1,2,3]){
  for(const phase of ['windup','release','pump']){
    for(let i=0;i<=30;i++){
      const [near,far]=R.throwPose({style,phase,progress:i/30});
      for(const p of [near,far]){
        assert(Math.abs(Math.hypot(p.kx,p.ky-near.hip)-49)<1e-5);
        assert(Math.abs(Math.hypot(p.x-p.kx,p.y-p.ky)-46)<1e-5);
      }
      assert.equal(near.delivery.held,phase!=='release');
      if(phase==='windup'&&i===30){
        assert.equal(near.delivery.lift,style===2?60:0);
        arms.add(near.delivery.upper);
      }
    }
  }
}
assert.equal(arms.size,3);
for(const skin of [null,'shaq','storm','eclipse']){
  const suit=S.uniform('test',false,{},12,90,skin,{id:skin||'qb',role:'QB'});
  P.ready(suit,()=>{});
  const id=skin==='eclipse'?'art/eclipse-field.webp':'art/athletes/'+(skin||'skill')+'-run.webp';
  const sheet=uploads.get(id);assert(sheet,id);
  sheet.naturalWidth=skin==='eclipse'?1680:896;sheet.naturalHeight=skin==='eclipse'?1120:448;sheet.onload();
  for(const phase of ['pump','windup','release']){
    elbows=leather=0;
    const qbMotion={phase,style:2,progress:.65};
    S.drawPlayer(c,{...suit,qbMotion},100,150,75,0,'deliver',phase!=='release');
    assert.equal(depth,0);
    assert.equal(elbows,2,'split the same painted arm at the elbow');
    assert.equal(leather,phase==='release'?0:1,'exactly one ball before release');
  }
}
P.draw=(ctx,kit,h,t,pose,held,dive)=>{actors.push({pose,held,dive});return true};
const sides=[0,1].map(()=>({team:'test',cards:['qb'],gear:[]}));
const field=S.field(canvas(),sides);
function sample(qbMove,contact){
  actors.length=0;
  field.update({stage:'live',side:0,attack:0,runner:0,t:.1,x:25,line:45,down:1,
    o:[[20,25]],d:[[22,27]],qbMove,contact,effects:[],eligible:[],moves:{}});
  field.stamp(100);field.paint(110);
  return actors;
}
assert(sample({phase:'windup',style:1,length:.07,age:.03},{}).some(a=>a.pose==='deliver'&&a.held));
for(const [kind,pose] of [['ankle','block'],['strip','swim'],['hitstick','block'],['wrap','block']]){
  const db=sample(null,{tackles:[[0,kind,.1]]}).at(-1);
  assert.equal(db.pose,pose);assert.equal(!!db.dive,kind==='ankle');
}
assert(sample(null,{pile:[0,0,.18]}).some(a=>a.pose==='juke'));
console.log('Sevens passing joints, ball handoff, regular and signature players, tackle cues and pile checked.');
