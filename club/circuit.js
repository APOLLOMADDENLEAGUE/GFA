'use strict';
// The Arena owns the queues and decides every matchup. All picks, brackets,
// streaks, receipts and entry limits are returned with the signed-in Club state.
const SevensCircuit=(()=>{
  const labels={weekend:'Weekend League',hill:'King of the Hill',cup:'Tournaments',draft:'Draft Champions',cap:'Salary Cap',wager:'Wager matches'};
  const positions=['QB','WR','WR','WR','OL','OL','OL'];
  let tab='weekend',timer,picks=[],owner;
  const button=(B,label,v,cls='')=>B('circuit',label,v,cls);
  const play=(B,label,v)=>button(B,label,v,'sv-main');
  const panel=(title,html)=>`<section class="sv-box"><h2>${title}</h2>${html}</section>`;
  const clock=n=>new Date(n*1000).toLocaleTimeString([],{hour:'numeric',minute:'2-digit',second:'2-digit'});
  const banner=(k,title,eyebrow,body,cta='')=>`<section class="sv-contender ct-${k}"><div>
    <small>${eyebrow}</small><h2>${title}</h2>${body}${cta?'<div class="sv-row">'+cta+'</div>':''}</div></section>`;
  function leaders(title,rows){
    return panel(title,rows.map((r,i)=>`<div class="sv-level ${r.handle===me.handle?'sv-earned':''}"><small>#${i+1}</small><b>${esc(r.handle)}</b>
      <span>${r.best!=null?r.best+' straight':r.wins+' W · '+r.games+' GP'}</span></div>`).join('')||'<p>No results yet. Win a game to lead the board.</p>');
  }
  function weekend(B,c){
    const w=c.weekend,open=w.active&&w.games<w.limit;
    return banner('weekend',labels.weekend,w.active?'FRI – SUN　/　EASTERN':'NEXT KICKOFF　/　'+esc(w.opens)+' ET',
      `<strong>${w.wins} wins　·　${w.games} / ${w.limit} games</strong>
       <progress aria-label="Weekend games played" value="${w.games}" max="${w.limit}"></progress>
       <p>${open?'Bring your starting seven. Earn each tier as soon as you reach it.':w.active?'All entries played. The next weekend starts Friday.':'Play up to 15 games from Friday through Sunday, Eastern time. Review last weekend’s results below.'}</p>`,
       open?play(B,'Play game '+(w.games+1)+' →','play:weekend'):'')+
      `<div class="sv-pair">${panel('Win rewards',w.tiers.map(([n,title,prize])=>`<div class="sv-level ${w.wins>=n?'sv-earned':''}">
        <b>${w.wins>=n?'✓ ':''}${esc(title)}</b><span>${n} wins</span>${coins(prize)}</div>`).join('')+
        '<p>Each reward stacks. Earn a trophy at 15 wins. Draws and forfeits count as games. Play the same coach up to '+w.pairLimit+' times per weekend.</p>')}
        ${leaders('Weekend top 10',w.board)}</div>`;
  }
  function hill(B,c){
    const h=c.hill,mine=h.holder===me.id,b=h.battle;
    const live=b?`<strong>${esc(b.names[0])}　${b.scores[0]} – ${b.scores[1]}　${esc(b.names[1])}</strong>`:
      h.holder?`<strong>${esc(h.handle)}　·　${h.streak} straight</strong><p>${h.queued?'The champion is waiting for a challenger.':'Reserved until '+clock(h.until)+' local time.'}</p>`:'<strong>Open crown</strong>';
    return banner('hill',labels.hill,b?'LIVE　/　ON THE FIELD':'WINNER STAYS　/　1V1',live,
      play(B,mine?'Defend the crown →':'Join the line →','play:hill'))+
      `<div class="sv-pair">${panel('One field',`<p>Challengers play in arrival order. The winner gets two minutes to return and defend against the next coach.</p>
         <p>If the winner steps away, the next two challengers play for the crown. Win five straight to earn a trophy.</p>`)}
         ${leaders('Best streaks',h.board)}</div>`;
  }
  function draft(B,c){
    const r=c.draft,done=r?.outcome,n=r?.picks.length||0;
    const header=banner('draft',labels.draft,done?esc(done).toUpperCase():r?'DRAFT　/　'+n+' OF 7':'LOAN SQUAD　/　1V1',
      (r?`<strong>${r.wins} / 3 wins</strong>`:'')+
      '<p>Pick one player from each trio. Win three straight with your seven to earn the trophy. One loss ends the run. Loan picks stay out of your collection.</p>',
      !r||done?play(B,done?'Draft again':'Start draft →','draft'):n===7?play(B,'Play game '+(r.wins+1)+' →','play:draft'):'');
    if(!r)return header;
    const offers=r.offers.length?panel('Pick '+(n+1)+'　/　'+positions[n],
      '<div class="ct-picks">'+r.offers.map(id=>`<div>${card(id)}${play(B,'Pick '+esc(L.cards[id]?.name||'player'),'pick:'+id)}</div>`).join('')+'</div>'):'';
    return header+offers+panel('Your seven',`<div class="ct-line">${positions.map((p,i)=>{
      const a=L.cards[r.picks[i]];
      return `<div class="${i===n?'next':''}"><small>${p}</small><b>${a?esc(a.name):'—'}</b>${a?a.ovr:''}</div>`;
    }).join('')}</div>`);
  }
  function cap(B,c){
    const assets=me.inventory.filter(a=>!a.listing&&L.cards[a.card]);
    const byId=new Map(assets.map(a=>[a.id,L.cards[a.card]]));
    if(owner!==me.id||picks.length!==7||picks.some(id=>!byId.has(id))){owner=me.id;picks=[...me.lineup]}
    const cards=picks.map(id=>byId.get(id));
    const total=cards.reduce((n,a)=>n+(a?.ovr||0),0);
    const warning=cards.some(a=>!a)||new Set(cards.map(a=>a?.id)).size!==7?'Pick seven different player editions.':
      !cards.some(a=>a.role==='QB')?'Add a quarterback.':total>c.cap?'Cut '+(total-c.cap)+' OVR to qualify.':'';
    const selects=picks.map((id,n)=>`<label><span>${n+1}</span><select data-cap="${n}" aria-label="Player ${n+1}">
      ${assets.map(a=>{const x=byId.get(a.id);return `<option value="${a.id}" ${id===a.id?'selected':''}>${x.ovr}　${esc(x.pos)} · ${esc(x.name)} (${esc(x.edition||x.season)})</option>`}).join('')}
      </select></label>`).join('');
    return banner('cap',labels.cap,'STARTING SEVEN　/　'+c.cap+' OVR',
      `<strong>${total} / ${c.cap} used</strong><progress aria-label="Overall budget" value="${Math.min(total,c.cap)}" max="${c.cap}"></progress>
      <p>${warning||'Your seven qualify. This lineup only applies to Salary Cap matches.'}</p>`,
      (warning?'':play(B,'Find cap match →','play:cap'))+button(B,'Use starters','reset'))+
      panel('Choose seven','<p>Use seven different editions from your collection, including a quarterback. Listed cards are unavailable.</p><div class="ct-cap-picks">'+selects+'</div>');
  }
  function wager(B,c){
    const challenges=(c.challenges||[]).map(x=>`<div class="sv-level"><b>${esc(x.handle)}</b>${coins(x.stake)}
      ${button(B,'Review','invite:'+x.invite)}</div>`).join('');
    return banner('wager',labels.wager,'GFA PLAY COINS ONLY　/　NO CASH',
      `<strong>${fmt(me.balance)} coins　·　${c.remaining} of ${c.limit} daily entry left</strong>
      <p>Choose an amount and confirm it before joining. The winner gets both entries. Daily limits reset at midnight Eastern.</p>`)+
      (challenges?panel('Incoming challenges',challenges):'')+
      panel('Agree on an entry',`<label>Opponent username (optional)<input id="ct-rival" maxlength="20" autocomplete="off" placeholder="Leave blank for a public match"></label>
       <p>For a private game, enter a username. They can review your challenge here while you wait, or enter your username and the same amount.</p>
       <div class="sv-row">${c.stakes.map(n=>n<=Math.min(me.balance,c.remaining)?button(B,coins(n),'stake:'+n):
         '<button type="button" disabled>'+coins(n)+'</button>').join('')}</div>
       <p>Coins are held only once both coaches match. Cancel a search for free. A forfeit loses the entry. A draw or server interruption returns both entries.</p>`);
  }
  function tree(cup){
    const {games,seeds}=cup.bracket;
    let cols='';
    for(let count=cup.size/2;count>=1;count/=2){
      const title={8:'Round of 16',4:'Quarterfinals',2:'Semifinals',1:'Final'}[count];
      let list='';
      for(let slot=count;slot<2*count;slot++){
        const game=games[slot],scores=game?.scores||game?.live;
        list+=`<div class="ct-pairing ${game?.players.includes(me.id)?'mine':''}">
          ${[0,1].map(i=>{
            const id=game?.players[i];
            return `<div class="${id&&game.winner===id?'won':''}"><b>${esc(seeds[id]||(game?'Bye':'TBD'))}</b><span>${scores?.[i]??''}</span></div>`;
          }).join('')}<small>${esc(game?.reason||(game?.live?'Live':game?.waiting?game.waiting+' ready':game?'Check in by '+clock(game.due):'Awaiting results'))}</small></div>`;
      }
      cols+=`<section><h3>${title}</h3><div>${list}</div></section>`;
    }
    return `<div class="ct-tree" role="region" aria-label="Tournament bracket" tabindex="0">${cols}</div>`;
  }
  function cup(B,c){
    const t=c.cup,full=t&&t.state!=='open',seeds=t?.bracket.seeds,games=t?.bracket.games;
    let out='';
    if(full){
      const own=Object.entries(games).find(([,g])=>!('winner' in g)&&g.players.includes(me.id));
      const won=games[1]?.winner,finished=t.state==='done';
      const eliminated=Object.values(games).some(g=>'winner' in g&&g.winner!==me.id&&g.players.includes(me.id));
      const info=finished?(won?esc(seeds[won])+' won the tournament':'No champion'):own?'Play '+esc(seeds[own[1].players.find(id=>id!==me.id)])+' by '+clock(own[1].due):eliminated?'Eliminated · Follow the bracket':'Waiting for your next opponent';
      out=banner('cup',t.size+'-team bracket',esc(t.code)+'　/　'+(finished?'FINAL':'LIVE'),
        `<strong>${info}</strong><p>Times shown in your time zone. Win to advance.</p>`,
        own?play(B,own[1].live?'Resume game':'Check in →','slot:'+own[0]):'')+tree(t);
      if(!finished)return out+'<p>Check in within 10 minutes of each pairing. Stay connected while searching. If your rival is absent for 150 seconds, you advance. Two absent coaches are both eliminated.</p>';
    }
    if(t?.state==='open'){
      const host=t.host===me.id;
      return banner('cup',esc(t.code),'BRACKET CODE　/　'+Object.keys(seeds).length+' OF '+t.size,
        `<strong>Registration closes at ${clock(t.closes)}</strong><p>Share this code to fill the bracket. The first round starts automatically.</p>`,
        button(B,host?'Cancel tournament':'Leave tournament','withdraw','sv-danger'))+
        panel('Registered coaches','<div class="ct-seeds">'+Object.values(seeds).map(n=>'<span>'+esc(n)+'</span>').join('')+'</div>');
    }
    return banner('cup','Tournaments','8 OR 16 TEAMS　/　SINGLE ELIMINATION',
      '<p>Registration lasts 30 minutes. The draw starts as soon as all seats fill. Check in within 10 minutes of each pairing.</p>',
      [8,16].map(n=>play(B,'Host '+n+' teams','host:'+n)).join(''))+
      panel('Open brackets',`<div class="sv-row"><input aria-label="Bracket code" id="ct-code" maxlength="6" autocomplete="off" placeholder="Bracket code">${button(B,'Join by code','enter')}</div>`+
        (c.cups.map(x=>`<div class="sv-level"><b>${esc(x.handle)}</b><span>${x.seats} / ${x.size}　·　${esc(x.code)}</span>${button(B,'Join','enter:'+x.code)}</div>`).join('')||'<p>No open tournaments yet.</p>'))+out;
  }
  const panels={weekend,hill,cup,draft,cap,wager};
  function poll(B){
    clearTimeout(timer);
    if(typeof document==='undefined')return;
    timer=setTimeout(async()=>{
      const el=document.querySelector('#sv-circuit'),user=me?.id;
      const active=()=>el?.isConnected&&!el.closest('[hidden]')&&el.dataset.tab===tab;
      if(!active())return;
      try{
        if(busy||document.hidden||el.contains(document.activeElement))return;
        const snapshot=await api('circuit');
        if(!active()||user!==me?.id||busy||el.contains(document.activeElement))return;
        const old=el.querySelector('.ct-tree')?.scrollLeft;
        if(JSON.stringify(S.competitions.circuit)===JSON.stringify(snapshot))return;
        const input=el.querySelector('input');
        if(input?.value)return;
        S.competitions.circuit=snapshot;
        el.outerHTML=page(B);
        const tree=document.querySelector('#sv-circuit .ct-tree');
        if(tree&&old)tree.scrollLeft=old;
      }catch{/* A later refresh can recover a dropped connection. */}
      finally{if(active())poll(B)}
    },['cup','hill','wager'].includes(tab)?7000:15000);
  }
  function page(B){
    clearTimeout(timer);
    const c=S.competitions.circuit;
    if(!me?.favorite)return panel('Bring your starting seven','<p>Join the Club and open your free starter to compete online.</p>'+B('start',me?'Open starter':'Join free','','sv-main'));
    if(!c)return panel('Connecting',button(B,'Refresh','refresh'));
    poll(B);
    const controls=Object.entries(labels).map(([key,label])=>button(B,
      key==='wager'&&c.challenges?.length?label+' · '+c.challenges.length:label,'tab:'+key,key===tab?'is-chosen':'')).join('');
    const status=tab==='cup'?'LIVE BRACKETS':(c.waiting[tab]||0)+' IN PUBLIC QUEUE';
    return `<div id="sv-circuit" data-tab="${tab}"><div class="ct-tabs">${controls}</div>
      <div class="ct-tools"><small>${status}</small>${button(B,'Refresh','refresh','sv-plain')}</div>
      ${panels[tab](B,c)}</div>`;
  }
  if(typeof document!=='undefined'&&document.addEventListener)document.addEventListener('change',e=>{
    if(!e.target.matches?.('#sv-circuit [data-cap]'))return;
    const i=Number(e.target.dataset.cap),id=Number(e.target.value),other=picks.indexOf(id);
    if(other>=0)picks[other]=picks[i];
    picks[i]=id;
    document.querySelector('#sv-circuit [data-v="tab:cap"]').click();
    document.querySelector(`#sv-circuit [data-cap="${i}"]`)?.focus({preventScroll:true});
  });
  async function click(v,redraw,join){
    if(busy)return;
    const [cmd,...parts]=v.split(':'),arg=parts.join(':'),c=S.competitions.circuit;
    if(cmd==='tab'&&Object.hasOwn(labels,arg)){tab=arg;return redraw()}
    if(cmd==='refresh'){
      const before=document.querySelector('#sv-circuit');
      await refresh();
      if(before?.isConnected)return redraw();
      return;
    }
    if(cmd==='reset'){picks=[];return redraw()}
    if(cmd==='stake'||cmd==='invite'){
      const offer=(c.challenges||[]).find(x=>x.invite===arg);
      if(cmd==='invite'&&!offer)return toast('This challenge has ended.');
      const stake=offer?offer.stake:Number(arg),target=offer?offer.handle:document.querySelector('#ct-rival').value.trim();
      if(!confirm(`Enter for ${stake} GFA play coins against ${target||'a public opponent'}? Winner gets ${stake*2} coins. Forfeiting loses your entry. No cash value.`))return;
      return join('circuit',{event:'wager',stake,target,acceptStake:true,...(offer?{invite:offer.invite}:{})});
    }
    if(cmd==='slot')return join('circuit',{event:'cup',code:c.cup.code,slot:Number(arg)});
    if(cmd==='play')return join('circuit',{event:arg,...(arg==='draft'?{code:c.draft.code}:arg==='cap'?{capLineup:[...picks]}:{})});
    const data={task:cmd};
    if(cmd==='host')data.size=Number(arg);
    if(cmd==='pick')Object.assign(data,{code:c.draft.code,card:arg});
    if(cmd==='enter')data.code=arg||document.querySelector('#ct-code').value.trim().toUpperCase();
    if(cmd==='withdraw'){
      if(c.cup.host===me.id&&!confirm('Cancel this tournament for all registered coaches?'))return;
      data.code=c.cup.code;
    }
    await action('circuit',data);
    redraw();
  }
  return {page,click};
})();
