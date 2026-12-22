/* Current-season pages use a separate dataset so Seasons 1–4 stay in the archive.
 * Team: {id,name,logo,colors:{primary,secondary}}.
 * Player: {id,name,aliases:[],teamId,position,positionDetail,additionalRoles:[],number,portrait,model,stats:{...archive stat keys}}.
 * playerPortraits maps normalized player names to portraits, including archived players without a current team.
 * playerProfiles lists named players whose current roster has not been supplied yet.
 * schedule defines weekly playing windows and league breaks; no kickoff time is assumed.
 * Game: {id,week,round,date (ISO 8601 with offset, or null),homeTeamId,awayTeamId,status,
 *        homeScore,awayScore}. A played final requires both scores. An awarded result
 * uses resultType:'awarded', winnerTeamId and statsStatus:'void'; no score is invented.
 * Game log: {playerId (nullable until matched),sourceName,teamId,gameId,stats}; award: {playerId,label,detail}.
 */
window.GFASeason = (() => {
  let season, statPlayers;
  const current = () => season;
  const label = () => season.name;
  const empty = (title, detail) => `<div class="season-empty"><span class="season-empty-mark" aria-hidden="true">${esc(season.id)}</span><h3>${esc(title)}</h3><p>${esc(detail)}</p></div>`;
  const team = id => season.teams.find(t => t.id === id);
  const teamName = id => team(id)?.name || 'Team to be announced';
  const teamHref = id => `#team/${enc(season.id)}/${enc(id)}`;
  const playerHref = p => `#player/${enc(p.id || p.name)}`;
  const gameHref = g => `#game/${enc(season.id)}/${enc(g.id)}`;
  const seasonCategories = () => {
    const groups=window.GFAStats.withPlayerRates({...categories,
      Passing:[...categories.Passing],
      Receiving:['Games Played','Receptions','Rec Yards','Rec TDs','YAC','AVG','Blocks'],
      Rushing:['Games Played','Rush Attempts','Rush Yards','Rush TDs'],
      Blocking:['Games Played','Blocks','Pancakes'],
      Scoring:['Games Played','TDs','Pass TDs','Rec TDs','Rush TDs','Other TDs']});
    groups['All stats']=[...new Set([...Object.values(groups).flat(),'Game Score'])];
    return groups;
  };
  const seasonPrimary=()=>({...primary,Scoring:'Recorded TDs','All stats':'Recorded TDs'});
  const hasValue=value=>value!==null&&value!==undefined&&value!==''&&value!=='—';
  const sourceValue=(stats,key)=>window.GFAStats.playerValue(stats,key);
  const statTitle=key=>window.GFAStats.playerRates[key]?.title||key;
  const periodColumns=['Completions','Attempts','Comp %','Pass Yards','Pass TDs','Pass INTs','Rush Attempts','Rush Yards','Rush TDs','Receptions','Rec Yards','Rec TDs','YAC','Tackles','Sacks','INTs','Blocks','Pancakes'];
  const periodLabels={'Completions':'CMP','Attempts':'ATT','Comp %':'CMP%','Pass Yards':'PASS YDS','Pass TDs':'PASS TD','Pass INTs':'PASS INT','Rush Attempts':'CAR','Rush Yards':'RUSH YDS','Rush TDs':'RUSH TD','Receptions':'REC','Rec Yards':'REC YDS','Rec TDs':'REC TD','YAC':'YAC','Tackles':'TKL','Sacks':'SACK','INTs':'DEF INT','Blocks':'BLK','Pancakes':'PAN'};
  const periodValue=(stats,key)=>stats?.[key]===null||stats?.[key]===undefined?'N/A':key==='Comp %'?esc(stats[key]):fmt(stats[key],key);
  const sessionTitle=game=>game.overtime?'Regulation and overtime':'Before and after restart';
  function playerPeriods(logs,playerId){
    return logs.flatMap(log=>{const game=season.games.find(g=>g.id===log.gameId);if(!game?.statParts?.length)return [];const other=game.homeTeamId===log.teamId?game.awayTeamId:game.homeTeamId;return [`<details class="player-periods"><summary>${esc(sessionTitle(game))} · ${esc(teamName(other))} · Week ${game.week}</summary><p>One game appearance. Combined totals stay N/A when a source value was cut off; the supplied session values remain below.</p><div class="table-scroll"><table><thead><tr><th>SESSION</th>${periodColumns.map(key=>`<th><abbr title="${esc(statTitle(key))}">${esc(periodLabels[key])}</abbr></th>`).join('')}</tr></thead><tbody>${game.statParts.map(part=>{const row=part.gameLogs.find(row=>row.playerId===playerId);return row?`<tr><th scope="row">${esc(part.label)}</th>${periodColumns.map(key=>`<td>${periodValue(row.stats,key)}</td>`).join('')}</tr>`:'';}).join('')}</tbody></table></div></details>`];}).join('');
  }
  const sortValue=(stats,key)=>sourceValue(stats,key)??stats?.partialBlocking?.[key];
  const sortAttribute=(stats,key)=>window.GFAStats.isPlayerRate(key)||stats?.partialBlocking?.[key]!=null?` data-sort-value="${sortValue(stats,key)??''}"`:'';
  const blockingHint=(cols,stats)=>cols.some(key=>stats?.partialBlocking?.[key]!=null)
    ?`<p class="athlete-data-note">${esc(window.GFAStats.blockingNote)}</p>`:'';
  const playerRateKeys=position=>{
    const groups=window.GFAStats.playerRateGroups;
    return position==='QB'?[...groups.Passing,'Rush Yards/Game']:['OL','LINE'].includes(position)?[...groups.Blocking,...groups.Defense]:position==='RB'?[...groups.Rushing,...groups.Receiving]:[...groups.Receiving,...groups.Defense];
  };

  const statCell=(stats,key,allowCombined=false,format=fmt)=>{
    const value=sourceValue(stats,key);
    const minimum=stats?.partialBlocking?.[key];
    if(minimum!=null)return `<abbr title="At least ${format(minimum,key)} ${key.toLowerCase()} recorded">${format(minimum,key)}+</abbr>`;
    if(window.GFAStats.isPlayerRate(key))return hasValue(value)?window.GFAStats.formatPlayerRate(value,key):`<abbr title="${esc(statTitle(key))} requires a known total and a positive ${esc(window.GFAStats.playerRates[key].denominator.toLowerCase())} count">N/A</abbr>`;
    if(key==='YAC'&&!hasValue(value))return '<abbr title="Yards after catch were not included in the source data">N/A</abbr>';
    const combined=allowCombined&&['Pass TDs','Rec TDs','Rush TDs'].includes(key)&&!hasValue(value)&&hasValue(sourceValue(stats,'TDs'));
    return combined?`<abbr title="Combined TD count from the scoreboard; the TD type was not supplied">${format(sourceValue(stats,'TDs'),key)}*</abbr>`:format(value,key);
  };
  const scoringNote='WR TD credits count as receiving and QB TD credits count as passing unless an explicit screenshot or commissioner correction identifies another type. * marks combined credits with an unresolved type for other roles. N/A means a required statistic was not supplied or the rate has no positive denominator. Per-game averages use recorded appearances. Career rates use combined totals. It does not mean zero.';
  function currentStatPlayers() {
    const pending=new Map();
    for(const log of season.gameLogs.filter(log=>!season.players.some(p=>p.id===log.playerId))) {
      if(!log.sourceName)continue;
      const key=log.teamId+'|'+log.sourceName.toLowerCase();
      if(!pending.has(key))pending.set(key,{name:log.sourceName,teamId:log.teamId,stats:{}});
      const stats=pending.get(key).stats;
      for(const [field,value] of Object.entries(log.stats||{})) {
        if(field==='Comp %')continue;
        stats[field]=value===null||stats[field]===null?null:(stats[field]||0)+num(value);
      }
      stats['Comp %']=num(stats.Attempts)?`${(100*num(stats.Completions)/num(stats.Attempts)).toFixed(1)}%`:null;
    }
    return [...statPlayers.filter(p=>p.stats),...pending.values()];
  }
  const teamCategories=()=>({
    Overview:['Games Played','Stat Games','Wins','Losses','Points For','Points Against','Point Differential','Total Yards','Yards Allowed','Sacks','Tackles','INTs'],
    Offense:['Stat Games','Total Yards','Yards per Game','Pass Yards','Rush Yards','Completions','Attempts','Comp %','Pass TDs','Rush TDs','Pass INTs','YAC'],
    Defense:['Stat Games','Yards Allowed','Yards Allowed per Game','Pass Yards Allowed','Rush Yards Allowed','Sacks','Tackles','INTs','Turnover Margin'],
    Scoring:['Games Played','Stat Games','Wins','Losses','Ties','Points For','Points Against','Point Differential','Points per Game','Points Allowed per Game'],
    Blocking:['Stat Games','Blocks','Pancakes','Sacks Allowed'],
    'All stats':['Games Played','Stat Games','Wins','Losses','Ties','Points For','Points Against','Point Differential','Total Yards','Yards per Game','Pass Yards','Rush Yards','Completions','Attempts','Comp %','Pass TDs','Rush TDs','YAC','Yards Allowed','Yards Allowed per Game','Pass Yards Allowed','Rush Yards Allowed','Sacks','Tackles','INTs','Pass INTs','Turnover Margin','Blocks','Pancakes','Sacks Allowed']
  });
  const teamStatLabels={'Games Played':'GP','Stat Games':'STATS GP',Wins:'W',Losses:'L',Ties:'T','Points For':'PF','Points Against':'PA','Point Differential':'DIFF','Total Yards':'OFF YDS','Yards per Game':'YDS/G','Pass Yards':'PASS YDS','Rush Yards':'RUSH YDS',Completions:'CMP',Attempts:'ATT','Comp %':'CMP%','Pass TDs':'PASS TD','Rush TDs':'RUSH TD','Yards Allowed':'YDS ALLOWED','Yards Allowed per Game':'ALLOWED/G','Pass Yards Allowed':'PASS ALLOWED','Rush Yards Allowed':'RUSH ALLOWED',Sacks:'SACKS',Tackles:'TKL',INTs:'DEF INT','Pass INTs':'INT THROWN','Turnover Margin':'INT MARGIN',Blocks:'BLK',Pancakes:'PAN','Sacks Allowed':'SACKS ALLOWED','Points per Game':'PTS/G','Points Allowed per Game':'PA/G',YAC:'YAC'};
  const teamStatTitles={'Total Yards':'Total offensive yards','Pass Yards':'Total passing yards','Rush Yards':'Total rushing yards','Yards Allowed':'Total yards allowed','Games Played':'Decided games, including awarded results','Stat Games':'Played games with recorded team statistics',INTs:'Defensive interceptions','Pass INTs':'Interceptions thrown','Turnover Margin':'Defensive interceptions minus interceptions thrown'};
  const teamStatsNote='Team totals belong to the team recorded in each game and stay with that team after transfers. GP includes awarded results; STATS GP and per-game averages use played games only. Voided statistics are excluded. N/A means a complete total was not supplied. Source mismatches remain noted in the box scores.';
  const teamStat=(value,key)=>value===null||value===undefined?'N/A':key==='Comp %'?`${Number(value).toFixed(1)}%`:/ per Game$/.test(key)?Number(value).toLocaleString('en-US',{minimumFractionDigits:1,maximumFractionDigits:1}):fmt(value,key);
  function statsViews(active) {
    return `<nav class="stats-view-nav" aria-label="Statistics views">${[['players','Players'],['teams','Teams'],['leaders','Leaders']].map(([id,name])=>`<a href="#stats/${enc(season.id)}/${id}"${active===id?' aria-current="page"':''}>${name}</a>`).join('')}<a href="#compare/${enc(season.id)}">Compare players</a><a href="#records/${enc(season.id)}">Record book</a></nav>`;
  }
  const leaderMetrics=[
    ['Passing yards','Pass Yards','passing','Passing'],['Passing touchdowns','Pass TDs','passing','Scoring'],['Interceptions thrown','Pass INTs','passing','Passing'],
    ['Completion percentage','Comp %','passing','Passing',10],['Rushing yards','Rush Yards','rushing','Rushing'],['Rushing touchdowns','Rush TDs','rushing','Scoring'],
    ['Receiving yards','Rec Yards','receiving','Receiving'],['Receptions','Receptions','receiving','Receiving'],['Receiving touchdowns','Rec TDs','receiving','Scoring'],
    ['Yards after catch','YAC','receiving','Receiving'],['Tackles','Tackles','','Defense'],['Sacks','Sacks','','Defense'],
    ['Defensive interceptions','INTs','','Defense'],['Blocks','Blocks','','Blocking'],['Pancakes','Pancakes','','Blocking'],['Total TD credits','Recorded TDs','','Scoring']
  ];
  function leaderCards(home=false) {
    const metrics=home?leaderMetrics.filter(([,key])=>['Pass Yards','Pass TDs','Rec Yards','Rec TDs','Sacks','INTs'].includes(key)):leaderMetrics;
    const players=currentStatPlayers();
    return `<div class="stat-leader-grid">${metrics.map(([title,key,kind,category,minAttempts=0])=>{
      const result=window.GFAStats.leaders(players,key,{kind,minAttempts});
      const rows=result.ranked.map(({player:p,value,rank})=>`<li class="stat-leader-row" value="${rank}"><span class="stat-leader-rank">${rank}</span><span class="stat-leader-portrait" style="${colors(team(p.teamId))}">${playerImage(p)?`<img src="${esc(playerImage(p))}" alt="" loading="lazy">`:esc(initials(p.name))}</span><div class="stat-leader-person">${p.id?`<a href="${playerHref(p)}">${esc(p.name)}</a>`:`<strong>${esc(p.name)}</strong>`}<span>${esc(teamName(p.teamId))}</span></div><strong class="stat-leader-value">${key==='Comp %'?value.toFixed(1)+'%':fmt(value)}</strong></li>`).join('');
      return `<section class="stat-leader-card" aria-label="${esc(title)} leaders"><div class="stat-leader-heading"><h3>${esc(title)}</h3>${minAttempts?`<span>Min. ${minAttempts} attempts</span>`:''}</div>${rows?`<ol>${rows}</ol>`:'<p class="stat-leader-empty">No complete, nonzero totals recorded yet.</p>'}<p class="stat-leader-coverage">${result.unknown?`Reported totals · ${result.unknown} ${result.unknown===1?'player has':'players have'} incomplete data`:'Season totals'}${key==='Recorded TDs'?' · Includes passing TD credits':''}</p><a class="stat-leader-more" href="#stats/${enc(season.id)}/players/${enc(category)}/${enc(key==='Recorded TDs'?'TDs':key)}">View ${esc(category.toLowerCase())} stats</a></section>`;
    }).join('')}</div>`;
  }
  function teamStatsSection(t) {
    const row=window.GFAStats.teamTotals(season).find(row=>row.id===t.id);
    if(!row)return '';
    const keys=['Total Yards','Pass Yards','Rush Yards','Yards Allowed','Sacks','Tackles','INTs','Point Differential'];
    return `<section class="team-stat-summary" aria-labelledby="team-stat-title"><div class="section-head"><h2 id="team-stat-title">TEAM STATISTICS</h2><a class="text-link" href="#stats/${enc(season.id)}/teams">Compare teams</a></div><div class="team-stat-grid">${keys.map(key=>`<div><span>${esc(teamStatTitles[key]||key)}</span><strong>${teamStat(row.stats[key],key)}</strong></div>`).join('')}</div><p class="team-stat-explanation">${row.stats['Stat Games']} ${row.stats['Stat Games']===1?'played game':'played games'} with statistics. Game totals stay with ${esc(t.name)} after roster changes; voided stats are excluded.</p></section>`;
  }
  const logo = t => t?.logo ? `<img src="${esc(asset(t.logo))}" alt="${esc(t.name)} logo" loading="lazy" decoding="async">` : `<span aria-hidden="true">${esc(initials(t?.name || 'GFA'))}</span>`;
  const asset = value => /^(?:https?:\/\/|\/?assets\/)/i.test(value || '') ? value : '';
  const playerImage = (p, name=p?.name) => asset(p?.portrait || p?.model || season.playerPortraits?.[String(name || '').trim().toLowerCase()]);
  const colors = t => {
    const color = value => /^#[0-9a-f]{3}(?:[0-9a-f]{3})?$/i.test(value || '') ? value : null;
    return `--team-primary:${color(t?.colors?.primary) || '#07152d'};--team-secondary:${color(t?.colors?.secondary) || '#ed243d'}`;
  };
  const validScore = value => value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value));
  const awarded = g => g.status==='final'&&g.resultType==='awarded'&&[g.homeTeamId,g.awayTeamId].includes(g.winnerTeamId);
  const final = g => g.status === 'final' && (awarded(g)||validScore(g.homeScore)&&validScore(g.awayScore));
  const winner = g => awarded(g)?g.winnerTeamId:final(g)?Number(g.homeScore)>Number(g.awayScore)?g.homeTeamId:Number(g.awayScore)>Number(g.homeScore)?g.awayTeamId:null:null;
  const outcome = (g,id) => !final(g)?'':winner(g)?winner(g)===id?'W':'L':'T';
  const scoreText = (g,id) => !final(g)?'—':awarded(g)?outcome(g,id):String(id===g.homeTeamId?g.homeScore:g.awayScore);
  const timeValue = g => g.date ? Date.parse(g.date) : NaN;
  const order = games => [...games].sort((a,b) => (Number(a.week) || Infinity) - (Number(b.week) || Infinity) || (Number(a.round) || Infinity) - (Number(b.round) || Infinity) || (timeValue(a) || Infinity) - (timeValue(b) || Infinity));
  const scheduleWeeks = () => season.schedule?.weeks || [];
  const scheduleWeek = number => scheduleWeeks().find(w => w.number === Number(number));
  const calendarDate = value => new Date(value + 'T12:00:00Z');
  const calendarText = (value, options) => new Intl.DateTimeFormat('en-US', {...options,timeZone:'America/New_York'}).format(calendarDate(value));
  function dateRange(window) {
    const start=window.startsOn,end=window.endsOn;
    const monthDay=value=>calendarText(value,{month:'short',day:'numeric'});
    if(start.slice(0,7)===end.slice(0,7))return `${monthDay(start)}–${calendarText(end,{day:'numeric'})}, ${end.slice(0,4)}`;
    if(start.slice(0,4)===end.slice(0,4))return `${monthDay(start)} – ${monthDay(end)}, ${end.slice(0,4)}`;
    return `${calendarText(start,{month:'short',day:'numeric',year:'numeric'})} – ${calendarText(end,{month:'short',day:'numeric',year:'numeric'})}`;
  }
  function breakNotice() {
    return (season.schedule?.breaks || []).map(rest=>{
      const next=scheduleWeeks().find(w=>w.startsOn>rest.endsOn);
      const resume=next?` Week ${next.number} starts ${calendarText(next.startsOn,{weekday:'long',month:'short',day:'numeric'})}.`:'';
      return `<aside class="schedule-break" aria-label="${esc(rest.name)}"><strong>${esc(rest.name)} · ${esc(dateRange(rest))}</strong><span>All teams off.${esc(resume)}</span></aside>`;
    }).join('');
  }
  function scheduleSummary() {
    if(!season.schedule)return '';
    return `<div class="schedule-summary" aria-label="Season format">${[[season.teams.length,'teams'],[season.schedule.gamesPerTeam,'games per team'],[season.schedule.gamesPerWeek,'games per week'],[scheduleWeeks().length,'playing weeks']].map(([value,text])=>`<span><strong>${esc(value)}</strong>${esc(text)}</span>`).join('')}</div>`;
  }
  function dateMarkup(g) {
    if (!g.date || !Number.isFinite(timeValue(g))) {
      const week=scheduleWeek(g.week);
      return week?`<span>${esc(dateRange(week))}${final(g)?'':' · Time TBA'}</span>`:final(g)?'<span>Final</span>':'<span>Time to be announced</span>';
    }
    const date = new Date(g.date);
    const text = new Intl.DateTimeFormat('en-US', {month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZone:'America/New_York',timeZoneName:'short'}).format(date);
    return `<time datetime="${esc(g.date)}">${esc(text)}</time>`;
  }
  function records() {
    if(window.GFAPlayoffs)return window.GFAPlayoffs.table(season).rows.map(row=>({...row,team:row.team}));
    const rows = new Map(season.teams.map(t => [t.id,{team:t,w:0,l:0,t:0,pf:0,pa:0,gp:0}]));
    season.games.filter(final).forEach(g => {
      const h = rows.get(g.homeTeamId), a = rows.get(g.awayTeamId);
      if (!h || !a) return;
      h.gp++; a.gp++;
      if(g.statsStatus!=='void'&&validScore(g.homeScore)&&validScore(g.awayScore)){
        const hs=Number(g.homeScore),as=Number(g.awayScore);
        h.pf+=hs;h.pa+=as;a.pf+=as;a.pa+=hs;
      }
      const winningTeam=winner(g);
      if(winningTeam===g.homeTeamId){h.w++;a.l++;}else if(winningTeam===g.awayTeamId){a.w++;h.l++;}else{h.t++;a.t++;}
    });
    return [...rows.values()].sort((a,b) => ((b.w+b.t*.5)/(b.gp||1))-((a.w+a.t*.5)/(a.gp||1)) || (b.pf-b.pa)-(a.pf-a.pa) || a.team.name.localeCompare(b.team.name));
  }
  function scheduleMarkup(games, perspective) {
    if (!games.length) return empty('Schedule coming soon', `The ${label()} matchups and game times will appear here once announced.`);
    return `<div class="season-games">${order(games).map(g => {
      const done=final(g), opponent=perspective ? (g.homeTeamId===perspective ? g.awayTeamId : g.homeTeamId) : null;
      const result=done&&perspective?outcome(g,perspective):'';
      const resultLabel=awarded(g)?'OVERTURNED':g.overtime?'FINAL · OT':'FINAL';
      return `<article class="season-game" data-game-id="${esc(g.id)}" data-week="${esc(g.week||'')}" data-round="${esc(g.round||'')}"><div class="season-game-meta"><span>${g.week ? `WEEK ${esc(g.week)}${g.round?` · GAME ${(g.round-1)%3+1}`:''}` : esc(label())}</span><span class="game-status ${done?'is-final':''}">${done ? (result ? `${result} · ${resultLabel}` : resultLabel) : g.status==='postponed'?'POSTPONED':'UPCOMING'}</span></div><div class="season-matchup">${[g.awayTeamId,g.homeTeamId].map(id=>`<a href="${teamHref(id)}" class="season-game-team"><span class="season-logo">${logo(team(id))}</span><span>${esc(teamName(id))}<small>${id===g.homeTeamId?'HOME':'AWAY'}</small></span><strong>${esc(scoreText(g,id))}</strong></a>`).join('')}</div><div class="season-game-time">${dateMarkup(g)}${done?`<a class="box-score-link" href="${gameHref(g)}">${awarded(g)?'View ruling':'Box score'}</a>`:`<a class="box-score-link" href="#matchup/${enc(season.id)}/${enc(g.id)}">Matchup preview</a>`}${opponent?`<span>${g.homeTeamId===perspective?'vs.':'at'} ${esc(teamName(opponent))}</span>`:''}</div></article>`;
    }).join('')}</div>`;
  }
  function teamsMarkup() {
    if (!season.teams.length) return empty('Teams coming soon', `Confirmed ${label()} teams and rosters will be announced here.`);
    return `<div class="team-grid season-team-grid">${season.teams.map(t=>{
      const count=season.players.filter(p=>p.teamId===t.id).length;
      return `<a class="team-card season-team-card" href="${teamHref(t.id)}" style="${colors(t)}"><span class="season-card-label">${esc(label())}</span><span class="season-card-art"><span class="season-logo">${logo(t)}</span></span><h3>${esc(t.name)}</h3><div class="season-card-footer"><p>${count?`${count} ${count===1?'player':'players'}`:'Roster coming soon'}</p><span class="season-card-link">View team</span></div></a>`;
    }).join('')}</div>`;
  }

  function scheduleGroups(games, perspective, heading='h2') {
    if(!games.length)return scheduleMarkup(games,perspective);
    const numbers=[...new Set(games.map(g=>Number(g.week)||0))].sort((a,b)=>a-b);
    return `<div class="schedule-weeks">${numbers.map(number=>{
      const week=scheduleWeek(number),title=number?`Week ${number}`:label();
      return `<section class="schedule-week" data-schedule-week="${number}" aria-label="${esc(title)}"><div class="schedule-week-heading"><${heading}>${esc(title)}</${heading}>${week?`<p>${esc(dateRange(week))}</p>`:''}</div>${scheduleMarkup(games.filter(g=>(Number(g.week)||0)===number),perspective)}</section>`;
    }).join('')}</div>`;
  }

  function tabs(active) {
    return `<nav class="season-nav" aria-label="${esc(label())} navigation">${[['home','Home'],[`teams/${season.id}`,'Teams'],[`stats/${season.id}`,'Stats'],[`standings/${season.id}`,'Standings'],[`games/${season.id}`,'Schedule']].map(([href,text])=>`<a href="#${href}" ${active===text?'aria-current="page"':''}>${text}</a>`).join('')}</nav>`;
  }
  function homePage() {
    const upcoming=order(season.games.filter(g=>!final(g))).slice(0,4);
    const recent=order(season.games.filter(final)).reverse().slice(0,4);
    main.innerHTML=(window.GFAFeatures?.hero()||`<section class="hero season-hero"><img class="hero-img" src="assets/players.jpg?v=20261119-complete" alt="GFA Gridiron players"><div class="hero-content"><div class="eyebrow">${esc(season.status==='preseason'?'A NEW ERA':label())}</div><h1>GFA<br><em>SEASON ${esc(season.id)}</em></h1><p>New season. Same legacy.<br>The home of GFA’s next chapter.</p><span class="season-status">${esc(season.status==='preseason'?'PRESEASON':season.status==='complete'?'SEASON COMPLETE':'REGULAR SEASON')}</span><div class="actions"><a class="btn" href="#games/${enc(season.id)}">SEASON SCHEDULE</a><a class="btn secondary" href="#teams/${enc(season.id)}">EXPLORE TEAMS</a></div></div><span class="hero-label">GRIDIRON / GFA</span></section>`)+`${tabs('Home')}<div class="wrap season-home">${window.GFAPlus?.favoriteHome()||''}${window.GFAFeatures?.homeExplore()||''}<section aria-labelledby="upcoming-title"><div class="section-head"><div><div class="eyebrow">${esc(label())}</div><h2 id="upcoming-title">UPCOMING GAMES</h2></div><a class="text-link" href="#games/${enc(season.id)}">Full schedule</a></div>${breakNotice()}${upcoming.length?scheduleMarkup(upcoming):season.games.length?empty('No upcoming games scheduled','Check the full schedule for completed games and future matchups.'):scheduleMarkup([])}</section>${recent.length?`<section class="season-section"><div class="section-head"><h2>LATEST RESULTS</h2></div>${scheduleMarkup(recent)}</section>`:''}<section class="season-section" aria-labelledby="season-leaders-title"><div class="section-head"><h2 id="season-leaders-title">STAT LEADERS</h2><a class="text-link" href="#stats/${enc(season.id)}/leaders">All stat leaders</a></div><p class="stats-description">Reported player totals for ${esc(label())}. Incomplete categories are marked.</p>${leaderCards(true)}</section><section class="season-section" aria-labelledby="season-teams-title"><div class="section-head"><h2 id="season-teams-title">SEASON ${esc(season.id)} TEAMS</h2><a class="text-link" href="#teams/${enc(season.id)}">All teams</a></div>${teamsMarkup()}</section><section class="season-history-card"><div><div class="eyebrow">FOUR SEASONS BUILT THE FOUNDATION</div><h2>THE LEGACY STAYS.</h2><p>Champions, players, stats, and results from Seasons 1–4 remain in the archive.</p></div><a class="btn secondary" href="#seasons">EXPLORE THE ARCHIVE</a></section><section class="season-event"><div><span class="tag">TURKEY BOWL TOURNAMENT WINNERS</span><h3>NO FEAST NO PEACE</h3><p>November 20, 2026</p></div><a class="text-link" href="halloween-horror-nights/#turkey-bowl-winners">View winners</a><a class="text-link" href="halloween-horror-nights/">Past tournament results</a></section></div>`;
    document.title=`${label()} | GFA Gridiron`;
  }
  function schedulePage() {
    main.innerHTML=head(label(),'Schedule','Every matchup, upcoming game, and final result.')+tabs('Schedule')+`<div class="wrap">${scheduleSummary()}${breakNotice()}<div class="toolbar schedule-filters"><label>Team <select id="schedule-team" aria-label="Team"><option value="">All teams</option>${season.teams.map(t=>`<option value="${esc(t.id)}">${esc(t.name)}</option>`).join('')}</select></label><label>Week <select id="schedule-week" aria-label="Week"><option value="">All weeks</option>${scheduleWeeks().map(w=>`<option value="${w.number}">Week ${w.number} · ${esc(dateRange(w))}</option>`).join('')}</select></label><label>Status <select id="schedule-status" aria-label="Status"><option value="all">All games</option><option value="upcoming">Upcoming</option><option value="final">Results</option></select></label></div><p class="schedule-guidance">Play each matchup within its listed week. Exact game dates and times are TBA. Times, when assigned, are shown in Eastern Time.</p><p id="schedule-count" class="schedule-count" role="status"></p><div id="season-schedule"></div></div>`;
    const draw=()=>{
      const id=document.querySelector('#schedule-team').value,status=document.querySelector('#schedule-status').value,week=document.querySelector('#schedule-week').value;
      const games=season.games.filter(g=>(!id||g.homeTeamId===id||g.awayTeamId===id)&&(!week||g.week===Number(week))&&(status==='all'||(status==='final'?final(g):!final(g))));
      document.querySelector('#schedule-count').textContent=`${games.length} ${games.length===1?'matchup':'matchups'}`;
      document.querySelector('#season-schedule').innerHTML=games.length?scheduleGroups(games,id):empty(season.games.length?'No games match these filters':'Schedule coming soon',season.games.length?'Choose another team, week, or status to see more games.':`${label()} matchups and game times will appear here once announced.`);
    };
    ['schedule-team','schedule-week','schedule-status'].forEach(id=>document.getElementById(id).onchange=draw);draw();
  }
  function teamsPageCurrent() { main.innerHTML=head(label(),'Teams','Meet the teams of GFA Season I.')+tabs('Teams')+`<div class="wrap">${teamsMarkup()}</div>`; }
  function standingsPageCurrent() {
    const rows=records();
    main.innerHTML=head(label(),'Standings','Regular-season records and results.')+tabs('Standings')+`<div class="wrap">${rows.length?`<div class="panel table-scroll"><table class="standings-table"><thead><tr><th>TEAM</th><th>W</th><th>L</th><th>T</th><th>PF</th><th>PA</th><th>DIFF</th><th scope="col" data-sort-disabled="true">LAST 5</th></tr></thead><tbody>${rows.map(r=>`<tr><td><a href="${teamHref(r.team.id)}">${esc(r.team.name)}</a></td>${[r.w,r.l,r.t,r.pf,r.pa,r.pf-r.pa].map(n=>`<td>${fmt(n)}</td>`).join('')}<td>${window.GFAFeatures?.form?.(r.team.id)||'—'}</td></tr>`).join('')}</tbody></table></div><p class="notes">Ordered by winning percentage and NFL-style wild-card tiebreakers across the league. Last 5 shows the latest recorded results on the right; older entries without a recorded order follow the schedule. See the playoff picture for seed explanations. Awarded results count toward wins and losses; voided games add no points or player statistics.</p>`:empty('Standings coming soon','The standings will be ready when the Season I teams are confirmed.')}</div>`;
  }
  function statsPageCurrent(parts=[]) {
    parts=parts.map(part=>decodeURIComponent(part));
    const view=['players','teams','leaders'].includes(parts[2])?parts[2]:'players';
    const compare=(a,b,key)=>{
      const av=window.GFAStats.number(sortValue(a.stats,key)),bv=window.GFAStats.number(sortValue(b.stats,key));
      return av===null&&bv===null?a.name.localeCompare(b.name):av===null?1:bv===null?-1:bv-av||a.name.localeCompare(b.name);
    };
    const intro=head(label(),'Statistics','Player performances, team totals, and the season’s statistical leaders.')+tabs('Stats');
    const sortHelp='<p class="stat-sort-help">Click a column heading to sort highest first. Click again for lowest first. Missing values stay last.</p>';
    if(view==='leaders'){
      main.innerHTML=intro+`<div class="wrap stats-hub">${statsViews(view)}<div class="section-head"><div><div class="eyebrow">${esc(label())}</div><h2>STAT LEADERS</h2></div></div><p class="stats-description">Season totals follow each player across teams. Tied players share a rank. Categories with incomplete data show reported leaders from players with complete totals.</p>${leaderCards()}<p class="notes">Passing, receiving, and rushing touchdown leaders use confirmed splits. Combined TD credits remain available under Total TD credits. ${esc(scoringNote)}</p></div>`;
      return;
    }
    if(view==='teams'){
      const groups=teamCategories();
      main.innerHTML=intro+`<div class="wrap stats-hub">${statsViews(view)}<div class="section-head"><h2>TEAM STATISTICS</h2></div><p class="stats-description">Every yard, tackle, and sack stays with the team that recorded it.</p><div class="toolbar"><label>Category <select id="current-team-category">${Object.keys(groups).map(k=>`<option>${k}</option>`).join('')}</select></label><input type="search" id="current-team-search" aria-label="Find a Season I team" placeholder="Search team name…"></div>${sortHelp}<div id="current-team-stats" class="panel"></div><p class="notes">${esc(teamStatsNote)}</p></div>`;
      if(groups[parts[3]])document.querySelector('#current-team-category').value=parts[3];
      const draw=()=>{
        const cat=document.querySelector('#current-team-category').value||'Overview',cols=groups[cat];
        const q=(document.querySelector('#current-team-search').value||'').toLowerCase();
        const key=cols.includes(parts[4])?parts[4]:({Defense:'Sacks',Scoring:'Point Differential',Blocking:'Blocks'}[cat]||'Total Yards');
        const rows=window.GFAStats.teamTotals(season).filter(row=>row.name.toLowerCase().includes(q)).sort((a,b)=>compare(a,b,key));
        document.querySelector('#current-team-stats').innerHTML=rows.length?`<div class="table-scroll"><table class="team-stat-table" data-sort-id="teams-${enc(season.id)}-${enc(cat)}"><thead><tr><th>TEAM</th>${cols.map(k=>`<th data-sort-key="${esc(k)}"${k===key?' data-order="desc"':''}><abbr title="${esc(teamStatTitles[k]||k)}">${esc(teamStatLabels[k]||k)}</abbr></th>`).join('')}</tr></thead><tbody>${rows.map(row=>`<tr data-team-id="${esc(row.id)}"><th scope="row"><a class="team-stat-name" href="${teamHref(row.id)}"><span class="season-logo">${logo(row.team)}</span>${esc(row.name)}</a></th>${cols.map(k=>`<td data-sort-value="${row.stats[k]??''}">${teamStat(row.stats[k],k)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`:empty('No teams match this search','Try another team name.');
      };
      document.querySelector('#current-team-category').onchange=draw;document.querySelector('#current-team-search').oninput=draw;draw();return;
    }
    main.innerHTML=intro+`<div class="wrap stats-hub">${statsViews(view)}<div class="section-head"><h2>PLAYER STATISTICS</h2></div><div class="toolbar"><label>Category <select id="current-stat-category">${Object.keys(seasonCategories()).map(k=>`<option>${k}</option>`).join('')}</select></label><label>Team <select id="current-stat-team" aria-label="Filter players by current team"><option value="">All teams</option>${season.teams.map(t=>`<option value="${esc(t.id)}">${esc(t.name)}</option>`).join('')}</select></label><input id="current-player-search" type="search" aria-label="Find a Season I player" placeholder="Search player name…"></div>${sortHelp}<p class="stat-sort-help" id="blocking-help" hidden>${esc(window.GFAStats.blockingNote)} Rates and rankings require complete totals.</p><div id="current-stats" class="panel"></div><p class="notes">Player totals follow the player across teams. Team columns show the current roster. ${esc(scoringNote)}</p></div>`;
    if(seasonCategories()[parts[3]])document.querySelector('#current-stat-category').value=parts[3];
    const draw=()=>{
      const cat=document.querySelector('#current-stat-category').value||'Passing',cols=seasonCategories()[cat];
      const q=(document.querySelector('#current-player-search').value||'').toLowerCase(),tid=document.querySelector('#current-stat-team').value;
      const key=cols.includes(parts[4])?parts[4]:seasonPrimary()[cat]==='Recorded TDs'?'TDs':seasonPrimary()[cat];
      const players=currentStatPlayers().filter(p=>(!tid||p.teamId===tid)&&[p.name,...(p.aliases||[])].some(name=>name.toLowerCase().includes(q))).sort((a,b)=>compare(a,b,key));
      document.querySelector('#blocking-help').hidden=!players.some(p=>cols.some(k=>p.stats.partialBlocking?.[k]!=null));
      document.querySelector('#current-stats').innerHTML=players.length?`<div class="table-scroll"><table class="player-stat-table" data-sort-id="players-${enc(season.id)}-${enc(cat)}"><thead><tr><th>PLAYER</th><th>TEAM</th>${cols.map(k=>`<th data-sort-key="${esc(k)}"${k===key?' data-order="desc"':''}><abbr title="${esc(statTitle(k))}">${esc(window.GFAStats.playerRates[k]?.label||(k==='TDs'?'TD':k))}</abbr></th>`).join('')}</tr></thead><tbody>${players.map(p=>`<tr><td>${p.id?`<a href="${playerHref(p)}">${esc(p.name)}</a>`:esc(p.name)}</td><td><a class="player-stat-team" href="${teamHref(p.teamId)}">${esc(teamName(p.teamId))}</a></td>${cols.map(k=>`<td${sortAttribute(p.stats,k)}>${statCell(p.stats,k,['Passing','Receiving'].includes(cat))}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`:empty(q?'No players match this search':'Stats coming soon',q?'Try another player name.':'Player statistics will appear here as Season I games are played.');
    };
    document.querySelector('#current-stat-category').onchange=draw;document.querySelector('#current-stat-team').onchange=draw;document.querySelector('#current-player-search').oninput=draw;draw();
  }
  function gamePageCurrent(id) {
    const game=season.games.find(g=>g.id===id);if(!game)return missing();
    const logs=season.gameLogs.filter(log=>log.gameId===id);
    const short={'Completions':'CMP','Attempts':'ATT','Comp %':'CMP%','Pass Yards':'YDS','Pass TDs':'TD','Pass INTs':'INT','Rush Attempts':'CAR','Rush Yards':'YDS','Rush TDs':'TD','Receptions':'REC','Rec Yards':'YDS','Rec TDs':'TD','YAC':'YAC','Tackles':'TKL','Sacks':'SACK','INTs':'INT','Blocks':'BLK','Pancakes':'PAN','Scoreboard TDs':'TD','Game Score':'SCORE'};
    const stat=(value,key)=>value===undefined||value===null?'—':key==='Comp %'?esc(value):fmt(value,key);
    const sections=[
      ['Passing',['Completions','Attempts','Comp %','Pass Yards','Pass TDs','Pass INTs'],s=>num(s.Attempts)>0],
      ['Rushing',['Rush Attempts','Rush Yards','Rush TDs'],s=>num(s['Rush Attempts'])>0||num(s['Rush Yards'])!==0||num(s['Rush TDs'])>0],
      ['Receiving',['Receptions','Rec Yards','YAC','Rec TDs'],s=>num(s.Receptions)>0],
      ['Defense',['Tackles','Sacks','INTs'],()=>true],
      ['Blocking',['Blocks','Pancakes','Sacks'],()=>true],
    ];
    const table=(title,cols,rows)=>`<section class="box-stat-section"><h3>${esc(title)}</h3><div class="table-scroll"><table><thead><tr><th>PLAYER</th>${['Scoreboard','All stats'].includes(title)?'<th>ROLE</th>':''}${cols.map(k=>`<th><abbr title="${esc(k)}">${esc(title==='All stats'?periodLabels[k]:title==='Scoreboard'?({'Pass Yards':'PASS YDS','Rec Yards':'REC YDS','Rush Yards':'RUSH YDS'}[k]||short[k]||k):(short[k]||k))}</abbr></th>`).join('')}</tr></thead><tbody>${rows.map(log=>{const p=season.players.find(p=>p.id===log.playerId);return `<tr><th scope="row">${p?`<a href="${playerHref(p)}">${esc(p.name)}</a>`:esc(log.sourceName||log.playerId)}</th>${['Scoreboard','All stats'].includes(title)?`<td>${esc(log.sourcePosition||p?.position||'—')}</td>`:''}${cols.map(k=>`<td>${title==='All stats'?periodValue(log.stats,k):stat(log.stats[k],k)}</td>`).join('')}</tr>`;}).join('')}</tbody></table></div></section>`;
    const teamBox=tid=>{
      const rows=logs.filter(log=>(log.teamId||season.players.find(p=>p.id===log.playerId)?.teamId)===tid);
      if(game.statSource==='scoreboard')return `<section class="box-team-stats" aria-label="${esc(teamName(tid))} player statistics"><h2><a href="${teamHref(tid)}">${esc(teamName(tid))}</a></h2>${table('Scoreboard',['Completions','Attempts','Pass Yards','Receptions','Rec Yards','Rush Yards','Blocks','Tackles','Sacks','INTs','Scoreboard TDs','Game Score'],rows)}</section>`;
      return `<section class="box-team-stats" aria-label="${esc(teamName(tid))} player statistics"><h2><a href="${teamHref(tid)}">${esc(teamName(tid))}</a></h2>${rows.length?sections.map(([title,cols,predicate])=>{const metric={Passing:'Pass Yards',Rushing:'Rush Yards',Receiving:'Rec Yards',Defense:'Tackles',Blocking:'Blocks'}[title];const selected=rows.filter(log=>predicate(log.stats)).sort((a,b)=>num(b.stats[metric])-num(a.stats[metric]));return selected.length?table(title,cols,selected):'';}).join(''):'<p>Player statistics coming soon.</p>'}</section>`;
    };
    const teamIds=[game.awayTeamId,game.homeTeamId];
    const periodBreakdown=game.statParts?.length?`<details class="box-source-parts"><summary>${esc(sessionTitle(game))} breakdown</summary><p>These sessions count as one game and one appearance per player. Combined totals stay N/A when a source value was cut off; supplied session values are preserved.</p>${game.statParts.map(part=>`<section><h2>${esc(part.label)}</h2><p class="box-period-score">${teamIds.map(tid=>`${esc(teamName(tid))} ${part.scores[tid]}`).join(' · ')}</p>${teamIds.map(tid=>`<div class="source-part-team"><h3>${esc(teamName(tid))}</h3>${table('All stats',periodColumns,part.gameLogs.filter(row=>row.teamId===tid))}</div>`).join('')}</section>`).join('')}</details>`:'';
    const comparison=game.teamStats?`<section class="box-team-comparison panel table-scroll" aria-label="Team statistics"><table><thead><tr><th>TEAM STATS</th>${teamIds.map(tid=>`<th>${esc(teamName(tid))}</th>`).join('')}</tr></thead><tbody>${['Total Yards','Pass Yards','Rush Yards','Comp %','Sacks','INTs','Tackles','Blocks','Pancakes'].map(k=>`<tr><th scope="row">${esc(k==='INTs'?'Interceptions':k)}</th>${teamIds.map(tid=>`<td>${stat(game.teamStats[tid]?.[k],k)}</td>`).join('')}</tr>`).join('')}</tbody></table></section>`:'';
    main.innerHTML=head(label(),awarded(game)?'Game result':'Box score',`Week ${game.week} · Game ${(game.round-1)%3+1}`)+tabs('Schedule')+`<div class="wrap box-score-page"><a class="text-link" href="#games/${enc(season.id)}">← Season schedule</a><div class="box-scoreboard"><p>${awarded(game)?'OVERTURNED':final(game)?game.overtime?'FINAL · OT':'FINAL':'UPCOMING'}</p><div>${teamIds.map(tid=>`<a href="${teamHref(tid)}"><span class="season-logo">${logo(team(tid))}</span><span>${esc(teamName(tid))}</span><strong>${esc(scoreText(game,tid))}</strong></a>`).join('')}</div></div>${awarded(game)?`<section class="notice" aria-label="League ruling"><h2>${esc(teamName(game.winnerTeamId))} awarded win</h2><p>${(game.statNotes||['Game statistics are void and excluded from totals.']).map(esc).join(' ')}</p></section>`:`${comparison}<div class="box-team-columns${game.statSource==='scoreboard'?' is-scoreboard':''}">${teamIds.map(teamBox).join('')}</div>${periodBreakdown}`}${!awarded(game)&&game.statNotes?.length?`<p class="notes">${game.statNotes.map(esc).join(' ')}</p>`:''}</div>`;
    document.title=awarded(game)?`${teamName(game.winnerTeamId)} awarded win | GFA Game Result`:`${teamName(game.awayTeamId)} ${game.awayScore??''}–${game.homeScore??''} ${teamName(game.homeTeamId)} | GFA Box Score`;
  }
  function teamPageCurrent(id) {
    const t=team(id)||season.teams.find(t=>t.name===id);if(!t)return missing();
    const roster=sortRoster(season.players.filter(p=>p.teamId===t.id)),r=records().find(r=>r.team.id===t.id);
    const games=season.games.filter(g=>g.homeTeamId===t.id||g.awayTeamId===t.id);
    const words=t.name.trim().split(/\s+/),last=words.pop();
    const status=season.status==='preseason'?'Preseason':season.status==='complete'?'Season complete':'Regular season';
    const summary=r.gp?`<div class="team-results-strip" aria-label="Season record">${[['RECORD',`${r.w}–${r.l}${r.t?`–${r.t}`:''}`],['GAMES PLAYED',r.gp],['POINTS FOR',r.pf],['POINTS AGAINST',r.pa]].map(([title,value])=>`<div><span>${title}</span><strong>${esc(value)}</strong></div>`).join('')}</div>`:'';
    main.innerHTML=`<article class="team-profile" style="${colors(t)}"><section class="team-profile-hero"><div class="team-profile-wrap"><a class="profile-back" href="#teams/${enc(season.id)}">All ${esc(label())} teams</a><div class="team-profile-heading"><div class="team-profile-identity"><div class="team-profile-meta"><span>${esc(label())}</span><span class="team-profile-status">${esc(status)}</span></div><h1>${words.length?esc(words.join(' '))+'<br>':''}<span>${esc(last)}</span></h1><p>GRIDIRON 7V7</p><div class="team-follow-action">${window.GFAPlus?.followButton(t.id)||''}</div></div><div class="team-profile-crest">${logo(t)}</div></div></div></section><div class="team-profile-content wrap">${summary}<div class="team-form-strip"><strong>RECENT FORM</strong>${window.GFAFeatures?.form?.(t.id)||'—'}<small>Latest recorded result on the right</small></div>${teamStatsSection(t)}${window.GFAFeatures?.teamHistory(t.id)||''}<div class="team-profile-sections"><section aria-labelledby="team-roster-title"><div class="section-head"><h2 id="team-roster-title">ROSTER</h2><span class="tag">${roster.length?`${roster.length} ${roster.length===1?'PLAYER':'PLAYERS'}`:'COMING SOON'}</span></div>${roster.length?`<div class="panel table-scroll"><table><thead><tr><th>PLAYER</th><th>NUMBER</th><th>POSITION</th></tr></thead><tbody>${roster.map(p=>`<tr><td><a class="roster-player" href="${playerHref(p)}">${playerImage(p)?`<img src="${esc(playerImage(p))}" alt="" loading="lazy">`:''}${esc(p.name)}</a></td><td>${p.number===undefined||p.number===null?'—':esc(p.number)}</td><td>${esc([p.positionDetail||p.position||'—',...(p.additionalRoles||[])].join(' · '))}</td></tr>`).join('')}</tbody></table></div>`:`<div class="team-profile-pending"><span class="team-pending-label">THE PLAYERS</span><h3>Roster coming soon.</h3><p>The ${esc(t.name)} roster and player positions will appear here when announced.</p></div>`}</section><section aria-labelledby="team-schedule-title"><div class="section-head"><h2 id="team-schedule-title">SCHEDULE</h2><span class="tag">SEASON ${esc(season.id)}</span></div>${games.length?breakNotice()+`<p class="schedule-guidance">${esc(season.schedule?.gamesPerWeek||3)} games per week. Exact game dates and times TBA.</p>`+scheduleGroups(games,t.id,'h3'):`<div class="team-profile-pending"><span class="team-pending-label">THE MATCHUPS</span><h3>Schedule coming soon.</h3><p>Opponents, game times, and results will be added here for ${esc(label())}.</p></div>`}</section></div></div></article>`;
    document.title=`${t.name} | ${label()}`;
  }

  function athletePageCurrent(p) {
    const t=team(p.teamId),normal=value=>String(value||'').trim().toLowerCase();
    const aliases=[...new Set([p.name,...(p.aliases||[])].map(normal))];
    const matches=name=>aliases.includes(normal(name));
    const oldNames=(p.aliases||[]).filter(name=>normal(name)!==normal(p.name));
    const currentStats=p.stats&&Object.keys(p.stats).length?p.stats:null;
    const position={WR:'Wide receiver',QB:'Quarterback',RB:'Running back',OL:'Offensive line',LINE:'Lineman',T:'Offensive tackle','C/NT':'Center / Nose tackle',FLEX:'Flex'}[p.positionDetail||p.position]||p.positionDetail||p.position||'Player';
    const available=value=>value!==null&&value!==undefined&&value!==''&&value!=='—';
    const stat=(value,key='')=>!available(value)?'—':key==='Comp %'?esc(value):Number.isFinite(Number(String(value).replaceAll(',','')))?Number(String(value).replaceAll(',','')).toLocaleString('en-US',{maximumFractionDigits:key==='AVG'?1:0,minimumFractionDigits:key==='AVG'?1:0}):esc(value);
    function combine(rows) {
      if(!rows.length)return null;
      if(rows.length===1)return {...rows[0]};
      const combined={};
      [...new Set(Object.values(seasonCategories()).flat())].filter(key=>key!=='Comp %'&&!window.GFAStats.isPlayerRate(key)).forEach(key=>{const values=rows.map(row=>sourceValue(row,key));combined[key]=values.every(available)?values.reduce((sum,value)=>sum+num(value),0):null;});
      combined['Comp %']=available(combined.Completions)&&num(combined.Attempts)?`${(100*num(combined.Completions)/num(combined.Attempts)).toFixed(1)}%`:null;
      return window.GFAStats.withBlockingSubtotals(combined,rows);
    }
    const history=stage=>[1,2,3,4].flatMap(s=>{const rows=(D[stage]?.[s]||[]).filter(row=>matches(row['Player Name']));return rows.length?[{s,stats:combine(rows),source:rows[0]}]:[];});
    const regular=history('players'),playoffs=history('playoffs');
    const archivedCareer=combine(regular.map(row=>row.stats));
    const careerStats=combine([...regular.map(row=>row.stats),...(currentStats?[currentStats]:[])]);
    const oldAwards=D.awards.filter(award=>matches(award.name));
    const newAwards=season.awards.filter(award=>award.playerId===p.id);
    const receiving=seasonCategories().Receiving;
    const isRunningBack=p.position==='RB';
    const isQuarterback=p.position==='QB';
    const isLineman=['OL','LINE'].includes(p.position);
    const careerColumns=isQuarterback?seasonCategories().Passing:isLineman?seasonCategories().Blocking:isRunningBack?[...seasonCategories().Rushing,'Receptions','Rec Yards','Rec TDs',...window.GFAStats.playerRateGroups.Receiving]:receiving;
    const short={'Games Played':'GP','Receptions':'REC','Rec Yards':'YDS','Rec TDs':'TD','AVG':'AVG','Pass Yards':'YDS','Pass TDs':'TD','Pass INTs':'INT','Rush Yards':'YDS','Rush TDs':'TD','Comp %':'CMP%','Completions':'CMP','Attempts':'ATT','Blocks':'BLK','Pancakes':'PAN','YAC':'YAC','Rush Attempts':'CAR','TDs':'TD','Game Score':'SCORE'};
    const columnLabel=(key,cols)=>{
      const mixed=cols.filter(col=>['Pass TDs','Rec TDs','Rush TDs'].includes(col)).length>1;
      const explicit={'Pass Yards':'PASS YDS','Rec Yards':'REC YDS','Rush Yards':'RUSH YDS','Pass TDs':'PASS TD','Rec TDs':'REC TD','Rush TDs':'RUSH TD','Pass INTs':'PASS INT','INTs':'DEF INT'};
      return window.GFAStats.playerRates[key]?.label||mixed&&explicit[key]||short[key]||key.toUpperCase();
    };
    if(isRunningBack)Object.assign(short,{'Rush Yards':'RUSH YDS','Rush TDs':'RUSH TD','Rec Yards':'REC YDS','Rec TDs':'REC TD'});
    if(isQuarterback)Object.assign(short,{'Rush Yards':'RUSH YDS','Rush TDs':'RUSH TD'});
    const value=sourceValue;
    const cell=(stats,key,allowCombined=false)=>statCell(stats,key,allowCombined,stat);
    const archiveNote=regular.some(row=>row.s===4)?'<p class="athlete-data-note">Season 4 includes averaged fill-in games from the original archive. Counting totals are rounded to whole numbers.</p>':'';
    const noData=(title,detail)=>`<div class="athlete-empty"><h3>${esc(title)}</h3><p>${esc(detail)}</p></div>`;
    const card=(title,body,subtitle='')=>`<section class="athlete-card"><div class="athlete-card-heading"><h2>${esc(title)}</h2>${subtitle?`<span>${esc(subtitle)}</span>`:''}</div>${body}</section>`;
    function historyTeam(row) {
      const recorded=Object.entries(D.rosters?.[row.s]||{}).find(([,roster])=>roster.some(entry=>matches(entry.name)))?.[0]||row.source?.Team||'';
      const full=(D.standings[row.s]||[]).find(entry=>entry.team===recorded||recorded&&entry.team.endsWith(' '+recorded))?.team;
      return full?`<a href="#team/${row.s}/${enc(full)}">${esc(full)}</a>`:esc(recorded||'—');
    }
    function statTable(rows,cols,total,includeCurrent=false) {
      const displayedTotal=includeCurrent?careerStats:total;
      const currentRow=includeCurrent&&currentStats?`<tr><th scope="row">Season ${esc(season.id)}</th>${cols.map(key=>`<td${sortAttribute(currentStats,key)}>${cell(currentStats,key,cols.filter(key=>['Pass TDs','Rec TDs','Rush TDs'].includes(key)).length===1)}</td>`).join('')}</tr>`:'';
      return `<div class="table-scroll"><table class="athlete-stats-table"><thead><tr><th scope="col">SEASON</th>${cols.map(key=>`<th scope="col"><abbr title="${esc(statTitle(key))}">${esc(columnLabel(key,cols))}</abbr></th>`).join('')}</tr></thead><tbody>${currentRow}${[...rows].reverse().map(row=>`<tr><th scope="row"><a href="#stats/${row.s}">Season ${row.s}</a></th>${cols.map(key=>`<td${sortAttribute(row.stats,key)}>${cell(row.stats,key,cols.filter(key=>['Pass TDs','Rec TDs','Rush TDs'].includes(key)).length===1)}</td>`).join('')}</tr>`).join('')}</tbody>${displayedTotal?`<tfoot><tr><th scope="row">Career total</th>${cols.map(key=>`<td${sortAttribute(displayedTotal,key)}>${cell(displayedTotal,key,cols.filter(key=>['Pass TDs','Rec TDs','Rush TDs'].includes(key)).length===1)}</td>`).join('')}</tr></tfoot>`:''}</table></div>${blockingHint(cols,displayedTotal)}`;
    }
    const summaryKeys=p.position==='QB'?[['YDS','Pass Yards'],['TD','Pass TDs'],['INT','Pass INTs'],['CMP%','Comp %']]:isRunningBack?[['RUSH YDS','Rush Yards'],['RUSH TD','Rush TDs'],['REC YDS','Rec Yards'],['REC TD','Rec TDs']]:['OL','LINE'].includes(p.position)?[['BLK','Blocks'],['SACK','Sacks'],['TKL','Tackles'],['GP','Games Played']]:[['REC','Receptions'],['YDS','Rec Yards'],['TD','Rec TDs'],['AVG','AVG']];
    const summaryFor=stats=>summaryKeys.map(([title,key])=>{
      const missingTD=['Pass TDs','Rec TDs','Rush TDs'].includes(key)&&!available(stats?.[key]);
      const untypedCredits=title==='TD'&&['Pass TDs','Rec TDs','Rush TDs'].some(type=>!available(stats?.[type]))&&num(sourceValue(stats,'TDs'))>num(stats?.[key]);
      if(untypedCredits||title==='TD'&&available(sourceValue(stats,'TDs'))&&num(stats?.[key])===0&&num(sourceValue(stats,'TDs'))>0)return ['TD','TDs'];
      return available(sourceValue(stats,'TDs'))&&(missingTD||isLineman&&key==='Games Played'&&num(sourceValue(stats,'TDs'))>0)?(isLineman?['TD','TDs']:['TD',key]):[title,key];
    }).filter(([title],index,items)=>title!=='TD'||items.findIndex(([name])=>name==='TD')===index);
    const combinedSummary=(stats,key)=>key==='TDs'&&['Pass TDs','Rec TDs','Rush TDs'].some(type=>!available(stats?.[type]));
    const summaryCell=(stats,key)=>combinedSummary(stats,key)?`<abbr title="Combined TD count from the scoreboard; the TD type was not supplied">${stat(sourceValue(stats,'TDs'))}*</abbr>`:cell(stats,key,true);
    const currentSummaryKeys=summaryFor(currentStats);
    const rankPlayers=currentStatPlayers();
    const summaryRank=key=>{
      const metric=leaderMetrics.find(([,field])=>field===key);
      const options={kind:metric?.[2]||(key==='AVG'?'receiving':''),minAttempts:metric?.[4]||0};
      const rank=window.GFAStats.playerRank(rankPlayers,p.id,key,options);
      const rankLabel=window.GFAStats.formatPlayerRank(rank);
      const description=rank?`${rank.tied?'Tied for ':''}${rankLabel.replace(/^T-/,'')} in ${label()} — ${statTitle(key)}`:`League rank unavailable${options.minAttempts?`; minimum ${options.minAttempts} passing attempts required`:''}`;
      return `<dd class="athlete-stat-rank" data-stat-key="${esc(key)}" data-stat-rank="${rank?.rank||''}" aria-label="${esc(description)}" title="${esc(description)}">${esc(rankLabel)}</dd>`;
    };
    const image=playerImage(p);
    const hasNumber=p.number!==null&&p.number!==undefined&&p.number!=='';
    const tabs=['Overview','Stats','Game Log','Career','Awards'];
    main.innerHTML=`<article class="athlete-page" style="${colors(t)}"><section class="athlete-header"><div class="athlete-header-inner">${t?.logo?`<img class="athlete-team-watermark" src="${esc(t.logo)}" alt="" aria-hidden="true">`:''}<a class="athlete-back" href="${t?teamHref(t.id):'#teams/'+enc(season.id)}">${t?esc(t.name)+' roster':esc(label())+' teams'}</a><div class="athlete-header-row"><div class="athlete-portrait">${image?`<img src="${esc(image)}" alt="${esc(p.name)} head-and-shoulders portrait" width="1254" height="1254">`:`<span aria-hidden="true">${esc(hasNumber?p.number:initials(p.name))}</span>`}</div><div class="athlete-identity">${t?`<a class="athlete-team" href="${teamHref(t.id)}"><span>${logo(t)}</span>${esc(t.name)}</a>`:''}<h1>${esc(p.name)}</h1><div class="athlete-position">${hasNumber?`<span>#${esc(p.number)}</span>`:''}<span>${esc(position)}</span></div>${oldNames.length?`<p class="athlete-alias">Also known as ${esc(oldNames.join(', '))}</p>`:''}<div class="athlete-profile-actions"><a href="#compare/${enc(season.id)}/${enc(p.id)}">Compare player</a>${window.GFAPlayerCards?.action(p.id)||''}</div>${window.GFAFeatures?.badges(p.id)||''}</div><aside class="athlete-season-summary" aria-label="Current season statistics"><h2>SEASON ${esc(season.id)} <span>${esc(season.status==='preseason'?'PRESEASON':season.status==='complete'?'COMPLETE':'REGULAR SEASON')}</span></h2><dl>${currentSummaryKeys.map(([title,key])=>`<div><dt>${title}</dt><dd>${summaryCell(currentStats,key)}</dd>${summaryRank(key)}</div>`).join('')}</dl><p>${currentStats?'Current season statistics':'Season statistics coming soon'}</p>${currentSummaryKeys.some(([,key])=>combinedSummary(currentStats,key)||['Pass TDs','Rec TDs','Rush TDs'].includes(key)&&!available(currentStats?.[key])&&available(sourceValue(currentStats,'TDs')))?'<p class="athlete-data-note">* Combined TD count; type not supplied.</p>':''}</aside></div></div></section><div class="athlete-tabbar"><div class="profile-tabbar" role="tablist" aria-label="Player profile sections">${tabs.map((tab,i)=>`<button type="button" role="tab" id="profile-tab-${i}" aria-controls="player-profile-content" aria-selected="${i===0}" tabindex="${i===0?0:-1}" data-profile-tab="${i}">${tab}</button>`).join('')}</div></div><div class="athlete-content"><div id="player-profile-content" role="tabpanel" tabindex="0" aria-labelledby="profile-tab-0"></div></div></article>`;
    const overview=()=>{
      const rateKeys=playerRateKeys(p.position);
      const ratesBody=currentStats?`<dl class="athlete-rate-grid">${rateKeys.map(key=>`<div><dt>${esc(statTitle(key))}</dt><dd>${cell(currentStats,key)}</dd></div>`).join('')}</dl><p class="athlete-data-note athlete-rate-note">Based on ${stat(currentStats['Games Played'])} recorded games. N/A means a required total is unavailable or the denominator is zero.</p>`:noData('Averages coming soon','Averages will appear after this player has recorded statistics.');
      const careerSummary=careerStats?`<dl class="athlete-career-summary">${summaryFor(careerStats).map(([title,key])=>`<div><dt>${title}</dt><dd>${summaryCell(careerStats,key)}</dd></div>`).join('')}</dl>`:noData('Career stats coming soon','No statistics have been recorded for this player.');
      const details=`<dl class="athlete-details"><div><dt>TEAM</dt><dd>${t?`<a href="${teamHref(t.id)}">${esc(t.name)}</a>`:'—'}</dd></div><div><dt>POSITION</dt><dd>${esc(position)}</dd></div>${p.additionalRoles?.length?`<div><dt>ADDITIONAL ROLES</dt><dd>${esc(p.additionalRoles.join(', '))}</dd></div>`:''}${hasNumber?`<div><dt>NUMBER</dt><dd>#${esc(p.number)}</dd></div>`:''}<div><dt>SEASON</dt><dd>${esc(label())}</dd></div>${oldNames.length?`<div><dt>HISTORY UNDER</dt><dd>${esc(oldNames.join(', '))}</dd></div>`:''}</dl>`;
      const careerBody=careerSummary+(careerStats?statTable(regular,careerColumns,archivedCareer,true):'')+archiveNote+(regular.length&&!regular.some(row=>available(row.stats.YAC))&&!isQuarterback&&!isLineman?'<p class="athlete-data-note">YAC was not included in the Seasons 1–4 archive.</p>':'')+(careerStats&&summaryFor(careerStats).some(([,key])=>combinedSummary(careerStats,key)||['Pass TDs','Rec TDs','Rush TDs'].includes(key)&&!available(careerStats[key]))?'<p class="athlete-data-note">* Combined TD count; type not supplied.</p>':'')+`<button class="athlete-text-button" type="button" data-show-profile-tab="1">View complete stats</button>`;
      return `<div class="athlete-overview-grid"><div>${card(`Season ${season.id} averages`,ratesBody)}${window.GFAFeatures?.performance(p.id)||''}${card(isQuarterback?'Career passing':isLineman?'Career blocking':isRunningBack?'Career rushing & receiving':p.position==='WR'?'Career receiving':'Career statistics',careerBody,`REGULAR SEASON · S1–4 + SEASON ${season.id}`)}</div><aside>${card('Player information',details)}${card(label(),currentStats?`<p class="athlete-card-copy">${stat(currentStats['Games Played'])} games recorded this season.</p>`:noData('Ready for Season '+season.id,'Player stats and game performances will appear here as results are recorded.'))}${window.GFAPlus?.profileMilestones(p.id)||''}</aside></div>`;
    };
    function drawStats() {
      const category=document.querySelector('#athlete-stat-category').value,stage=document.querySelector('#athlete-stat-stage').value;
      const rows=stage==='playoffs'?playoffs:regular,total=stage==='playoffs'?combine(playoffs.map(row=>row.stats)):archivedCareer;
      const cols=category==='Receiving'?receiving:seasonCategories()[category];
      document.querySelector('#athlete-stat-table').innerHTML=rows.length||stage==='players'&&currentStats?statTable(rows,cols,total,stage==='players')+(stage==='players'?archiveNote+`<p class="athlete-data-note">${esc(scoringNote)}</p>`:''):noData('Statistics coming soon','No '+(stage==='playoffs'?'playoff':'regular-season')+' statistics have been recorded under this player’s names.');
    }
    function draw(tab) {
      const content=document.querySelector('#player-profile-content');
      document.querySelectorAll('[data-profile-tab]').forEach((button,i)=>{button.setAttribute('aria-selected',String(i===tab));button.tabIndex=i===tab?0:-1;});
      content.setAttribute('aria-labelledby',`profile-tab-${tab}`);
      if(tab===0)content.innerHTML=overview();
      if(tab===1){
        const preferred=p.position==='QB'?'Passing':isRunningBack?'Rushing':['OL','LINE'].includes(p.position)?'Blocking':'Receiving';
        content.innerHTML=card('Player statistics',`<div class="athlete-filters"><label>Category <select id="athlete-stat-category">${Object.keys(seasonCategories()).map(category=>`<option${category===preferred?' selected':''}>${category}</option>`).join('')}</select></label><label>Stage <select id="athlete-stat-stage"><option value="players">Regular season</option><option value="playoffs">Playoffs</option></select></label></div><div id="athlete-stat-table"></div>`);
        document.querySelector('#athlete-stat-category').onchange=drawStats;document.querySelector('#athlete-stat-stage').onchange=drawStats;drawStats();
      }
      if(tab===2){
        const logs=season.gameLogs.filter(log=>log.playerId===p.id);
        const basePositionColumns=isQuarterback?['Completions','Attempts','Comp %','Pass Yards','Pass TDs','Pass INTs','Rush Yards','Rush TDs']:isLineman?['Blocks','Pancakes','Tackles','Sacks','INTs','TDs']:isRunningBack?['Rush Yards','Rush TDs','Receptions','Rec Yards','Rec TDs','Tackles','INTs']:['Receptions','Rec Yards','Rec TDs','YAC','Blocks','Tackles','INTs'];
        const positionColumns=[...basePositionColumns,...(isQuarterback?['Pass Yards/Attempt','Pass Yards/Completion','Pass TD %','Pass INT %']:isLineman?[]:isRunningBack?['Rush Yards/Carry','AVG','YAC/Catch']:['AVG','YAC/Catch'])];
        content.innerHTML=card('Game log',logs.length?`<div class="athlete-filters"><label>Category <select id="athlete-log-category"><option value="Position">By position</option>${Object.keys(seasonCategories()).map(category=>`<option>${esc(category)}</option>`).join('')}</select></label></div><div id="athlete-game-log-table"></div><p class="athlete-data-note">${esc(scoringNote)}</p>`:noData('No Season '+season.id+' games recorded yet','Individual game performances will appear here after results are recorded.'),label());
        if(logs.length){
          const drawLog=()=>{
            const category=document.querySelector('#athlete-log-category').value;
            const logColumns=category==='Position'?positionColumns:seasonCategories()[category].filter(key=>key!=='Games Played');
            document.querySelector('#athlete-game-log-table').innerHTML=`<div class="table-scroll"><table class="athlete-stats-table"><thead><tr><th>GAME</th>${logColumns.map(key=>`<th><abbr title="${esc(statTitle(key))}">${esc(columnLabel(key,logColumns))}</abbr></th>`).join('')}</tr></thead><tbody>${logs.map(log=>{const g=season.games.find(g=>g.id===log.gameId),opponent=g?(g.homeTeamId===(log.teamId||p.teamId)?g.awayTeamId:g.homeTeamId):null;return `<tr><th scope="row">${g?`<a href="${gameHref(g)}">Week ${esc(g.week||'—')} · ${esc(teamName(opponent))}</a>`:'Game'}</th>${logColumns.map(key=>`<td${sortAttribute(log.stats,key)}>${cell(log.stats,key,category==='Position'||['Passing','Receiving'].includes(category))}</td>`).join('')}</tr>`;}).join('')}</tbody></table></div>${playerPeriods(logs,p.id)}`;
          };
          document.querySelector('#athlete-log-category').onchange=drawLog;drawLog();
        }
      }
      if(tab===3){
        const rows=[...regular].reverse();
        const careerTable=`<div class="table-scroll"><table class="athlete-stats-table"><thead><tr><th>SEASON</th><th>TEAM</th>${careerColumns.map(key=>`<th><abbr title="${esc(statTitle(key))}">${esc(columnLabel(key,careerColumns))}</abbr></th>`).join('')}</tr></thead><tbody><tr><th scope="row">Season ${esc(season.id)}</th><td>${t?`<a href="${teamHref(t.id)}">${esc(t.name)}</a>`:'—'}</td>${careerColumns.map(key=>`<td${sortAttribute(currentStats,key)}>${cell(currentStats,key,true)}</td>`).join('')}</tr>${rows.map(row=>`<tr><th scope="row">Season ${row.s}</th><td>${historyTeam(row)}</td>${careerColumns.map(key=>`<td${sortAttribute(row.stats,key)}>${cell(row.stats,key,true)}</td>`).join('')}</tr>`).join('')}</tbody>${careerStats?`<tfoot><tr><th scope="row">Career total</th><td></td>${careerColumns.map(key=>`<td${sortAttribute(careerStats,key)}>${cell(careerStats,key,true)}</td>`).join('')}</tr></tfoot>`:''}</table></div>${blockingHint(careerColumns,careerStats)}${archiveNote}<p class="athlete-data-note">${esc(scoringNote)}</p>`;
        content.innerHTML=card('Career history',careerTable,'REGULAR SEASON')+(oldNames.length?`<p class="athlete-identity-note">Historical records under ${esc(oldNames.join(', '))} are linked to ${esc(p.name)}.</p>`:'');
      }
      if(tab===4)content.innerHTML=card('Player awards',oldAwards.length||newAwards.length?`<div class="award-grid">${oldAwards.map(awardCard).join('')}${newAwards.map(award=>`<article class="award"><span class="tag">${esc(label())}</span><h3>${esc(award.label)}</h3><p>${esc(award.detail||'')}</p></article>`).join('')}</div>`:noData('No awards recorded','Player awards will appear here when announced.'));
      document.querySelectorAll('[data-show-profile-tab]').forEach(button=>button.onclick=()=>{const index=Number(button.dataset.showProfileTab);draw(index);buttons[index].focus();});
      window.GFAFeatures?.bindProfile(p.id);
    }
    const buttons=[...document.querySelectorAll('[data-profile-tab]')];
    buttons.forEach((button,i)=>{button.onclick=()=>draw(i);button.onkeydown=e=>{let index;if(e.key==='ArrowRight')index=(i+1)%buttons.length;else if(e.key==='ArrowLeft')index=(i+buttons.length-1)%buttons.length;else if(e.key==='Home')index=0;else if(e.key==='End')index=buttons.length-1;else return;e.preventDefault();draw(index);buttons[index].focus();};});
    draw(0);document.title=`${p.name}${hasNumber?' #'+p.number:''} | ${t?.name||label()} | GFA`;
  }
  function playerPageCurrent(identifier) {
    const normal=s=>String(s||'').toLowerCase();
    const p=statPlayers.find(p=>[p.id,p.name,...(p.aliases||[])].some(name=>normal(name).trim()===normal(identifier).trim()));
    if(p)return athletePageCurrent(p);
    const profile=(season.playerProfiles||[]).find(profile=>[profile.id,profile.name,...(profile.aliases||[])].some(name=>normal(name).trim()===normal(identifier).trim()));
    const name=p?.name||profile?.name||identifier;
    const career=D.players.all.find(p=>normal(p['Player Name'])===normal(name));
    const archive=[1,2,3,4].flatMap(s=>(D.players[s]||[]).filter(p=>normal(p['Player Name'])===normal(name)).map(p=>({s,p})));
    const oldAwards=D.awards.filter(a=>normal(a.name)===normal(name));
    const rosterEntries=[...Object.values(D.rosters||{}).flatMap(teams=>Object.values(teams).flat()),...Object.values(D.rosters4||{}).flatMap(players=>Object.entries(players).map(([name,pos])=>({name,pos})))];
    const rosterEntry=rosterEntries.find(entry=>normal(entry.name)===normal(name));
    const championEntry=(D.champions||[]).flatMap(c=>c.roster).find(([,player])=>normal(player)===normal(name));
    const newAwards=p?season.awards.filter(a=>a.playerId===p.id):[];
    const isArchive=Boolean(career||archive.length||oldAwards.length||rosterEntry||championEntry);
    if(!p&&!isArchive&&!profile)return missing();
    const t=p?team(p.teamId):null,position=p?.position||career?.POS||archive.at(-1)?.p.POS||rosterEntry?.pos||championEntry?.[0];
    const hasNumber=p?.number!==undefined&&p?.number!==null&&p?.number!=='';
    const image=playerImage(p,name), stats=p?p.stats:career;
    const header=`<section class="player-profile-header" style="${colors(t)}"><a class="profile-back" href="${t?teamHref(t.id):isArchive?'#stats/all':'#teams/'+enc(season.id)}">${t?esc(t.name)+' roster':isArchive?'Career statistics':'Season '+esc(season.id)+' teams'}</a><div class="player-profile-layout"><div class="player-model ${image?'has-model':''}">${image?`<img src="${esc(image)}" alt="${esc(name)} player model">`:`<div class="player-placeholder" aria-hidden="true">${esc(hasNumber?p.number:initials(name))}</div>`}</div><div class="player-identity"><div class="eyebrow">${p?esc(label()):isArchive?'GFA PLAYER ARCHIVE':'GFA PLAYER PROFILE'}</div><h1>${esc(name)}</h1><div class="player-details">${hasNumber?`<span>#${esc(p.number)}</span>`:''}${position?`<span>${esc(position)}</span>`:''}${t?`<a href="${teamHref(t.id)}">${esc(t.name)}</a>`:isArchive?'<span>Seasons 1–4</span>':'<span>Team to be announced</span>'}</div><div class="athlete-profile-actions"><a href="#compare/${enc(season.id)}/${enc(name)}">Compare player</a>${window.GFAPlayerCards?.action(name)||''}</div>${window.GFAFeatures?.badges(name)||''}${t?`<span class="profile-team-logo season-logo">${logo(t)}</span>`:''}</div></div></section>`;
    main.innerHTML=header+`<div class="profile-tabbar" role="tablist" aria-label="Player profile sections">${['Overview','Stats','Game Log','Career','Awards'].map((tab,i)=>`<button type="button" role="tab" id="profile-tab-${i}" aria-controls="player-profile-content" aria-selected="${i===0}" tabindex="${i===0?0:-1}" data-profile-tab="${i}">${tab}</button>`).join('')}</div><div class="wrap"><div id="player-profile-content" role="tabpanel" tabindex="0" aria-labelledby="profile-tab-0"></div></div>`;
    const summary=()=>stats?`<div class="summary-grid">${(position==='QB'?[['PASS YARDS','Pass Yards'],['PASS TDs','Pass TDs'],['COMPLETION %','Comp %'],['GAMES','Games Played']]:position==='LINE'||position==='OL'?[['BLOCKS','Blocks'],['SACKS','Sacks'],['TACKLES','Tackles'],['GAMES','Games Played']]:[['REC YARDS','Rec Yards'],['REC TDs','Rec TDs'],['RECEPTIONS','Receptions'],['GAMES','Games Played']]).map(([title,key])=>`<div><small>${title}</small><strong>${fmt(stats[key],key)}</strong></div>`).join('')}</div>`:empty('Season stats coming soon','Statistics will be added as games are played.');
    const archiveColumns=['Games Played','Pass Yards','Pass TDs','Rec Yards','Rec TDs','Tackles','Sacks','Blocks',...playerRateKeys(position)];
    const archiveTable=()=>archive.length?`<div class="panel table-scroll"><table><thead><tr><th>SEASON</th>${archiveColumns.map(k=>`<th><abbr title="${esc(statTitle(k))}">${esc(window.GFAStats.playerRates[k]?.label||k)}</abbr></th>`).join('')}</tr></thead><tbody>${archive.map(({s,p})=>`<tr><td><a href="#stats/${s}">Season ${s}</a></td>${archiveColumns.map(k=>`<td${sortAttribute(p,k)}>${statCell(p,k)}</td>`).join('')}</tr>`).join('')}</tbody>${career?`<tfoot><tr><th scope="row">Career total</th>${archiveColumns.map(k=>`<td${sortAttribute(career,k)}>${statCell(career,k)}</td>`).join('')}</tr></tfoot>`:''}</table></div><p class="notes">Historical seasons match the player name recorded in the archive. Career rates use combined totals; N/A means required data is unavailable or the denominator is zero.</p>`:empty('No archived seasons','No Seasons 1–4 statistics are recorded under this player name.');
    const archiveRates=()=>stats?`<section class="panel profile-stat-section"><h3>Career averages</h3><dl class="athlete-rate-grid">${playerRateKeys(position).map(k=>`<div><dt>${esc(statTitle(k))}</dt><dd>${statCell(stats,k)}</dd></div>`).join('')}</dl><p class="notes">Calculated from recorded Seasons 1–4 totals. N/A means required data is unavailable or the denominator is zero.</p></section>`:'';

    const awardsMarkup=()=>oldAwards.length||newAwards.length?`<div class="award-grid">${oldAwards.map(awardCard).join('')}${newAwards.map(a=>`<article class="award"><span class="tag">${esc(label())}</span><h3>${esc(a.label)}</h3><p>${esc(a.detail||'')}</p></article>`).join('')}</div>`:empty('No awards recorded','Player awards will appear here when announced.');
    function draw(tab) {
      const content=document.querySelector('#player-profile-content');
      document.querySelectorAll('[data-profile-tab]').forEach((button,i)=>{button.setAttribute('aria-selected',String(i===tab));button.tabIndex=i===tab?0:-1;});
      content.setAttribute('aria-labelledby',`profile-tab-${tab}`);
      if(tab===0)content.innerHTML=`<div class="section-head"><h2>${p?esc(label())+' OVERVIEW':isArchive?'CAREER OVERVIEW':'PLAYER OVERVIEW'}</h2></div>${summary()}${archiveRates()}${window.GFAPlus?.profileMilestones(name)||''}${t?`<div class="notice"><strong>${esc(t.name)}</strong><p><a class="text-link" href="${teamHref(t.id)}">View full roster and team schedule</a></p></div>`:isArchive?'<p class="notes">Career overview reflects the Seasons 1–4 archive.</p>':'<p class="notes">Team and position will appear here when announced.</p>'}`;
      if(tab===1)content.innerHTML=`<div class="section-head"><h2>${p?esc(label()):isArchive?'CAREER':'PLAYER'} STATISTICS</h2></div>${stats?Object.entries(categories).map(([category,cols])=>`<section class="profile-stat-section"><h3>${esc(category)}</h3><div class="panel table-scroll"><table><thead><tr>${cols.map(k=>`<th><abbr title="${esc(statTitle(k))}">${esc(window.GFAStats.playerRates[k]?.label||k)}</abbr></th>`).join('')}</tr></thead><tbody><tr>${cols.map(k=>`<td${sortAttribute(stats,k)}>${statCell(stats,k)}</td>`).join('')}</tr></tbody></table></div></section>`).join(''):empty('Statistics coming soon','Statistics will be added as games are played.')}`;
      if(tab===2){const logs=p?season.gameLogs.filter(log=>log.playerId===p.id):[];content.innerHTML=`<div class="section-head"><h2>GAME LOG</h2></div>${logs.length?`<div class="panel table-scroll"><table><thead><tr><th>GAME</th><th>PASS YDS</th><th>REC YDS</th><th>REC TDs</th><th>TACKLES</th><th>SACKS</th><th>BLOCKS</th></tr></thead><tbody>${logs.map(log=>{const g=season.games.find(g=>g.id===log.gameId);const opponent=g?(g.homeTeamId===(log.teamId||p.teamId)?g.awayTeamId:g.homeTeamId):null;return `<tr><td>${g?`Week ${esc(g.week||'—')} · ${esc(teamName(opponent))}`:'Game'} </td>${['Pass Yards','Rec Yards','Rec TDs','Tackles','Sacks','Blocks'].map(k=>`<td>${fmt(log.stats?.[k],k)}</td>`).join('')}</tr>`;}).join('')}</tbody></table></div>`:empty('Game log coming soon',p||!isArchive?'Individual game performances will appear here after results are recorded.':'Individual game logs are not available in the Seasons 1–4 archive.')}`;}
      if(tab===3)content.innerHTML=`<div class="section-head"><h2>SEASON HISTORY</h2></div>${p?`<div class="notice"><strong>${esc(label())}</strong><p>${t?esc(t.name):'Team to be announced'}${hasNumber?' · #'+esc(p.number):''}${position?' · '+esc(position):''}</p></div>`:''}${archiveTable()}`;
      if(tab===4)content.innerHTML=`<div class="section-head"><h2>PLAYER AWARDS</h2></div>${awardsMarkup()}`;
    }
    const buttons=[...document.querySelectorAll('[data-profile-tab]')];
    buttons.forEach((button,i)=>{button.onclick=()=>draw(i);button.onkeydown=e=>{let index;if(e.key==='ArrowRight')index=(i+1)%buttons.length;else if(e.key==='ArrowLeft')index=(i+buttons.length-1)%buttons.length;else if(e.key==='Home')index=0;else if(e.key==='End')index=buttons.length-1;else return;e.preventDefault();draw(index);buttons[index].focus();};});
    draw(0);document.title=`${name} | GFA Player Profile`;
  }
  function route(page,parts) {
    if(!season)return false;
    if(page==='home'||page==='season'&&parts[1]===season.id)homePage();
    else if(page==='player')playerPageCurrent(decodeURIComponent(parts[1]||''));
    else if(page==='game'&&parts[1]===season.id)gamePageCurrent(decodeURIComponent(parts[2]||''));
    else if(parts[1]===season.id&&['games','schedule','teams','team','standings','stats'].includes(page))({games:schedulePage,schedule:schedulePage,teams:teamsPageCurrent,team:()=>teamPageCurrent(decodeURIComponent(parts[2]||'')),standings:standingsPageCurrent,stats:()=>statsPageCurrent(parts)})[page]();
    else return false;
    if(!['home','team','player','season','game'].includes(page))document.title=`${page==='games'||page==='schedule'?'Schedule':page.charAt(0).toUpperCase()+page.slice(1)} | ${label()}`;
    return true;
  }
  function init(data) {
    season=data;
    statPlayers=window.GFAStats.playerBlockingView(data).players;
    document.querySelector('.topline span:last-child').textContent=`${label().toUpperCase()} / ${season.status==='preseason'?'COMING SOON':'CURRENT SEASON'}`;
    document.querySelectorAll('header nav [data-current-page]').forEach(a=>a.href=`#${a.dataset.currentPage}/${enc(season.id)}`);
  }
  return {init,route,current};
})();

