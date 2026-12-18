'use strict';
const $=q=>document.querySelector(q), main=$('#main'),modal=$('#modal');
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const local=['127.0.0.1','localhost'].includes(location.hostname);
const API=(local?location.origin:'https://gfa-discord-bot-production.up.railway.app')+'/club/';
const random=()=>crypto.randomUUID();
// Remember only a Club session. Passwords, recovery codes, OAuth handoffs
// and game seats never enter the saved login. The API enforces expiration.
const ClubSession=(()=>{
  const tabKey='gfa-club-v1',pointer='gfa-club-login';
  let current='',id='';
  try{current=sessionStorage.getItem(tabKey)||''}catch{}
  function savedId(){
    try{return localStorage.getItem(pointer)||''}catch{return ''}
  }
  // Keep the bearer out of persistent web storage. A fresh non-exportable
  // key and its sealed session are structured-cloned together in IndexedDB.
  function record(mode,operation){
    return new Promise((resolve,reject)=>{
      const request=indexedDB.open('gfa-club-login',1);
      request.onupgradeneeded=()=>request.result.createObjectStore('sessions');
      request.onerror=request.onblocked=()=>reject(Error('Browser storage unavailable.'));
      request.onsuccess=()=>{
        const db=request.result;
        try{
          const tx=db.transaction('sessions',mode);
          const result=operation(tx.objectStore('sessions'));
          tx.oncomplete=()=>resolve(result.result);
          tx.onabort=()=>reject(tx.error);
        }catch(e){reject(e)}
        finally{db.close()}
      };
    });
  }
  function forget(ref){
    if(!ref)return;
    try{if(savedId()===ref)localStorage.removeItem(pointer)}catch{}
    // A delayed logout must never remove a newer login in another tab.
    return record('readwrite',store=>store.delete(ref)).catch(()=>{});
  }
  function clear(){
    const ref=id;
    current=id='';
    try{sessionStorage.removeItem(tabKey);sessionStorage.removeItem('gfa-active')}catch{}
    return forget(ref);
  }
  async function restore(){
    if(current)return; // Honor existing tab-only sessions until the next sign-in.
    const ref=savedId();
    if(!ref)return;
    let item;
    try{item=await record('readonly',store=>store.get(ref))}
    catch{
      // A temporarily blocked database should not lock visitors out of Club.
      toast('Could not open your saved sign-in. Reload to retry or sign in again.');
      return;
    }
    if(!item||!Number.isFinite(item.expires)||item.expires<=Date.now())return forget(ref);
    let value;
    try{
      value=await crypto.subtle.decrypt({name:'AES-GCM',iv:item.iv},item.key,item.data);
    }catch{return forget(ref)}
    if(ref===savedId()){
      id=ref;current=new TextDecoder().decode(value);
    }
  }
  async function save(value,remember){
    if(!value)throw Error('Please sign in again.');
    const old=id||savedId();
    current=value;id='';
    try{sessionStorage.removeItem(tabKey)}catch{}
    if(remember){
      const ref=random();
      try{
        const key=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']);
        const iv=crypto.getRandomValues(new Uint8Array(12));
        const data=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,new TextEncoder().encode(value));
        const expires=Date.now()+14*86400000;
        await record('readwrite',store=>store.put({key,iv,data,expires},ref));
        const previous=savedId();
        localStorage.setItem(pointer,ref);
        id=ref;
        if(previous)await forget(previous);
        return true;
      }catch{await forget(ref)}
    }
    if(old)await forget(old);
    try{sessionStorage.setItem(tabKey,value)}catch{} // Memory only if storage is disabled.
    return false;
  }
  // Reload an open profile on sign-out or account replacement. Do not
  // submit actions from the old screen under the new account's identity.
  function check(){
    if(id&&id!==savedId()){
      current=id='';
      try{sessionStorage.removeItem('gfa-active')}catch{}
      location.reload();
    }
  }
  window.addEventListener('storage',e=>{if(!e.key||e.key===pointer)check()});
  window.addEventListener('pageshow',e=>{if(e.persisted)check()});
  return {token:()=>current,remembered:()=>!!id,restore,save,clear};
})();
const token=ClubSession.token;
const fmt=n=>Number(n).toLocaleString('en-US'), coins=n=>`<span class="coins"><b>G</b> ${fmt(n)}</span>`;
const dateTime=n=>new Date(n*1000).toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
const btn=(a,t,v='',cls='',disabled=false)=>`<button type="button" data-a="${esc(a)}" data-v="${esc(v)}" class="${cls}" ${disabled?'disabled':''}>${t}</button>`;
const tabs=(a,items,selected)=>`<div class="tabs">${Object.entries(items).map(([k,name])=>btn(a,name,k,k===String(selected)?'active':'')).join('')}</div>`;
const opt=(v,t,selected=false)=>`<option value="${esc(v)}" ${selected?'selected':''}>${esc(t)}</option>`;
const modes={seven:'GFA Sevens',dash:'40-Yard Dash',kick:'Uprights',read:'Pocket Read'};
const pages={play:'Play',squad:'My team',picks:'Picks',market:'Auctions',shop:'Shop',profile:'Profile'};
let L,S,me,route='play',tab='team',leader='dash',shopTab='Background',filter='',edition='',limit=30;
let starterTeam='',chosen=[],swapping=null,busy=false,noticeTimer,oauth,skew=0;
const epoch=()=>Math.floor(Date.now()/1000)+skew;
const team=k=>L.teams[k]||{name:'GFA',color:'#254981',trim:'#141927',logo:'/assets/logo.png'};
const logo=(k,cls='logo')=>team(k).logo?`<img class="${cls}" alt="" loading="lazy" src="${esc(team(k).logo)}">`:`<span class="${cls} mono">${esc(team(k).name.slice(0,2))}</span>`;
function toast(t){
  if(modal.open){
    let note=modal.querySelector('.notice');
    if(!note){note=document.createElement('div');note.className='notice';note.setAttribute('role','alert');modal.prepend(note)}
    note.textContent=t;modal.scrollTop=0;return;
  }
  const el=$('#toast');el.textContent=t;el.hidden=false;clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>el.hidden=true,4600);
}
function dialog(title,content,cls=''){
  modal.className=cls;
  modal.innerHTML=`<div class="row"><h2>${esc(title)}</h2>${btn('close','✕','','icon')}</div>${content}`;
  if(!modal.open)modal.showModal();
  modal.scrollTop=0;
}
async function api(path,data){
  const headers={},sent=token(),signingOut=path==='auth'&&data?.op==='logout';
  if(sent)headers.Authorization='Bearer '+sent;
  if(data)headers['Content-Type']='application/json';
  const response=await fetch(API+path,{method:data?'POST':'GET',headers,body:data?JSON.stringify(data):undefined,cache:'no-store',keepalive:signingOut});
  const out=await response.json().catch(()=>({error:'Could not reach GFA Club. Try again.'}));
  if(!response.ok){
    if(response.status===401&&sent&&sent===token()){
      await ClubSession.clear();
      me=null;if(S)S.me=null;
      if(L&&S)render();
    }
    if(response.status===409&&out.error?.startsWith('Refresh this page'))requireRefresh();
    throw new Error(out.error||'Could not complete this request.');
  }
  if(sent!==token()&&!signingOut)throw Error('Sign-in changed. Try again.');
  return out;
}
function setState(state){S=state;me=S.me;skew=S.now-Math.floor(Date.now()/1000)}
async function refresh(){
  try{setState(await api('state'))}catch(e){if(!token())setState(await api('state'));else throw e}
}
async function action(op,d={}){
  if(busy)throw Error('Finishing your last action…');
  if(!me){signIn();throw Error('Sign in to continue.')}
  busy=true;
  try{
    const out=await api('action',{op,nonce:random(),...d});setState(out);
    modal.close();render();return out.result;
  }finally{busy=false}
}
modal.addEventListener('close',()=>{
  if(!modal.open && modal.querySelector('#recovery, code'))modal.replaceChildren();
});
function recoveryForm(handle=''){
  dialog('Recover account',`
    <p>Enter the private code you saved when you joined GFA Club or last reset your password.</p>
    <form id="recovery" method="post">
      <label>Username or current email<input name="identity" required maxlength="254" autocomplete="username" autocapitalize="none" spellcheck="false" value="${esc(handle)}"></label>
      <label>One-use recovery code<input name="key" type="password" required autocomplete="one-time-code" autocapitalize="none" spellcheck="false" maxlength="64" placeholder="Paste your saved code"></label>
      <label>New password<input name="password" type="password" required minlength="10" maxlength="128" autocomplete="new-password" placeholder="At least 10 characters"></label>
      <label>Confirm new password<input name="confirm" type="password" required minlength="10" maxlength="128" autocomplete="new-password"></label>
      <label><input type="checkbox" id="change-email" aria-controls="new-login"> Change my sign-in email too</label>
      <div id="new-login" hidden>
        <label>New sign-in email<input name="newEmail" type="email" disabled required maxlength="254" autocomplete="off" autocapitalize="none" spellcheck="false"></label>
        <label>Confirm new email<input name="confirmEmail" type="email" disabled required maxlength="254" autocomplete="off" autocapitalize="none" spellcheck="false"></label>
      </div>
      <p>Forgot your email? Set a new one above. Resetting signs you out on all devices and gives you a new recovery code.</p>
      <button class="primary full">Reset password</button>
    </form>${btn('signin','Back to sign in','login','text')}`);
  $('#change-email').onchange=e=>{
    const update=e.target.checked;
    $('#new-login').hidden=!update;
    for(const input of $('#new-login').querySelectorAll('input'))input.disabled=!update;
    $('#recovery button').textContent=update?'Reset password and update email':'Reset password';
  };
}
function openRecovery(hash){
  const match=/^recover(?:=([a-zA-Z0-9_]{3,20}))?$/.exec(hash);
  if(!match)return false;
  recoveryForm(match[1]);
  return true;
}
async function recoverAccount(f,d){
  if(busy)return;
  if(d.password!==d.confirm)throw Error('The two passwords must match.');
  const body={op:'recover',identity:d.identity.trim(),key:d.key.trim(),password:d.password};
  if(d.newEmail!==undefined){
    body.newEmail=d.newEmail.trim().toLowerCase();
    if(body.newEmail!==d.confirmEmail.trim().toLowerCase())throw Error('The two email addresses must match.');
  }
  busy=true;
  const submit=f.querySelector('button');
  submit.disabled=true;
  try{
    const result=await api('auth',body);
    if(!result.recovery)throw Error('Please refresh GFA Club and try again.');
    f.reset();
    dialog('Password reset',`<p>${body.newEmail?'Your sign-in email has been updated. ':''}Save this new one-use recovery code privately. Your old code has expired.</p>
      <code>${esc(result.recovery)}</code>${btn('copy','Copy code',result.recovery,'full')}
      ${btn('signin','I saved it · Sign in','login','primary full')}`);
    history.replaceState(null,'','#play');
    if(me){
      await refresh().catch(()=>{});
      if(!me){chosen=[];starterTeam='';clearSlip()}
      route='play';render();
    }
  }finally{busy=false;submit.disabled=false}
}
function signIn(kind='signup'){
  if(kind==='recover')return recoveryForm();
  const create=kind==='signup',discord=kind==='discord';
  const remember=!modal.open||$('#club-remember')?.checked!==false;
  dialog(discord?'Choose your username':create?'Join GFA Club':'Welcome back',`
    ${!discord?`<label><input type="checkbox" id="club-remember" ${remember?'checked':''}> Keep me signed in for 14 days</label>`:''}
    ${!discord?btn('discord','Continue with Discord','','discord full')+'<div class="divider">or use your email</div>':''}
    <form id="auth" method="post" data-kind="${kind}">
    ${create||discord?`<label>Username<input required name="handle" autocomplete="username" maxlength="20" pattern="[a-zA-Z0-9_]{3,20}" value="${discord?esc(oauth.suggestion.replace(/[^a-z0-9_]/gi,'').slice(0,20)):''}" placeholder="3–20 letters, numbers or _"></label>`:''}
    ${!discord?`<label>Email<input type="email" name="email" autocomplete="email" placeholder="name@gmail.com" required maxlength="254"></label>
    <label>Password<input name="password" required type="password" minlength="10" maxlength="128" autocomplete="${create?'new-password':'current-password'}" placeholder="At least 10 characters"></label>`:''}
    <p>${create||discord?'Start with '+coins(L.start)+' and a free team. Your username, lineup, profile style and scores are public. Coins are for play only.':'Use your GFA Club login.'}</p>
    <button class="primary full">${create||discord?'Create account':'Sign in'}</button></form>
    <div class="row">${btn('signin',create?'Already a member? Sign in':'Create account',create?'login':'signup','text')}
    ${!create&&!discord?btn('signin','Forgot password?','recover','text'):''}</div>`);
}
async function auth(data,remember=true){
  if(busy)return;
  busy=true;
  try{
    if(data.op==='logout'){
      // Drop local access even if the API is unreachable.
      const request=api('auth',data).catch(()=>false);
      await ClubSession.clear();
      me=null;if(S)S.me=null;
      chosen=[];starterTeam='';clearSlip();SevensExchange.reset();
      route='play';history.replaceState(null,'','#play');
      modal.close();render();
      if(!await request)toast('Signed out here. GFA could not confirm server sign-out.');
      else await refresh().then(render);
      return;
    }
    if(data.op==='discord'){
      if(oauth.link&&(!me||oauth.owner!==me.id))throw Error('Reopen your profile to link Discord.');
      remember=oauth.remember!==false;
      Object.assign(data,{code:oauth.code,verifier:oauth.verifier,link:oauth.link});
    }
    const result=await api('auth',data);
    if(result.choose){oauth.suggestion=result.suggestion;return signIn('discord')}
    oauth=null;
    const saved=await ClubSession.save(result.token,remember);
    await refresh();modal.close();render();
    if(result.recovery){
      dialog('Save your recovery code',`<p>Keep this private. This one-use code is how you can reset your password. GFA does not email reset links.</p><code>${esc(result.recovery)}</code>${btn('copy','Copy code',result.recovery,'full')}${btn(me.favorite||route==='deepcuts'?'close':'start','I saved it · Continue','','primary full')}`);
    }else if(me&&!me.favorite&&route!=='deepcuts')starter();
    if(remember&&!saved)toast('Signed in. Your browser could not save this sign-in for next time.');
  }finally{busy=false}
}
async function discord(){
  const verifier=random()+random();
  const remember=me?ClubSession.remembered():$('#club-remember')?.checked!==false;
  try{sessionStorage.setItem('club-verifier',JSON.stringify({verifier,link:!!me,owner:me?.id,remember,cuts:route==='deepcuts'}))}
  catch{throw Error('Allow site storage to continue with Discord.')}
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier));
  location.assign(API+'discord?challenge='+Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join(''));
}
const SEVENS_VERSION=13;
function requireRefresh(){
  if(document.querySelector('dialog.sv-reload'))return;
  const notice=document.createElement('dialog');
  notice.className='sv-reload';
  notice.innerHTML='<h2>Game update ready</h2><p>Refresh GFA Club to load the latest Sevens controls and match updates.</p><button class="primary full">Refresh now</button>';
  notice.oncancel=e=>e.preventDefault();
  notice.querySelector('button').onclick=()=>{
    const url=new URL(location.href);url.searchParams.set('v',Date.now());location.replace(url.href);
  };
  document.body.append(notice);notice.showModal();
}
const hasAbility=c=>!!c.signature||c.ovr>=L.playbook?.abilityOvr;
function cardBadge(c){
  if(c.foil==='eclipse')return `<span class="stamp split-crest" role="img" aria-label="Shinigami and Road Runners">${logo('shinigami','demon')}${logo('toronto-road-runners','runner')}</span>`;
  if(c.foil==='sparks')return `<span class="stamp split-crest" role="img" aria-label="Tidal and Road Runners">${logo('tidal','wave')}${logo('toronto-road-runners','runner')}</span>`;
  const asset={'samhain-syndicate':'halloween-tournament-winners','no-feast-no-peace':'turkey-bowl-winners-2026'}[c.team];
  return asset?`<span class="stamp team-art ${c.team}"><img loading="lazy" src="/assets/${asset}.jpg" alt="${esc(c.brand)}"></span>`:logo(c.team,'stamp');
}
// Draw only the standard cards near the viewport in long collections.
if(typeof customElements!=='undefined'){
  const observer=typeof IntersectionObserver!=='undefined'&&new IntersectionObserver(entries=>{
    for(const {target,isIntersecting} of entries)if(isIntersecting)target.paint();
  },{rootMargin:'220px'});
  customElements.define('sv-athlete',class extends HTMLElement{
    connectedCallback(){
      if(this.childElementCount)return;
      if(observer)observer.observe(this);
      else this.paint();
    }
    disconnectedCallback(){if(observer)observer.unobserve(this)}
    paint(){
      if(observer)observer.unobserve(this);
      if(!this.isConnected||this.childElementCount)return;
      const player=L.cards[this.dataset.player];
      if(!player)return;
      const canvas=document.createElement('canvas');
      Stadium.standardPortrait(canvas,player);
      this.append(canvas);
    }
  });
}
// Keep the original photo or procedural portrait underneath while art loads.
document.addEventListener('error',e=>{
  if(e.target?.classList?.contains('sv-cover'))e.target.remove();
},true);
function card(id,a='card',v=id,extra=''){
  const c=L.cards[id];if(!c)return '';
  const t=team(c.team);
  const signature=L.playbook?.signatures?.[c.signature]||c.print;
  const portrait=c.foil&&signature?Sevens.foilArt(c):'';
  const foil=portrait?' foil foil-'+esc(c.foil):'';
  const art=id==='I:csn'?'csn-cover':id==='legend:eclipse'?'eclipse-cover':
    c.foil&&/^(legend|event):[a-z0-9-]+$/.test(id)?'covers/'+id.split(':')[1]:'';
  const badge={storm:'WR → QB',jd11:'QB → WR',sealer:'Champion'}[c.foil];
  const revision=['legend:live','legend:glitch','legend:jd11'].includes(id)?2:1;
  const cover=art?`<img class="sv-cover" loading="lazy" decoding="async" src="art/${art}.webp?v=${revision}" alt="">`:'';
  return `<button type="button" data-a="${a}" data-v="${esc(v)}" data-rarity="${esc(c.rarity)}"${c.series?' data-series="'+esc(c.series)+'"':''} class="card${c.drop?' sv-drop sv-'+c.drop:''}${foil}${cover?' sv-painted':''} ${extra}" style="--team:${esc(t.color)};--accent:${esc(t.trim)};${foil?'--shine:'+esc(signature.color):''}" aria-label="${esc(c.name)} · ${c.ovr} · ${esc(c.pos)} · ${esc(c.edition)||(c.season==='I'?'Season I • Live':'Archive '+c.season)}${c.series?' · '+esc(c.series):''}${hasAbility(c)?' · Ability eligible':''}">
  ${foil?`<span class="sv-hall" aria-hidden="true"><b>${c.series==='Out of Position'?'OOP':'GFA'}</b></span>`:''}
  ${badge?`<span class="sv-edition-tag">${badge}</span>`:''}
  <span class="face">${portrait||(c.photo?`<img loading="lazy" src="${esc(c.photo)}" alt="">`:`<sv-athlete data-player="${esc(c.id)}" aria-hidden="true"></sv-athlete>`)}${cover}</span>
  <span class="rating"><span>${c.ovr}</span><small>${esc(c.pos)}</small>${hasAbility(c)?'<i class="sv-x" aria-hidden="true"></i>':''}</span>${cardBadge(c)}
  <span class="card-tier">${esc(c.rarity)}</span><span class="identity"><small>${c.foil==='doom'?'Dr Doom • ':''}${esc(c.edition)||(c.season==='I'?'Season I • Live':'Archive '+c.season)}</small><b>${esc(c.name)}</b></span>
  <span class="traits">${(c.power?['power','speed','def']:['skill','speed','def']).map(k=>`<span><b>${c[k]}</b> ${k==='power'?'THP':k.toUpperCase()}</span>`).join('')}</span></button>`;
}
const asset=id=>me.inventory.find(x=>x.id===id);
function powerInfo(c,slot){
  const p=L.playbook.signatures?.[c.signature];
  if(!p)return '';
  const role=slot==null?p.role:slot===0?'QB':slot<4?'WR':'OL';
  if(p.lockdown||role===p.role&&(p.frames||p.storm||p.yards||p.sweep)){
    const label=p.frames?'Every catch':p.lockdown?'Defense':'Once per game';
    return `<div class="sv-power-info" style="--glow:${p.color}"><b>${esc(p.name)} · ${label}</b>${esc(p.description)}</div>`;
  }
  if(p.chains||p.bench&&slot!==0||['cat','cut'].includes(p.fx)&&role===p.role)return `<div class="sv-power-info" style="--glow:${p.color}"><b>${esc(p.name)}</b>${esc(p.description)} Once per game.</div>`;
  if(p.cage)return '<div class="sv-power-info" style="--glow:#ffa822"><b>Lockout • Defense only</b>Two tackles or interceptions → '+esc(p.description)+'</div>';
  const alt=role!==p.role;
  const count=alt?(role==='QB'?3:role==='WR'?2:1):p.goal;
  const stat=role==='QB'?'completion':role==='WR'?'catch':'sack or tackle';
  const goal=count+' '+stat+(count===1?'':role==='WR'?'es':'s');
  const effect=alt?{QB:'Throw 8 yards farther with extra velocity.',WR:'Extra reach and a short burst on the catch.',OL:'Break off the block earlier and pursue faster.'}[role]:p.description;
  return `<div class="sv-power-info" style="--glow:${p.color}"><b>✦ ${esc(p.name)}</b>${goal} → next ${!alt&&p.flash?'dash':!alt&&p.transform?'offensive snap':role==='QB'?'pass':role==='WR'?'target':'defensive snap'}. ${esc(effect)}${slot==null?' Once per game in the listed role.':''}</div>`;
}

