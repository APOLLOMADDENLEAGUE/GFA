'use strict';
function sevensMatch(root,{button:B,sound,home,help,assist,setAssist,volume,toggleVolume,animate},request){
  const pick=q=>root.querySelector(q),book=L.playbook;
  const forms=Object.keys(book.forms),plays=Object.keys(book.plays);
  let broadcast,socket,g,sides,pitch,aim,draft,signature,drawSlot=0,aimPointer,received=0;
  let end=false,across=0,down=0,lastMove=0,joystick=null,paused=false;
  const held=new Set(),activeKey='gfa-active',savedKey='sevens-play-v1';
  const attack=()=>g.side===g.attack;
  const running=()=>!!g.runner||g.scramble;
  const canPass=()=>g.stage==='live'&&attack()&&!g.ball&&!running();
  const press=(op,n=0,data={})=>{
    if(socket?.readyState===1)socket.send(JSON.stringify({op,n,...data}));
  };
  const kicking=()=>g.stage==='kickoff'?!attack():attack()&&(g.stage==='try'||g.stage==='huddle'&&g.meter!=null);
  // Animate between authoritative meter samples, including after a reconnect.
  const meter=()=>100*Math.cos((g.t-g.meter+(paused&&g.solo?0:Math.min(.1,(performance.now()-received)/1000)))*2.65);
  const periodLabel=m=>m.rep?'Rep '+m.rep:m.q===5?'OT':'Q'+m.q;
  function keyboard(e){
    if(!g||g.show&&!paused||modal.open||e.target.matches('input,select,textarea')||end)return;
    const k=e.key.toLowerCase(),first=e.type==='keydown';
    if(k==='escape'&&first&&!e.repeat){pause();return}
    if(paused)return;
    if(['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright'].includes(k)){
      e.preventDefault();
      if(e.repeat)return;
      if(first)held.add(k);else held.delete(k);
      const is=(s,dir)=>+(held.has(s)||held.has('arrow'+dir));
      move(is('d','right')-is('a','left'),is('s','down')-is('w','up'));return;
    }
    if(!first||e.repeat)return;
    if(k===' '){
      e.preventDefault();
      if(kicking())press(g.meter==null?'meter':'kick');
      else if(g.stage==='huddle')press(attack()?'snap':'ready');
      else if(g.stage==='live')press(attack()?running()||g.ball?'dash':'run':'dive');
    }
    if(k==='shift'&&g.canDash)press('dash');
    if(k==='t'&&g.canTimeout)press('timeout');
    if(k==='z'&&!attack())press('swim');
    if(k==='x'&&!attack())press('spin');
    if(k==='q'&&!attack())press('switch');
    if(k==='v'&&canPass())press('away');
    if(k==='c'&&!attack())press('speed');
    if(k==='b'&&!attack())press('bull');
    if(attack()&&g.ball&&['j','k','l'].includes(k))press({j:'secure',k:'attack',l:'rac'}[k]);
    if(/^[1-6]$/.test(k)&&canPass()&&g.eligible.includes(+k))press('throw',+k);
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
    paused=true;release();
    if(g.solo)press('pause',1);
    pick('.sv-pause').innerHTML=`<div class="sv-box"><h2>${g.solo?'Game paused':'Online • Clock running'}</h2>
      <div class="sv-row">${B('resume','Resume','','sv-main')+B('assist','Tap throws • '+(assist()?'ON':'OFF'))+B('sound','Sound • '+(volume()?'ON':'OFF'))}</div>
      ${g.drill?B('finish','Finish practice','','sv-main'):''}
      ${g.solo&&lastClip?player():''}${boosts()}${summary(g.stats,g.side)}${help()}${B('quit',g.drill?'Quit without recap':request.kind==='demo'?'End exhibition':'Forfeit match','','sv-danger')}</div>`;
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
      const status=active?'Active':spent?'Used':count===goal?'Ready':count+' / '+goal;
      return `<div><b>${esc(player)}</b>${name}<b class="${active||status==='Ready'?'sv-gold':''}">${status}</b></div>`;
    });
    if(!rows.length)return `<h3>Game abilities</h3><p>Start a signature edition or a ${book.abilityOvr}+ OVR card to earn an ability.</p>`;
    return '<h3>Game abilities</h3><div class="sv-summary">'+rows.join('')+'</div>'+sides[g.side].cards.map((id,i)=>powerInfo(L.cards[id],i)).join('');
  }
  function summary(stats,i){
    const rows=[['Plays','plays'],['Passing yards','passYds'],['Rushing yards','rushYds'],['First downs','firsts'],['Touchdowns','td'],['Sacks','sacks'],['Interceptions','picks'],['Field goals','fg'],['Extra points','pat'],['Two-point makes','two'],['Kick returns','returns'],['Return yards','returnYds']];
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
      const priority=+!!big+2*!!m.celebrate+3*scored+2*(scored&&m.q>=4);
      const label=periodLabel(m)+'  •  '+(m.highlight||m.note);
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
    stop();const i=g?.side||0;
    filmTick=null;
    const reel=clips.length?clips:lastClip?[lastClip]:[];
    const tally=m.score&&sides?`<div class="sv-tally">${logo(sides[i].team)} <strong>${m.score[i]} – ${m.score[1-i]}</strong> ${logo(sides[1-i].team)}</div>`:'';
    sound(m.title==='Victory'?'score':'end');
    root.innerHTML=`<section class="sv-center"><div class="sv-box sv-result"><small>GFA SEVENS &nbsp; / &nbsp; FINAL</small>
      <h1>${esc(m.title)}</h1>${tally}<p>${esc(m.detail)} ${m.earned?' • +'+coins(m.earned):''}</p>
      ${reel.length?player():''}
      ${breakdown(m.analytics,i)}${m.stats?summary(m.stats,i)+scoring(m.scoring,i):''}
      <div class="sv-row">${B('back','Main menu')+B('mode',request.kind==='season'?'Season':'Play again',request.drill?'practice':request.kind==='season'?'season':['quick','join','private'].includes(request.kind)?'online':'kickoff','sv-main')}</div></div></section>`;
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
      if(aimPointer!=null||e.button!==0||paused||!['live','huddle'].includes(g.stage)||g.meter!=null)return;
      const p=pitch.point(e);
      if(!attack())return press('select',nearest(g.d,p));
      if(g.stage==='huddle'){
        if(g.play>=6||g.ready||g.meter!=null)return;
        const slot=drawSlot||1+nearest(g.o.slice(1,g.drill==='duel'?2:g.form===5?7:4),p);
        const [x,y]=g.o[slot];
        if(!drawSlot&&Math.hypot(p[0]-x,p[1]-y+2)>5)return;
        draft={slot,points:[]};addPoint(p);
      }else if(canPass()){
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
      }else if(aim&&canPass()){
        if(assist()&&Math.hypot(start[0]-e.clientX,start[1]-e.clientY)<9)press('throw',g.eligible[nearest(g.eligible.map(j=>g.o[j]),p)]);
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
    root.innerHTML=`<div class="sv-field">
      <div class="sv-scores">${sides.map((s,i)=>`<div class="sv-score" data-side="${i}">${logo(s.team)}<span>${i===g.side?'YOU':esc(s.name)}</span><b>0</b><i class="sv-tos"></i></div>`).join('')}
        <div class="sv-time"></div><div class="sv-down"></div>${B('pause','Ⅱ<span class="sv-sr">Pause</span>','','sv-break')}</div>
      <div class="sv-grass"><canvas aria-label="Football field. Draw receiver routes before the snap. Aim a pass by holding and releasing on the field."></canvas>
        <div class="sv-playtime" hidden></div><div class="sv-buffs" hidden></div><div class="sv-clock-btn" hidden>${B('timeout','Timeout')}</div><div class="sv-flash" hidden></div></div>
      <div class="sv-controls"><div class="sv-hint"></div><div class="sv-desk"></div>
        <div class="sv-drive" hidden><div class="sv-stick" aria-label="Drag to steer"><div class="sv-knob"></div></div><div class="sv-buttons"></div></div>
        <div class="sv-actions"></div></div><div class="sv-presentation" hidden></div><div class="sv-pause" hidden></div></div>`;
    const canvas=pick('.sv-grass canvas');
    broadcast=sevensBroadcast(pick('.sv-presentation'),sides,B);
    pitch=Stadium.field(canvas,sides);fieldInput(canvas);padInput();listen();
    animate(t=>{
      if(paused&&filmTick){filmTick(t);return}
      if(g.show){if(!paused)broadcast.paint(g,t);return}
      pitch.paint(t,draft,aim);
      if(g?.meter!=null&&pick('.sv-meter i'))pick('.sv-meter i').style.left=(50+meter()/2)+'%';
    });
    if(g.paused)pause();
  }
  function setText(q,txt){const el=pick(q);if(el.textContent!==txt)el.textContent=txt}
  function choice(k,arr,n){
    return `<div class="sv-choice">${arr.map((s,j)=>B(k,s,j,j===n?'is-chosen':'')).join('')}</div>`;
  }
  let cue='',until=0;
  function ui(){
    broadcast.update(g);
    if(g.show||pick('.sv-scores').inert){
      for(const q of ['.sv-scores','.sv-controls','.sv-grass'])pick(q).inert=!!g.show;
      if(g.show){signature=null;cue='';return}
    }
    const atk=attack(),pre=g.stage==='huddle',live=g.stage==='live',spot=g.x<=50?'OWN '+g.x:'OPP '+(100-g.x);
    const kickoff=g.stage==='kickoff',conversion=g.stage==='try',flying=g.stage==='flight',breakTime=g.stage==='whistle';
    const returnPlay=g.returning&&(kickoff||live||flying),timing=kicking()&&g.meter!=null;
    for(let i=0;i<2;i++){
      const q='[data-side="'+i+'"]';
      pick(q).classList.toggle('has-ball',(kickoff||flying&&g.returning?1-g.attack:g.attack)===i);
      setText(q+' b',String(g.score[i]));
      setText(q+' i','▰'.repeat(g.timeouts[i])+'▱'.repeat((g.q===5?2:3)-g.timeouts[i]));
    }
    setText('.sv-time',g.drill?'REP '+g.rep:g.q===5?'OT • '+(['1ST DRIVE','2ND DRIVE'][g.ot]||'NEXT SCORE'):'Q'+g.q+'  '+Math.floor(g.time/60)+':'+String(g.time%60).padStart(2,'0'));
    pick('.sv-time').classList.toggle('sv-winding',g.clockRunning);
    const pc=pick('.sv-playtime');
    pc.hidden=!!g.drill||!pre&&!kickoff&&!conversion;
    if(!pc.hidden){
      pc.classList.toggle('sv-low',g.remaining<=4);
      setText('.sv-playtime',(pre?'PLAY  ':'KICK  ')+String(g.remaining).padStart(2,'0'));
    }
    setText('.sv-down',g.drill?book.drills[g.drill][0]:returnPlay?(live?'KICK RETURN':g.onside?'ONSIDE':'KICKOFF'):g.trying?(g.x===98?'GO FOR TWO':'PAT • 33 YD'):
      flying?g.note.toUpperCase():['','1ST','2ND','3RD','4TH'][g.down]+' & '+(g.line===100?'GOAL':g.line-g.x)+'  •  '+spot);
    const rush=live&&!atk&&g.engaged&&!g.spent;
    const effort=g.moves?.[g.selected];
    const clock=pick('.sv-clock-btn');clock.hidden=!g.canTimeout;
    if(g.canTimeout)setText('.sv-clock-btn button','T/O × '+g.timeouts[g.side]);
    const charged=(g.abilities||[]).filter(([i,name,n,spent,goal])=>!spent&&n>=(goal??book.goals[name])&&(name==='Lockout'?!atk:atk?i<4:i>=4));
    const effect=live?g.effects.join(' + '):'';
    const charge=pre&&!g.trying?charged.map(([i,name])=>name+' • '+L.cards[sides[g.side].cards[i]]?.name).join('   /   '):'';
    const flashes=(g.fx||[]).map(([side,i,name])=>L.cards[sides[side].cards[i]].name+' • '+name);
    const buffs=pick('.sv-buffs');
    if(flashes.length){
      cue=flashes.join('  /  ');until=performance.now()+950;
      buffs.style.setProperty('--beam',book.signatures[g.fx[0][2]].color);
    }
    if(!live||performance.now()>until)cue='';
    buffs.classList.toggle('power-on',!!cue);
    const tag=cue||effect||charge;
    pick('.sv-buffs').hidden=!tag;
    if(tag)setText('.sv-buffs','⚡ '+tag+(effect||cue?'':' ready'));
    let hint=g.note;
    if(timing)hint=kickoff?g.onside?'Hit dead center • 12% max recovery':'Stop on gold for a deep kick':'Stop the marker inside the gold zone';
    else if(kickoff)hint=atk?'Receive • Steer right after the catch':g.onside?'Onside • Hit gold for a chance to recover':'Choose a lane, then start the meter';
    else if(conversion)hint=atk?'Kick from 33 yards or play from the 2':'Waiting for the conversion choice';
    else if(pre)hint=g.delay?'Delay of game • Auto-snap at zero':atk?g.ready?'Waiting for defense':g.play>=6?'Designed run • Steer after snap':drawSlot?'Draw route '+drawSlot+' on the field':'Drag from a receiver to draw a route':'Tap a defender to control them';
    else if(live)hint=atk?g.ball?'Dash to close on the pass':running()?'Steer to daylight • Shift to dash':'Aim & release • '+g.reach+' yd range'+(assist()?' • Tap to lead':''):
      effort?(effort[0].toUpperCase()+(effort[2]?' • Won the block':' • Stuffed')):rush?'Block engaged • Swim early or spin late':g.engaged?'Fighting through the block':'Steer to take control • Switch or dive';
    else if(breakTime)hint=g.clockRunning?'Clock running • T/O stops it':g.q===5?'Overtime':g.time===0?'Clock expired':'Play over';
    if(g.timeoutBy>=0&&!timing)hint=(g.timeoutBy===g.side?'Your timeout':'Opponent timeout')+' • '+(pre?'Choose a play':'Clock stopped');
    if(live&&g.catching)hint=g.catch;
    else if(canPass()&&g.heat>.18)hint='Pressure • '+Math.round(100*g.heat)+'%  /  Pass or throw away';
    else if(live&&atk&&g.ball)hint='Pick a catch or dash to the ball';
    else if(rush)hint='Speed or swim early • Bull or spin after contact';
    if(pre&&g.drill)hint=book.drills[g.drill][1];
    else if(pre&&g.weather&&!drawSlot&&!g.ready){
      const {rain,wind}=g.weather;
      hint=(rain?'Rain':'Dry')+(wind?' • Wind '+(wind>0?'↓':'↑'):'')+'  /  '+hint;
    }
    setText('.sv-hint',hint);
    const sig=[g.stage,atk,g.approach,g.depth,g.shade,g.tempo,g.play,g.form,g.call,g.runner,g.scramble,g.dashes,g.canDash,g.onside,!!g.ball,g.selected,g.ready,drawSlot,timing,assist(),g.lane,g.engaged,g.spent,g.timeoutBy,g.trying].join(':');
    if(signature===sig)return;
    signature=sig;
    const desk=pick('.sv-desk'),actions=pick('.sv-actions'),drive=pick('.sv-drive'),buttons=pick('.sv-buttons'),flash=pick('.sv-flash');
    desk.innerHTML='';actions.innerHTML='';drive.hidden=!live;desk.hidden=live;flash.hidden=!breakTime;
    const tempo=g.drill?B('finish','Finish'):atk&&!g.trying&&!g.returning?B('tempo',g.tempo?'Hurry ✓':'Hurry',+!g.tempo,g.tempo?'is-chosen':''):'';
    if(breakTime){
      actions.innerHTML=tempo;
      flash.textContent=g.note;
      desk.innerHTML=`<span class="sv-note">${periodLabel(g)} &nbsp; / &nbsp; ${g.drill?'Next rep coming up':g.note.startsWith('Touchdown')?'Touchdown':g.time===0&&g.q<5?'End of period':'Next play coming up'}</span>`;
    }else if(timing){
      desk.innerHTML=`<div class="sv-meter"><b style="width:${kickoff?g.onside?book.onsideZone:24:g.window}%"></b><i></i></div>`;
      actions.innerHTML=(kickoff?'':B('cancel','Cancel'))+B('kick',kickoff?g.onside?'Kick onside':'Kick off':conversion?'Kick PAT • +1':'Kick • '+(117-g.x)+' yd','','sv-main');
    }else if(kickoff||conversion||flying){
      desk.innerHTML=`<strong class="sv-phase">${esc(conversion?'Touchdown • +6':g.note)}</strong>`;
      if(kickoff&&!atk){
        desk.innerHTML+=choice('lane',['Top','Middle','Bottom'],g.lane);
        actions.innerHTML=(g.q===5?'':B('onside',g.onside?'Switch to deep':'Onside',+!g.onside,g.onside?'is-chosen':''))+
          B('meter',g.onside?'Start onside meter':'Start kick meter','','sv-main');
      }
      if(conversion&&atk)actions.innerHTML=B('meter','Kick PAT • +1','','sv-main')+B('two','Go for two');
    }else if(pre){
      if(atk){
        desk.innerHTML=choice('form',g.minions?forms:forms.slice(0,5),g.form)+choice('play',g.drill==='duel'?plays.slice(0,6):plays,g.play);
        actions.innerHTML=(g.play<6?g.eligible.map(i=>B('draw','✎ '+i,i,'sv-route r'+i+(drawSlot===i?' is-chosen':''))).join('')+
          B('save','Save')+(localStorage.getItem(savedKey)?B('load','Load'):''):'')+
          (!g.trying&&g.down===4?B('punt','Punt'):'')+(!g.drill&&!g.trying&&g.x>=57?B('meter','FG'):'')+
          tempo+B('snap',g.ready?'Ready':'Snap →','','sv-main');
      }else{
        desk.innerHTML=choice('defend',book.cover,g.call)+`<span class="sv-note">${esc(L.cards[sides[g.side].cards[g.selected]]?.name)} &nbsp; / &nbsp; ${['Match a receiver','Guard a zone','Bring the safety','Close coverage'][g.call]}</span>`;
        const adjust=(op,options,value)=>B(op,options[value+1],value===1?-1:value+1,value?'is-chosen':'');
        actions.innerHTML=tempo+adjust('shade',['Shade ↑','Even','Shade ↓'],g.shade)+adjust('depth',['Shallow','Depth','Deep'],g.depth)+B('cycle','Switch')+B('ready',g.ready?'Set':'Set defense','','sv-main');
      }
    }else if(live){
      const dash=B('dash','Dash × '+g.dashes,'','sv-dash');
      const hands=[['secure','Secure'],['attack','Attack'],['rac','Run']].map(([key,label])=>
        B(key,label,'',g.approach===key?'is-chosen':'')).join('');
      buttons.innerHTML=atk?g.ball?hands+dash:running()?dash:
        (assist()?g.eligible.map(i=>B('throw','Pass '+i,i,'sv-route r'+i)).join(''):'')+B('away','Throw away')+B('run','Run →','','sv-main')+dash:
        (rush?B('speed','Speed')+B('bull','Bull')+B('swim','Swim','','r2')+B('spin','Spin','','r1'):'')+
        B('switch','Switch')+(g.engaged?'':B('dive','Dive','','sv-main')+dash);
      const key=buttons.querySelector('.sv-dash');
      if(key)key.disabled=!g.canDash;
    }
  }
  function click(a,v,b){
    if(a==='exitmatch'){leave();return}
    if(a==='reconnect'){connect({mode:'seven',kind:'resume'});return}
    if(a==='copy'){navigator.clipboard.writeText(v).then(()=>b.textContent='Copied').catch(()=>toast('Select the code to copy it.'));return}
    if(!g)return;
    if(['heads','tails','receive','kickfirst','continue'].includes(a))return press(a);
    if(a==='finish'&&g.drill)return press('finish');
    if(a==='pause')return pause();
    if(a==='resume')return resume();
    if(a==='sound'){toggleVolume();b.textContent='Sound • '+(volume()?'ON':'OFF');return}
    if(a==='assist'){setAssist(!assist());b.textContent='Tap throws • '+(assist()?'ON':'OFF');return}
    if(a==='quit'){
      if(request.kind==='demo'||confirm('Leave this game and take the loss?'))leave();
      return;
    }
    if(a==='draw'){drawSlot=drawSlot===+v?0:+v;ui();return}
    if(a==='save'){
      localStorage.setItem(savedKey,JSON.stringify({form:g.form,play:g.play,routes:g.routes.map(path=>path.map(([x,y])=>[x-g.x,y]))}));
      toast('Play saved on this device');signature=null;ui();return;
    }
    if(a==='load'){
      const saved=JSON.parse(localStorage.getItem(savedKey));
      if(saved.form===5&&!g.minions)return toast('Minions needs Quan at QB');
      press('form',saved.form);press('play',saved.play);
      saved.routes.forEach((points,i)=>press('route',i+1,{points}));drawSlot=0;return;
    }
    if(a==='cycle')return press('select',(g.selected+1)%7);
    if(['shade','depth','tempo','away','secure','attack','rac','speed','bull','meter','cancel','kick','two','timeout','lane','onside','swim','spin'].includes(a))return press(a,+v);
    if(['play','form','defend','throw','run','dash','dive','switch','snap','ready','punt'].includes(a)){
      drawSlot=0;press(a,+v);
    }
  }
  function message(m){
    if(m.type==='error'){
      stop();home();if(m.message.startsWith('Refresh GFA Club'))requireRefresh();else toast(m.message);return;
    }
    if(m.type==='end')return finish(m);
    if(request.kind!=='demo')sessionStorage.setItem(activeKey,'seven');
    if(m.type==='wait'){
      root.innerHTML=`<div class="sv-center"><div class="sv-box sv-result"><small>ONLINE / ${m.fee?'25 COINS':'FREE'}</small><h2>${m.code?'Private room':'Searching for a coach…'}</h2>
        ${m.code?`<code>${esc(m.code)}</code>${B('copy','Copy room code',m.code)}`:''}<p>Searching for up to three minutes. Entry is taken when you meet at midfield.</p>${B('exitmatch','Cancel search')}</div></div>`;
      return;
    }
    if(m.sides)sides=m.sides;
    const old=g;g=m;received=performance.now();record(m,old);

    if(!pitch)startGame();
    if(old?.stage!==m.stage){
      release();drawSlot=0;
      sound(m.stage==='live'?'snap':m.stage==='whistle'?m.note.includes('Touchdown')?'score':'end':'menu');
    }
    if(old?.ball&&!m.ball&&m.runner&&m.stage==='live')sound('catch');
    if(aim&&!canPass())release();
    pitch.update(m);pitch.stamp(performance.now());ui();
  }
  function connect(d){
    root.innerHTML=`<section class="sv-center"><div class="sv-box sv-result"><small>GFA SEVENS</small><h2>Taking the field…</h2><p>Connecting to the stadium</p>${B('exitmatch','Back')}</div></section>`;
    const ws=socket=new WebSocket(API.replace(/^http/,'ws')+'live');
    ws.onopen=()=>{if(socket===ws)ws.send(JSON.stringify({...d,sevens:SEVENS_VERSION,token:d.kind==='demo'&&d.home!=='mine'?'':token()}))};
    ws.onmessage=e=>{if(socket===ws)message(JSON.parse(e.data))};
    ws.onclose=()=>{
      if(socket!==ws||end)return;
      const again=request.kind!=='demo'&&sessionStorage.getItem(activeKey);
      animate(null);
      root.innerHTML=`<div class="sv-center"><div class="sv-box"><h2>Connection lost</h2><p>${again?'Reconnect within 15 seconds to keep this game.':'Try opening a new game.'}</p>${again?B('reconnect','Reconnect','','sv-main'):''}${B('exitmatch','Return to menu')}</div></div>`;
      filmTick=null;frames=[];release();pitch=g=null;signature=null;paused=false;
    };
  }
  connect(request);
  return {click,active:()=>!end};
}
