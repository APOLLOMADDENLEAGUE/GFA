'use strict';
// Offline kinematics and play presentation checks. The drawing context
// records the same player calls and football transforms as the field.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const read=name=>fs.readFileSync(path.join(__dirname,'..','club',name+'.js'),'utf8');
let point,ball;
const players=[];
const gradient=()=>({addColorStop(){}});
const pen=new Proxy({
  createLinearGradient:gradient,createRadialGradient:gradient,
  measureText:()=>({width:30}),translate:(x,y)=>{point=[x,y]},
  fillRect(){if(this.fillStyle==='#a9431c')ball=point}
},{get:(o,key)=>o[key]??(()=>{})});
const canvas=()=>({clientWidth:840,clientHeight:444,getContext:()=>pen});
const env={
  L:{cards:{qb:{name:'QB',role:'QB',ovr:80}},playbook:{}},
  team:()=>({name:'Team',color:'#891153',trim:'#ffffff'}),
  SevensPlayers:{ready(){},key(){},draw(c,u,h,t,pose,held,dive,flip){
    players.push({point,h,t,pose,held,dive,flip});return true;
  }},
  SevensGrandstand:{create:()=>({draw(){}})},SevensAtmosphere:{create:()=>({sky(){},ground(){},overlay(){}})},
  Image:class {},document:{createElement:canvas},localStorage:{getItem:()=>null},
  matchMedia:()=>({matches:false})
};
env.window=env;
const {S,R}=vm.runInNewContext(['kits','destinations','venues','stadium'].map(read).join('\n')+
  '\n;({S:Stadium,R:SevensStride})',env);
function close(a,b,tolerance=.001){
  assert(Math.abs(a-b)<tolerance,`${a} differs from ${b}`);
}
function toe(time,punt){
  const [n]=R.kickPose(time,punt),pitch=n.toe*Math.PI/180;
  return [n.x+n.shift-4+27*Math.cos(pitch),n.y+27*Math.sin(pitch)];
}
for(const punt of [false,true]){
  for(let i=0;i<=86;i++){
    const [near,far]=R.kickPose(i/100,punt);
    close(far.x+near.shift+4,7);close(far.y,-11);
    for(const limb of [near,far]){
      close(Math.hypot(limb.kx,limb.ky-near.hip),49);
      close(Math.hypot(limb.x-limb.kx,limb.y-limb.ky),46);
    }
  }
  assert(toe(.145,punt)[0]<-60);
  assert(toe(.455,punt)[1]<-130);
  assert.deepEqual(toe(1.8,punt),toe(.86,punt));
}
const sides=[0,1].map(()=>({team:'test',cards:['qb'],gear:[]}));
for(const boot of ['kickoff','onside','punt','pat','kick']){
  const returning=boot==='kickoff'||boot==='onside',punt=boot==='punt';
  const origin=[returning?65:19,25],land=[returning?4:punt?73:110,25];
  const field=S.field(canvas(),sides);
  function sample(t){
    players.length=0;ball=null;
    field.update({stage:'flight',boot,origin,land,returning,t,phase:t/1.5,
      side:+returning,attack:0,x:26,down:4,line:46,o:[[19,25]],d:[[65,25]],
      selected:0,runner:0,ball:[origin[0]+(land[0]-origin[0])*t/1.5,25,.5]});
    field.stamp(t*1000);field.paint(t*1000+100);
    assert(ball,`Missing ball for ${boot}`);
    const kicker=players.find(p=>p.pose===(punt?'punt':'kick'));
    assert(kicker);assert.equal(kicker.flip,returning);
    assert(!kicker.held&&!kicker.dive);
    assert(!players.some(p=>p.pose==='pass'||p.pose==='release'));
    return {kicker,ball};
  }
  const before=sample(.15),hit=sample(R.strike),after=sample(.45);
  const {point:[x,y],h}=hit.kicker,dir=returning?-1:1;
  const [tx,ty]=toe(R.strike,punt);
  close((hit.ball[0]-x)*dir*224/h,tx,13);
  close((hit.ball[1]-y)*224/h,ty,4);
  if(punt)assert(before.ball[1]<hit.ball[1]);
  else assert.deepEqual(before.ball,hit.ball);
  assert(after.ball[1]<hit.ball[1]);
}
console.log('Kicking checks passed for fixed plants, leg motion, foot contact and launch on all five kick types.');