const ratingGroups={
  Receiving:[
    ['Release','Beat press at the line and get into the route sooner.'],
    ['Routes','Cut more sharply and keep separation on breaks.'],
    ['Catching','Reach passes farther away from your body.'],
    ['Contested catch','Hold on in traffic and fight off interceptions.'],
    ['Ball tracking','Close on lead throws faster when following the ball.']
  ],
  Passing:[
    ['Throw power','Throw farther and put more speed on the ball.'],
    ['Short accuracy','Place quick throws through pressure or wind.'],
    ['Mid accuracy','Hit intermediate routes under pressure or in wind.'],
    ['Deep accuracy','Limit drift and pressure misses on deep shots.'],
    ['Pocket','Stay accurate with a defender in your face.']
  ],
  Running:[
    ['Break tackle','Run through contact and stay on your feet.'],
    ['Carrying','Protect the ball from fumbles on hard hits.'],
    ['Agility','Change direction and spin away from tackles.'],
    ['Strength','Fight through contact, blocks and stiff arms.'],
    ['Jump','Go up for a high ball or hurdle a low tackle.']
  ],
  Defense:[
    ['Man coverage','Mirror a receiver and react sooner in man.'],
    ['Zone coverage','Read routes and close on throws in your zone.'],
    ['Press','Jam a receiver and delay the release.'],
    ['Ball skills','Pick off passes and knock throws away.'],
    ['Tackling','Finish hits and stop runners from breaking free.'],
    ['Awareness','Read cuts and react to the ball sooner.']
  ],
  Line:[
    ['Pass block','Hold the pocket and counter pass rush moves.'],
    ['Rush','Fight through blockers on bull and swim moves.'],
    ['Power moves','Drive through the blocker with a bull rush.'],
    ['Finesse moves','Beat a block with a speed, swim or spin move.']
  ]
};
function primaryRatings(c){
  if(c.role==='QB')return 'Passing';
  if(c.role==='OL')return 'Line';
  if(c.signature&&L.playbook?.signatures?.[c.signature]?.lockdown)return 'Defense';
  return /^RB\b/i.test(c.pos)?'Running':'Receiving';
}
const ratingEdition=c=>c.edition||(c.season==='I'?'Season I':'Archive '+c.season);
const ratingValues=c=>({'Throw power':c.power??c.skill,...c.attributes,...c.ratings});
function ratingPair(c,other,k,left,right,help=''){
  const mark=(card,v,opp)=>`<b class="${v>opp?'sv-higher':''}" aria-label="${esc(card.name)} ${esc(k)} ${v}">${v}</b>`;
  return `<div class="sv-pair-row" data-grade="${esc(k)}">${mark(c,left,right)}<strong>${esc(k)}</strong>${mark(other,right,left)}
    ${help?`<small>${esc(help)}</small>`:''}</div>`;
}
function ratingList(c,group,other){
  const values=ratingValues(c),alt=other&&ratingValues(other);
  return ratingGroups[group].map(([k,help])=>{
    const n=values[k];
    if(!Number.isFinite(n))return '';
    if(alt&&Number.isFinite(alt[k]))return ratingPair(c,other,k,n,alt[k],help);
    return `<div class="sv-grade" data-grade="${k}">
      <strong>${k}</strong><b>${n}</b><span class="sv-grade-meter" aria-hidden="true"><i style="width:${Math.max(0,Math.min(100,n))}%"></i></span>
      <small>${help}</small></div>`;
  }).join('');
}
function ratingHeader(c,back,key,other){
  const front=[['OVR','ovr'],['Skill','skill'],['Speed','speed'],['Defense','def']];
  if(other){
    const side=(p,thumb)=>`<div>${thumb}<h3>${esc(p.name)}</h3><small>${esc(p.pos)} · ${esc(ratingEdition(p))}</small>
      ${p.specialty?`<strong>${esc(p.specialty)}</strong>`:''}</div>`;
    return `<div class="sv-pair">${side(c,card(c.id,back,key))}${side(other,card(other.id))}</div>
      <div class="sv-pair-front">${front.map(([label,k])=>ratingPair(c,other,label,c[k],other[k])).join('')}</div>`;
  }
  return `<div class="sv-rating-head">
    ${card(c.id,back,key)}
    <div><small>${esc(c.pos)} · ${esc(ratingEdition(c))}</small><h3>${esc(c.name)}</h3>
    ${c.specialty?`<strong>${esc(c.specialty)}</strong>`:''}
    <div class="sv-rating-strip">${front.map(([label,k])=>`<span>${label}<b>${c[k]}</b></span>`).join('')}</div></div>
    </div>`;
}
function ratingChoices(c){
  const cards=Object.values(L.cards).filter(p=>p.id!==c.id&&!SevensExchange.hidden(p));
  const groups=[['special','Special editions'],['I','Season I'],...['4','3','2','1'].map(s=>[s,'Archive '+s])];
  return opt('','Compare with another card…')+groups.map(([season,title])=>{
    const pool=cards.filter(p=>p.season===season).sort((a,b)=>a.name.localeCompare(b.name)||b.ovr-a.ovr);
    if(!pool.length)return '';
    return `<optgroup label="${title}">${pool.map(p=>opt(p.id,[p.name,p.ovr+' '+p.pos,ratingEdition(p)].join(' · '))).join('')}</optgroup>`;
  }).join('');
}
function playerRatings(c,instance){
  const start=primaryRatings(c),back=instance?'asset':'card',key=instance||c.id;
  let group=start,other;
  dialog('Player ratings',`<select class="sv-compare" aria-label="Compare with another card">${ratingChoices(c)}</select>
    <div class="sv-rating-overview">${ratingHeader(c,back,key)}</div>
    <div class="sv-rating-groups" role="group" aria-label="Rating category">${Object.keys(ratingGroups).map(group=>`<button type="button" aria-pressed="${group===start}">${group}</button>`).join('')}</div>
    <div class="sv-grade-list" aria-live="polite" aria-label="Gameplay ratings">${ratingList(c,start)}</div>
    <p class="sv-grade-note">Base ratings before in-game boosts. Playing never changes the card’s OVR.</p>
    ${btn(back,'Back to card',key,'full quiet')}`,'sv-ratings');
  const controls=modal.querySelectorAll('.sv-rating-groups button');
  const compare=modal.querySelector('.sv-compare');
  const update=()=>{modal.querySelector('.sv-grade-list').innerHTML=ratingList(c,group,other)};
  compare.onchange=()=>{
    other=L.cards[compare.value];
    modal.querySelector('.sv-rating-overview').innerHTML=ratingHeader(c,back,key,other);
    update();
  };
  for(const control of controls)control.onclick=()=>{
    for(const tab of controls)tab.setAttribute('aria-pressed',String(tab===control));
    group=control.textContent;
    update();
  };
  modal.querySelector('[aria-pressed="true"]').focus({preventScroll:true});
}

