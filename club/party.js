'use strict';
// The lobby is a projection of server seats. Nothing here can assign another user's position.
const SevensParty=(()=>{
  const roles=['QB · S','WR1 · CB','WR2 · CB','WR3 · CB','LT · EDGE','C · DT','RT · EDGE'];
  function menu(B){
    return `<section class="sv-box sv-party-start"><small>FREE PLAY　/　ONLINE</small>
      <h2>Party football</h2><p>Bring up to seven players per side. Call for a pass, run your route and cover a receiver on defense. AI handles empty positions.</p>
      <div class="sv-party-input">
        <label>Party<select id="sv-party-type"><option value="create">Host a party</option><option value="0">Join home</option><option value="1">Join away</option><option value="watch">Spectate</option></select></label>
        <label class="sv-party-size">Players per side<select id="sv-party-size">${roles.map((_,i)=>opt(i+1,(i+1)+' vs '+(i+1),i===1)).join('')}</select></label>
        <label class="sv-party-code">Party or watch code<input id="sv-party-code" placeholder="ABC123" maxlength="6" autocomplete="off" autocapitalize="characters"></label>
      </div><div class="sv-row">${B('join','Enter party →','party','sv-main')}</div>
      <p>Fill Home to find another squad your size or invite your rivals to Away. Captains call plays and control the QB. No coins or ranked record.</p></section>`;
  }
  function request(root){
    const type=root.querySelector('#sv-party-type').value;
    if(type==='create')return {create:true,size:+root.querySelector('#sv-party-size').value,code:''};
    const code=root.querySelector('#sv-party-code').value.trim().toUpperCase();
    if(code.length!==6){toast('Enter a six-character party or watch code.');return}
    return {code,side:type==='watch'?null:+type,watch:type==='watch'};
  }
  function lobby(root,m,B,press){
    const [side,slot]=m.seat||[-1,-1];
    const panel=root.querySelector('.sv-lobby');
    const scroll=panel?.scrollTop||0;
    const team=(t,s)=>{
      const count=t.names.filter(Boolean).length;
      return `<section class="sv-crew" data-team="${s}"><header>${t.team?logo(t.team):''}<b>${s?'Away':'Home'}</b><small>${count} / ${m.size}</small></header>`+
        t.names.map((user,j)=>{
          const card=L.cards[t.cards[j]],my=s===side&&j===slot;
          const join=!m.queued&&slot>0&&j>0&&!user&&count>0&&(s===side||count<m.size);
          const name=my?'YOU':user||(!j?'Waiting…':join?'Take spot':'AI');
          const row=`<span><small>${roles[j]}</small><b>${esc(card?.name||'—')}</b></span><em>${esc(name)}</em>`;
          return join?B('seat',row,7*s+j,'sv-pick-seat'):`<div class="${my?'sv-my-seat':''}">${row}</div>`;
        }).join('')+'</section>';
    };
    const code=(label,value)=>`<div><small>${label}</small><strong>${esc(value)}</strong>${B('copy','Copy',value,'sv-plain')}</div>`;
    const status=m.queued?`Looking for another ${m.size}v${m.size} party…`:m.host?'':'Waiting for the host to start…';
    const action=!m.host?'':m.teams[1].names[0]?B('launch','Take the field →','','sv-main')
      :m.declined?'<strong>Invitation declined. Leave to invite another friend.</strong>'
      :m.reserved?'<strong>Invite sent • Waiting for your friend…</strong>'
      :m.listed?'<strong>Public lobby • Waiting for the away captain…</strong>'
      :m.teams[0].names.filter(Boolean).length===m.size?B('searchParty',m.queued?'Cancel search':'Find another party →','','sv-main')
      :'<strong>Invite a rival to Away or fill Home to find another party.</strong>';
    root.innerHTML=`<div class="sv-center sv-lobby"><section class="sv-box">
      <header><div><small>GFA SEVENS　/　${m.size}v${m.size}</small><h2>${m.seat?'Party lobby':'Spectator seats'}</h2></div>${B('exitmatch','Leave','','sv-plain')}</header>
      <div class="sv-party-links">${m.code?code('Players',m.code):''}${code('Watch only',m.watch)}</div>
      <p>${!m.seat?'You can watch both teams. Play calls stay private.':m.reserved?'The away seat is reserved for the invited friend.':m.listed?'Clubhouse visitors can join either side or watch.':'Send the player code with your side. The first player on each side is captain.'}　•　${m.viewers} watching</p>
      <div class="sv-crews">${m.teams.map(team).join('')}</div>
      ${m.seat&&!m.queued?`<label>Your card　/　${roles[slot]}<select id="sv-party-player">${opt(-1,'Use team lineup',!m.chosen)}${m.choices.map((id,j)=>{
        const c=L.cards[id];
        return c&&(slot===0)===(c.role==='QB')?opt(j,c.name+' · '+c.ovr+' '+c.role,id===m.chosen):'';
      }).join('')}</select></label>
      <p>${slot?'Pick an open spot to switch positions. Use your own starter or keep the card shown.':'Your lineup fills open positions. You control the QB and safety, call plays and take kicks.'}</p>`:''}
      ${m.message?`<p role="alert">${esc(m.message)}</p>`:''}
      <div class="sv-row"><strong>${status}</strong>${action}</div>
      <p class="sv-party-foot">Lobby stays open for 10 minutes. Empty slots play as AI.</p></section></div>`;
    const select=root.querySelector('#sv-party-player');
    if(select)select.onchange=()=>press('player',+select.value);
    root.querySelector('.sv-lobby').scrollTop=scroll;
  }
  function hint(g,sides,regular){
    const p=g.party;
    if(!p)return regular;
    if(p.watch)return 'SPECTATING　•　'+g.note;
    const name=L.cards[sides[g.side].cards[p.slot]]?.name||'';
    if(g.stage==='live'&&g.attack===g.side&&p.calls.length){
      return p.calls.map(n=>'Pass '+n+' · '+L.cards[sides[g.side].cards[n]]?.name).join('　/　')+' calling for the ball';
    }
    if(g.stage!=='live'){
      if(g.stage==='huddle'&&g.side!==g.attack){
        if(p.captain)return regular;
        return name+' · Steer your defender'+(g.waitDefense?' · Game clock held':'');
      }
      if(!p.captain)return name+'　/　'+roles[p.seat]+'　•　Captain calls the play';
      return regular;
    }
    if(g.contact?.pile)return regular;
    if(g.side===g.attack&&p.slot!==(g.ball?g.target:g.runner)){
      if(g.bench===p.slot)return 'Six Strong • Taking this drive off';
      if(g.bound[g.side]===p.slot)return regular;
      return name+'　•　'+(callable(g)?'Steer your route or call for a pass':'Steer to support your teammate');
    }
    if(g.side!==g.attack&&!g.engaged&&!g.ball&&!g.runner&&!g.scramble)return name+'　•　Steer to cover or dive to tackle';
    return regular;
  }
  function callable(g){
    return g.party&&!g.party.watch&&g.stage==='live'&&g.attack===g.side&&(!g.runner||g.trick?.phase==='throw')&&g.trick?.phase!=='exchange'&&!g.scramble&&!g.ball&&g.eligible.includes(g.party.slot);
  }
  function controls(g,els,sides,B){
    const {actions,drive,buttons,desk}=els,p=g.party;
    if(!p)return;
    if(!p.watch&&!p.captain&&g.stage==='huddle'&&g.side!==g.attack){
      drive.hidden=false;actions.innerHTML='';
      buttons.innerHTML='<span class="sv-note">'+(g.ready?'Set · Move into position':'Captain calls the coverage')+'</span>';
      return;
    }
    if(p.watch||(!p.captain&&g.stage!=='live')){
      drive.hidden=true;desk.hidden=false;actions.innerHTML='';
      desk.innerHTML=`<span class="sv-phase">${p.watch?esc(sides[0].name)+'　vs　'+esc(sides[1].name):esc(roles[p.seat])+'　/　'+esc(g.note)}</span>`;
      return;
    }
    for(const key of ['switch','cycle'])els.root.querySelector('[data-s="'+key+'"]')?.remove();
    if(g.stage==='live'&&g.attack===g.side&&!g.contact?.free&&p.slot!==(g.ball?g.target:g.runner)){
      const c=callable(g)?B('callBall','Call for ball<kbd>'+esc(SevensKeys.label('action'))+'</kbd>','','sv-main'):'';
      buttons.innerHTML=c+B('dash','Dash × '+g.dashes+'<kbd>'+esc(SevensKeys.label('dash'))+'</kbd>','','sv-dash');
      buttons.querySelector('.sv-dash').disabled=!g.canDash;
    }
  }
  return {menu,request,lobby,hint,controls,callable};
})();
