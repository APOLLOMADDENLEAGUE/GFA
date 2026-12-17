'use strict';
const Sevens=(()=>{
  let root,screen,match,animation,loading,started=0,audio,paid=false,athleteId,slot='shell',preview,homeId='pink-kangaroos',rival='fang',qb='';
  const foilCache={},$s=q=>root.querySelector(q),assist=()=>localStorage.getItem('sv-assist')==='1';
  const volume=()=>localStorage.getItem('sv-muted')!=='1';
  const setAssist=on=>localStorage.setItem('sv-assist',on?'1':'0');
  const toggleVolume=()=>{
    localStorage.setItem('sv-muted',volume()?'1':'0');
    if(!volume())SevensSpotlight.stopChant();
  };
  let rules='',lockSlot=null,penalties=false;
  const iconPaths={
    community:'M12 21H2V17Q7 11 12 17V21M7 12A4 4 0 1 1 7.01 12M15 21H22V16Q19 13 15 14M17 11A4 4 0 1 0 14 5',
    circuit:'M3 4H9V10H15V4H21M3 20H9V14H15V20H21M12 10V14',
    showcase:'M3 20H21V8H3ZM3 8V4L20 2L21 6L3 8ZM10 11V17L15 14Z',
    trades:'M3 7H21L16 2M21 17H3L8 22',
    sets:'M12 2L2 7L12 12L22 7ZM2 12L12 17L22 12M2 17L12 22L22 17',
    modes:'M2 6L12 2L22 6V18L12 22L2 18ZM2 6L12 11L22 6M12 11V22',
    books:'M2 4Q7 2 12 5Q17 2 22 4V20Q17 18 12 21Q7 18 2 20ZM12 5V21M5 8L9 12M9 8L5 12M15 14V9H19M17 7L19 9L17 11',
    winter:'M12 1V23M2 6L22 18M2 18L22 6M8 3L12 7L16 3M8 21L12 17L16 21M3 10L7 9L6 5M18 19L17 15L21 14M6 19L7 15L3 14M21 10L17 9L18 5',
    ranked:'M4 3H20V11L12 22L4 11ZM8 13L12 9L16 13M8 9L12 5L16 9',
    stadiums:'M2 8Q12 1 22 8L20 17Q12 23 4 17ZM2 8Q12 15 22 8M8 12L9 19M16 12L15 19M12 6V1L16 2L12 4',
    practice:'M3 4V20H21V4ZM3 12H21M12 4V20M6 8H9M15 16H18',
    kickoff:'M3 18Q1 3 17 2L21 3Q23 19 7 21L3 20Z M3 12L11 20M13 3L21 11M9 15L15 9M9 12L12 15M12 9L15 12',
    online:'M2 16V12L6 8H18L22 12V19L19 20L15 16H9L5 20L2 19ZM6 12H10M8 10V14M15 12H16M18 11H19M12 8V4H16',
    season:'M6 3H18V9Q18 15 12 15Q6 15 6 9ZM6 5H2Q2 12 7 12M18 5H22Q22 12 17 12M12 15V20M7 21H17',
    locker:'M3 17V11Q4 3 12 3Q21 3 21 13H14V19H8L6 17ZM20 13V21H16L12 17H22M8 10H10',
    legends:'M12 2L15 9L22 10L17 15L18 22L12 18L6 22L7 15L2 10L9 9Z',
    gear:'M2 8L8 4Q12 10 16 4L22 8L19 13L17 12V21H7V12L5 13ZM9 14H14L11 18',
    controls:'M10 3H14L15 6L19 6L21 10L19 12L21 15L19 19L15 18L14 21H10L9 18L5 19L3 15L5 12L3 9L5 6L9 6ZM8 12A4 4 0 1 0 16 12A4 4 0 1 0 8 12Z',
    fullscreen:'M9 3H3V9M15 3H21V9M3 15V21H9M21 15V21H15'
  };
  const icon=k=>`<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="${iconPaths[k]}"/></svg>`;
  const B=(a,t,v='',cls='')=>`<button type="button" data-s="${a}" data-v="${esc(v)}" class="${cls}">${t}</button>`;
  const previews={oop:'ColeWorld QB + MvP WR',champions:'Kreck + Seen',tribute:'Fear • In Memory',breakout:'Mr 200 + DEVIL + Bloopy',
    sideline:"Matteh + Sebb + Icczz + BonillaX",rift:"The Spot + Double Dash",dev:"Creator + Limit Break",world:"ColeWorld",eclipse:'100 MvP + Death & DongFrog',gunslinger:'Gunslinger + Sparks',jipper:'Jiffer + Sparks',shaq:'Shaq + Mai & Dootmean',
    mvp:'MvP + Mai & Dootmean',turkey:'Icczz • No Feast No Peace',halloween:'JBX • Samhain Syndicate',
    jbx:'JBX + Kenny',quan:'Quan QB + Kenny'};
  const owned=()=>me?.favorite;
  const squadCards=()=>me.lineup.map(id=>L.cards[asset(id)?.card]);
  const optionList=id=>Object.keys(L.alltime).sort((a,b)=>Number(team(b).current)-Number(team(a).current)||team(a).name.localeCompare(team(b).name))
    .map(k=>opt(k,team(k).name+(team(k).current?'':' • Archive'),id===k)).join('');
  const coinSwitch=()=>`<label class="sv-check"><input type="checkbox" id="sv-fee" ${paid?'checked':''}> Enter for 25 play coins • Win 50 total</label>`;
  function sound(event){
    if(!volume())return;
    try{
      const Audio=window.AudioContext||window.webkitAudioContext;
      if(!Audio)return;
      audio??=new Audio();if(audio.state==='suspended')audio.resume().catch(()=>{});
      if(event==='csn')return SevensSpotlight.chant(audio,volume);
      const notes=({menu:[440,660],score:[392,523,659,784,1047,1318],snap:[125,230],pass:[480,600,720],catch:[285,398],end:[585,425,340],boot:[220,330,440,660,880]})[event]||[440];
      notes.forEach((freq,i)=>{
        const at=audio.currentTime+i*(event==='score'?.098:.06),osc=audio.createOscillator(),gain=audio.createGain();
        osc.type=event==='snap'?'triangle':'square';osc.frequency.value=freq;
        gain.gain.setValueAtTime(.024,at);gain.gain.exponentialRampToValueAtTime(.0001,at+.14);
        osc.connect(gain).connect(audio.destination);osc.start(at);osc.stop(at+.15);
      });
    }catch{}
  }
  function animate(fn){
    cancelAnimationFrame(animation);
    if(!fn)return;
    const tick=t=>{if(root&&!root.hidden){fn(t);animation=requestAnimationFrame(tick)}};
    animation=requestAnimationFrame(tick);
  }
  function foilArt(c){
    if(!foilCache[c.id]){
      const canvas=document.createElement('canvas');
      const kit=Stadium.uniform(c.team,false,{},c.num||c.ovr,c.ovr,c.foil,c);
      Stadium.edition(canvas,kit,L.playbook.signatures[c.signature]||c.print);
      foilCache[c.id]=canvas.toDataURL();
    }
    return `<img class="sv-pixel" alt="" src="${foilCache[c.id]}">`;
  }
  function star(){
    if(owned()){
      const cards=squadCards();
      const index=cards.reduce((best,c,i,a)=>c.role==='QB'&&(a[best].role!=='QB'||c.skill>a[best].skill)?i:best,0);
      return Stadium.uniform(me.kit,me.away,me.gear?.[me.lineup[index]],cards[index].num||7,cards[index].ovr,cards[index].foil,cards[index]);
    }
    const c=L.cards['I:csn'];
    return Stadium.uniform(c.team,false,{},c.num,c.ovr,c.foil,c);
  }
  function featured(lead){
    return ['legend:storm','legend:jd11','legend:frames','legend:sealer','legend:flavor','legend:tech',
      'legend:eclipse','I:csn','legend:scrim','legend:doom','legend:bench','legend:yac']
      .filter(id=>id!==lead.editionId&&L.cards[id])
      .slice(0,6)
      .map(id=>{
        const c=L.cards[id];
        return Stadium.uniform(c.team,false,{},c.num||c.ovr,c.ovr,c.foil,c);
      });
  }
  const connections=options=>typeof SevensConnections==='undefined'?'':SevensConnections.guide(options);
  function help(){
    return `<div class="sv-help">
      ${SevensKeys.list()}<h3>Call the play</h3><p>Attack to the right. Pick a formation and a passing play, then drag from any receiver to redraw their route. Tap a pencil to start away from the player. Pick the play again to reset. Save keeps up to 24 plays on this device. Select Load to call one, or use Playbooks in the main menu to name and share your routes.</p>
      <h3>Throw or run</h3><p>Hold and drag toward the spot where you want the ball to land. Release to throw. Lead your receiver into open grass. A red target is out of range. Solo aiming briefly slows play. Enable tap throws to lead the nearest receiver automatically.</p>
      <p>Steer with the thumbstick, arrows or movement keys. Cross the blue line to scramble. Sweep hands off to Kreck’s Philly Special card when he’s a receiver, or to receiver 2 otherwise. Draw runs the QB. Every player has two dashes each snap. Tap Dash or press ${SevensKeys.label('dash')} for a short burst. Dashes follow your direction and do not prevent tackles. You can dash the target while the ball is in the air. Higher-rated teammates read chances to get open or chase a pass more often.</p>
      <h3>Read the pressure</h3><p>A free rusher reduces accuracy. ${SevensKeys.label('away')} throws the ball away for an incompletion. On a pass, choose Secure (${SevensKeys.label('secure')}) to protect the ball, Attack (${SevensKeys.label('attack')}) to reach for it or Run (${SevensKeys.label('rac')}) for a faster turn upfield. Leave it on auto for a situational catch, including dives and toe taps.</p>
      <h3>Short formats and position lock</h3><p>Choose your format in Play now or Online. Sudden Death ends on the first touchdown. Red Zone Royale gives both sides a drive from the 20 each round. Position lock pairs an offensive and defensive role for the same slot.</p>
      <h3>Before the snap</h3><p>Send a receiver in motion to change the spacing. On defense, show one shell and switch to your real assignments at the snap. Private room hosts can enable offside and defensive pass interference.</p>
      <h3>Win the contact</h3><p>Cycle Touch, Bullet and Lob with ${SevensKeys.label('arc')}. Time a jump with ${SevensKeys.label('jump')} to meet a pass or try for an interception. Use ${SevensKeys.label('stiff')} for a stiff arm, ${SevensKeys.label('hurdle')} for a hurdle or ${SevensKeys.label('cutspin')} to spin with the ball. Pitch back with ${SevensKeys.label('pitch')}. Watch for loose balls after contact.</p>
      <h3>Change the call</h3><p>Switch plays or formations before the snap. Hurry shortens the break and reuses your routes at the next spot. On defense, cycle Even to shade the upper or lower sideline and Depth to play shallow or deep.</p>
      <h3>Play defense</h3><p>Pick a shell, then use Assignments to give each defender a man, zone, rush or spy assignment. Save your calls in Playbooks → Build a defense. Tap a defender or use Switch. You control every step with the stick or movement keys, even before the snap. Lock with Set defense. When the offense locks first, the game clock stops until the defense locks or the play clock expires.</p>
      <p>Zone teammates pick up receivers entering their area and carry them until another defender can take over. Try Zone coverage in Practice to see those matchups. Stay over the top as the safety or control a lineman to let the CPU handle the secondary.</p>
      <p>Tap a lineman before the snap. Speed rush off the edge or swim early. Bull through the middle or spin after contact. Each rusher gets one move per play. A missed move costs time. Once free, dash to close on the QB. Switching players keeps each defender’s remaining dashes.</p>
      <h3>Kicks and scoring</h3><p>Choose a lane and start the meter. Lock power on the right, then stop accuracy in the center. Use the same button or your context key for each step. Steer right to return a short kick. A touchback starts at the 25. In regulation, select Onside before the meter starts. Only a kick in the gold zone can be recovered, with at most a 12% chance. A miss gives away a short field. Punt on fourth down or attempt a field goal from the opposing 43 or closer. Stop the meter in gold for three.</p>
      <p>A touchdown scores six. Take a 33-yard PAT for one, or call a single play from the two. Conversion plays are untimed.</p>
      <h3>Practice the new moves</h3><p>In Practice, pick Option routes to see WR1 read the corner, QB motions to cycle releases or Open-field tackles to take on a runner with help arriving late. Choose WR · QB · Adjust before a pass to change your setup.</p>
      <h3>Stadium momentum</h3><p>Big plays build crowd noise, sideline reactions and stadium lighting. A stop can swing the crowd. The effect clears at halftime and never changes a player’s ratings.</p>
      <h3>Game broadcast</h3><p>Use Pause → Live booth to switch between captions, device voices or quiet. Online games start with the top three starters from each side and a coin toss. Solo games go straight to the kickoff. After Q2, Marrero and Aidan break down the first half.</p>
      <h3>Clock and overtime</h3><p>Four downs to gain 20 yards. Online quarters last one minute, solo quarters 45 seconds. The clock keeps running after an in-bounds tackle. Get out of bounds or use T/O to stop it. You have three timeouts per half. Snap within 12 seconds online or 16 solo. Delay costs five yards or half the distance. After a delay the next expiry snaps automatically. In OT both teams receive a kickoff and get a possession. If still tied, next score wins. Two timeouts each in OT.</p>
      ${connections()}
      <h3>Earned abilities</h3><p>Signature powers and standard cards rated ${L.playbook.abilityOvr}+ OVR have an X under their feet. A silver X turns gold when a boost is ready and glows bright white when it activates. Most boosts trigger once per game. Pause to see progress.</p>
      ${L.cards['legend:storm']?`<p><b>Captain America</b> • Complete three passes with ColeWorld at QB. Before each of the next two snaps, choose a lightning pass, a strike on the nearest rusher or a flying hurdle. Use the three buttons or the corresponding receiver keys.</p>
      <p><b>With Frames</b> • Eden starts at 30 FPS. Each catch adds 10 FPS and one point to his playing attributes for that game. <b>Mr 200</b> • Get 200 receiving yards with that edition of Eden to power up his next target.</p>`:''}
      <p>Inspect a special card for its signature power. Signatures replace the standard pass, catch or rush ability. A special playing out of position gets a boost for its assigned role. Quarterbacks rated 96+ also earn Phantom.</p>
      <p><b>Cannon</b> • Three completions give the next pass 12 more yards of range and faster flight.<br><b>Phantom</b> • Rush for 20 yards at QB to burst through the next scramble with an afterimage.<br><b>High Point</b> • Two catches give that receiver more reach and a better shot in traffic on their next target.<br><b>Surge</b> • Get a sack with a lineman to shed faster next snap.</p>
      <h3>Shortcuts</h3><p>The context key breaks the huddle, snaps, sets defense, starts or stops each kick meter, runs, dashes with the ball or dives. Esc opens the menu. Online games keep running.</p></div>`;
  }
  const titles={circuit:'Competitions',community:'Clubhouse',showcase:'GFA Showcase',ranked:'Ranked',winter:'Zero Below',books:'Playbooks',modes:'Game modes',stadiums:'Stadiums',practice:'Practice',kickoff:'Kick off',season:'Season',online:'Head to head',locker:'My team',gear:'Gear shop',legends:'Special editions',controls:'Controls'};
  function top(){
    const back=screen==='modes'&&SevensModes.inMode()?B('modes','← All modes','all','sv-plain'):
      B(screen==='home'?'exit':'back',screen==='home'?'← Club':'← Menu','','sv-plain');
    return `<div class="sv-bar">${back}
      <span class="sv-brand"><img src="/assets/logo.png" alt="">GFA &nbsp;/&nbsp; SEVENS</span>
      <div class="sv-tools">${B('pack','Packs','','sv-plain')}${me?coins(me.balance):B('login','Sign in','','sv-plain')}
      ${document.fullscreenEnabled?B('fullscreen',icon('fullscreen')+'<span class="sv-sr">Full screen</span>','','sv-plain'):''}
      ${B('mode',icon('controls')+'<span class="sv-sr">Controls</span>','controls','sv-plain')}</div></div>`;
  }
  function menu(){
    const tiles=[['kickoff','Play now',owned()?'Your seven vs CPU':'Free exhibition'],['season','Season',me?.campaign&&!me.campaign.final?me.campaign.wins+' wins • Continue':'Road to the title'],['online','Online','Co-op • 1v1 to 7v7'],['locker','My team',owned()?me.inventory.length+' cards':'Free starter pack'],['gear','Gear shop','Try on gear'],['legends','Special cards',Object.values(L.cards).filter(c=>c.edition&&!SevensExchange.hidden(c)).length+' editions']];
    return `<section class="sv-home"><div class="sv-hero"><canvas aria-hidden="true"></canvas>
      ${B('mode',icon('stadiums')+'<span><small>Stadiums</small>'+SevensVenues.info().name+'</span><b>›</b>','stadiums','sv-map')}
      <div class="sv-title"><div><i></i> GFA FOOTBALL</div><h1>SEVENS</h1><small>7 ON 7 &nbsp; / &nbsp; 3.0</small></div>
      ${B('island','<span>WR vs DB　 /　 1v1</span><strong>The Island　›</strong>','','sv-headliner')}</div>
      <div class="sv-strip"><span>${owned()?(S.identity?SevensIdentity.badge(S.identity)+esc(S.identity.name):logo(me.kit)+esc(team(me.kit).name)):'<em>★</em> Exhibition open'}</span>
      <div class="sv-shortcuts">${B('mode','Practice','practice','sv-lab')+B('mode','GFA Showcase','showcase','sv-lab')+B('identity','Team Studio','','sv-lab')+B('films','My Replays','','sv-lab')}</div>
      <span>${owned()?esc(me.handle)+' • '+Math.round(squadCards().reduce((sum,c)=>sum+c.ovr,0)/7)+' OVR':'Play as a guest'}</span></div>
      <div class="sv-fastlane">${[['modes','Game modes'],['circuit','Competitions'],['community','Clubhouse'],['ranked','Ranked'],['winter','Zero Below'],['books','Playbooks'],['trades',SevensExchange.label()],['sets','Sets']].map(([k,label])=>B(['trades','sets'].includes(k)?'club':'mode',icon(k)+'<span>'+label+'</span>',k,'sv-fast-'+k)).join('')}</div>
      <div class="sv-tiles">${tiles.map(([key,name,sub],i)=>B('mode','<i>0'+(i+1)+'</i><canvas width="36" height="32" aria-hidden="true"></canvas>'+`<span><b>${name}</b><small>${sub}</small></span>`,key,'tile-'+key)).join('')}</div></section>`;
  }
  function stadiums(){
    return SevensVenues.picker(true)+'<div class="sv-row">'+B('mode','Play now →','kickoff','sv-main')+B('camera','Camera • '+SevensVenues.camera())+B('back','Back to menu')+'</div>';
  }
  let drill='lab',offense=0,defense=0;
  function coachPanel(){
    const select=(key,label,current)=>'<label>'+label+'<select id="sv-'+key+'">'+L.playbook[key].map((n,i)=>opt(i,n,i===current)).join('')+'</select></label>';
    return '<div class="sv-pair">'+select('offense','CPU offense',offense)+select('defense','CPU defense',defense)+'</div>';
  }
  function practice(){
    const [name,tip]=L.playbook.drills[drill];
    return `<div class="sv-drills">${Object.entries(L.playbook.drills).map(([key,[title]],i)=>
      B('drill','<small>'+String(i+1).padStart(2,'0')+'</small> '+esc(title),key,key===drill?'is-chosen':'')).join('')}</div>
      <div class="sv-training"><span>UNLIMITED REPS</span><h2>${esc(name)}</h2><p>${esc(tip)} Finish anytime to review your plays. No coins or records.</p></div>
      ${versus()}`;
  }
  function rulePanel(online=false){
    const slots=['QB / Safety','WR 1 / CB 1','WR 2 / CB 2','WR 3 / CB 3','LT / Edge','Center / DT','RT / Edge'];
    return `<div class="sv-format"><div class="sv-pair">
      <label>Game format<select id="sv-rules">${[['','Full game'],['sudden','Sudden Death'],['redzone','Red Zone Royale']].map(([id,t])=>opt(id,t,id===rules)).join('')}</select></label>
      <label>Position lock<select id="sv-lock">${opt('','Switch freely',lockSlot===null)+slots.map((name,i)=>opt(i,name,i===lockSlot)).join('')}</select></label></div>
      ${rules?`<p>${rules==='sudden'?'First touchdown wins. Start at the 25.':'Alternate drives from the 20 with a two-point try after each TD. Both sides get a chance to score.'} Free play only.</p>`:''}
      ${online?`<label class="sv-check"><input type="checkbox" id="sv-penalties" ${penalties?'checked':''}> Private room host • Offside and defensive pass interference</label><p>Quick match pairs the same format. Joining by code uses the host’s rules.</p>`:''}</div>`;
  }
  function formatMenu(){
    return `<div class="sf-discover">
      ${B('island','<small>WR vs DB</small>The Island　›')+B('mode','<small>GFA lineups</small>Showcase　›','showcase')+B('mode','<small>Online play</small>Competitions　›','circuit')}
      ${B('format','<small>First TD wins</small>Sudden Death　›','sudden')+B('format','<small>From the 20</small>Red Zone Royale　›','redzone')+B('format','<small>Pick your spot</small>Position Lock　›','lock')}
      </div>`;
  }
  function versus(){
    const user=owned()&&homeId==='mine';
    const panel=(id,mine,label)=>{
      const t=mine?me.kit:id;
      const pool=label==='YOU'&&qb?L.showcases[qb]:L.alltime;
      const cards=mine?squadCards():pool[id].map(k=>L.cards[k]);
      return `<div class="sv-side" style="--team:${team(t).color}"><small>${label}</small>${logo(t)}
        <label>${label==='YOU'?'Your lineup':'All-time opponent'}<select id="${label==='YOU'?'sv-home':'sv-away'}">
        ${label==='YOU'&&owned()?opt('mine','My seven',mine):''}${optionList(id)}</select></label>
        <div class="sv-names">${cards.map((c,i)=>`<span><button type="button" data-a="${mine?'asset':'card'}" data-v="${esc(mine?me.lineup[i]:c.id)}" aria-label="View ${esc(c.name)} card">${esc(c.name)}</button> <b>${hasAbility(c)?'<i class="sv-x" role="img" aria-label="Ability eligible"></i> ':''}${c.ovr}</b></span>`).join('')}</div></div>`;
    };
    return `<div class="sv-pair">${panel(homeId,user,'YOU')}${panel(rival,false,'CPU')}</div>
      ${connections({cards:user?squadCards():(qb?L.showcases[qb]:L.alltime)[homeId].map(k=>L.cards[k]),onlyLinked:true})}
      ${screen==='practice'&&drill!=='lab'?'':coachPanel()}
      ${screen==='practice'?'':rulePanel()}
      ${user?screen==='practice'||rules?'':coinSwitch():`<label>Exhibition stars<select id="sv-stars">${opt('','Use all-time roster',!qb)+Object.entries(previews).filter(([key])=>L.showcases[key]).map(([key,label])=>opt(key,label,qb===key)).join('')}</select></label>
      ${screen==='practice'?'':'<p>Free exhibition • Try the stars without spending or earning coins. Short all-time squads use reserves.</p>'}`}
      <div class="sv-row"> ${B('mode','How to play','controls')+(screen==='practice'?B('join','Start drill →','demo','sv-main'):B('mode','Practice','practice')+B('join',user?'Kick off →':'Start exhibition →',user?'solo':'demo','sv-main'))}</div>`;
  }
  function welcome(){
    return `<div class="sv-box"><h2>Build your seven</h2><p>Choose a Season I team and two stars. Your free starter includes five more players and home and away uniforms.</p>
      <div class="sv-row">${B('start',me?'Claim starters':'Join free','','sv-main')+B('mode','Free exhibition','kickoff')}</div></div>`;
  }
  function seasonPage(){
    const c=me.campaign,n=c?.results?.length||0;
    const weeks=c?.teams.map((id,j)=>`<div class="sv-listrow"><small>${j<15?'Game '+(j+1):['Quarterfinal','Semifinal','Final'][j-15]}</small>${logo(id)}<span>${esc(team(id).name)}</span><b>${j<n?c.results[j].join(' – '):j===n&&!c.final?'NEXT':'—'}</b></div>`).join('')||'';
    return `<div class="sv-box"><h2>${c?esc(c.final||c.wins+' – '+(Math.min(15,n)-c.wins)):'Road to the title'}</h2>
      <p>Face all 15 rivals. Win eight to qualify for three rounds of playoffs. Your progress saves after each game.</p>
      ${B('join',!c||c.final?'Start new season →':'Play '+esc(team(c.teams[n]).name)+' →','season','sv-main')}${weeks}</div>`;
  }
  function online(){
    return '<div class="sv-row">'+B('mode','Competitions','circuit','sv-main')+B('mode','Friends & public games','community')+B('island','The Island')+'</div>'+SevensParty.menu(B)+`<div class="sv-box"><h2>Head to head</h2><p>Find a coach or share a six-character code. Both coaches must choose the same entry. Entry is taken when a match starts. Leaving from then on forfeits the match. Full games begin with your top three starters at midfield. The visitor calls the toss and the winner chooses to kick or receive. Each coach sees their own stadium. Weather and play conditions are shared.</p>
      ${rulePanel(true)}${rules?'':coinSwitch()}<div class="sv-row">${B('join','Find a match','quick','sv-main')+B('join','Create room','private')}</div>
      <label>Room code<input id="sv-code" maxlength="6" autocapitalize="characters" placeholder="ABC123" autocomplete="off"></label>${B('join','Join room','join')}</div>`;
  }
  function locker(){
    return `<div class="sv-row">${B('mode','Equip gear','gear','sv-main')+B('identity','Team Studio')+B('films','My Replays')+B('club','Uniforms','kits')+B('club','Auctions','market')+B('club',SevensExchange.label(),'trades')+B('club','Collection sets','sets')+B('pack','Browse packs')}</div>
      <p>Tap a starter to swap them with a bench player. Season I cards update with official game results. ${packOdds()}</p>
      <h2>Starters</h2>${connections({cards:squadCards(),button:B})}${SevensSpotlight.links(me.lineup.map(id=>asset(id)?.card))}<div class="cards">${me.lineup.map(id=>card(asset(id).card,'asset',id)).join('')}</div>
      <h2>Bench</h2><div class="cards">${me.inventory.filter(a=>!me.lineup.includes(a.id)).map(a=>card(a.card,'asset',a.id)).join('')||'<p>No bench cards yet.</p>'}</div>`;
  }
  // Each Eden edition has its own lineup. Resolve the button from the
  // actual seven so an inspector never launches a different edition.
  const trialTeams={champions:'shinigami',breakout:'mambas',tribute:'pink-kangaroos',oop:'pink-kangaroos'};
  function trialFor(c){
    if(!c.foil||screen!=='legends'||root?.hidden)return;
    return Object.keys(trialTeams).find(key=>L.showcases[key]?.[trialTeams[key]]?.includes(c.id));
  }
  function tryStars(key){
    const home=trialTeams[key]||(['shaq','eclipse'].includes(key)?'pink-kangaroos':'rat-pack');
    if(!L.showcases[key]?.[home])return toast('Refresh Sevens to try that lineup.');
    modal.close();
    homeId=home;qb=key;rules='';lockSlot=null;paid=false;penalties=false;
    return show('kickoff');
  }
  function gallery(){
    const all=Object.values(L.cards).filter(c=>c.foil&&!SevensExchange.hidden(c));
    function group(title,cards,tries,kind=''){
      if(!cards.length)return '';
      return `<section class="sv-series${kind?' '+kind:''}"><h2>${title} <span>${cards.length} ${cards.length===1?'card':'cards'}</span></h2>
        <div class="sv-gallery">${cards.map(c=>card(c.id)).join('')}</div>
        ${tries.length?`<div class="sv-row">${tries.filter(k=>L.showcases[k]).map(k=>B('try','Try '+previews[k],k)).join('')}</div>`:''}</section>`;
    }
    const swaps=all.filter(c=>c.series==='Out of Position');
    return `<p>Tap a card to see its power. Choose View model → Signature for a personal animation, or try a lineup in a free exhibition.</p>
      ${connections({button:B})}
      ${swaps.length?`<section class="sv-switch-pair">
        <div class="sv-switch-copy"><h2>Out of Position</h2>
          <p>ColeWorld takes the snap. MvP runs the route. Complete three passes to bring the storm down for two plays.</p>
          ${L.showcases.oop?B('try','Try '+previews.oop,'oop','sv-main'):''}</div>
        <div class="sv-gallery">${swaps.map(c=>card(c.id)).join('')}</div>
      </section>`:''}
      ${group('Showtime',all.filter(c=>c.series==='Showtime'),['champions','breakout','tribute'],'sv-showtime')}
      <div class="sv-row">${B('pack','Browse packs','','sv-main')+B('club','Auctions','market')}</div>
      <p>Signature outfits stay on with any jersey. An X marks a power. Gold cleats start at 99 OVR. Every 100 OVR is one of one.</p>
      ${group(S.competitions.winter.sealed?'Ranked':'Ranked & Zero Below',Object.values(L.cards).filter(c=>c.drop&&!SevensExchange.hidden(c)),[])}
      ${S.competitions.winter.sealed?'<section class="sv-series"><h2>Zero Below · December 25</h2>'+SevensCompetition.mystery()+'</section>':''}
      ${group('Sideline',all.filter(c=>c.series==='Sideline'),['sideline'])}
      ${group('Rift',all.filter(c=>c.series==='Rift'),['rift','dev','world'])}
      <div class="sv-debut">${group('Twin Eclipse', ['legend:eclipse','legend:reaper','legend:bullfrog'].map(k=>L.cards[k]).filter(Boolean),['eclipse'])}</div>
      ${group('Spotlight',all.filter(c=>['sparks','gunslinger','jipper','quan'].includes(c.foil)),['gunslinger','jipper','quan'])}
      ${group('99 Club',all.filter(c=>c.ovr===99&&!c.series&&!['sparks','gunslinger','reaper','bullfrog'].includes(c.foil)),['shaq','mvp'])}
      ${group('Turkey Bowl • No Feast No Peace',all.filter(c=>c.team==='no-feast-no-peace'),['turkey'])}
      ${group('Halloween • Samhain Syndicate',all.filter(c=>c.team==='samhain-syndicate'),['halloween','jbx'])}`;
  }
  const slots={shell:'Helmets',mask:'Masks',visor:'Visors',number:'Number',gloves:'Gloves',sleeves:'Sleeves',
    tattoo:'Tattoos',cleats:'Cleats',plate:'Backplates',towel:'Towels',stride:'Running',dance:'TD dances',aura:'Auras'};
  const rewards={'shell:champion':'Ranked','shell:ice':'Zero Below','dance:snowball':'Zero Below'};
  const motionSlots=['stride','dance','aura'];
  let road,runPreview=false,hand='both';
  const lockerCard=()=>owned()?L.cards[asset(athleteId).card]:L.cards['I:csn'];
  const gearOwned=(key,price)=>!price||me?.items.includes('gear:'+slot+':'+key);
  const arms=()=>['gloves','sleeves','tattoo'].includes(slot);
  const gearSide=()=>arms()?hand:'both';
  const gearItem=key=>slot==='number'&&key!=='team'?['Jersey #'+key,0]:L.gear[slot][key];
  function gearPage(){
    const available=owned()?me.inventory.filter(a=>!a.listing):[];
    if(owned()&&!available.some(a=>a.id===athleteId)){
      athleteId=(available.find(a=>me.lineup.includes(a.id)&&!L.cards[a.card].foil)||available[0]).id;
      preview=null;
    }
    const c=lockerCard(),gear=me?.gear?.[athleteId]||{};
    const visible=Object.keys(slots).filter(k=>L.gear[k]&&(!c.foil||motionSlots.includes(k))&&(c.ovr<99||k!=='cleats'));
    if(!visible.includes(slot)){slot=visible[0];preview=null}
    const items=L.gear[slot],base=gear[slot]||Object.keys(items)[0],side=k=>gear[k+':'+slot]||base;
    const equipped=arms()?(hand==='both'?(side('left')===side('right')?side('left'):null):side(hand)):base;
    if(!preview||slot!=='number'&&!Object.hasOwn(items,preview))preview=equipped;
    const [name,cost]=preview?gearItem(preview):['Split pair',0],unlocked=gearOwned(preview,cost);
    const reward=rewards[slot+':'+preview];
    const equip=preview&&reward&&!unlocked?'<span class="sv-worn short">Earn in '+reward+'</span>':
      !owned()?B('start','Build a team','','sv-main full'):
      preview===equipped?'<span class="sv-worn">✓ Equipped</span>':
      !unlocked&&me.balance<cost?`<span class="sv-worn short">Need ${coins(cost-me.balance)} more</span>`:
      B('wear',unlocked?'Equip '+esc(name):'Buy & equip &nbsp;'+coins(cost),preview,'sv-main full');
    const details={number:'Choose 0, 00 or 1–99. This changes only the number on this Sevens uniform.',
      stride:'Running styles change the animation only. Your player keeps the same speed and dash distance.',
      dance:'Your player performs this celebration after scoring a touchdown.',
      aura:'Your aura appears when your X lights up. '+(c.signature||c.ovr>=L.playbook.abilityOvr?'':'Choose a player with an X to see it in a game.'),
      tattoo:'Ink follows the selected arm as you play. Choose standard sleeves for bare skin.'};
    return `<div class="sv-shop">
      <div class="sv-mirror">
        <div class="sv-stage"><canvas width="320" height="320" aria-label="${esc(c.name)} • ${esc(name)}"></canvas></div>
        <div class="sv-fitting">
          <small>${c.ovr} OVR &nbsp; / &nbsp; ${esc(c.pos)} &nbsp; / &nbsp; ${road?'Away':'Home'}</small>
          <strong>${esc(c.name)}</strong>
          <div class="sv-pose">${B('road',road?'View home':'View away')}${slot==='dance'||slot==='stride'?'':B('pose',runPreview?'Stand':'Run')}</div>
          <div class="sv-fit-info" aria-live="polite"><b>${esc(name)}</b>${equip}</div>
        </div>
      </div>
      <div class="sv-rack">
        ${owned()?`<label>Player<select id="sv-player">${available.map(a=>opt(a.id,L.cards[a.card].name+' • '+(L.cards[a.card].edition||'S'+L.cards[a.card].season)+' • #'+a.id,a.id===athleteId)).join('')}</select></label>`:''}
        <div class="sv-slots">${visible.map(k=>B('slot',slots[k],k,k===slot?'is-chosen':'')).join('')}</div>
        ${arms()?`<div class="sv-arms" role="group" aria-label="Choose arm">${['both','left','right'].map((k,i)=>B('arm',['Both','Left','Right'][i],k,k===hand?'is-chosen':'')).join('')}</div>`:''}
        ${slot==='number'?`<label>Jersey number<select id="sv-number">${['team','00',...Array.from({length:100},(_,i)=>String(i))].map(key=>opt(key,gearItem(key)[0],preview===key)).join('')}</select></label>`:
        `<div class="sv-styles">${Object.entries(items).map(([key,[title,price]])=>B('preview',
          `<canvas width="112" height="72" aria-hidden="true"></canvas><strong>${esc(title)}</strong><span>${equipped===key?'✓ On':gearOwned(key,price)?'Owned':rewards[slot+':'+key]||coins(price)}</span>`,
          key,key===preview?'is-chosen':'')).join('')}</div>`}
        ${details[slot]?'<p>'+details[slot]+'</p>':''}
        <p>${c.foil?'Signature outfit stays on. ':''}${owned()?'':'Preview on CSN. '}Unlock once with play coins. Gear stays in your locker after a sale.</p>
      </div>
    </div>`;
  }
  function paintGear(){
    const c=lockerCard(),index=me?.lineup?.indexOf(athleteId)??-1;
    const kit=(key,swatch=false)=>{
      const gear={...me?.gear?.[athleteId]};
      if(key){
        if(swatch||gearSide()==='both'){
          gear[slot]=key;
          delete gear['left:'+slot];delete gear['right:'+slot];
        }else gear[hand+':'+slot]=key;
      }
      return Stadium.uniform(owned()?me.kit:c.team,road,gear,
        c.num||[7,11,88,81,72,55,74][index]||7,c.ovr,c.foil,c);
    };
    root.querySelectorAll('[data-s="preview"],[data-s="slot"],[data-s="arm"]').forEach(el=>{
      el.setAttribute('aria-pressed',String(el.classList.contains('is-chosen')));
      const icon=el.querySelector('canvas');
      if(icon)Stadium.swatch(icon,kit(el.dataset.v,true),slot);
    });
    const canvas=$s('.sv-stage canvas'),ctx=canvas.getContext('2d'),look=kit(preview);
    const moving=runPreview||motionSlots.includes(slot);
    let frame=-1;
    const draw=t=>{
      const n=moving?t/70:0;
      if(frame===n)return;
      frame=n;
      ctx.clearRect(0,0,320,320);
      if(slot==='dance')Stadium.celebration(ctx,look,160,274,169,t);
      else{
        if(slot==='aura'&&typeof SevensGear!=='undefined')SevensGear.aura(ctx,preview,160,258,184,t);
        Stadium.drawPlayer(ctx,look,160,slot==='aura'?258:281,slot==='aura'?181:c.foil?210:231,n,runPreview||slot==='stride'?'run':'idle');
      }
    };
    draw(210);
    if(typeof SevensPlayers!=='undefined')SevensPlayers.ready(look,()=>{
      if(canvas.isConnected){frame=-1;draw(210)}
    });
    if(moving&&!matchMedia('(prefers-reduced-motion: reduce)').matches)animate(draw);
  }
  function settings(){
    return `<div class="sv-box"><div class="sv-row">${B('assist','Tap throws • '+(assist()?'ON':'OFF'))+B('sound','Sound • '+(volume()?'ON':'OFF'))}</div>${help()}</div>`;
  }

  function show(page='home'){
    if(!root||root.hidden)return;
    SevensVenues.force?.(null);
    if(page==='home'&&['#specials','#duos'].includes(location.hash))history.replaceState(null,'','#sevens');
    const keepY=page===screen?root.scrollTop:0;
    const rackY=page==='gear'&&preview?$s('.sv-styles')?.scrollTop:0;
    const focus=page==='gear'&&screen==='gear'?document.activeElement:null;
    if(page==='gear'&&screen!=='gear'){road=!!me?.away;preview=null}
    match=null;screen=page;animate(null);
    if((page==='kickoff'||page==='practice')&&homeId==='mine'&&!owned())homeId='pink-kangaroos';
    const body=page==='home'?menu():`<section class="sv-page">
      <div class="sv-head">${icon(page)}<h1>${titles[page]}</h1></div>
      ${['kickoff','practice','season','online'].includes(page)?SevensVenues.picker():''}
      ${['season','online','locker'].includes(page)&&!owned()?welcome():
        ({showcase:()=>SevensShowcase.page(B),community:()=>SevensCommunity.page(B),circuit:()=>SevensCircuit.page(B),
          books:()=>SevensBooks.page(B),modes:()=>(SevensModes.inMode()?'':formatMenu())+SevensModes.page(),ranked:()=>SevensCompetition.ranked(B),winter:()=>SevensCompetition.winter(B),stadiums,practice,kickoff:versus,season:seasonPage,online,locker,gear:gearPage,legends:gallery,controls:settings})[page]()}</section>`;
    root.innerHTML=top()+body;
    root.scrollTop=keepY;document.title='GFA Sevens • '+(titles[page]||'Main menu');
    if(page==='home'){
      const kit=star(),stars=featured(kit),canvas=$s('.sv-hero canvas'),banner=Stadium.banner(canvas,kit,false,stars);
      root.querySelectorAll('.sv-tiles canvas').forEach(el=>Stadium.badge(el,el.parentElement.dataset.v,kit));
      if(matchMedia('(prefers-reduced-motion: reduce)').matches){
        banner(188);
        if(typeof SevensPlayers!=='undefined')for(const u of [kit,...stars])SevensPlayers.ready(u,()=>{
          if(canvas.isConnected)banner(188,true);
        });
      }
      else animate(banner);
    }
    if(page==='gear'){
      paintGear();
      const rack=$s('.sv-styles');
      if(rack)rack.scrollTop=rackY||0;
      if(['sv-number','sv-player'].includes(focus?.id))$s('#'+focus.id)?.focus({preventScroll:true});
      const key=focus?.dataset;
      if(key?.s)Array.from(root.querySelectorAll('[data-s]')).find(b=>b.dataset.s===key.s&&b.dataset.v===key.v)?.focus({preventScroll:true});
    }
  }
  // Fresh entries and exits always land on the six choices. Only a specific
  // mode tile, Play again or Next round should open that mode's setup.
  function openModes(v='all'){
    return SevensModes.click(v,()=>show('modes'),data=>join('demo',data));
  }
  function join(kind,extra={}){
    if(kind==='join'&&!$s('#sv-code')?.value.trim())return toast('Enter the room code.');
    const data={kind,mode:'seven',paid:paid&&['private','join','quick','solo'].includes(kind),team:rival,
      drill:screen==='practice'?drill:'',offense,defense,home:homeId,showcase:qb,code:$s('#sv-code')?.value.trim(),...extra};
    if(['kickoff','online'].includes(screen)&&['demo','solo','quick','private','join'].includes(kind)){
      Object.assign(data,{rules,lockSlot,penalties:kind==='private'&&penalties});
      if(rules)data.paid=false;
    }
    if(kind==='party'&&!extra.community){
      const options=SevensParty.request(root);if(!options)return;
      Object.assign(data,options,{paid:false});
    }
    SevensVenues.force?.(kind==='winter'?'valhalla':extra.variant==='night'?'tokyo':null);
    animate(null);screen='match';paid=false;
    const home=()=>extra.variant?openModes():show(extra.feature?'showcase':extra.community?'community':
      ['ranked','winter','circuit'].includes(kind)?kind:'home');
    match=sevensMatch(root,{button:B,sound,audioContext:()=>audio,home,help,assist,setAssist,volume,toggleVolume,animate},data);
  }
  function island(resume=false){
    animate(null);screen='match';paid=false;
    match=SevensIsland.open(root,()=>show('home'),resume,sound);
  }
  async function clickMenu(b){
    const {s:a,v}=b.dataset;
    if(SevensKeys.click(b))return;
    if(a!=='sound')sound('menu');
    if(match?.active())return match.click(a,v,b);
    switch(a){
      case 'enter':clearTimeout(loading);sound('boot');return show(v);
      case 'exit':return go('play');
      case 'back':paid=false;return show();
      case 'camera':return SevensVenues.switchCamera(b);
      case 'venue':return SevensVenues.choose(root,v,()=>show('stadiums'));
      case 'venue-buy':return SevensVenues.buy(root,v,()=>show('stadiums'));
      case 'venue-style':return SevensVenues.style(root,v);
      case 'defenseBook':return SevensCoverage.library();
      case 'books':return SevensBooks.click(v,()=>show('books'));
      case 'modes':return openModes(v);
      case 'competition':return SevensCompetition.click(v,()=>show(screen));
      case 'island':return island();
      case 'showcase':return SevensShowcase.click(v,()=>show('showcase'),join);
      case 'community':return SevensCommunity.click(v,()=>show('community'),join);
      case 'circuit':return SevensCircuit.click(v,()=>show('circuit'),join);
      case 'identity':return SevensIdentity.studio();
      case 'films':return SevensIdentity.films();
      case 'format':
        rules=v==='lock'?'':v;lockSlot=v==='lock'?1:null;
        homeId=owned()?'mine':'pink-kangaroos';qb='';paid=false;penalties=false;
        show('kickoff');$s(v==='lock'?'#sv-lock':'#sv-rules')?.focus();return;
      case 'drill':drill=v;return show('practice');
      case 'mode':
        if(v==='modes')return openModes();
        if(['kickoff','online'].includes(v)&&screen!=='match'){rules='';lockSlot=null;penalties=false}
        if(v==='practice'&&screen==='home'){homeId=owned()?'mine':'pink-kangaroos';qb='';paid=false}
        if(v==='kickoff'){homeId=owned()?'mine':'pink-kangaroos';qb='';paid=false}
        if(v==='online')paid=false;
        return show(v);
      case 'club':return go(v);
      case 'join':return join(v);
      case 'start':return starter();
      case 'login':return signIn('login');
      case 'pack':return go('shopPacks');
      case 'sound':toggleVolume();sound('boot');return show(screen);
      case 'assist':setAssist(!assist());return show(screen);
      case 'try':return tryStars(v);
      case 'road':road=!road;return show('gear');
      case 'pose':runPreview=!runPreview;return show('gear');
      case 'slot':slot=v;preview=null;if(v==='plate')runPreview=true;return show('gear');
      case 'arm':hand=v;preview=null;return show('gear');
      case 'preview':preview=v;return show('gear');
      case 'wear':{
        if(busy)return;
        const [name,cost]=gearItem(v),buy=cost>0&&!me.items.includes('gear:'+slot+':'+v);
        if(buy&&!confirm('Unlock '+name+' for '+cost+' play coins and equip it?'))return;
        await action('gear',{slot,style:v,hand:gearSide(),asset:athleteId,buy});sound('catch');show('gear');return toast('Equipped • '+name);
      }
      case 'fullscreen':
        if(document.fullscreenElement)await document.exitFullscreen();
        else await document.documentElement.requestFullscreen();
    }
  }
  function install(){
    root=document.createElement('section');root.id='sevens';root.setAttribute('aria-label','GFA Sevens');
    root.hidden=true;document.body.append(root);
    root.addEventListener('click',e=>{
      const b=e.target.closest('[data-s]');if(!b)return;
      clickMenu(b).catch(err=>toast(err.message));
    });
    root.addEventListener('change',e=>{
      const v=e.target.value;
      switch(e.target.id){
        case 'sv-fee':paid=e.target.checked;return;
        case 'sv-rules':rules=v;paid=false;break;
        case 'sv-lock':lockSlot=v===''?null:+v;return;
        case 'sv-penalties':penalties=e.target.checked;return;
        case 'sv-number':preview=v;break;
        case 'sv-player':athleteId=+v;preview=null;break;
        case 'sv-home':homeId=v;paid=false;break;
        case 'sv-away':rival=v;break;
        case 'sv-offense':offense=+v;return;
        case 'sv-defense':defense=+v;return;
        case 'sv-stars':qb=v;break;
        default:return;
      }
      show(screen);
    });
    modal.addEventListener('close',()=>{
      if(!root.hidden&&!modal.open&&screen!=='match'&&screen!=='loading'){if(screen==='gear')preview=null;show(screen)}
    });
  }
  function open(dest='home'){
    if(L.playbook?.version!==SEVENS_VERSION||!L.playbook.signatures||!L.gear)return requireRefresh();
    if(!root)install();
    if(!root.hidden)return;
    modal.close();root.hidden=false;document.body.classList.add('sv-open');
    if(dest==='legends')return show('legends');
    if(dest==='duos'){
      const duo=L.showcase?.find(f=>f.id.startsWith('pair-'));
      if(!duo)return show('showcase');
      return SevensShowcase.click('set/'+duo.id,()=>show('showcase'),join);
    }
    if(location.hash!=='#sevens')history.pushState(null,'','#sevens');
    if(dest==='resume')return join('resume');
    if(dest==='islandResume')return island(true);
    screen='loading';started=performance.now();
    root.innerHTML=`<div class="sv-loading"><canvas></canvas><div><small>GFA FOOTBALL</small>
      <h1>SEVENS</h1><progress max="100" value="0" aria-label="Loading stadium"></progress><p>Warming up…</p>${B('enter','Enter stadium　▶',dest,'sv-main')}</div></div>`;
    const lead=star(),paint=Stadium.banner($s('canvas'),lead,true,featured(lead));
    L.current.forEach(id=>Stadium.picture(team(id).logo));
    const progress=$s('progress'),text=$s('p');
    animate(t=>{
      paint(t);
      const f=Math.min(100,(t-started)/16);
      progress.value=f;text.textContent=f<33?'Lacing up…':f<68?'Loading playbook…':'Taking the field…';
    });
    if(matchMedia('(prefers-reduced-motion: reduce)').matches)return show(dest);
    $s('[data-s="enter"]').focus();
    loading=setTimeout(()=>show(dest),2100);
  }
  function close(){
    if(!root||root.hidden)return true;
    if(match?.active()){toast('Use the pause menu to leave the match.');return false}
    clearTimeout(loading);animate(null);root.hidden=true;root.replaceChildren();document.body.classList.remove('sv-open');
    return true;
  }
  // Owned editions resolve by key. Refresh live stats between matches without changing a snap in progress.
  let checked=0;
  async function sync(){
    if(!L||document.hidden||match?.active()||modal.open||Date.now()-checked<170000)return;
    checked=Date.now();
    try{
      const fresh=await api('catalog');
      if(!match?.active()&&fresh.playbook?.version!==SEVENS_VERSION)return requireRefresh();
      if(!fresh.playbook||match?.active()||modal.open||fresh.synced===L.synced)return;
      L=fresh;
      if(root&&!root.hidden&&['locker','gear','legends','kickoff'].includes(screen))show(screen);
      if(!document.body.classList.contains('sv-open')&&['squad','shop','play','market'].includes(route)&&!(route==='squad'&&tab==='trades')&&!document.activeElement.matches('input,select'))render();
    }catch{}
  }
  // Require a fresh client between games. Never interrupt a live possession.
  let lastVersion=0;
  async function version(){
    if(!L||document.hidden||busy||match?.active()||Date.now()-lastVersion<30000)return;
    lastVersion=Date.now();
    try{
      const current=await api('version');
      if(!match?.active()&&!busy&&current.sevens!==SEVENS_VERSION)requireRefresh();
    }catch{}
  }
  setInterval(version,60000);
  document.addEventListener('visibilitychange',version);
  setInterval(sync,180000);
  document.addEventListener('visibilitychange',sync);
  return {open,close,foilArt,trialFor,tryStars};
})();
