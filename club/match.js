'use strict';
// A physical key is bound to one action. Arrows and Escape remain fallbacks.
const SevensKeys=(()=>{
  const defaults={action:'Space',dash:'ShiftLeft',dive:'KeyE',run:'KeyR',switch:'KeyQ',timeout:'KeyT',away:'KeyV',
    swim:'KeyZ',spin:'KeyX',speed:'KeyC',bull:'KeyB',secure:'KeyJ',attack:'KeyK',rac:'KeyL',book:'KeyP',
    up:'KeyW',left:'KeyA',down:'KeyS',right:'KeyD',...Object.fromEntries(Array.from({length:6},(_,i)=>['pass'+(i+1),'Digit'+(i+1)]))};
  Object.assign(defaults,{stiff:'KeyF',hurdle:'KeyU',cutspin:'KeyI',pitch:'KeyO',jump:'KeyG',arc:'KeyH',adjust:'KeyM',
    pass0:'Digit0',tricks:'KeyY',slide:'KeyN',onehand:'Digit7',toe:'Digit8',delivery:'Digit9'});
  const labels={action:'Snap / kick / call for pass',adjust:'Pre-snap adjustments',switch:'Switch defender',run:'Scramble',away:'Throw away',book:'Playbook',secure:'Possession catch',attack:'Aggressive catch',rac:'Run after catch',speed:'Speed rush / strip',bull:'Bull rush / ankle',
    pass0:'Throw back to QB',tricks:'Trick plays',slide:'Fake slide',onehand:'One-handed catch',toe:'Toe tap',
    dive:'Dive tackle / diving catch',swim:'Swim / swat / wrap',spin:'Spin rush / pick / hit stick',stiff:'Stiff arm / rip / pump fake',hurdle:'Hurdle',cutspin:'Ball carrier spin',pitch:'Pitch back',jump:'Jump for ball',arc:'Pass trajectory',delivery:'Throwing motion'};
  const id='gfa-seven-keys-1',key=k=>k.replace(/^(Key|Digit)/,'').replace('ShiftLeft','Shift').replace('ShiftRight','R Shift');
  let keys={...defaults},pending;
  try{
    const saved=JSON.parse(localStorage.getItem(id));
    // Preserve existing remaps. New commands only occupy unclaimed keys.
    if(saved){
      const bound=new Set();
      for(const a of Object.keys(keys)){
        if(typeof saved[a]==='string'&&!bound.has(saved[a])){keys[a]=saved[a];bound.add(keys[a])}
        else keys[a]='';
      }
      for(const a of Object.keys(keys))if(!keys[a]){
        keys[a]=[defaults[a],...Object.values(defaults)].find(code=>!bound.has(code));bound.add(keys[a]);
      }
    }
  }catch{}
  const action=code=>Object.keys(keys).find(a=>keys[a]===code)||
    ({ArrowRight:'right',ArrowLeft:'left',ArrowUp:'up',ArrowDown:'down',ShiftRight:keys.dash==='ShiftLeft'?'dash':null})[code];
  function list(){
    return '<section class="sv-keys"><h3>Key bindings</h3><p>Choose a move, then press a key. Shared keys swap places. Esc cancels. Saved on this device.</p><div>'+
      Object.keys(defaults).map(a=>'<button type="button" data-s="binding" data-v="'+a+'">'+
        (labels[a]||a.replace('pass','Pass '))+' <kbd>'+esc(key(keys[a]))+'</kbd></button>').join('')+
      '</div><button type="button" data-s="defaults">Reset bindings</button></section>'+instructions();
  }
  function instructions(){
    const bind=a=>'<kbd>'+esc(key(keys[a]))+'</kbd>';
    return `<h3>Before the snap</h3>
      <p>Open Adjustments ${bind('adjust')} to set each receiver’s release. Speed wins the first step but risks a jam. Hesitation pauses then bursts. Diamond sells outside. Split jabs inside to beat press. Double move needs time to sell the first cut.</p>
      <p>Tick <b>Option</b> to replace that route with a coverage read. The receiver comes back against a deep cushion, slants against outside leverage or runs vertical. Drawing a route turns off that read. On defense, choose Press and open Assignments ${bind('adjust')} to predict the release. The right read delays the receiver. A miss gives them a step.</p>
      <h3>Pass from the pocket</h3>
      <p>Cycle the throwing motion with ${bind('delivery')} or set it before the snap. Overhand has full range. Sidearm suits short passes, Jump helps against pressure and Off-platform works best on the move. Choose the ball’s arc separately with ${bind('arc')}. Pump fake ${bind('stiff')} once per snap to draw computer defenders, then throw when the passer resets.</p>
      <h3>Bring down the runner</h3>
      <p>Time a Wrap ${bind('swim')} to stop the runner safely. Steer forward to push through a wrap or bring in another defender to help. Line up a Hit stick ${bind('spin')} head-on, Strip ${bind('speed')} for a risky fumble attempt or go for an Ankle tackle ${bind('bull')} from behind. A hurdle beats an ankle tackle. Dive ${bind('dive')} still works.</p>
      <h3>Trick plays</h3>
      <p>On offense, open Tricks ${bind('tricks')} in the playbook. Pick a call or use the receiver keys 1–5. Snap, watch the exchange, then pass or run. Standard restores a regular call.</p>
      <p><b>Flea flicker</b> sends WR2 up the middle and pitches back to your QB. <b>Double pass</b> throws backward to WR2. <b>Reverse pass</b> gives WR3 the ball on a loop across the backfield. When a receiver throws, the QB is target ${bind('pass0')}.</p>
      <p><b>Fake field goal</b> lets the holder throw as WR2 fakes a kick, from the opposing 43 or closer. <b>Hook &amp; ladder</b> needs a completion to WR1 with WR2 trailing for the automatic pitch. For extra laterals, tap Pitch ${bind('pitch')} whenever a teammate is open behind you. A backward pass is a live ball.</p>
      <p>Try Fake slide ${bind('slide')} once on a QB scramble to hesitate in front of computer defenders. A human defender can still tackle you.</p>
      <h3>Play the ball</h3>
      <p>In Adjustments, pick One hand ${bind('onehand')} for extra reach but more drops, or Toe tap ${bind('toe')} to plant near the sideline and give up the run. You can change styles in flight.</p>
      <p>Watch the timing bar. Hit Jump ${bind('jump')} in green, about 0.22 seconds before arrival. On offense, Dive ${bind('dive')} instead to stretch out. Steer first to aim or release the stick to dive toward the ball.</p>
      <p>On defense, Swat ${bind('swim')} to break up the pass or Pick ${bind('spin')} to go for the turnover. Both jump for you. Pick one move per pass. An airborne collision can knock the ball loose.</p>
      <p>As the receiver, Rip ${bind('stiff')} in the last 0.18 seconds (gold) for a chance to wrestle back a pick, even after a jump. You get one try. Going early costs grip.</p>`;
  }
  function clear(){
    if(pending){pending.querySelector('kbd').textContent=key(keys[pending.dataset.v]);pending.classList.remove('is-chosen')}
    pending=null;
  }
  function save(node){
    clear();
    try{localStorage.setItem(id,JSON.stringify(keys))}catch{toast('Bindings apply until you leave this page.')}
    node.querySelectorAll('[data-s="binding"]').forEach(el=>el.querySelector('kbd').textContent=key(keys[el.dataset.v]));
  }
  function click(button){
    clear();
    if(button.dataset.s==='defaults'){keys={...defaults};save(button.closest('.sv-keys'));return true}
    if(button.dataset.s!=='binding')return false;
    pending=button;button.classList.add('is-chosen');button.querySelector('kbd').textContent='Press key';return true;
  }
  window.addEventListener('keydown',e=>{
    if(!pending)return;
    if(!pending.isConnected||pending.closest('[hidden]'))return clear();
    e.preventDefault();e.stopImmediatePropagation();
    if(e.repeat)return;
    if(e.code==='Escape')return clear();
    if(!/^(Key[A-Z]|Digit[0-9]|Numpad[0-9]|Space|ShiftLeft|ShiftRight|Enter|Comma|Period|Slash|Semicolon|Quote|BracketLeft|BracketRight|Minus|Equal)$/.test(e.code)){
      pending.querySelector('kbd').textContent='Try a letter';return;
    }
    const a=pending.dataset.v,other=Object.keys(keys).find(b=>keys[b]===e.code);
    if(other)keys[other]=keys[a];
    keys[a]=e.code;save(pending.closest('.sv-keys'));
  },true);
  return {action,list,click,label:a=>key(keys[a])};
})();

