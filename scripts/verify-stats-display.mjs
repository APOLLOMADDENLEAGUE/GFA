// Exercise the production renderers with saved game data, without browser dependencies.
// The missing-TD regression crossed data, aggregation, and rendering boundaries.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const season=JSON.parse(fs.readFileSync(path.join(root,'current-season.json'),'utf8'));
const archive=JSON.parse(fs.readFileSync(path.join(root,'data.json'),'utf8'));
const nodes=new Map();
const element=()=>({innerHTML:'',textContent:'',value:'',dataset:{},setAttribute(){},focus(){}});
const get=selector=>{if(!nodes.has(selector))nodes.set(selector,element());return nodes.get(selector);};
const buttons=Array.from({length:5},element);
const document={
  querySelector:get,
  getElementById:id=>get('#'+id),
  querySelectorAll:selector=>selector==='[data-profile-tab]'?buttons:[],
  addEventListener(){},
};
const context=vm.createContext({window:{},document,console,Intl,URL,structuredClone});
// Follow index.html: current-season.js loads before app.js defines shared helpers.
vm.runInContext(fs.readFileSync(path.join(root,'season-stats.js'),'utf8'),context,{filename:'season-stats.js'});
vm.runInContext(fs.readFileSync(path.join(root,'playoff-rules.js'),'utf8'),context,{filename:'playoff-rules.js'});
vm.runInContext(fs.readFileSync(path.join(root,'current-season.js'),'utf8'),context,{filename:'current-season.js'});
const app=fs.readFileSync(path.join(root,'app.js'),'utf8').split("addEventListener('hashchange',route);")[0];
vm.runInContext(app,context,{filename:'app.js'});
context.archive=archive;
vm.runInContext('D=archive',context);
const site=context.window.GFASeason;
site.init(season);
const text=html=>html.replace(/<[^>]+>/g,'').replaceAll('&amp;','&').replaceAll('&#39;',"'").replaceAll('&lt;','<').replaceAll('&gt;','>').replaceAll('&quot;','"');
const cells=row=>[...row.matchAll(/<(?:td|th)\b[^>]*>([\s\S]*?)<\/(?:td|th)>/g)].map(m=>text(m[1]));
const table=html=>({
  columns:cells(html.match(/<thead>([\s\S]*?)<\/thead>/)?.[1]||''),
  rows:[...(html.match(/<tbody>([\s\S]*?)<\/tbody>/)?.[1]||'').matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/g)].map(m=>cells(m[1])),
});
const fmt=(value,key)=>value===null||value===undefined?(key==='YAC'?'N/A':'—'):typeof value==='number'?value.toLocaleString('en-US'):String(value);
const rates=context.window.GFAStats;
const sourceBefore=JSON.stringify({season,archive});
// Independent football examples catch reversed denominators, rounding, and
// accidentally treating unavailable source totals as zero.
const rateFixture={'Games Played':4,Attempts:40,Completions:25,'Pass Yards':1000,'Pass TDs':4,'Pass INTs':2,Receptions:10,'Rec Yards':250,'Rec TDs':3,YAC:-20,'Rush Attempts':8,'Rush Yards':48,'Rush TDs':1,Tackles:17,Sacks:3,INTs:1,Blocks:85,Pancakes:2,'Recorded TDs':9};
const fixtureRates={'Pass Yards/Game':250,'Pass Yards/Attempt':25,'Pass Yards/Completion':40,'Pass TDs/Game':1,'Pass INTs/Game':0.5,'Pass TD %':10,'Pass INT %':5,AVG:25,'Rec Yards/Game':62.5,'Receptions/Game':2.5,'Rec TDs/Game':0.75,'YAC/Catch':-2,'Rush Yards/Carry':6,'Rush Yards/Game':12,'Rush TDs/Game':0.25,'Tackles/Game':4.25,'Sacks/Game':0.75,'INTs/Game':0.25,'Blocks/Game':21.25,'Pancakes/Game':0.5,'TD Credits/Game':2.25};
for(const [key,expected] of Object.entries(fixtureRates))assert.equal(rates.playerValue(rateFixture,key),expected,key);
assert.equal(rates.formatPlayerRate(10,'Pass TD %'),'10.00%');
assert.equal(rates.formatPlayerRate(-2,'YAC/Catch'),'-2.0');
assert.equal(rates.formatPlayerRate(639/20,'AVG'),'32.0','Decimal half-up rounding must be consistent across rate displays');
assert.equal(rates.formatPlayerRate(null,'AVG'),'N/A');
assert.equal(rates.playerValue({Receptions:10,'Rec Yards':null,AVG:99},'AVG'),null,'Stored/partial averages must never override missing counts');
assert.equal(rates.playerValue({'Rush Yards':100,'Rush Attempts':0},'Rush Yards/Carry'),null,'Do not infer carries from yards');
assert.equal(rates.playerValue({'Games Played':0,'Rec Yards':0},'Rec Yards/Game'),null);
assert.equal(rates.playerValue({'Games Played':2,'Rec Yards':0},'Rec Yards/Game'),0,'Known zero is valid');
assert.equal(rates.playerValue({Attempts:30,'Pass TDs':null,'Recorded TDs':5},'Pass TD %'),null,'Combined TDs cannot become passing rates');
assert.equal(rates.playerValue({'Games Played':2,'Recorded TDs':5},'TD Credits/Game'),2.5);

