// Cross-feature checks: identity, records, transfers, preview ranks and chart gaps.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const season=JSON.parse(fs.readFileSync(path.join(root,'current-season.json'),'utf8'));
const archive=JSON.parse(fs.readFileSync(path.join(root,'data.json'),'utf8'));
const before=JSON.stringify({season,archive});
const context=vm.createContext({window:{},Intl,Date,console});
for(const file of ['season-stats.js','league-features.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),context,{filename:file});
const features=context.window.GFAFeatures,model=features.createModel(season,archive);
const plain=value=>JSON.parse(JSON.stringify(value));
assert.equal(model.person('Chazz').id,'csn');
assert.equal(model.person('Cole').id,'coleworld');
assert.equal(model.person('Sparks').id,'spxrks');
assert.equal(model.person('bus jibber').id,'lunar');
assert.equal(model.person('BBALL').id,'bball');
assert.equal(model.person('Hamps').id,'hamps');
assert.equal(model.person('Jibbs').id,'jibbs');
assert.equal(model.person('Destin').id,'destin');
assert.equal(model.person('Charlemagne').id,'charlemagne');
assert.equal(model.person('Demystify').id,'demystify');
assert.equal(model.person('Stimp').id,'stimp');
assert(!model.people.some(p=>['archive:bball','archive:hamps','archive:jibbs','archive:destin','archive:charlemagne','archive:demystify','archive:stimp'].includes(p.id)),'New current roster entries duplicated their archive identities');
assert.equal(model.stats('charlemagne','career').Blocks,1409+season.players.find(p=>p.id==='charlemagne').stats.Blocks);
assert.equal(model.stats('demystify','career')['Pass Yards'],1122+season.players.find(p=>p.id==='demystify').stats['Pass Yards']);
assert.equal(model.stats('stimp','career')['Games Played'],8+season.players.find(p=>p.id==='stimp').stats['Games Played']);
assert.equal(model.person('Bonillax').id,'archive:bonillax');
const csn=season.players.find(p=>p.id==='csn').stats;
// Fixed archive totals plus an expanding current season, included once.
assert.equal(model.stats('csn','career').Receptions,76+csn.Receptions);
assert.equal(model.stats('csn','career')['Rec Yards'],1382+csn['Rec Yards']);
assert.equal(model.stats('csn','career')['Games Played'],17+csn['Games Played']);
assert.equal(model.stats('csn','career')['Rec TDs'],13+csn['Rec TDs']);
assert.equal(model.stats('csn','career').YAC,null);
assert.equal(context.window.GFAStats.playerValue(model.stats('csn','career'),'AVG'),(1382+csn['Rec Yards'])/(76+csn.Receptions));
const cole=season.players.find(p=>p.id==='coleworld');
assert.equal(model.stats('coleworld','career').Receptions,26+cole.stats.Receptions);
assert.equal(model.stats('coleworld','career')['Rec Yards'],469+cole.stats['Rec Yards']);
assert.equal(model.history.filter(row=>row.playerId==='csn'&&row.season==='I').length,1);
assert(!model.people.some(p=>p.id==='archive:chazz'||p.id==='archive:cole'),'Confirmed aliases were duplicated');

const gamePass=model.records('games','Pass Yards');
assert.equal(gamePass.rows[0].playerId,'lunar');
assert.equal(gamePass.rows[0].value,889);
assert.equal(model.records('games','Rec Yards').rows[0].value,421);
assert.equal(model.records('games','Tackles').rows[0].value,23);
for(const scope of ['games','season','career'])for(const key of features.recordMetrics){
  const result=model.records(scope,key);
  assert(!result.rows.some(row=>row.gameId==='i-r01-g01'),'Voided game entered record book');
  assert(result.rows.every(row=>Number.isFinite(row.value)&&row.value!==0));
  for(let i=1;i<result.rows.length;i++){
    const previous=result.rows[i-1],row=result.rows[i];
    assert(previous.value>=row.value,'Records are not ordered numerically');
    assert.equal(row.rank,previous.value===row.value?previous.rank:i+1,'Tied record has wrong rank');
  }
}
assert(model.records('career','Rec TDs').unknown>0,'Unresolved TD types for other roles disappeared');
assert.equal(model.records('season','Pass TDs').rows.find(row=>row.playerId==='jipper'&&row.season==='I').value,season.players.find(p=>p.id==='jipper').stats['Pass TDs']);
assert(!model.records('season','YAC').rows.some(row=>['1','2','3','4'].includes(row.season)),'Historical YAC was invented');

assert.equal(model.activeWeek('2026-12-05').number,1);
assert.equal(model.activeWeek('2026-12-07').number,2);
assert.equal(model.activeWeek('2026-12-21').number,4);
assert.equal(model.featured('2026-12-05').id,'i-r02-g02','Recorded finals must not remain the upcoming featured matchup');
assert.equal(model.rankTeam('nobles','Yards per Game').total,16);
assert.equal(model.teamTotals.find(row=>row.id==='nobles').stats.Wins,1);
assert.equal(model.teamGames('alien').find(g=>g.id==='i-r01-g01').homeScore,null);
assert.equal(model.outcome(season.games.find(g=>g.id==='i-r01-g01'),'nobles'),'W');

const shifted=structuredClone(season);
shifted.players.find(p=>p.id==='csn').teamId='nobles';
const shiftedModel=features.createModel(shifted,archive);
assert.deepEqual(plain(shiftedModel.teamTotals),plain(model.teamTotals),'Preview team totals moved after transfer');
assert.deepEqual(plain(shiftedModel.records('games','Rec Yards').rows.map(row=>[row.playerId,row.value,row.teams])),plain(model.records('games','Rec Yards').rows.map(row=>[row.playerId,row.value,row.teams])),'Game records changed team after transfer');

// Render new pages with the same production model. Reads stay separate from
// source data; chart blanks must not turn into zero-yard performances.
const nodes=new Map();
const node=()=>({innerHTML:'',value:'',dataset:{}});
context.document={querySelector:selector=>{if(!nodes.has(selector))nodes.set(selector,node());return nodes.get(selector);},querySelectorAll:()=>[]};
context.location={hash:''};
features.init(season,archive);
const jett=features.chartData('jett','YAC');
const weekOneGames=new Set(season.games.filter(game=>game.week===1).map(game=>game.id));
assert.deepEqual(plain(jett.filter(row=>weekOneGames.has(row.gameId)).map(row=>row.value)),[-9,5,null]);
assert.equal(jett.find(row=>row.gameId==='i-r06-g07').value,48,'New games must append chart values without filling historical gaps');
assert(jett.every(row=>row.gameId!=='i-r01-g01'));
assert(!features.performance('jett').includes('NaN'));
assert(features.performance('lunar').includes('value="Pass TDs"'),'Passing touchdowns missing from chart controls');
assert(features.performance('lunar').includes('value="Pass INTs"'),'Passing interceptions missing from chart controls');
const chartSelect=nodes.get('#performance-metric')||node();nodes.set('#performance-metric',chartSelect);features.bindProfile('lunar');chartSelect.value='Pass TDs';chartSelect.onchange();
assert(nodes.get('#player-performance-chart').innerHTML.includes('Highest recorded'));
assert(features.performance('jett').includes('Yards after catch'));
// Active players can pass archived leaders. Badges must track the live record book.
const careerLeaders=new Set(features.recordMetrics.flatMap(key=>
  model.records('career',key).rows.filter(row=>row.rank===1).map(row=>row.playerId)));
for(const id of careerLeaders)assert(features.badges(id).includes('Career record'),id+' has no career badge');
assert.equal(features.badges('Bonillax').includes('Career record'),careerLeaders.has('archive:bonillax'));
assert.equal(model.stats('Bonillax','career')['Rec TDs'],74);
for(const [playerId,from,to] of [['dongabe','mambas','primetime'],['velacrus','tapirs','pink-flamingos']]){
  assert(features.confirmedMoves.some(m=>m.playerId===playerId&&m.from===from&&m.to===to));
  for(const team of [from,to])assert(features.teamHistory(team).includes('href="#player/'+playerId+'"'));
}
assert(features.teamHistory('tapirs').includes('CBZ'));
assert(features.teamHistory('pink-kangaroos').includes('Spxrks'));
assert(features.teamHistory('pink-flamingos').includes('DEVIL'));
assert(features.teamHistory('mambas').includes('DEVIL'));
for(const playerId of ['qwack','sean706']){
  assert(features.confirmedMoves.some(m=>m.playerId===playerId&&m.from==='pink-flamingos'&&m.to==='primetime'));
  for(const team of ['pink-flamingos','primetime']){
    assert(features.teamHistory(team).includes(`class="roster-move"><a href="#player/${playerId}">`));
  }
}
assert(features.teamHistory('nobles').includes('Awarded decision'));
assert(features.route('compare',['compare','I','csn','coleworld','career','Receiving']));
assert(nodes.get('main').innerHTML.includes('Career totals include'));
assert(nodes.get('main').innerHTML.includes('comparison-controls league-feature-card'));
assert(!/class="[^"]*\sfeature-card(?:\s|")/.test(nodes.get('main').innerHTML),'Legacy marketing card styles leaked into feature controls');
assert(nodes.get('main').innerHTML.includes((1382+csn['Rec Yards']).toLocaleString('en-US')));
assert(!nodes.get('main').innerHTML.includes('undefined'));
assert(features.route('compare',['compare','I','Bonillax']));
assert(nodes.get('main').innerHTML.includes('value="career" selected'),'Archived profile comparison did not choose career stats');
assert(nodes.get('main').innerHTML.includes('6,302'));
assert(features.route('records',['records','I','games','Pass%20Yards']));
assert(nodes.get('main').innerHTML.includes('889'));
assert(nodes.get('main').innerHTML.includes('archived player game logs are not available'));
assert(features.route('matchup',['matchup','I','i-r02-g02']));
assert(nodes.get('main').innerHTML.includes('Exact kickoff time TBA'));
assert(!nodes.get('main').innerHTML.includes('undefined'));
assert(features.route('matchup',['matchup','I','i-r01-g01']));
assert(!/\b106\b/.test(nodes.get('main').innerHTML),'Overturned score appears in preview');
assert(nodes.get('main').innerHTML.includes('Overturned · awarded result'));
const gap=structuredClone(season),ordered=model.playerLogs('jett').filter(log=>weekOneGames.has(log.gameId));
gap.gameLogs=gap.gameLogs.filter(log=>log.playerId!=='jett'||weekOneGames.has(log.gameId));
gap.gameLogs.find(log=>log.playerId==='jett'&&log.gameId===ordered[1].gameId).stats.YAC=null;
gap.gameLogs.find(log=>log.playerId==='jett'&&log.gameId===ordered[2].gameId).stats.YAC=5;
features.init(gap,archive);features.bindProfile('jett');chartSelect.value='YAC';chartSelect.onchange();
assert(!nodes.get('#player-performance-chart').innerHTML.includes('<polyline'),'Chart joined across an unknown middle game');
assert(nodes.get('#player-performance-chart').innerHTML.includes('2 / 3 games'));
features.init(season,archive);
assert.equal(JSON.stringify({season,archive}),before,'New features mutated saved statistics');
console.log(JSON.stringify({confirmedAliases:'passed',weightedCareerComparison:'passed',recordScopesAndTies:'passed',voidedStatsExcluded:'passed',teamTransferInvariance:'passed',negativeAndMissingChartValues:'passed',timeTBA:'passed',sourceDataUnchanged:'passed'}));
