'use strict';
const Arcade=(()=>{
  const all=['dash','kick','read'],key='gfa-active';
  const details={
    dash:{title:'40-Yard Dash',short:'Type to sprint',solo:'Run the 40',goal:'Beat 15 seconds',
      target:'40 yards in 15 seconds',intro:'Each correct key moves you one yard. Beat the clock or race a friend.',
      steps:['Start at GO. Type the highlighted letter and hit Space for each dot.','Use your keyboard or tap the keys below the track. Misses break your streak.','In free play you race your best pace. First runs and coin challenges use a 15-second pace.']},
    kick:{title:'Uprights',short:'Beat the wind',solo:'Kick off',goal:'Make 3 of 5',
      target:'3 field goals in 5 tries',intro:'Five kicks from 25 to 53 yards. Adjust your aim for the crosswind as the posts get narrower.',
      steps:['Aim into the wind. Each arrow unit pushes the ball one tick.','Hold Kick and slide sideways to aim, or use the arrows and hold Space.','Release in the green band. Too little power falls short. Overhit kicks curve wide.']},
    read:{title:'Pocket Read',short:'Read the defense',solo:'Take the snap',goal:'Score 225 points',
      target:'225 points in 5 snaps',intro:'Three routes. One blown assignment. Find the receiver who gets separation before the rush arrives.',
      steps:['Watch the defenders. Wait for one to peel away from a numbered receiver.','Tap that receiver, choose a lane below or press 1, 2 or 3. You have 1.5 seconds after the break.','A fast completion is worth up to 100 points. Early throws and picks score zero. Practice adds a green guide.']}
  };
  const ui=(a,label,cls='',v='')=>`<button type="button" class="${cls}" data-ac="${a}" data-v="${esc(v)}">${label}</button>`;
  const value=(k,n)=>n==null?'—':k==='dash'?((90000-n)/1000).toFixed(3)+' s':n+' pts';
  const icons={
    audio:'<path d="M3 9h4l5-5v16l-5-5H3z M16 8q4 4 0 8 M19 4q7 8 0 16"/>',
    muted:'<path d="M3 9h4l5-5v16l-5-5H3z M16 9l6 6m-6 0 6-6"/>',
    back:'<path d="M21 12H3l7-7m-7 7 7 7"/>',
    play:'<path d="M6 4v16l13-8Z" fill="currentColor"/>',
    code:'<path d="M4 8h16v12H4zM8 8V6a4 4 0 1 1 8 0v2M12 12v4"/>',
    bolt:'<path d="M14 2 4 14h7l-1 8 10-12h-7Z" fill="currentColor"/>'
  };
  const icon=id=>`<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-width="2">${icons[id]}</svg>`;
  let root,k,screen,sock,match,paintId,timeout,timer,settings,paid=false,side,sides,prior,runId=0;
  let muted=localStorage.getItem('gfa-ac-audio')==='off',audio;
  function unlock(){
    if(muted)return;
    try{
      audio??=new (window.AudioContext||window.webkitAudioContext)();
      if(audio.state==='suspended')audio.resume().catch(()=>{});
    }catch{}
  }
  const tunes={go:[523,784,1047],tap:[392],count:[330],milestone:[660,880],select:[442,662],
    bad:[185,123],flight:[248,495],good:[523,659,784],win:[392,523,659,784,1046],snap:[262,392]};
  function sound(ev){
    if(muted||!audio||audio.state!=='running')return;
    (tunes[ev]||[]).forEach((f,i)=>{
      const time=audio.currentTime+.077*i,d=ev==='tap'?.046:.165;
      const o=audio.createOscillator(),v=audio.createGain();
      o.type=ev==='bad'?'sawtooth':'triangle';o.frequency.value=f;
      v.gain.setValueAtTime(.0001,time);v.gain.exponentialRampToValueAtTime(ev==='bad'?.045:.115,time+.006);
      v.gain.exponentialRampToValueAtTime(.0001,time+d);
      o.connect(v);v.connect(audio.destination);o.start(time);o.stop(time+d+.01);
    });
  }
  function localSide(mode){
    const fallback={dash:'pink-kangaroos',kick:'fang',read:'hexxed'}[mode];
    const cards=(me?.lineup||[]).map(id=>({id,c:L.cards[asset(id)?.card]})).filter(a=>a.c);
    cards.sort((a,b)=>(b.c.role==='QB')-(a.c.role==='QB')||(a.c.role==='OL')-(b.c.role==='OL')||b.c.speed-a.c.speed);
    return {team:me?.kit||fallback,away:!!me?.away,cards:cards.map(a=>a.c.id),gear:cards.map(a=>me.gear[a.id]||{})};
  }
  function tiles(){
    return all.map(id=>btn('game',`<canvas aria-hidden="true"></canvas><span class="ac-label">Solo + online</span>
      <strong>${details[id].title}</strong><span>${details[id].short} &nbsp; →</span>`,id,'mini '+id)).join('');
  }
  function posters(){
    for(const item of main.querySelectorAll('.mini canvas')){
      const id=item.parentElement.dataset.v;
      ArcadeArt.cover(item,id,localSide(id))(.88);
    }
  }
  let resize;
  function mount(){
    if(root)return;
    root=document.createElement('section');root.className='ac-app';root.hidden=true;
    document.body.append(root);
    resize=new ResizeObserver(()=>{if(route==='play'&&root.hidden)posters()});
    resize.observe(main);
    modal.addEventListener('close',()=>{if(!root.hidden&&!modal.open&&screen==='menu')menu()});
  }
  function tools(){
    return `<div class="ac-brand">${ui('back',icon('back')+'<span>'+(screen==='match'?'Leave':'Back')+'</span>','ac-clear')}
      <div class="ac-word"><img alt="" src="/assets/logo.png"><b>GFA <i>ARCADE</i></b></div>
      <div>${me?coins(me.balance):'<small>Guest</small>'}
      <button type="button" class="ac-clear" data-ac="sound" aria-label="${muted?'Enable':'Mute'} sound">${icon(muted?'muted':'audio')}</button></div></div>`;
  }
  function screenBody(name,body){
    cancelAnimationFrame(paintId);clearTimeout(timer);screen=name;
    document.title=details[k].title+' • GFA Arcade';
    root.dataset.screen=name;
    root.innerHTML=tools()+body;
    root.scrollTop=0;
  }
  function animate(fn){
    cancelAnimationFrame(paintId);
    let last=-100;
    function frame(ms){
      if(ms-last>23){last=ms;fn(ms/1000)}
      paintId=requestAnimationFrame(frame);
    }
    paintId=requestAnimationFrame(frame);
  }
  function hero(){
    const title=details[k].title.split(' ');
    return `<div class="ac-hero"><canvas aria-hidden="true"></canvas><div class="ac-intro">
      <span class="ac-slash">${{dash:'Combine',kick:'Special teams',read:'Quarterback'}[k]}</span>
      <h1>${title.join('<br>')}</h1><b>${details[k].goal}</b>
      </div></div>`;
  }
  function menu(){
    const info=details[k],first=S.boards[k]?.[0];
    const room=`<div class="ac-choices">
      ${ui('start',icon('play')+(me?info.solo:'Practice free'),'ac-primary',me?'solo':'demo')}
      ${ui('start',icon('bolt')+'Quick match','','quick')}
      ${ui('rooms',icon('code')+'Private room')}
      </div>`;
    screenBody('menu',`<div class="ac-home">
      <div class="ac-poster">${hero()}
       <div class="ac-best"><div><small>Personal best</small><strong>${value(k,me?.best[k])}</strong></div>
        <div><small>Club best ${first?'· '+esc(first.handle):''}</small><strong>${value(k,first?.score)}</strong></div>
        ${ui('board','Ranks ↗','ac-clear')}</div></div>
      <div class="ac-options">
        <h2>${info.title}</h2><p>${info.intro}</p>
        ${me?`<div class="ac-entry">${ui('fee','Free play',!paid?'chosen':'','0')}${ui('fee',coins(25)+' Challenge',paid?'chosen':'','1')}</div>`:''}
        ${room}
        <p class="ac-explain">${!me?'Practice without an account. Sign in to save records and play online.':paid?'25 coins at kickoff. A win pays 50 total. Online ties return both entries. Leaving forfeits.':'Play for records and earn up to 300 GFA coins daily.'}</p>
        <div class="ac-links">${ui('help','How to play','ac-clear')}${me?ui('start','Practice','ac-clear','demo'):ui('login','Sign in','ac-clear')}</div>
      </div>
      <div class="ac-tabs">${all.map(id=>ui('switch',details[id].title,id===k?'chosen':'',id)).join('')}</div></div>`);
    animate(ArcadeArt.cover(root.querySelector('canvas'),k,localSide(k)));
  }
  function open(id,resume=false){
    if(!all.includes(id)||sock||!Sevens.close())return;
    if(L.arcade!==2)return toast('The new arcade is warming up. Refresh in a moment.');
    mount();modal.close();root.hidden=false;document.body.classList.add('ac-open');
    k=id;root.dataset.mode=k;paid=false;document.title=details[k].title+' • GFA Arcade';
    if(location.hash!=='#'+k)history.pushState(null,'','#'+k);
    if(resume)return launch('resume');
    menu();
  }
  function close(){
    if(!root||root.hidden)return true;
    if(sock){leave();return false}
    reset();root.hidden=true;root.replaceChildren();document.body.classList.remove('ac-open');return true;
  }
  function leave(){
    if(screen==='match'&&!settings.demo){
      dialog('Leave this game?',`<p>The clock is running. Leaving forfeits this game${settings.paid?' and your entry':''}.</p>
        ${ui('stay','Keep playing','primary full')}${ui('leave','Forfeit game','full')}`);
    }else if(sock||screen!=='menu')return quit();
    else go('play');
  }
  function stopSocket(){
    clearTimeout(timeout);
    const old=sock;sock=null;old?.close();
    if(sessionStorage.getItem(key)===k)sessionStorage.removeItem(key);
  }
  function reset(){
    runId++;cancelAnimationFrame(paintId);clearTimeout(timer);
    match?.dispose();match=null;stopSocket();
  }
  function update(){
    if(me)refresh().then(()=>{
      render();
      if(root.hidden)return;
      document.title=details[k].title+' • GFA Arcade';
      if(screen==='menu'&&!modal.open)menu();
      const balance=root.querySelector('.ac-brand .coins');
      if(screen==='results'&&balance&&me)balance.outerHTML=coins(me.balance);
    }).catch(e=>toast(e.message));
  }
  function quit(){
    modal.close();send('leave');reset();paid=false;menu();update();
  }
  function send(op,n=0,extra={}){
    if(sock?.readyState===WebSocket.OPEN)sock.send(JSON.stringify({op,n,...extra}));
  }
  function notice(title,html){
    screenBody('notice',`<div class="ac-message"><img src="/assets/logo.png" alt=""><span class="ac-slash">${details[k].title}</span>
      <h2>${esc(title)}</h2>${html}</div>`);
  }
  function failure(msg){
    reset();paid=false;notice('Game unavailable',`<p>${esc(msg)}</p>${ui('menu','Back to game','ac-primary')}`);
    update();
  }
  function launch(kind){
    if(sock)return;
    if(kind!=='demo'&&!me)return signIn('login');
    const code=kind==='join'?$('#ac-code').value.trim().toUpperCase():'';
    if(kind==='join'&&!/^[A-Z2-9]{6}$/.test(code))return toast('Enter a six-character room code.');
    modal.close();reset();unlock();side=0;sides=null;prior=me?.best[k];
    settings={kind,paid:kind!=='demo'&&paid,demo:kind==='demo'};
    notice('Entering the stadium','<div class="ac-loader"></div>'+ui('leave','Cancel','ac-clear'));
    const socket=sock=new WebSocket(API.replace(/^http/,'ws')+'live');
    timeout=setTimeout(()=>{if(sock===socket)socket.close()},10000);
    socket.onopen=()=>socket.send(JSON.stringify({kind,code,mode:k,arcade:2,paid:settings.paid,
      team:localSide(k).team,token:settings.demo?'':token()}));
    socket.onmessage=e=>{
      if(sock!==socket)return;
      clearTimeout(timeout);
      const m=JSON.parse(e.data);
      if(m.type==='error')return failure(m.message);
      if(m.type==='end')return finish(m);
      if(!settings.demo)sessionStorage.setItem(key,k);
      settings.paid=!!m.fee;
      if(m.type==='wait'){
        notice(m.code?'Private room':'Finding a rival',`<p>${settings.paid?'25 coins each':'Free play'} · ${m.code?'Share this code with your opponent.':'Quick match'}</p>
          ${m.code?`<code>${esc(m.code)}</code>${ui('copy','Copy code','ac-primary',m.code)}`:'<div class="ac-loader"></div>'}
          <p>Searching for up to 3 minutes. You can leave before kickoff for free.</p>${ui('leave','Cancel search')}`);
        return;
      }
      if(m.sides){sides=m.sides;side=m.side}
      if(!match){
        screenBody('match','<div class="ac-game"></div>');
        match=ArcadeGame(root.querySelector('.ac-game'),k,sides,side,m.fee?null:prior,send,sound,details[k].title);
      }
      match.update(m);
    };
    socket.onclose=()=>{
      if(sock!==socket)return;
      const again=sessionStorage.getItem(key)===k;
      reset();
      if(!again)return failure('Check your connection and try again.');
      sessionStorage.setItem(key,k);
      notice('Connection lost',`<p>Reconnect within 15 seconds to stay in the game.</p>${ui('start','Reconnect','ac-primary','resume')}${ui('menu','Back to menu')}`);
    };
  }
  function finish(m){
    const turn=runId;
    stopSocket();modal.close();
    if(!match||!sides)return failure(m.detail||'This match has ended.');
    const race=k==='dash',distance=m.progress?.[side],last=m.splits?.at(-1);
    const score=race?(distance===40?90000-last:null):m.scores[side];
    const completed=!['Forfeit','Opponent left','Interrupted'].includes(m.title);
    const best=!m.demo&&completed&&score>0&&score>(prior??0);
    const total=race?distance===40?(last/1000).toFixed(3)+' s':distance+' yd':score+' pts';
    const rival=sides[1-side];
    const versus=rival?`<b>${esc(rival.name)} · ${race?m.progress[1-side]+' yd':m.scores[1-side]+' pts'}</b>`:'';
    const title=best?'Personal best':m.demo?(race&&distance<40?'Time expired':'Practice complete'):m.title;
    const rows=race?[10,20,30,40].map((n,i)=>[n+' yd',m.splits[i]?(m.splits[i]/1000).toFixed(3)+' s':'—','']):
      m.rounds.map(r=>[r.play||r.distance+' yd',r.label,r.ms!=null?r.ms+' ms':r.power!=null?Math.round(r.power*100)+'%':'—',r.points]);
    const accuracy=distance?Math.round(100*distance/(distance+m.typos)):0;
    const mark=race?`${accuracy}% accuracy · ${distance===40?Math.round(480000/last)+' WPM':m.typos+' misses'}`:
      m.rounds.filter(r=>r.points).length+' / '+m.rounds.length+(k==='kick'?' made':' complete');
    const show=()=>{
      if(turn!==runId)return;
      match.dispose();match=null;
      const won=m.title==='Victory'||best;
      if(won)sound('win');
      const again=settings.demo?'demo':settings.kind==='quick'?'quick':'solo';
      const replay=rival&&again!=='quick'?ui('rooms','Room options','ac-primary'):
        settings.paid?ui('review','Review entry','ac-primary'):ui('start',again==='quick'?'Find another':'Play again','ac-primary',again);
      screenBody('results',`<div class="ac-finish">
        <div class="ac-final"><div class="ac-sprite"><canvas width="300" height="238" aria-hidden="true"></canvas>
          <div><small>GFA ARCADE</small><strong>${details[k].title}</strong></div></div>
          <span class="ac-slash">${esc(title)}</span><h1>${total}</h1>${versus}
          <p>${esc(mark)} ${best?'· '+esc(m.title):''}</p>
          ${!m.demo?`<div class="ac-reward">${settings.paid?'Payout':'Earned'} ${coins(m.earned)}</div>`:'<small>Practice · No coins or records</small>'}
        </div>
        <div class="ac-recap"><h2>${race?'Split times':k==='kick'?'Kick chart':'Pass chart'}</h2>
        ${rows.map(([a,b,c,pt])=>`<div class="ac-mark"><b>${esc(a)}</b><span>${esc(b)}</span><small>${esc(c)}</small>${race?'':`<strong class="${pt?'positive':''}">+${pt}</strong>`}</div>`).join('')}
        <div class="ac-links">${ui('menu','Menu')}${replay}</div>
        </div></div>`);
      ArcadeArt.cover(root.querySelector('canvas'),k,sides[side])(.84);
    };
    match.end(m);update();timer=setTimeout(show,race&&completed?960:120);
  }
  function room(){
    dialog(details[k].title,`<p>Both players must choose the same entry. ${paid?'25 coins each. Winner gets 50. A tie returns both entries.':'This is a free game.'}</p>
      ${ui('start','Create room','primary full','private')}
      <label>Room code<input id="ac-code" autocomplete="off" maxlength="6" autocapitalize="characters" spellcheck="false" placeholder="Enter code"></label>
      ${ui('start','Join room','full','join')}`);
  }
  function help(){
    const d=details[k];
    dialog(d.title,`<ol class="ac-help">${d.steps.map(s=>'<li>'+s+'</li>').join('')}</ol>
      <p><b>Solo challenge</b> · ${d.target}.</p><p><b>Online</b> · ${k==='dash'?'First across the line wins. A 90-second timeout goes to the furthest runner.':'Both players get the same five attempts. Highest score wins.'}</p>${ui('stay','Got it','primary full')}`);
  }
  document.addEventListener('click',async e=>{
    const b=e.target.closest('[data-ac]');if(!b)return;
    const v=b.dataset.v;
    unlock();
    switch(b.dataset.ac){
      case 'sound':muted=!muted;localStorage.setItem('gfa-ac-audio',muted?'off':'on');
        b.innerHTML=icon(muted?'muted':'audio');b.setAttribute('aria-label',muted?'Enable sound':'Mute sound');unlock();sound('tap');break;
      case 'menu':quit();break;
      case 'review':paid=true;menu();break;
      case 'back':leave();break;
      case 'stay':modal.close();break;
      case 'leave':quit();break;
      case 'switch':if(v!==k){history.replaceState(null,'','#'+v);open(v)}break;
      case 'start':launch(v);break;
      case 'rooms':if(me)room();else signIn('login');break;
      case 'login':signIn('login');break;
      case 'fee':paid=v==='1';menu();break;
      case 'help':help();break;
      case 'copy':try{await navigator.clipboard.writeText(v);b.textContent='Copied'}catch{b.textContent='Select code above'}break;
      case 'board':
        dialog(details[k].title+' • Top 10',S.boards[k].slice(0,10).map((r,i)=>
          `<div class="ac-rank">${i+1} ${logo(r.kit)}<b>${esc(r.handle)}</b><strong>${value(k,r.score)}</strong></div>`).join('')||'<p>Set the first record in free play.</p>');
    }
  });
  document.addEventListener('keydown',e=>{
    if(!root||root.hidden||e.repeat)return;
    if(e.key==='Enter'&&e.target.id==='ac-code')launch('join');
    if(e.key==='Escape'&&!modal.open){e.preventDefault();leave()}
  });
  return {open,close,tiles,posters,valid:v=>all.includes(v),current:()=>k};
})();
function resumeGame(){
  const id=sessionStorage.getItem('gfa-active');
  if(id==='seven')Sevens.open('resume');
  else if(Arcade.valid(id))Arcade.open(id,true);
  else sessionStorage.removeItem('gfa-active');
}