// League places must honor ties, participation, unavailable totals, and the
// underlying ratio rather than the rounded number printed on a profile.
const rankPlayers=[
  {id:'rank-a',name:'Rank Alpha',position:'WR',teamId:'pink-kangaroos',stats:{'Games Played':1,Receptions:10,'Rec Yards':200,'Rec TDs':3}},
  {id:'rank-b',name:'Rank Beta',position:'WR',teamId:'hexxed',stats:{'Games Played':1,Receptions:10,'Rec Yards':150,'Rec TDs':3}},
  {id:'rank-c',name:'Rank Gamma',position:'WR',teamId:'fang',stats:{'Games Played':1,Receptions:5,'Rec Yards':50,'Rec TDs':1}},
  {id:'inactive',name:'Inactive Player',position:'WR',stats:{'Games Played':0,Receptions:1000,'Rec Yards':10000}},
  {id:'unknown',name:'Unknown Player',position:'WR',stats:{'Games Played':1,Receptions:2,'Rec Yards':null,AVG:999}},
];
const place=(players,id,key,options={})=>rates.formatPlayerRank(rates.playerRank(players,id,key,options));
assert.equal(place(rankPlayers,'rank-a','Receptions',{kind:'receiving'}),'T-1st');
assert.equal(place(rankPlayers,'rank-b','Receptions',{kind:'receiving'}),'T-1st');
assert.equal(place(rankPlayers,'rank-c','Receptions',{kind:'receiving'}),'3rd');
assert.equal(place(rankPlayers,'inactive','Receptions',{kind:'receiving'}),'—');
assert.equal(place(rankPlayers,'unknown','AVG',{kind:'receiving'}),'—','A partial/stored average cannot earn a league place');
assert.equal(place([], 'rank-a','Receptions'),'—');
const nearRates=[
  {id:'a',stats:{'Games Played':1,Receptions:3,'Rec Yards':100}},
  {id:'b',stats:{'Games Played':1,Receptions:3,'Rec Yards':99.99}},
  {id:'no-catches',stats:{'Games Played':1,Receptions:0,'Rec Yards':1000}},
];
assert.equal(rates.formatPlayerRate(rates.playerValue(nearRates[0].stats,'AVG'),'AVG'),rates.formatPlayerRate(rates.playerValue(nearRates[1].stats,'AVG'),'AVG'));
assert.equal(place(nearRates,'a','AVG',{kind:'receiving'}),'1st');
assert.equal(place(nearRates,'b','AVG',{kind:'receiving'}),'2nd');
assert.equal(place(nearRates,'no-catches','AVG',{kind:'receiving'}),'—');
const passers=[
  {id:'a',stats:{'Games Played':1,Attempts:10001,Completions:8001,'Comp %':'80.0%','Pass INTs':0}},
  {id:'b',stats:{'Games Played':1,Attempts:10000,Completions:8000,'Comp %':'80.0%','Pass INTs':2}},
  {id:'trick',stats:{'Games Played':1,Attempts:1,Completions:1,'Comp %':'100.0%','Pass INTs':0}},
];
assert.equal(place(passers,'a','Comp %',{kind:'passing',minAttempts:10}),'1st');
assert.equal(place(passers,'b','Comp %',{kind:'passing',minAttempts:10}),'2nd');
assert.equal(place(passers,'trick','Comp %',{kind:'passing',minAttempts:10}),'—');
assert.equal(place(passers,'b','Pass INTs',{kind:'passing'}),'1st','Counting-stat places follow the league tables: most first');
assert.equal(place(passers,'a','Pass INTs',{kind:'passing'}),'T-2nd','Known zero totals remain eligible');
assert.equal(place([{id:'a',stats:{'Games Played':1,YAC:-10}},{id:'b',stats:{'Games Played':1,YAC:0}}],'a','YAC'),'2nd','Negative values must remain rankable');
for(const [rank,expected] of [[11,'11th'],[12,'12th'],[13,'13th'],[21,'21st'],[22,'22nd'],[23,'23rd'],[111,'111th']])assert.equal(rates.formatPlayerRank({rank,tied:false}),expected);

