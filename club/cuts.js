'use strict';
// GFA Arcade | Deep Cuts. The Club API owns every answer, score and room clock.
const DeepCuts=(()=>{
  const icons={
    back:'<path d="M20 12H4m7-7-7 7 7 7"/>',
    sound:'<path d="M3 9h4l5-5v16l-5-5H3zm13-1q4 4 0 8m3-12q7 8 0 16"/>',
    mute:'<path d="M3 9h4l5-5v16l-5-5H3zm13 0 6 6m0-6-6 6"/>',
    help:'<circle cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 1 1 4 3c-1 .4-1 1-1 1.8M12 17h.01"/>',
    today:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18m-12 5 2 2 4-4"/>',
    infinite:'<path d="M8.5 15.7a5 5 0 1 1 0-7.4l7 7.4a5 5 0 1 0 0-7.4l-7 7.4Z"/>',
    room:'<circle cx="9" cy="8" r="4"/><path d="M2 21v-2a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v2m0-17a4 4 0 0 1 0 8m2 3q4 1 4 6"/>',
    trophy:'<path d="M6 3h12v6a6 6 0 0 1-12 0zM6 5H2c0 4 1 7 5 7M18 5h4c0 4-1 7-5 7m5 3v5m-5 1h10"/>',
    jersey:'<path d="M8 3a4 4 0 0 0 8 0l6 3-2 6-2-1v10H6V11l-2 1-2-6zM10 11h4l-2 6"/>',
    flame:'<path d="M12 2c0 5-6 6-4 10C6 11 5 9 5 9c-5 16 20 18 14 2-1-4-4-7-7-9Zm1 11c-1 3-4 4-3 7m3-7c3 4 3 6 1 8"/>',
    arrow:'<path d="m9 5 7 7-7 7"/>',
    star:'<path d="m12 2 3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1Z"/>',
    copy:'<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M5 16H3V3h13v2"/>',
    lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 1 1 8 0v3m-4 5v2"/>'
  };
  const icon=k=>`<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${icons[k]}</svg>`;
  const B=(op,label,cls='',attrs='')=>`<button type="button" data-cut="${op}" class="${cls}" ${attrs}>${label}</button>`;
  const art='<img class="dc-logo" alt="Deep Cuts" src="cuts-logo.svg">';
  const F=window.CutsField;
  const tiers=[
    [99,'Ball Knower','Only pick','💎','#60fcf3'],[85,'Hall of Fame','Under 2%','🟨','#ffdc60'],
    [60,'Superstar','2% to under 5%','🟪','#cb99ff'],[35,'All-Pro','5% to under 15%','🟦','#73c5ff'],
    [15,'Starter','15% to under 30%','🟩','#7ff2a0'],[5,'Casual','30% or more','🟫','#ffac84'],
    [0,'No gain','Miss or skip','⬛','#bbc5df']
  ];
  const tier=y=>tiers.find(t=>t[0]===y)||tiers.at(-1);
  const unlocks={
    runner:[['CSN',0],['First down',1,'games','solo run'],['Chain mover',25,'correct','correct answers']],
    stadium:[['Sunset',0],['Bright lights',10,'correct','correct answers'],['Road warrior',10,'games','solo runs']],
    celebration:[['Fireworks',0],['Perfect seven',1,'perfect','perfect run'],['Centurion',100,'correct','correct answers']]
  };
  const choices={runner:F.runners,stadium:F.stadiums,celebration:F.celebrations};
  const get=(k,fallback)=>{try{return JSON.parse(localStorage.getItem('gfa-cuts-'+k))??fallback}catch{return fallback}};
  const save=(k,v)=>{try{localStorage.setItem('gfa-cuts-'+k,JSON.stringify(v))}catch{}};
  let guest,styleKey,kit,muted,field,app,stats,info,game,view,serial=0,clock,poll,pending=false,offset=0;
  let roomVersion=0, boardTab='daily', board, activeCode='', savedRun=false, unlocked=[];
  const mountKit=()=>{field?.destroy();field=null;const c=$('#dc-field');if(c)field=F.mount(c,{...kit,muted})};
  const arena=()=>'<div class="dc-field"><canvas id="dc-field" role="img" aria-label="Your football player on the field"></canvas></div>';
  const unlock=(key,i)=>!i||(stats?.[unlocks[key][i][2]]||0)>=unlocks[key][i][1];
  const caller=(op,data={})=>api('cuts',{op,guest,...data});
  function adjust(o){if(o.now)offset=o.now*1000-Date.now();if(o.profile)stats=o.profile}
  function clockTick(){
    const el=$('#dc-clock');
    if(!el)return;
    let s=Math.max(0,Math.ceil((+el.dataset.until*1000-Date.now()-offset)/1000));
    if(el.dataset.room){
      el.textContent=s+'s';el.classList.toggle('dc-red',s<=5);
    }else{
      const pad=x=>String(Math.floor(x)).padStart(2,'0');
      el.textContent=`${pad(s/3600)}:${pad(s/60%60)}:${pad(s%60)}`;
      if(!s&&view==='home'&&!pending)home();
    }
  }
  // Keep the answer, prompt and submit control together above a phone keyboard.
  function visibleInput(){
    const form=document.activeElement?.closest('#dc form');
    if(!form||!window.visualViewport)return;
    const bounds=form.getBoundingClientRect();
    const bottom=window.visualViewport.height+window.visualViewport.offsetTop;
    if(bounds.bottom>bottom-16)window.scrollBy(0,bounds.bottom-bottom+16);
  }
  function mount(){
    document.body.classList.add('cuts-open');
    document.title='Deep Cuts • GFA Arcade';
    main.innerHTML='<section id="dc" aria-label="GFA Deep Cuts"></section>';
    app=$('#dc');
    guest=get('guest',guest||random());save('guest',guest);
    styleKey='gear-'+(me?.id||'guest');kit={runner:0,stadium:0,celebration:0};
    stats=info=game=null;unlocked=[];savedRun=false;muted=!!get('muted',false);
    app.addEventListener('click',tap);
    app.addEventListener('submit',submit);
    window.visualViewport?.addEventListener('resize',visibleInput);
    clock=setInterval(clockTick,500);
    home(location.hash.split('=')[1]);
  }
  function unmount(){
    if(!app)return;
    serial++;roomVersion++;pending=false;
    window.visualViewport?.removeEventListener('resize',visibleInput);
    clearTimeout(poll);clearInterval(clock);
    field?.destroy();field=null;app=null;
    document.body.classList.remove('cuts-open');
  }
  function audioButton(){
    return B('sound',icon(muted?'mute':'sound'),'dc-icon',`aria-label="${muted?'Turn on sound':'Mute sound'}" aria-pressed="${!muted}"`);
  }
  function page(screen,content){
    view=screen;
    const isHome=screen==='home';
    const back=isHome?'Club':game?.mode==='room'&&game.phase!=='done'?'Leave':'Menu';
    const user=me?`<span class="dc-user">${esc(me.handle)}</span> ${coins(me.balance)}`:B('login','Sign in','dc-sign');
    app.innerHTML=`<div class="dc-top">
      ${B(isHome?'exit':'back',icon('back')+back,'dc-back')}
      <span class="dc-brand"><img src="/assets/logo.png" alt="GFA"> Arcade</span>
      <div class="dc-right">${isHome?user:''}${audioButton()}${B('rules',icon('help'),'dc-icon','aria-label="How to play"')}</div>
    </div><div class="dc-body dc-${screen}">${content}</div>`;
    mountKit();clockTick();window.scrollTo(0,0);
  }
  function fail(error){
    if(!app)return;
    if(view==='private'&&info)return toast(error.message);
    if(!info||!$('#dc .dc-body'))page('error',`${art}<p role="alert">${esc(error.message)}</p>${B('menu','Try again','dc-main')}`);
    else if(/closed|ended|already complete|run complete|expired|Join the room|sign in to continue/i.test(error.message)){
      clearTimeout(poll);roomVersion++;
      page('error',`${art}<p role="alert">${esc(error.message)}</p>${B('menu','Back to menu','dc-main')}`);
    }else toast(error.message||'Connection interrupted. Try again.');
  }
  async function task(op,data,next){
    if(pending||!app)return;
    const ticket=++serial;
    pending=true;app.setAttribute('aria-busy','true');
    try{
      const out=await caller(op,data);
      if(ticket!==serial||!app)return;
      adjust(out);next(out);
    }catch(e){if(ticket===serial)fail(e)}
    finally{if(ticket===serial){pending=false;app?.removeAttribute('aria-busy')}}
  }
  function home(code){
    clearTimeout(poll);roomVersion++;
    game=null;activeCode='';unlocked=[];
    if(!code&&location.hash!=='#deepcuts')history.replaceState(null,'','#deepcuts');
    if(!info||Date.now()+offset>=info.reset*1000){info=null;page('loading',art+'<p role="status">Opening the playbook…</p>')}
    return task('home',{},o=>{
      info=o;
      const saved=get(styleKey,{});
      for(const k of Object.keys(kit))kit[k]=Number.isInteger(saved[k])&&choices[k][saved[k]]&&unlock(k,saved[k])?saved[k]:0;
      if(code)return privatePage(code);
      const daily=o.played===7?'Daily results':o.played?'Resume daily':'Daily challenge';
      const option=(id,svg,title,sub)=>B(id,`${icon(svg)}<span><b>${title}</b><small>${sub}</small></span>${icon('arrow')}`,'dc-choice');
      page('home',`<h1>${art}</h1><p class="dc-motto">Seven questions. <strong>Rare answers go farther.</strong></p>
        ${arena()}
        <div class="dc-options">
          ${option('daily','today',daily,o.played===7?'See your score':o.played?`${o.played} of 7 played`:'Resets at midnight ET')}
          ${option('unlimited','infinite','Unlimited','Practice anytime')}
          ${option('private','room','Private room','2–12 players')}
        </div>
        <div class="dc-links">${B('board',icon('trophy')+'Leaderboard')}${B('locker',icon('jersey')+'Locker')}${B('streak',icon('flame')+stats.streak+' day'+(stats.streak===1?'':'s'),'','aria-label="Daily streak"')}</div>
        <div class="dc-reset">Daily reset in <b id="dc-clock" data-until="${o.reset}"></b>${me?' · Earn up to 50 coins':' · Guest scores are unranked'}</div>`);
    });
  }
  function how(){
    dialog('How to play',`<div class="dc-info"><p>Type one valid player or team for each prompt. If you’re the only one to pick that answer, your runner goes 99 yards for a touchdown.</p>
      ${tiers.map(([n,label,rule,,color])=>`<div style="color:${color}"><b>${label}</b><span>${rule}</span><strong>${n} yd</strong></div>`).join('')}
      <h3>Daily challenge</h3><p>One set a day, seven plays. Your yards can change as other Club members answer. At midnight Eastern the score is final. Finish with a correct answer to earn up to 50 coins within the 300-coin daily arcade limit.</p>
      <p>Guests play a preview against the daily picks. Sign in before starting for rankings, coins and account progress. Guest results stay separate.</p>
      <h3>Unlimited &amp; private rooms</h3><p>Practice compares your pick with other players’ first attempts at that question. A private room scores just the people in it. You have 25 seconds per question in rooms. Solo games are untimed.</p>
      <p>Known nicknames and minor typos count. Season I is the current league. Archive S1–S4 covers earlier seasons. Questions come from GFA rosters, recorded stats, awards and champions.</p></div>`,'dc-dialog');
  }
  function locker(){
    page('locker',`<h1>Locker</h1><p>Complete solo runs to earn new looks.</p>${arena()}
      <div class="dc-custom">${Object.entries(choices).map(([k,items])=>`<section><h2>${k}</h2>${items.map((item,i)=>{
        const open=unlock(k,i),[,n,m,label]=unlocks[k][i];
        return B('set',`<span>${esc(item)}</span>${open?kit[k]===i?'✓':'':icon('lock')+`<small>${stats[m]}/${n} ${label}</small>`}`,'',`data-key="${k}" data-i="${i}" aria-pressed="${kit[k]===i}" ${open?'':'disabled'}`);
      }).join('')}</section>`).join('')}</div>${B('demo','Preview touchdown','dc-main')}${B('streak','Achievements','dc-sub')}`);
  }
  function achievements(){
    dialog('Achievements',`<div class="dc-info"><p>${stats.games} solo runs · ${stats.correct} right · ${stats.perfect} perfect · ${stats.streak} day streak</p>
    ${Object.entries(unlocks).map(([k,list])=>list.slice(1).map(([name,n,m,label],i)=>`<div><b>${name}</b><span>${n} ${label}</span><strong>${unlock(k,i+1)?'✓':stats[m]+'/'+n}</strong></div>`).join('')).join('')}
    <p>Each achievement unlocks a runner, stadium or touchdown celebration in your locker. ${me?'':'Guests keep progress on this browser for up to 30 days after the last completed run.'}</p></div>`,'dc-dialog');
  }
  function standings(){
    const tabs={daily:'Today',yesterday:'Yesterday',alltime:'All time'};
    page('board',`<h1>Leaderboard</h1><p>${boardTab==='alltime'?'Total yards from completed daily challenges.':boardTab==='daily'?'Live scores settle at midnight Eastern.':'Final scores from yesterday’s challenge.'}</p>
      <div class="dc-tabs">${Object.entries(tabs).map(([k,label])=>B('rank',label,'',`data-tab="${k}" aria-pressed="${boardTab===k}"`)).join('')}</div>
      <div class="dc-table">${board[boardTab].map(r=>`<div class="${r.me?'dc-me':''}"><strong>#${r.place}</strong><b>${esc(r.handle)}</b><span>${boardTab==='alltime'?r.games+' runs':''}</span><strong>${fmt(r.yards)} yd</strong></div>`).join('')||`<p>${boardTab==='yesterday'?'No completed runs yesterday.':'No scores yet. Finish a ranked daily to take the first spot.'}</p>`}</div>
      ${B(me?'daily':'login',me?'Daily challenge':'Sign in to compete','dc-main')}`);
  }
  function hud(index){
    const label=game.mode==='room'?game.code:game.mode==='daily'?'Daily':'Unlimited';
    return `<div class="dc-hud"><div><small>${esc(label)}</small><b>Play ${index+1} / 7</b></div>
      <div class="dc-track" aria-label="Play progress">${Array.from({length:7},(_,i)=>`<i style="--pip:${game.results[i]?tier(game.results[i].yards)[4]:i===index?'#ffd757':'#384363'}" class="${i===index?'dc-now':''}"></i>`).join('')}</div>
      <div><small>Total yards</small><b>${game.yards}</b></div></div>`;
  }
  function question(){
    const room=game.mode==='room';
    const q=game.question;
    const tip=room?'Everyone gets the same 25 seconds.':game.mode==='daily'?
      game.ranked?'Daily yardage updates until midnight ET.':'Guest preview · Unranked':'Practice · Each run has seven new plays.';
    const waiting='<div class="dc-wait" role="status">Answer locked. Waiting for the room…</div>';
    page('play',`${hud(game.round)}${arena()}<div class="dc-prompt">
      <div class="dc-label">${esc(q.category)}${room?`<span data-room="1" id="dc-clock" data-until="${game.until}"></span>`:''}</div>
      <h1 id="dc-q">${esc(q.prompt)}</h1>
      ${game.locked?waiting:`<form id="dc-answer"><input name="text" type="text" required maxlength="96" aria-labelledby="dc-q" placeholder="Type one name…" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="done">
      <button class="dc-main" type="submit">Lock in ${icon('arrow')}</button></form>
      <div class="dc-under"><span>${tip}</span>${B('skip','Skip play','dc-skip')}</div>`}
      </div>${room?'<div id="dc-room-players"></div>':''}`);
    if(room)players();
    if(!game.locked&&matchMedia('(pointer:fine)').matches)$('#dc-answer input').focus({preventScroll:true});
  }
  function answerList(r){
    return `<details class="dc-details"><summary>All ${r.answers.length} valid answers</summary><div>${r.answers.map(n=>`<span class="${n===r.answer?'dc-match':''}">${esc(n)}</span>`).join('')}</div></details>`;
  }
  function reveal(){
    const r=game.results.at(-1),room=game.mode==='room', [n,label,,,color]=tier(r.yards);
    const note=!r.answer?'No valid pick this play.':r.total===1?'First pick so far.':r.count===1?`Only you out of ${r.total} players.`:`${r.count} of ${r.total} picked ${r.answer}.`;
    const next=game.done?'View results':'Next play';
    page('play',`${hud(game.results.length-1)}${arena()}
      <div class="dc-prompt dc-reveal" style="--gain:${color}" aria-live="polite">
      <div class="dc-label">${label} ${n===99?'· Touchdown':''}${room?`<span data-room="1" id="dc-clock" data-until="${game.until}"></span>`:''}</div>
      <h1>${esc(r.answer||'No gain')} <strong>+${n} yd</strong></h1>
      <p>${esc(note)} ${game.mode==='daily'?'Live until midnight ET.':''}</p>
      ${room?'<div id="dc-room-players"></div>':B('next',next+icon('arrow'),'dc-main')}
      ${answerList(r)}</div>`);
    if(room)players();
    else if(matchMedia('(pointer:fine)').matches)$('#dc [data-cut="next"]').focus({preventScroll:true});
    field?.run(n);
  }
  function solo(o){
    game=o;unlocked=[];
    if(me&&o.balance!=null)me.balance=o.balance;
    if(game.mode==='unlimited')savedRun=!game.done;
    game.done?recap():question();
  }
  function recap(){
    const room=game.mode==='room',daily=game.mode==='daily';
    const right=game.results.filter(r=>r.answer).length;
    const infoLine=room?'Final standings':daily?game.ranked?
      (game.earned?`+${game.earned} GFA coins · `:right?'Daily arcade limit reached · ':'')+'Live scores settle at midnight ET.':
      'Guest preview · Sign in before your next daily to compete.':'Practice complete · Your score stays out of ranked play.';
    page('results',`<div class="dc-label">${daily?'Daily challenge · '+esc(game.day):room?'Private room':'Unlimited'} · ${right}/7 correct</div>
      <h1>${game.yards} <strong>yards</strong></h1>
      <div class="dc-ribbons">${game.results.map(r=>`<b style="background:${tier(r.yards)[4]}">${r.yards}</b>`).join('')}</div>
      <p>${infoLine}</p>${room?'<div id="dc-room-players"></div>':''}
      <div class="dc-actions">${B('share',icon('copy')+'Share results','dc-main')}
      ${daily?B('board','Leaderboard','dc-sub'):room?B('private','New room','dc-sub'):B('fresh','Play again','dc-sub')}</div>
      ${unlocked.length&&!room?B('locker',icon('star')+'Unlocked '+esc(unlocked.join(' · '))+icon('arrow'),'dc-new'):''}
      <h2>Play breakdown</h2><div class="dc-review">${game.results.map((r,i)=>`<details class="dc-details"><summary>
      <b>${i+1}</b><span>${esc(r.answer||'No gain')}</span><strong style="color:${tier(r.yards)[4]}">+${r.yards} yd</strong>
      </summary><p>${esc(r.prompt)}</p><small>${tier(r.yards)[1]}${r.answer?` · ${r.count} of ${r.total} picked this`:''}</small>
      <div>${r.answers.map(n=>`<span class="${n===r.answer?'dc-match':''}">${esc(n)}</span>`).join('')}</div></details>`).join('')}</div>
      ${daily?B('daily','Refresh live score','dc-sub'):''}${B('menu','Main menu','dc-sub')}`);
    if(room)players();
  }
  async function copy(text,success){
    try{await navigator.clipboard.writeText(text);toast(success)}
    catch{
      dialog('Copy to share',`<textarea id="dc-share" readonly rows="6">${esc(text)}</textarea>`);
      $('#dc-share').select();
    }
  }
  function share(){
    const type=game.mode==='daily'?game.day+' · Live':game.mode==='room'?'Private room':'Unlimited';
    const picks=game.results.filter(r=>r.answer).length;
    copy(`GFA Deep Cuts · ${type}\n${game.yards} yards · ${picks}/7 correct\n${game.results.map(r=>tier(r.yards)[3]).join('')}\nhttps://officialgfa.com/club/#deepcuts`,'Copied for Discord');
  }
  function privatePage(code=''){
    clearTimeout(poll);roomVersion++;game=null;
    page('private',`<h1>Private room</h1><p>Seven plays. 25 seconds each. A pick nobody else in the room makes goes for 99 yards.</p>
      ${arena()}<div class="dc-prompt"><div class="dc-label">2–12 players</div>
      ${B('host','Create room','dc-main')}
      <div class="dc-or">or join with a code</div>
      <form id="dc-join"><input name="code" aria-label="Room code" placeholder="Room code" maxlength="6" minlength="6" value="${esc(code)}" required autocomplete="off" autocapitalize="characters" spellcheck="false">
      <button type="submit" class="dc-sub">Join room</button></form></div>`);
  }
  function players(){
    const target=$('#dc-room-players');if(!target)return;
    const {phase}=game, list=[...game.players].sort((a,b)=>b.yards-a.yards);
    const html=list.map(p=>`<div class="${p.me?'dc-me':''}"><b>${esc(p.name)}${p.me?' · You':''}</b>
      <span>${p.left?'Left':phase==='lobby'?p.host?'Host':'Ready':phase==='question'?p.locked?'Locked':'Thinking…':phase==='reveal'?esc(p.answer||'Miss'):p.yards===list[0].yards?'Winner':''}</span>
      <strong>${phase==='lobby'?'':phase==='reveal'?'+'+p.gain+' yd':p.yards+' yd'}</strong></div>`).join('');
    if(target.innerHTML!==html)target.innerHTML=html;
  }
  function lobbyRoom(){
    page('lobby',`<h1>Private room</h1><p>Send this code to your group. Up to 12 can play.</p>
      <div class="dc-code">${esc(game.code)}</div>
      <div class="dc-actions">${B('invite',icon('copy')+'Copy invite','dc-sub')}
      ${game.host?B('start','Start game','dc-main',game.players.length<2?'disabled':''):''}</div>
      <p>${game.host?game.players.length<2?'Waiting for at least one more player…':'Start when everyone is here.':'Waiting for the host to start…'}</p>
      <div id="dc-room-players"></div>`);players();
  }
  function room(o){
    adjust(o);
    const previous=game;
    const changed=!previous||previous.phase!==o.phase||previous.round!==o.round||
      previous.locked!==o.locked||o.phase==='lobby'&&(o.host!==previous.host||o.players.length!==previous.players.length);
    game=o;activeCode=o.code;
    if(location.hash!=='#deepcuts='+o.code)history.replaceState(null,'','#deepcuts='+o.code);
    if(changed){
      if(o.phase==='lobby')lobbyRoom();
      else if(o.phase==='question')question();
      else if(o.phase==='reveal')reveal();
      else recap();
    }else players();
    if(o.phase!=='done')schedule();
  }
  function schedule(delay=1050){
    clearTimeout(poll);
    const v=++roomVersion,code=activeCode;
    poll=setTimeout(async()=>{
      try{
        const out=await caller('poll',{code});
        if(v===roomVersion&&app)room(out);
      }catch(e){
        if(v!==roomVersion||!app)return;
        if(/expired|Join the room|sign in/i.test(e.message))return fail(e);
        toast('Reconnecting to your room…');schedule(2300);
      }
    },delay);
  }
  function roomAction(op,data={}){
    clearTimeout(poll);roomVersion++;
    const code=activeCode;
    task(op,{code,...data},room).then(()=>{
      if(code&&code===activeCode&&app&&game?.mode==='room'&&game.phase!=='done'&&view!=='error')schedule();
    });
  }
  function answer(text){
    if(!game||pending)return;
    if(!muted)F.unlockAudio();
    const data={text,round:game.round};
    const before=stats;
    if(game.mode==='room')return roomAction('lock',data);
    return task('submit',{...data,mode:game.mode,session:game.session},o=>{
      game=o;unlocked=[];
      if(o.done)for(const [k,items] of Object.entries(choices)){
        items.forEach((item,i)=>{
          const [,n,m]=unlocks[k][i];
          if(i&&before[m]<n&&unlock(k,i))unlocked.push(item);
        });
      }
      if(me&&o.balance!=null)me.balance=o.balance;
      if(o.mode==='unlimited')savedRun=!o.done;
      reveal();
    });
  }
  function submit(e){
    e.preventDefault();e.stopPropagation();if(pending)return;
    const f=e.target;
    if(f.id==='dc-join')return roomAction('join',{code:f.elements.code.value.trim().toUpperCase()});
    const text=f.elements.text.value.trim();
    if(!text){toast('Type one name or skip the play.');return}
    answer(text);
  }
  function tap(e){
    const b=e.target.closest('[data-cut]');if(!b)return;
    e.preventDefault();e.stopPropagation();
    const op=b.dataset.cut;
    if(op==='sound'){
      muted=!muted;save('muted',muted);
      field?.mute(muted);if(!muted)F.unlockAudio();
      b.outerHTML=audioButton();return;
    }
    if(op==='rules')return how();
    if(op==='exit'||(op==='back'&&view==='error'))return go('play');
    if(pending)return;
    if(!muted)F.unlockAudio();
    switch(op){
      case 'login':return signIn('login');
      case 'menu':
      case 'back':
        if(activeCode){
          if(game?.phase==='question'||game?.phase==='reveal'){
            if(!confirm('Leave this game? Your remaining answers will count as misses.'))return;
          }
          clearTimeout(poll);roomVersion++;
          caller('leave',{code:activeCode}).catch(()=>{});
        }
        return home();
      case 'daily':return task('daily',{},solo);
      case 'unlimited':case 'fresh':return task('unlimited',{new:op==='fresh'||!savedRun},solo);
      case 'skip':return answer('');
      case 'next':return game.done?recap():question();
      case 'share':return share();
      case 'board':return task('board',{},o=>{board=o;boardTab='daily';standings()});
      case 'rank':boardTab=b.dataset.tab;return standings();
      case 'private':history.replaceState(null,'','#deepcuts');activeCode='';return privatePage();
      case 'host':case 'start':return roomAction(op);
      case 'invite':return copy(`Join my GFA Deep Cuts room · ${game.code}\nhttps://officialgfa.com/club/#deepcuts=${game.code}`,'Invite copied');
      case 'locker':return locker();
      case 'streak':return achievements();
      case 'set':{
        const {key,i}=b.dataset;
        if(unlock(key,+i)){kit[key]=+i;save(styleKey,kit);locker()}
        return;
      }
      case 'demo':return field?.run(99);
    }
  }
  return {mount,unmount};
})();
