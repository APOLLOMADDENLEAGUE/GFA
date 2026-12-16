'use strict';
function sevensMatch(root,{button:B,sound,home,help,assist,setAssist,volume,toggleVolume,animate},request){
  const pick=q=>root.querySelector(q),book=L.playbook;
  const forms=Object.keys(book.forms),plays=Object.keys(book.plays);
  let socket,g,sides,pitch,aim,draft,signature,drawSlot=0,aimPointer,kickTime=0;
  let end=false,across=0,down=0,lastMove=0,joystick=null,paused=false;
  const held=new Set(),activeKey='gfa-active',savedKey='sevens-play-v1';
  const attack=()=>g.side===g.attack;
  const running=()=>!!g.runner||g.scramble;
  const canPass=()=>g.stage==='live'&&attack()&&!g.ball&&!running();
  const press=(op,n=0,data={})=>{
    if(socket?.readyState===1)socket.send(JSON.stringify({op,n,...data}));
  };
  const meter=()=>Math.round(99*Math.sin((performance.now()-kickTime)/298));
  function keyboard(e){
    if(!g||modal.open||e.target.matches('input,select,textarea')||end)return;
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
      if(g.stage==='huddle')press(kickTime?'kick':attack()?'snap':'ready',kickTime?meter():0);
      else if(g.stage==='live')press(attack()?running()?'cut':'run':'dive');
    }
    if(k==='q'&&!attack())press('switch');
    if(/^[123]$/.test(k)&&canPass())press('throw',+k);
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
      ${summary(g.stats,g.side)}${help()}${B('quit',request.kind==='demo'?'End exhibition':'Forfeit match','','sv-danger')}</div>`;
    pick('.sv-pause').hidden=false;
  }
  function resume(){
    if(g.solo)press('pause',0);
    paused=false;pick('.sv-pause').hidden=true;signature=null;
  }
  function summary(stats,i){
    const rows=[['Plays','plays'],['Passing yards','passYds'],['Rushing yards','rushYds'],['First downs','firsts'],['Touchdowns','td'],['Sacks','sacks'],['Interceptions','picks']];
    return `<div class="sv-summary"><div><b>You</b><small>TEAM STATS</small><b>Rival</b></div>
      <div><b>${stats[i].completions}/${stats[i].attempts}</b>Passing<b>${stats[1-i].completions}/${stats[1-i].attempts}</b></div>
      ${rows.map(([name,k])=>`<div><b>${stats[i][k]}</b>${name}<b>${stats[1-i][k]}</b></div>`).join('')}</div>`;
  }
  function scoring(rows,i){
    if(!rows?.length)return '';
    return '<details class="sv-log"><summary>Scoring plays</summary>'+rows.map(r=>
      '<div><b>Q'+r.q+' • '+r.score[i]+' – '+r.score[1-i]+'</b> '+(i===r.side?'You':'Rival')+' • '+esc(r.line)+'</div>').join('')+'</details>';
  }
  function finish(m){
    stop();const i=g?.side||0;
    const tally=m.score&&sides?`<div class="sv-tally">${logo(sides[i].team)} <strong>${m.score[i]} – ${m.score[1-i]}</strong> ${logo(sides[1-i].team)}</div>`:'';
    sound(m.title==='Victory'?'score':'end');
    root.innerHTML=`<section class="sv-center"><div class="sv-box sv-result"><small>GFA SEVENS &nbsp; / &nbsp; FINAL</small>
      <h1>${esc(m.title)}</h1>${tally}<p>${esc(m.detail)} ${m.earned?' • +'+coins(m.earned):''}</p>
      ${m.score&&m.score[0]===m.score[1]&&['Victory','Defeat'].includes(m.title)?'<p>Total yards decided the tie.</p>':''}
      ${m.stats?summary(m.stats,i)+scoring(m.scoring,i):''}
      <div class="sv-row">${B('back','Main menu')+B('mode',request.kind==='season'?'Season':'Play again',request.kind==='season'?'season':['quick','join','private'].includes(request.kind)?'online':'kickoff','sv-main')}</div></div></section>`;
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
      if(aimPointer!=null||e.button!==0||paused||g.stage==='whistle')return;
      const p=pitch.point(e);
      if(!attack())return press('select',nearest(g.d,p));
      if(g.stage==='huddle'){
        if(g.play>=6||g.ready)return;
        const slot=drawSlot||1+nearest(g.o.slice(1,4),p);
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
        if(assist()&&Math.hypot(start[0]-e.clientX,start[1]-e.clientY)<9)press('throw',1+nearest(g.o.slice(1,4),p));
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
      <div class="sv-scores">${sides.map((s,i)=>`<div class="sv-score" data-side="${i}">${logo(s.team)}<span>${i===g.side?'YOU':esc(s.name)}</span><b>0</b></div>`).join('')}
        <div class="sv-time"></div><div class="sv-down"></div>${B('pause','Ⅱ<span class="sv-sr">Pause</span>','','sv-break')}</div>
      <div class="sv-grass"><canvas aria-label="Football field. Draw receiver routes before the snap. Aim a pass by holding and releasing on the field."></canvas>
        <div class="sv-flash" hidden></div></div>
      <div class="sv-controls"><div class="sv-hint"></div><div class="sv-desk"></div>
        <div class="sv-drive" hidden><div class="sv-stick" aria-label="Drag to steer"><div class="sv-knob"></div></div><div class="sv-buttons"></div></div>
        <div class="sv-actions"></div></div><div class="sv-pause" hidden></div></div>`;
    const canvas=pick('.sv-grass canvas');
    pitch=Stadium.field(canvas,sides);fieldInput(canvas);padInput();listen();
    animate(t=>{
      pitch.paint(t,draft,aim);
      if(kickTime&&pick('.sv-meter i'))pick('.sv-meter i').style.left=(50+meter()/2)+'%';
    });
    if(g.paused)pause();
  }
  function setText(q,txt){const el=pick(q);if(el.textContent!==txt)el.textContent=txt}
  function choice(k,arr,n){
    return `<div class="sv-choice">${arr.map((s,j)=>B(k,s,j,j===n?'is-chosen':'')).join('')}</div>`;
  }
  function ui(){
    const atk=attack(),pre=g.stage==='huddle',live=g.stage==='live',spot=g.x<=50?'OWN '+g.x:'OPP '+(100-g.x);
    for(let i=0;i<2;i++){
      const q='[data-side="'+i+'"]';pick(q).classList.toggle('has-ball',g.attack===i);setText(q+' b',String(g.score[i]));
    }
    setText('.sv-time','Q'+g.q+'  0:'+String(g.time).padStart(2,'0'));
    setText('.sv-down',['','1ST','2ND','3RD','4TH'][g.down]+' & '+(g.line===100?'GOAL':g.line-g.x)+'  •  '+spot);
    const sig=[g.stage,atk,g.play,g.form,g.call,g.runner,g.scramble,g.cut,!!g.ball,g.selected,g.ready,drawSlot,kickTime,assist()].join(':');
    const hint=pre?(atk?g.ready?'Waiting for defense':kickTime?'Stop in the gold zone':g.play>=6?'Designed run • Steer after snap':drawSlot?'Draw route '+drawSlot+' on the field':'Drag from a receiver to draw a route':'Tap a defender to control them')+'  ·  '+g.remaining+'s':
      live?atk?g.ball?'Ball in flight':running()?'Drive right • Juke once per play':'Hold on the field, aim and release'+(assist()?' • Tap for lead':''):'Steer to take control • Switch or dive':g.note;
    setText('.sv-hint',hint);
    if(signature===sig)return;
    signature=sig;
    const desk=pick('.sv-desk'),actions=pick('.sv-actions'),drive=pick('.sv-drive'),buttons=pick('.sv-buttons'),flash=pick('.sv-flash');
    desk.innerHTML='';actions.innerHTML='';drive.hidden=!live;desk.hidden=live;flash.hidden=pre||live;
    if(!live&&!pre){
      flash.textContent=g.note;
      desk.innerHTML=`<span class="sv-note">Q${g.q} &nbsp; / &nbsp; ${g.time===0?['','End of first','Half time','End of third','Final whistle'][g.q]:'Next play coming up'}</span>`;
    }else if(pre){
      if(atk){
        if(kickTime){
          const size=Math.max(11,44-(100-g.x)*.72);
          desk.innerHTML=`<div class="sv-meter"><b style="width:${size}%"></b><i></i></div>`;
          actions.innerHTML=B('cancelKick','Cancel')+B('kick','Kick • '+(117-g.x)+' yd','','sv-main');
        }else{
          desk.innerHTML=choice('form',forms,g.form)+choice('play',plays,g.play);
          actions.innerHTML=(g.play<6?[1,2,3].map(i=>B('draw','✎ '+i,i,'sv-route r'+i+(drawSlot===i?' is-chosen':''))).join('')+
            B('save','Save')+(localStorage.getItem(savedKey)?B('load','Load'):''):'')+
            (g.down===4?B('punt','Punt'):'')+(g.x>=57?B('meter','FG'):'')+B('snap',g.ready?'Ready':'Snap →','','sv-main');
        }
      }else{
        desk.innerHTML=choice('defend',book.cover,g.call)+`<span class="sv-note">${esc(L.cards[sides[g.side].cards[g.selected]]?.name)} &nbsp; / &nbsp; ${['Match a receiver','Guard a zone','Bring the safety','Close coverage'][g.call]}</span>`;
        actions.innerHTML=B('cycle','Change player')+B('ready',g.ready?'Set':'Set defense','','sv-main');
      }
    }else{
      buttons.innerHTML=atk?g.ball?'':running()?B('cut',g.cut?'Used':'Juke','','sv-main'):
        (assist()?[1,2,3].map(i=>B('throw','Pass '+i,i,'sv-route r'+i)).join(''):'')+B('run','Run →','','sv-main'):
        B('switch','Switch')+B('dive','Dive','','sv-main');
    }
  }
  function click(a,v,b){
    if(a==='exitmatch'){leave();return}
    if(a==='reconnect'){connect({mode:'seven',kind:'resume'});return}
    if(a==='copy'){navigator.clipboard.writeText(v).then(()=>b.textContent='Copied').catch(()=>toast('Select the code to copy it.'));return}
    if(!g)return;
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
      press('form',saved.form);press('play',saved.play);
      saved.routes.forEach((points,i)=>press('route',i+1,{points}));drawSlot=0;return;
    }
    if(a==='cycle')return press('select',(g.selected+1)%7);
    if(a==='meter'||a==='cancelKick'){kickTime=a==='meter'?performance.now():0;ui();return}
    if(a==='kick')return press('kick',meter());
    if(['play','form','defend','throw','run','cut','dive','switch','snap','ready','punt'].includes(a)){
      drawSlot=0;press(a,+v);
    }
  }
  function message(m){
    if(m.type==='error'){
      stop();home();toast(m.message);return;
    }
    if(m.type==='end')return finish(m);
    if(request.kind!=='demo')sessionStorage.setItem(activeKey,'seven');
    if(m.type==='wait'){
      root.innerHTML=`<div class="sv-center"><div class="sv-box sv-result"><small>ONLINE / ${m.fee?'25 COINS':'FREE'}</small><h2>${m.code?'Private room':'Searching for a coach…'}</h2>
        ${m.code?`<code>${esc(m.code)}</code>${B('copy','Copy room code',m.code)}`:''}<p>Searching for up to three minutes. Entry is taken at kickoff.</p>${B('exitmatch','Cancel search')}</div></div>`;
      return;
    }
    if(m.sides)sides=m.sides;
    const old=g;g=m;

    if(!pitch)startGame();
    if(old?.stage!==m.stage){
      release();drawSlot=0;kickTime=0;
      sound(m.stage==='live'?'snap':m.stage==='whistle'?m.note.includes('Touchdown')?'score':'end':'menu');
    }
    if(old?.ball&&!m.ball&&m.runner)sound('catch');
    if(aim&&!canPass())release();
    pitch.update(m);pitch.stamp(performance.now());ui();
  }
  function connect(d){
    root.innerHTML=`<section class="sv-center"><div class="sv-box sv-result"><small>GFA SEVENS</small><h2>Taking the field…</h2><p>Connecting to the stadium</p>${B('exitmatch','Back')}</div></section>`;
    const ws=socket=new WebSocket(API.replace(/^http/,'ws')+'live');
    ws.onopen=()=>{if(socket===ws)ws.send(JSON.stringify({...d,token:d.kind==='demo'?'':token()}))};
    ws.onmessage=e=>{if(socket===ws)message(JSON.parse(e.data))};
    ws.onclose=()=>{
      if(socket!==ws||end)return;
      const again=request.kind!=='demo'&&sessionStorage.getItem(activeKey);
      animate(null);
      root.innerHTML=`<div class="sv-center"><div class="sv-box"><h2>Connection lost</h2><p>${again?'Reconnect within 15 seconds to keep this game.':'Try opening a new game.'}</p>${again?B('reconnect','Reconnect','','sv-main'):''}${B('exitmatch','Return to menu')}</div></div>`;
      release();pitch=g=null;signature=null;paused=false;
    };
  }
  connect(request);
  return {click,active:()=>!end};
}