// Exercise the production profile markup. Ranks live under the existing value,
// without replacing it or changing the career summary's different timeframe.
site.init({...season,players:rankPlayers,gameLogs:[]});
site.route('player',['player','rank-a']);
const rankSummary=get('main').innerHTML.match(/<aside class="athlete-season-summary"[\s\S]*?<\/aside>/)?.[0]||'';
const renderedRank=key=>text(rankSummary.match(new RegExp('<dd class="athlete-stat-rank"[^>]*data-stat-key="'+key+'"[^>]*>(.*?)<\\/dd>'))?.[1]||'');
assert(rankSummary.includes('<dt>REC</dt><dd>10</dd>'));
assert.equal(renderedRank('Receptions'),'T-1st');
assert.equal(renderedRank('Rec Yards'),'1st');
assert.equal(renderedRank('Rec TDs'),'T-1st');
assert.equal(renderedRank('AVG'),'1st');
assert(rankSummary.includes(`aria-label="Tied for 1st in ${season.name} — Receptions"`));
assert(!get('#player-profile-content').innerHTML.includes('athlete-stat-rank'),'Season ranks must not be attached to career totals');
site.init(season);

const rateSpecs=[
  ['Passing','Pass Yards/Game','Pass Yards','Games Played',1],['Passing','Pass Yards/Attempt','Pass Yards','Attempts',1],['Passing','Pass Yards/Completion','Pass Yards','Completions',1],['Passing','Pass TDs/Game','Pass TDs','Games Played',2],['Passing','Pass INTs/Game','Pass INTs','Games Played',2],['Passing','Pass TD %','Pass TDs','Attempts',2,100],['Passing','Pass INT %','Pass INTs','Attempts',2,100],
  ['Receiving','AVG','Rec Yards','Receptions',1],['Receiving','Rec Yards/Game','Rec Yards','Games Played',1],['Receiving','Receptions/Game','Receptions','Games Played',1],['Receiving','Rec TDs/Game','Rec TDs','Games Played',2],['Receiving','YAC/Catch','YAC','Receptions',1],
  ['Rushing','Rush Yards/Carry','Rush Yards','Rush Attempts',1],['Rushing','Rush Yards/Game','Rush Yards','Games Played',1],['Rushing','Rush TDs/Game','Rush TDs','Games Played',2],
  ['Defense','Tackles/Game','Tackles','Games Played',2],['Defense','Sacks/Game','Sacks','Games Played',2],['Defense','INTs/Game','INTs','Games Played',2],['Blocking','Blocks/Game','Blocks','Games Played',1],['Blocking','Pancakes/Game','Pancakes','Games Played',2],['Scoring','TD Credits/Game','Recorded TDs','Games Played',2]
];
const count=value=>value==null||value===''?null:Number(String(value).replaceAll(',',''));
const expectedRate=(rows,[,key,top,bottom,decimals,multiplier=1])=>{
  const totals=[top,bottom].map(field=>rows.every(row=>count(row[field])!==null)?rows.reduce((sum,row)=>sum+count(row[field]),0):null);
  return totals[0]===null||totals[1]===null||totals[1]<=0?'N/A':(multiplier*totals[0]/totals[1]).toLocaleString('en-US',{minimumFractionDigits:decimals,maximumFractionDigits:decimals})+(multiplier===100?'%':'');
};
const rateTitles=html=>[...html.matchAll(/<thead>([\s\S]*?)<\/thead>/g)][0]?.[1].match(/<abbr title="[^"]+">/g)?.map(tag=>text(tag.match(/title="([^"]+)"/)[1]))||[];
let checkedRates=0;


// Exercise an awarded decision alongside the two teams' valid played games.
// A missing numeric score must not turn the decision into a tie or an upcoming game.
const rulingId='i-r01-g01';
const rulingGames=['i-r01-g01','i-r03-g01','i-r03-g03'];
const rulingFixture={...season,games:season.games.filter(game=>rulingGames.includes(game.id))};
site.init(rulingFixture);
site.route('standings',['standings',season.id]);
const standingRows=new Map(table(get('main').innerHTML).rows.map(row=>[row[0],row]));
assert.deepEqual(standingRows.get('Nobles'),['Nobles','1','1','0','0','97','-97','—']);
assert.deepEqual(standingRows.get('Alien'),['Alien','0','2','0','34','49','-15','—']);
const rulingCard=html=>html.match(/<article[^>]+data-game-id="i-r01-g01"[\s\S]*?<\/article>/)?.[0]||'';
for(const [teamId,result] of [['nobles','W'],['alien','L']]){
  site.route('team',['team',season.id,teamId]);
  const card=rulingCard(get('main').innerHTML);
  assert(text(card).includes(result+' · OVERTURNED'),'Team schedule has the wrong awarded outcome');
  assert.deepEqual([...card.matchAll(/<strong>(.*?)<\/strong>/g)].map(match=>text(match[1])),['W','L']);
}
get('#schedule-team').value='';get('#schedule-week').value='';get('#schedule-status').value='final';
site.route('games',['games',season.id]);
assert(rulingCard(get('#season-schedule').innerHTML).includes('OVERTURNED'),'Awarded decision missing from Results');
site.route('game',['game',season.id,rulingId]);
const rulingHTML=get('main').innerHTML;
assert(text(rulingHTML).includes('Nobles awarded win'));
assert(text(rulingHTML).includes('void and excluded from totals'));
assert(!rulingHTML.includes('<table'),'Voided box-score tables are still visible');
assert(!/\b106\b/.test(text(rulingHTML)),'Overturned score is still visible');
assert(!season.gameLogs.some(log=>log.gameId===rulingId),'Voided player game log survived');
site.init(season);