function turntable(c){
  const rows={Overall:c.ovr,Skill:c.skill,Speed:c.speed,Defense:c.def,'Throw power':c.power,...c.attributes};
  return `<div class="turntable"><div class="rotor">${card(c.id,'flip')}
    <button class="ratings-back" type="button" data-a="flip" aria-label="Show card front">
    <strong>${esc(c.name)}</strong><small>${esc(c.pos)} · ${esc(c.rarity)}</small>
    <span>${Object.entries(rows).filter(([,v])=>v!=null).map(([k,v])=>`<span>${esc(k)}<b>${esc(v)}</b></span>`).join('')}</span></button>
    </div>
    <div class="sv-model" hidden>
      <button class="sv-figure" type="button" title="Play or pause animation" aria-label="Pause animation"><canvas width="156" height="158" aria-label="${esc(c.name)} field model"></canvas><span aria-hidden="true">Ⅱ</span></button>
      <div class="sv-poses" role="group" aria-label="Player pose">
        <button type="button" data-pose="idle" aria-pressed="true">Stance</button>
        <button type="button" data-pose="run" aria-pressed="false">Run</button>
        ${c.role==='OL'?'<button type="button" data-pose="block" aria-pressed="false">Block</button>':c.role==='QB'?'<button type="button" data-pose="pass" aria-pressed="false">Pass</button>':'<button type="button" data-pose="sky" aria-pressed="false">Catch</button>'}
      </div>
      ${c.foil||c.signature?`<div class="sv-acts">
        ${c.foil?'<button type="button" data-pose="signature" class="sv-signature" aria-pressed="false">Signature</button>':''}
        ${c.signature?'<button type="button" class="sv-effect" aria-pressed="false">✦ Power effects</button>':''}
      </div>`:''}
    </div>
    <div class="sv-views"><button class="sv-change" type="button" aria-pressed="false">View model</button>${btn('flip','Flip card ↻','','quiet')}</div>
    ${c.ratings?'<button type="button" class="sv-show-grades"><svg aria-hidden="true" viewBox="0 0 24 20"><path d="M1 17h21M4 14V9m6 5V6m6 8V2"/></svg>Player ratings<span aria-hidden="true">›</span></button>':''}</div>`;
}
function wireCard(c,instance){
  const wrap=modal.querySelector('.turntable'),rotor=wrap.querySelector('.rotor');
  const view=wrap.querySelector('.sv-model'),change=wrap.querySelector('.sv-change'),flip=wrap.querySelector('[data-a="flip"].quiet');
  const figure=view.querySelector('.sv-figure'),canvas=figure.querySelector('canvas'),effects=view.querySelector('.sv-effect');
  const ratings=wrap.querySelector('.sv-show-grades');
  if(ratings)ratings.onclick=()=>playerRatings(c,instance);
  const number=c.num||(c.foil?c.ovr:undefined);
  const kit=Stadium.uniform(instance?me.kit:c.team,instance&&me.away,me?.gear?.[instance],number,c.ovr,c.foil,c);
  kit.blank=!c.num&&!c.foil;
  const illustrated=typeof SevensPlayers!=='undefined'&&SevensPlayers.key(kit);
  if(illustrated){
    canvas.width=468;canvas.height=474;
    view.classList.add('sv-illustrated');
    view.querySelector('.sv-poses').insertAdjacentHTML('afterend',`<div class="sv-poses" role="group" aria-label="More actions">
      <button type="button" data-pose="cut" aria-pressed="false">Cut</button>
      <button type="button" data-pose="dive" aria-pressed="false">Dive</button>
      <button type="button" data-pose="celebrate" aria-pressed="false">TD</button>
    </div>`);
  }
  let down,pose='idle',paused=matchMedia('(prefers-reduced-motion: reduce)').matches;
  let power=c.foil==='storm'&&c.signature?L.playbook.signatures[c.signature]:null;
  if(power&&effects)effects.setAttribute('aria-pressed','true');
  let frame,started=0,elapsed=570,last=-Infinity;
  function renderModel(now){
    if(!view.isConnected||!modal.open||view.hidden)return;
    if(paused||now-last>=(pose==='run'||pose==='cut'?15:40)){
      Stadium.modelStage(canvas,kit,pose,pose==='signature'?null:power,paused?elapsed:elapsed+now-started);
      last=now;
    }
    if(!paused)frame=requestAnimationFrame(renderModel);
  }
  function repaint(){
    cancelAnimationFrame(frame);
    figure.setAttribute('aria-label',paused?'Play animation':'Pause animation');
    figure.querySelector('span').textContent=paused?'▶':'Ⅱ';
    last=-Infinity;
    renderModel(performance.now());
  }
  const artworkReady=()=>{if(paused&&!view.hidden&&modal.open&&view.isConnected)repaint()};
  if(illustrated)SevensPlayers.ready(kit,artworkReady);
  if(['sealer','flavor','tasmanian'].includes(c.foil)&&typeof SevensPersonality!=='undefined')SevensPersonality.ready(artworkReady);
  change.onclick=()=>{
    const show=view.hidden;
    view.hidden=!show;rotor.hidden=show;flip.hidden=show;
    change.textContent=show?'Back to card':'View model';
    modal.querySelector('.sv-pose-help').textContent=show?'Choose a pose. Tap the player to pause or play.':'Drag to tilt. Tap or swipe to flip.';
    change.setAttribute('aria-pressed',String(show));
    if(show){started=performance.now();repaint()}
    else cancelAnimationFrame(frame);
  };
  figure.onclick=()=>{
    const now=performance.now();
    if(paused)started=now;else elapsed+=now-started;
    paused=!paused;repaint();
  };
  const poses=view.querySelectorAll('[data-pose]');
  for(const el of poses)el.onclick=()=>{
    pose=el.dataset.pose;
    if(effects)effects.setAttribute('aria-pressed',String(pose!=='signature'&&!!power));
    for(const b of poses)b.setAttribute('aria-pressed',String(b===el));
    elapsed=paused?(pose==='run'?295:570):0;
    started=performance.now();
    repaint();
  };
  if(effects)effects.onclick=()=>{
    if(pose==='signature'){
      pose='idle';elapsed=570;started=performance.now();
      for(const b of poses)b.setAttribute('aria-pressed',String(b.dataset.pose===pose));
      power=null;
    }
    power=power?null:L.playbook.signatures[c.signature];
    effects.setAttribute('aria-pressed',String(!!power));repaint();
  };
  wrap.flip=()=>{
    const back=wrap.classList.toggle('reversed');
    rotor.firstElementChild.inert=back;rotor.lastElementChild.inert=!back;
    flip.textContent=back?'Show front ↻':'Flip card ↻';
  };
  rotor.lastElementChild.inert=true;
  rotor.onpointerdown=e=>{
    if(!e.isPrimary)return;
    down=[e.clientX,e.clientY];rotor.classList.add('dragging');
    e.target.closest('button').setPointerCapture(e.pointerId);
  };
  rotor.onpointermove=e=>{
    if(!down)return;
    const dx=e.clientX-down[0],dy=e.clientY-down[1];
    rotor.style.setProperty('--tilt',Math.max(-50,Math.min(50,dx*.65))+'deg');
    rotor.style.setProperty('--pitch',Math.max(-25,Math.min(25,-dy*.55))+'deg');
  };
  rotor.onpointerup=rotor.onpointercancel=e=>{
    if(!down)return;
    const x=Math.abs(e.clientX-down[0]),y=Math.abs(e.clientY-down[1]);
    down=null;rotor.classList.remove('dragging');rotor.removeAttribute('style');
    if(e.type==='pointerup'&&x+y>9){
      if(x>45)wrap.flip();
      rotor.onclick=click=>click.stopPropagation();
      setTimeout(()=>rotor.onclick=null,350);
    }
  };
}
function inspect(id,instance){
  const c=L.cards[id],a=instance?asset(instance):null;
  const trial=Sevens.trialFor(c);
  const source=c.source?.toLowerCase()===c.brand?.toLowerCase()&&c.series?c.series:c.source;
  dialog(c.name,`<div class="inspect">${turntable(c)}<div><b>${esc(c.rarity)}${c.ovr===100?(S?.issued?.includes(id)?' · In circulation':' · Available in packs'):''}</b><p class="sv-pose-help">Drag to tilt. Tap or swipe to flip.</p>
  ${id==='event:quan'?'<p>Minions formation • +5 throw power, 5% faster QB. Draw routes for any of the six teammates. A releasing lineman leaves his lane open.</p>':''}<b>${esc(c.brand||team(c.team).name)}</b>
  <p class="sv-roles">${esc(c.specialty||(c.styles||[]).join('  •  '))}</p><p>${esc(source)}${c.gp?' · '+c.gp+' games':''}</p><div class="stats">${Object.entries(c.stats).filter(([k,v])=>v).map(([k,v])=>`<span>${esc(k)} <b>${fmt(v)}</b></span>`).join('')||(c.edition?'Fixed event ratings':'Base ratings')}</div></div></div>
  ${c.power?`<p>Throw power <b>${c.power}</b> · ${Math.round(30+(c.power-55)*.68)} yd range · QB skill <b>${c.skill}</b></p>`:''}
  ${c.signature?powerInfo(c):hasAbility(c)?'<p><i class="sv-x" aria-hidden="true"></i> This card can earn abilities in Sevens. The ability depends on the position played.</p>':''}
  ${trial?btn('try-edition','Try in a free exhibition →',trial,'primary full'):''}
  <p>${c.edition?(c.ovr>=99&&c.gp?'Limited '+c.ovr+' edition • Stats show the historical basis.':'Event edition • Fixed ratings. This card is separate from the live season.'):'Season totals count for 70% after adjusting for schedule length, per-game performance for 30%. Each game earns up to one sixth of the boost above 55. One game caps at 62 OVR. Role skill counts for 72%, defense for 16% and speed for 12%. Season I updates with official results.'}</p>
  ${a?SevensCommunity.cardStats(a):''}
  ${SevensExchange.tools(id,a)}
  ${a?(me.lineup.includes(a.id)?btn('swap','Swap this player',a.id,'primary full'):a.listing?'On the auction block':a.bound?'Starter · Stays in your collection':a.locked?'Locked · Unlock to list':btn('list','List for auction',a.id,'primary full')):''}`,'sv-inspect');
  wireCard(c,instance);
}
function jersey(id,away){
  const t=team(id);
  return `<span class="jersey" style="--kit:${away?'#f5f8ff':t.color};--band:${away?t.color:t.trim}">${logo(id)}</span>`;
}
function starter(){
  if(!me)return signIn();
  if(me.favorite)return go('squad');
  if(!starterTeam)return dialog('Pick a Season I team',`<p>Your team sets your season opponents. Both uniforms and two players from its roster are free.</p>
  <div class="teams">${L.current.map(k=>btn('team',logo(k)+esc(team(k).name),k)).join('')}</div>`,'wide');
  const roster=Object.values(L.cards).filter(c=>c.season==='I'&&c.team===starterTeam);
  dialog(team(starterTeam).name,`<div class="row"><div>${btn('team','← Teams','','text')}<p>Pick any two. Five random players rated 56–68 complete your seven. Starter cards stay with you.</p></div><div class="kits">${jersey(starterTeam,0)}${jersey(starterTeam,1)}</div></div>
    <div class="cards">${roster.map(c=>card(c.id,'choose',c.id,chosen.includes(c.id)?'selected':'')).join('')}</div>
    <div class="stick">${btn('openStarter',chosen.length===2?'Open my starter pack':'Select '+(2-chosen.length)+' more','','primary full',chosen.length!==2)}</div>`,'wide');
}
function reveal(cards,starter=false){
  dialog(starter?'Your first seven':'Pack opened',`<div class="cards reveal">${cards.map(k=>card(k)).join('')}</div>
    ${btn('go','View my team','squad','primary full')}`,'wide');
  if(typeof SevensIdentity!=='undefined')SevensIdentity.reveal(cards);
}
function profileBanner(m){
  const bg=m.banner.slice(3),plate=m.plate.slice(6);
  return `<div class="banner ${esc(bg)}" style="--team:${team(m.kit).color}">${logo(m.kit,'shield')}<div><small>${esc(L.cosmetics[m.plate][0])}</small>
  <h2 class="plate ${esc(plate)}">${esc(m.handle)}</h2></div></div>`;
}
function ranks(){
  const rows=S.boards[leader];
  return `<div class="row"><h2>Club leaders</h2><select aria-label="Leaderboard" id="leader">${Object.entries({...modes,pick:'Pick’em'}).map(([k,t])=>opt(k,t,leader===k)).join('')}</select></div>
    <p>${leader==='dash'?'Fastest time':leader==='pick'?'Correct winners this season':'Best single-game score'}</p>
    ${rows.length?rows.map((m,i)=>btn('public',`<b>${i+1}</b>${logo(m.kit)}<span class="plate ${esc(m.plate.slice(6))}">${esc(m.handle)}</span><strong>${leader==='dash'?((90000-m.score)/1000).toFixed(3)+' s':m.score}</strong>`,m.handle,'rank')).join(''):'<div class="empty">First place is up for grabs.</div>'}`;
}
function lobby(){
  const have=me?.favorite;
  const hero=have?me.lineup.map(i=>asset(i)?.card).sort((a,b)=>L.cards[b].ovr-L.cards[a].ovr).slice(0,3):['I:csn','I:pulzy','I:mvp'];
  return `<section class="hero"><div class="intro"><div class="eyebrow">7 on 7 &nbsp; / &nbsp; GFA originals</div><h1>GFA <i>Sevens</i></h1>
  <p>${have?'Take your seven through a full season, challenge an all-time team or play another coach online.':'Pick two stars from your favorite Season I roster. Open your free pack and take the field.'}</p>
  <div class="actions">${btn('game','Play Sevens →','seven','primary')+(have?btn('go','Browse cards','collection','glass'):btn('start','Free starter pack','','glass'))}</div></div>
  <div class="fan">${hero.map(id=>card(id)).join('')}</div></section>
  <div class="row"><h2>Arcade</h2>${me?.daily?btn('daily','Claim daily '+coins(100),'','quiet'):''}</div>
  <a class="dc-feature" href="#deepcuts" data-a="go" data-v="deepcuts"><img alt="Deep Cuts" src="cuts-logo.svg"><span>Seven daily GFA questions. Rare answers go farther.</span><strong>Play trivia →</strong></a>
  <div class="minis">${Arcade.tiles()}</div>
  <div class="split"><section class="panel">${ranks()}</section><section class="panel">${previewPicks()}</section></div>`;
}
function squad(){
  return `<div class="row"><h1>My team</h1>${btn('game','Play Sevens','seven','primary')}</div>
  ${tabs('tab',{team:'Lineup',trades:SevensExchange.label(),sets:'Sets',collection:'Card library',season:'Season'},tab)}
  ${tab==='collection'?library():tab==='sets'?SevensExchange.page(tab):!me?.favorite?`<section class="panel"><h2>Start your team</h2><p>Pick a Season I team and two stars. The pack includes five more players and both uniforms.</p>${btn('start','Free starter pack','','primary')}</section>`:tab==='season'?season():tab==='trades'?SevensExchange.page(tab):lineup()}`;
}
function lineup(){
  const bench=me.inventory.filter(x=>!me.lineup.includes(x.id));
  return `<div class="row"><div><h2>Starting seven</h2><p>Tap a card to swap. Your highest skill QB starts.</p></div>
    ${btn('go',jersey(me.kit,me.away)+'Change kit','kits','change')}</div>
    <div class="cards sevenGrid">${me.lineup.map(i=>card(asset(i).card,'asset',i)).join('')}</div>
    <div class="row"><h2>Bench · ${bench.length}</h2>${btn('go','View packs','shopPacks','quiet')}</div>
    <p>${packOdds()}</p>
    <div class="cards">${bench.map(x=>`<div>${card(x.card,'asset',x.id)}${x.listing?'<small>Listed</small>':''}</div>`).join('')}</div>`;
}
function season(){
  const c=me.campaign;
  return `<section class="panel"><h2>${esc(team(me.favorite).name)} · ${c?.final||'Season mode'}</h2>
    <p>Play every other Season I team. Win eight of fifteen to enter the three-round playoffs. Your progress saves after every game.</p>
    ${c?`<strong>${c.wins}–${Math.min(c.results.length,15)-c.wins} regular season</strong>`:''}
    ${btn('season',!c||c.final?'Start new season':'Play next game','','primary full')}
    ${c?c.teams.map((k,i)=>`<div class="rank"><b>${i<15?i+1:['QF','SF','Bowl'][i-15]}</b>${logo(k)}<span>${esc(team(k).name)}</span><strong>${c.results[i]?.join(' – ')||(i===c.results.length&&!c.final?'Next':'')}</strong></div>`).join(''):''}</section>`;
}
function library(){
  return `<div class="row"><input id="search" value="${esc(filter)}" placeholder="Find player or team" aria-label="Search editions"><select id="edition" aria-label="Season">${['','special','I','1','2','3','4'].map(k=>opt(k,k==='special'?'Special editions':!k?'All seasons':k==='I'?'Season I':'Archive '+k,edition===k)).join('')}</select></div><div id="catalog">${results()}</div>`;
}
function results(){
  const search=s=>s.toLowerCase().replace(/['’]/g,'').trim();
  const query=search(filter);
  const cards=Object.values(L.cards).filter(c=>!SevensExchange.hidden(c)&&(!edition||c.season===edition)&&
    search([c.name,c.brand,team(c.team).name,c.edition,c.series,c.source,c.signature,c.specialty].join(' ')).includes(query)).sort((a,b)=>b.ovr-a.ovr);
  return `<p>${cards.length} player editions · Ranked by overall</p><div class="cards">${cards.slice(0,limit).map(c=>card(c.id)).join('')}</div>${limit<cards.length?btn('more','Show more','','full'):''}`;
}
function packOdds(){
  return 'Each pack has two base cards and one featured card. Higher tiers improve the featured draw.';
}
const percentage=points=>(points/100)+'%';
function wrapper(tier){
  const pack=L.packs[tier],floor=L.packBands[pack.weights.findLastIndex(n=>n>0)][0];
  return `<div class="foil-wrap ${tier}" aria-hidden="true"><strong>GFA</strong><b>7</b><span>${esc(pack.name)}</span><small>${floor}+ FEATURED</small></div>`;
}
function packShop(){
  if(!L.packs)return '<p>Pack shop is refreshing. Please reload in a moment.</p>';
  return `<div class="row"><h2>Sevens packs</h2>${me?coins(me.balance):btn('signin','Sign in','login')}</div>
  <p>${packOdds()} All three editions are different and tradable. Use play coins only.</p>
  <div class="pack-shop">${Object.entries(L.packs).map(([tier,p])=>{
    if(S?.issued?.length>=3)p={...p,weights:[0,p.weights[1]+p.weights[0],...p.weights.slice(2)]};
    const floor=L.packBands[p.weights.findLastIndex(n=>n>0)][0];
    return `<section class="pack-box ${tier}"><div class="pack-art">${wrapper(tier)}</div>
      <div class="pack-copy"><h3>${esc(p.name)}</h3><strong>1 × ${floor}+ OVR</strong><small>2 × ${p.base.join('–')} OVR</small>
      <div class="pack-chance"><span>96+ OVR</span><b>${percentage(p.weights[0]+p.weights[1]+p.weights[2])}</b></div>
      <div class="pack-chance"><span>99 OVR</span><b>${percentage(p.weights[1])}</b></div>
      <div class="pack-chance"><span>100 OVR</span><b>${percentage(p.weights[0])}</b></div>
      <details><summary>Full odds</summary>${L.packBands.map(([low,high],i)=>p.weights[i]?`<div class="pack-chance"><span>${low===high?low:low+'–'+high}</span><b>${percentage(p.weights[i])}</b></div>`:'').join('')}</details>
      ${btn('pack','Open '+coins(p.cost),tier,'full',!!me?.favorite&&me.balance<p.cost)}</div></section>`;
  }).join('')}</div>
  <p>Every 100 is one of one across GFA. If all have been pulled, the 100 roll awards a 99. Availability is checked at opening. 96+ includes 99s and 100s. Full odds show the featured card’s rating at opening. Eligible editions within a band have equal odds. Ranked and Zero Below rewards are separate. Live ratings can change later.</p>
  ${btn('game','Back to Sevens','seven','quiet')}`;
}
function openPack(tier){
  if(!L.packs||!Object.hasOwn(L.packs,tier))return go('shopPacks');
  const p=L.packs[tier];
  if(!me)return signIn();
  if(!me.favorite)return starter();
  dialog(p.name+' pack',`<div class="pack-confirm">${wrapper(tier)}<div>Open for ${coins(p.cost)}?
    <p>${coins(me.balance)} available<br>${coins(me.balance-p.cost)} after opening</p>
    ${btn('close','Cancel','','quiet')} <button id="confirm" class="primary">Open pack</button></div></div>`);
  const button=$('#confirm');
  button.onclick=async()=>{
    if(button.disabled||busy)return;
    button.disabled=true;
    try{
      const {cards}=await action('pack',{tier,sevens:SEVENS_VERSION});
      dialog(p.name+' • Pack opened',`<div class="unseal ${tier}">
        <div class="pack-burst" aria-hidden="true">${wrapper(tier)}</div>
        <div class="cards pack-pulls">${cards.map(key=>card(key)).join('')}</div></div>
        <div class="row"><span>Added to your collection</span>${btn('go','View my team','squad','primary')}</div>`,'wide');
      if(typeof SevensIdentity!=='undefined')SevensIdentity.reveal(cards);
    }catch(e){button.disabled=false;toast(e.message)}
  };
}
function shop(){
  return `<h1>Shop</h1>${tabs('shop',{Background:'Backgrounds',Nameplate:'Nameplates',kits:'Uniforms',packs:'Packs'},shopTab)}
    ${shopTab==='packs'?packShop():
    `<div class="shop">${(shopTab==='kits'?Object.keys(L.teams).map(k=>['kit:'+k,[team(k).name,'',L.kit]]):Object.entries(L.cosmetics).filter(([,x])=>x[1]===shopTab)).map(([k,[name,,cost]])=>{
      const kit=k.startsWith('kit:'),t=k.slice(4),own=me?.items.includes(k)||cost===0;
      const preview={handle:me?.handle||'GFA',kit:me?.kit||'pink-kangaroos',plate:me?.plate||'plate:base',banner:me?.banner||'bg:night'};
      if(!kit)preview[k.startsWith('bg:')?'banner':'plate']=k;
      return `<section class="panel">${kit?`<div class="kits">${jersey(t,false)}${jersey(t,true)}</div>`:profileBanner(preview)}
      <div class="row"><b>${esc(name)}</b>${own?kit?`<div class="actions">${[0,1].map(n=>btn('kit',n?'Away':'Home',k+'|'+n,me?.kit===t&&me.away===n?'primary':'')).join('')}</div>`:btn('equip',me?.banner===k||me?.plate===k?'Equipped':'Equip',k,'',me?.banner===k||me?.plate===k):cost<0?'<small>Sevens reward</small>':btn('buy',coins(cost)+' Buy',k)}</div></section>`
    }).join('')}</div>`}`;
}
function market(){
  const k=SevensExchange.market(),list=S.market.filter(x=>!k||x.card===k);
  return `<div class="row"><h1>Auctions</h1>${btn('reload','Refresh')}</div>
    <p>Winning bids are held until the timer ends. An outbid returns your coins immediately. Sellers keep the entire winning bid.</p>
    <div class="actions">${btn('sell','List a card','','primary')+btn('go',SevensExchange.label(),'trades')+btn('go','Collection sets','sets')+btn('go','View packs','shopPacks')}</div>
    ${k?`<div class="row"><h2>${esc(L.cards[k]?.name)}</h2>${btn('ex-all','Show all auctions')}</div>`:''}
    <div class="shop market">${list.map(x=>{
      const own=x.seller===me?.id;
      return `<article class="panel">${card(x.card)}<div><b>${esc(L.cards[x.card]?.name)}</b>
      <p>By ${esc(x.handle)} · Ends ${dateTime(x.ends)}</p><p>${x.buyer===me?.id?'You lead':x.buyer?'Top bid':'Opening bid'} ${coins(x.bid)}</p>
      ${own?btn('cancel',x.buyer?'Bid received':'Withdraw',x.id,'',!!x.buyer):`<div class="actions">${btn('bid','Bid',x.id)}${btn('buyout','Buy '+coins(x.buyout),x.id,'primary')}</div>`}</div></article>`;
    }).join('')}</div>${list.length?'':'<div class="empty">No live auctions. You can list any tradable card on your bench.</div>'}`;
}
function sell(){
  const eligible=me.inventory.filter(x=>!x.bound&&!x.locked&&!x.listing&&!me.lineup.includes(x.id)&&!SevensExchange.hidden(L.cards[x.card]));
  dialog('Choose a bench card',eligible.length?`<div class="cards">${eligible.map(x=>card(x.card,'list',x.id)).join('')}</div>`:`<p>Open a pack or move a tradable card to the bench first.</p>${btn('go','My team','squad','primary')}`,'wide');
}
function saleForm(id){
  dialog('List '+L.cards[asset(id).card].name,`<form id="sell" data-id="${id}"><label>Opening bid<input name="price" type="number" required min="5" max="99999" value="50"></label>
    <label>Buy now<input name="buyout" type="number" min="6" max="100000" value="250" required></label><label>Duration<select name="hours">${[1,6,24].map(n=>opt(n,n+' h')).join('')}</select></label>
    <p>You can withdraw before the first bid. A listed card cannot play.</p><button class="primary full">Post listing</button></form>`);
}
function profile(){
  return `<div class="row"><h1>Profile</h1>${me?btn('logout','Sign out'):btn('signin','Sign in','login')}</div>
    ${me?`<div class="split"><div>${profileBanner(me)}
    <div class="row"><h2>${coins(me.balance)}</h2>${me.daily?btn('daily','Claim 100','','primary'):'Daily claimed'}</div>
    <div class="actions">${btn('go','Customize','shop')}${me.linked?'Discord linked':btn('discord','Link Discord','','discord')}</div>
    <h2>Recent games</h2>${me.history.map(r=>`<div class="row ruled"><span>${modes[r.mode]}</span><b>${esc(r.detail)}</b></div>`).join('')||'<p>Visit Play to start a game.</p>'}</div>
    <section class="panel"><h2>Coin history</h2>${me.journal.map(r=>`<div class="row ruled"><span>${esc(r.reason)}<small>${dateTime(r.ts)}</small></span><b class="${r.amount>0?'positive':''}">${r.amount>0?'+':''}${fmt(r.amount)}</b></div>`).join('')}</section></div>`:`<section class="panel"><p>Make a public GFA profile and collect a free starter pack.</p>${btn('signin','Create account','signup','primary')}</section>`}
    <form id="find" class="row"><input name="name" required placeholder="Find a username" aria-label="Username"><button>View profile</button></form>`;
}
async function showPublic(name){
  const m=await api('profile?name='+encodeURIComponent(name));
  dialog('Player profile',profileBanner(m)+(me?.favorite&&m.handle!==me.handle?btn('ex-start','Trade with '+esc(m.handle),m.handle,'primary'):'')+`<p>Joined ${dateTime(m.created)}</p><div class="cards">${m.cards.map(k=>card(k)).join('')}</div>`+
    Object.entries(m.best).map(([k,n])=>`<div class="row ruled"><b>${modes[k]}</b>${k==='dash'?((90000-n)/1000).toFixed(3)+' s':n}</div>`).join(''),'wide');
}
function go(dest){
  if(!Arcade.close()||!Sevens.close())return;
  modal.close();
  SevensExchange.reset();
  if(dest==='shopPacks'){shopTab='packs';dest='shop'}else if(dest==='kits'){shopTab='kits';dest='shop'}
  else if(['collection','trades','sets','season'].includes(dest)){tab=dest;dest='squad'}
  else if(dest==='squad')tab='team';
  else if(dest==='shop')shopTab='Background';
  if(dest!=='deepcuts'&&!Object.hasOwn(pages,dest))dest='play';
  const hash=dest==='squad'&&tab!=='team'?tab:dest==='shop'&&shopTab==='packs'?'packs':dest;
  if(location.hash.slice(1)!==hash)history.pushState(null,'','#'+hash);
  route=dest;render();window.scrollTo(0,0);
}
function pageForHash(hash){
  return /^deepcuts(?:=[A-Za-z2-9]{6})?$/.test(hash)?'deepcuts':Object.hasOwn(pages,hash)?hash:'play';
}
function render(){
  if(typeof DeepCuts!=='undefined')DeepCuts.unmount();
  if(route==='deepcuts')return DeepCuts.mount();
  $('nav').innerHTML=Object.entries(pages).map(([k,v])=>`<a href="#${k}" data-a="go" data-v="${k}" ${route===k?'aria-current="page"':''}>${v}</a>`).join('');
  $('#user').innerHTML=me?SevensExchange.alerts()+btn('go',coins(me.balance)+'<b class="initial">'+esc(me.handle[0].toUpperCase())+'</b>','profile','balance'):
      btn('signin','Sign in','login','text')+btn('signin','Join free','signup','primary');
  main.innerHTML=({play:lobby,squad,picks,market,shop,profile})[route]();
  if(route==='play')Arcade.posters();
  document.title=pages[route]+' • GFA Club';
}
function rules(){
  dialog('How the club works',`<h3>One profile per person</h3><p>Anyone can join, including GFA players. You may pick your own games. Coins are earned here and have no cash value. No deposits, withdrawals, outside sales, automation or alternate-account farming.</p>
  <h3>Arcade</h3><p>Free games earn up to 300 coins each day. Finish the Deep Cuts daily with at least one correct answer for up to 50 of those coins. A 25-coin challenge pays 50 total for a win. You can enter up to 12 solo challenges per day. Tied online games return both entries. Leaving a started match forfeits it. Reconnect within 15 seconds if disconnected. Server restarts return open entries.</p>
  <h3>League picks</h3><p>1–1,000 coins per ticket. Up to six legs and 300× total return. Missing appearances, unavailable stats, pushes and void games remove that leg. A fully void ticket returns its stake. Posted final scores settle automatically. The commissioner confirms futures.</p>
  <h3>Sevens</h3><p>All Sevens records and progression stay in Club. Gameplay cannot change league results or card ratings. Exhibition lineups are temporary. Wager matches use play coins only. Both players confirm the same stake before matching.</p>
  <h3>Privacy</h3><p>GFA stores your login, game activity, picks and transaction history. Your username, lineup, equipped style and high scores are public. Other coaches can look up your tradable bench cards by username. Other coaches can see trade posts and ownership history by username. Friends can see when you’re online. Public lobbies may have spectators. On shared devices, uncheck “Keep me signed in” and sign out when you finish. Email sign-in uses a recovery code and does not verify mailbox ownership.</p>`);
}
function confirmBuy(op,label,d){
  if(!me)return signIn();
  dialog(label,`<p>Available balance &nbsp; ${coins(me.balance)}</p><button id="confirm" class="primary full">Confirm</button>`);
  $('#confirm').onclick=async()=>{try{const r=await action(op,d);if(r?.cards)reveal(r.cards);else toast('Done')}catch(e){toast(e.message)}};
}


async function click(a,v,b){
  if(a.startsWith('ex-'))return SevensExchange.click(a.slice(3),v);
  if(['sell','list','bid','equip','kit','daily'].includes(a)&&!me)return signIn();
  switch(a){
    case 'go':return go(v);
    case 'close':return modal.close();
    case 'reload':await refresh();render();return toast('Updated');
    case 'retry':return location.reload();
    case 'rules':return rules();
    case 'copy':await navigator.clipboard.writeText(v);b.textContent='Copied';return;
    case 'signin':return signIn(v);
    case 'discord':return discord();
    case 'logout':return auth({op:'logout'});
    case 'daily':await action('daily');return toast('100 GFA coins added');
    case 'start':return starter();
    case 'team':starterTeam=v;chosen=[];return starter();
    case 'choose':
      if(chosen.includes(v))chosen=chosen.filter(k=>k!==v);
      else if(chosen.length<2)chosen.push(v);
      else throw Error('Deselect one player to switch.');
      {const scroll=modal.scrollTop;starter();modal.scrollTop=scroll}return;
    case 'openStarter':{const r=await action('starter',{cards:chosen,team:starterTeam});tab='team';reveal(r.cards,true);return}
    case 'flip':return modal.querySelector('.turntable')?.flip();
    case 'card':return inspect(v);
    case 'try-edition':return Sevens.tryStars(v);
    case 'asset':return inspect(asset(+v).card,+v);
    case 'swap':{
      swapping=+v;const bench=me.inventory.filter(x=>!x.listing&&!me.lineup.includes(x.id));
      return dialog('Swap with bench',bench.length?`<div class="cards">${bench.map(x=>card(x.card,'replace',x.id)).join('')}</div>`:
        '<p>No available bench cards yet.</p>'+btn('go','View packs','shopPacks','primary'),'wide')}
    case 'replace':await action('lineup',{cards:me.lineup.map(i=>i===swapping?+v:i)});return toast('Lineup saved');
    case 'tab':return go(v==='team'?'squad':v);
    case 'shop':shopTab=v;history.replaceState(null,'',v==='packs'?'#packs':'#shop');render();return;
    case 'more':limit+=40;$('#catalog').innerHTML=results();return;
    case 'pack':return openPack(v);
    case 'buy':return confirmBuy('buy','Buy for '+(L.cosmetics[v]?.[2]??L.kit)+' coins?',{item:v});
    case 'equip':case 'kit':{const [item,away]=v.split('|');await action('equip',{item,away:away==='1'});return toast('Equipped')}
    case 'sell':return sell();
    case 'list':return saleForm(+v);
    case 'bid':{const x=S.market.find(x=>x.id===+v);
      const minimum=x.bid+(x.buyer?1:0);
      return dialog('Bid on '+L.cards[x.card].name,`<form id="bid" data-id="${x.id}"><label>Bid in coins<input name="amount" type="number" required min="${minimum}" max="${x.buyout}" value="${minimum}"></label><p>Bidding ${x.buyout} buys it now.</p><button class="primary full">Place bid</button></form>`)}
    case 'buyout':return confirmBuy('buyout','Buy now for '+S.market.find(x=>x.id===+v).buyout+' coins?',{id:+v});
    case 'cancel':return action('cancel',{id:+v});
    case 'public':return showPublic(v);
    case 'game':return v==='seven'?Sevens.open():Arcade.open(v);
    case 'season':return Sevens.open('season');
    default:return picksClick(a,v,b);
  }
}
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-a]');if(!b||e.metaKey||e.ctrlKey)return;e.preventDefault();
  click(b.dataset.a,b.dataset.v,b).catch(err=>toast(err.message));
});
document.addEventListener('submit',async e=>{
  e.preventDefault();
  const f=e.target,d=Object.fromEntries(new FormData(f)),id=+f.dataset.id;
  try{
    if(f.id==='recovery')await recoverAccount(f,d);
    else if(f.id==='auth')await auth({...d,op:f.dataset.kind},$('#club-remember')?.checked!==false);
    else if(f.id==='sell'){await action('list',{asset:id,price:+d.price,buyout:+d.buyout,hours:+d.hours});go('market')}
    else if(f.id==='bid'){await action('bid',{id,amount:+d.amount});toast('Bid accepted')}
    else if(f.id==='gx-find')await SevensExchange.lookup(d.handle);
    else if(f.id==='find')await showPublic(d.name.trim());
    else await picksSubmit(f,d);
  }catch(err){toast(err.message)}
});
document.addEventListener('change',e=>{
  if(e.target.dataset.copy)SevensExchange.copy(e.target);
  if(e.target.id==='leader'){leader=e.target.value;render()}
  if(e.target.id==='edition'){edition=e.target.value;limit=30;$('#catalog').innerHTML=results()}
});
document.addEventListener('input',e=>{
  if(e.target.classList.contains('gx-filter'))SevensExchange.input(e.target);
  if(e.target.id==='search'){filter=e.target.value;limit=30;$('#catalog').innerHTML=results()}
});
window.addEventListener('popstate',()=>{if(L&&S){
  if(!Arcade.close())return history.pushState(null,'','#'+Arcade.current());
  if(route==='deepcuts'&&['#sevens','#duos','#specials','#kick','#dash','#read'].includes(location.hash)){
    route='play';render();
  }
  if(location.hash==='#packs')return go('shopPacks');
  if(['squad','sets','trades','season','collection','market'].includes(location.hash.slice(1)))return go(location.hash.slice(1));
  if(location.hash==='#specials')return Sevens.open('legends');
  if(location.hash==='#duos')return Sevens.open('duos');
  if(location.hash==='#sevens')return Sevens.open();
  if(!Sevens.close())return history.pushState(null,'','#sevens');
  if(Arcade.valid(location.hash.slice(1)))return Arcade.open(location.hash.slice(1));
  if(openRecovery(location.hash.slice(1)))return;
  modal.close();route=pageForHash(location.hash.slice(1));render()}});
