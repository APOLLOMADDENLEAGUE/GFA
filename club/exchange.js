'use strict';
const SevensExchange=(()=>{
  // Public handles identify coaches, never accounts or session tokens. Exact copies
  // shown on the confirmation screen are the only copies submitted to the server.
  let draft=null,teamId='',picks={},owner=null,transaction=null,marketKey='';
  const hidden=c=>c?.drop==='winter'&&!!S?.competitions?.winter?.sealed;
  const free=x=>!x.bound&&!x.listing&&!me.lineup.includes(x.id)&&L.cards[x.card]&&!hidden(L.cards[x.card]);
  const compact=({id,card})=>({id,card});
  const eligible=()=>me.inventory.filter(free).map(compact);
  const offers=()=>me?.trades||[];
  const incoming=()=>offers().filter(t=>t.status==='pending'&&t.to===me.handle).length;
  const label=()=>incoming()?`Trades (${incoming()})`:'Trades';
  const C=(verb,text,value='',classes='',disabled=false)=>btn('ex-'+verb,text,value,classes,disabled);
  const number=id=>`<span class="gx-copy">#${id}</span>`;
  const equipped=id=>Object.keys(me?.gear?.[id]||{}).length?' • Gear equipped':'';
  const edition=c=>esc(c.edition||(c.season==='I'?'Season I':'Archive '+c.season));
  function reset(){
    owner=me?.id;transaction=draft=null;teamId=marketKey='';picks={};
  }
  function guard(){if(owner!==me?.id)reset()}
  function name(x){
    const c=L.cards[x.card];
    return c?`<div class="gx-name">${logo(c.team)}<div><b>${esc(c.name)}</b><small>${edition(c)} ${number(x.id)}</small></div><strong>${c.ovr}</strong></div>`:'Unavailable card';
  }
  const sortCards=(a,b)=>L.cards[b.card].ovr-L.cards[a.card].ovr||L.cards[a.card].name.localeCompare(L.cards[b.card].name)||a.id-b.id;
  function picker(key){
    const give=key==='give',pool=(give?eligible():draft.partner.cards).slice().sort(sortCards),chosen=draft[key];
    const title=give?'You give':'You receive';
    return `<section class="gx-side ${key}"><div class="row"><h3>${title}</h3><b class="gx-count" id="gx-${key}">${chosen.length} / 5</b></div>
      <div class="gx-owner">${esc(give?me.handle:draft.partner.handle)} · ${pool.length} available</div>
      ${pool.length?`<input class="gx-filter" type="search" aria-label="Search ${title.toLowerCase()}" placeholder="Find a player, team or edition">
        <div class="gx-picker">${pool.map(x=>{
          const c=L.cards[x.card],active=chosen.some(v=>v.id===x.id);
          return `<button type="button" data-a="ex-choose" data-v="${key}.${x.id}" aria-pressed="${active}" data-search="${esc([c.name,c.edition,c.season,c.pos,team(c.team).name,x.id].join(' ').toLowerCase())}">${name(x)}<i aria-hidden="true">${active?'✓':'+'}</i></button>`;
        }).join('')}<p hidden>No matching cards.</p></div>`:'<p>No available bench cards.</p>'}
      <div class="gx-selected" id="gx-chosen-${key}">${chosen.map(x=>C('choose',esc(L.cards[x.card].name)+' ×',key+'.'+x.id)).join('')}</div>
      </section>`;
  }
  function compose(){
    return `<div class="row"><h2>Offer to ${esc(draft.partner.handle)}</h2>${C('reset','Back to inbox')}</div>
      <p>Pick 1–5 cards on each side. Select a card again to remove it.</p>
      <div class="gx-columns">${picker('give')}${picker('take')}</div>
      <div class="gx-dock"><span id="gx-summary">Select cards on both sides</span>${C('review','Review trade','', 'primary',true)}</div>`;
  }
  function updateSelection(){
    const {give,take}=draft;
    for(const key of ['give','take']){
      const list=draft[key];
      $('#gx-'+key).textContent=list.length+' / 5';
      $('#gx-chosen-'+key).innerHTML=list.map(x=>C('choose',esc(L.cards[x.card].name)+' ×',key+'.'+x.id)).join('');
      $('#gx-'+key).closest('section').querySelectorAll('.gx-picker button').forEach(b=>{
        const chosen=list.some(x=>b.dataset.v===key+'.'+x.id);
        b.setAttribute('aria-pressed',String(chosen));b.querySelector('i').textContent=chosen?'✓':'+';
      });
    }
    $('#gx-summary').textContent=`Give ${give.length} · Receive ${take.length}`;
    $('[data-a="ex-review"]').disabled=!give.length||!take.length;
  }
  function choose(value){
    const [key,id]=value.split('.'),list=draft[key],i=list.findIndex(x=>x.id===+id);
    if(i>=0)list.splice(i,1);
    else{
      if(list.length===5)return toast('Up to five cards on each side.');
      const x=(key==='give'?eligible():draft.partner.cards).find(a=>a.id===+id);
      if(!x)return toast('Refresh the trade to update available cards.');
      list.push(compact(x));
    }
    updateSelection();
  }
  function summary(t){
    const sent=t.from===me.handle,other=sent?t.to:t.from,open=t.status==='pending';
    return `<article class="gx-trade"><div class="row"><h3>${sent?'To':'From'} ${esc(other)}</h3><small>${open?'Expires '+dateTime(t.expires):esc(t.status)+' · '+dateTime(t.created)}</small></div>
      ${sides(sent?t.give:t.take,sent?t.take:t.give)}
      ${open?`<div class="actions">${sent?C('cancel','Withdraw offer',t.id):C('accept','Review trade',t.id,'primary')+C('decline','Decline',t.id)}</div>`:''}</article>`;
  }
  function sides(give,take){
    return `<div class="gx-columns"><div class="gx-side give"><h4>You give</h4>${give.map(name).join('')}</div>
      <div class="gx-side take"><h4>You receive</h4>${take.map(name).join('')}</div></div>`;
  }
  function inbox(){
    const pending=offers().filter(t=>t.status==='pending'),past=offers().filter(t=>t.status!=='pending');
    return `<div class="gx-banner"><div><small>SEVENS　/　CARD EXCHANGE</small><h2>Trade with a coach</h2>
      <p>Look up a GFA username to compare available bench cards. Starters, bound cards and auction listings stay protected.</p></div>
      <form id="gx-find"><label>GFA username<input name="handle" required maxlength="20" minlength="3" autocomplete="off" autocapitalize="none" placeholder="Enter exact username"></label><button class="primary">Find coach →</button></form></div>
      <div class="row"><h2>Open offers · ${pending.length}</h2>${C('refresh','Refresh')}</div>
      ${pending.map(summary).join('')||'<p class="gx-empty">No open offers. An offer lasts 24 hours. You can withdraw it until it’s accepted.</p>'}
      ${past.length?`<details class="gx-history"><summary>Recent trades and closed offers</summary>${past.map(summary).join('')}</details>`:''}
      <p>Use GFA cards only. No payments or outside deals. Equipping a card in your starting lineup, listing it, trading it or submitting it to a set closes its pending offers. Gear stays with its owner.</p>`;
  }
  async function lookup(handle){
    guard();
    const uid=me.id;
    const partner=await action('tradeLookup',{handle:handle.trim()});
    if(uid!==me?.id||route!=='squad'||tab!=='trades')return;
    if(offers().some(t=>t.to===partner.handle&&t.status==='pending'))return toast('Withdraw your open offer to this coach before sending another.');
    draft={partner,give:[],take:[]};render();
  }
  function review(t){
    const receive=!!t;
    const offer=receive?{id:t.id,give:t.give,take:t.take}:{handle:draft.partner.handle,give:draft.give.slice(),take:draft.take.slice()};
    const my=receive?offer.take:offer.give,their=receive?offer.give:offer.take;
    if(!my.length||!their.length)return;
    transaction={op:receive?'tradeAccept':'tradeOffer',data:offer};
    const target=receive?t.from:offer.handle;
    dialog((receive?'Accept trade from ':'Send offer to ')+target+'?',sides(my,their)+
      `<p>${receive?'Both transfers happen immediately and cannot be undone.':'Once the other coach accepts, this exchange is final. You can withdraw until then. Offers expire after 24 hours.'} Gear stays with its owner.</p>`+
      `<div class="actions">${C('confirm',receive?'Accept and exchange':'Send offer','','primary')}${btn('close','Go back')}</div>`,'wide');
  }
  function checklist(set){
    const done=!!me?.items.includes('set:I:'+set.id);
    const inputs=me?.favorite?eligible():[],rows=set.required.map(k=>{
      const options=inputs.filter(x=>x.card===k);
      const chosen=options.find(x=>x.id===picks[k])||options[0];
      const own=(me?.inventory||[]).filter(x=>x.card===k);
      const status=done?'Submitted':chosen?'Ready':own.some(x=>x.listing)?'Listed':own.some(x=>!x.bound)?'In lineup':own.length?'Bound':'Missing';
      return {k,options,chosen,status};
    });
    return {done,rows,count:done?rows.length:rows.filter(r=>r.chosen).length,total:rows.length};
  }
  const meter=({count,total,done})=>`<div class="gx-progress"><b>${done?'Completed':count+' / '+total+' ready'}</b><progress value="${count}" max="${total}" aria-label="Roster completion"></progress></div>`;
  function prize(set){
    const c=L.cards[set.reward];
    return `<div class="gx-prize" style="--club:${esc(team(set.team).color)}">
      <div><div class="gx-club">${logo(set.team)}<h3>${esc(team(set.team).name)}</h3></div>
      <p>Earn <b>${c.ovr} ${esc(c.name)}</b><br>${edition(c)}</p>
      ${meter(checklist(set))}${C('roster','View set →',set.id)}</div>${card(set.reward)}</div>`;
  }
  function sets(){
    const set=(L.sets||[]).find(x=>x.id===teamId);
    if(!set)return `<div class="row"><h2>Season I sets</h2>${C('refresh','Refresh')}</div>
      <p>Collect every player on a December 16 roster, including subs. Turn in one tradable Season I base card per player to earn the featured card. Each set can be completed once per account.</p>
      <div class="gx-sets">${(L.sets||[]).map(prize).join('')}</div>`;
    const state=checklist(set),reward=L.cards[set.reward];
    return `<div class="row">${C('roster','← All sets')}${C('refresh','Refresh')}</div>
      <div class="gx-showcase" style="--club:${esc(team(set.team).color)}"><div><div class="gx-club">${logo(set.team)}<h2>${esc(team(set.team).name)}</h2></div>
      <p>Season I　/　${state.total} cards</p><h3>${reward.ovr} ${esc(reward.name)} · ${edition(reward)}</h3>${meter(state)}
      ${state.done?'<p>Reward claimed. You keep the completion badge if you trade your reward.</p>':`<p>Only unbound bench copies count. Cards listed at auction are unavailable. You permanently give up the selected copies when you confirm.</p>
      <div class="actions">${!me?.favorite?btn('start','Get starters','','primary'):C('submit','Review turn-in',set.id,'primary',state.count!==state.total)}
      ${btn('go','Trades','trades')}${btn('go','Packs','shopPacks')}</div>`}</div>${card(set.reward)}</div>
      <div class="gx-list">${state.rows.map(({k,options,chosen,status})=>{
        const copy=chosen&&!state.done?(options.length>1?`<select aria-label="Choose copy of ${esc(L.cards[k].name)}" data-copy="${esc(k)}">${options.map(x=>opt(x.id,'#'+x.id+equipped(x.id),chosen.id===x.id)).join('')}</select>`:`<small>#${chosen.id}${equipped(chosen.id)}</small>`):'';
        const listings=S.market.filter(x=>x.card===k&&x.seller!==me?.id).length;
        return `<div class="gx-slot${chosen||state.done?' gx-ready':''}">${card(k)}
        <b>${status}</b>${copy}${!state.done&&!chosen&&listings?C('market','Auctions ('+listings+')',k):''}</div>`;
      }).join('')}</div>`;
  }
  function turnIn(id){
    const set=L.sets.find(x=>x.id===id);
    if(!set)return;
    const {rows,count,total,done}=checklist(set);
    if(done||count!==total)return toast('Complete this roster with tradable bench cards first.');
    const copies=rows.map(r=>r.chosen);
    transaction={op:'redeemSet',data:{id,assets:copies.map(x=>x.id)}};
    dialog('Complete '+team(id).name+'?',`<div class="gx-review"><div inert>${card(set.reward)}<b>Your reward</b></div><div><h3>${total} cards will be removed</h3>
        <p>These copies leave your collection permanently. Pending trades for them close. Your gear stays with you.</p>
        <ol>${copies.map(x=>`<li>${esc(L.cards[x.card].name)} ${number(x.id)}${equipped(x.id)}</li>`).join('')}</ol></div></div>
        <div class="actions">${C('confirm','Turn in '+total+' cards','','primary')}${btn('close','Keep my cards')}</div>`,'wide');
  }
  async function confirmDeal(){
    if(busy||!transaction||!modal.open)return;
    const {op,data}=transaction;
    const result=await action(op,data);
    transaction=null;draft=null;picks={};
    render();
    if(op==='redeemSet')return dialog('Set complete',`<div class="gx-winner">${card(result.cards[0],'asset',result.asset)}</div><p>Your reward is on the bench.</p>${btn('go','View my team','squad','primary')}`);
    toast(op==='tradeOffer'?'Offer sent. It expires in 24 hours.':'Trade complete. Your new cards are on the bench.');
  }
  async function click(verb,v){
    guard();if(busy)return;
    switch(verb){
      case 'refresh':await refresh();render();return toast('Updated');
      case 'market':go('market');marketKey=v;render();return;
      case 'all':marketKey='';return render();
      case 'roster':teamId=v;picks={};render();window.scrollTo(0,0);return;
      case 'submit':return turnIn(v);
      case 'start':go('trades');if(me?.favorite)return lookup(v);return;
      case 'reset':draft=null;return render();
      case 'choose':return choose(v);
      case 'review':return review();
      case 'accept':{
        const offer=offers().find(t=>t.id===+v&&t.to===me.handle&&t.status==='pending');
        if(!offer)return toast('That offer is no longer available.');
        return review(offer);
      }
      case 'cancel':case 'decline':
        await action(verb==='cancel'?'tradeCancel':'tradeDecline',{id:+v});
        return toast(verb==='cancel'?'Offer withdrawn':'Trade declined');
      case 'confirm':return confirmDeal();
    }
  }
  function page(section){
    guard();
    if(section==='sets')return sets();
    return draft?compose():inbox();
  }
  function input(el){
    if(!el.classList.contains('gx-filter'))return;
    const filter=el.value.trim().toLowerCase(),picker=el.nextElementSibling;
    let any=false;
    for(const b of picker.querySelectorAll('button')){
      b.hidden=!b.dataset.search.includes(filter);any||=!b.hidden;
    }
    picker.querySelector('p').hidden=any;
  }
  function copy(el){
    if(!el.dataset.copy)return;
    picks[el.dataset.copy]=+el.value;
  }
  return {reset,page,hidden,label,click,lookup,input,copy,market:()=>marketKey};
})();