// New team and leaders views must expose the model's game-owned values.
site.route('stats',['stats',season.id,'teams','Overview']);
const teamView=table(get('#current-team-stats').innerHTML);
const displayedTeams=new Map(teamView.rows.map(row=>[row[0],row]));
for(const row of context.window.GFAStats.teamTotals(season)){
  for(const [column,key] of [['GP','Games Played'],['STATS GP','Stat Games'],['OFF YDS','Total Yards'],['YDS ALLOWED','Yards Allowed'],['DIFF','Point Differential'],['SACKS','Sacks'],['TKL','Tackles'],['DEF INT','INTs']]){
    assert.equal(displayedTeams.get(row.name)?.[teamView.columns.indexOf(column)],fmt(row.stats[key]),`${row.name}: team ${column} is wrong`);
  }
}
site.route('stats',['stats',season.id,'leaders']);
assert.equal((get('main').innerHTML.match(/class="stat-leader-card"/g)||[]).length,16);
assert(get('main').innerHTML.includes('Interceptions thrown'));
assert(get('main').innerHTML.includes('Reported totals'));
site.route('stats',['stats',season.id,'players','Passing','Pass%20INTs']);
const interceptionsView=table(get('#current-stats').innerHTML);
const expectedPasser=[...season.players.filter(p=>p.stats)].sort((a,b)=>(b.stats['Pass INTs']||0)-(a.stats['Pass INTs']||0)||a.name.localeCompare(b.name))[0];
assert.equal(interceptionsView.rows[0][0],expectedPasser.name,'Encoded leader link sorts the wrong field');

get('#current-stat-category').value='Scoring';
site.route('stats',['stats',season.id]);
let rendered=table(get('#current-stats').innerHTML);
assert.equal(rendered.columns.filter(key=>key==='TD').length,1,'Scoring needs one total TD column');
assert(!rendered.columns.some(key=>/recorded/i.test(key)),'Internal TD provenance leaked into column headings');
const shown=new Map(rendered.rows.map(row=>[row[0],row]));
for(const player of season.players.filter(p=>p.stats)){
  assert.equal(shown.get(player.name)?.[rendered.columns.indexOf('TD')],fmt(player.stats['Recorded TDs']),`Season TDs missing: ${player.name}`);
}
assert(Number(shown.get('Sebb')?.[rendered.columns.indexOf('TD')].replaceAll(',',''))>=8);
assert(Number(shown.get('Jipper')?.[rendered.columns.indexOf('TD')].replaceAll(',',''))>=22);
assert(Number(shown.get('Meritor')?.[rendered.columns.indexOf('TD')].replaceAll(',',''))>=3);

// Independently sum the reported blocking lines, using sessions instead of
// the combined line for multi-part games. Check the renderer, not a saved sum.
const reportLines=new Map();
for(const game of season.games){
  if(game.status!=='final'||game.statsStatus==='void'||game.resultType==='awarded')continue;
  const appearances=game.statParts?.length?game.statParts.flatMap(part=>part.gameLogs)
    :season.gameLogs.filter(log=>log.gameId===game.id);
  for(const log of appearances){
    if(!reportLines.has(log.playerId))reportLines.set(log.playerId,[]);
    reportLines.get(log.playerId).push(log.stats);
  }
}
function reportedBlocking(player,key,history=[]){
  const values=[...history,...reportLines.get(player.id)].map(row=>count(row[key]));
  const reported=values.filter(value=>value!==null);
  if(!reported.length)return '—';
  return fmt(reported.reduce((a,b)=>a+b,0))+(reported.length<values.length?'+':'');
}
const fixture={players:[{id:'wr',stats:{Blocks:null,Pancakes:null,'Games Played':2}}],
  games:['full','partial','void'].map(id=>({id,status:'final',homeScore:1,awayScore:0,statsStatus:id==='void'?'void':'valid'})),
  gameLogs:[['full',8,0],['partial',null,null],['void',99,99]].map(([gameId,Blocks,Pancakes])=>({gameId,playerId:'wr',stats:{Blocks,Pancakes}}))};
