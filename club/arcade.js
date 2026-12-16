'use strict';
let ws,mode,game,sides,anim,frame,arena,ctx,lastRec,previous,expected,lastKey=0;
const instructions={
  dash:'Type the 40 characters in order, including spaces. Wrong keys cost time. The timer starts at GO. Race a rival or beat your own best. Solo 25-coin challenges require a finish within 15 seconds.',
  kick:'Kick when the moving ball lines up with the yellow uprights. Wind shifts it in the arrow direction. Make three of five to win.',
  read:'Wait for the coverage to break, then tap the uncovered receiver. Faster reads score more. Earn 225 points in five snaps to win.'
};
function gameOptions(k){
  if(!me)return signIn();
  mode=k;
  dialog(modes[k],`<p>${instructions[k]}</p>
    <label class="check"><input id="paid" type="checkbox"> 25-coin challenge · Win 50 total</label>
    ${btn('solo','Play solo','','primary full')}
    ${k==='dash'?`<h3>Online head-to-head</h3><div class="actions">${btn('quick','Find match')+btn('private','Create room')}</div>
    <div class="row"><input id="invite" placeholder="Room code" maxlength="6" aria-label="Room code" autocapitalize="characters">${btn('joinRoom','Join')}</div>`:''}
    <small>Entry is taken at kickoff. Use the same entry setting as your opponent. Leaving forfeits a started game.</small>`);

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
function resumeGame(){
  const mode=sessionStorage.getItem('gfa-active');
  if(mode==='seven')return Sevens.open('resume');
  launch({mode,kind:'resume'});
}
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
  const h=mode==='dash'?220:320;
  $('#surface').innerHTML=`<div id="score"></div><canvas id="pitch" width="1100" height="${h}" aria-label="${modes[mode]} field"></canvas>
  <div id="cue" class="cue"></div><div id="pad"></div><p class="hint"></p>`;
  ctx=$('#pitch').getContext('2d');
  draw();
}
const cmd=(caption,op,n,active=false)=>btn('cmd',caption,op+'|'+n,active?'primary':'');
function controls(){
  const g=game,side=g.side;
  let hud='',cue='',signature='',keys='',hint='';
  if(mode==='dash'){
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
});
