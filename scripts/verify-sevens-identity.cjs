'use strict';
// Exercise account cosmetics, pack reveals, saved games and accessibility
// without writing to a real account or requiring a browser/media encoder.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const read=name=>fs.readFileSync(path.join(__dirname,'..','club',name),'utf8');
const text=[],players=[],saved=new Map(),index=new Map();
let reduced=false,raf,now=0,draft;
const pen=new Proxy({globalAlpha:1,fillText:t=>text.push(t),
  createLinearGradient:()=>({addColorStop(){}}),createRadialGradient:()=>({addColorStop(){}})},
  {get:(o,k)=>o[k]??(()=>{})});
class Element{
  constructor(){this.isConnected=true;this.style={setProperty(){}};this.children=[];this.nodes={}}
  append(...items){this.children.push(...items)}
  getContext(){return pen}
  setAttribute(){}
  toDataURL(){return 'data:image/png;base64,AA=='}
  querySelector(q){return this.nodes[q]??=new Element()}
  remove(){this.isConnected=false}
}
const modal=new Element();
Object.assign(modal,{open:true,firstElementChild:{after(item){modal.panel=item}},classList:{add(){}}});
const data={name:'Hexxed',zone:'GO HEXXED',initials:'hex',color:'#335577',trim:'#ffffff',pants:'#ffeebb',
  crest:'wings',pattern:'checker',TD:'orbit',SACK:'orbit',PICK:'slide'};
const cards={big:{name:'MvP',ovr:95,pos:'QB'},low:{name:'Resp',ovr:94,pos:'OL'}};
const snapshot=JSON.stringify(cards);
const me={id:7,balance:500,items:['celebration:slide'],lineup:[]};
const team=()=>({name:'Home',color:'#000000',trim:'#ffffff'});
const indexedDB={open(){
  const open={result:{close(){},transaction(){
    const tx={objectStore:name=>({put:(v,k)=>(name==='games'?saved:index).set(k,v)})};
    queueMicrotask(()=>tx.oncomplete());return tx;
  }}};
  queueMicrotask(()=>open.onsuccess());return open;
}};
const I=vm.runInNewContext(read('identity.js')+'\n;SevensIdentity',{
  me,team,modal,indexedDB,crypto:{randomUUID:()=>42},L:{cards},S:{},queueMicrotask,
  esc:String,asset:()=>({card:'big'}),dialog(){},coins:String,opt:String,toast(){},
  action:(op,payload)=>{assert.equal(op,'identity');draft=payload},
  FormData:class{get(key){return data[key]}},document:{createElement:()=>new Element()},
  matchMedia:()=>({matches:reduced}),performance:{now:()=>now},requestAnimationFrame:f=>raf=f,
  Stadium:{uniform:()=>({}),drawPlayer:(c,u,x,y,h,t,pose)=>players.push(pose),football(){}}
});
async function test(){
  assert.match(read('index.html'),/identity\.js\?/);
  const base={kit:'#000',num:'99'},special={...base,skin:'eclipse'};
  assert.equal(I.dress(special,data,false),special);
  assert.equal(I.dress(base,data,false).kit,data.color);
  assert.equal(I.dress(base,data,true).band,data.color);
  assert.equal(base.kit,'#000');
  const root=new Element();
  I.scoreboard(root,[{identity:data,name:'Coach'},{}]);
  assert.equal(root.querySelector('.sv-score[data-side="0"]').querySelector('span:not(.logo)').textContent,'Hexxed');
  for(const crest of ['wings','shield','bolt','star']){
    assert.match(I.badge({...data,crest}),/data:image/);
    assert.equal(I.crest(data),I.crest(data));
  }
  for(const pattern of ['stripe','solid','checker','chevron'])I.pattern(pen,{...data,pattern},0,0,100,260);
  for(const kind of ['PICK','SACK','TD'])for(const move of ['orbit','impact','slide','hurdle']){
    I.celebrate(pen,base,move,kind,200,180,110,1.12);
  }
  I.studio();
  const form=modal.querySelector('.id-studio');
  await form.onsubmit({stopPropagation(){},preventDefault(){}});
  assert.equal(draft.confirmCost,125,'two events share the same unlock and third is owned');
  assert.equal(draft.design.initials,'HEX');
  text.length=players.length=0;
  I.reveal(['low']);raf(640);
  assert(!players.length);assert(text.includes('PACK OPENED'));
  modal.panel.querySelector('button').onclick();
  assert(!modal.panel.isConnected);
  I.reveal(['low','big']);raf(300);raf(2500);
  assert(players.includes('run')&&players.includes('celebrate'));
  assert(text.includes('MvP'));assert.equal(snapshot,JSON.stringify(cards));
  raf(3300);assert(!modal.panel.isConnected);
  reduced=true;raf=null;I.reveal(['big']);assert.equal(raf,null);
  const host=new Element();
  I.archive(host,[{label:'TD',frames:[{t:1}]}],[{identity:data,name:'Coach',key:'private'},{}]);
  const button=host.children[0].children[0];
  await button.onclick();
  assert.equal(button.textContent,'Saved');
  assert.equal(index.get('7-42').owner,'7');
  assert.equal(saved.get('7-42').list[0].label,'TD');
  assert(!('key' in saved.get('7-42').sides[0]));
  console.log('Team studio, outfits, unlock totals, 95+ reveal, motion and replay storage checks passed.');
}
test().catch(e=>{console.error(e);process.exitCode=1});