function activeGame(){
  try{return sessionStorage.getItem('gfa-active')}catch{return null}
}
async function boot(){
  try{
    let hash=location.hash.slice(1);
    if(hash.startsWith('discord=')){
      oauth={...JSON.parse(sessionStorage.getItem('club-verifier')||'{}'),code:hash.slice(8)};
      hash=oauth.cuts?'deepcuts':'play';
      history.replaceState(null,'','#'+hash);sessionStorage.removeItem('club-verifier');
    }
    await ClubSession.restore();
    L=await api('catalog');
    if(L.playbook?.version!==SEVENS_VERSION)return requireRefresh();
    await refresh();
    route=pageForHash(hash);render();
    if(openRecovery(hash))return;
    if(oauth)await auth({op:'discord'}).catch(e=>toast(e.message));
    else if(me&&activeGame()&&route!=='deepcuts')resumeGame();
    else if(hash==='packs')go('shopPacks');
    else if(['sets','trades','season','collection'].includes(hash))go(hash);
    else if(hash==='specials')Sevens.open('legends');
    else if(hash==='duos')Sevens.open('duos');
    else if(hash==='sevens')Sevens.open();
    else if(Arcade.valid(hash))Arcade.open(hash);
  }catch(e){main.innerHTML=`<section class="load"><h2>Club connection paused</h2><p>${esc(e.message)}</p>${btn('retry','Try again','','primary')}</section>`}
}
window.addEventListener('DOMContentLoaded',boot);
