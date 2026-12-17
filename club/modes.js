'use strict';
// Guest competitions share the live field and input protocol. Only a server-issued
// ticket can carry a squad forward, and exhibition prizes are local looks only.
const SevensModes=(()=>{
  const menu={
    moment:['GFA Moments','Rewrite a finish','scrim','#ffb859','Take over a close GFA game. The final scores are real. The clock, field position and extra plays are a what-if.'],
    draft:['Draft Champions','Pick seven. Survive.','chazz','#90ea74','Pick one of three cards each round. Take the seven you draft through six CPU games. A loss ends your run. The cards are on loan for this draft.'],
    mayhem:['Superpower Mayhem','Everyone charged','spot','#cb9bff','Every player on both teams has a power ready on the first drive. Each power fires once under its normal trigger. Four 18-second quarters.'],
    gauntlet:['The Gauntlet','Beat the Final Seven','sandal','#ff7964','Six teams. No second chances. Start with the Nobles and work your way up to a team of legends. Keep your all-time roster through every round.'],
    yard:['Schoolyard Football','4 on 4  /  no line','yac','#71f9e4','A quarterback and three receivers against four defenders. Everyone can carry the ball. Each possession starts at the 40 on a 60-yard field. No kicks. Every touchdown gets a two-point try.'],
    night:['After Dark','Neon street ball','glitch','#fd76cc','Cyan against hot pink under the lights. Reach 21 first or lead after four 20-second quarters. You have one timeout per half. Win to unlock the Ultraviolet exhibition kit on this device.']
  };
  const roles=['QB','WR','WR','WR','OL','OL','OL'];
  const seed=()=>crypto.getRandomValues(new Uint32Array(1))[0]||1;
  const storeKey='sv-side-competitions-v1';
  const read=(storage,k)=>{
    try{return JSON.parse(window[storage].getItem(k))||{}}catch{return {}}
  };
  const save=(storage,k,v)=>{
    try{window[storage].setItem(k,JSON.stringify(v))}catch{}
  };
  const progress=read('sessionStorage',storeKey);
  const record=read('localStorage',storeKey);
  let selected='',home='pink-kangaroos',teamId='fang',lineup=0;
  const db=()=>L.extraModes;
  const btn=(v,label,c='')=>'<button type="button" class="'+c+'" data-s="modes" data-v="'+esc(v)+'">'+label+'</button>';
  const at=id=>document.getElementById('sv-modes-'+id);
  const inMode=()=>!!selected;
  const run=()=>progress[selected]||{};
  const selectedCards=keys=>keys.map(k=>L.cards[k]).filter(Boolean);
  function headline(mode,tile=false){
    const [name,subtitle,art]=menu[mode];
    return '<img alt="" src="art/covers/'+art+'.webp?v=1"><span><small>'+subtitle+'</small><strong>'+name+'</strong></span>'+(tile?'<i aria-hidden="true">›</i>':'');
  }
  function badge(k,index){
    const c=L.cards[k];
    return '<span class="ex-pick"><i>'+esc(roles[index])+'</i> '+esc(c.name)+' <b>'+c.ovr+'</b></span>';
  }
  function moments(){
    return '<div class="ex-stories">'+db().moments.map((s,i)=>
      btn('story-'+i,`<div class="ex-battle">${logo(s.home)}<b>${s.score.join(' – ')}</b>${logo(s.team)}</div>
      <span><small>${record[s.id]?'✓ WON　/　':''}WEEK ${s.week}　•　Q4　0:${String(s.time).padStart(2,'0')}</small><strong>${esc(s.title)}</strong>
      <em>Play as ${esc(team(s.home).name)}. ${s.attack?'Defend':'Start'} from ${(s.attack?100-s.x:s.x)>50?'the opposing':'your'} ${Math.min(s.x,100-s.x)}.</em></span><i>›</i>`,'ex-story')
    ).join('')+'</div>';
  }
  // The integer and sampling order here match extra_modes.draft_roster.
  function offers(state){
    let n=state.seed;
    const members=new Set(),picks=[];
    for(const [i,role] of roles.entries()){
      let available=db().draft[role].filter(k=>L.cards[k]&&!members.has(L.cards[k].name.toLowerCase()));
      const cards=[];
      for(let j=0;j<3;j++){
        const specials=!j&&available.filter(k=>L.cards[k].foil);
        const pool=specials?.length?specials:available;
        n=(Math.imul(n,1664525)+1013904223)>>>0;
        const key=pool[n%pool.length];
        cards.push(key);
        available=available.filter(k=>L.cards[k].name.toLowerCase()!==L.cards[key].name.toLowerCase());
      }
      if(i===state.picks.length)return {picks,cards};
      const key=cards[state.picks[i]];
      members.add(L.cards[key].name.toLowerCase());picks.push(key);
    }
    return {picks,cards:[]};
  }
  function draft(){
    const state=run();
    if(!state.seed&&!state.roster)return btn('new','Start a draft →','sv-main');
    const {picks,cards}=state.roster?{picks:state.roster,cards:[]}:offers(state);
    const n=picks.length;
    return (cards.length?`<div class="ex-counter">PICK ${n+1} OF 7 <b>${roles[n]}</b></div>
      <div class="ex-offers">${cards.map((id,i)=>`<div>${card(id)}
      <small>${esc(L.cards[id].signature||team(L.cards[id].team).name)}</small>
      ${btn('pick-'+i,'Draft '+esc(L.cards[id].name),'sv-main')}</div>`).join('')}</div>`:'')+
      '<div class="ex-roster">'+picks.map(badge).join('')+'</div>'+
      (n===7?ladder():'<div class="sv-row">'+btn('reset','Restart draft')+'</div>');
  }
  function choose(away=false){
    const id=away?teamId:home;
    return '<label>'+(away?'Opponent':selected==='draft'||selected==='mayhem'?'Your uniform':'Your team')+
      '<select id="sv-modes-'+(away?'away':'home')+'">'+Object.keys(L.alltime)
        .sort((a,b)=>Number(team(b).current)-Number(team(a).current)||team(a).name.localeCompare(team(b).name))
        .map(k=>opt(k,team(k).name,id===k)).join('')+'</select></label>';
  }
  function ladder(){
    const {round=0,continuation}=run();
    const opponent=db().ladder[round];
    return `<div class="ex-ladder">${db().ladder.map(({team:t,boss,ovr},i)=>
      `<div class="${i<round?'cleared':i===round?'next':''}"><small>${i<round?'✓ WON':i===round?'NEXT':boss?'BOSS':'0'+(i+1)}</small>${logo(t)}<b>${boss?'Final Seven':esc(team(t).name)}</b><small>${ovr} OVR</small></div>`
      ).join('')}</div>
      ${continuation?'<p>'+esc(team(run().home).name)+' • Win to advance. Continue within two hours in this tab.</p>':choose()}
      <div class="sv-row">${btn('play','Play '+(opponent.boss?'the Final Seven':esc(team(opponent.team).name))+' →','sv-main')}
      ${continuation||selected==='draft'?btn('reset','New run'):''}</div>`;
  }
  function showdown(){
    const chaos=selected==='mayhem';
    const lineupSelect=chaos?`<div class="ex-squads">${db().mayhem.map((s,i)=>
      btn('lineup-'+i,`<strong>${esc(L.cards[s[0]].name)}</strong><small>${selectedCards(s.slice(1,4)).map(c=>esc(c.name)).join(' • ')}</small>`,i===lineup?'is-chosen':'')).join('')}</div>
      <div class="ex-roster">${db().mayhem[lineup].map(badge).join('')}</div>`:'';
    return lineupSelect+'<div class="sv-pair">'+choose()+choose(true)+'</div><div class="sv-row">'+btn('play','Take the field →','sv-main')+'</div>';
  }
  function page(){
    if(!db())return '<p>Refresh GFA Club to load the new play modes.</p>';
    for(const k of ['gauntlet','draft']){
      const r=progress[k];
      if(r&&(r.launched||r.expires<Date.now()||r.round>=db().ladder.length||r.roster?.some(id=>!L.cards[id])))
        delete progress[k];
    }
    if(!selected){
      return '<div class="ex-grid">'+Object.keys(menu).map(k=>
        btn(k,headline(k,true),'ex-tile ex-'+k).replace('<button ','<button style="--ex:'+menu[k][3]+'" ')).join('')+
        '</div><p>Free solo games with all-time lineups. No coins, official records or card ratings are affected.</p>'+
        (record.ultraviolet?btn('ultraviolet','Ultraviolet kit • '+(record.equipped?'On':'Off'),record.equipped?'is-chosen':'')+'<p>After Dark reward • Applies to standard players in free exhibitions on this device.</p>':'');
    }
    const mode=menu[selected];
    const body=selected==='draft'?draft():selected==='moment'?moments():selected==='gauntlet'?ladder():showdown();
    return `<section class="ex-detail" style="--ex:${mode[3]}">
      <div class="ex-hero">${headline(selected)}</div>
      <p>${mode[4]}</p>${body}</section>`;
  }
  function click(v,refresh,join){
    home=at('home')?.value||home;
    teamId=at('away')?.value||teamId;
    if(Object.hasOwn(menu,v))selected=v;
    if(v==='all')selected='';
    if(v==='ultraviolet'&&record.ultraviolet){
      record.equipped=!record.equipped;save('localStorage',storeKey,record);
    }
    if(v==='new'||v==='reset'){
      if(v==='reset'&&!confirm('Abandon this run and start over?'))return;
      progress[selected]=selected==='draft'?{seed:seed(),picks:[]}:{};
    }
    if(v.startsWith('story-')){
      const s=db().moments[Number(v.slice(6))];
      return join({variant:'moment',story:s.id,home:s.home,team:s.team,showcase:''});
    }
    if(v.startsWith('lineup-'))lineup=Number(v.slice(7));
    if(v.startsWith('pick-')&&run().picks.length<7)run().picks.push(Number(v.slice(5)));
    if(v==='play'){
      const state=run(),d={variant:selected,home:state.home||home,team:teamId,showcase:''};
      if(selected==='mayhem')d.lineup=lineup;
      if(selected==='draft'||selected==='gauntlet'){
        if(state.continuation)d.continuation=state.continuation;
        else if(selected==='draft'){d.seed=state.seed;d.picks=state.picks}
        d.team=db().ladder[state.round||0].team;
      }
      return join(d);
    }
    save('sessionStorage',storeKey,progress);
    refresh();
    const parent=document.getElementById('sevens');
    if(parent)parent.scrollTop=0;
  }
  function enter(request,sides){
    if(request.kind!=='demo')return;
    if(request.variant!=='night'&&!request.drill&&record.ultraviolet&&record.equipped)sides[0].neon='ultraviolet';
    if(['gauntlet','draft'].includes(request.variant)){
      const key=request.variant;
      if(progress[key]?.launched)return;
      progress[key]={home:request.home,launched:true,round:progress[key]?.round||0,roster:sides[0].cards};
      save('sessionStorage',storeKey,progress);
    }
  }
  function finish(request,m){
    const k=request.variant;
    if(!k)return;
    if(m.won&&k==='moment')record[request.story]=true;
    if(m.reward==='ultraviolet'){record.ultraviolet=true;record.equipped=true}
    if(k==='draft'||k==='gauntlet'){
      if(m.continuation&&progress[k]){
        const state=progress[k];
        progress[k]={home:state.home,roster:state.roster,continuation:m.continuation,round:state.round+1,expires:Date.now()+7200000};
      }else delete progress[k];
    }
    save('sessionStorage',storeKey,progress);save('localStorage',storeKey,record);
  }
  function kit(base,id){
    const neon={cyan:['#17f9fe','#10596c','ice','ice'],pink:['#ff348f','#641360','rose','candy'],
      ultraviolet:['#c782ff','#5719a8','violet','pulse']}[id];
    if(!neon||base.skin)return base;
    const [kit,shade,visor,gloves]=neon;
    return {...base,kit,accent:kit,pants:shade,band:'#15132e',gear:{...base.gear,shell:'circuit',visor,gloves},
      dyes:{...base.dyes,gloves:kit,sleeves:shade,cleats:base.goldCleats?base.dyes.cleats:kit}};
  }
  return {page,click,enter,finish,kit,inMode};
})();