function sevensMatch(root,{button:B,sound,home,help,assist,setAssist,volume,toggleVolume,animate,audioContext},request){
  const pick=q=>root.querySelector(q),book=L.playbook;
  const forms=Object.keys(book.forms),plays=Object.keys(book.plays);
  const duos=typeof SevensConnections==='undefined'?null:SevensConnections;
  let broadcast,booth,socket,g,sides,pitch,aim,draft,signature,drawSlot=0,aimPointer,received=0;
  let end=false,across=0,down=0,lastMove=0,joystick=null,paused=false;
  const held=new Set(),activeKey='gfa-active';
  const attack=()=>g.side===g.attack;
  const exchanging=()=>g.trick?.phase==='exchange';
  const running=()=>!exchanging()&&!g.trick?.ready&&(!!g.runner||g.scramble);
  const captain=()=>!g.party||g.party.captain;
  const canHammer=()=>!!g.storm&&g.stage==='huddle'&&attack()&&captain()&&!g.party?.watch&&g.meter==null&&!g.ready;
  const locked=()=>Number.isInteger(g.lockSlot);
  const canLock=()=>g.solo&&!g.party&&!g.drill&&!locked();
  const callBall=()=>locked()&&attack()&&g.stage==='live'&&(!g.runner||g.trick?.phase==='throw')&&
    !g.scramble&&!exchanging()&&!g.ball&&g.eligible.includes(g.lockSlot);
  // A trick play temporarily gives the throwing controls to a receiver.
  const canPass=()=>g.stage==='live'&&attack()&&!g.ball&&!exchanging()&&!g.party?.watch&&
    (g.trick?.ready||(!g.lockSlot&&captain()&&!g.runner&&!g.scramble));
  const canThrow=()=>canPass()&&!g.qbMove?.busy;
  const settingPass=()=>g.stage==='huddle'&&attack()&&captain()&&!g.party?.watch&&!g.ready&&g.meter==null&&(g.play<6||g.trick);
  const deliveries=['Overhand','Sidearm','Jump','Off-platform'];
  const tackleKeys={swim:'wrap',spin:'hitstick',speed:'strip',bull:'ankle'};
  const tackleLabels={wrap:'Wrap',hitstick:'Hit stick',strip:'Strip',ankle:'Ankle'};
  const tackling=()=>g.stage==='live'&&!attack()&&!g.party?.watch&&!g.ball&&!g.engaged&&!exchanging()&&
    !g.trick?.ready&&!g.contact?.free&&(g.contact?.canTackle??(g.trick?.phase!=='throw'&&(!!g.runner||g.scramble||g.returning)));
  const committed=()=>g.contact?.tackles?.find(([slot])=>slot===g.selected)?.[1];
  const tackleReady=()=>tackling()&&!committed()&&!g.contact?.pile&&g.bound?.[g.side]!==g.selected&&g.dive!==g.selected&&
    !g.burst?.some(([s,i])=>s===g.side&&i===g.selected)&&!g.contact?.jumps?.some(([s,i])=>s===g.side&&i===g.selected);
  const airborne=()=>g.stage==='live'&&!!g.ball&&!g.contact?.free&&!exchanging();
  const atBall=()=>!g.party?.watch&&(!attack()||(!locked()||g.lockSlot===g.target)&&(!g.party||g.party.slot===g.target));
  const trickOptions=()=>g.stage==='huddle'&&captain()&&attack()&&!g.ready&&g.meter==null&&!g.party?.watch&&g.tricks?.length;
  const press=(op,n=0,data={})=>{
    if(socket?.readyState===1)socket.send(JSON.stringify({op,n,...data}));
  };
  function changeDelivery(){
    if(g.qbMove&&(canThrow()||settingPass()))press('delivery',-1);
  }
  function pump(){
    if(!canThrow()||!g.qbMove?.canPump)return;
    if(aim){aim=aimPointer=null;press('focus',0)}
    press('pump');
  }
  const kicking=()=>g.stage==='kickoff'?!attack():attack()&&(g.stage==='try'||g.stage==='huddle'&&g.meter!=null);
  // Animate between authoritative meter samples, including after a reconnect.
  const meter=()=>{
    const age=g.t-g.meter+(paused&&g.solo?0:Math.min(.1,(performance.now()-received)/1000));
    return g.foot==null?50-50*Math.cos(age*Math.PI/.85):50+50*Math.cos(age*2.65);
  };
  const periodLabel=m=>m.rules==='redzone'?'Red Zone · R'+m.roundNo:m.rules==='sudden'?'First TD wins':m.rep?'Rep '+m.rep:m.q===5?'OT':'Q'+m.q;
  // Diagrams only use the coach's own playbook and formation.
  let opened=false,trickPage=false;
  const trickNames=['Standard','Flea flicker','Double pass','Reverse pass','Fake field goal','Hook & ladder'];
  const trickLines=['Cancel trick','WR2 pitches to QB','WR2 throws','WR3 throws','Holder throws','Target WR1'];
  const trickTips=['','WR2 pitches back • Throw with QB','Backward pass • WR2 throws',
    'WR3 runs across • Then throw','WR2 fakes a kick • QB throws','Throw to WR1 • WR2 trails for the pitch'];
  // Trick routes use absolute sideline positions, unlike standard plays.
  function exchangeMap(id){
    const scheme=book.trickRoutes?.[id];
    if(!scheme)return '';
    const [spots,routes]=scheme;
    const pos=([x,y])=>[Math.round(23+x*2.2),Math.round(y*1.3)];
    const qb=pos(spots[0]);
    let lines='',dots=`<circle cx="${qb[0]}" cy="${qb[1]}" r="3" fill="#fff"/>`;
    routes.forEach((path,n)=>{
      const slot=n+1,start=pos(spots[slot]),color=Stadium.colors[n];
      if(g.bench===slot)return;
      lines+=`<polyline points="${[start,...path.map(pos)].join(' ')}" stroke="${color}" stroke-width="2.7" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`;
      dots+=`<circle cx="${start[0]}" cy="${start[1]}" r="3.1" fill="${color}"/>`;
    });
    return `<svg aria-hidden="true" viewBox="0 0 112 65"><path stroke="#ffffff24" d="M23 0V65M45 0V65M67 0V65M89 0V65"/>${lines+dots}</svg>`;
  }
  function trickCard(id){
    const enabled=!id||g.tricks.includes(id);
    const action=enabled?trickLines[id]:id===4&&g.x<57?'From opp. 43':'Unavailable';
    const chosen=id===(g.trick?.id||0);
    const key=esc(SevensKeys.label('pass'+id));
    const label=esc(book.tricks?.[id]||trickNames[id]);
    return `<button type="button" class="sv-trick-call${chosen?' is-chosen':''}" data-s="trick" data-v="${id}" ${enabled?'':'disabled'} aria-pressed="${chosen}" aria-label="${label}. ${esc(action)}">
      ${exchangeMap(id)}<b>${esc(trickNames[id])}</b><small>${esc(action)}</small><kbd>${key}</kbd></button>`;
  }
  function toggleTricks(){
    if(!trickOptions())return;
    release();drawSlot=0;trickPage=!opened||!trickPage;opened=true;signature=null;ui();
  }
  function chooseTrick(id){
    if(!trickOptions()||id!==0&&!g.tricks.includes(id))return;
    drawSlot=0;press('trick',id);breakHuddle();
  }

  function diagram(atk,index){
    if(!atk)return SevensCoverage.diagram(index,g.d.length);
    const field='<path d="M20 0V76M45 0V76M70 0V76M95 0V76M120 0V76" stroke="#ffffff1a"/>';
    const dot=(x,y,color)=>`<circle cx="${x}" cy="${y}" r="3.1" fill="${color}" stroke="#081d31"/>`;
    const arrow=(pts,color)=>{
      const [x,y]=pts.at(-1),[a,b]=pts.at(-2);
      const angle=Math.atan2(y-b,x-a)*180/Math.PI;
      return `<polyline points="${pts.join(' ')}" stroke="${color}" stroke-width="2.4" fill="none" stroke-linejoin="round"/>
        <path transform="translate(${x} ${y}) rotate(${angle})" d="M3 0L-5 -4L-4 0L-5 4Z" fill="${color}"/>`;
    };
    let lines='',dots='';
    const receiver=book.forms[forms[g.form]];
    const xy=(x,y)=>[Math.min(135,Math.max(6,27+2.4*x)),Math.min(71,Math.max(5,5+1.3*y))];
    dots=dot(13,38,'#fff');
    for(let i=4;i<g.o.length;i++)if(g.bench!==i)dots+=dot(24,38+7*(i-5),'#b2cade');
    receiver.forEach(([x,y],j)=>{
      if(g.bench===j+1||g.drill==='duel'&&j>0)return;
      const start=index===6&&j===1?[14,45]:xy(x,y),tone=Stadium.colors[j];
      dots+=dot(...start,tone);
      if(index<6)lines+=arrow([start,...book.plays[plays[index]][j].map(([dx,dy])=>xy(x+dx,y+dy))],tone);
    });
    if(index>=6)lines+=arrow(index===6?[[14,45],[27,61],[90,61]]:[[13,38],[28,40],[88,34]],'#ffda52');
    return `<svg viewBox="0 0 144 76" aria-hidden="true">${field+lines+dots}</svg>`;
  }
  function calls(atk){
    const choices=atk?(g.drill==='duel'?plays.slice(0,6):plays):book.cover;
    const active=atk?g.trick?-1:g.play:g.call;
    const set=atk?forms[g.form]:SevensCoverage.title(g);
    const tricks=trickOptions()?B('tricks',(trickPage?'← Plays':'Tricks')+'<kbd>'+esc(SevensKeys.label('tricks'))+'</kbd>','','sv-tricks-tab'):'';
    const title=trickPage?'Trick plays':tricks?set:(atk?'Offense':'Defense')+' <i>/</i> '+set;
    const header=`<header><span>${title}</span>${tricks}${B('book','Break huddle →')}</header>`;
    if(trickPage)return header+'<div class="sv-trick-grid">'+[1,2,3,4,5,0].map(trickCard).join('')+'</div>';
    return `${header}<div class="sv-schemes ${atk?'':'sv-defence'}">${choices.map((name,i)=>B(atk?'play':'defend',
        diagram(atk,i)+'<b>'+name+'</b>',i,i===active?'is-chosen':'')).join('')}</div>`;
  }
  function breakHuddle(){
    opened=trickPage=false;signature=null;ui();
  }
  function toggleBook(){
    if(!captain()||g.stage!=='huddle'||g.meter!=null||g.ready)return;
    release();drawSlot=0;trickPage=false;opened=!opened;signature=null;ui();
  }
  function keyboard(e){
    if(!g||g.show&&!paused||modal.open||e.target.matches('input,select,textarea')||end)return;
    const k=SevensKeys.action(e.code),first=e.type==='keydown';
    if(e.code==='Escape'&&first&&!e.repeat){pause();return}
    if(g.party?.watch||paused||!k||e.ctrlKey||e.metaKey||e.altKey)return;
    e.preventDefault();
    if(e.repeat)return;
    if(['up','left','right','down'].includes(k)){
      if(first&&opened&&!attack())breakHuddle();
      if(first)held.add(k);else held.delete(k);
      move(+held.has('right')-held.has('left'),+held.has('down')-held.has('up'));return;
    }
    if(!first)return;
    if(k==='tricks')return toggleTricks();
    if(trickPage&&/^pass[0-5]$/.test(k))return chooseTrick(Number(k[4]));
    if(canHammer()&&!trickPage&&/^pass[123]$/.test(k))return press('hammer',Number(k[4])-1);
    if(k==='book')return toggleBook();
    if(k==='delivery')return changeDelivery();
    if(canPass()){
      if(k==='stiff')return pump();
      if(!canThrow()&&(k.startsWith('pass')||['action','arc','away','run'].includes(k)))return;
    }
    if(tackling()&&tackleKeys[k]){
      if(tackleReady())press(tackleKeys[k]);
      return;
    }
    if(g.stage==='live'&&g.contact?.pile&&k!=='switch')return;
    if(!attack()&&committed()&&['action','dash','dive'].includes(k))return;
    if(k==='adjust'&&g.stage==='huddle'&&captain()&&g.meter==null&&!g.ready){
      if(!attack()){release();return SevensCoverage.open(g,sides,press)}
      if(g.play<6||g.trick||canLock())return adjustments();
    }
    if(k==='action'){
      if(exchanging()&&attack())return;
      if(callBall()||g.party&&SevensParty.callable(g))return press('callBall');
      if(kicking())press(g.meter==null?'meter':g.foot==null?'power':'kick');
      else if(g.stage==='huddle'){if(opened)breakHuddle();else press(attack()?'snap':'ready')}
      else if(g.stage==='live')press(attack()?canPass()?'run':'dash':'dive');
    }
    if(k==='dash'&&g.canDash)press(k);
    if(airborne()&&atBall()){
      if(k==='jump')return press(k);
      if(attack()&&k==='dive')return press('catchDive');
      if(attack()&&k==='stiff')return press('rip');
      if(!attack()&&k==='swim')return press('swat');
      if(!attack()&&k==='spin')return press('pick');
    }
    if(g.canSlide&&attack()&&k==='slide')return press(k);
    if(canPass()&&k==='arc')press(k);
    if(attack()&&running()&&!g.ball&&['stiff','cutspin','pitch','hurdle'].includes(k))press(k);
    if(k==='timeout'&&g.canTimeout)press(k);
    if(locked()&&k==='switch')return;
    if(!attack()&&k==='switch'&&g.stage==='huddle'&&!g.party){
      if(opened)breakHuddle();
      return press('select',(g.selected+1)%g.d.length);
    }
    if(!attack()&&['dive','switch','swim','spin','speed','bull'].includes(k))press(k);
    if(canPass()&&['away','run'].includes(k))press(k);
    if(attack()&&['huddle','live'].includes(g.stage)&&['secure','attack','rac','onehand','toe'].includes(k))press(k);
    if(k.startsWith('pass')&&canPass()&&g.eligible.includes(+k[4]))press('throw',+k[4]);
  }
  function move(x,y){across=x;down=y;press('move',0,{x,y});lastMove=performance.now()}
  function release(){
    held.clear();joystick=null;
    if(across||down)move(0,0);
    const pad=pick('.sv-knob');if(pad)pad.style.transform='';
    if(aim)press('focus',0);
    draft=aim=aimPointer=null;
  }
  function lost(){release();if(g?.solo&&!paused&&!end&&document.hidden)pause()}
  function listen(){
    window.addEventListener('keydown',keyboard);window.addEventListener('keyup',keyboard);
    document.addEventListener('visibilitychange',lost);window.addEventListener('blur',release);
  }
  function stop(){
    booth?.quiet();
    if(modal.querySelector('.sv-quickbook,.sv-adjust'))modal.close();
    SevensCoverage.close();
    end=true;release();
    window.removeEventListener('keydown',keyboard);window.removeEventListener('keyup',keyboard);
    document.removeEventListener('visibilitychange',lost);window.removeEventListener('blur',release);
    socket?.close();socket=null;sessionStorage.removeItem(activeKey);animate(null);
  }
  function leave(){
    press('leave');stop();home();
    if(request.kind!=='demo')refresh().then(render).catch(e=>toast(e.message));
  }
  function pause(){
    if(paused){resume();return}
    paused=true;release();booth?.quiet();
    if(g.solo)press('pause',1);
    pick('.sv-pause').innerHTML=`<div class="sv-box"><h2>${g.solo?'Game paused':'Online • Clock running'}</h2>
      <div class="sv-row">${B('resume','Resume','','sv-main')+B('camera','Camera • '+SevensVenues.camera())+B('assist','Tap throws • '+(assist()?'ON':'OFF'))+B('sound','Sound • '+(volume()?'ON':'OFF'))}</div>
      ${booth?.settings()||''}
      ${duos?.guide({onlyLinked:true,progress:g.pairs||[]})||''}
      ${g.party?B('copy','Copy spectator code · '+esc(g.party.watchCode),g.party.watchCode):''}
      ${g.drill?B('finish','Finish practice','','sv-main'):''}
      ${g.solo&&lastClip?player():''}${boosts()}${summary(g.stats,g.side)}${help()}${B('quit',g.party?'Leave party':g.drill?'Quit without recap':request.kind==='demo'?'End exhibition':'Forfeit match','','sv-danger')}</div>`;
    pick('.sv-pause').hidden=false;
    if(g.solo&&lastClip)watch([lastClip]);
  }
  function resume(){
    if(g.solo)press('pause',0);
    filmTick=null;paused=false;pick('.sv-pause').hidden=true;signature=null;
  }
  function boosts(){
    const rows=(g.abilities||[]).map(([i,name,count,spent,target])=>{
      const player=L.cards[sides[g.side].cards[i]]?.name||'Player',goal=target??book.goals[name];
      const active=g.markers?.[g.side][i]===3&&g.effects.includes(name);
      const status=name==='Frame Rate'?(30+count*10)+' FPS • +'+count:
        name==='Mjolnir'&&g.storm&&attack()?g.storm.plays+(g.storm.plays===1?' play':' plays'):
        active?'Active':spent?'Used':count>=goal?'Ready':count+' / '+goal+(name==='Century Club'?' YD':'');
      return `<div><b>${esc(player)}</b>${name}<b class="${active||status==='Ready'?'sv-gold':''}">${status}</b></div>`;
    });
    if(!rows.length)return `<h3>Game abilities</h3><p>Start a signature edition or a ${book.abilityOvr}+ OVR card to earn an ability.</p>`;
    return '<h3>Game abilities</h3><div class="sv-summary">'+rows.join('')+'</div>'+sides[g.side].cards.map((id,i)=>powerInfo(L.cards[id],i)).join('');
  }
  function summary(stats,i){
    const rows=[['Plays','plays'],['Passing yards','passYds'],['Rushing yards','rushYds'],['First downs','firsts'],['Touchdowns','td'],['Sacks','sacks'],['Interceptions','picks'],['Field goals','fg'],['Extra points','pat'],['Two-point makes','two'],['Kick returns','returns'],['Return yards','returnYds']];
    if('broken' in stats[i])rows.push(['Broken tackles','broken'],['Gang tackles','gang'],['Laterals','pitches'],
      ['Fumbles','fumbles'],['Fumbles lost','lost'],['Loose balls taken','recoveries']);
    return `<div class="sv-summary"><div><b>You</b><small>TEAM STATS</small><b>Rival</b></div>
      <div><b>${stats[i].completions}/${stats[i].attempts}</b>Passing<b>${stats[1-i].completions}/${stats[1-i].attempts}</b></div>
      ${rows.map(([name,k])=>`<div><b>${stats[i][k]}</b>${name}<b>${stats[1-i][k]}</b></div>`).join('')}</div>`;
  }
  function scoring(rows,i){
    if(!rows?.length)return '';
    return '<details class="sv-log"><summary>Scoring plays</summary>'+rows.map(r=>
      '<div><b>'+periodLabel(r)+' • '+r.score[i]+' – '+r.score[1-i]+'</b> '+(i===r.side?'You':'Rival')+' • '+esc(r.line)+'</div>').join('')+'</details>';
  }
  function breakdown(rows,i){
    if(!rows)return '';
    const rate=(n,d)=>d?Math.round(100*n/d)+'% ('+n+'/'+d+')':'—';
    const avg=(x,n)=>n?(x/n).toFixed(1)+' yd':'—';
    const lines=[
      ['Target separation',r=>avg(r.separation,r.targets)],
      ['Passing under pressure',r=>rate(r.underCaught,r.under)],
      ['Drops',r=>r.drops],['After catch',r=>r.yac+' yd'],
      ['Contested catches',r=>rate(r.won,r.contested)],
      ['Dashes used',r=>r.dashes],['Per dash',r=>avg(r.distance,r.dashes)],
      ['Missed dives',r=>r.attemptsDive-r.tacklesDive],
      ['QB pressure rate',r=>rate(r.pressures,r.dropbacks)],
      ['Rush moves won',r=>rate(r.sheds,r.moves)],
      ...book.cover.map((type,j)=>[type+' allowed',r=>rate(...r.calls[j])])
    ];
    return `<details class="sv-analysis" open><summary>Game breakdown</summary>
      <div class="sv-summary"><div><b>You</b><small>THIS GAME</small><b>Rival</b></div>
      ${lines.map(([label,read])=>`<div><b>${read(rows[i])}</b>${label}<b>${read(rows[1-i])}</b></div>`).join('')}</div>
      <p>Scrimmage plays only. Separation measures the target’s nearest defender at release. A drop is a reachable pass that slips away. Dash distance measures net movement. Missed dives count tackle attempts within nine yards. Coverage shows completions allowed per attempt. A dash (—) means no opportunities.</p></details>`;
  }
  // Only buffer what this browser saw. No video uploads or clock changes.
  let frames=[],lastClip,filmTick;
  const clips=[];
  function record(m,old){
    if(m.stage==='live'||m.stage==='flight'){
      if(!old||!['live','flight'].includes(old.stage))frames=[];
      const {stats,abilities,sides,show,...frame}=m;
      frames.push(frame);
      if(frames.length>116)frames.shift();
    }else if(m.stage==='whistle'&&old?.stage!=='whistle'&&frames.length){
      const big=old.catch&&old.o[old.runner][0]-old.x>=15;
      const scored=m.score.some((n,i)=>n>old.score[i]);
      const special=[...frames,m].find(row=>['Moss','One-handed','Diving','Toe tap'].includes(row.catchFx?.kind));
      const priority=2*!!special+Number(!!big)+2*!!m.celebrate+3*scored+2*(scored&&m.q>=4)+Number(frames.some(row=>row.fx?.length||row.pairFx?.length||row.trick))+Number(!!m.duel?.collision);
      const label=periodLabel(m)+'  •  '+(special?special.catchFx.kind+' • ':'')+(m.highlight||m.note);
      lastClip={frames:[...frames,m],label,priority};
      frames=[];
      if(priority){
        clips.push(lastClip);
        if(clips.length>6)clips.splice(clips.findIndex(p=>p.priority===Math.min(...clips.map(c=>c.priority))),1);
      }
    }else if(m.stage!=='whistle')frames=[];
  }
  function player(){
    return `<section class="sv-film"><strong></strong><canvas aria-label="Play replay"></canvas>
      <input type="range" aria-label="Replay position" min="0" step="1" value="0">
      <div class="sv-row"><button type="button">Previous</button><button type="button">Pause</button>
      <button type="button">1×</button><button type="button">Next</button></div></section>`;
  }
  function watch(list){
    const host=pick('.sv-film');
    if(!list.length||!host||!sides)return;
    const canvas=host.querySelector('canvas'),title=host.querySelector('strong'),seek=host.querySelector('input');
    const [back,toggle,speed,next]=host.querySelectorAll('button');
    let engine,index=0,step=-1,cursor=0,then=0,rate=1;
    let play=!matchMedia('(prefers-reduced-motion: reduce)').matches;
    const state=()=>toggle.textContent=play?'Pause':'Play';
    function jump(i){
      index=(i+list.length)%list.length;
      title.textContent=(index+1)+' / '+list.length+'   '+list[index].label;
      seek.max=list[index].frames.length-1;
      engine=Stadium.field(canvas,sides);
      then=cursor=0;step=-1;
    }
    jump(0);state();
    if(end)broadcast?.spotlight.exportReel(host,list);
    next.hidden=back.hidden=list.length===1;
    back.onclick=()=>jump(index-1);next.onclick=()=>jump(index+1);
    speed.onclick=()=>{rate=rate===1?.5:1;speed.textContent=rate+'×'};
    toggle.onclick=()=>{play=!play;state()};
    seek.oninput=()=>{cursor=+seek.value;play=false;state()};
    filmTick=now=>{
      if(play&&then)cursor+=Math.min(100,now-then)*rate/50;
      if(cursor>+seek.max+14){
        if(index===list.length-1){play=false;state();jump(0)}
        else jump(index+1);
      }
      then=now;
      const n=Math.min(Math.floor(cursor),+seek.max);
      if(n!==step){engine.update(list[index].frames[n]);engine.stamp(now);step=n;seek.value=n}
      engine.paint(now);
    };
  }
  function finish(m){
    booth?.finish(m);
    if(request.variant)SevensModes.finish(request,m);
    stop();const i=g?.side||0;
    filmTick=null;
    const reel=clips.length?clips:lastClip?[lastClip]:[];
    const menu=B('back','Main menu');
    const returnPage=request.feature?'showcase':request.community?'community':request.drill?'practice':['ranked','winter','season','circuit'].includes(request.kind)?request.kind:
      ['quick','join','private','party'].includes(request.kind)?'online':'kickoff';
    const actions=request.variant
      ? '<div class="sv-row ex-result-actions">'+menu+B('mode','All modes','modes')+
        B('modes',m.continuation?'Next round':'Play again',request.variant,'sv-main')+'</div>'
      : '<div class="sv-row">'+menu+B('mode',request.kind==='season'?'Season':request.kind==='circuit'?'Competitions':'Play again',returnPage,'sv-main')+'</div>';
    const tally=m.score&&sides?`<div class="sv-tally">${logo(sides[i].team)} <strong>${m.score[i]} – ${m.score[1-i]}</strong> ${logo(sides[1-i].team)}</div>`:'';
    sound(m.title==='Victory'?'score':'end');
    root.innerHTML=`<section class="sv-center"><div class="sv-box sv-result"><small>GFA SEVENS &nbsp; / &nbsp; FINAL</small>
      <h1>${esc(m.title)}</h1>${tally}<p>${esc(m.detail)} ${m.earned?' • +'+coins(m.earned):''}</p>
      ${request.variant?actions:''}
      ${broadcast?.spotlight.desk.interview(m)||''}
      ${booth?.log()||''}
      ${reel.length?player():''}
      ${breakdown(m.analytics,i)}${m.stats?summary(m.stats,i)+scoring(m.scoring,i):''}
      ${request.variant?'':actions}</div></section>`;
    broadcast?.spotlight.desk.portrait(root);
    if(reel.length){watch(reel);animate(filmTick)}
    if(request.kind!=='demo')refresh().then(render).catch(e=>toast(e.message));
  }
  const nearest=(points,[x,y])=>points.map(([u,v],i)=>[i,Math.hypot(u-x,v-y-1.7)]).sort((a,b)=>a[1]-b[1])[0][0];
  function addPoint([x,y]){
    const last=draft.points.at(-1);
    x=Math.max(-8,Math.min(50,x-g.x));
    if(!last||Math.hypot(last[0]-x,last[1]-y)>1){
      if(draft.points.length===32)draft.points=draft.points.filter((_,i)=>i%2===0);
      draft.points.push([+x.toFixed(1),+y.toFixed(1)]);
    }
  }
  function fieldInput(canvas){
    let start;
    canvas.onpointerdown=e=>{
      if((!captain()&&!canPass())||opened||aimPointer!=null||e.button!==0||paused||!['live','huddle'].includes(g.stage)||g.meter!=null)return;
      const p=pitch.point(e);
      if(!attack()&&(g.party||locked()))return;
      if(!attack())return press('select',nearest(g.d,p));
      if(g.stage==='huddle'){
        if(g.play>=6||g.trick||g.ready||g.meter!=null)return;
        const slot=drawSlot||1+nearest(g.o.slice(1,g.drill==='duel'?2:g.form===5?7:4),p);
        if(slot===g.bench)return;
        const [x,y]=g.o[slot];
        if(!drawSlot&&Math.hypot(p[0]-x,p[1]-y+2)>5)return;
        draft={slot,points:[]};addPoint(p);
      }else if(canThrow()){
        start=[e.clientX,e.clientY];aim=p;press('focus',1);
      }else return;
      aimPointer=e.pointerId;canvas.setPointerCapture(e.pointerId);
    };
    canvas.onpointermove=e=>{
      if(e.pointerId!==aimPointer)return;
      if(draft)addPoint(pitch.point(e));else if(aim)aim=pitch.point(e);
    };
    canvas.onpointerup=e=>{
      if(e.pointerId!==aimPointer)return;
      const p=pitch.point(e);
      if(draft){
        addPoint(p);
        if(draft.points.length>=2||drawSlot)press('route',draft.slot,{points:draft.points});
        drawSlot=0;signature=null;draft=null;
      }else if(aim&&canThrow()){
        if(assist()&&g.eligible.length&&Math.hypot(start[0]-e.clientX,start[1]-e.clientY)<9)press('throw',g.eligible[nearest(g.eligible.map(j=>g.o[j]),p)]);
        else press('aim',0,{x:p[0],y:p[1]});
        sound('pass');
      }
      aim=null;aimPointer=null;
    };
    canvas.onpointercancel=release;canvas.oncontextmenu=e=>e.preventDefault();
  }
  function padInput(){
    const pad=pick('.sv-stick'),knob=pick('.sv-knob');
    function steer(e){
      if(e.pointerId!==joystick)return;
      const b=pad.getBoundingClientRect(),r=b.width*.34;
      let x=(e.clientX-b.left-b.width/2)/r,y=(e.clientY-b.top-b.height/2)/r;
      const scale=Math.max(1,Math.hypot(x,y));x/=scale;y/=scale;
      knob.style.transform=`translate(${x*r}px,${y*r}px)`;
      if(performance.now()-lastMove>32||(!across&&!down))move(x,y);
    }
    pad.onpointerdown=e=>{joystick=e.pointerId;pad.setPointerCapture(e.pointerId);steer(e)};
    pad.onpointermove=steer;
    pad.onlostpointercapture=e=>{if(e.pointerId===joystick){joystick=null;move(0,0);knob.style.transform=''}};
  }
  function startGame(){
    if(g.venue)SevensVenues.force(g.venue);
    const venue=SevensVenues.info();
    root.innerHTML=`<div class="sv-field" data-venue="${venue.id}" style="--zone:${venue.accent}">
      <div class="sv-scores">${sides.map((s,i)=>`<div class="sv-score" style="--club:${team(s.team).color}" data-side="${i}">${logo(s.team)}<span>${i===g.side&&!g.party?.watch?'YOU':esc(s.name)}</span><b>0</b><i class="sv-tos"></i></div>`).join('')}
        <div class="sv-time"></div><div class="sv-down"></div>${B('pause','Ⅱ<span class="sv-sr">Pause</span>','','sv-break')}</div>
      <div class="sv-grass"><canvas aria-label="${venue.name}. Football field. Draw receiver routes before the snap. Aim a pass by holding and releasing on the field."></canvas>
        <div class="sv-sky" title="${venue.name} forecast" hidden></div><section class="sv-book" aria-label="Playbook" hidden></section><div class="sv-playtime" hidden></div><div class="sv-buffs" hidden></div><div class="sv-clock-btn" hidden>${B('timeout','Timeout')}</div><div class="sv-flash" hidden></div></div>
      <div class="sv-controls"><div class="sv-hint"></div>
        <div class="sv-catch-clock" hidden><strong></strong><div><i></i></div><b></b></div><div class="sv-desk"></div>
        <div class="sv-drive" hidden><div class="sv-stick" aria-label="Drag to steer"><div class="sv-knob"></div></div><div class="sv-buttons"></div></div>
        <div class="sv-actions"></div></div><div class="sv-presentation" hidden></div><div class="sv-pause" hidden></div></div>`;
    const canvas=pick('.sv-grass canvas');
    broadcast=sevensBroadcast(pick('.sv-presentation'),sides,B,volume,audioContext);
    if(typeof SevensBooth!=='undefined')booth=SevensBooth.create(pick('.sv-grass'),sides,volume,broadcast.spotlight.rival,audioContext);
    if(typeof SevensIdentity!=='undefined')SevensIdentity.scoreboard(root,sides);
    pitch=Stadium.field(canvas,sides);fieldInput(canvas);padInput();listen();
    animate(t=>{
      if(paused&&filmTick){filmTick(t);return}
      if(g.show){if(!paused)broadcast.paint(g,t);return}
      pitch.paint(t,draft,aim,opened);
      if(!paused)broadcast.spotlight.paint(canvas,g,t,lastClip,received);
      if(!paused&&showTiming())timingTick();
      if(g?.meter!=null&&pick('.sv-meter i'))pick('.sv-meter i').style.left=meter()+'%';
    });
    if(g.paused)pause();
  }
  function setText(q,txt){const el=pick(q);if(el.textContent!==txt)el.textContent=txt}
  function choice(k,arr,n){
    return `<div class="sv-choice">${arr.map((s,j)=>B(k,s,j,j===n?'is-chosen':'')).join('')}</div>`;
  }
  let cue='',until=0;
  // Keep the play clock live while a coach adjusts the upcoming snap.
  const catches=[['auto','Auto'],['secure','Possession'],['attack','Aggressive'],['rac','RAC'],['onehand','One hand'],['toe','Toe tap']];
  const showTiming=()=>airborne()&&atBall()&&Number.isFinite(g.contact?.eta)&&!!g.duel;
  // Between snapshots advance a visual indicator only. Play outcomes always
  // come from the server. Swats and picks use the same window as jumping.
  function timingTick(){
    const eta=Math.max(0,g.contact.eta-(paused?0:Math.min(.1,(performance.now()-received)/1000)));
    const onOffense=attack(),rip=onOffense&&eta<=.18&&!g.duel.rip;
    const green=eta>=.12&&eta<=.32;
    const clock=pick('.sv-catch-clock');
    clock.classList.toggle('is-green',green);
    clock.classList.toggle('is-gold',rip);
    clock.classList.toggle('is-offense',onOffense);
    const value=Math.max(0,1-eta/1.1);
    pick('.sv-catch-clock i').style.left=value*100+'%';
    const jumped=g.contact.jumps?.some(([s,i])=>s===g.side&&i===(onOffense?g.target:g.selected));
    const label=rip?'Rip now':jumped||onOffense&&g.duel.dive?'Committed':green?(onOffense?'Jump or dive':'Swat or pick'):eta<.12?'Ball arriving':onOffense?'Time the jump':'Play the ball';
    setText('.sv-catch-clock strong',label);
    setText('.sv-catch-clock b',eta.toFixed(2)+' s');
  }
  // Trigger time-sensitive actions on contact, rather than waiting for the
  // thumb to come up. Native keyboard and assistive clicks still work.
  function quickButton(b){
    let pressed=false;
    b.onpointerdown=e=>{
      if(e.button!==0||b.disabled||paused||end)return;
      e.preventDefault();pressed=true;
      click(b.dataset.s,b.dataset.v,b);
    };
    b.onpointercancel=()=>{pressed=false};
    b.onclick=e=>{if(pressed&&e.detail)e.stopPropagation();pressed=false};
  }

  const releaseTips=['Follow the play’s normal release.','Fast first step, easier to jam.','Pause, then burst past press.',
    'Sell outside, then cut back inside.','Jab inside to beat a jam.','Sell an inside cut, then go deep. Needs time.'];
  const deliveryTips=['Full range from a set pocket.','Quick on short passes, less accurate deep.',
    'Beat pressure with a slower, shorter throw.','Throw on the move. Less reliable standing still.'];
  const catchTips=['Let the receiver decide.','Protect the ball and end the play.','Reach farther through traffic.',
    'Burst upfield with more risk in traffic.','Stretch for a tough pass with more drop risk.','Plant by the sideline and stop the clock.'];
  const releaseSlots=()=>settingPass()&&!g.trick?g.eligible.filter(i=>i>=1&&i<=3):[];
  const releaseAt=i=>g.releases?.[i]||[0,false];
  function adjustments(){
    if(!captain()||g.party?.watch||g.stage!=='huddle'||g.ready||g.meter!=null)return;
    release();
    const passing=attack()&&(g.play<6||g.trick),shift=passing&&!g.drill&&!g.trick;
    const player=i=>L.cards[sides[g.side].cards[i]]?.name||'Player '+(i+1);
    const roles=['QB / S','WR1 / CB1','WR2 / CB2','WR3 / CB3','LT / DE1','C / DT','RT / DE2'];
    const slots=releaseSlots(),style=g.qbMove?.style??0;
    const setDelivery=g.qbMove&&(!locked()||g.lockSlot===(g.trick?.passer??0));
    const select=(name,label,options)=>'<label>'+label+'<select name="'+name+'">'+options+'</select></label>';
    let body='';
    if(slots.length){
      body+='<section class="sv-wideouts"><div class="sv-wr-row"><span>Receiver</span><span>Release</span><span>Option</span></div>'+
        slots.map(i=>{
          const [move,option]=releaseAt(i);
          return `<div class="sv-wr-row" style="--stripe:${Stadium.colors[i-1]}"><label for="sv-off-${i}">WR${i}<span>${esc(player(i))}</span></label>
            <select name="release${i}" id="sv-off-${i}">${SevensCoverage.releases.map((v,j)=>opt(j,v,move===j)).join('')}</select>
            <label class="sv-read"><input type="checkbox" aria-label="Option route for WR${i}" name="option${i}" ${option?'checked':''}><span aria-hidden="true"></span></label></div>`;
        }).join('')+
        '<p class="sv-release-tip" aria-live="polite">Pick a release to change the receiver’s first steps.</p>'+
        '<p><strong>Option</strong> replaces the route. Come back against deep coverage, slant against outside leverage or go vertical.</p></section>';
    }
    if(passing){
      const index=Math.max(0,catches.findIndex(([key])=>key===g.approach));
      body+='<section class="sv-pass-settings"><div class="sv-lanes">'+
        (setDelivery?select('delivery','Throwing motion',deliveries.map((v,i)=>opt(i,v,style===i)).join('')):'')+
        select('catch','Catch style',catches.map(([key,name])=>opt(key,name,key===g.approach)).join(''))+'</div>'+
        (setDelivery?'<p><strong>Throw</strong>　<span class="sv-form-tip">'+deliveryTips[style]+'</span></p>':'')+
        '<p><strong>Catch</strong>　<span class="sv-hand-tip">'+catchTips[index]+'</span></p></section>';
    }
    if(shift)body+='<div class="sv-lanes">'+select('receiver','Motion',opt(-1,'No change')+
      slots.map(i=>opt(i,'WR '+i+' · '+player(i))).join(''))+
      select('lane','Move toward',['Top','Upper','Middle','Lower','Bottom'].map((name,i)=>opt(i,name,i===2)).join(''))+'</div>';
    if(canLock())body+=select('lock','Position lock · rest of game',opt(-1,'Keep switching')+
      g.o.map((_,i)=>attack()&&g.bench===i?'':opt(i,roles[i]+' · '+player(i))).join(''));
    dialog(attack()?'Pre-snap adjustments':'Position lock','<section class="sv-adjust">'+body+
      '<div class="sv-adjust-footer"><b class="sv-cover-clock"></b><button type="button" class="primary">Apply</button></div></section>','sv-snap-modal');
    const panel=modal.querySelector('.sv-adjust');
    const input=name=>panel.querySelector('[name="'+name+'"]');
    panel.onchange=e=>{
      const {name,selectedIndex}=e.target;
      if(name.startsWith('release'))panel.querySelector('.sv-release-tip').textContent=releaseTips[selectedIndex];
      if(name==='delivery')panel.querySelector('.sv-form-tip').textContent=deliveryTips[selectedIndex];
      if(name==='catch')panel.querySelector('.sv-hand-tip').textContent=catchTips[selectedIndex];
    };
    panel.querySelector('button').onclick=()=>{
      const values=name=>input(name)?.value;
      if(g.stage==='huddle'&&!g.ready&&captain()&&!g.party?.watch&&g.meter==null){
        if(values('catch')&&values('catch')!==g.approach)press(values('catch'));
        if(setDelivery&&g.qbMove&&values('delivery')!=null&&+values('delivery')!==g.qbMove.style)press('delivery',+values('delivery'));
        if(+values('lock')>=0)press('lock',+values('lock'));
        for(const i of releaseSlots()){
          if(!slots.includes(i))continue;
          const [last,read]=releaseAt(i),style=+values('release'+i),option=input('option'+i).checked;
          if(last!==style||read!==option)press('release',i,{style,option});
        }
        if(+values('receiver')>0)press('motion',+values('receiver'),{lane:+values('lane')});
      }
      modal.close();
      if(opened)breakHuddle();
    };
    tickAdjustments();
  }
  function tickAdjustments(){
    const timer=modal.open&&modal.querySelector('.sv-adjust .sv-cover-clock');
    if(!timer)return;
    if(g.stage!=='huddle'||g.ready||g.meter!=null||!captain()||g.party?.watch)return modal.close();
    timer.textContent=g.drill?'Practice':'Play '+g.remaining;
    timer.classList.toggle('urgent',!g.drill&&g.remaining<=4);
  }
  function ui(){
    tickAdjustments();
    SevensCoverage.tick(g);
    broadcast.update(g);
    if(g.show||pick('.sv-scores').inert){
      for(const q of ['.sv-scores','.sv-controls','.sv-grass'])pick(q).inert=!!g.show;
      if(g.show){signature=null;cue='';return}
    }
    const atk=attack(),pre=g.stage==='huddle',live=g.stage==='live',spot=g.x<=50?'OWN '+g.x:'OPP '+(100-g.x);
    const kickoff=g.stage==='kickoff',conversion=g.stage==='try',flying=g.stage==='flight',breakTime=g.stage==='whistle';
    if(!pre||g.meter!=null||g.ready)opened=false;
    if(!opened||!trickOptions())trickPage=false;
    const sky=pick('.sv-sky');sky.hidden=!g.storm&&(!!g.drill||!g.weather?.label);
    if(!sky.hidden)setText('.sv-sky',g.storm?'⚡ Storm · '+g.storm.plays+(g.storm.plays===1?' play':' plays'):g.weather.label+(Math.abs(g.weather.wind)>.1?(g.weather.wind>0?' ↓':' ↑'):''));
    const returnPlay=g.returning&&(kickoff||live||flying),timing=kicking()&&g.meter!=null;
    for(let i=0;i<2;i++){
      const q='[data-side="'+i+'"]';
      pick(q).classList.toggle('has-ball',(kickoff||flying&&g.returning?1-g.attack:g.attack)===i);
      setText(q+' b',String(g.score[i]));
      setText(q+' i',g.rules?'':'▰'.repeat(g.timeouts[i])+'▱'.repeat((g.variant==='night'?1:g.q===5?2:3)-g.timeouts[i]));
    }
    setText('.sv-time',g.rules?periodLabel(g).toUpperCase():g.drill?'REP '+g.rep:g.q===5?'OT • '+(['1ST DRIVE','2ND DRIVE'][g.ot]||'NEXT SCORE'):'Q'+g.q+'  '+Math.floor(g.time/60)+':'+String(g.time%60).padStart(2,'0'));
    pick('.sv-time').classList.toggle('sv-winding',g.clockRunning);
    const pc=pick('.sv-playtime');
    pc.hidden=!!g.drill||!pre&&!kickoff&&!conversion;
    if(!pc.hidden){
      pc.classList.toggle('sv-low',g.remaining<=4);
      pc.classList.toggle('sv-held',!!g.waitDefense);
      setText('.sv-playtime',(g.waitDefense?'Ⅱ  SET D  ':pre?'PLAY  ':'KICK  ')+String(g.remaining).padStart(2,'0'));
    }
    setText('.sv-down',g.drill?book.drills[g.drill][0]:returnPlay?(live?'KICK RETURN':g.onside?'ONSIDE':'KICKOFF'):g.trying?(g.x===98?'GO FOR TWO':'PAT • 33 YD'):
      flying?g.note.toUpperCase():['','1ST','2ND','3RD','4TH'][g.down]+' & '+(g.line===100?'GOAL':g.line-g.x)+'  •  '+spot);
    const rush=live&&!atk&&g.engaged&&!g.spent;
    const effort=g.moves?.[g.selected];
    const clock=pick('.sv-clock-btn');clock.hidden=!g.canTimeout;
    if(g.canTimeout)setText('.sv-clock-btn button','T/O × '+g.timeouts[g.side]);
    const charged=(g.abilities||[]).filter(([i,name,n,spent,goal])=>!spent&&name!=='Frame Rate'&&n>=(goal??book.goals[name])&&(name==='Rune Prison'?true:['Lockout','Lockdown'].includes(name)?!atk:atk?i<4:i>=4));
    const effect=live?g.effects.join(' + '):'';
    const combo=duos?.cues(g);
    const ready=pre&&!g.trying&&!g.trick?combo?.ready||[]:[];
    const charge=pre&&!g.trying?(ready.length?ready:charged.map(([i,name])=>name+' • '+L.cards[sides[g.side].cards[i]]?.name)).join('   /   '):'';
    const flashes=(g.fx||[]).map(([side,i,name])=>L.cards[sides[side].cards[i]].name+' • '+name);
    const buffs=pick('.sv-buffs');
    if(combo?.active.length){
      cue=combo.active.join('  /  ');until=performance.now()+320;
      buffs.style.setProperty('--beam',combo.color);
    }else if(flashes.length){
      cue=flashes.join('  /  ');until=performance.now()+950;
      buffs.style.setProperty('--beam',book.signatures[g.fx[0][2]].color);
    }
    if(!live||performance.now()>until)cue='';
    buffs.classList.toggle('power-on',!!cue);
    const tag=cue||effect||charge;
    pick('.sv-buffs').hidden=!tag;
    if(tag)setText('.sv-buffs','⚡ '+tag+(effect||cue||ready.length?'':' ready'));
    let hint=g.note;
    if(timing&&g.foot==null)hint=kickoff?'Lock power near the right edge':'Lock power • Need '+Math.max(0,Math.ceil((117-g.x-26)/.4))+'% to reach the posts';
    else if(timing)hint=kickoff?g.onside?'Hit dead center • 12% max recovery':'Stop on gold for a deep kick':'Stop the marker inside the gold zone';
    else if(kickoff)hint=atk?'Receive • Steer right after the catch':g.onside?'Onside • Hit gold for a chance to recover':'Choose a lane, then start the meter';
    else if(conversion)hint=atk?'Kick from 33 yards or play from the 2':'Waiting for the conversion choice';
    else if(pre)hint=g.delay?'Delay of game • Auto-snap at zero':atk?g.ready?'Waiting for defense':g.play>=6?'Designed run • Steer after snap':drawSlot?'Draw route '+drawSlot+' on the field':'Drag from a receiver to draw a route':g.ready?'Defense set • Steer your player':g.party?'Steer before the snap':'Tap to switch • Steer before the snap';
    else if(live)hint=atk?g.ball?'Dash to close on the pass':running()?'Steer to daylight • Shift to dash':'Aim & release • '+g.reach+' yd range'+(assist()?' • Tap to lead':''):
      effort?(effort[0].toUpperCase()+(effort[2]?' • Won the block':' • Stuffed')):rush?'Block engaged • Swim early or spin late':g.engaged?'Fighting through the block':'Steer your defender • Switch or dive';
    else if(breakTime)hint=g.rules?periodLabel(g):g.clockRunning?'Clock running • T/O stops it':g.q===5?'Overtime':g.time===0?'Clock expired':'Play over';
    if(g.timeoutBy>=0&&!timing)hint=(g.timeoutBy===g.side?'Your timeout':'Opponent timeout')+' • '+(pre?'Choose a play':'Clock stopped');
    if(live&&g.catching)hint=g.catch;
    else if(canPass()&&g.heat>.18)hint='Pressure • '+Math.round(100*g.heat)+'%  /  Pass or throw away';
    else if(live&&g.contact?.free)hint=g.contact.free==='pitch'?'Lateral • Ball is live':'Fumble! • Race for possession';
    else if(live&&g.ball)hint=atk?'Time your jump just before the catch':'Jump at the catch point to contest';
    else if(live&&atk&&running())hint=g.contact?.pitch!=null?'Pitch back to '+L.cards[sides[g.side].cards[g.contact.pitch]]?.name+' • Watch for traffic':'Spin head-on • Stiff arm from the side • Hurdle a dive';
    else if(rush)hint='Speed or swim early • Bull or spin after contact';
    if(opened)hint=atk?'Pick a play, then draw routes or snap':'Pick a coverage, then tap a defender to control';
    else if(pre&&g.drill)hint=book.drills[g.drill][1];
    if(pre&&g.waitDefense)hint=atk?'Game clock held • Waiting for defense':'Offense locked • Set defense before zero';
    if(pre&&g.bench!=null&&atk)hint='Six Strong • 6 vs 7  /  '+hint;
    if(locked()&&(pre||live)){
      const who=L.cards[sides[g.side].cards[g.lockSlot]]?.name||'Player '+(g.lockSlot+1);
      if(pre)hint=atk?'Choose a play and steer at the snap':'Steer your defender before the snap';
      else if(callBall())hint='Run your route • Call for a pass';
      else if(atk&&g.lockSlot!==g.runner&&g.lockSlot!==g.target)hint='Steer off the ball';
      else if(!atk&&!rush&&!g.ball)hint='Steer, dash or dive to tackle';
      hint=who+' · '+hint;
    }
    if(live&&g.penalties&&!atk&&g.ball&&!g.contact?.free)hint='Contest with a jump • An early dive risks interference';
    if(g.penalties&&pre&&!atk)hint=g.d.some(p=>p[0]<g.x)?'Offside • Move back across the line':"Flags on • Stay onside and avoid early dives";
    if(g.bound?.[g.side]!=null&&live)hint=L.cards[sides[g.side].cards[g.bound[g.side]]].name+' is chained until the whistle';
    if(canHammer())hint=['Bolt pass • Throw at lightning speed','Strike • Stun a rusher at the snap','Flight • Snap into a flying QB run'][g.storm.mode];
    if(trickPage)hint=g.drill?'Practice • Choose a trick play':'Choose an exchange • The play clock is running';
    if(pre&&atk&&g.trick&&!opened&&!g.ready&&!g.waitDefense)hint=trickTips[g.trick.id];
    if(live&&atk&&exchanging())hint=g.trick.name+' • Exchange in progress';
    if(live&&atk&&canPass()&&g.trick?.ready)hint=(g.trick.passer?'WR'+g.trick.passer:'QB')+' • Throw now or run';
    if(live&&g.duel?.result&&!g.contact?.free)hint=g.duel.result+(g.duel.collision?' • Midair contact':'');
    if(live&&atk&&g.canSlide&&g.contact?.pitch==null)hint='Fake slide to fool a pursuing CPU defender';
    if(pre&&!opened&&!g.ready&&!g.waitDefense&&!g.party?.watch&&captain()&&!g.delay&&!drawSlot&&!canHammer()){
      if(!atk&&g.call===3&&!g.penalties)hint=g.jamRead?'Press • Reading '+SevensCoverage.releases[g.jamRead]:'Press • Predict the release in Assignments';
      if(settingPass()&&!g.trick&&!g.drill){
        const changes=releaseSlots().map(i=>{
          const [style,read]=releaseAt(i);
          return style||read?'WR'+i+' '+[style&&SevensCoverage.releases[style],read&&'Option'].filter(Boolean).join(' + '):'';
        }).filter(Boolean);
        if(changes.length)hint=changes.join('  /  ');
        else if(g.qbMove?.style)hint=deliveries[g.qbMove.style]+' • '+deliveryTips[g.qbMove.style];
      }
    }
    const reads=canPass()?Object.entries(g.readsLive||{}):[];
    if(reads.length&&g.heat<=.18)hint=reads.map(([i,route])=>'WR'+i+' · '+route).join('   /   ');
    if(canPass()&&g.qbMove?.busy)hint=g.qbMove.phase==='pump'?'Pump fake • Resetting':'Releasing • '+deliveries[g.qbMove.style];
    if(tackling()&&!g.contact?.pile&&g.bound?.[g.side]!==g.selected){
      hint=committed()?tackleLabels[committed()]+' • Committed':'Wrap for control • Hit stick head-on • Ankle from behind';
    }
    if(live&&g.contact?.pile)hint=atk?'Wrapped up • Push forward →':'Wrap in progress • Steer into the pile';
    const show=showTiming();
    pick('.sv-hint').hidden=show;
    pick('.sv-catch-clock').hidden=!show;
    if(show)timingTick();
    setText('.sv-hint',g.party?SevensParty.hint(g,sides,hint):hint);
    const sig=[g.lockSlot,g.disguise,g.target,g.party?.slot,g.party?.seat,g.stage,atk,g.foot,g.caster,g.bench,g.hexPick,opened,g.approach,g.depth,g.shade,g.tempo,g.play,g.form,g.call,g.runner,g.scramble,g.dashes,g.canDash,g.onside,!!g.ball,g.selected,g.ready,g.waitDefense,g.jobs,drawSlot,timing,assist(),g.lane,g.engaged,g.spent,g.timeoutBy,g.trying].join(':');
    const motionKey=sig+':'+[g.storm?.plays,g.storm?.mode,canHammer(),g.contact?.arc,g.contact?.free,g.contact?.pitch!=null,g.contact?.ready,
      trickPage,g.tricks,g.trick?.id,g.trick?.phase,g.trick?.ready,g.eligible,g.canSlide,g.duel?.rip,
      g.qbMove?.style,g.qbMove?.canPump,g.qbMove?.busy,g.qbMove?.phase,reads,g.jamRead,!!g.contact?.pile,
      tackling(),committed(),tackleReady()].join('/');
    if(signature===motionKey)return;
    signature=motionKey;
    const desk=pick('.sv-desk'),actions=pick('.sv-actions'),drive=pick('.sv-drive'),buttons=pick('.sv-buttons'),flash=pick('.sv-flash');
    desk.innerHTML='';actions.innerHTML='';drive.hidden=!live;desk.hidden=live;flash.hidden=!breakTime;
    const binder=pick('.sv-book');
    binder.hidden=!opened;
    pick('.sv-field').classList.toggle('is-calling',opened);
    pick('.sv-field').classList.toggle('sv-storm-pick',canHammer());
    pick('.sv-field').classList.toggle('sv-setting',pre&&!atk&&!opened&&!g.party?.watch);
    if(opened)binder.innerHTML=calls(atk);
    const tempo=g.drill?B('finish','Finish'):atk&&!g.trying&&!g.returning?B('tempo',g.tempo?'Hurry ✓':'Hurry',+!g.tempo,g.tempo?'is-chosen':''):'';
    if(breakTime){
      actions.innerHTML=tempo;
      flash.textContent=g.note;
      desk.innerHTML=`<span class="sv-note">${periodLabel(g)} &nbsp; / &nbsp; ${g.drill?'Next rep coming up':g.note.startsWith('Touchdown')?'Touchdown':!g.rules&&g.time===0&&g.q<5?'End of period':'Next play coming up'}</span>`;
    }else if(timing){
      const charging=g.foot==null;
      desk.innerHTML=`<div class="sv-ksteps"><span class="${charging?'current':''}">01　Power ${charging?'':g.foot+'%'}</span>→<span class="${charging?'':'current'}">02　Accuracy</span></div>
        <div class="sv-meter ${charging?'charging':''}"><b style="width:${charging?14:kickoff?g.onside?book.onsideZone:24:g.window}%"></b><i></i></div>`;
      actions.innerHTML=(kickoff?'':B('cancel','Cancel'))+(charging?B('power','Lock power','','sv-main'):B('kick',kickoff?g.onside?'Kick onside':'Kick off':conversion?'Kick PAT • +1':'Kick • '+(117-g.x)+' yd','','sv-main'));
    }else if(kickoff||conversion||flying){
      desk.innerHTML=`<strong class="sv-phase">${esc(conversion?'Touchdown • +6':g.note)}</strong>`;
      if(kickoff&&!atk){
        desk.innerHTML+=choice('lane',['Top','Middle','Bottom'],g.lane);
        actions.innerHTML=(g.q===5?'':B('onside',g.onside?'Switch to deep':'Onside',+!g.onside,g.onside?'is-chosen':''))+
          B('meter',g.onside?'Start onside meter':'Start kick meter','','sv-main');
      }
      if(conversion&&atk)actions.innerHTML=B('meter','Kick PAT • +1','','sv-main')+B('two','Go for two');
    }else if(pre){
      const settings=g.play<6||g.trick||canLock()?B('adjust',g.play<6||g.trick?
        (g.trick?'QB · Catch':'WR · QB · Adjust'):'Lock position'):'';
      if(atk){
        const selected=g.trick?esc(g.trick.name):forms[g.form]+' / '+plays[g.play];
        desk.innerHTML=opened&&!trickPage?choice('form',g.minions?forms:forms.slice(0,5),g.form):
          '<div class="sv-pre-options">'+B('book','▤ '+selected+' · Playbook','', 'sv-openbook')+
          (trickPage?'':settings)+'</div>';
        actions.innerHTML=(g.trick?B('trick','Clear trick',0):g.play<6?g.eligible.map(i=>B('draw','✎ '+i,i,'sv-route r'+i+(drawSlot===i?' is-chosen':''))).join('')+
          B('save','Save')+(SevensBooks.read().length?B('load','Load'):''):'')+
          (!g.rules&&g.variant!=='yard'&&!g.trying&&g.down===4?B('punt','Punt'):'')+(!g.rules&&g.variant!=='yard'&&!g.drill&&!g.trying&&g.x>=57?B('meter','FG'):'')+
          tempo+B('snap',g.ready?'Ready':'Snap →','','sv-main');
      }else{
        const card=L.cards[sides[g.side].cards[g.selected]],job=SevensCoverage.describe(g,g.selected);
        const adjust=(op,options,value)=>B(op,options[value+1],value===1?-1:value+1,value?'is-chosen':'');
        const lock=B('ready','Set defense','','sv-main'),custom=B('assignments','Assignments','','sv-openbook');
        const adjustments=adjust('shade',['Shade ↑','Even','Shade ↓'],g.shade)+adjust('depth',['Shallow','Depth','Deep'],g.depth);
        const who='<span class="sv-note">'+esc(card?.name)+' &nbsp; / &nbsp; '+esc(job)+'</span>';
        if(opened){
          desk.innerHTML=who;
          actions.innerHTML=tempo+adjustments+custom+lock;
        }else{
          // Keep the stick mounted from pre-snap through the whistle, even in party seats.
          drive.hidden=false;
          desk.innerHTML=who;
          const cycle=g.party||locked()?'':B('cycle','Switch');
          buttons.innerHTML=(g.ready||!captain()?'':B('book','▤ '+esc(SevensCoverage.title(g)))+custom)+cycle+
            (g.ready||!captain()?'':lock);
          actions.innerHTML=tempo;
        }
        if(!g.ready&&canLock())desk.innerHTML='<div class="sv-pre-options">'+who+B('adjust','Lock position')+'</div>';
      }
      if(atk&&g.ready){
        desk.innerHTML='<span class="sv-note">Offense locked</span>';
        actions.innerHTML='';
      }
      if(opened&&atk)actions.innerHTML=settings+tempo+(!g.rules&&g.variant!=='yard'&&!g.trying&&g.down===4?B('punt','Punt'):'')+
        (!g.rules&&g.variant!=='yard'&&!g.drill&&!g.trying&&g.x>=57?B('meter','Field goal'):'')+B('book','Use '+(g.trick?esc(g.trick.name):plays[g.play])+' →','','sv-main');
      if(trickPage){
        desk.innerHTML='<span class="sv-note">Exchanges run automatically. You control the throw.</span>';
        actions.innerHTML=B('tricks','← Standard plays')+B('book','Back to field','','sv-main');
      }
      if(canHammer()&&!trickPage){
        const modes=['Bolt pass','Strike','Flight'].map((label,j)=>
          B('hammer',label+'<kbd>'+esc(SevensKeys.label('pass'+(j+1)))+'</kbd>',j,j===g.storm.mode?'is-chosen':''));
        desk.innerHTML='<div class="sv-hammer" role="group" aria-label="Mjolnir • Choose before the snap">'+modes.join('')+'</div>'+desk.innerHTML;
      }
      if(g.caster!=null&&!g.ready&&!trickPage){
        const enemy=sides[1-g.side].cards;
        desk.innerHTML+='<label class="sv-runes">Rune Prison<select aria-label="Chain opponent"><option value="-1">Save for later</option>'+
          enemy.map((key,j)=>!atk&&j===g.bench?'':`<option value="${j}" ${g.hexPick===j?'selected':''}>${esc(L.cards[key].name)} • ${!j?'QB':j<4?'WR '+j:'Line '+(j-3)}</option>`).join('')+'</select></label>';
        desk.querySelector('select').onchange=e=>{press('rune',Number(e.target.value));e.target.blur()};
      }
      if(canHammer())desk.querySelectorAll('[data-s="hammer"]').forEach((b,j)=>b.setAttribute('aria-pressed',String(j===g.storm.mode)));
    }else if(live){
      const dash=B('dash','Dash × '+g.dashes,'','sv-dash');
      const hands=catches.slice(1).map(([key,label])=>B(key,({secure:'Secure',attack:'Attack'})[key]||label,'',g.approach===key?'is-chosen':'')).join('');
      const leap=B('jump','Jump','','sv-main');
      const moves=B('stiff','Stiff arm')+B('hurdle','Hurdle')+B('cutspin','Spin')+B('pitch','Pitch')+(g.canSlide?B('slide','Fake slide','','sv-main'):'');
      const change=locked()||g.party?'':B('switch','Switch');
      const rushMoves=B('speed','Speed')+B('bull','Bull')+B('swim','Swim','','r2')+B('spin','Spin','','r1');
      const arc=B('arc',['Touch','Bullet','Lob'][g.contact?.arc||0]+' ↻','','r2');
      const qb=canPass()&&!!g.qbMove,targets=assist()?g.eligible:[];
      const tackle=tackling(),pile=!!g.contact?.pile;
      const offBall=locked()&&g.lockSlot!==(g.ball?g.target:g.runner);
      const contest=airborne()&&atBall();
      buttons.classList.toggle('sv-contest',contest);
      buttons.classList.toggle('sv-moving-qb',atk&&!!g.canSlide);
      buttons.classList.toggle('sv-trick-pass',!!g.trick?.ready&&canPass());
      buttons.classList.toggle('sv-passing',qb);
      buttons.classList.toggle('sv-six-targets',qb&&targets.length>3);
      buttons.classList.toggle('sv-tackling',tackle);
      buttons.classList.toggle('sv-in-pile',pile);
      if(g.contact?.free||atk&&exchanging())buttons.innerHTML='<b>'+esc(g.note)+'</b>';
      else if(pile){
        buttons.innerHTML='<strong>'+(atk?'Push forward →':'Join the tackle')+'</strong>'+(atk?'':change);
      }
      else if(contest){
        buttons.innerHTML=atk?
          leap+B('catchDive','Dive')+B('rip',g.duel?.rip?'Used':'Rip','','sv-rip')+hands+dash:
          B('swat','Swat','','sv-main')+B('pick','Pick')+leap+change+B('dive','Tackle')+dash;
        if(g.duel?.rip&&atk){const b=buttons.querySelector('[data-s="rip"]');if(b)b.disabled=true}
      }else if(atk){
        if(offBall||g.party&&g.party.slot!==(g.ball?g.target:g.runner))buttons.innerHTML=(callBall()?B('callBall','Call for pass','','sv-main'):'')+dash;
        else if(running())buttons.innerHTML=moves+dash;
        else buttons.innerHTML=targets.map(i=>{
          const read=g.readsLive?.[i];
          const label=read?i+' · '+esc(read):i?'Pass '+i:'QB';
          return B('throw',label,i,'sv-route r'+i+(read?' sv-option-result':''));
        }).join('')+
          arc+(qb?B('delivery',deliveries[g.qbMove.style]+' <span aria-hidden="true">↻</span>','','sv-delivery')+
            B('pump',g.qbMove.canPump?'Pump fake':g.qbMove.phase==='pump'?'Faking':'Used'):'')+
          B('away','Away')+B('run','Run →','','sv-main')+dash;
      }else if(tackle){
        buttons.innerHTML=B('wrap','Wrap','','sv-main')+B('hitstick','Hit stick','','sv-impact')+B('dive','Dive')+
          B('strip','Strip')+B('ankle','Ankle')+change+dash;
      }else buttons.innerHTML=(rush?rushMoves:'')+change+(g.engaged?'':B('dive','Dive','','sv-main')+dash);
      for(const b of buttons.querySelectorAll('[data-s="stiff"],[data-s="cutspin"],[data-s="hurdle"]'))b.disabled=!g.contact?.ready;
      const pitchButton=buttons.querySelector('[data-s="pitch"]');
      if(pitchButton)pitchButton.disabled=g.contact?.pitch==null;
      const key=buttons.querySelector('.sv-dash');
      if(key)key.disabled=!g.canDash;
      for(const button of buttons.querySelectorAll('[data-s]')){
        const op=button.dataset.s,bind=op==='throw'?'pass'+button.dataset.v:({callBall:'action',rip:'stiff',catchDive:'dive',swat:'swim',pick:'spin',pump:'stiff',wrap:'swim',hitstick:'spin',strip:'speed',ankle:'bull'})[op]||op;
        if(qb&&(g.qbMove.busy||op==='pump'&&!g.qbMove.canPump))button.disabled=true;
        if(op==='delivery'){
          button.setAttribute('title',deliveryTips[g.qbMove.style]+' Cycle throwing motion.');
          button.setAttribute('aria-label',deliveries[g.qbMove.style]+'. Change throwing motion');
        }
        if(op==='pump')button.setAttribute('aria-label',g.qbMove.canPump?'Pump fake':'Pump fake used');
        if(op in tackleLabels){
          button.disabled=!tackleReady();
          button.setAttribute('aria-pressed',String(op===committed()));
        }
        if(!atk&&committed()&&['dive','dash'].includes(op))button.disabled=true;
        if(op in tackleLabels||['jump','catchDive','swat','pick','rip','slide','pump','delivery'].includes(op))quickButton(button);
        if(catches.some(([style])=>style===op))button.setAttribute('aria-pressed',String(op===g.approach));
        button.insertAdjacentHTML('beforeend','<kbd>'+esc(SevensKeys.label(bind))+'</kbd>');
      }
    }
    if(!live){
      for(const cls of ['sv-contest','sv-moving-qb','sv-trick-pass','sv-passing','sv-six-targets','sv-tackling','sv-in-pile'])buttons.classList.toggle(cls,false);
    }
    if(g.party)SevensParty.controls(g,{root,actions,drive,buttons,desk},sides,B);
  }
  function liveActionBlocked(a){
    if(g.stage!=='live')return false;
    if(attack()&&g.qbMove?.busy&&['throw','run','away','arc','dash'].includes(a))return true;
    if(!attack()&&committed()&&['dive','dash'].includes(a))return true;
    return g.contact?.pile&&['dash','dive','pitch','stiff','cutspin','hurdle'].includes(a);
  }
  function click(a,v,b){
    if(a==='exitmatch'){leave();return}
    if(a==='reconnect'){connect({mode:'seven',kind:'resume'});return}
    if(a==='retrylink'){connect(request);return}
    if(a==='copy'){navigator.clipboard.writeText(v).then(()=>b.textContent='Copied').catch(()=>toast('Select the code to copy it.'));return}
    if(['seat','launch','callBall','searchParty'].includes(a))return press(a,+v);
    if(!g)return;
    if(['heads','tails','receive','kickfirst','continue'].includes(a))return press(a);
    if(a==='finish'&&g.drill)return press('finish');
    if(a==='pause')return pause();
    if(a==='resume')return resume();
    if(a==='camera')return SevensVenues.switchCamera(b);
    if(a==='booth')return booth?.set(v,b);
    if(a==='sound'){toggleVolume();if(!volume())booth?.quiet();b.textContent='Sound • '+(volume()?'ON':'OFF');return}
    if(a==='assist'){setAssist(!assist());b.textContent='Tap throws • '+(assist()?'ON':'OFF');return}
    if(a==='quit'){
      if(request.kind==='demo'||g.party?.watch||confirm(g.party?'Leave the party?':'Leave this game and take the loss?'))leave();
      return;
    }
    if(a==='hammer'){if(canHammer())press('hammer',+v);return}
    if(a==='tricks')return toggleTricks();
    if(a==='trick')return chooseTrick(+v);
    if(a==='slide'){if(g.canSlide&&attack())press(a);return}
    if(a==='delivery'){if(canPass())changeDelivery();return}
    if(a==='pump')return pump();
    if(a in tackleLabels){if(tackleReady())press(a);return}
    if(liveActionBlocked(a))return;
    if(['swat','pick','catchDive','rip'].includes(a)){
      if(airborne()&&atBall()&&attack()===['catchDive','rip'].includes(a))press(a);
      return;
    }
    if(a==='book')return toggleBook();
    if(a==='adjust')return adjustments();
    if(a==='assignments'){
      release();SevensCoverage.open(g,sides,press);return;
    }
    if(['arc','hurdle','stiff','cutspin','jump','pitch'].includes(a))return press(a);
    if(['play','defend','ready','meter'].includes(a)&&opened)breakHuddle();
    if(a==='draw'){drawSlot=drawSlot===+v?0:+v;ui();return}
    if(a==='save'){
      SevensBooks.store(g);signature=null;ui();return;
    }
    if(a==='load')return SevensBooks.load(saved=>{
      if(end||!attack()||g.stage!=='huddle'||g.ready)return toast('Choose a play in the next huddle');
      if(saved.form===5&&!g.minions)return toast('Minions needs Quan at QB');
      press('form',saved.form);press('play',saved.play);
      saved.routes.forEach((points,i)=>press('route',i+1,{points}));
      // A manually drawn path ends the read, so restore optional reads last.
      for(const [i,[style,option]] of Object.entries(saved.releases||{}))press('release',+i,{style,option});
      drawSlot=0;
    });
    if(a==='cycle')return press('select',(g.selected+1)%g.d.length);
    if(['shade','depth','tempo','away','secure','attack','rac','onehand','toe','speed','bull','power','meter','cancel','kick','two','timeout','lane','onside','swim','spin'].includes(a))return press(a,+v);
    if(['play','form','defend','throw','run','dash','dive','switch','snap','ready','punt'].includes(a)){
      drawSlot=0;press(a,+v);
    }
  }
  function message(m){
    if(m.type==='error'){
      stop();home();if(m.message.startsWith('Refresh GFA Club'))requireRefresh();else toast(m.message);return;
    }
    if(m.type==='end')return finish(m);
    if(request.kind!=='demo'){
      try{sessionStorage.setItem(activeKey,'seven')}catch{} // Allow play with full browser storage.
    }
    if(m.type==='wait'){
      if(m.party)return SevensParty.lobby(root,m,B,press);
      root.innerHTML=`<div class="sv-center"><div class="sv-box sv-result"><small>ONLINE / ${m.fee?m.fee+' COINS':'FREE'}</small><h2>${m.code?'Private room':request.kind==='ranked'?'Finding a ranked rival…':request.kind==='winter'?'Finding a winter rival…':request.kind==='circuit'?'Finding a challenger…':'Searching for a coach…'}</h2>
        ${m.code?`<code>${esc(m.code)}</code>${B('copy','Copy room code',m.code)}`:''}<p>${request.kind==='circuit'&&request.event==='hill'?'Waiting in line for the crown. Leave at any time.':request.kind==='circuit'&&request.event==='cup'?'Check in here for at least 150 seconds to advance if your opponent is absent.':'Searching for up to three minutes. Entry is taken when you meet at midfield.'}</p>${B('exitmatch','Cancel search')}</div></div>`;
      return;
    }
    if(m.sides){
      sides=m.sides;
      if(typeof SevensModes!=='undefined')SevensModes.enter(request,sides);
    }
    const old=g;g=m;received=performance.now();record(m,old);

    if(!pitch)startGame();
    broadcast.spotlight.observe(m,old);
    booth?.observe(m,old,paused);
    if(old?.stage!==m.stage){
      if(modal.open&&modal.querySelector('.sv-quickbook,.sv-adjust'))modal.close();
      if(old?.stage==='huddle'&&m.stage==='live'&&!attack()&&old.attack===m.attack){
        // The server resets sticks at the snap. Continue only while an input is actually held.
        if(across||down)move(across,down);
      }else release();
      drawSlot=0;
      opened=captain()&&m.stage==='huddle'&&(!m.tempo||m.drill==='lab'&&m.rep===1);
      sound(m.stage==='live'?'snap':m.stage==='whistle'?m.note.includes('Touchdown')?'score':'end':'menu');
    }
    if(m.storm&&(!old?.storm||m.stage==='live'&&old.stage!=='live')&&volume?.()&&typeof SevensPowers!=='undefined'){
      try{SevensPowers.thunder(audioContext?.(),m.stage==='live'&&m.storm.mode===1)}catch{}
    }
    if(old&&m.catchId>old.catchId&&m.stage==='live')sound('catch');
    if(aim&&!canPass())release();
    pitch.update(m);pitch.stamp(performance.now());ui();
  }
  function connect(d){
    const venue=SevensVenues.info();
    root.innerHTML=`<section class="sv-center sv-arrival" style="--scene:url('${venue.src}')"><div class="sv-box sv-result"><small>GFA SEVENS &nbsp; / &nbsp; ${venue.area}</small><h2>${venue.name}</h2><p>Connecting to the stadium</p>${B('exitmatch','Back')}</div></section>`;
    const entry={...d,attempt:socket?.attempt,sevens:SEVENS_VERSION,token:d.kind==='demo'&&d.home!=='mine'?'':token()};
    const ws=socket=gameLink(entry,m=>{
      if(socket===ws&&!end)message(m);
    },()=>{
      if(socket!==ws||end)return;
      booth?.quiet();
      const again=request.kind!=='demo'&&(g||sessionStorage.getItem(activeKey)==='seven'||d.kind==='resume');
      animate(null);
      root.innerHTML=`<div class="sv-center"><div class="sv-box"><h2>Connection lost</h2><p>${again?'Reconnect within 15 seconds to keep this game.':'The stadium did not respond. Check your connection and try again.'}</p>${again?B('reconnect','Reconnect','','sv-main'):B('retrylink','Try again','','sv-main')}${B('exitmatch','Return to menu')}</div></div>`;
      if(modal.open&&modal.querySelector('.sv-adjust'))modal.close();
      SevensCoverage.close();filmTick=null;frames=[];release();pitch=g=null;signature=null;paused=false;
    },status=>{
      const hint=pick('.sv-result p');
      if(socket===ws&&hint)hint.textContent=status;
    });
  }
  connect(request);
  return {click,active:()=>!end};
}