const partial=rates.playerBlockingView(fixture).players[0];
assert.equal(partial.stats.partialBlocking.Blocks,8);
assert.equal(partial.stats.partialBlocking.Pancakes,0,'Known zero must survive a missing game');
assert.equal(rates.playerValue(partial.stats,'Blocks/Game'),null);
assert.equal(rates.playerRank([partial],'wr','Blocks'),null);
assert.equal(rates.leaders([partial],'Blocks').ranked.length,0);
assert.equal(fixture.players[0].stats.partialBlocking,undefined);
assert.equal(rates.withBlockingSubtotals({Blocks:null},[{Blocks:null}]).partialBlocking,undefined);
let checked=0;
for(const player of season.players.filter(p=>p.stats)){
  site.route('player',['player',player.id]);
  const header=get('main').innerHTML;
  const overview=get('#player-profile-content').innerHTML;
  const overviewTable=table(overview);
  const overviewTotal=cells(overview.match(/<tfoot>([\s\S]*?)<\/tfoot>/)?.[1]||'');
  const names=new Set([player.name,...(player.aliases||[])].map(name=>name.trim().toLowerCase()));
  const archived=[1,2,3,4].flatMap(n=>(archive.players[n]||[]).filter(row=>names.has(row['Player Name'].trim().toLowerCase())));
  const sourceSeasons=[...archived,player.stats];
  const totalFor=key=>sourceSeasons.some(row=>row[key]===null||row[key]===undefined||row[key]===''||!Number.isFinite(Number(String(row[key]).replaceAll(',',''))))?null:sourceSeasons.reduce((sum,row)=>sum+Number(String(row[key]).replaceAll(',','')),0);
  const expectedGames=totalFor('Games Played');
  const overviewTitles=rateTitles(overview);
  for(const spec of rateSpecs){
    const column=overviewTitles.indexOf(rates.playerRates[spec[1]].title);
    if(column<0)continue;
    assert.equal(overviewTotal[column+1],expectedRate(sourceSeasons,spec),`${player.name}: career ${spec[1]} must use combined counts`);
    checkedRates++;
  }
  assert.equal(overviewTable.rows.filter(row=>row[0]==='Season '+season.id).length,1,`Overview omits or duplicates current season: ${player.name}`);
  assert.equal(overviewTotal[overviewTable.columns.indexOf('GP')],fmt(expectedGames),`Overview career omits current games: ${player.name}`);
  for(const [column,key] of [['REC','Receptions'],['YDS',player.position==='QB'?'Pass Yards':'Rec Yards'],['BLK','Blocks']]){
    const index=overviewTable.columns.indexOf(column);
    const expected=key==='Blocks'?reportedBlocking(player,key,archived):fmt(totalFor(key));
    if(index>=0)assert.equal(overviewTotal[index],expected,`Career ${column} omits current season: ${player.name}`);
  }
  if(overviewTable.columns.includes('Y/C')){
    const receptions=totalFor('Receptions');
    // Match decimal half-up presentation (639/20 is 31.95 => 32.0), rather
    // than toFixed's binary floating-point tie behavior (31.9).
    const yards=totalFor('Rec Yards');
    const expectedAverage=receptions>0&&yards!==null?(yards/receptions).toLocaleString('en-US',{minimumFractionDigits:1,maximumFractionDigits:1}):'N/A';
    assert.equal(overviewTotal[overviewTable.columns.indexOf('Y/C')],expectedAverage,`Career average must use combined yards and catches: ${player.name}`);
  }
  if(overviewTable.columns.includes('CMP%')){
    const attempts=totalFor('Attempts'),completions=totalFor('Completions');
    const expectedRate=Number.isFinite(completions)&&attempts?(100*completions/attempts).toFixed(1)+'%':'—';
    assert.equal(overviewTotal[overviewTable.columns.indexOf('CMP%')],expectedRate,`Career completion rate must use combined completions and attempts: ${player.name}`);
  }
  if(player.stats['Recorded TDs']>0&&(['QB','WR','RB'].includes(player.position)&&['Pass TDs','Rec TDs','Rush TDs'].some(key=>player.stats[key]===null)||['OL','LINE'].includes(player.position))){
    const td=header.match(/<dt>TD<\/dt><dd>([\s\S]*?)<\/dd>/)?.[1];
    assert.equal(text(td||'').replace('*',''),fmt(player.stats['Recorded TDs']),`Player summary hides known TDs: ${player.name}`);
  }
  assert(!/RECORDED TD|TDs \(recorded\)/.test(header),'Duplicate/internal TD label in summary');
  if(['WR','QB'].includes(player.position)&&['Pass TDs','Rec TDs','Rush TDs'].every(key=>player.stats[key]!==null)){
    const td=header.match(/<dt>TD<\/dt><dd>([\s\S]*?)<\/dd>/)?.[1]||'';
    assert(!text(td).includes('*'),`Resolved WR/QB touchdown count has an asterisk: ${player.name}`);
    if(player.id==='club')assert.equal(text(td),fmt(player.stats['Recorded TDs']),'Club’s receiving touchdowns must stay visible on his QB/WR profile');
  }
  if(player.id==='sebb'){
    const old=table(overview);
    assert.deepEqual(old.columns,['SEASON','GP','REC','YDS','TD','YAC','Y/C','BLK','REC YDS/G','REC/G','REC TD/G','YAC/C']);
    const average=(yards,rec)=>(yards/rec).toLocaleString('en-US',{minimumFractionDigits:1,maximumFractionDigits:1});
    assert.deepEqual(old.rows.map(row=>row.slice(1,7)),[
      [fmt(player.stats['Games Played']),fmt(player.stats.Receptions),fmt(player.stats['Rec Yards']),fmt(player.stats['Rec TDs']),'N/A',average(player.stats['Rec Yards'],player.stats.Receptions)],
      ['7','47','857','8','N/A','18.2'],['5','30','550','6','N/A','18.3']]);
    // Archived Sebb: 12 GP, 77 REC, 1,407 YDS and 14 TD, plus this season once.
    assert.deepEqual(overviewTotal.slice(0,7),['Career total',fmt(12+player.stats['Games Played']),fmt(77+player.stats.Receptions),fmt(1407+player.stats['Rec Yards']),fmt(14+player.stats['Rec TDs']),'N/A',average(1407+player.stats['Rec Yards'],77+player.stats.Receptions)]);
    assert(overview.includes('YAC was not included in the Seasons 1–4 archive.'));
    assert(!overview.includes('RECORDED TD'));
  }
  if(player.id==='coleworld'){
    // Cole's archive is 6 GP, 26 catches, 469 yards, 7 TDs. Add the active
    // season so this regression continues to check the alias as games arrive.
    const gp=6+player.stats['Games Played'],rec=26+player.stats.Receptions;
    const yards=469+player.stats['Rec Yards'],td=7+player.stats['Rec TDs'];
    const average=(yards/rec).toFixed(1);
    assert.deepEqual(overviewTotal.slice(0,7),['Career total',fmt(gp),fmt(rec),fmt(yards),fmt(td),'N/A',average]);
    assert.equal(text(overview.match(/<dl class="athlete-career-summary">([\s\S]*?)<\/dl>/)?.[1]||''),`REC${fmt(rec)}YDS${fmt(yards)}TD${fmt(td)}AVG${average}`);
    assert(overview.includes('REGULAR SEASON · S1–4 + SEASON I'));
  }
  get('#athlete-stat-category').value='Scoring';
  get('#athlete-stat-stage').value='players';
  buttons[1].onclick();
  const stats=table(get('#athlete-stat-table').innerHTML);
  assert.equal(stats.rows.find(row=>row[0]==='Season '+season.id)?.[stats.columns.indexOf('TD')],fmt(player.stats['Recorded TDs']),`Player stats hides TDs: ${player.name}`);
  const statsTotal=cells(get('#athlete-stat-table').innerHTML.match(/<tfoot>([\s\S]*?)<\/tfoot>/)?.[1]||'');
  assert.equal(statsTotal[stats.columns.indexOf('GP')],fmt(expectedGames),`Stats career omits current games: ${player.name}`);
  if(player.position==='WR'){
    for(const category of ['Receiving','Blocking','All stats']){
      get('#athlete-stat-category').value=category;
      get('#athlete-stat-category').onchange();
      const html=get('#athlete-stat-table').innerHTML,view=table(html),index=view.columns.indexOf('BLK');
      assert(index>=0,category+' must include blocks');
      assert.equal(view.rows[0][index],reportedBlocking(player,'Blocks'),player.name+' '+category+' season');
      assert.equal(cells(html.match(/<tfoot>([\s\S]*?)<\/tfoot>/)[1])[index],reportedBlocking(player,'Blocks',archived),player.name+' '+category+' career');
    }
  }
  if(['sebb','csn'].includes(player.id)){
    get('#athlete-stat-category').value='Receiving';
    get('#athlete-stat-category').onchange();
    const receiving=table(get('#athlete-stat-table').innerHTML);
    assert.deepEqual(receiving.columns,['SEASON','GP','REC','YDS','TD','YAC','Y/C','BLK','REC YDS/G','REC/G','REC TD/G','YAC/C']);
    const current=receiving.rows.find(row=>row[0]==='Season '+season.id);
    assert.equal(current[receiving.columns.indexOf('TD')],fmt(player.stats['Rec TDs']));
    assert.equal(current[receiving.columns.indexOf('YAC')],player.id==='sebb'?'N/A':fmt(player.stats.YAC));
    const career=cells(get('#athlete-stat-table').innerHTML.match(/<tfoot>([\s\S]*?)<\/tfoot>/)?.[1]||'');
    assert.equal(career[receiving.columns.indexOf('YAC')],'N/A','Missing historical YAC must not turn a partial total into zero');
  }
  buttons[3].onclick();
  const careerTable=table(get('#player-profile-content').innerHTML);
  const careerTotal=cells(get('#player-profile-content').innerHTML.match(/<tfoot>([\s\S]*?)<\/tfoot>/)?.[1]||'');
  assert.equal(careerTable.rows.filter(row=>row[0]==='Season '+season.id).length,1,`Career tab omits or duplicates current season: ${player.name}`);
  assert.equal(careerTotal[careerTable.columns.indexOf('GP')],fmt(expectedGames),`Career tab omits current games: ${player.name}`);
  if(player.position==='WR')assert.equal(careerTotal[careerTable.columns.indexOf('BLK')],reportedBlocking(player,'Blocks',archived));
  get('#athlete-log-category').value='All stats';
  buttons[2].onclick();
  const logs=table(get('#athlete-game-log-table').innerHTML);
  const source=season.gameLogs.filter(log=>log.playerId===player.id);
  const titles=[...get('#athlete-game-log-table').innerHTML.matchAll(/<abbr title="([^"]+)">/g)].map(m=>text(m[1]));
  assert.equal(logs.rows.length,source.length,`Missing game: ${player.name}`);
  for(let i=0;i<source.length;i++){
    for(const spec of rateSpecs){
      const column=titles.indexOf(rates.playerRates[spec[1]].title);
      assert(column>=0,`Game log hides rate ${spec[1]}`);
      assert.equal(logs.rows[i][column+1],expectedRate([source[i].stats],spec),`${player.name} ${source[i].gameId}: ${spec[1]}`);
      checkedRates++;
    }
    for(const [key,value] of Object.entries(source[i].stats)){
      if(key==='Games Played')continue;
      const displayKey=['Scoreboard TDs','Recorded TDs'].includes(key)?'TDs':key;
      const column=titles.indexOf(displayKey);
      assert(column>=0,`Hidden source field: ${displayKey}`);
      assert.equal(logs.rows[i][column+1],fmt(value,key),`${player.name} ${source[i].gameId}: ${key}`);
      checked++;
    }
  }
}
// Season tables expose every rate and retain unrounded values for sorting.
get('#current-stat-team').value='';get('#current-player-search').value='';
for(const category of ['Passing','Receiving','Rushing','Defense','Blocking','Scoring','All stats']){
  get('#current-stat-category').value=category;
  site.route('stats',['stats',season.id,'players',category]);
  const html=get('#current-stats').innerHTML,view=table(html),titles=rateTitles(html);
  const rows=new Map(view.rows.map(row=>[row[0],row]));
  if(category==='Blocking'){
    const column=titles.indexOf('Blocks')+2;
    const sorted=view.rows.map(row=>row[column]==='—'?-1:Number(row[column].replace(/[+,]/g,'')));
    assert.deepEqual(sorted,[...sorted].sort((a,b)=>b-a),'Sort by reported blocks, missing values last');
  }
  if(['Blocking','Receiving','All stats'].includes(category)){
    for(const key of category==='Receiving'?['Blocks']:['Blocks','Pancakes']){
      const index=titles.indexOf(key);
      assert(index>=0,category+' missing '+key);
      for(const player of season.players.filter(p=>p.stats)){
        const expected=reportedBlocking(player,key);
        assert.equal(rows.get(player.name)[index+2],expected,player.name+' '+category+' '+key);
        if(expected.endsWith('+'))assert(html.includes(`data-sort-value="${expected.slice(0,-1).replaceAll(',','')}"><abbr title="At least ${expected.slice(0,-1)} ${key.toLowerCase()} recorded"`));
      }
    }
  }
  for(const spec of rateSpecs.filter(row=>row[0]===category)){
    const index=titles.indexOf(rates.playerRates[spec[1]].title);
    assert(index>=0,`Season table hides ${spec[1]}`);
    for(const player of season.players.filter(p=>p.stats)){
      assert.equal(rows.get(player.name)[index+2],expectedRate([player.stats],spec),`${player.name}: season ${spec[1]}`);
      checkedRates++;
    }
  }
}
// Explicit weighted example: CSN's archived/current catches must not be averaged by season.
site.route('player',['player','csn']);
const csn=get('#player-profile-content').innerHTML,csnTable=table(csn),csnTotal=cells(csn.match(/<tfoot>([\s\S]*?)<\/tfoot>/)[1]);
const csnSource=season.players.find(player=>player.id==='csn').stats;
const oneDecimal=value=>value.toLocaleString('en-US',{minimumFractionDigits:1,maximumFractionDigits:1});
assert.equal(csnTotal[csnTable.columns.indexOf('Y/C')],oneDecimal((1382+csnSource['Rec Yards'])/(76+csnSource.Receptions)));
assert.equal(csnTotal[csnTable.columns.indexOf('REC YDS/G')],oneDecimal((1382+csnSource['Rec Yards'])/(17+csnSource['Games Played'])));
assert.equal(csnTotal[csnTable.columns.indexOf('YAC/C')],'N/A');
assert(text(csn).includes('Yards per catch'+oneDecimal(csnSource['Rec Yards']/csnSource.Receptions)));
assert(text(csn).includes('Receiving yards per game'+oneDecimal(csnSource['Rec Yards']/csnSource['Games Played'])));
assert(csn.includes(`data-sort-value="${csnSource['Rec Yards']/csnSource.Receptions}"`),'Receiving rate lost its unrounded sort value');
// Old players and archive season tables expose the same rates.
const currentNames=new Set(season.players.flatMap(p=>[p.name,...(p.aliases||[])]).map(name=>name.toLowerCase()));
const oldReceiver=archive.players.all.find(row=>!currentNames.has(row['Player Name'].toLowerCase())&&Number(row.Receptions)>0&&Number(row['Games Played'])>0);
assert(oldReceiver,'Archive receiver fixture not found');
site.route('player',['player',oldReceiver['Player Name']]);
assert(text(get('#player-profile-content').innerHTML).includes('Career averages'));
buttons[1].onclick();
assert(get('#player-profile-content').innerHTML.includes('Yards per catch'));
buttons[3].onclick();
const oldHTML=get('#player-profile-content').innerHTML,oldTable=table(oldHTML),oldTotal=cells(oldHTML.match(/<tfoot>([\s\S]*?)<\/tfoot>/)[1]);
assert.equal(oldTotal[oldTable.columns.indexOf('Y/C')],expectedRate([oldReceiver],rateSpecs.find(row=>row[1]==='AVG')));
context.oldReceiver=oldReceiver;
const archiveStats=vm.runInContext('statsTable([oldReceiver],categories.Receiving)',context);
const archivedReceiving=table(archiveStats).rows[0];
assert.equal(archivedReceiving[table(archiveStats).columns.indexOf('Y/C')],expectedRate([oldReceiver],rateSpecs.find(row=>row[1]==='AVG')));
assert(!oldHTML.includes('undefined'),'A career column has no label');
// A crash/restart is one game and must not be presented as overtime.
site.route('game',['game',season.id,'i-r06-g05']);
const restartHTML=get('main').innerHTML;
assert(text(restartHTML).includes('Before and after restart breakdown'));
assert(!text(restartHTML).includes('Regulation and overtime'));
assert(text(restartHTML).includes('Before restart')&&text(restartHTML).includes('After restart'));
for(const id of ['death','the-guy','ethan','jig'])assert(restartHTML.includes(`href="#player/${id}"`),`A participant in only one session disappeared: ${id}`);
site.route('player',['player','matteh']);
get('#athlete-log-category').value='All stats';buttons[2].onclick();
assert(text(get('#athlete-game-log-table').innerHTML).includes('Before and after restart'));
assert(text(get('#athlete-game-log-table').innerHTML).includes('Before restart'));
assert(text(get('#athlete-game-log-table').innerHTML).includes('After restart'));
site.route('game',['game',season.id,'i-r01-g07']);
assert(text(get('main').innerHTML).includes('Regulation and overtime breakdown'),'The original overtime game lost its session label');
assert.equal(JSON.stringify({season,archive}),sourceBefore,'Displaying rates changed source totals');
console.log(JSON.stringify({playersChecked:season.players.filter(p=>p.stats).length,gameLogValuesChecked:checked,derivedRatesChecked:checkedRates,weightedCareerRates:'passed',missingDenominators:'passed',sourceTotalsUnchanged:'passed',blockingSubtotals:'passed',awardedResult:'passed',voidedStatsExcluded:'passed',careerIncludesCurrentSeason:'passed',careerSummaryMatchesTotals:'passed',seasonTDs:'passed',singleReceivingTDColumn:'passed',archiveYACAvailability:'passed',zeroYACPreserved:'passed',allSourceFields:'passed'}));
