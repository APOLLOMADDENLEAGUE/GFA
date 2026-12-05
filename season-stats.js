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

  function leaders(players,key,{kind='',limit=3,minAttempts=0}={}) {
    const eligible=players.filter(p=>{
      const s=p.stats||{};
      if(!number(s['Games Played']))return false;
      if(kind==='passing')return number(s.Attempts)>0&&number(s.Attempts)>=minAttempts;
      if(kind==='receiving')return number(s.Receptions)>0||number(s['Rec Yards'])!==null&&number(s['Rec Yards'])!==0;
      if(kind==='rushing')return number(s['Rush Yards'])!==null&&number(s['Rush Yards'])!==0||number(s['Rush Attempts'])>0||number(s['Rush TDs'])>0;
      return true;
    });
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
  return {number,teamTotals,countingGames,leaders};
})();
