'use strict';
// Validate the deployed script set plus playbook and competition UI without a network.
const fs=require('fs'),vm=require('vm'),path=require('path'),assert=require('node:assert/strict');
const read=file=>fs.readFileSync(path.resolve(__dirname,'../club',file),'utf8');
const page=read('index.html'),scripts=Array.from(page.matchAll(/<script defer src="([\w.-]+\.js)\?v=[^"]+"/g),m=>m[1]);
assert.equal(scripts.length,new Set(scripts).size);
for(const [a,b] of [['gear','helmets'],['destinations','venues'],['spotlight','broadcast'],['playbooks','match'],['competition','sevens'],['party','match'],['modes','sevens']]){
  assert(scripts.includes(a+'.js')&&scripts.indexOf(a+'.js')<scripts.indexOf(b+'.js'),a+' before '+b);
}
new vm.Script(scripts.map(read).join('\n;\n'));
const storage=new Map(),nodes={},$=key=>nodes[key]??={},noop=()=>{};
let message,html;
const S={competitions:{
  ranked:{rating:250,season:1,tier:'Bronze',tiers:['Bronze','Silver'],wins:0,losses:0,board:[],ends:'2027-02-07'},
  winter:{active:true,day:16,year:2026,claims:[],cards:['winter:csn','winter:pulzy','winter:jett'],board:[],attempts:0,cup:0,price:450,goal:50,touchdowns:0,total:0}
}};
const ctx=vm.createContext({TextDecoder,TextEncoder,btoa,atob,$,S,me:null,
  localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)},toast:v=>message=v,
  dialog:(_,body)=>html=body,modal:{close:noop},esc:t=>String(t).replaceAll('<','&lt;'),fmt:String,coins:String,
  card:String,logo:String,confirm:()=>true,L:{playbook:{forms:{Spread:[[-1,6],[-2,32],[-1,44]]},plays:{Slants:[]}}}});
const books=vm.runInContext(read('playbooks.js')+'\nSevensBooks',ctx);
const comp=vm.runInContext(read('competition.js')+'\nSevensCompetition',ctx);
const B=(_,label)=>label;
const g={x:30,play:0,form:0,routes:[[[31,30],[38,40]],[],[[40,8]]]};
books.store(g); books.store(g);assert.equal(books.read().length,1);
assert.equal(books.read()[0].routes[0][1][0],8);
books.click('Rename0',noop);$('#sv-name').value='🐾 <cut>';$('#sv-rename').onclick();
assert(books.page(B).includes('🐾 &lt;cut>'));
books.click('all',noop);const code=html.match(/>(GFA2\.[^<]+)</)[1];
storage.clear();
function receive(value){books.click('import',noop);$('#sv-import').value=value;$('#sv-add').onclick()}
receive(code);assert.equal(books.read()[0].name,'🐾 <cut>');
receive(code);assert.equal(books.read().length,1);
for(const bad of ['nope','GFA2.'+btoa(JSON.stringify([{form:0,play:0,routes:[[[1000,0]]]}])),'GFA2.'+btoa(JSON.stringify(Array(25).fill(g)))]){
  receive(bad);assert.match(message,/Check the code/);assert.equal(books.read().length,1);
}
// The preview can have more than 32 points after adding footwork. Preserve
// the drawn path and let the server reapply releases at the next snap.
const releases={1:[3,true],3:[5,false]};
books.store({...g,baseRoutes:g.routes,routes:[Array(35).fill([34,12]),[],[]],releases});
assert.equal(books.read().length,2);
assert.match(books.page(B),/WR1 Diamond \+ option/);
books.click('all',noop);
const updated=html.match(/>(GFA2\.[^<]+)</)[1];
storage.clear();receive(updated);
assert.equal(books.read()[0].releases,undefined);
assert.deepEqual(JSON.parse(JSON.stringify(books.read()[1].releases)),releases);
assert.equal(books.read()[1].routes[0].length,2);
for(const bad of [{4:[1,true]},{1:[6,true]},{1:[1,'yes']},[0,1]]){
  receive('GFA2.'+btoa(JSON.stringify([{form:0,play:0,routes:[[],[],[]],releases:bad}])));
  assert.match(message,/Check the code/);assert.equal(books.read().length,2);
}
assert.match(comp.ranked(B),/Join free/);assert.match(comp.winter(B),/Join free/);
ctx.me={favorite:'fang',items:[],handle:'Host'};
assert.match(comp.ranked(B),/Find ranked/);assert.match(comp.winter(B),/Claim 50/);
const w=S.competitions.winter;Object.assign(w,{day:25,attempts:2,touchdowns:1,total:50,claimable:true});
for(const label of ['Cup game 3','Christmas gift','Claim helmet','450'])assert(comp.winter(B).includes(label));
w.active=false;assert(!comp.winter(B).includes('Open winter pack'));
console.log(scripts.length+' scripts checked. Playbook round trip, invalid imports, ranked and winter menus passed.');
