'use strict';
const SevensExchange=(()=>{
  // Public handles identify coaches, never accounts or session tokens. Exact copies
  // shown on the confirmation screen are the only copies submitted to the server.
  let draft=null,teamId='',picks={},owner=null,transaction=null,marketKey='';
  const hidden=c=>c?.drop==='winter'&&!!S?.competitions?.winter?.sealed;
  const free=x=>!x.bound&&!x.locked&&!x.listing&&!me.lineup.includes(x.id)&&L.cards[x.card]&&!hidden(L.cards[x.card]);
  const compact=({id,card})=>({id,card});
  const eligible=()=>me.inventory.filter(free).map(compact);
  const offers=()=>me?.trades||[];
  const incoming=()=>offers().filter(t=>t.status==='pending'&&t.to===me.handle).length;
  const label=()=>(incoming()?`Trades (${incoming()})`:'Trades')+(noticeCount()?' ★'+noticeCount():'');
  const C=(verb,text,value='',classes='',disabled=false)=>btn('ex-'+verb,text,value,classes,disabled);
  const number=id=>`<span class="gx-copy">#${id}</span>`;
  const equipped=id=>Object.keys(me?.gear?.[id]||{}).length?' • Gear equipped':'';
  const edition=c=>esc(c.edition||(c.season==='I'?'Season I':'Archive '+c.season));
  function reset(){
    owner=me?.id;transaction=draft=board=null;view='offers';teamId=marketKey='';picks={};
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
    return `<div class="row"><h2>${draft.counter?'Counteroffer to':'Offer to'} ${esc(draft.partner.handle)}</h2>${C('reset','Back to inbox')}</div>
      <p>${draft.counter?'Sending this replaces the original offer. ':''}Pick 1–5 cards on each side. Select a card again to remove it.</p>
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
    return `<article class="gx-trade"><div class="row"><h3>${t.counterTo?'Counteroffer · ':''}${sent?'To':'From'} ${esc(other)}</h3><small>${open?'Expires '+dateTime(t.expires):esc(t.status)+' · '+dateTime(t.created)}</small></div>
      ${sides(sent?t.give:t.take,sent?t.take:t.give)}
      ${open?`<div class="actions">${sent?C('cancel','Withdraw offer',t.id):C('accept','Review trade',t.id,'primary')+C('counter','Counter',t.id)+C('decline','Decline',t.id)}</div>`:''}</article>`;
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
  async function lookup(handle,counter=null,post=null){
    guard();
    const uid=me.id;
    const partner=await action('tradeLookup',{handle:handle.trim()});
    if(uid!==me?.id||route!=='squad'||tab!=='trades')return;
    if(offers().some(t=>t.to===partner.handle&&t.status==='pending'))return toast('Withdraw your open offer to this coach before sending another.');
    const current=counter&&offers().find(t=>t.id===counter.id&&t.status==='pending'&&t.to===me.handle);
    if(counter&&!current)return toast('This offer has closed. Refresh to check your inbox.');
    const wanted=post&&partner.cards.find(x=>x.id===post.id&&x.card===post.card);
    if(post&&!wanted)return toast('This copy is no longer available.');
    draft={partner,give:current?.take.slice()||[],take:current?.give.slice()||(wanted?[compact(wanted)]:[]),counter:current?.id};
    render();updateSelection();window.scrollTo(0,0);
  }
  function review(t){
    const receive=!!t;
    const offer=receive?{id:t.id,give:t.give,take:t.take}:{handle:draft.partner.handle,give:draft.give.slice(),take:draft.take.slice()};
    const my=receive?offer.take:offer.give,their=receive?offer.give:offer.take;
    if(!my.length||!their.length)return;
    const counter=!receive&&draft.counter;
    if(counter)offer.id=counter;
    transaction={op:receive?'tradeAccept':counter?'tradeCounter':'tradeOffer',data:offer};
    const target=receive?t.from:offer.handle;
    dialog((receive?'Accept trade from ':counter?'Send counteroffer to ':'Send offer to ')+target+'?',sides(my,their)+
      `<p>${receive?'Both transfers happen immediately and cannot be undone.':'Once the other coach accepts, this exchange is final. You can withdraw until then. Offers expire after 24 hours.'} Gear stays with its owner.</p>`+
      `<div class="actions">${C('confirm',receive?'Accept and exchange':counter?'Send counteroffer':'Send offer','','primary')}${btn('close','Go back')}</div>`,'wide');
  }
  function checklist(set){
    const done=!!me?.items.includes('set:I:'+set.id);
    const inputs=me?.favorite?eligible():[],rows=set.required.map(k=>{
      const options=inputs.filter(x=>x.card===k);
      const chosen=options.find(x=>x.id===picks[k])||options[0];
      const own=(me?.inventory||[]).filter(x=>x.card===k);
      const status=done?'Submitted':chosen?'Ready':own.some(x=>x.listing)?'Listed':own.some(x=>x.locked)?'Locked':own.some(x=>!x.bound)?'In lineup':own.length?'Bound':'Missing';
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
    if(!set)return `${master()}${packExchanges()}<div class="row"><h2>Season I sets</h2>${C('refresh','Refresh')}</div>
      <p>Collect every player on a December 16 roster, including subs. Turn in one tradable Season I base card per player to earn the featured card. Each set can be completed once per account.</p>
      <div class="gx-sets">${(L.sets||[]).map(prize).join('')}</div>`;
    const state=checklist(set),reward=L.cards[set.reward];
    return `<div class="row">${C('roster','← All sets')}${C('refresh','Refresh')}</div>
      <div class="gx-showcase" style="--club:${esc(team(set.team).color)}"><div><div class="gx-club">${logo(set.team)}<h2>${esc(team(set.team).name)}</h2></div>
      <p>Season I　/　${state.total} cards</p><h3>${reward.ovr} ${esc(reward.name)} · ${edition(reward)}</h3>${meter(state)}
      ${state.done?'<p>Reward claimed. You keep the completion badge if you trade your reward.</p>':`<p>Only unlocked, unbound bench copies count. Cards listed at auction are unavailable. You permanently give up the selected copies when you confirm.</p>
      <div class="actions">${!me?.favorite?btn('start','Get starters','','primary'):C('submit','Review turn-in',set.id,'primary',state.count!==state.total)}
      ${btn('go','Trades','trades')}${btn('go','Packs','shopPacks')}</div>`}</div>${card(set.reward)}</div>
      <div class="gx-list">${state.rows.map(({k,options,chosen,status})=>{
        const copy=chosen&&!state.done?(options.length>1?`<select aria-label="Choose copy of ${esc(L.cards[k].name)}" data-copy="${esc(k)}">${options.map(x=>opt(x.id,'#'+x.id+equipped(x.id),chosen.id===x.id)).join('')}</select>`:`<small>#${chosen.id}${equipped(chosen.id)}</small>`):'';
        const listings=S.market.filter(x=>x.card===k&&x.seller!==me?.id).length;
        return `<div class="gx-slot${chosen||state.done?' gx-ready':''}">${card(k)}
        <b>${status}</b>${copy}${!state.done&&!chosen&&me?watchButton(k):''}${!state.done&&!chosen&&listings?C('market','Auctions ('+listings+')',k):''}</div>`;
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
    transaction=null;draft=null;picks={};view='offers';
    render();
    if(op==='redeemSet')return dialog('Set complete',`<div class="gx-winner">${card(result.cards[0],'asset',result.asset)}</div><p>Your reward is on the bench.</p>${btn('go','View my team','squad','primary')}`);
    if(op==='recycle'){
      reveal(result.cards);
      if(typeof SevensIdentity!=='undefined'&&!modal.querySelector('.id-arrival'))SevensIdentity.reveal(result.cards);
      return;
    }
    toast(op==='tradeCounter'?'Counteroffer sent. The original offer is closed.':op==='tradeOffer'?'Offer sent. It expires in 24 hours.':'Trade complete. Your new cards are on the bench.');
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
      case 'reset':draft=null;view='offers';return render();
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
      default:return exchangeClick(verb,v);
    }
  }
  function page(section){
    guard();
    if(section==='sets')return sets();
    return draft?compose():exchangeNav()+(view==='board'?tradeBoard():view==='wishes'?wishlist():inbox());
  }
  function input(el){
    if(el.id==='gx-query'||!el.classList.contains('gx-filter'))return;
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
  let view='offers',board=null;
  const wishes=()=>me?.wishlist||[];
  const watched=k=>wishes().find(w=>w.card===k);
  const noticeCount=()=>wishes().reduce((a,w)=>a+w.alerts,0);
  const alerts=()=>noticeCount()?C('alerts','★ '+noticeCount()+' new','','gx-notice'):'';
  const byId=id=>me.inventory.find(a=>a.id===+id);
  const liveFor=k=>S.market.filter(x=>x.card===k&&x.seller!==me?.id);
  const ownedPosts=()=>me?.tradePosts||[];
  const onBoard=id=>ownedPosts().find(p=>p.id===id);
  const title=k=>L.cards[k]?esc(L.cards[k].name)+' · '+edition(L.cards[k])+' · '+L.cards[k].ovr+' OVR':'Edition unavailable';
  const watchButton=k=>C('wish',watched(k)?'★ Remove wish':'☆ Add to wishlist',k);
  const historyButton=(k,id='')=>C('history','Card history',id+'|'+k);
  function tools(k,a){
    if(!me||!L.cards[k]||hidden(L.cards[k]))return '';
    return `<div class="actions gx-tools">${historyButton(k,a?.id)}${watchButton(k)}
      ${a&&!a.bound&&!a.listing?C('lock',a.locked?'Unlock this copy':'Lock this copy',a.id):''}
      ${a&&free(a)?onBoard(a.id)?C('unpost','Remove from block',a.id):C('post','Add to trade block',a.id):''}</div>`;
  }
  function exchangeNav(){
    return `<div class="gx-nav" aria-label="Trading tools">${[['offers','Offers'],['board','Trade block'],['wishes','Wishlist'+(noticeCount()?' ('+noticeCount()+')':'')]].map(([k,t])=>C('view',t,k,k===view?'active':'')).join('')}</div>`;
  }
  async function showHistory(v){
    const bar=v.indexOf('|'),asset=+v.slice(0,bar),key=v.slice(bar+1),handle=me.handle;
    const result=await action('cardHistory',{card:key,asset:asset||null});
    if(me?.handle!==handle)return;
    const price=n=>n==null?'—':coins(n);
    dialog('Card history',`<div class="gx-record"><div>${card(key)}</div><section>
      <h3>${title(key)}</h3><small>All copies of this edition</small>
      <dl>${[['In circulation',fmt(result.copies)],['Auction sales',fmt(result.sales)],['Highest sale',price(result.highest)],['Average sale',price(result.average)]].map(([k,val])=>`<div><dt>${k}</dt><dd>${val}</dd></div>`).join('')}</dl>
      ${asset?`<h3>Previous owners · #${asset}</h3>${result.owners.length?`<ul>${result.owners.map(x=>`<li>${esc(x.handle)}${x.transfers>1?' ×'+x.transfers:''}</li>`).join('')}</ul>`:'<p>No previous owners recorded.</p>'}`:'<p>Open an individual copy from your lineup or the trade block to see its previous owners.</p>'}
      <div class="actions">${watchButton(key)}${C('market','Auctions ('+liveFor(key).length+')',key)}</div></section></div>`,'wide');
  }
  function wishlist(){
    const list=wishes().filter(w=>L.cards[w.card]&&!hidden(L.cards[w.card]));
    return `<section class="gx-trade"><div class="row"><h2>Wishlist · ${list.length} / 64</h2>
      <div class="actions">${btn('go','Browse cards','collection')}${C('refresh','Refresh')}</div></div>
      <p>Tap a card to add it. Your star count updates when the Club refreshes, even if the auction has closed.</p>
      ${list.map(({card:k,alerts})=>{
        const offers=liveFor(k),best=Math.min(...offers.map(x=>x.buyout));
        return `<div class="gx-watch"><div><b>${title(k)}</b><p>${alerts?`<strong>${alerts} new listing${alerts===1?'':'s'}</strong> · `:''}
          ${offers.length?offers.length+' live · Buy now from '+coins(best):'No live auctions'}</p></div>
          <div class="actions">${offers.length?C('market','View auctions',k,'primary'):''}
          ${alerts?C('read','Mark seen',k):''}${historyButton(k)}${C('wish','Remove',k)}</div></div>`;
      }).join('')||'<p class="gx-empty">Save an edition from the card library or a collection checklist to get started.</p>'}</section>`;
  }
  async function openBoard(offset=0){
    const handle=me.handle;
    const data=await action('tradeBoard',{offset});
    if(handle!==me?.handle||route!=='squad'||tab!=='trades')return;
    board=data;view='board';draft=null;render();window.scrollTo(0,0);
  }
  function blockPost(p,mine=false){
    const matching=!!p.wanted&&me.inventory.some(x=>x.card===p.wanted&&free(x));
    return `<article class="gx-trade gx-post"><div class="row"><h3>${mine?'Your post':esc(p.handle)}</h3>
      <small>Until ${dateTime(p.posted+259200)}</small></div>
      ${name(p)}<p><b>Wants</b>　${p.wanted?title(p.wanted):'Open to offers'}${!mine&&matching?' <strong>On your bench</strong>':''}</p>
      <div class="actions">${mine?C('post','Edit',p.id)+C('unpost','Remove',p.id):C('offer','Make offer',p.id,'primary')}${historyButton(p.card,p.id)}</div></article>`;
  }
  function tradeBoard(){
    const posts=(board?.posts||[]).filter(x=>L.cards[x.card]&&!hidden(L.cards[x.card]));
    return `<section><div class="row"><h2>Trade block</h2><div class="actions">${C('post','Post a card','','primary')}${C('board','Refresh',0)}</div></div>
      <p>Show up to eight bench cards for 72 hours. You still review every offer.</p>
      ${ownedPosts().length?`<h3>Your cards · ${ownedPosts().length} / 8</h3><div class="gx-columns">${ownedPosts().map(p=>blockPost(p,true)).join('')}</div>`:''}
      <h3>From other coaches</h3><div class="gx-columns">${posts.map(p=>blockPost(p)).join('')||'<p class="gx-empty">No new cards on the block.</p>'}</div>
      <div class="actions">${board?.offset?C('board','← Previous',board.offset-32):''}${board?.more?C('board','More posts →',board.offset+32):''}</div></section>`;
  }
  function postForm(id){
    const cards=eligible().sort(sortCards);
    if(!cards.length)return toast('Move an unlocked, tradable card to your bench first.');
    const selected=cards.find(x=>x.id===+id)||cards[0],wanted=onBoard(selected.id)?.wanted;
    const options=Object.values(L.cards).filter(c=>!hidden(c)).sort((a,b)=>a.name.localeCompare(b.name)||b.ovr-a.ovr);
    const desc=c=>[c.name,c.ovr+' OVR',c.edition||'Season '+c.season,team(c.team).name].join(' · ');
    dialog('Post to trade block',`<div class="gx-post-form">
      <label>Your card<select id="gx-post-card">${cards.map(x=>opt(x.id,desc(L.cards[x.card])+' #'+x.id,x.id===selected.id)).join('')}</select></label>
      <label>Find a card you want<input type="search" class="gx-filter" id="gx-query" placeholder="Player, team or edition"></label>
      <label>Requested edition<select id="gx-wanted"></select></label>
      <p>Other coaches will see your username, this copy and your request for 72 hours. Posting replaces any previous post for this copy.</p>
      <div class="actions">${C('publish','Post card','','primary')}${btn('close','Cancel')}</div></div>`);
    const load=search=>{
      const match=options.filter(c=>desc(c).toLowerCase().includes(search));
      $('#gx-wanted').innerHTML=opt('','Open to offers',!wanted)+match.map(c=>opt(c.id,desc(c),wanted===c.id)).join('');
      if(search&&match.length)$('#gx-wanted').selectedIndex=1;
    };
    load('');$('#gx-query').oninput=e=>load(e.target.value.trim().toLowerCase());
  }
  function master(){
    const count=(L.sets||[]).filter(s=>me?.items.includes('set:I:'+s.id)).length;
    const done=me?.items.includes('set:master:I');
    return `<div class="gx-master"><div><small>Season I · ${count} of 16</small><h2>Master Collection</h2>
      <p>Finish all 16 team sets to earn 99 OVR BonillaX, 5,000 coins and the Master Collector nameplate. Keep your set rewards.</p>
      ${meter({count,total:16,done})}${done?'<strong>Master reward claimed</strong>':C('master','Claim master rewards','','primary',count!==16)}</div>
      ${L.cards['legend:yac']?card('legend:yac'):''}</div>`;
  }
  function duplicates(){
    const all=new Map(),freeCount=new Map();
    for(const a of me.inventory)if(!a.listing)all.set(a.card,(all.get(a.card)||0)+1);
    const copies=eligible().filter(x=>all.get(x.card)>1).sort(sortCards);
    for(const x of copies)freeCount.set(x.card,(freeCount.get(x.card)||0)+1);
    const available=[...freeCount].reduce((n,[k,v])=>n+Math.min(v,all.get(k)-1),0);
    return {all,copies,available};
  }
  function packExchanges(){
    if(!me?.favorite||!me.recycleCosts)return '';
    const {available}=duplicates();
    return `<section class="gx-trade"><div class="row"><h3>Duplicate exchange</h3><b>${available} spare</b></div>
      <p>Trade duplicate bench cards for a pack. One unlisted copy of every edition stays in your collection.</p>
      <div class="gx-packs">${Object.entries(me.recycleCosts).map(([tier,cost])=>C('recycle',`<b>${esc(L.packs[tier].name)}</b> ${cost} duplicates`,tier,'',available<cost)).join('')}</div></section>`;
  }
  function recycle(tier){
    const {all,copies,available}=duplicates(),need=me.recycleCosts[tier];
    if(!need||available<need)return toast('Refresh to check available duplicates.');
    dialog(L.packs[tier].name+' pack',`<p>Choose ${need} extra copies. Locked cards, starters and auction listings are excluded.</p>
      <div class="gx-recycle">${copies.map(x=>`<label><input type="checkbox" value="${x.id}">${name(x)}<small>${equipped(x.id)}</small></label>`).join('')}</div>
      <div class="gx-dock"><strong id="gx-spares">0 / ${need}</strong>${C('pack-review','Review copies',tier,'primary',true)}</div>`,'wide');
    const boxes=[...modal.querySelectorAll('.gx-recycle input')];
    const update=()=>{
      const picked=boxes.filter(x=>x.checked),counts=new Map();
      for(const input of picked){
        const k=byId(input.value).card;
        counts.set(k,(counts.get(k)||0)+1);
      }
      for(const input of boxes){
        const k=byId(input.value).card;
        input.disabled=!input.checked&&(picked.length>=need||(counts.get(k)||0)>=all.get(k)-1);
      }
      $('#gx-spares').textContent=picked.length+' / '+need;
      $('[data-a="ex-pack-review"]').disabled=picked.length!==need;
    };
    for(const input of boxes)input.onchange=update;
  }
  function reviewRecycle(tier){
    const assets=[...modal.querySelectorAll('.gx-recycle input:checked')].map(el=>+el.value);
    if(assets.length!==me.recycleCosts[tier])return;
    transaction={op:'recycle',data:{assets,tier}};
    dialog('Confirm '+L.packs[tier].name+' exchange',`<p>You permanently give up these ${assets.length} copies for one pack. Any pending offers for them close. Your equipment stays with you.</p>
      <div class="gx-recycle">${assets.map(id=>name(byId(id))).join('')}</div>
      <div class="actions">${C('confirm','Exchange and open pack','','primary')}${btn('close','Keep copies')}</div>`);
  }
  async function exchangeClick(verb,v){
    switch(verb){
      case 'view':
        if(v==='board')return openBoard();
        view=v;draft=null;render();return;
      case 'board':return openBoard(+v);
      case 'alerts':
        if(me?.favorite){
          go('trades');view='wishes';render();
        }else dialog('Wishlist',wishlist(),'wide');
        return;
      case 'read':{
        const current=watched(v);
        if(current?.latest)await action('wishRead',{card:v,latest:current.latest});
        if(!me?.favorite)dialog('Wishlist',wishlist(),'wide');
        return;
      }
      case 'wish':{
        const add=!watched(v);
        await action('wish',{card:v,add});
        return toast(add?'Saved. New auction alerts appear when you refresh.':'Removed from wishlist');
      }
      case 'history':return showHistory(v);
      case 'post':return postForm(v);
      case 'publish':{
        const asset=+$('#gx-post-card').value,wanted=$('#gx-wanted').value||null;
        await action('tradePost',{asset,wanted});
        return toast('Posted for 72 hours. Manage your post in Trades → Trade block.');
      }
      case 'unpost':
        await action('tradeUnpost',{asset:+v});return toast('Removed from the trade block.');
      case 'lock':{
        const a=byId(v);
        if(!a)return toast('Card unavailable');
        if(a.locked){
          await action('cardLock',{asset:a.id,locked:false});
          return toast('Copy unlocked.');
        }
        if(onBoard(a.id)||offers().some(t=>t.status==='pending'&&t.give.concat(t.take).some(x=>x.id===a.id))){
          return dialog('Protect this card?',name(a)+'<p>Locking closes its open trade offers and removes it from the trade block. You can still use it in your lineup.</p>'+
            C('protect','Lock and close offers',a.id,'primary')+btn('close','Cancel'));
        }
        return exchangeClick('protect',v);
      }
      case 'protect':
        await action('cardLock',{asset:+v,locked:true});
        return toast('Locked against sales, trades and collection exchanges.');
      case 'offer':{
        const post=board?.posts.find(x=>x.id===+v);
        if(!post)return toast('Check the latest posts.');
        return lookup(post.handle,null,post);
      }
      case 'counter':{
        const offer=offers().find(t=>t.id===+v&&t.status==='pending'&&t.to===me.handle);
        if(!offer)return toast('Refresh to check this offer.');
        return lookup(offer.from,offer);
      }
      case 'recycle':return recycle(v);
      case 'pack-review':return reviewRecycle(v);
      case 'master':{
        const r=await action('claimMaster');
        dialog('Master Collection complete',`<div class="gx-winner">${card(r.cards[0],'asset',r.asset)}</div>
          <p>${coins(r.coins)} and the Master Collector nameplate are yours.</p>${btn('go','View my team','squad','primary')}`);
        return;
      }
    }
  }
  return {tools,alerts,reset,page,hidden,label,click,lookup,input,copy,market:()=>marketKey};
})();
