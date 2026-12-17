'use strict';
// The standings, time window, wallet, grants and results all come from Club.
const SevensCompetition=(()=>{
  const login=B=>B('start',me?'Claim starters':'Join free','','sv-main');
  function board(rows,cup=false){
    return '<div class="sv-box sv-leaders"><h2>'+(cup?'Christmas Cup':'GFA Legend · Top 25')+'</h2>'+
      (rows.map((r,i)=>'<div class="sv-listrow'+(r.handle===me?.handle?' sv-self':'')+'"><small>#'+(i+1)+'</small>'+
        logo(r.kit)+'<span>'+esc(r.handle)+'</span><small>'+(cup?r.touchdowns+' TD':r.wins+'–'+r.losses)+'</small><b>'+
        (cup?r.cup+'/3':fmt(r.rating)+' RP')+'</b></div>').join('')||
        '<p>'+(cup?'Play your first three Zero Below games on Dec 25 to qualify.':'Get a win to qualify for the leaderboard.')+'</p>')+'</div>';
  }
  function ranked(B){
    const r=S.competitions.ranked;
    const target=r.rating>=2500?null:(Math.floor(r.rating/500)+1)*500;
    const prizes=['Start here','Rush profile banner','Champion helmet','Aurora stadium lights','98 Lunar • Diamond Cut','Champion nameplate'];
    return `<section class="sv-contender">
      <div><small>SEASON ${r.season}　 /　 THROUGH ${esc(r.ends)} ET</small>
        <h2>${r.place?'#'+r.place+' GFA Legend':esc(r.tier)}</h2>
        <strong>${r.place?esc(r.tier)+' · ':''}${fmt(r.rating)} RP　/　${r.wins} W　${r.losses} L</strong>
        <progress aria-label="Tier progress" value="${target?r.rating%500:500}" max="500"></progress>
        <p>${target?fmt(target-r.rating)+' RP to '+esc(r.tiers[target/500]):'Champion tier reached'}</p>
        <div class="sv-row">${me?.favorite?B('join','Find ranked match →','ranked','sv-main'):login(B)}${B('competition','Refresh','refresh')}</div>
      </div>
      <div class="sv-medal"><i></i><b>${r.place?'#'+r.place:r.tier[0]}</b><small>${r.place?'LEGEND':'DIVISION '+(1+r.tiers.indexOf(r.tier))}</small></div>
    </section>
    <p>Free 1v1 with your starting seven. Each eight-week season starts at 250 RP. Beat stronger opponents to earn more. Leaving a match costs RP. Search widens as you wait. Only coach rank changes.</p>
    <div class="sv-pair"><div class="sv-box sv-prizes"><h2>Season rewards</h2>
      ${r.tiers.map((t,i)=>`<div class="sv-level ${r.rating>=i*500?'sv-earned':''}"><b>${t}</b><span>${prizes[i]}</span><small>${i===5?'2,500+':fmt(500*i)+'–'+fmt(500*i+499)}</small></div>`).join('')}
      <p>Win in a tier to claim its rewards automatically. Your unlocks stay when the ladder resets. The 25 highest-ranked coaches with a win also hold GFA Legend.</p>
      <div class="sv-prizecard">${card('ranked:lunar')}${B('mode','My team','locker')}</div></div>
      ${board(r.board)}</div>
      <p>Up to three public matches per opponent count each hour. Ties on the ladder go to wins, then fewer losses, then username.</p>`;
  }
  function mystery(){
    return '<div class="sv-mystery" role="img" aria-label="Three sealed Zero Below cards. Reveal on December 25 Eastern.">'+
      ['01','02','03'].map((slot,i)=>'<div aria-hidden="true"><small>❄　GFA</small><b>?</b><span>ZERO BELOW　'+slot+'</span></div>').join('')+'</div>';
  }
  function winter(B){
    const w=S.competitions.winter,day=w.active?w.day:0,today=w.claims.includes(String(day));
    const eligible=me?.favorite,has=me?.items.includes('gear:shell:ice');
    const gift=today?'Gift collected':day===25?'Open Christmas gift':'Claim '+(day%5===0?100:50)+' coins';
    const enter=day===25&&w.attempts<3?'Cup game '+(w.attempts+1)+' / 3 →':'Play Zero Below →';
    return `<section class="sv-contender sv-frost"><div><small>DEC 1–25　/　${w.year}　/　EASTERN</small>
      <h2>Zero Below</h2><strong>VALHALLA　·　SNOW FOOTBALL</strong>
      <p>${day?'Blizzards roll through this free online matchup. Bring your seven.':'The winter field opens every December 1.'}</p>
      <div class="sv-row">${!eligible?login(B):day?B('join',enter,'winter','sv-main'):''}${B('competition','Refresh','refresh')}</div>
      </div></section>
    <div class="sv-pair">
    <section class="sv-box"><h2>Daily gifts</h2><p>Visit once per day for 50 coins, 100 every fifth day and a winter edition on Christmas Day. Claim by midnight Eastern.</p>
    <div class="sv-calendar">${Array.from({length:25},(_,i)=>'<span class="'+(w.claims.includes(String(i+1))?'got':i+1===day?'now':'')+'">'+(w.claims.includes(String(i+1))?'✓':i+1)+'</span>').join('')}</div>
    ${day&&eligible?(today?'<b>'+gift+'</b>':B('competition',gift,'advent','sv-main')):''}</section>
    <section class="sv-box"><h2>Community challenge</h2><strong>${fmt(w.total)} / ${w.goal} TD</strong>
    <progress value="${Math.min(w.total,w.goal)}" max="${w.goal}" aria-label="Community touchdowns"></progress>
    <p>Your contribution • ${w.touchdowns} TD</p>
    <p>Score a touchdown in a completed season, quick, ranked or Zero Below game in the event window to earn the Snowball celebration. At ${w.goal} total, contributors can claim an Ice helmet through Jan 7.</p>
    ${has?B('mode','Equip helmet','gear'):w.claimable&&w.total>=w.goal&&w.touchdowns?B('competition','Claim helmet','community','sv-main'):''}
    <h2>Christmas Cup</h2><p>On Dec 25, win two of your first three Zero Below games for the Cup banner. Wins decide the board, then event touchdowns and username. Forfeits use a game. Three public matches per opponent count each hour.</p>
    <strong>${w.cup} wins • ${w.attempts}/3 played</strong></section></div>
    <div class="sv-box">${w.sealed?'<h2>Mystery editions</h2><p>Three cards under wraps until December 25 at midnight Eastern. Winter packs open that day.</p>'+mystery():`<h2>Winter pack</h2><p>Two different base cards rated 66–82 and one of these three limited editions with equal odds. Tradable. Play coins only.</p>
    <div class="cards sv-winter-cards">${w.cards.map(id=>card(id)).join('')}</div>
    ${eligible&&day?B('competition','Open winter pack　'+coins(w.price),'snowpack','sv-main'):''}`}</div>
    ${board(w.board,true)}`;
  }
  async function click(v,redraw){
    if(busy)return;
    if(v==='refresh'){await refresh();if(S.competitions.winter.cards.some(k=>!L.cards[k]))L=await api('catalog');redraw();return}
    if(v==='snowpack'&&!confirm('Spend '+S.competitions.winter.price+' play coins on this winter pack?'))return;
    if((v==='snowpack'||v==='advent')&&!S.competitions.winter.sealed&&
       (!S.competitions.winter.cards.length||S.competitions.winter.cards.some(k=>!L.cards[k])))L=await api('catalog');
    const result=await action(v);
    redraw();
    if(result?.cards)dialog('Zero Below • Added to your team','<div class="cards pack-pulls">'+result.cards.map(id=>card(id)).join('')+'</div>','wide');
    else toast(result?.coins?'+'+result.coins+' coins • Gift collected':'Ice helmet unlocked');
    if(result?.cards&&typeof SevensIdentity!=='undefined')SevensIdentity.reveal(result.cards);
  }
  return {ranked,winter,click,mystery};
})();
