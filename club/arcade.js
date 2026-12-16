'use strict';
let ws,mode,game,sides,anim,frame,arena,ctx,lastRec,previous,expected,lastKey=0;
const instructions={
  seven:'Two possessions each. Drive 65 yards, with four downs per 15 and a 10-play clock. Snap and tap a receiver to lead the pass. Scramble or cut upfield. Choose coverages on defense. Total yards break a tie.',
  dash:'Type the 40 characters in order, including spaces. Wrong keys cost time. The timer starts at GO. Race a rival or beat your own best. Solo 25-coin challenges require a finish within 15 seconds.',
  kick:'Kick when the moving ball lines up with the yellow uprights. Wind shifts it in the arrow direction. Make three of five to win.',
  read:'Wait for the coverage to break, then tap the uncovered receiver. Faster reads score more. Earn 225 points in five snaps to win.'
};
function gameOptions(k){
  if(!me)return signIn();
  if(k==='seven'&&!me.favorite)return starter();
  mode=k;
  dialog(modes[k],`<p>${instructions[k]}</p>
    ${k==='seven'?`<label>All-time opponent<select id="opponent">${Object.keys(L.alltime).sort((a,b)=>team(a).name.localeCompare(team(b).name)).map(t=>opt(t,team(t).name+(team(t).eligible<7?' + reserves':''))).join('')}</select></label><div class="players" id="scout"></div>`:''}
    <label class="check"><input id="paid" type="checkbox"> 25-coin challenge · Win 50 total</label>
    ${btn('solo',k==='seven'?'Play all-time team':'Play solo','','primary full')}
    ${k==='seven'?btn('goSeason','Season mode · Free','','full'):''}
    ${['seven','dash'].includes(k)?`<h3>Online head-to-head</h3><div class="actions">${btn('quick','Find match')+btn('private','Create room')}</div>
    <div class="row"><input id="invite" placeholder="Room code" maxlength="6" aria-label="Room code" autocapitalize="characters">${btn('joinRoom','Join')}</div>`:''}
    <small>Entry is taken at kickoff. Use the same entry setting as your opponent. Leaving forfeits a started game.</small>`);
  if(k==='seven'){
    const scout=()=>$('#scout').innerHTML=L.alltime[$('#opponent').value].map(id=>esc(L.cards[id].name)).join(' · ');
    $('#opponent').onchange=scout;scout();
  }
}
function arcadeClick(a,v){
  if(['solo','quick','private','joinRoom'].includes(a)){
    const d={mode,kind:a==='joinRoom'?'join':a,paid:$('#paid').checked,team:$('#opponent')?.value,code:$('#invite')?.value};
    if(d.kind==='join'&&!d.code)throw Error('Enter a code.');launch(d);
  }else if(a==='goSeason'){go('squad');tab='season';render()}
  else if(a==='leave'){
    if(game&&!window.confirm('Forfeit this game?'))return true;
    send('leave');endGame();
  }else if(a==='cmd'){const [op,n]=v.split('|');send(op,+n)}
  else if(a==='resume')resumeGame();
  else return false;
  return true;
}
function send(op,n=0,extra={}){
  if(ws?.readyState===WebSocket.OPEN)ws.send(JSON.stringify({op,n,...extra}));
}
function resumeGame(){launch({mode:sessionStorage.getItem('gfa-active'),kind:'resume'})}
function launch(d){
  if(!me)return signIn();
  if(ws)return;
  modal.close();mode=d.mode;game=null;previous=null;sides=null;frame='';expected='';
  arena=document.createElement('dialog');arena.className='arena';
  arena.addEventListener('cancel',e=>{e.preventDefault();arcadeClick('leave')});
  document.body.appendChild(arena);arena.showModal();
  arena.innerHTML=`<div class="row"><h2>${modes[mode]}</h2>${btn('leave','Leave')}</div><div id="surface"><p>Connecting to the field…</p></div>`;
  const sock=ws=new WebSocket(API.replace(/^http/,'ws')+'live');
  sock.onopen=()=>{if(ws===sock)sock.send(JSON.stringify({...d,token:token()}))};
  sock.onclose=()=>{
    if(ws!==sock)return;
    const active=!!sessionStorage.getItem('gfa-active');endGame(active);
    if(active)dialog('Connection lost',`<p>Reconnect within 15 seconds to keep playing.</p>${btn('resume','Reconnect','','primary full')}`);
    else toast('Could not connect. Try again.');
  };
  sock.onmessage=e=>{
    if(ws!==sock)return;
    const m=JSON.parse(e.data);
    if(m.type==='error'){endGame();if(d.kind!=='resume')toast(m.message);return}
    if(m.type==='end'){
      endGame();dialog(m.title,`<h3>${esc(m.detail)}</h3><p>Coins returned or earned &nbsp; ${coins(m.earned)}</p>
        ${d.kind==='season'?btn('goSeason','Season progress','','primary full'):btn('game','Play again',m.mode,'primary full')}${btn('close','Done','','full')}`);return
    }
    mode=m.mode;sessionStorage.setItem('gfa-active',mode);
    if(m.type==='wait'){
      $('#surface').innerHTML=`<section class="load"><small>${m.fee?'25 coins':'Free match'}</small><h2>${m.code?'Private room':'Finding an opponent…'}</h2>
        ${m.code?`<code>${esc(m.code)}</code>${btn('copy','Copy code',m.code)}`:''}<p>Waiting up to three minutes. Leave anytime before kickoff.</p></section>`;return
    }
    if(m.sides)sides=m.sides;
    previous=game;game=m;lastRec=performance.now();
    if(!$('#pitch'))setupCanvas();
    controls();
  };
}
function endGame(keep=false){
  const conn=ws;ws=null;conn?.close();if(!keep)sessionStorage.removeItem('gfa-active');
  cancelAnimationFrame(anim);arena?.close();arena?.remove();arena=null;game=null;ctx=null;
  refresh().then(render).catch(e=>toast(e.message));
}
function setupCanvas(){
  const h=mode==='seven'?528:mode==='dash'?220:320;
  $('#surface').innerHTML=`<div id="score"></div><canvas id="pitch" width="1100" height="${h}" aria-label="${modes[mode]} field"></canvas>
  <div id="cue" class="cue"></div><div id="pad"></div><p class="hint"></p>`;
  ctx=$('#pitch').getContext('2d');
  $('#pitch').onclick=e=>{
    if(mode!=='seven'||game.side!==game.attack||game.stage!=='live')return;
    const rect=e.target.getBoundingClientRect(),factor=Math.min(rect.width/1100,rect.height/528);
    const x=(e.clientX-rect.left-rect.width/2)/factor+550,y=(e.clientY-rect.top-rect.height/2)/factor+264;
    const dist=i=>Math.hypot(X(game.o[i][0])-x,Y(game.o[i][1])-y);
    send('throw',[1,2,3].sort((a,b)=>dist(a)-dist(b))[0]);
  };
  draw();
}
const cmd=(caption,op,n,active=false)=>btn('cmd',caption,op+'|'+n,active?'primary':'');
function controls(){
  const g=game,side=g.side;
  let hud='',cue='',signature='',keys='',hint='';
  if(mode==='seven'){
    const atk=g.attack===side,cards=sides[g.attack].cards;
    hud=`<div class="matchScore">${sides.map((s,i)=>`<span class="${g.attack===i?'hasball':''}">${logo(s.team)}${esc(s.name)}${i===side?' (you)':''} <b>${g.score[i]}</b></span>`).join('')}<small>Drive ${g.drive}/4 · ${['1st','2nd','3rd','4th'][g.down-1]} &amp; ${g.line===100?'goal':g.line-g.x}</small></div>`;
    signature=[g.stage,g.attack,g.play,g.call,g.runner,g.scramble,!!g.ball,g.cut].join('/');
    if(g.stage==='huddle'){
      cue=(atk?'Call a play':'Set coverage')+' · Auto snap in '+Math.ceil((g.solo&&!atk?3:7)-g.t);
      keys=(atk?['Streak','Cross','Seams']:['Man','Zone','Blitz']).map((name,i)=>cmd(name,atk?'play':'defend',i,(atk?g.play:g.call)===i)).join('');
      if(atk)keys+=cmd('Snap','snap',0,true);
      hint=atk?'Three routes · Attack toward the right.':g.note+' · Pick man, zone or an extra rusher.';
    }else if(g.stage==='whistle')cue=g.note;
    else if(!atk){
      cue=g.ball?'Pass in the air':g.runner||g.scramble?'Chasing the runner':'Defense · '+['Man','Zone','Blitz'][g.call];
      hint='Coverage and card ratings control the defense.';
    }else if(g.ball)cue='In flight';
    else{
      const running=g.runner||g.scramble;
      cue=running?esc(L.cards[cards[g.runner]]?.name)+' · Run right':esc(L.cards[cards[0]]?.name)+' · Choose a target';
      keys=running?`<button data-move="-1">↑ Up</button>${g.cut?'':cmd('Cut','cut',0,true)}<button data-move="1">↓ Down</button>`:
        [1,2,3].map(i=>cmd(i+' · '+esc(L.cards[cards[i]]?.name),'throw',i)).join('')+cmd('Run','run',0,true);
      hint=running?'Hold ↑ or ↓ to steer. Cut once for a burst.':'Tap a receiver or use 1, 2, 3 to lead a throw. Space to run.';
    }
  }else if(mode==='dash'){
    hud=`<b>${g.time<0?'On your mark':g.time.toFixed(2)+' s'}</b> &nbsp; · &nbsp; ${g.progress[side]} / 40 yards`;
    signature='dash';
    cue=g.text?`<span class="phrase"><em>${g.text.slice(0,g.progress[side])}</em><mark>${g.text[g.progress[side]]||''}</mark>${g.text.slice(g.progress[side]+1)}</span>`:'Ready in '+Math.ceil(-g.time);
    keys='<input id="typing" aria-label="Type the phrase" placeholder="Tap here to type" autocapitalize="off" autocomplete="off" spellcheck="false" autocorrect="off">';
    hint='Type the highlighted character, including spaces. Wrong keys are ignored.';
    if(expected.length<g.progress[side]||performance.now()-lastKey>550&&expected.length!==g.progress[side])expected=g.text.slice(0,g.progress[side]);
  }else{
    hud=`<b>Round ${g.turn} / 5</b> &nbsp; · &nbsp; ${g.points} pts`;
    signature=[g.turn,g.ready,g.message].join('/');
    cue=g.message||(!g.ready?'Get ready':mode==='kick'?'Wind '+(g.wind>0?'→':'←')+' '+Math.round(Math.abs(g.wind)*100):g.free<0?'Watch coverage…':'Throw!');
    keys=mode==='kick'?cmd('Kick','tap',0,true):['Left','Middle','Right'].map((n,i)=>cmd(n,'tap',i)).join('');
    hint=mode==='kick'?'Aim into the wind. Press space or Kick.':'Throw to the green route. Use 1, 2, 3 or tap a lane.';
  }
  if($('#score').innerHTML!==hud)$('#score').innerHTML=hud;
  $('#cue').innerHTML=cue;
  if(signature!==frame){
    frame=signature;$('#pad').innerHTML=keys;$('.arena .hint').textContent=hint;
    if(mode==='dash')wireTyping();
    document.querySelectorAll('[data-move]').forEach(b=>{
      b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);send('move',+b.dataset.move)};
      b.onlostpointercapture=()=>send('move',0);
    });
  }
}
function wireTyping(){
  const input=$('#typing');
  input.onpaste=e=>e.preventDefault();input.ondrop=e=>e.preventDefault();
  input.oninput=e=>{
    const ch=e.data?.toLowerCase();input.value='';
    if(!game.text||!ch||ch.length!==1)return;
    if(ch!==game.text[expected.length]){input.classList.add('miss');return}
    input.classList.remove('miss');send('type',0,{key:ch,at:expected.length});expected+=ch;lastKey=performance.now();
  };
  input.focus();
}
document.addEventListener('keydown',e=>{
  if(!game||e.repeat||mode==='dash')return;
  const n=Number(e.key);
  if(['ArrowUp','ArrowDown',' '].includes(e.key))e.preventDefault();
  if(mode==='kick'&&e.key===' ')send('tap');
  if(mode==='read'&&n>=1&&n<=3)send('tap',n-1);
  if(mode!=='seven')return;
  if(n>=1&&n<=3)send(game.stage==='huddle'?game.side===game.attack?'play':'defend':'throw',game.stage==='huddle'?n-1:n);
  if(e.key===' ')send(game.stage==='huddle'?'snap':game.runner||game.scramble?'cut':'run');
  if(e.key==='ArrowUp'||e.key==='ArrowDown')send('move',e.key==='ArrowUp'?-1:1);
});
document.addEventListener('keyup',e=>{if(game&&mode==='seven'&&e.key.startsWith('Arrow'))send('move',0)});
