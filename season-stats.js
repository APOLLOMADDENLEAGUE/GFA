/* Season statistics are anchored to game-time team IDs, never current rosters. */
window.GFAStats = (() => {
  const number = value => {
    if(value===null||value===undefined||value===''||typeof value==='boolean')return null;
    const n=Number(String(value).replaceAll(',','').replace(/%$/,''));
    return Number.isFinite(n)?n:null;
  };
  const awarded = g => g.status==='final'&&g.resultType==='awarded'&&[g.homeTeamId,g.awayTeamId].includes(g.winnerTeamId);
  const final = g => g.status==='final'&&(awarded(g)||number(g.homeScore)!==null&&number(g.awayScore)!==null);
  const countingGames = data => data.games.filter(g=>final(g)&&!awarded(g)&&g.statsStatus!=='void');
  const sum = values => !values.length||values.some(v=>number(v)===null)?null:values.reduce((total,v)=>total+number(v),0);

  // Keep the official fields null when incomplete. Only the display and its
  // numeric sort use these minimums. Rates, leaders and records need full data.
  const blockingNote = 'A + marks a minimum. Some blocks or pancakes were not reported.';
  function withBlockingSubtotals(totals, rows) {
    const partialBlocking = {};
    for (const key of ['Blocks', 'Pancakes']) {
      if (number(totals[key]) !== null) continue;
      const known = rows.map(row => number(row[key] ?? row.partialBlocking?.[key]))
        .filter(value => value !== null);
      if (known.length) partialBlocking[key] = known.reduce((a, b) => a + b, 0);
    }
    return Object.keys(partialBlocking).length ? {...totals, partialBlocking} : totals;
  }

  function playerBlockingView(data) {
    const games = new Map(countingGames(data).map(game => [game.id, game]));
    const byPlayer = new Map(), logs = [];
    for (const log of data.gameLogs || []) {
      const game = games.get(log.gameId);
      if (!game) continue;
      let stats = log.stats;
      // Use individual sessions only for fields missing from the combined
      // line. Regulation and overtime still count as a single appearance.
      if (game.statParts?.length && log.playerId && (stats.Blocks == null || stats.Pancakes == null)) {
        const parts = game.statParts.flatMap(part => part.gameLogs)
          .filter(row => row.playerId === log.playerId && row.teamId === log.teamId);
        stats = withBlockingSubtotals(stats, parts.map(row => row.stats));
      }
      logs.push(stats === log.stats ? log : {...log, stats});
      if (!byPlayer.has(log.playerId)) byPlayer.set(log.playerId, []);
      byPlayer.get(log.playerId).push(stats);
    }
    const players = data.players.map(player => {
      if (!player.stats) return player;
      const stats = withBlockingSubtotals(player.stats, byPlayer.get(player.id) || []);
      return stats === player.stats ? player : {...player, stats};
    });
    return {players, logs};
  }

  // Rates are views of counting totals. Never persist or add rounded averages.
  const playerRates={};
  const rate=(key,numerator,denominator,label,title,decimals=1,multiplier=1)=>{
    playerRates[key]={numerator,denominator,label,title,decimals,multiplier};
    return key;
  };
  const playerRateGroups={
    Passing:[
      rate('Pass Yards/Game','Pass Yards','Games Played','PASS YDS/G','Passing yards per game'),
      rate('Pass Yards/Attempt','Pass Yards','Attempts','Y/A','Passing yards per attempt'),
      rate('Pass Yards/Completion','Pass Yards','Completions','Y/CMP','Passing yards per completion'),
      rate('Pass TDs/Game','Pass TDs','Games Played','PASS TD/G','Passing touchdowns per game',2),
      rate('Pass INTs/Game','Pass INTs','Games Played','PASS INT/G','Interceptions thrown per game',2),
      rate('Pass TD %','Pass TDs','Attempts','TD%','Passing touchdown percentage',2,100),
      rate('Pass INT %','Pass INTs','Attempts','INT%','Passing interception percentage',2,100)
    ],
    Receiving:[
      rate('AVG','Rec Yards','Receptions','Y/C','Yards per catch'),
      rate('Rec Yards/Game','Rec Yards','Games Played','REC YDS/G','Receiving yards per game'),
      rate('Receptions/Game','Receptions','Games Played','REC/G','Receptions per game'),
      rate('Rec TDs/Game','Rec TDs','Games Played','REC TD/G','Receiving touchdowns per game',2),
      rate('YAC/Catch','YAC','Receptions','YAC/C','Yards after catch per reception')
    ],
    Rushing:[
      rate('Rush Yards/Carry','Rush Yards','Rush Attempts','Y/CAR','Rushing yards per carry'),
      rate('Rush Yards/Game','Rush Yards','Games Played','RUSH YDS/G','Rushing yards per game'),
      rate('Rush TDs/Game','Rush TDs','Games Played','RUSH TD/G','Rushing touchdowns per game',2)
    ],
    Defense:[
      rate('Tackles/Game','Tackles','Games Played','TKL/G','Tackles per game',2),
      rate('Sacks/Game','Sacks','Games Played','SACK/G','Sacks per game',2),
      rate('INTs/Game','INTs','Games Played','DEF INT/G','Defensive interceptions per game',2)
    ],
    Blocking:[
      rate('Blocks/Game','Blocks','Games Played','BLK/G','Blocks per game'),
      rate('Pancakes/Game','Pancakes','Games Played','PAN/G','Pancakes per game',2)
    ],
    Scoring:[rate('TD Credits/Game','TDs','Games Played','TD/G','Total TD credits per game, including passing credits',2)]
  };
  const isPlayerRate=key=>Object.hasOwn(playerRates,key);
  function playerValue(stats,key) {
    if(!stats)return null;
    if(isPlayerRate(key)){
      const {numerator,denominator,multiplier}=playerRates[key];
      const top=number(playerValue(stats,numerator)),bottom=number(stats[denominator]);
      return top===null||bottom===null||bottom<=0?null:multiplier*top/bottom;
    }
    if(key!=='TDs')return stats[key];
    if(number(stats.TDs)!==null)return stats.TDs;
    if(number(stats['Recorded TDs'])!==null)return stats['Recorded TDs'];
    const types=['Pass TDs','Rec TDs','Rush TDs'];
    return types.every(type=>number(stats[type])!==null)?types.reduce((total,type)=>total+number(stats[type]),0)+(number(stats['Other TDs'])||0):null;
  }
  function formatPlayerRate(value,key) {
    const n=number(value),definition=playerRates[key];
    if(n===null)return 'N/A';
    return n.toLocaleString('en-US',{minimumFractionDigits:definition.decimals,maximumFractionDigits:definition.decimals})+(definition.multiplier===100?'%':'');
  }
  const withPlayerRates=groups=>Object.fromEntries(Object.entries(groups).map(([name,keys])=>[name,[...new Set([...keys,...(playerRateGroups[name]||[])])]]));

  function teamTotals(data) {
    const played=countingGames(data);
    const logs=new Map();
    for(const log of data.gameLogs||[]){
      const key=log.gameId+'|'+log.teamId;
      if(!logs.has(key))logs.set(key,[]);
      logs.get(key).push(log.stats||{});
    }
    return data.teams.map(team=>{
      const id=team.id;
      const games=played.filter(g=>[g.homeTeamId,g.awayTeamId].includes(id));
      const decisions=data.games.filter(g=>final(g)&&[g.homeTeamId,g.awayTeamId].includes(id));
      const opponent=g=>g.homeTeamId===id?g.awayTeamId:g.homeTeamId;
      const field=(g,key,other=false)=>{
        const tid=other?opponent(g):id;
        const reported=g.teamStats?.[tid]?.[key];
        if(number(reported)!==null)return number(reported);
        // A missing reported field may be reconstructed only from this game's
        // complete team snapshot. An incomplete field remains unknown.
        const rows=logs.get(g.id+'|'+tid)||[];
        return rows.length===7?sum(rows.map(row=>row[key])):null;
      };
      const total=(key,other=false)=>sum(games.map(g=>field(g,key,other)));
      const stats={'Games Played':decisions.length,'Stat Games':games.filter(g=>number(g.teamStats?.[id]?.['Total Yards'])!==null).length,
        Wins:0,Losses:0,Ties:0,'Points For':0,'Points Against':0};
      for(const game of decisions){
        const winner=awarded(game)?game.winnerTeamId:number(game.homeScore)>number(game.awayScore)?game.homeTeamId:number(game.homeScore)<number(game.awayScore)?game.awayTeamId:null;
        stats[winner===null?'Ties':winner===id?'Wins':'Losses']++;
      }
      for(const game of games){
        stats['Points For']+=number(id===game.homeTeamId?game.homeScore:game.awayScore);
        stats['Points Against']+=number(id===game.homeTeamId?game.awayScore:game.homeScore);
      }
      stats['Point Differential']=stats['Points For']-stats['Points Against'];
      for(const key of ['Total Yards','Pass Yards','Rush Yards','Completions','Attempts','Sacks','Tackles','INTs','Blocks','Pancakes','YAC','Pass TDs','Rush TDs','Rec TDs'])stats[key]=total(key);
      stats['Yards Allowed']=total('Total Yards',true);
      stats['Pass Yards Allowed']=total('Pass Yards',true);
      stats['Rush Yards Allowed']=total('Rush Yards',true);
      stats['Sacks Allowed']=total('Sacks',true);
      stats['Pass INTs']=total('INTs',true);
      stats['Turnover Margin']=stats.INTs===null||stats['Pass INTs']===null?null:stats.INTs-stats['Pass INTs'];
      stats['Comp %']=stats.Completions===null||!stats.Attempts?null:100*stats.Completions/stats.Attempts;
      for(const [key,totalKey] of [['Yards per Game','Total Yards'],['Yards Allowed per Game','Yards Allowed'],['Points per Game','Points For'],['Points Allowed per Game','Points Against']]){
        stats[key]=!games.length||stats[totalKey]===null?null:stats[totalKey]/games.length;
      }
      return {id:team.id,name:team.name,team,stats,gameIds:games.map(g=>g.id)};
    });
  }

  function playerEligible(player,{kind='',minAttempts=0}={}) {
    const s=player.stats||{};
    if(!(number(s['Games Played'])>0))return false;
    if(kind==='passing')return number(s.Attempts)>0&&number(s.Attempts)>=minAttempts;
    if(kind==='receiving')return number(s.Receptions)>0||number(s['Rec Yards'])!==null&&number(s['Rec Yards'])!==0;
    if(kind==='rushing')return number(s['Rush Yards'])!==null&&number(s['Rush Yards'])!==0||number(s['Rush Attempts'])>0||number(s['Rush TDs'])>0;
    return true;
  }

  // Profile places use competition ranks (1, 1, 3) across the same league
  // participants as the leaders. Unknown totals and inactive players cannot rank.
  function playerRank(players,playerId,key,options={}) {
    const value=stats=>{
      if(key==='Comp %'){
        const completions=number(stats?.Completions),attempts=number(stats?.Attempts);
        return completions===null||attempts===null||attempts<=0?null:100*completions/attempts;
      }
      return number(playerValue(stats,key));
    };
    const eligible=players.filter(player=>playerEligible(player,options));
    const target=eligible.find(player=>player.id===playerId);
    const targetValue=target?value(target.stats):null;
    if(targetValue===null)return null;
    const values=eligible.map(player=>value(player.stats)).filter(value=>value!==null);
    return {rank:1+values.filter(value=>value>targetValue).length,tied:values.filter(value=>value===targetValue).length>1};
  }

  function formatPlayerRank(result) {
    if(!result||!Number.isInteger(result.rank)||result.rank<1)return '—';
    const n=result.rank,lastTwo=n%100;
    const suffix=lastTwo>=11&&lastTwo<=13?'th':({1:'st',2:'nd',3:'rd'}[n%10]||'th');
    return `${result.tied?'T-':''}${n}${suffix}`;
  }

  function leaders(players,key,{kind='',limit=3,minAttempts=0}={}) {
    const eligible=players.filter(player=>playerEligible(player,{kind,minAttempts}));
    const unknown=eligible.filter(p=>number(p.stats[key])===null).length;
    const sorted=eligible.filter(p=>number(p.stats[key])!==null&&number(p.stats[key])!==0)
      .sort((a,b)=>number(b.stats[key])-number(a.stats[key])||a.name.localeCompare(b.name));
    let last=null,rank=0;
    const ranked=sorted.map((player,index)=>{
      const value=number(player.stats[key]);
      if(value!==last)rank=index+1;
      last=value;
      return {player,value,rank};
    }).filter(row=>row.rank<=limit);
    return {ranked,unknown,eligible:eligible.length,complete:eligible.length-unknown};
  }
  return {number,teamTotals,countingGames,leaders,playerRank,formatPlayerRank,playerRates,playerRateGroups,isPlayerRate,playerValue,formatPlayerRate,withPlayerRates,
    blockingNote,withBlockingSubtotals,playerBlockingView};
})();
