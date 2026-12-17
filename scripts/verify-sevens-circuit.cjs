'use strict';
// Exercise browser controls against real Club state from disposable coaches.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const assert=require('node:assert/strict'),{execFileSync}=require('node:child_process');
const cwd=path.resolve(__dirname,'..');
const {S,L,cup,draft}=JSON.parse(execFileSync('python3',['-B','-c',`
import sys, json, tempfile
from pathlib import Path
from types import SimpleNamespace
sys.path.insert(0,'bot')
from club import Club,load_local
import club_store as s, circuit
league=load_local(Path.cwd())
with tempfile.TemporaryDirectory() as tmp:
    club=Club(SimpleNamespace(db_path=Path(tmp)/'test.db',admin_ids=[]))
    club.install(league,s.now())
    with club.store.transaction() as db:
        for i in range(1,9):
            uid,_=s.create(db,'Coach'+str(i),discord=str(i))
            token=s.session(db,uid,'discord')
            user=s.member(db,token)
            s.lineup_action(db,user,dict(team='pink-kangaroos',cards=['I:csn','I:lunar']),league,'starter')
            if i==1:code=circuit.signup(db,i,dict(task='host',size=8))['code']
            if i<8 and i!=1:circuit.signup(db,i,dict(task='enter',code=code))
        state=club.state(db,token)
        circuit.signup(db,8,dict(task='enter',code=code))
        cup=circuit.status(db,8)['cup']
        circuit.pick(db,8,dict(task='draft'),league)
        draft=[circuit.draft(db,8)]
        for i in range(7):
            run=draft[-1]
            circuit.pick(db,8,dict(task='pick',code=run['code'],card=run['offers'][0]),league)
            draft.append(circuit.draft(db,8))
        keys=set(k for r in draft for k in r['offers'])|set(x['card'] for x in state['me']['inventory'])
        print(json.dumps(dict(S=state,L=dict(cards={k:league.cards[k] for k in keys}),cup=cup,draft=draft)))
`],{cwd,maxBuffer:4*1024*1024}));
const c=S.competitions.circuit;
let allow=false,confirmations=[],requests=[],actions=[],html='';
const context={S,L,me:S.me,busy:false,fmt:String,esc:String,coins:n=>n+' coins',
  card:k=>L.cards[k].name,clearTimeout(){},setTimeout(){},
  confirm:q=>{confirmations.push(q);return allow},
  action:(op,data)=>actions.push([op,data]),document:{querySelector:()=>({value:'Coach1'})}};
const src=fs.readFileSync(path.join(cwd,'club/circuit.js'),'utf8');
const ui=vm.runInNewContext(src+'\n;SevensCircuit',context);
const redraw=()=>{html=ui.page((name,text,value)=>`<button value="${value}">${text}</button>`)};
const click=value=>ui.click(value,redraw,(kind,payload)=>requests.push({kind,...payload}));
(async()=>{
  redraw();
  assert.match(html,/15 games/);
  assert.ok(c.weekend.tiers.every(t=>html.includes(t[1])));
  await click('tab:hill');assert.match(html,/Join the line/);
  await click('play:hill');assert.equal(requests.pop().event,'hill');
  await click('tab:cap');assert.match(html,/560 used/);
  assert.equal((html.match(/select data-cap/g)||[]).length,7);
  await click('play:cap');assert.deepEqual([...requests.pop().capLineup],S.me.lineup);
  await click('tab:cup');assert.match(html,/Host 16 teams/);
  await click('host:16');assert.equal(actions.pop()[1].size,16);
  await click('enter:'+cup.code);assert.equal(actions.pop()[1].code,cup.code);
  c.cup=cup;redraw();assert.match(html,/Semifinals/);
  const slot=html.match(/value="slot:(\d+)"/)[1];
  await click('slot:'+slot);assert.equal(requests.pop().slot,+slot);
  await click('tab:draft');assert.match(html,/Start draft/);
  for(const run of draft){
    c.draft=run;redraw();
    if(!run.offers.length)break;
    assert.ok(run.offers.every(key=>html.includes('pick:'+key)));
    await click('pick:'+run.offers[0]);assert.equal(actions.pop()[1].card,run.offers[0]);
  }
  await click('play:draft');assert.equal(requests.pop().code,draft[0].code);
  await click('tab:wager');await click('stake:25');
  assert.match(confirmations.pop(),/Winner gets 50/);assert.equal(requests.length,0);
  allow=true;await click('stake:25');
  assert.deepEqual(requests.pop(),{kind:'circuit',event:'wager',stake:25,target:'Coach1',acceptStake:true});
  c.challenges=[{handle:'Coach2',invite:'ticket',stake:50}];redraw();
  assert.match(html,/Incoming challenges/);
  await click('invite:ticket');assert.equal(requests.pop().invite,'ticket');
  context.me=null;redraw();assert.match(html,/Join free/);
  console.log('Sevens circuit • 6 events, Club state, bracket, roster, picks and entry confirmation passed.');
})().catch(err=>{console.error(err);process.exitCode=1});
