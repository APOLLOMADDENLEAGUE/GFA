'use strict';
const SevensCommunity=(()=>{
  const pages={friends:'Friends',rooms:'Lobbies',challenges:'Challenges',pass:'Season pass',trophies:'Trophy room',stats:'My stats'};
  const fields={
    passing:[['cmp','Comp'],['attempts','Att'],['passYds','Pass yd'],['passTD','Pass TD'],['passINT','INT thrown']],
    rushing:[['rushYds','Rush yd'],['rushTD','Rush TD'],['rec','Catches'],['recYds','Rec yd'],['recTD','Rec TD'],['td','Total TD']],
    defense:[['tkl','Tackles'],['ast','Tackle assists'],['ff','Forced fumbles'],['sacks','Sacks'],['int','INT'],['blk','Block wins']]
  };
  let panel='friends',owner=null,seen='',loading=false,serial=0,statGroup='passing';
  const button=(B,label,v,cls='')=>B('community',label,v,cls);
  const empty=t=>`<p class="ch-empty">${t}</p>`;
  const row=(left,right='')=>`<div class="ch-row"><div>${left}</div><div>${right}</div></div>`;
  const name=f=>`<div class="ch-name">${logo(f.kit)}<strong>${esc(f.handle)}</strong></div>`;

  function cardStats(asset){
    const id='ch-card-'+asset.id,user=me.id;
    queueMicrotask(()=>{
      const item=document.getElementById(id);
      if(!item)return;
      let pending=false;
      item.ontoggle=async()=>{
        if(!item.open||pending||user!==me?.id)return;
        const target=item.querySelector('.stats');
        pending=true;
        try{
          const data=await api('community');
          if(!item.isConnected||user!==me?.id)return;
          const line=data.cards.find(c=>c.asset===asset.id)?.stats;
          target.innerHTML=line?[['games','Games'],...Object.values(fields).flat()].filter(([k])=>line[k])
            .map(([k,label])=>`<span>${label} <b>${fmt(line[k])}</b></span>`).join(''):'Finish a game with this copy to start tracking.';
          item.ontoggle=null;
        }catch(e){target.textContent=e.message}
        finally{pending=false}
      };
    });
    return `<details id="${id}" class="ch-card"><summary>My Sevens stats · Copy #${asset.id}</summary><div class="stats" role="status">Loading…</div></details>`;
  }

  function friends(B,d){
    const people=d.friends.slice().sort((a,b)=>Number(b.state==='received')-Number(a.state==='received')||
      Number(b.online==='Online')-Number(a.online==='Online'));
    const list=people.map(f=>{
      const state=f.online||({sent:'Pending',received:'Request'})[f.state];
      const actions=f.state==='received'?button(B,'Accept','accept:'+f.handle,'sv-main'):
        f.state==='friends'&&f.online!=='Playing'?button(B,'Invite 1v1','invite:'+f.handle,'is-chosen'):'';
      return row(name(f)+`<small class="${f.online==='Online'?'ch-hot':''}">${state}</small>`,
        actions+button(B,{sent:'Cancel',received:'Decline',friends:'Remove'}[f.state],'remove:'+f.handle,'sv-plain'));
    }).join('');
    return `<div class="ch-add"><label>Add a friend<input id="ch-handle" maxlength="20" autocapitalize="none" autocomplete="off" spellcheck="false" placeholder="Club username"></label>
       ${button(B,'Send request','request','sv-main')}</div>
       <p>Only friends can see when you’re online. A 1v1 invite opens a private lobby for ten minutes.</p>
       ${d.invites.map(x=>row('<strong>'+esc(x.host)+'</strong> invited you to play',
         button(B,'Join now','away:'+x.code,'sv-main')+button(B,'Decline','decline:'+x.code,'sv-plain'))).join('')}
       ${list||empty('Add a coach by username to start playing together.')}`;
  }

  function rooms(B,d){
    function seats(p){
      const open=p.counts.map((n,i)=>n<p.size&&!p.live?
        button(B,(i?'Away ':'Home ')+n+'/'+p.size,(i?'away:':'home:')+p.code,'is-chosen'):'').join('');
      const score=p.live?'<strong class="ch-hot">'+p.score.join(' – ')+'</strong>':'vs';
      return row(`<small>${p.size}v${p.size} · ${p.viewers} watching</small>
        <strong>${esc(p.names[0])} ${score} ${esc(p.names[1]||'Open seat')}</strong>`,
        open+(p.viewers<12?button(B,'Watch','watch:'+p.watch):'<small>Stands full</small>'));
    }
    return `<div class="ch-add"><label>Players per side<select id="ch-size">${Array.from({length:7},(_,i)=>opt(i+1,(i+1)+' vs '+(i+1))).join('')}</select></label>
      ${button(B,'Host public game','public','sv-main')}</div>
      <p>Any signed-in coach with a lineup can join or watch a public game. Party games are free and earn no XP.</p>
      <h3>Waiting for kickoff</h3>${d.rooms.filter(p=>!p.live).map(seats).join('')||empty('No open lobbies. Host one to get started.')}
      <h3>Live now</h3>${d.rooms.filter(p=>p.live).map(seats).join('')||empty('Live public games appear here after kickoff.')}`;
  }

  function admin(B,d){
    return `<details class="ch-admin"><summary>Create a commissioner challenge</summary>
      <label>Challenge title<input id="ch-title" minlength="3" maxlength="48" placeholder="Friday night football"></label>
      <label>Tracked stat<select id="ch-metric">${Object.entries(d.metrics).map(([k,v])=>opt(k,v)).join('')}</select></label>
      <div class="ch-grid">${[['goal','Target',5,5000],['hours','Hours',24,720],['coins','Coins',100,1000]].map(([key,title,value,max])=>
        `<label>${title}<input type="number" id="ch-${key}" min="1" max="${max}" value="${value}"></label>`).join('')}</div>
      ${button(B,'Publish challenge','create','sv-main')}</details>`;
  }

  function goals(B,d,isPass){
    const rank=S.competitions.ranked;
    const all=d.tasks.filter(t=>(t.kind==='Pass')===isPass);
    const summary=isPass?`<small>Free pass · Season ${rank.season} · Through ${esc(rank.ends)} ET</small>
      <h2>${fmt(all[0].progress)} XP</h2>
      <p>Earn 25 XP per game, 10 more for winning and 5 per touchdown up to three. Duplicate cosmetics pay 100 coins.</p>`:
      `<small>Daily reset at midnight ET · Weekly reset Monday</small>
       <h2>${all.filter(t=>t.claimed).length} / ${all.length} claimed</h2>`;
    const items=all.map(t=>{
      const ready=!t.claimed&&t.progress>=t.goal;
      const reward=t.claimed?'<strong class="ch-hot">Claimed ✓</strong>':ready?button(B,'Claim','claim:'+t.id,'sv-main'):'';
      const close=me.admin&&t.kind==='Commissioner'?button(B,'End early','close:'+t.id.split(':')[1],'sv-plain'):'';
      const category=isPass?'Tier '+t.tier:t.kind;
      return `<article class="ch-goal ${ready?'ch-ready':''}">
        <small>${category}${t.ends?' · Ends '+dateTime(t.ends):''}</small>
        <h3>${esc(t.title)}</h3>
        <progress max="${t.goal}" value="${Math.min(t.goal,t.progress)}" aria-label="${esc(t.title)}"></progress>
        <span>${fmt(t.progress)} / ${fmt(t.goal)} ${isPass?'XP':esc(d.metrics[t.metric])}</span>
        <div>${isPass?'':coins(t.prize)}${reward}${close}</div></article>`;
    }).join('');
    return `<div class="ch-hero">${summary}<p>Finish full Quick, Ranked, Winter, Solo or Season games to progress. Claim before reset.</p></div>
      <div class="ch-grid">${items}</div>${!isPass&&me.admin?admin(B,d):''}`;
  }

  function trophies(B,d){
    const shelf=d.prizes.filter(t=>/^(cup|champ):/.test(t.code));
    const badges=d.prizes.filter(t=>!shelf.includes(t));
    const rare=me.inventory.map(a=>L.cards[a.card]).filter(c=>c?.ovr>=96&&!SevensExchange.hidden(c)).sort((a,b)=>b.ovr-a.ovr);
    const prizes=items=>items.map(t=>row(`<strong>${esc(t.label)}</strong><small>${esc(t.detail)}</small>`,dateTime(t.earned))).join('');
    return `<div class="ch-hero"><small>Career · ${esc(me.handle)}</small><h2>${shelf.length} trophies · ${badges.length} rewards</h2></div>
       ${prizes(shelf)||empty('Win a championship or a competitive event to earn a trophy.')}
       <h3>Ranked seasons</h3>${d.ranks.map(r=>row(`Season ${r.season} · ${esc(r.tier)} · ${fmt(r.rating)}`,r.wins+' W / '+r.losses+' L')).join('')||empty('Your ranked seasons will appear here.')}
       <h3>Collection highlights · 96+ OVR</h3>${rare.length?'<div class="ch-grid">'+rare.map(c=>`<article class="ch-goal"><small>${esc(c.role)} · ${c.ovr} OVR</small><strong>${esc(c.name)}</strong></article>`).join('')+'</div>':empty('Your current 96+ players will appear here.')}
       <details><summary>Claimed rewards (${badges.length})</summary>${prizes(badges)||empty('Claim a challenge or season reward to start your shelf.')}</details>`;
  }

  function stats(B,d){
    const byAsset=new Map(d.cards.map(r=>[r.asset,r]));
    for(const a of me.inventory)if(!byAsset.has(a.id))byAsset.set(a.id,{asset:a.id,card:a.card,owned:true,stats:{}});
    const lines=Array.from(byAsset.values()).sort((a,b)=>(b.stats.games||0)-(a.stats.games||0));
    const scopes={passing:'Passing',rushing:'Rushing & receiving',defense:'Defense & line'};
    const columns=[['games','Games'],...fields[statGroup]];
    const table=lines.map(r=>{
      const c=L.cards[r.card];
      return `<tr><th scope="row">${esc(c?.name||'Former player')}<small>${esc(c?.role)} · #${r.asset}${r.owned?'':' · Former'}</small></th>${columns.map(([k])=>'<td>'+fmt(r.stats[k]||0)+'</td>').join('')}</tr>`;
    }).join('');
    return `<h2>My Sevens stats</h2><p>Totals follow each copy you field in completed games. League records and player ratings stay separate.</p>
       <div class="sv-row">${Object.entries(scopes).map(([key,label])=>button(B,label,'stats:'+key,key===statGroup?'is-chosen':'')).join('')}</div>
       <label>Find a player<input id="ch-filter" type="search" placeholder="Name or copy number" autocomplete="off"></label>
       <div class="ch-scroll" tabindex="0" role="region" aria-label="Player statistics"><table><thead><tr><th>Player</th>${columns.map(([,label])=>'<th>'+label+'</th>').join('')}</tr></thead><tbody>${table}</tbody></table></div>
       <h3>Head to head</h3>${d.h2h.map(r=>row(name(r),`<strong>${r.wins} W · ${r.losses} L · ${r.draws} D</strong>`)).join('')||empty('Finish a 1v1 against another coach to see your record here.')}`;
  }

  function draw(host,B,d){
    const size=host.querySelector('#ch-size')?.value;
    const query=host.querySelector('#ch-filter')?.value;
    host.showPanel=()=>draw(host,B,d);
    const inbox=d.requests+d.invites.length;
    const links=Object.entries(pages).map(([k,t])=>{
      const count=k==='friends'?inbox:['pass','challenges'].includes(k)?d.tasks.filter(r=>(r.kind==='Pass')===(k==='pass')&&!r.claimed&&r.progress>=r.goal).length:0;
      return button(B,t+(count?' · '+count:''),'panel:'+k,panel===k?'is-chosen':'');
    }).join('');
    const content={friends,rooms,pass:goals,challenges:goals,trophies,stats}[panel](B,d,panel==='pass');
    host.innerHTML=`<div class="sv-row ch-tabs">${links}</div><div class="sv-box">${content}
      <div class="ch-end">${button(B,'Refresh','refresh','sv-plain')}</div></div>`;
    const handle=host.querySelector('#ch-handle');
    if(handle)handle.onkeydown=e=>{
      if(e.key==='Enter'){e.preventDefault();host.querySelector('[data-v="request"]').click()}
    };
    const picker=host.querySelector('#ch-size');
    if(picker&&size)picker.value=size;
    const filter=host.querySelector('#ch-filter');
    if(filter)filter.oninput=()=>{
      const text=filter.value.trim().toLowerCase();
      for(const r of host.querySelectorAll('tbody tr'))r.hidden=!r.cells[0].textContent.toLowerCase().includes(text);
    };
    if(filter&&query){filter.value=query;filter.oninput()}
  }

  async function update(host,B,initial){
    const current=++serial,user=me?.id;
    try{
      const d=await api('community');
      if(host.isConnected&&current===serial&&me?.id===user&&(initial||idle(host))){
        draw(host,B,d);
        seen=inboxKey(d);
      }
    }catch(e){
      if(host.isConnected&&current===serial&&(initial||me?.id!==user))
        host.innerHTML=`<div class="sv-box"><p role="alert">${esc(e.message)}</p>${button(B,'Try again','refresh')}</div>`;
    }
  }
  function page(B){
    if(!me?.favorite)return `<div class="sv-box"><h2>Join the Clubhouse</h2><p>Invite coaches, watch public games and earn free season rewards.</p>${me?B('start','Choose starters','','sv-main'):B('login','Sign in','','sv-main')}</div>`;
    if(owner!==me.id){owner=me.id;panel='friends';statGroup='passing'}
    queueMicrotask(()=>{
      const host=document.getElementById('sv-community');
      if(!host)return;
      host.refresh=()=>update(host,B,false);
      host.signedOut=()=>{
        ++serial;
        host.showPanel=null;
        host.innerHTML=page(B);
      };
      update(host,B,true);
    });
    return '<div id="sv-community"><p role="status">Opening the Clubhouse…</p></div>';
  }
  async function click(v,redraw,join){
    const op=v.split(':')[0],arg=v.slice(op.length+1);
    const input=id=>document.getElementById('ch-'+id).value.trim();
    const host=document.getElementById('sv-community');
    if(owner!==me?.id)return redraw();
    if(op==='panel'&&Object.hasOwn(pages,arg)){
      panel=arg;
      if(!host?.showPanel)return redraw();
      ++serial;
      host.showPanel();
      if(['rooms','friends'].includes(panel))return host.refresh();
      return;
    }
    if(op==='stats'&&['passing','rushing','defense'].includes(arg)){
      statGroup=arg;
      return host?.showPanel?host.showPanel():redraw();
    }
    if(op==='refresh')return redraw();
    const play=opts=>join('party',{community:true,paid:false,code:'',...opts});
    if(op==='invite')return play({create:true,size:1,invite:arg});
    if(op==='public')return play({create:true,size:+input('size'),public:true});
    if(['home','away','watch'].includes(op))return play({code:arg,watch:op==='watch',side:op==='away'?1:0});
    const data={task:op};
    if(op==='request')data.name=input('handle');
    else if(op==='accept'||op==='remove')data.name=arg;
    else if(op==='claim'||op==='decline')data.code=arg;
    else if(op==='close'){
      if(!confirm('End this challenge for everyone now? Unclaimed coins will expire.'))return;
      data.id=+arg;
    }else if(op==='create'){
      Object.assign(data,{title:input('title'),metric:input('metric'),goal:+input('goal'),hours:+input('hours'),coins:+input('coins')});
    }else return;
    let result;
    try{result=await action('clubhouse',data)}
    finally{if(!me&&host?.isConnected)host.signedOut()}
    if(!host?.isConnected||owner!==me?.id)return;
    redraw();
    if(result.cards)reveal(result.cards);
    else toast(result.message);
  }

  // A small heartbeat outside matches. Friend requests and invites remain private.
  const inboxKey=d=>[me.id,d.requests,...d.invites.map(i=>i.code).sort()].join('/');
  const idle=host=>!host.contains(document.activeElement)&&!host.querySelector('#ch-handle')?.value;
  async function pulse(){
    if(typeof me==='undefined'||!me?.id||document.hidden||loading||busy||modal.open||sessionStorage.getItem('gfa-active'))return;
    const user=me.id,host=document.getElementById('sv-community');
    loading=true;
    try{
      if(host?.refresh&&['friends','rooms'].includes(panel)&&idle(host))return await host.refresh();
      const d=await api('presence');
      if(me?.id!==user)return;
      if(seen!==inboxKey(d)){
        if(d.invites.length)toast(d.invites[0].host+' invited you to play. Open Clubhouse → Friends.');
        else if(d.requests)toast('New friend request in Clubhouse → Friends.');
      }
      seen=inboxKey(d);
    }catch{
      if(!me&&host?.isConnected)host.signedOut?.();
    }finally{loading=false}
  }
  if(typeof window!=='undefined'&&typeof setInterval==='function'){
    setInterval(pulse,20000);
    document.addEventListener('visibilitychange',pulse);
  }
  return {page,click,cardStats};
})();
