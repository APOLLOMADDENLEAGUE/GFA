/* NFL wild-card procedures adapted to GFA's single league: no division or
 * conference filters. Missing data and a coin toss never become an invented seed.
 * Reference: https://www.nfl.com/standings/tie-breaking-procedures */
window.GFAPlayoffs=(()=>{
  const format={qualifiers:8,byes:0,pairings:[[1,8],[2,7],[3,6],[4,5]],tiebreakers:'nfl-wild-card-no-divisions'};
  const finite=value=>value!==null&&value!==undefined&&value!==''&&Number.isFinite(Number(value));
  const awarded=g=>g.status==='final'&&g.resultType==='awarded'&&[g.homeTeamId,g.awayTeamId].includes(g.winnerTeamId);
  const final=g=>g.status==='final'&&(awarded(g)||finite(g.homeScore)&&finite(g.awayScore));
  const fraction=(num,den=1)=>({num,den:den||1});
  const compare=(a,b)=>a.num*b.den-b.num*a.den;
  const percentage=value=>value?value.num/value.den:0;
  const steps=['Head-to-head','Common games (minimum four)','Strength of victory','Strength of schedule','Combined points ranking','Net points','Net touchdowns','League coin toss'];
  function table(data,options=format){
    const games=data.games.filter(final),byId=new Map(data.teams.map(team=>[team.id,{team,id:team.id,w:0,l:0,t:0,gp:0,pf:0,pa:0,games:[],seed:null,seedFrom:null,seedTo:null,tieReason:''}]));
    const opponent=(g,id)=>g.homeTeamId===id?g.awayTeamId:g.homeTeamId;
    const winning=g=>awarded(g)?g.winnerTeamId:Number(g.homeScore)>Number(g.awayScore)?g.homeTeamId:Number(g.homeScore)<Number(g.awayScore)?g.awayTeamId:null;
    const outcome=(g,id)=>winning(g)===null?'T':winning(g)===id?'W':'L';
    for(const g of games)for(const id of [g.homeTeamId,g.awayTeamId]){
      const row=byId.get(id);if(!row)continue;
      row.gp++;row.games.push(g);row[{W:'w',L:'l',T:'t'}[outcome(g,id)]]++;
      if(!awarded(g)&&g.statsStatus!=='void'){row.pf+=Number(id===g.homeTeamId?g.homeScore:g.awayScore);row.pa+=Number(id===g.homeTeamId?g.awayScore:g.homeScore);}
    }
    const rows=[...byId.values()];
    const record=(list,id)=>fraction(list.reduce((total,g)=>total+(outcome(g,id)==='W'?2:outcome(g,id)==='T'?1:0),0),2*list.length);
    const strength=(row,onlyWins)=>{
      const opponents=row.games.filter(g=>!onlyWins||outcome(g,row.id)==='W').map(g=>byId.get(opponent(g,row.id))).filter(Boolean);
      return fraction(opponents.reduce((sum,row)=>sum+2*row.w+row.t,0),2*opponents.reduce((sum,row)=>sum+row.gp,0));
    };
    const pointsRank=row=>1+rows.filter(other=>other.pf>row.pf).length+1+rows.filter(other=>other.pa<row.pa).length;
    function netTD(row){
      const played=row.games.filter(g=>!awarded(g)&&g.statsStatus!=='void');
      const count=(g,id)=>{const stats=g.teamStats?.[id];if(finite(stats?.Touchdowns))return Number(stats.Touchdowns);const keys=['Rec TDs','Rush TDs','Other TDs'];return keys.every(key=>finite(stats?.[key]))?keys.reduce((sum,key)=>sum+Number(stats[key]),0):null;};
      let total=0;for(const g of played){const own=count(g,row.id),other=count(g,opponent(g,row.id));if(own===null||other===null)return null;total+=own-other;}return fraction(total);
    }
    for(const row of rows){
      row.pct=fraction(2*row.w+row.t,2*row.gp);row.sov=strength(row,true);row.sos=strength(row,false);row.pointRank=pointsRank(row);
      row.remaining=data.games.filter(g=>!final(g)&&[g.homeTeamId,g.awayTeamId].includes(row.id)).length;
      row.totalScheduled=data.games.filter(g=>[g.homeTeamId,g.awayTeamId].includes(row.id)).length;
      row.minPct=fraction(2*row.w+row.t,2*row.totalScheduled);row.maxPct=fraction(2*(row.w+row.remaining)+row.t,2*row.totalScheduled);
    }
    function choose(clubs){
      if(clubs.length===1)return {winner:clubs[0],reason:'Winning percentage'};
      if(clubs.length===2){
        const meetings=clubs[0].games.filter(g=>opponent(g,clubs[0].id)===clubs[1].id);
        if(meetings.length){const difference=compare(record(meetings,clubs[0].id),record(meetings,clubs[1].id));if(difference)return {winner:clubs[difference>0?0:1],reason:'Head-to-head'};}
      }else{
        const swept=(club,result)=>clubs.every(other=>other.id===club.id||club.games.some(g=>opponent(g,club.id)===other.id&&outcome(g,club.id)===result));
        const winner=clubs.find(club=>swept(club,'W'));if(winner)return {winner,reason:'Head-to-head sweep'};
        const loser=clubs.find(club=>swept(club,'L'));if(loser)return choose(clubs.filter(club=>club.id!==loser.id));
      }
      const ids=new Set(clubs.map(club=>club.id));
      const sets=clubs.map(club=>new Set(club.games.map(g=>opponent(g,club.id)).filter(id=>!ids.has(id))));
      const common=[...sets[0]].filter(id=>sets.every(set=>set.has(id)));
      const commonGames=clubs.map(club=>club.games.filter(g=>common.includes(opponent(g,club.id))));
      const criteria=[];
      if(commonGames.every(list=>list.length>=4))criteria.push({name:'Common games',values:clubs.map((club,i)=>record(commonGames[i],club.id))});
      criteria.push({name:'Strength of victory',values:clubs.map(club=>club.sov)},{name:'Strength of schedule',values:clubs.map(club=>club.sos)},{name:'Combined points ranking',lower:true,values:clubs.map(club=>fraction(club.pointRank))},{name:'Net points',values:clubs.map(club=>fraction(club.pf-club.pa))},{name:'Net touchdowns',values:clubs.map(netTD)});
      for(const criterion of criteria){
        if(criterion.values.some(value=>value===null))return {tied:clubs,reason:'Incomplete '+criterion.name.toLowerCase()+' data'};
        const best=criterion.values.reduce((a,b)=>(criterion.lower?compare(a,b)<0:compare(a,b)>0)?a:b);
        const remaining=clubs.filter((club,i)=>compare(criterion.values[i],best)===0);
        if(remaining.length===1)return {winner:remaining[0],reason:criterion.name};
        // NFL restarts the applicable two-/multi-club procedure after narrowing.
        if(remaining.length<clubs.length)return choose(remaining);
      }
      return {tied:clubs,reason:'League coin toss required'};
    }
    const sorted=[...rows].sort((a,b)=>compare(b.pct,a.pct)||a.team.name.localeCompare(b.team.name)),ordered=[];
    let cursor=1;
    while(sorted.length){
      const pct=sorted[0].pct,group=sorted.filter(row=>compare(row.pct,pct)===0);
      for(const row of group)sorted.splice(sorted.indexOf(row),1);
      let pending=[...group];
      while(pending.length){
        const selected=choose(pending);
        if(selected.winner){const row=selected.winner;row.seed=row.seedFrom=row.seedTo=cursor++;row.tieReason=group.length>1?(pending.length===1?'Remaining tiebreak order':selected.reason):'Winning percentage';ordered.push(row);pending=pending.filter(item=>item.id!==row.id);}
        else{const tied=[...selected.tied].sort((a,b)=>a.team.name.localeCompare(b.team.name));for(const row of tied){row.seedFrom=cursor;row.seedTo=cursor+tied.length-1;row.tieReason=selected.reason;ordered.push(row);}cursor+=tied.length;pending=pending.filter(row=>!tied.includes(row));}
      }
    }
    const qualifiers=options.qualifiers||8,complete=data.games.length>0&&data.games.every(final);
    for(const row of ordered){
      row.projected=row.seedTo<=qualifiers?'field':row.seedFrom>qualifiers?'outside':'cutline-tie';
      const others=rows.filter(other=>other.id!==row.id);
      const canReach=others.filter(other=>compare(other.maxPct,row.minPct)>=0).length;
      const guaranteedAbove=others.filter(other=>compare(other.minPct,row.maxPct)>0).length;
      row.status=complete?(row.projected==='field'?'Qualified':row.projected==='outside'?'Eliminated':'Tiebreak pending'):canReach<qualifiers?'Clinched':guaranteedAbove>=qualifiers?'Eliminated':'Undecided';
      row.gamesBack=ordered[qualifiers-1]?(ordered[qualifiers-1].w-row.w+row.l-ordered[qualifiers-1].l)/2:0;
    }
    return {rows:ordered,complete,format:options,steps,percentage,choose,byId,pairings:(options.pairings||format.pairings).map(pair=>pair.map(seed=>({seed,team:ordered.find(row=>row.seed===seed)?.team||null,contenders:ordered.filter(row=>row.seedFrom<=seed&&seed<=row.seedTo).map(row=>row.team)})))};
  }
  return {table,format,steps,percentage,final,awarded};
})();
