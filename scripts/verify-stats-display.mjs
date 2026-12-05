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

// Exercise an awarded decision alongside the two teams' valid played games.
// A missing numeric score must not turn the decision into a tie or an upcoming game.
const rulingId='i-r01-g01';
const rulingGames=['i-r01-g01','i-r03-g01','i-r03-g03'];
const rulingFixture={...season,games:season.games.filter(game=>rulingGames.includes(game.id))};
site.init(rulingFixture);
site.route('standings',['standings',season.id]);
const standingRows=new Map(table(get('main').innerHTML).rows.map(row=>[row[0],row]));
assert.deepEqual(standingRows.get('Nobles'),['Nobles','1','1','0','0','97','-97']);
assert.deepEqual(standingRows.get('Alien'),['Alien','0','2','0','34','49','-15']);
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
  const totalFor=key=>sourceSeasons.reduce((sum,row)=>sum+Number(String(row[key]).replaceAll(',','')),0);
  const expectedGames=totalFor('Games Played');
  assert.equal(overviewTable.rows.filter(row=>row[0]==='Season '+season.id).length,1,`Overview omits or duplicates current season: ${player.name}`);
  assert.equal(overviewTotal[overviewTable.columns.indexOf('GP')],fmt(expectedGames),`Overview career omits current games: ${player.name}`);
  for(const [column,key] of [['REC','Receptions'],['YDS',player.position==='QB'?'Pass Yards':'Rec Yards'],['BLK','Blocks']]){
    const index=overviewTable.columns.indexOf(column);
    if(index>=0)assert.equal(overviewTotal[index],fmt(totalFor(key)),`Career ${column} omits current season: ${player.name}`);
  }
  if(overviewTable.columns.includes('AVG')){
    const receptions=totalFor('Receptions');
    const expectedAverage=receptions?(totalFor('Rec Yards')/receptions).toFixed(1):'—';
    assert.equal(overviewTotal[overviewTable.columns.indexOf('AVG')],expectedAverage,`Career average must use combined yards and catches: ${player.name}`);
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
  if(player.id==='sebb'){
    const old=table(overview);
    assert.deepEqual(old.columns,['SEASON','GP','REC','YDS','TD','YAC','AVG']);
    assert.deepEqual(old.rows.map(row=>row.slice(1)),[['2','38','680','8*','N/A','17.9'],['7','47','857','8','N/A','18.2'],['5','30','550','6','N/A','18.3']]);
    assert.deepEqual(overviewTotal,['Career total','14','115','2,087','22*','N/A','18.1']);
    assert(overview.includes('YAC was not included in the Seasons 1–4 archive.'));
    assert(!overview.includes('RECORDED TD'));
  }
  if(player.id==='coleworld'){
    // Cole's archive is 6 GP, 26 catches, 469 yards, 7 TDs. Add the active
    // season so this regression continues to check the alias as games arrive.
    const gp=6+player.stats['Games Played'],rec=26+player.stats.Receptions;
    const yards=469+player.stats['Rec Yards'],td=7+player.stats['Rec TDs'];
    const average=(yards/rec).toFixed(1);
    assert.deepEqual(overviewTotal,['Career total',fmt(gp),fmt(rec),fmt(yards),fmt(td),'N/A',average]);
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
  if(['sebb','csn'].includes(player.id)){
    get('#athlete-stat-category').value='Receiving';
    get('#athlete-stat-category').onchange();
    const receiving=table(get('#athlete-stat-table').innerHTML);
    assert.deepEqual(receiving.columns,['SEASON','GP','REC','YDS','TD','YAC','AVG']);
    const current=receiving.rows.find(row=>row[0]==='Season '+season.id);
    assert.equal(current[receiving.columns.indexOf('TD')],player.id==='sebb'?'8*':fmt(player.stats['Rec TDs']));
    assert.equal(current[receiving.columns.indexOf('YAC')],player.id==='sebb'?'N/A':fmt(player.stats.YAC));
    const career=cells(get('#athlete-stat-table').innerHTML.match(/<tfoot>([\s\S]*?)<\/tfoot>/)?.[1]||'');
    assert.equal(career[receiving.columns.indexOf('YAC')],'N/A','Missing historical YAC must not turn a partial total into zero');
  }
  buttons[3].onclick();
  const careerTable=table(get('#player-profile-content').innerHTML);
  const careerTotal=cells(get('#player-profile-content').innerHTML.match(/<tfoot>([\s\S]*?)<\/tfoot>/)?.[1]||'');
  assert.equal(careerTable.rows.filter(row=>row[0]==='Season '+season.id).length,1,`Career tab omits or duplicates current season: ${player.name}`);
  assert.equal(careerTotal[careerTable.columns.indexOf('GP')],fmt(expectedGames),`Career tab omits current games: ${player.name}`);
  get('#athlete-log-category').value='All stats';
  buttons[2].onclick();
  const logs=table(get('#athlete-game-log-table').innerHTML);
  const source=season.gameLogs.filter(log=>log.playerId===player.id);
  const titles=[...get('#athlete-game-log-table').innerHTML.matchAll(/<abbr title="([^"]+)">/g)].map(m=>text(m[1]));
  assert.equal(logs.rows.length,source.length,`Missing game: ${player.name}`);
  for(let i=0;i<source.length;i++){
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
console.log(JSON.stringify({playersChecked:season.players.filter(p=>p.stats).length,gameLogValuesChecked:checked,awardedResult:'passed',voidedStatsExcluded:'passed',careerIncludesCurrentSeason:'passed',careerSummaryMatchesTotals:'passed',seasonTDs:'passed',singleReceivingTDColumn:'passed',archiveYACAvailability:'passed',zeroYACPreserved:'passed',allSourceFields:'passed'}));
