'use strict';
let pickTab='games',week='',future='Bowl',slip=[],stake=25,props={},expanded='',propFilter='',american=true;
function clearSlip(){slip=[];stake=25}
const odds=v=>american?(v>=2?'+'+Math.round(100*(v-1)):'−'+Math.round(100/(v-1))):v.toFixed(2)+'×';
const locked=e=>S.stale||!(S.locks[e]>epoch());
const closing=e=>locked(e)?'Closed':'Closes '+dateTime(S.locks[e]);
const fixture=e=>L.board.find(g=>g.id===e);
function matchup(g){return g?team(g.home).name+' vs '+team(g.away).name:''}
function previewPicks(){
  const next=L.board.filter(g=>!locked(g.id)).slice(0,3);
  return `<div class="row"><h2>Pick’em</h2>${btn('pickTab','All picks →','games','text')}</div><p>Call the winner for free. Earn ${coins(15)} per correct pick.</p>
    ${next.map(g=>pickRow(g)).join('')||'No open games right now.'}`;
}
function pickRow(g){
  const current=me?.picks.find(k=>k.event===g.id)?.team;
  return `<div class="pickrow">${[g.home,g.away].map(k=>btn('winner',logo(k)+esc(team(k).name),g.id+'|'+k,k===current?'active':'',locked(g.id))).join('')}</div>`;
}
function legButton(l,label){
  const selected=slip.some(x=>x.id===l.id);
  return btn('leg',`<span>${esc(label)}</span><b>${odds(l.odds)}</b>`,l.id,selected?'leg active':'leg',locked(l.event));
}
function oddsCard(g){
  const shown=expanded===g.id;
  return `<article class="panel match"><div class="row"><small>WK ${g.week} &nbsp; · &nbsp; ${closing(g.id)}</small><span class="muted">Proj. ${g.projection.join(' / ')}</span></div>
    <div class="lines"><small>Matchup</small><small>Win</small><small>Spread</small><small>Total</small>
    ${g.markets.map(([win,spread,total],i)=>`<div class="tm">${logo(win.side)}<b>${esc(team(win.side).name)}</b></div>
        ${legButton(win,'ML')+legButton(spread,(spread.line>0?'+':'')+spread.line)+legButton(total,(i?'U ':'O ')+total.line)}`).join('')}</div>
    <div class="row">${btn('props',shown?'Hide player props −':'Player props +',g.id,'text')}${me?.admin?btn('manage','Set lock',g.id):''}</div>
    ${shown?playerProps(g):''}</article>`;
}
function playerProps(g){
  const all=props[g.id];if(!all)return '<p>Loading…</p>';
  const names=[...new Set(all.map(p=>p.pid))];
  return `<div class="props"><select id="propFilter" aria-label="Player">${opt('','All players')+names.map(id=>opt(id,L.cards['I:'+id]?.name||id,propFilter===id)).join('')}</select>
    ${all.filter(p=>!propFilter||p.pid===propFilter).map(p=>`<div class="prop"><div><b>${esc(L.cards['I:'+p.pid]?.name||p.pid)} · ${esc(p.stat)}</b>
      <small>${p.avg} in ${p.n} GP &nbsp; · &nbsp; Opp. ${p.adjustment>0?'+':''}${p.adjustment}%</small></div>
      ${legButton(p.choices[0],'O '+p.line)+legButton(p.choices[1],'U '+p.line)}</div>`).join('')||'<p>No qualified props for this matchup.</p>'}</div>`;
}
function futures(){
  const event='future:'+future;
  return `<section class="panel">${tabs('future',Object.fromEntries(Object.keys(L.futures).map(k=>[k,k==='Bowl'?'GFA Bowl':k])),future)}
    <div class="row"><small>${closing(event)} · Singles only</small>${me?.admin?btn('manage','Manage',event):''}</div>
    <div class="futures">${L.futures[future].map(l=>legButton(l,l.label.split(' · ')[0])).join('')}</div></section>`;
}
function picks(){
  const weeks=[...new Set(L.board.map(g=>g.week))];
  if(!week)week=L.board.find(g=>!locked(g.id))?.week||weeks[0];
  const games=L.board.filter(g=>g.week===+week);
  const history=pickTab==='history';
  return `<div class="row"><h1>GFA picks</h1><div class="actions">${btn('odds',american?'American':'Decimal')+btn('reloadBoard','Refresh')}</div></div>
    ${tabs('pickTab',{games:'Matchups',future:'Futures',free:'Pick’em',history:'My tickets'},pickTab)}
    ${S.stale?'<p class="warning">Picks paused while the league feed refreshes.</p>':''}
    <div class="pickLayout"><div>${history?tickets():pickTab==='future'?futures():`
      <div class="row"><select id="week" aria-label="Week">${weeks.map(n=>opt(n,'Week '+n+(L.board.some(g=>g.week===n&&!locked(g.id))?'':' · Closed'),n===+week)).join('')}</select>
      <small>${pickTab==='free'?'Free · 15 coins per win':'Play coins only'}</small></div>
      ${games.map(g=>pickTab==='free'?`<section class="panel match"><small>${closing(g.id)}</small>${pickRow(g)}</section>`:oddsCard(g)).join('')||'<p>No scheduled games remaining.</p>'}`}
      <details><summary>How lines and payouts work</summary><p>Matchups use regular-season points scored and allowed, strength of schedule and three league-average games of weight. Player props need at least two logged games. The opponent’s allowance relative to league average adjusts the player’s average by up to 32%.</p><p>Bowl prices simulate the remaining schedule and eight-team playoffs with randomized seed ties. Award prices use per-game production. These are estimates for play, independent of official award voting.</p>
      <p>Games close before the posted week or date unless the commissioner sets a time. All times use your device’s timezone. Single-game results settle on the official feed. Void legs drop out and all-void tickets refund. One result per game, or different players’ props. Futures are singles.</p></details></div>
      <div id="slip">${slipPanel()}</div></div>
      ${slip.length?btn('jumpSlip','View slip · '+slip.length,'','primary floatSlip'):''}`;
}
const multiplier=()=>slip.reduce((n,l)=>n*l.odds,1);
function slipPanel(){
  const cost=multiplier();
  return `<aside class="panel"><div class="row"><h2>${slip.length>1?'Parlay':'Pick slip'}</h2>${me?coins(me.balance):''}</div>
  ${slip.length?`${slip.map((l,i)=>`<div class="row ruled"><div><small>${esc(matchup(fixture(l.event))||'Season future')}</small><b>${esc(l.label)} · ${odds(l.odds)}</b></div>${btn('remove','×',i,'icon')}</div>`).join('')}
    <form id="postTicket"><label>Stake<input type="number" min="1" max="1000" required id="stake" value="${stake}"></label>
    <div class="row"><span>Return · ${cost.toFixed(2)}×</span><span id="return">${coins(Math.round(stake*cost))}</span></div>
    ${cost>300?'<p>Remove a leg to stay under 300×.</p>':''}<button class="primary full" ${cost>300||slip.some(l=>locked(l.event))?'disabled':''}>${me?'Place '+(slip.length>1?'parlay':'pick'):'Sign in to play'}</button></form>
    ${btn('clear','Clear slip','','text')}`:'<p>Select a price to start. Combine up to six selections for a parlay.</p>'}
    <small>Play only · Returns include your stake</small></aside>`;
}
function tickets(){
  if(!me)return btn('signin','Sign in to view your tickets','login','primary');
  return `<h2>Pick’em · ${me.picks.filter(p=>p.result==='won').length} wins</h2>
    <details><summary>${me.picks.length} picks</summary>${me.picks.map(p=>`<div class="row ruled"><span>W${p.week} · ${esc(team(p.team).name)}</span><b>${p.result}</b></div>`).join('')}</details>
    ${me.tickets.map(t=>`<article class="panel match"><div class="row"><small>${dateTime(t.ts)}</small><strong>${t.status.toUpperCase()}</strong></div>
      ${t.legs.map(l=>`<div class="ruled">${esc(l.label)} · ${odds(l.odds)} <small>${esc(l.result||'open')}</small></div>`).join('')}
      <div class="row"><b>Staked ${coins(t.stake)}</b><b>${t.status==='open'?'Potential':'Paid'} ${coins(t.status==='open'?Math.round(t.stake*t.price):t.paid)}</b></div></article>`).join('')||'<p>No tickets yet.</p>'}`;
}
function manage(event){
  const market=L.futures[event.slice(7)];
  dialog('Commissioner controls',`<h3>${esc(matchup(fixture(event))||event.slice(7))}</h3><p>${closing(event)} · Your local time. Set the lock before kickoff.</p>
    <form id="control" data-event="${esc(event)}"><input name="time" aria-label="Close at" type="datetime-local" required><button class="primary full">Set closing time</button></form>${btn('lock','Close now',event,'full')}
    ${market?`<form id="settle" data-event="${esc(event)}"><label>Official result<select required name="result">${opt('','Select winner')+market.map(l=>opt(l.side,l.label)).join('')+opt('void','Void and return stakes')}</select></label><button class="full">Review settlement</button></form>`:''}`);
}
async function picksSubmit(f,d){
  const event=f.dataset.event;
  if(f.id==='postTicket'){
    if(!me)return signIn('login');
    await action('ticket',{legs:slip.map(({id,line,odds})=>({id,line,odds})),stake});clearSlip();pickTab='history';render();toast('Ticket placed');
  }else if(f.id==='control')await action('control',{event,deadline:Math.floor(new Date(d.time).getTime()/1000)});
  else if(f.id==='settle')confirmBuy('control','Final settlement · '+f.elements.result.selectedOptions[0].textContent+'?',{event,result:d.result,confirm:event});
}
async function picksClick(a,v,b){
  if(a==='pickTab'){pickTab=v;if(route!=='picks')return go('picks')}
  else if(a==='reloadBoard'){L=await api('catalog');props={};expanded='';clearSlip();await refresh()}
  else if(a==='odds')american=!american;
  else if(a==='future')future=v;
  else if(a==='manage')return manage(v);
  else if(a==='lock')return action('control',{event:v,deadline:0});
  else if(a==='jumpSlip')return $('#slip').scrollIntoView({behavior:'smooth'});
  else if(a==='winner'){
    if(!me)return signIn();
    const [event,team]=v.split('|');await action('pick',{event,team});toast('Pick’em saved');return;
  }else if(a==='props'){
    propFilter='';
    if(!props[v])props[v]=(await api('event?id='+encodeURIComponent(v))).props;
    expanded=expanded===v?'':v;
  }else if(a==='leg'){
    if(slip.some(l=>l.id===v))slip=slip.filter(l=>l.id!==v);
    else{
      const event=v.split('|')[0];
      const leg=[...(fixture(event)?.markets.flat()||[]),...(props[event]||[]).flatMap(x=>x.choices),...(L.futures[event.slice(7)]||[])].find(l=>l.id===v);
      if(!leg||locked(event))throw Error('Closed. Refresh for current prices.');
      if(slip.length&&(slip[0].kind==='future'||leg.kind==='future'))throw Error('Futures are singles. Clear your slip first.');
      if(slip.some(l=>l.event===event&&(leg.kind!=='prop'||l.kind!=='prop'||leg.player===l.player)))throw Error('Use different games or different players’ props.');
      if(slip.length>=6)throw Error('Six legs maximum.');
      slip.push(leg);
    }
  }else if(a==='remove')slip.splice(+v,1);
  else if(a==='clear')clearSlip();
  else return;
  render();
}
document.addEventListener('change',e=>{
  if(e.target.id==='week'){week=e.target.value;expanded='';render()}
  if(e.target.id==='propFilter'){propFilter=e.target.value;render()}
});
document.addEventListener('input',e=>{
  if(e.target.id==='stake'){stake=Number(e.target.value)||0;$('#return').innerHTML=coins(Math.round(stake*multiplier()))}
});
