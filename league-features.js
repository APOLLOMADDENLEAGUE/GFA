/* League exploration uses recorded appearances and confirmed identities. */
window.GFAFeatures=(()=>{
  const n=value=>window.GFAStats.number(value);
  const norm=value=>String(value||'').trim().toLowerCase();
  const html=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const url=encodeURIComponent;
  const metricNames={'Pass Yards':'Passing yards','Pass TDs':'Passing touchdowns','Pass INTs':'Interceptions thrown','Rec Yards':'Receiving yards','Rec TDs':'Receiving touchdowns',Receptions:'Receptions','Rush Yards':'Rushing yards','Rush TDs':'Rushing touchdowns',Tackles:'Tackles',Sacks:'Sacks',INTs:'Defensive interceptions',Blocks:'Blocks',Pancakes:'Pancakes',YAC:'Yards after catch','Games Played':'Games played','Comp %':'Completion percentage',TDs:'Total TD credits'};
  const recordMetrics=['Pass Yards','Pass TDs','Rec Yards','Receptions','Rec TDs','Rush Yards','Rush TDs','Tackles','Sacks','INTs','Blocks','YAC','Pancakes'];
  const counts=['Games Played','Completions','Attempts','Pass Yards','Pass TDs','Pass INTs','Receptions','Rec Yards','Rec TDs','YAC','Rush Attempts','Rush Yards','Rush TDs','Tackles','Sacks','INTs','Blocks','Pancakes','Safeties','Other TDs','TDs'];
  const isAwarded=g=>g.status==='final'&&g.resultType==='awarded'&&[g.homeTeamId,g.awayTeamId].includes(g.winnerTeamId);
  const isFinal=g=>g.status==='final'&&(isAwarded(g)||n(g.homeScore)!==null&&n(g.awayScore)!==null);
  const order=(a,b)=>(Number(a.week)||0)-(Number(b.week)||0)||(Number(a.round)||0)-(Number(b.round)||0)||String(a.id).localeCompare(String(b.id));
  const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  function combine(rows){
    if(!rows.length)return null;
    const result={};
    for(const key of counts){const values=rows.map(row=>n(window.GFAStats.playerValue(row,key)));result[key]=values.every(value=>value!==null)?values.reduce((total,value)=>total+value,0):null;}
    result['Comp %']=result.Completions!==null&&result.Attempts>0?100*result.Completions/result.Attempts:null;
    return window.GFAStats.withBlockingSubtotals(result,rows);
  }
  function createModel(season,archive){
    const {players,logs}=window.GFAStats.playerBlockingView(season);
    const people=new Map(),identities=new Map(),seasonRows=new Map();
    for(const p of players){people.set(p.id,{...p,current:true});identities.set(norm(p.id),p.id);identities.set(norm(p.name),p.id);}
    for(const p of players)for(const alias of p.aliases||[])if(!identities.has(norm(alias)))identities.set(norm(alias),p.id);
    const resolve=name=>identities.get(norm(name))||'archive:'+norm(name);
    for(const s of ['1','2','3','4'])for(const row of archive.players?.[s]||[]){
      const id=resolve(row['Player Name']);
      if(!people.has(id)){people.set(id,{id,name:row['Player Name'],position:row.POS,current:false});identities.set(norm(row['Player Name']),id);}
      const key=id+'|'+s;
      if(!seasonRows.has(key))seasonRows.set(key,{playerId:id,season:s,rows:[],teams:new Set()});
      const item=seasonRows.get(key);item.rows.push(row);if(row.Team)item.teams.add(row.Team);
    }
    for(const p of players)if(p.stats&&n(p.stats['Games Played'])>0)seasonRows.set(p.id+'|'+season.id,{playerId:p.id,season:season.id,rows:[p.stats],teams:new Set((season.gameLogs||[]).filter(log=>log.playerId===p.id).map(log=>season.teams.find(t=>t.id===log.teamId)?.name).filter(Boolean))});
    const history=[...seasonRows.values()].map(row=>({...row,teams:[...row.teams],stats:combine(row.rows)}));
    const careers=new Map([...people.keys()].map(id=>[id,combine(history.filter(row=>row.playerId===id).map(row=>row.stats))]));
    const teamTotals=window.GFAStats.teamTotals(season);
    const team=id=>season.teams.find(t=>t.id===id);
    const person=id=>people.get(id)||people.get(identities.get(norm(id)));
    const stats=(id,scope='current')=>scope==='career'?careers.get(person(id)?.id):person(id)?.stats;
    const outcome=(g,id)=>{const winner=isAwarded(g)?g.winnerTeamId:n(g.homeScore)>n(g.awayScore)?g.homeTeamId:n(g.awayScore)>n(g.homeScore)?g.awayTeamId:null;return winner===null?'T':winner===id?'W':'L';};
    const teamGames=id=>season.games.filter(g=>isFinal(g)&&[g.homeTeamId,g.awayTeamId].includes(id)).sort(order);
    const recordCache=new Map();
    function records(scope,key){
      const cacheKey=scope+'|'+key;if(recordCache.has(cacheKey))return recordCache.get(cacheKey);
      const source=scope==='games'?logs.map(log=>({playerId:log.playerId,sourceName:log.sourceName,stats:log.stats,gameId:log.gameId,teams:[team(log.teamId)?.name||log.teamId],season:season.id})):scope==='career'?[...careers].map(([playerId,stats])=>({playerId,stats,seasons:history.filter(row=>row.playerId===playerId).map(row=>row.season)})):history;
      const eligible=source.filter(row=>n(row.stats?.['Games Played'])>0);
      const unknown=eligible.filter(row=>n(row.stats?.[key])===null).length;
      let previous=null,rank=0;
      const rows=eligible.filter(row=>n(row.stats?.[key])!==null&&n(row.stats[key])!==0).map(row=>({...row,value:n(row.stats[key]),person:person(row.playerId)})).sort((a,b)=>b.value-a.value||(a.person?.name||a.sourceName||'').localeCompare(b.person?.name||b.sourceName||''));
      for(const [index,row] of rows.entries()){if(previous!==row.value)rank=index+1;row.rank=rank;previous=row.value;}
      const result={rows,unknown,eligible:eligible.length};recordCache.set(cacheKey,result);return result;
    }
    function activeWeek(day=today()){
      const weeks=season.schedule?.weeks||[];
      return weeks.find(w=>w.startsOn<=day&&day<=w.endsOn)||weeks.find(w=>w.startsOn>day)||weeks.at(-1)||{number:1};
    }
    function featured(day=today()){
      const week=activeWeek(day),upcoming=season.games.filter(g=>!isFinal(g)).sort(order);
      return upcoming.find(g=>g.week>=week.number)||upcoming[0]||[...season.games].filter(isFinal).sort(order).at(-1)||null;
    }
    function rankTeam(id,key,lower=false){
      const eligible=teamTotals.filter(row=>row.stats['Stat Games']>0&&n(row.stats[key])!==null),value=eligible.find(row=>row.id===id)?.stats[key];
      return value===undefined?null:{rank:1+eligible.filter(row=>lower?row.stats[key]<value:row.stats[key]>value).length,total:eligible.length};
    }
    function playerLogs(id){return logs.filter(log=>log.playerId===id).sort((a,b)=>order(season.games.find(g=>g.id===a.gameId),season.games.find(g=>g.id===b.gameId)));}
    return {season,archive,people:[...people.values()].sort((a,b)=>Number(b.current)-Number(a.current)||a.name.localeCompare(b.name)),history,person,stats,team,teamTotals,logs,records,activeWeek,featured,rankTeam,teamGames,outcome,playerLogs};
  }
  let model;
  const teamHref=id=>`#team/${url(model.season.id)}/${url(id)}`;
  const profileHref=p=>`#player/${url(p.current?p.id:p.name)}`;
  const gameHref=g=>`#${isFinal(g)?'game':'matchup'}/${url(model.season.id)}/${url(g.id)}`;
  const logo=t=>t?.logo?`<img src="${html(t.logo)}" alt="" loading="lazy" decoding="async">`:'<span>GFA</span>';
  const teamColor=t=>/^#[0-9a-f]{3}(?:[0-9a-f]{3})?$/i.test(t?.colors?.primary||'')?t.colors.primary:'#ed243d';
  const title=key=>metricNames[key]||window.GFAStats.playerRates[key]?.title||key;
  const display=(stats,key)=>{
    const minimum=stats?.partialBlocking?.[key];
    if(minimum!=null)return minimum.toLocaleString('en-US')+'+';
    const value=window.GFAStats.playerValue(stats,key),num=n(value);return window.GFAStats.isPlayerRate(key)?window.GFAStats.formatPlayerRate(value,key):num===null?'N/A':key==='Comp %'?num.toFixed(1)+'%':num.toLocaleString('en-US',{maximumFractionDigits:0});};
  const recordText=id=>{const s=model.teamTotals.find(row=>row.id===id)?.stats;return s?`${s.Wins}–${s.Losses}${s.Ties?'–'+s.Ties:''}`:'0–0';};
  const weekText=week=>{const w=model.season.schedule?.weeks?.find(w=>w.number===Number(week));if(!w)return 'Time TBA';const date=value=>new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',month:'short',day:'numeric'}).format(new Date(value+'T12:00:00Z'));return `${date(w.startsOn)} – ${date(w.endsOn)}`;};
  const score=(g,id)=>isAwarded(g)?model.outcome(g,id):isFinal(g)?String(id===g.homeTeamId?g.homeScore:g.awayScore):'—';
  const pageHead=(eyebrow,heading,description)=>`<section class="page-head feature-page-head"><div class="eyebrow">${html(eyebrow)}</div><h1>${html(heading)}</h1><p>${html(description)}</p></section>`;
  function featureNav(active){return `<nav class="feature-nav" aria-label="League exploration">${[['stats/'+model.season.id,'Statistics'],['compare/'+model.season.id,'Compare players'],['records/'+model.season.id,'Record book'],['standings/'+model.season.id,'Standings']].map(([href,label])=>`<a href="#${href}"${label===active?' aria-current="page"':''}>${label}</a>`).join('')}</nav>`;}
  function scoreStrip(){
    const root=document.querySelector('#league-score-strip');if(!root)return;
    const week=model.activeWeek(),games=model.season.games.filter(g=>g.week===week.number).sort(order);
    root.innerHTML=`<div class="score-strip-inner"><a class="score-strip-label" href="#games/${url(model.season.id)}"><span>SEASON ${html(model.season.id)}</span><strong>WEEK ${week.number}</strong><small>Scoreboard</small></a><div class="score-strip-games" id="weekly-score-games" tabindex="0" aria-label="Week ${week.number} games, scroll horizontally">${games.map(g=>`<a class="score-tile" href="${gameHref(g)}" aria-label="${html(model.team(g.awayTeamId)?.name)} ${score(g,g.awayTeamId)}, ${html(model.team(g.homeTeamId)?.name)} ${score(g,g.homeTeamId)}, ${isAwarded(g)?'overturned':isFinal(g)?'final':'upcoming'}"><span class="score-tile-status">${isAwarded(g)?'OVERTURNED':isFinal(g)?g.overtime?'FINAL · OT':'FINAL':'UPCOMING'}</span>${[g.awayTeamId,g.homeTeamId].map(id=>`<span class="score-tile-team"><span>${logo(model.team(id))}</span><b>${html(model.team(id)?.name)}</b><strong${isFinal(g)&&model.outcome(g,id)==='W'?' class="score-winner"':''}>${score(g,id)}</strong></span>`).join('')}</a>`).join('')}</div><div class="score-strip-controls"><button type="button" aria-label="Previous scoreboard games" data-score-scroll="-1">‹</button><button type="button" aria-label="Next scoreboard games" data-score-scroll="1">›</button></div></div>`;
    document.querySelectorAll('[data-score-scroll]').forEach(button=>button.onclick=()=>document.querySelector('#weekly-score-games').scrollBy({left:Number(button.dataset.scoreScroll)*360,behavior:window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'}));
  }
  function hero(){
    const g=model.featured();if(!g)return `<section class="broadcast-hero"><div class="broadcast-inner"><p class="eyebrow">${html(model.season.name)}</p><h1>THIS IS GFA.</h1><a class="btn" href="#teams/${url(model.season.id)}">Meet the teams</a></div></section>`;
    const away=model.team(g.awayTeamId),home=model.team(g.homeTeamId);
    return `<section class="broadcast-hero" style="--away-color:${teamColor(away)};--home-color:${teamColor(home)}"><div class="broadcast-field" aria-hidden="true"></div><div class="broadcast-inner"><div class="broadcast-copy"><p class="eyebrow">GFA SEASON ${html(model.season.id)}</p><h1>ALL EYES<br>ON WEEK <em>${g.week}.</em></h1><p class="broadcast-intro">Sixteen teams. One league. <br>Every snap writes the next chapter.</p><div class="broadcast-season-meta"><span>GRIDIRON 7V7</span><span>${html(model.season.status==='complete'?'SEASON COMPLETE':'REGULAR SEASON')}</span></div></div><div class="broadcast-matchup"><div class="broadcast-matchup-top"><span>${isFinal(g)?'FEATURED RESULT':'FEATURED MATCHUP'}</span><span>WEEK ${g.week} · ${html(weekText(g.week))}</span></div><div class="broadcast-teams">${[away,home].map((t,i)=>`<a href="${teamHref(t.id)}" class="broadcast-team" style="--club-color:${teamColor(t)}"><span class="broadcast-crest">${logo(t)}</span><strong>${html(t.name)}</strong><span class="broadcast-record">${recordText(t.id)} <small>${i?'HOME':'AWAY'}</small></span></a>`).join('<span class="broadcast-versus" aria-label="versus">VS</span>')}</div><div class="broadcast-matchup-bottom"><div><strong>${isFinal(g)?isAwarded(g)?'LEAGUE RULING':`${score(g,g.awayTeamId)} – ${score(g,g.homeTeamId)}`:'THE STAGE IS SET'}</strong><span>${isFinal(g)?'Recorded result':'Exact kickoff time TBA'}</span></div><a class="btn" href="${gameHref(g)}">${isFinal(g)?'View result':'Matchup preview'}</a></div></div></div></section>`;
  }
  function homeExplore(){
    return `<section class="league-explore" aria-label="Explore the league">${[['weekly','THE WEEK IN GFA','Follow every result.','Recaps, standouts, and official weekly awards.'],['playoffs','EIGHT TEAMS ADVANCE','Follow the race.','Projected seeds and quarterfinal matchups.'],['my-team','YOUR TEAM. YOUR VIEW.','Make it yours.','Keep your team’s games and players together.']].map(([page,kicker,heading,description])=>`<a href="#${page}/${url(model.season.id)}" class="league-explore-card"><span>${kicker}</span><h2>${heading}</h2><p>${description}</p></a>`).join('')}</section>`;
  }
  const recentFormGames=(data,id)=>data.teamGames(id).sort((a,b)=>(Number(a.resultOrder)||0)-(Number(b.resultOrder)||0)||order(a,b)).slice(-5);
  function form(id){
    const games=recentFormGames(model,id);
    return games.length?`<span class="form-results" aria-label="Last five recorded results, latest recorded result on the right">${games.map(g=>{
      const result=model.outcome(g,id),opponent=model.team(g.homeTeamId===id?g.awayTeamId:g.homeTeamId),description=`${{W:'Win',L:'Loss',T:'Tie'}[result]} ${g.homeTeamId===id?'vs.':'at'} ${opponent?.name}, ${isAwarded(g)?'awarded result':score(g,id)+'–'+score(g,opponent?.id)+(g.overtime?' in overtime':'')}, Week ${g.week}`;
      return `<a href="#game/${url(model.season.id)}/${url(g.id)}" class="form-result is-${result.toLowerCase()}" title="${html(description)}" aria-label="${html(description)}">${result}</a>`;
    }).join('')}</span>`:'<span class="feature-muted">No results yet</span>';
  }
  function matchup(id){
    const g=model.season.games.find(g=>g.id===id);if(!g)return false;
    const teams=[model.team(g.awayTeamId),model.team(g.homeTeamId)];
    const comparison=[['Yards per Game','Offensive yards / game',false],['Yards Allowed per Game','Yards allowed / game',true],['Points per Game','Points / game',false],['Points Allowed per Game','Points allowed / game',true],['Sacks','Sacks',false],['INTs','Defensive interceptions',false],['Point Differential','Point differential',false]];
    const values=teams.map(t=>model.teamTotals.find(row=>row.id===t.id)?.stats||{});
    const rowValue=(key,i)=>n(values[i][key])===null?'N/A':/per Game/.test(key)?Number(values[i][key]).toFixed(1):Number(values[i][key]).toLocaleString('en-US');
    const statRows=comparison.map(([key,label,lower])=>{
      const raw=values.map(s=>n(s[key]));
      return `<tr>${[0,1].map((i)=>`${i===1?`<th scope="row">${label}</th>`:''}<td class="${raw.every(v=>v!==null)&&raw[0]!==raw[1]&&(lower?raw[i]<raw[1-i]:raw[i]>raw[1-i])?'comparison-leading':''}"><strong>${rowValue(key,i)}</strong>${model.rankTeam(teams[i].id,key,lower)?`<small>#${model.rankTeam(teams[i].id,key,lower).rank} of ${model.rankTeam(teams[i].id,key,lower).total} recorded teams</small>`:''}</td>`).join('')}</tr>`;
    }).join('');
    const keyPlayers=teams.map(t=>{
      const roster=model.people.filter(p=>p.current&&p.teamId===t.id&&p.stats);
      return `<section class="league-feature-card key-player-card"><div class="feature-card-head"><span class="feature-team-mark">${logo(t)}</span><h2>${html(t.name)} players</h2></div>${[['Pass Yards','Passing yards'],['Rec Yards','Receiving yards'],['Sacks','Sacks']].map(([key,label])=>{
        const p=[...roster].filter(p=>n(p.stats[key])>0).sort((a,b)=>n(b.stats[key])-n(a.stats[key])||a.name.localeCompare(b.name))[0];
        return `<div class="key-player-row"><span>${label}</span>${p?`<a href="${profileHref(p)}">${html(p.name)}</a><strong>${display(p.stats,key)}</strong>`:'<span>Not recorded</span>'}</div>`;
      }).join('')}<p class="feature-note">Current roster leaders. Individual season totals follow each player across teams.</p></section>`;
    }).join('');
    const meetings=model.season.games.filter(other=>isFinal(other)&&[other.homeTeamId,other.awayTeamId].includes(teams[0].id)&&[other.homeTeamId,other.awayTeamId].includes(teams[1].id));
    document.querySelector('main').innerHTML=`<article class="matchup-page"><section class="matchup-hero" style="--away-color:${teamColor(teams[0])};--home-color:${teamColor(teams[1])}"><div class="wrap"><a class="feature-back" href="#games/${url(model.season.id)}">Season schedule</a><p class="eyebrow">${html(model.season.name)} · Week ${g.week}</p><h1>${isFinal(g)?'THE MATCHUP':'NEXT UP.'}</h1><div class="matchup-hero-teams">${teams.map((t,i)=>`<a href="${teamHref(t.id)}" class="matchup-hero-team"><span>${logo(t)}</span><h2>${html(t.name)}</h2><p>${recordText(t.id)} <small>${i?'HOME':'AWAY'}</small></p></a>`).join('<span class="matchup-divider">VS</span>')}</div><div class="matchup-kickoff"><span>${html(weekText(g.week))}</span><strong>${isFinal(g)?isAwarded(g)?'Overturned · awarded result':`${score(g,g.awayTeamId)} – ${score(g,g.homeTeamId)} · Final`:'Exact kickoff time TBA'}</strong>${isFinal(g)?`<a class="btn" href="#game/${url(model.season.id)}/${url(g.id)}">${isAwarded(g)?'View ruling':'View box score'}</a>`:''}</div></div></section><div class="wrap"><div class="feature-section-heading"><div><span class="feature-kicker">THE NUMBERS BEHIND THE MATCHUP</span><h2>How they stack up</h2></div><a class="text-link" href="#stats/${url(model.season.id)}/teams">All team stats</a></div><section class="league-feature-card box-team-comparison"><div class="table-scroll"><table class="feature-comparison"><thead><tr><th>${html(teams[0].name)}</th><th>SEASON ${html(model.season.id)}</th><th>${html(teams[1].name)}</th></tr></thead><tbody>${statRows}</tbody></table></div><p class="feature-note">Team totals come from recorded game snapshots. Averages exclude voided games and awarded decisions. Rankings share ties and use teams with known totals.</p></section><div class="feature-two-column">${teams.map(t=>`<section class="league-feature-card form-card"><div class="feature-card-head"><span class="feature-team-mark">${logo(t)}</span><h2>${html(t.name)} form</h2></div>${form(t.id)}<p class="feature-note">Last five recorded results in schedule order. Awarded decisions are included.</p></section>`).join('')}</div><div class="feature-section-heading"><div><span class="feature-kicker">PLAYERS TO KNOW</span><h2>On the field</h2></div><a class="text-link" href="#compare/${url(model.season.id)}">Compare players</a></div><div class="feature-two-column">${keyPlayers}</div><section class="league-feature-card feature-history-meetings"><h2>Season ${html(model.season.id)} meetings</h2>${meetings.length?meetings.map(other=>`<a href="#game/${url(model.season.id)}/${url(other.id)}">Week ${other.week} · ${score(other,teams[0].id)} – ${score(other,teams[1].id)}${isAwarded(other)?' · Awarded decision':''}</a>`).join(''):'<p>These teams have not recorded a meeting this season.</p>'}</section></div></article>`;
    document.title=`${teams[0].name} vs ${teams[1].name} | GFA Matchup`;return true;
  }
  function comparisonGroups(){return window.GFAStats.withPlayerRates({Passing:['Games Played','Completions','Attempts','Comp %','Pass Yards','Pass TDs','Pass INTs'],Receiving:['Games Played','Receptions','Rec Yards','Rec TDs','YAC','AVG','Blocks'],Rushing:['Games Played','Rush Attempts','Rush Yards','Rush TDs'],Defense:['Games Played','Tackles','Sacks','INTs','Other TDs'],Blocking:['Games Played','Blocks','Pancakes'],Scoring:['Games Played','TDs','Pass TDs','Rec TDs','Rush TDs','Other TDs']});}
  function personCard(p,scope){
    const t=model.team(p.teamId),portrait=p.portrait||p.model||model.season.playerPortraits?.[norm(p.name)];
    return `<div class="comparison-person" style="--club-color:${teamColor(t)}"><div class="comparison-person-art">${portrait?`<img src="${html(portrait)}" alt="${html(p.name)} player portrait">`:`<span>${html(p.name.replace(/^\[[^\]]+\]\s*/,'').slice(0,2).toUpperCase())}</span>`}</div><div><span class="feature-kicker">${html(p.position||'PLAYER')} · ${scope==='career'?'CAREER':'SEASON '+model.season.id}</span><h2><a href="${profileHref(p)}">${html(p.name)}</a></h2><p>${html(t?.name||'GFA archive')}</p></div></div>`;
  }
  function compare(parts){
    const first=model.person(parts[2])||model.person('csn')||model.people[0];
    const defaultMetric=first.position==='QB'?'Pass Yards':['OL','LINE'].includes(first.position)?'Blocks':first.position==='RB'?'Rush Yards':'Rec Yards';
    const second=model.person(parts[3])||model.people.filter(p=>p.current&&p.id!==first.id&&p.position===first.position&&p.stats).sort((a,b)=>(n(b.stats[defaultMetric])||0)-(n(a.stats[defaultMetric])||0)||a.name.localeCompare(b.name))[0]||model.people.find(p=>p.id!==first.id);
    if(!first||!second)return false;
    const scope=parts[4]==='career'||!first.current||!second.current?'career':'current',groups=comparisonGroups(),category=groups[parts[5]]?parts[5]:first.position==='QB'?'Passing':['OL','LINE'].includes(first.position)?'Blocking':first.position==='RB'?'Rushing':'Receiving';
    const options=selected=>model.people.map(p=>`<option value="${html(p.id)}"${p.id===selected?' selected':''}>${html(p.name)}${p.current?'':' · Archive'}</option>`).join('');
    const stats=[model.stats(first.id,scope),model.stats(second.id,scope)];
    const rows=groups[category].map(key=>{
      const numbers=stats.map(s=>n(window.GFAStats.playerValue(s,key))),lower=['Pass INTs','Pass INTs/Game','Pass INT %'].includes(key);
      return `<tr>${stats.map((s,i)=>`${i?`<th scope="row">${html(title(key))}</th>`:''}<td class="${numbers.every(v=>v!==null)&&numbers[0]!==numbers[1]&&(lower?numbers[i]<numbers[1-i]:numbers[i]>numbers[1-i])?'comparison-leading':''}">${display(s,key)}</td>`).join('')}</tr>`;
    }).join('');
    document.querySelector('main').innerHTML=pageHead('PLAYER VS. PLAYER','Settle the debate.','Pick your players. Put the numbers side by side.')+featureNav('Compare players')+`<div class="wrap"><section class="comparison-controls league-feature-card"><div><label for="compare-first">First player</label><select id="compare-first">${options(first.id)}</select></div><button class="compare-swap" type="button" aria-label="Swap compared players">Swap</button><div><label for="compare-second">Second player</label><select id="compare-second">${options(second.id)}</select></div><div><label for="compare-scope">Timeframe</label><select id="compare-scope"><option value="current"${scope==='current'?' selected':''}${!first.current||!second.current?' disabled':''}>Season ${html(model.season.id)}</option><option value="career"${scope==='career'?' selected':''}>Career · regular season</option></select></div><div><label for="compare-category">Category</label><select id="compare-category">${Object.keys(groups).map(key=>`<option${key===category?' selected':''}>${key}</option>`).join('')}</select></div></section><section class="league-feature-card comparison-panel box-team-comparison"><div class="comparison-people">${personCard(first,scope)}${personCard(second,scope)}</div><div class="table-scroll"><table class="feature-comparison"><thead><tr><th>${html(first.name)}</th><th>${html(category)}</th><th>${html(second.name)}</th></tr></thead><tbody>${rows}</tbody></table></div><p class="feature-note">${scope==='career'?'Career totals include the Seasons 1–4 archive and Season '+html(model.season.id)+' exactly once. Rates use combined counts.':'Season totals follow each player across teams.'} ${groups[category].some(key=>stats.some(s=>s?.partialBlocking?.[key]!=null))?window.GFAStats.blockingNote+' ':''}N/A means required data is unavailable or the denominator is zero. Unknown touchdown types remain unknown. Highlighted values are higher, except interceptions thrown where lower is highlighted.</p></section></div>`;
    const update=()=>{location.hash=`compare/${url(model.season.id)}/${url(document.querySelector('#compare-first').value)}/${url(document.querySelector('#compare-second').value)}/${url(document.querySelector('#compare-scope').value)}/${url(document.querySelector('#compare-category').value)}`;};
    ['first','second','scope','category'].forEach(key=>document.querySelector('#compare-'+key).onchange=update);
    document.querySelector('.compare-swap').onclick=()=>{const a=document.querySelector('#compare-first'),b=document.querySelector('#compare-second'),old=a.value;a.value=b.value;b.value=old;update();};
    document.title=`${first.name} vs ${second.name} | GFA Player Comparison`;return true;
  }
  function recordBook(parts){
    const scope=['games','season','career'].includes(parts[2])?parts[2]:'games',key=recordMetrics.includes(parts[3])?parts[3]:'Pass Yards',result=model.records(scope,key),top=result.rows[0],rows=result.rows.filter(row=>row.rank<=10);
    const scopeNames={games:'Single game · Season '+model.season.id,season:'Single season · S1–4 + '+model.season.id,career:'Career · S1–4 + '+model.season.id};
    const context=row=>scope==='games'?`<a href="#game/${url(model.season.id)}/${url(row.gameId)}">Week ${model.season.games.find(g=>g.id===row.gameId)?.week} · ${html(row.teams.join(', '))}</a>`:scope==='season'?`Season ${html(row.season)} · ${html(row.teams.join(', ')||'Team not recorded')}`:row.seasons.map(s=>'Season '+s).join(', ');
    document.querySelector('main').innerHTML=pageHead('THE RECORDED STANDARD','The record book.','The performances that set the pace. Regular-season records from the available GFA archive.')+featureNav('Record book')+`<div class="wrap"><div class="record-filters"><div class="record-scope-tabs" role="group" aria-label="Record timeframe">${Object.entries(scopeNames).map(([id,name])=>`<a href="#records/${url(model.season.id)}/${id}/${url(key)}"${scope===id?' aria-current="page"':''}>${name}</a>`).join('')}</div><label for="record-category">Statistic <select id="record-category">${recordMetrics.map(metric=>`<option value="${html(metric)}"${metric===key?' selected':''}>${html(title(metric))}</option>`).join('')}</select></label></div>${top?`<section class="record-feature" style="--club-color:${teamColor(model.team(top.person?.teamId))}"><div><span class="feature-kicker">${html(scopeNames[scope])} · ${html(title(key))}</span><h2>${html(top.person?.name||top.sourceName)}</h2><p>${context(top)}${result.rows.filter(row=>row.rank===1).length>1?' · Shared record':''}</p>${top.person?`<a class="btn secondary" href="${profileHref(top.person)}">View player</a>`:''}</div><div class="record-feature-value"><strong>${display(top.stats,key)}</strong><span>${html(title(key))}</span></div></section>`:'<section class="league-feature-card feature-empty"><h2>No recorded total yet</h2><p>Complete, nonzero records will appear when the required statistics are available.</p></section>'}<section class="league-feature-card"><div class="table-scroll"><table class="record-table" data-sort-id="records-${scope}-${url(key)}"><thead><tr><th>RANK</th><th>PLAYER</th><th>${html(title(key))}</th><th>${scope==='games'?'GAME':scope==='season'?'SEASON / TEAM':'SEASONS'}</th></tr></thead><tbody>${rows.map(row=>`<tr><td><span class="record-rank${row.rank<=3?' is-podium':''}">${row.rank}</span></td><td>${row.person?`<a href="${profileHref(row.person)}">${html(row.person.name)}</a>`:html(row.sourceName)}</td><td data-sort-value="${row.value}"><strong>${display(row.stats,key)}</strong></td><td>${context(row)}</td></tr>`).join('')}</tbody></table></div><p class="feature-note">${scope==='games'?'Single-game records cover Season '+html(model.season.id)+' only; archived player game logs are not available.':'Season and career records use recorded regular-season totals. Season 4 includes averaged fill-in games from the source archive.'} Ties share a rank. ${result.unknown?result.unknown+' incomplete totals are excluded for this statistic. ':''}These are reported records from available data. Voided statistics are excluded.</p></section></div>`;
    document.querySelector('#record-category').onchange=e=>{location.hash=`records/${url(model.season.id)}/${scope}/${url(e.target.value)}`;};
    document.title=`${title(key)} records | GFA`;return true;
  }
  function badges(id){
    if(!model)return '';
    const resolvedId=model.person(id)?.id||id,earned=[];
    for(const scope of ['career','season','games'])for(const key of recordMetrics){
      const result=model.records(scope,key);
      if(result.rows.some(row=>row.rank===1&&row.playerId===resolvedId))earned.push({scope,key});
    }
    return earned.length?`<div class="player-record-badges" aria-label="Recorded league records">${earned.slice(0,3).map(({scope,key})=>`<a href="#records/${url(model.season.id)}/${scope}/${url(key)}">${scope==='games'?'Season '+html(model.season.id)+' game':scope==='season'?'Season':'Career'} record · ${html(title(key))}</a>`).join('')}</div>`:'';
  }
  function chartData(id,key){
    return model.playerLogs(id).map((log,index)=>{const game=model.season.games.find(g=>g.id===log.gameId),opponent=model.team(game.homeTeamId===log.teamId?game.awayTeamId:game.homeTeamId);return {index:index+1,gameId:game.id,week:game.week,opponent:opponent?.name||'Opponent',value:n(window.GFAStats.playerValue(log.stats,key))};});
  }
  function chart(id,key){
    const rows=chartData(id,key),known=rows.filter(row=>row.value!==null);
    if(!known.length)return '<p class="feature-note">No values supplied for this statistic yet.</p>';
    const min=Math.min(0,...known.map(row=>row.value)),max=Math.max(0,...known.map(row=>row.value)),span=max-min||1;
    const x=index=>96+(rows.length===1?248:index*496/(rows.length-1)),y=value=>192-(value-min)*150/span;
    let segments=[],segment=[];
    for(const [i,row] of rows.entries()){if(row.value===null){if(segment.length)segments.push(segment);segment=[];}else segment.push(`${x(i)},${y(row.value)}`);}if(segment.length)segments.push(segment);
    return `<div class="performance-chart"><svg viewBox="0 0 640 246" role="img" aria-label="${html(title(key))} across ${rows.length} recorded games"><title>${html(title(key))} by game in schedule order</title>${[0,.5,1].map(t=>{const value=min+span*t;return `<line x1="96" x2="592" y1="${y(value)}" y2="${y(value)}" class="chart-grid-line"/><text x="83" y="${y(value)+5}" text-anchor="end" class="chart-axis">${value.toLocaleString('en-US',{maximumFractionDigits:1})}</text>`;}).join('')}${segments.map(points=>points.length>1?`<polyline points="${points.join(' ')}" class="chart-line"/>`:'').join('')}${rows.map((row,i)=>`${row.value!==null?`<circle cx="${x(i)}" cy="${y(row.value)}" r="5" class="chart-point"><title>Game ${row.index}: ${html(row.opponent)}, ${row.value}</title></circle>`:''}<text x="${x(i)}" y="223" text-anchor="middle" class="chart-axis">G${row.index}</text>`).join('')}</svg></div><div class="chart-summary"><span>Highest recorded <strong>${Math.max(...known.map(row=>row.value)).toLocaleString('en-US')}</strong></span><span>Values available <strong>${known.length} / ${rows.length} games</strong></span></div><details class="chart-values"><summary>View game values</summary><div class="table-scroll"><table><thead><tr><th>GAME</th><th>OPPONENT</th><th>${html(title(key))}</th></tr></thead><tbody>${rows.map(row=>`<tr><td><a href="#game/${url(model.season.id)}/${url(row.gameId)}">G${row.index} · Week ${row.week}</a></td><td>${html(row.opponent)}</td><td>${row.value===null?'N/A':row.value.toLocaleString('en-US',{maximumFractionDigits:1})}</td></tr>`).join('')}</tbody></table></div></details>`;
  }
  function performance(id){
    if(!model||!model.playerLogs(id).length)return '';
    const p=model.person(id),key=p.position==='QB'?'Pass Yards':['OL','LINE'].includes(p.position)?'Blocks':'Rec Yards';
    const metrics=[...new Set([key,...recordMetrics,'Pass INTs','TDs'])];
    return `<section class="athlete-card performance-card" aria-labelledby="performance-title"><div class="athlete-card-heading"><h2 id="performance-title">Season ${html(model.season.id)} performance</h2><label for="performance-metric">Statistic <select id="performance-metric">${metrics.map(metric=>`<option value="${html(metric)}">${html(title(metric))}</option>`).join('')}</select></label></div><div id="player-performance-chart">${chart(id,key)}</div><p class="athlete-data-note athlete-rate-note">Games follow schedule order. Missing values stay blank; voided statistics are excluded.</p></section>`;
  }
  function bindProfile(id){const select=document.querySelector('#performance-metric');if(select)select.onchange=()=>{document.querySelector('#player-performance-chart').innerHTML=chart(id,select.value);};}
  const confirmedMoves=[
    {playerId:'spxrks',from:'hexxed',to:'pink-kangaroos'},
    {playerId:'cbz',from:'ghost',to:'tapirs'},
    {playerId:'devil',from:'pink-flamingos',to:'mambas'},
    {playerId:'qwack',from:'pink-flamingos',to:'primetime'},
    {playerId:'sean706',from:'pink-flamingos',to:'primetime'},
    {playerId:'dongabe',from:'mambas',to:'primetime'},
    {playerId:'velacrus',from:'tapirs',to:'pink-flamingos'}
  ];
  function teamHistory(id){
    if(!model)return '';
    const games=model.teamGames(id),recent=games.slice(-5).reverse(),moves=confirmedMoves.filter(move=>[move.from,move.to].includes(id));
    const appearances=new Map();
    for(const log of model.logs.filter(log=>log.teamId===id)){const key=log.playerId||log.sourceName;if(!appearances.has(key))appearances.set(key,{person:model.person(log.playerId),name:log.sourceName,games:new Set()});appearances.get(key).games.add(log.gameId);}
    return `<section class="team-history-section" aria-labelledby="team-history-title"><div class="section-head"><h2 id="team-history-title">THE SEASON STORY</h2><span class="tag">SEASON ${html(model.season.id)}</span></div><div class="feature-two-column"><div class="team-history-card"><h3>Recorded results</h3>${recent.length?`<ol class="team-history-results">${recent.map(g=>{const opponent=model.team(g.homeTeamId===id?g.awayTeamId:g.homeTeamId);return `<li><span class="form-result is-${model.outcome(g,id).toLowerCase()}">${model.outcome(g,id)}</span><a href="#game/${url(model.season.id)}/${url(g.id)}">${html(opponent?.name)}<small>Week ${g.week}${isAwarded(g)?' · Awarded decision':''}</small></a><strong>${isAwarded(g)?'AWARDED':score(g,id)+'–'+score(g,opponent?.id)}</strong></li>`;}).join('')}</ol>`:'<p>No results recorded yet.</p>'}<p class="feature-note">Latest five results in schedule order.</p></div><div class="team-history-card"><h3>Confirmed roster moves</h3>${moves.length?moves.map(move=>{const p=model.person(move.playerId);return `<div class="roster-move"><a href="${profileHref(p)}">${html(p.name)}</a><p><a href="${teamHref(move.from)}">${html(model.team(move.from)?.name)}</a><span>to</span><a href="${teamHref(move.to)}">${html(model.team(move.to)?.name)}</a></p></div>`;}).join(''):'<p>No confirmed transfers recorded for this team.</p>'}<p class="feature-note">League-confirmed moves. Exact effective dates were not supplied. Historical team statistics stay with their recorded team.</p></div></div><details class="team-appearance-details"><summary>Players who appeared this season · ${appearances.size}</summary><div class="table-scroll"><table><thead><tr><th>PLAYER</th><th>RECORDED APPEARANCES</th><th>CURRENT ROSTER</th></tr></thead><tbody>${[...appearances.values()].sort((a,b)=>b.games.size-a.games.size).map(row=>`<tr><td>${row.person?`<a href="${profileHref(row.person)}">${html(row.person.name)}</a>`:html(row.name)}</td><td>${row.games.size}</td><td>${html(model.team(row.person?.teamId)?.name||'Unconfirmed')}</td></tr>`).join('')}</tbody></table></div></details></section>`;
  }
  function init(season,archive){model=createModel(season,archive);scoreStrip();}
  function route(page,parts){
    if(!model)return false;
    const decoded=parts.map(part=>decodeURIComponent(part));
    if(decoded[1]!==model.season.id)return false;
    if(page==='matchup')return matchup(decoded[2]);
    if(page==='compare')return compare(decoded);
    if(page==='records')return recordBook(decoded);
    return false;
  }
  return {init,route,hero,homeExplore,form,recentFormGames,badges,performance,bindProfile,teamHistory,createModel,combine,chartData,confirmedMoves,recordMetrics,getModel:()=>model};
})();
