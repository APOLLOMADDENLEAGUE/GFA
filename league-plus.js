/* Weekly coverage, discovery and preferences. Saved preferences stay on this device. */
window.GFAPlus=(()=>{
  const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const enc=encodeURIComponent,n=value=>window.GFAStats.number(value);
  const normalize=value=>String(value||'').trim().toLowerCase();
  const metricNames={'Pass Yards':'Passing yards','Pass TDs':'Passing TDs','Rec Yards':'Receiving yards',Receptions:'Catches','Rush Yards':'Rushing yards',Tackles:'Tackles',Sacks:'Sacks',INTs:'Defensive INTs',Blocks:'Blocks','Rec TDs':'Receiving TDs','Rush TDs':'Rushing TDs','Games Played':'Games played'};
  const memoryPrefs=new Map();
  const storage={read(key,fallback=null){try{return localStorage.getItem(key)||memoryPrefs.get(key)||fallback;}catch{return memoryPrefs.get(key)||fallback;}},write(key,value){if(value===null)memoryPrefs.delete(key);else memoryPrefs.set(key,value);try{if(value===null)localStorage.removeItem(key);else localStorage.setItem(key,value);}catch{}}};
  const teamKey='gfa-followed-team-v1',themeKey='gfa-theme-v1';
  let model,content={},searchIndex=[],currentTheme=storage.read(themeKey,'system');
  const favorite=()=>model?.team(storage.read(teamKey))||null;
  const themeMode=()=>currentTheme==='system'?(window.matchMedia?.('(prefers-color-scheme: dark)').matches?'dark':'light'):currentTheme;
  const icons={search:'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></svg>',star:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 2.8 5.8 6.4.9-4.6 4.5 1.1 6.3-5.7-3-5.7 3 1.1-6.3-4.6-4.5 6.4-.9Z"/></svg>',moon:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.7 13.2A8.8 8.8 0 0 1 10.8 3.3 9 9 0 1 0 20.7 13.2Z"/></svg>',sun:'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2"/></svg>'};
  function applyTheme(mode=currentTheme){
    currentTheme=['light','dark','system'].includes(mode)?mode:'system';
    const active=themeMode();document.documentElement.dataset.theme=active;document.documentElement.style.colorScheme=active;
    const button=document.querySelector('#theme-toggle');if(button){button.innerHTML=icons[active==='dark'?'sun':'moon'];button.setAttribute('aria-label','Switch to '+(active==='dark'?'light':'dark')+' mode');button.setAttribute('aria-pressed',String(active==='dark'));}
  }
  const teamHref=id=>`#team/${enc(model.season.id)}/${enc(id)}`;
  const playerHref=p=>`#player/${enc(p.current?p.id:p.name)}`;
  const gameHref=g=>`#${window.GFAPlayoffs.final(g)?'game':'matchup'}/${enc(model.season.id)}/${enc(g.id)}`;
  const image=t=>t?.logo?`<img src="${escape(t.logo)}" alt="" loading="lazy">`:'';
  const number=value=>n(value)===null?'N/A':n(value).toLocaleString('en-US',{maximumFractionDigits:1});
  const heading=(kicker,title,description)=>`<section class="page-head feature-page-head"><div class="eyebrow">${escape(kicker)}</div><h1>${escape(title)}</h1><p>${escape(description)}</p></section>`;
  function nav(active){return `<nav class="feature-nav plus-nav" aria-label="League hub">${[['weekly','This week'],['playoffs','Playoff picture'],['milestones','Milestones'],['player-cards','Player cards'],['graphics','Matchup graphics'],['my-team','My team']].map(([page,label])=>`<a href="#${page}/${enc(model.season.id)}"${active===page?' aria-current="page"':''}>${label}</a>`).join('')}</nav>`;}
  function buildSearchIndex(data){
    const people=data.people.map(p=>({type:'player',id:p.id,name:p.name,aliases:[...new Set([...(p.aliases||[]),...data.history.filter(row=>row.playerId===p.id).flatMap(row=>row.rows.map(source=>source['Player Name'])).filter(Boolean)])],person:p,current:p.current}));
    const teams=data.season.teams.map(t=>({type:'team',id:t.id,name:t.name,aliases:[t.id.replaceAll('-',' '),...(t.id==='pink-kangaroos'?['PK']:t.id==='pink-flamingos'?['PF']:[])],team:t,current:true}));
    return [...teams,...people];
  }
  function search(query,type='all',era='all',index=searchIndex){
    const q=normalize(query),words=q.split(/\s+/).filter(Boolean);
    if(!q)return [];
    return index.filter(item=>(type==='all'||item.type===type)&&(era==='all'||item.current)).map(item=>{
      const names=[item.name,...item.aliases].map(normalize),matches=names.filter(name=>words.every(word=>name.includes(word)));
      if(!matches.length)return null;
      const score=matches.some(name=>name===q)?100:matches.some(name=>name.startsWith(q))?80:40;
      return {...item,score:score+(item.current?1:0),matchedAlias:item.aliases.find(alias=>words.every(word=>normalize(alias).includes(word)))};
    }).filter(Boolean).sort((a,b)=>b.score-a.score||a.name.localeCompare(b.name));
  }
  function searchPage(parts){
    const query=parts[2]||'';
    document.querySelector('main').innerHTML=heading('FIND YOUR LEAGUE','One search. Every era.','Find players, confirmed aliases, and Season I teams.')+`<div class="wrap search-page"><form id="league-search-form" class="search-form"><label for="league-search-input">Search GFA</label><div><input type="search" id="league-search-input" value="${escape(query)}" placeholder="Player, team, or old name…" autocomplete="off"><button class="btn" type="submit">Search</button></div></form><div class="search-options"><label>Show <select id="search-kind"><option value="all">Players and teams</option><option value="player">Players</option><option value="team">Teams</option></select></label><label>Era <select id="search-era"><option value="all">Every era</option><option value="current">Season ${escape(model.season.id)}</option></select></label></div><p id="league-search-count" class="feature-note" role="status"></p><div id="league-search-results"></div></div>`;
    const draw=()=>{
      const q=document.querySelector('#league-search-input').value,results=search(q,document.querySelector('#search-kind').value,document.querySelector('#search-era').value);
      document.querySelector('#league-search-count').textContent=q?`${results.length} ${results.length===1?'match':'matches'}${results.length>30?' · Showing the first 30':''}`:'Search current players, historical players, teams, and confirmed aliases.';
      document.querySelector('#league-search-results').innerHTML=!q?`<div class="search-suggestions">${['CSN','Lunar','Cole','Pink Kangaroos'].map(name=>`<a href="#search/${enc(model.season.id)}/${enc(name)}">${escape(name)}</a>`).join('')}</div>`:results.length?`<div class="search-result-grid">${results.slice(0,30).map(result=>{
        const p=result.person,t=result.team||model.team(p?.teamId),portrait=p?.portrait||p?.model;
        return `<a class="search-result" href="${result.type==='team'?teamHref(t.id):playerHref(p)}"><span class="search-result-art">${result.type==='team'?image(t):portrait?`<img src="${escape(portrait)}" alt="" loading="lazy">`:`<b>${escape(p.name.replace(/^\[[^\]]+\]\s*/,'').slice(0,2).toUpperCase())}</b>`}</span><span><small>${result.type==='team'?'TEAM':result.current?'SEASON '+escape(model.season.id)+' PLAYER':'PLAYER ARCHIVE'}</small><strong>${escape(result.name)}</strong><span>${escape(result.type==='team'?'Season '+model.season.id:t?.name||'GFA archive')}</span>${result.matchedAlias&&normalize(result.matchedAlias)!==normalize(result.name)?`<em>Also known as ${escape(result.matchedAlias)}</em>`:''}</span></a>`;
      }).join('')}</div>`:'<section class="league-feature-card feature-empty"><h2>No matches yet</h2><p>Try a player’s current name, a confirmed alias, or a team name.</p></section>';
    };
    document.querySelector('#league-search-input').oninput=draw;document.querySelector('#search-kind').onchange=draw;document.querySelector('#search-era').onchange=draw;
    document.querySelector('#league-search-form').onsubmit=e=>{e.preventDefault();const q=document.querySelector('#league-search-input').value.trim();const target=`#search/${enc(model.season.id)}/${enc(q)}`;if(location.hash===target)draw();else location.hash=target;};
    draw();document.title='Search players and teams | GFA';
  }
  function weeklySummary(data,week){
    const scheduled=data.season.games.filter(g=>Number(g.week)===Number(week)),decisions=scheduled.filter(window.GFAPlayoffs.final),played=decisions.filter(g=>!window.GFAPlayoffs.awarded(g)&&g.statsStatus!=='void');
    const logs=data.logs.filter(log=>played.some(g=>g.id===log.gameId)),groups=new Map();
    for(const log of logs){const id=log.playerId||'source:'+normalize(log.sourceName);if(!groups.has(id))groups.set(id,{id,player:data.person(log.playerId),sourceName:log.sourceName,logs:[],teams:new Set()});const row=groups.get(id);row.logs.push(log.stats);row.teams.add(log.teamId);}
    const players=[...groups.values()].map(row=>({...row,teams:[...row.teams],stats:window.GFAFeatures.combine(row.logs)}));
    const byMargin=[...played].sort((a,b)=>Math.abs(a.homeScore-a.awayScore)-Math.abs(b.homeScore-b.awayScore)||a.id.localeCompare(b.id));
    return {week,scheduled,decisions,played,players,awarded:decisions.filter(window.GFAPlayoffs.awarded),pending:scheduled.length-decisions.length,points:played.reduce((total,g)=>total+Number(g.homeScore)+Number(g.awayScore),0),closest:byMargin[0]||null,biggest:byMargin.at(-1)||null,shootout:[...played].sort((a,b)=>(b.homeScore+b.awayScore)-(a.homeScore+a.awayScore)||a.id.localeCompare(b.id))[0]||null};
  }
  const resultText=g=>`${model.team(g.awayTeamId)?.name} ${g.awayScore} · ${model.team(g.homeTeamId)?.name} ${g.homeScore}`;
  function weeklyPage(parts){
    const selected=Number(parts[2])||model.activeWeek().number,weeks=model.season.schedule.weeks,week=weeks.find(w=>w.number===selected)||weeks[0],data=weeklySummary(model,week.number),complete=data.pending===0&&data.scheduled.length>0;
    const awards=(content.weeklyAwards||[]).filter(award=>award.week===week.number);
    const feature=(label,g)=>g?`<a class="weekly-game-feature" href="${gameHref(g)}"><span>${label}</span><div>${[g.awayTeamId,g.homeTeamId].map(id=>`<span class="weekly-team-logo">${image(model.team(id))}</span>`).join('')}</div><h3>${escape(resultText(g))}</h3><p>${label==='Closest finish'?Math.abs(g.homeScore-g.awayScore)+'-point margin':label==='Highest-scoring game'?(g.homeScore+g.awayScore)+' combined points':Math.abs(g.homeScore-g.awayScore)+'-point margin'}</p></a>`:'';
    const standouts=['Pass Yards','Rec Yards','Sacks','Tackles','INTs','Blocks'].map(key=>{
      const sorted=data.players.filter(row=>n(row.stats[key])!==null&&n(row.stats[key])>0).sort((a,b)=>n(b.stats[key])-n(a.stats[key])||(a.player?.name||a.sourceName).localeCompare(b.player?.name||b.sourceName));
      if(!sorted.length)return '';
      const top=sorted[0],tied=sorted.filter(row=>row.stats[key]===top.stats[key]);
      return `<section class="weekly-stat-leader"><span>${escape(metricNames[key])}</span><strong>${number(top.stats[key])}</strong>${tied.map(row=>`<div>${row.player?`<a href="${playerHref(row.player)}">${escape(row.player.name)}</a>`:escape(row.sourceName)}<small>${escape(row.teams.map(id=>model.team(id)?.name).join(' / '))}</small></div>`).join('')}</section>`;
    }).join('');
    document.querySelector('main').innerHTML=heading(`SEASON ${model.season.id} · WEEK ${week.number}`,complete?'The week in review.':'This week in GFA.',complete?'The results and performances that shaped the week.':'Follow the week as official results are recorded.')+nav('weekly')+`<div class="wrap"><div class="plus-page-toolbar"><label>Week <select id="weekly-selector">${weeks.map(w=>`<option value="${w.number}"${w.number===week.number?' selected':''}>Week ${w.number}</option>`).join('')}</select></label><span class="plus-status">${complete?'COMPLETE':data.decisions.length?'IN PROGRESS':'RESULTS PENDING'}</span></div><div class="plus-summary-grid">${[[data.decisions.length+' / '+data.scheduled.length,'Results recorded'],[data.pending,'Games remaining'],[data.points.toLocaleString('en-US'),'Recorded points'],[data.awarded.length,'Awarded decisions']].map(([value,label])=>`<div><strong>${value}</strong><span>${label}</span></div>`).join('')}</div><p class="plus-explanation">${data.decisions.length?`${data.decisions.length} of ${data.scheduled.length} matchups have a recorded decision.${data.awarded.length?' Awarded decisions count in standings; their voided game statistics are excluded.':''}`:'The matchups are set. This page updates as results are recorded.'}</p>${data.played.length?`<div class="weekly-game-features">${feature('Closest finish',data.closest)}${feature('Largest winning margin',data.biggest)}${feature('Highest-scoring game',data.shootout)}</div>`:''}<div class="feature-section-heading"><div><span class="feature-kicker">FROM THE RECORDED GAME LOGS</span><h2>Statistical standouts</h2></div></div>${standouts?`<div class="weekly-stat-grid">${standouts}</div>`:'<section class="league-feature-card feature-empty"><p>Player performances will appear after game statistics are recorded.</p></section>'}<section class="weekly-awards league-feature-card"><div class="feature-card-head"><h2>Official Players of the Week</h2></div>${awards.length?`<div class="weekly-award-grid">${awards.map(award=>{const p=model.person(award.playerId);return `<article><span>${escape(award.label)}</span><h3>${p?`<a href="${playerHref(p)}">${escape(p.name)}</a>`:escape(award.name||'Winner pending')}</h3><p>${escape(award.note||'Official league selection')}</p></article>`;}).join('')}</div>`:'<p class="feature-note">Winners have not been announced. Statistical standouts above are separate from official awards.</p>'}</section><div class="feature-section-heading"><h2>Every result</h2><a class="text-link" href="#games/${enc(model.season.id)}">Full schedule</a></div><div class="weekly-results">${data.decisions.length?data.decisions.map(g=>`<a href="${gameHref(g)}"><span>GAME ${(g.round-1)%3+1}</span><strong>${window.GFAPlayoffs.awarded(g)?escape(model.team(g.winnerTeamId)?.name)+' · Awarded win':escape(resultText(g))}</strong><small>${window.GFAPlayoffs.awarded(g)?'League ruling':'Box score'}</small></a>`).join(''):'<p class="feature-note">No results recorded for this week yet.</p>'}</div></div>`;
    document.querySelector('#weekly-selector').onchange=e=>{location.hash=`weekly/${enc(model.season.id)}/${e.target.value}`;};document.title=`Week ${week.number} recap | GFA`;
  }
  function playoffPage(){
    const picture=window.GFAPlayoffs.table(model.season,content.playoffs||window.GFAPlayoffs.format),rows=picture.rows;
    const seed=row=>row.seed||`${row.seedFrom}–${row.seedTo}`;
    const quarterfinals=picture.pairings.map(pair=>`<section class="playoff-pairing"><span>QUARTERFINAL</span>${pair.map(slot=>`<div><b>${slot.seed}</b><span class="playoff-pairing-logo">${slot.team?image(slot.team):''}</span><strong>${slot.team?`<a href="${teamHref(slot.team.id)}">${escape(slot.team.name)}</a>`:`<span>Tiebreak pending<small>${escape(slot.contenders.map(t=>t.name).join(' / '))}</small></span>`}</strong></div>`).join('')}</section>`).join('');
    document.querySelector('main').innerHTML=heading('EIGHT TEAMS. ONE TITLE.','The playoff picture.','Eight seeds. No byes. Every game changes the race.')+nav('playoffs')+`<div class="wrap"><div class="playoff-format"><strong>8 QUALIFY</strong><span>1 vs 8 · 2 vs 7 · 3 vs 6 · 4 vs 5</span><span>Single league · No divisions</span></div><div class="feature-section-heading"><div><span class="feature-kicker">${picture.complete?'REGULAR SEASON COMPLETE':'IF THE SEASON ENDED TODAY'}</span><h2>${picture.complete?'Quarterfinal field':'Projected quarterfinals'}</h2></div></div><div class="playoff-pairings">${quarterfinals}</div><p class="plus-explanation">${picture.complete?'The regular-season results are complete.':'These are current projections. Teams have played different numbers of games, and seeds can change.'} Unresolved tiebreaks stay pending.</p><section class="league-feature-card"><div class="table-scroll"><table class="playoff-table" data-sort-id="playoff-race"><thead><tr><th>SEED</th><th>TEAM</th><th>W</th><th>L</th><th>T</th><th>PCT</th><th>LEFT</th><th>STATUS</th><th>SOV</th><th>SOS</th><th>TIEBREAK</th><th scope="col" data-sort-disabled="true">LAST 5</th></tr></thead><tbody>${rows.map(row=>`<tr class="playoff-row${row.seedFrom===picture.format.qualifiers+1?' playoff-cutline':''}" data-playoff-zone="${row.projected}"><td>${seed(row)}</td><td><a href="${teamHref(row.id)}">${escape(row.team.name)}</a><small>${row.projected==='field'?'Projected field':row.projected==='cutline-tie'?'Playoff cut-line tie':'Chasing the field'}</small></td><td>${row.w}</td><td>${row.l}</td><td>${row.t}</td><td data-sort-value="${window.GFAPlayoffs.percentage(row.pct)}">${window.GFAPlayoffs.percentage(row.pct).toFixed(3)}</td><td>${row.remaining}</td><td>${escape(row.status)}</td><td data-sort-value="${window.GFAPlayoffs.percentage(row.sov)}">${window.GFAPlayoffs.percentage(row.sov).toFixed(3)}</td><td data-sort-value="${window.GFAPlayoffs.percentage(row.sos)}">${window.GFAPlayoffs.percentage(row.sos).toFixed(3)}</td><td>${escape(row.tieReason)}</td><td>${window.GFAFeatures.form(row.id)}</td></tr>`).join('')}</tbody></table></div></section><details class="playoff-rules league-feature-card"><summary>How playoff seeds are decided</summary><div><p>Winning percentage comes first; a tie counts as half a win. GFA uses the NFL wild-card sequence across one league, so division and conference filters are omitted.</p><ol>${window.GFAPlayoffs.steps.map(step=>`<li>${escape(step)}</li>`).join('')}</ol><p>With three or more tied teams, head-to-head applies as a sweep. Tiebreakers restart after the group narrows, and again for the next seed. Combined points ranking adds league rank in points scored and points allowed; lower is better. Missing net-TD data or an unrecorded coin toss leaves a tie unresolved.</p><p>SOV is opponents’ combined winning percentage in wins; SOS uses all recorded opponents. Awarded wins count in records. Voided points and statistics stay excluded.</p><p>“Clinched” and “Eliminated” appear only when win bounds guarantee that outcome. “Undecided” makes no guarantee. A projected seed is not a clinched berth.</p><a href="https://www.nfl.com/standings/tie-breaking-procedures" target="_blank" rel="noopener noreferrer">NFL tiebreaking reference</a></div></details></div>`;
    document.title='Playoff picture | GFA';
  }
  const milestoneTargets={
    'Pass Yards':[1000,2500,5000,10000,15000,20000,30000,50000],
    'Pass TDs':[10,25,50,100,200,300,500],
    Receptions:[25,50,100,150,200,300,500,1000],
    'Rec Yards':[500,1000,2500,5000,10000,15000,20000],
    'Rec TDs':[5,10,25,50,100,150,200],
    'Rush Yards':[250,500,1000,2500,5000,10000],
    'Rush TDs':[5,10,25,50,100],Tackles:[50,100,250,500,1000,2000],
    Sacks:[5,10,25,50,100,200,300],INTs:[5,10,25,50,100,200],Blocks:[100,250,500,1000,2500,5000,10000]
  };
  function milestonesFor(data,id,scope='career'){
    const stats=data.stats(id,scope);
    return Object.entries(milestoneTargets).map(([key,targets])=>{
      const value=n(stats?.[key]),known=value!==null,last=targets.at(-1),step=last-targets.at(-2),next=known?(targets.find(goal=>goal>value)||last+step*(Math.floor((value-last)/step)+1)):targets[0];
      return {key,value,known,next,reached:known?[...targets].reverse().find(goal=>goal<=value)||null:null,remaining:known?next-value:null,progress:known?Math.max(0,Math.min(1,value/next)):null};
    });
  }
  function milestoneCard(item){
    return `<section class="milestone-card"><span>${escape(metricNames[item.key])}</span><div><strong>${item.known?number(item.value):'N/A'}</strong><small>/ ${number(item.next)}</small></div>${item.known?`<progress max="${item.next}" value="${Math.max(0,item.value)}" aria-label="${escape(metricNames[item.key])}: ${number(item.value)} of ${number(item.next)}"></progress>`:'<div class="milestone-unavailable" aria-label="Incomplete total"></div>'}<p>${item.known?`${number(item.remaining)} to the next milestone`:'A complete total is not available.'}</p>${item.reached?`<span class="milestone-reached">${number(item.reached)} reached</span>`:''}</section>`;
  }
  function milestonesPage(parts){
    const p=model.person(parts[2])||model.person('csn')||model.people[0],scope=parts[3]==='current'&&p.current?'current':'career';
    const groups={All:Object.keys(milestoneTargets),Passing:['Pass Yards','Pass TDs'],Receiving:['Receptions','Rec Yards','Rec TDs'],Rushing:['Rush Yards','Rush TDs'],Defense:['Tackles','Sacks','INTs'],Blocking:['Blocks']};
    document.querySelector('main').innerHTML=heading('THE NEXT MILESTONE','Keep climbing.','Track the next landmark in a player’s season or career.')+nav('milestones')+`<div class="wrap"><div class="milestone-controls league-feature-card"><label>Player <select id="milestone-player">${model.people.map(person=>`<option value="${escape(person.id)}"${person.id===p.id?' selected':''}>${escape(person.name)}${person.current?'':' · Archive'}</option>`).join('')}</select></label><label>Timeframe <select id="milestone-scope"><option value="career"${scope==='career'?' selected':''}>Career · regular season</option><option value="current"${!p.current?' disabled':''}${scope==='current'?' selected':''}>Season ${escape(model.season.id)}</option></select></label><label>Category <select id="milestone-category">${Object.keys(groups).map(group=>`<option>${group}</option>`).join('')}</select></label><a class="text-link" href="${playerHref(p)}">View player</a></div><div class="milestone-player-heading"><h2>${escape(p.name)}</h2><p>${scope==='career'?'Career · Seasons 1–4 and Season '+escape(model.season.id):'Season '+escape(model.season.id)}</p></div><div id="milestone-grid" class="milestone-grid"></div><p class="plus-explanation">Milestones use complete recorded totals. Unknown TD splits stay unavailable. Career milestones include the active regular season once.</p></div>`;
    const draw=()=>{const group=document.querySelector('#milestone-category').value||'All';document.querySelector('#milestone-grid').innerHTML=milestonesFor(model,p.id,scope).filter(item=>groups[group].includes(item.key)).map(milestoneCard).join('');};
    ['player','scope'].forEach(key=>document.querySelector('#milestone-'+key).onchange=()=>{location.hash=`milestones/${enc(model.season.id)}/${enc(document.querySelector('#milestone-player').value)}/${enc(document.querySelector('#milestone-scope').value)}`;});document.querySelector('#milestone-category').onchange=draw;draw();document.title=`${p.name} milestones | GFA`;
  }
  function profileMilestones(id){
    if(!model)return '';const p=model.person(id);if(!p)return '';
    const keys=p.position==='QB'?['Pass Yards','Pass TDs','Rush Yards']:['OL','LINE'].includes(p.position)?['Blocks','Sacks','Tackles']:p.position==='RB'?['Rush Yards','Rush TDs','Receptions']:['Receptions','Rec Yards','Rec TDs'];
    const rows=milestonesFor(model,p.id).filter(item=>keys.includes(item.key));
    return `<section class="athlete-card profile-milestones"><div class="athlete-card-heading"><h2>Next career milestones</h2><a class="text-link" href="#milestones/${enc(model.season.id)}/${enc(p.id)}/career">View all</a></div><div class="profile-milestone-grid">${rows.map(milestoneCard).join('')}</div><p class="athlete-data-note athlete-rate-note">Based on complete recorded career totals, including Season ${escape(model.season.id)}.</p></section>`;
  }
  function followButton(id){
    if(!model)return '';const following=favorite()?.id===id;
    return `<button class="follow-team-button${following?' is-following':''}" type="button" data-follow-team="${escape(id)}" aria-pressed="${following}">${icons.star}<span>${following?'Following team':'Follow team'}</span></button>`;
  }
  function setFavorite(id){
    storage.write(teamKey,model.team(id)?id:null);updateFollowButtons();
  }
  function updateFollowButtons(){
    const selected=favorite();
    document.querySelectorAll('[data-follow-team]').forEach(button=>{const following=button.dataset.followTeam===selected?.id;button.classList.toggle('is-following',following);button.setAttribute('aria-pressed',String(following));const label=button.querySelector('span');if(label)label.textContent=following?'Following team':'Follow team';});
    const link=document.querySelector('#my-team-link');if(link){link.setAttribute('title',selected?'Following '+selected.name:'Choose a team to follow');link.classList.toggle('has-followed-team',Boolean(selected));}
  }
  function favoriteHome(){
    const t=favorite();if(!t)return '';
    const stats=model.teamTotals.find(row=>row.id===t.id)?.stats,next=model.season.games.filter(g=>!window.GFAPlayoffs.final(g)&&[g.homeTeamId,g.awayTeamId].includes(t.id)).sort((a,b)=>a.week-b.week||a.round-b.round)[0];
    return `<section class="favorite-home"><span class="favorite-home-logo">${image(t)}</span><div><span>YOUR TEAM</span><h2>${escape(t.name)} <small>${stats.Wins}–${stats.Losses}${stats.Ties?'–'+stats.Ties:''}</small></h2><p>${next?'Next: '+escape(model.team(next.homeTeamId===t.id?next.awayTeamId:next.homeTeamId)?.name)+' · Week '+next.week:'No upcoming games scheduled'}</p></div><a class="btn" href="#my-team/${enc(model.season.id)}">Your team hub</a></section>`;
  }
  function myTeamPage(){
    const t=favorite();
    const controls=`<section class="my-team-settings league-feature-card"><label>Follow a team <select id="followed-team"><option value="">Choose your team</option>${model.season.teams.map(team=>`<option value="${escape(team.id)}"${team.id===t?.id?' selected':''}>${escape(team.name)}</option>`).join('')}</select></label><label>Appearance <select id="appearance-mode">${[['system','Use device theme'],['light','Light'],['dark','Dark']].map(([value,label])=>`<option value="${value}"${currentTheme===value?' selected':''}>${label}</option>`).join('')}</select></label><p>Team and appearance preferences are saved on this device.</p></section>`;
    let body='<section class="league-feature-card feature-empty"><h2>Your team, first.</h2><p>Choose a team above to bring its matchups, results, and players together.</p></section>';
    if(t){
      const row=model.teamTotals.find(row=>row.id===t.id),stats=row.stats,games=model.season.games.filter(g=>[g.homeTeamId,g.awayTeamId].includes(t.id)),upcoming=games.filter(g=>!window.GFAPlayoffs.final(g)).sort((a,b)=>a.week-b.week||a.round-b.round).slice(0,3),recent=model.teamGames(t.id).slice(-3).reverse(),roster=sortRoster(model.people.filter(p=>p.current&&p.teamId===t.id)),seed=window.GFAPlayoffs.table(model.season,content.playoffs).rows.find(r=>r.id===t.id);
      const fixture=g=>{const opponent=model.team(g.homeTeamId===t.id?g.awayTeamId:g.homeTeamId),done=window.GFAPlayoffs.final(g),official=window.GFAPlayoffs.awarded(g);return `<a class="my-team-game" href="${gameHref(g)}"><span class="my-team-game-logo">${image(opponent)}</span><span><b>${g.homeTeamId===t.id?'vs.':'at'} ${escape(opponent.name)}</b><small>Week ${g.week} · ${done?official?'Awarded decision':'Final':'Kickoff time TBA'}</small></span><strong>${done?official?model.outcome(g,t.id):`${g.homeTeamId===t.id?g.homeScore:g.awayScore}–${g.homeTeamId===t.id?g.awayScore:g.homeScore}`:'Preview'}</strong></a>`;};
      body=`<section class="my-team-banner" style="--followed-color:${escape(t.colors.primary)}"><span>${image(t)}</span><div><small>YOUR TEAM · SEASON ${escape(model.season.id)}</small><h2>${escape(t.name)}</h2><p>${stats.Wins}–${stats.Losses}${stats.Ties?'–'+stats.Ties:''} · Projected seed ${seed.seed||seed.seedFrom+'–'+seed.seedTo}</p><a class="text-link" href="${teamHref(t.id)}">Full team page</a>${window.GFAFeatures.form(t.id)}</div>${followButton(t.id)}</section><div class="plus-summary-grid">${[['Total Yards','Offensive yards'],['Yards Allowed','Yards allowed'],['Sacks','Sacks'],['Point Differential','Point differential']].map(([key,label])=>`<div><strong>${number(stats[key])}</strong><span>${label}</span></div>`).join('')}</div><div class="feature-two-column"><section class="league-feature-card"><div class="feature-card-head"><h2>Up next</h2></div>${upcoming.length?upcoming.map(fixture).join(''):'<p class="feature-note">No upcoming matchups scheduled.</p>'}</section><section class="league-feature-card"><div class="feature-card-head"><h2>Recent results</h2></div>${recent.length?recent.map(fixture).join(''):'<p class="feature-note">No results recorded yet.</p>'}</section></div><section class="league-feature-card"><div class="feature-card-head"><h2>Your players</h2><a class="text-link" href="${teamHref(t.id)}">Full roster</a></div><div class="my-team-players">${roster.map(p=>`<a href="${playerHref(p)}"><span>${escape(p.position||'PLAYER')}</span><strong>${escape(p.name)}</strong></a>`).join('')}</div><p class="feature-note">Current roster shown. Team statistics come from recorded game snapshots and remain with the team after transfers.</p></section>`;
    }
    document.querySelector('main').innerHTML=heading('YOUR TEAM. YOUR VIEW.','Make it yours.','Follow the games, results, and players you care about.')+nav('my-team')+`<div class="wrap">${controls}${body}</div>`;
    document.querySelector('#followed-team').onchange=e=>{setFavorite(e.target.value);myTeamPage();enhancePage('my-team',['my-team',model.season.id]);};
    document.querySelector('#appearance-mode').onchange=e=>{storage.write(themeKey,e.target.value);applyTheme(e.target.value);};
    document.title=t?`${t.name} | My team | GFA`:'My team | GFA';
  }
  const graphicFormats={square:{width:1080,height:1080,label:'Square · 1080 × 1080'},story:{width:1080,height:1350,label:'Portrait · 1080 × 1350'},landscape:{width:1920,height:1080,label:'Landscape · 1920 × 1080'}};
  function wrapText(text,max=18){
    const words=String(text).split(/\s+/).flatMap(word=>word.length>max?Array.from({length:Math.ceil(word.length/max)},(_,i)=>word.slice(i*max,(i+1)*max)):[word]),lines=[''];
    for(const word of words){const last=lines.length-1;if(lines[last]&&(lines[last]+' '+word).length>max)lines.push(word);else lines[last]+=(lines[last]?' ':'')+word;}
    return lines;
  }
  function graphicSVG(data,g,formatName='square',headline='',embedded={}){
    const size=graphicFormats[formatName]||graphicFormats.square,{width:w,height:h}=size,teams=[data.team(g.awayTeamId),data.team(g.homeTeamId)],done=window.GFAPlayoffs.final(g),official=window.GFAPlayoffs.awarded(g),mid=h*.47,logoSize=Math.min(w*.32,h*.33),scoreY=h-205;
    const color=t=>/^#[0-9a-f]{3}(?:[0-9a-f]{3})?$/i.test(t.colors?.primary||'')?t.colors.primary:'#ed243d';
    const titleText=(headline|| (official?'LEAGUE RULING':done?g.overtime?'FINAL SCORE · OT':'FINAL SCORE':'THE MATCHUP')).slice(0,48).toUpperCase(),titleLines=wrapText(titleText,w>1080?44:28).slice(0,2);
    const timestamp=g.date&&Number.isFinite(Date.parse(g.date))?new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'}).format(new Date(g.date)):'Kickoff time TBA';
    const teamTotals=data.teamTotals;
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${escape(teams[0].name)} versus ${escape(teams[1].name)}"><title>${escape(teams[0].name)} vs ${escape(teams[1].name)} · Week ${g.week}</title><defs><linearGradient id="graphic-away"><stop stop-color="${color(teams[0])}" stop-opacity=".28"/><stop offset="1" stop-color="#07152d" stop-opacity="0"/></linearGradient><linearGradient id="graphic-home"><stop stop-color="#07152d" stop-opacity="0"/><stop offset="1" stop-color="${color(teams[1])}" stop-opacity=".28"/></linearGradient><filter id="graphic-shadow"><feDropShadow dx="0" dy="15" stdDeviation="16" flood-opacity=".4"/></filter></defs><rect width="${w}" height="${h}" fill="#07152d"/><rect width="${w}" height="${h}" fill="url(#graphic-away)"/><rect width="${w}" height="${h}" fill="url(#graphic-home)"/>${Array.from({length:9},(_,i)=>`<line x1="${w*(i+1)/10}" y1="0" x2="${w*(i+1)/10-w*.14}" y2="${h}" stroke="#fff" stroke-opacity=".04"/>`).join('')}<rect x="56" y="58" width="52" height="5" fill="#ed243d"/><text x="125" y="69" font-family="Arial,sans-serif" font-size="22" font-weight="700" letter-spacing="5" fill="#dce6f5">GFA SEASON ${escape(data.season.id)} · WEEK ${g.week}</text>${titleLines.map((line,i)=>`<text x="${w/2}" y="${160+i*52}" text-anchor="middle" font-family="Arial,sans-serif" font-size="${w>1080?64:44}" font-weight="900" letter-spacing="-1" fill="#fff">${escape(line)}</text>`).join('')}<text x="${w/2}" y="${mid+20}" text-anchor="middle" font-family="Arial,sans-serif" font-size="42" font-weight="900" fill="#91a4c3">VS</text>${teams.map((t,i)=>{
      const x=w*(i ? .75 : .25),stats=teamTotals.find(row=>row.id===t.id)?.stats,label=official?(g.winnerTeamId===t.id?'W':'L'):done?String(i?g.homeScore:g.awayScore):`${stats?.Wins||0}–${stats?.Losses||0}${stats?.Ties?'–'+stats.Ties:''}`,names=wrapText(t.name.toUpperCase(),w>1080?24:16).slice(0,2);
      return `<image href="${escape(embedded[t.id]||t.logo)}" x="${x-logoSize/2}" y="${mid-logoSize/2}" width="${logoSize}" height="${logoSize}" preserveAspectRatio="xMidYMid meet" filter="url(#graphic-shadow)"/>${names.map((name,j)=>`<text x="${x}" y="${mid+logoSize*.64+j*52}" text-anchor="middle" font-family="Arial,sans-serif" font-size="${w>1080?58:44}" font-weight="900" fill="#fff">${escape(name)}</text>`).join('')}<text x="${x}" y="${scoreY}" text-anchor="middle" font-family="Arial,sans-serif" font-size="${done?96:48}" font-weight="900" fill="#fff">${escape(label)}</text><text x="${x}" y="${scoreY+38}" text-anchor="middle" font-family="Arial,sans-serif" font-size="18" font-weight="700" letter-spacing="3" fill="#b0c1da">${official?'AWARDED RESULT':done?'FINAL':(i?'HOME':'AWAY')+' · RECORD'}</text>`;
    }).join('')}<line x1="56" y1="${h-115}" x2="${w-56}" y2="${h-115}" stroke="#fff" stroke-opacity=".22"/><text x="56" y="${h-61}" font-family="Arial,sans-serif" font-size="20" font-weight="700" letter-spacing="2" fill="#c4d2e6">OFFICIALGFA.COM</text><text x="${w-56}" y="${h-61}" text-anchor="end" font-family="Arial,sans-serif" font-size="18" fill="#b0c1da">${escape(done?official?'League decision':'Recorded final result':timestamp)}</text></svg>`;
  }
  async function inlineImages(paths){
    const embedded={};
    await Promise.all([...new Set(paths)].map(async path=>{const response=await fetch(path);if(!response.ok)throw Error('Image unavailable');const blob=await response.blob();embedded[path]=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(blob);});}));
    return embedded;
  }
  async function downloadSVG(svg,size,filename){
    const source=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml;charset=utf-8'})),img=new Image();
    try{
      await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=reject;img.src=source;});
      const canvas=document.createElement('canvas');canvas.width=size.width;canvas.height=size.height;canvas.getContext('2d').drawImage(img,0,0);
      const png=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));if(!png)throw Error('Export unavailable');
      const output=URL.createObjectURL(png),link=document.createElement('a');link.href=output;link.download=filename;link.hidden=true;document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(output),1000);
    }finally{URL.revokeObjectURL(source);}
  }
  async function downloadGraphic(){
    const button=document.querySelector('#download-graphic'),status=document.querySelector('#graphic-download-status'),g=model.season.games.find(g=>g.id===document.querySelector('#graphic-game').value),formatName=document.querySelector('#graphic-format').value,headline=document.querySelector('#graphic-headline').value;
    button.disabled=true;status.textContent='Preparing your PNG…';
    try{
      const images=await inlineImages([g.awayTeamId,g.homeTeamId].map(id=>model.team(id).logo)),embedded=Object.fromEntries([g.awayTeamId,g.homeTeamId].map(id=>[id,images[model.team(id).logo]])),size=graphicFormats[formatName];
      await downloadSVG(graphicSVG(model,g,formatName,headline,embedded),size,`gfa-week-${g.week}-${g.awayTeamId}-vs-${g.homeTeamId}-${formatName}.png`);status.textContent=`PNG downloaded · ${size.width} × ${size.height}`;
    }catch(error){status.textContent='The PNG could not be created. Please try again.';console.error(error);}finally{button.disabled=false;}
  }
  function graphicsPage(parts){
    const selected=model.season.games.find(g=>g.id===parts[2])||model.featured()||model.season.games[0];if(!selected)return;
    document.querySelector('main').innerHTML=heading('BUILT FOR THE MATCHUP.','Make it official.','Create a shareable graphic with the league’s logos and recorded results.')+nav('graphics')+`<div class="wrap graphic-studio"><section class="graphic-controls league-feature-card"><label>Matchup <select id="graphic-game">${model.season.games.map(g=>`<option value="${escape(g.id)}"${g.id===selected.id?' selected':''}>Week ${g.week} · ${escape(model.team(g.awayTeamId)?.name)} vs ${escape(model.team(g.homeTeamId)?.name)}${window.GFAPlayoffs.final(g)?' · Final':''}</option>`).join('')}</select></label><label>Size <select id="graphic-format">${Object.entries(graphicFormats).map(([key,size])=>`<option value="${key}">${size.label}</option>`).join('')}</select></label><label>Headline <input id="graphic-headline" maxlength="48" placeholder="Matchup or final score"></label><button type="button" class="btn" id="download-graphic">Download PNG</button><p id="graphic-download-status" class="feature-note" role="status">Logos and scores come from the selected game. Create a square, portrait, or landscape PNG.</p></section><section class="graphic-preview-frame" aria-label="Matchup graphic preview"><div id="graphic-preview"></div></section></div>`;
    const draw=()=>{const g=model.season.games.find(g=>g.id===document.querySelector('#graphic-game').value);document.querySelector('#graphic-preview').innerHTML=graphicSVG(model,g,document.querySelector('#graphic-format').value,document.querySelector('#graphic-headline').value);document.querySelector('#graphic-download-status').textContent='Logos and scores come from the selected game. Create a square, portrait, or landscape PNG.';};
    ['graphic-game','graphic-format'].forEach(id=>document.querySelector('#'+id).onchange=draw);document.querySelector('#graphic-headline').oninput=draw;document.querySelector('#download-graphic').onclick=downloadGraphic;draw();document.title='Matchup graphic studio | GFA';
  }
  function enhancePage(page,parts){
    if(!model)return;
    document.querySelectorAll('[data-follow-team]').forEach(button=>button.onclick=()=>{const id=button.dataset.followTeam;setFavorite(favorite()?.id===id?'':id);if(page==='my-team'){myTeamPage();enhancePage(page,parts);}});
    updateFollowButtons();
    if(page==='matchup'){
      const target=document.querySelector('.matchup-kickoff');
      if(target&&!target.querySelector('[data-graphic-link]')){const link=document.createElement('a');link.className='btn secondary';link.dataset.graphicLink='true';link.href=`#graphics/${enc(model.season.id)}/${enc(decodeURIComponent(parts[2]||''))}`;link.textContent='Create matchup graphic';target.appendChild(link);}
    }
  }
  function init(season,archive,data={}){
    const existing=window.GFAFeatures.getModel?.();model=existing?.season===season?existing:window.GFAFeatures.createModel(season,archive);content=data;searchIndex=buildSearchIndex(model);
    const tools=document.querySelector('#site-tools');if(tools){tools.innerHTML=`<a class="site-tool" href="#search/${enc(season.id)}" aria-label="Search players and teams">${icons.search}<span>Search</span></a><a class="site-tool" id="my-team-link" href="#my-team/${enc(season.id)}">${icons.star}<span>My team</span></a><button type="button" class="site-tool" id="theme-toggle" aria-label="Switch to dark mode">${icons.moon}</button>`;document.querySelector('#theme-toggle').onclick=()=>{const next=themeMode()==='dark'?'light':'dark';storage.write(themeKey,next);applyTheme(next);};}
    applyTheme();updateFollowButtons();
    window.matchMedia?.('(prefers-color-scheme: dark)').addEventListener?.('change',()=>{if(currentTheme==='system')applyTheme();});
    document.addEventListener('keydown',event=>{if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='k'){event.preventDefault();location.hash=`search/${enc(season.id)}`;}});
  }
  function route(page,parts){
    if(!model)return false;const decoded=parts.map(value=>decodeURIComponent(value));if(decoded[1]!==model.season.id)return false;
    const pages={search:()=>searchPage(decoded),weekly:()=>weeklyPage(decoded),playoffs:playoffPage,milestones:()=>milestonesPage(decoded),'my-team':myTeamPage,graphics:()=>graphicsPage(decoded)};
    if(!pages[page])return false;pages[page]();return true;
  }
  return {init,route,enhancePage,profileMilestones,followButton,favoriteHome,applyTheme,buildSearchIndex,search,weeklySummary,milestonesFor,graphicSVG,graphicFormats,nav,inlineImages,downloadSVG};
})();
