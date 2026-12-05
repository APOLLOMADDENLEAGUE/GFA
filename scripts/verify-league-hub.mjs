// Independent examples protect the NFL-style sequence, recaps and preferences.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const season=JSON.parse(fs.readFileSync(path.join(root,'current-season.json'),'utf8'));
const archive=JSON.parse(fs.readFileSync(path.join(root,'data.json'),'utf8'));
const content=JSON.parse(fs.readFileSync(path.join(root,'league-content.json'),'utf8'));
const fixtureIds=new Set(['i-r01-g01','i-r01-g02','i-r01-g03','i-r01-g04','i-r01-g05','i-r01-g06','i-r01-g08','i-r02-g03','i-r02-g04','i-r02-g05','i-r02-g07','i-r02-g08','i-r03-g01','i-r03-g02','i-r03-g03','i-r03-g04','i-r03-g05','i-r03-g06']);
// Keep the independently reconciled December 5 results stable as later games arrive.
season.games=season.games.map(g=>fixtureIds.has(g.id)?g:{...g,status:'scheduled',homeScore:null,awayScore:null});
season.gameLogs=season.gameLogs.filter(log=>fixtureIds.has(log.gameId));

const saved=new Map(),nodes=new Map();
const element=()=>({innerHTML:'',value:'',textContent:'',dataset:{},style:{},classList:{toggle(){}},setAttribute(key,value){this[key]=value;},querySelector(){return null;}});
const node=selector=>{if(!nodes.has(selector))nodes.set(selector,element());return nodes.get(selector);};
const document={documentElement:element(),querySelector:node,querySelectorAll:()=>[],addEventListener(){}};
const context=vm.createContext({window:{},document,console,Intl,Date,location:{hash:''},localStorage:{getItem:key=>saved.get(key)||null,setItem:(key,value)=>saved.set(key,value),removeItem:key=>saved.delete(key)}});
const appSource=fs.readFileSync(path.join(root,'app.js'),'utf8');
vm.runInContext(appSource.slice(appSource.indexOf('function sortRoster('),appSource.indexOf('\n\nfunction standings(')),context,{filename:'app.js:sortRoster'});
for(const file of ['season-stats.js','playoff-rules.js','league-features.js','league-plus.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),context,{filename:file});
const rules=context.window.GFAPlayoffs,features=context.window.GFAFeatures,plus=context.window.GFAPlus;
const plain=value=>JSON.parse(JSON.stringify(value));
for(const p of season.players){const logs=season.gameLogs.filter(log=>log.playerId===p.id);if(logs.length)p.stats=features.combine(logs.map(log=>log.stats));else delete p.stats;}
const original=JSON.stringify({season,archive});
const fixture=(ids,matches,extra=[])=>({teams:ids.map(id=>({id,name:id})),games:[...matches.map(([homeTeamId,awayTeamId,homeScore=10,awayScore=0],i)=>({id:'g'+i,homeTeamId,awayTeamId,homeScore,awayScore,status:'final'})),...extra]});
// Two equal records: the head-to-head winner wins despite the points margin.
const head=rules.table(fixture(['A','B','C','D'],[['A','B',1,0],['B','C',100,0],['D','A',100,0]]));
assert.equal(head.byId.get('A').w,head.byId.get('B').w);
assert.equal(head.choose([head.byId.get('A'),head.byId.get('B')]).winner.id,'A');
assert.equal(head.choose([head.byId.get('A'),head.byId.get('B')]).reason,'Head-to-head');
// Three clubs all 2–2. A swept B and C, regardless of its huge external losses.
const sweep=rules.table(fixture(['A','B','C','D','E'],[['A','B',1,0],['A','C',1,0],['D','A',100,0],['E','A',100,0],['B','C'],['B','D'],['E','B'],['C','D'],['C','E']]));
assert.deepEqual(['A','B','C'].map(id=>[sweep.byId.get(id).w,sweep.byId.get(id).l]),[[2,2],[2,2],[2,2]]);
assert.equal(sweep.choose(['A','B','C'].map(id=>sweep.byId.get(id))).winner.id,'A');
assert.equal(sweep.choose(['A','B','C'].map(id=>sweep.byId.get(id))).reason,'Head-to-head sweep');
// Four common games precede strength of victory. Each team is 3–2 overall.
const common=rules.table(fixture(['A','B','C','D','E','F','X','Y'],[['A','C'],['A','D'],['A','E'],['F','A'],['X','A'],['B','C'],['B','D'],['E','B'],['F','B'],['B','Y']]));
const commonPick=common.choose(['A','B'].map(id=>common.byId.get(id)));
assert.equal(commonPick.winner.id,'A');assert.equal(commonPick.reason,'Common games');
// When SOV narrows three teams to two, restart at head-to-head.
const restart=rules.table(fixture(['A','B','C'],[['A','B']]));
const restartRows=['A','B','C'].map(id=>({...restart.byId.get(id),sov:{num:id==='C'?1:2,den:3}}));
assert.equal(restart.choose(restartRows).winner.id,'A');
assert.equal(restart.choose(restartRows).reason,'Head-to-head');
// Unknown net TDs and a real coin toss remain unresolved, never alphabetical seeds.
const unavailable=rules.table(fixture(['A','B'],[['A','B',0,0]]));
assert(unavailable.rows.every(row=>row.seed===null));
assert.equal(unavailable.rows[0].tieReason,'Incomplete net touchdowns data');
const coinData=fixture(['A','B'],[['A','B',0,0]]);
coinData.games[0].teamStats={A:{Touchdowns:0},B:{Touchdowns:0}};
const coin=rules.table(coinData);assert(coin.rows.every(row=>row.seed===null));assert.equal(coin.rows[0].tieReason,'League coin toss required');
// A recorded award is a W/L with no invented points or statistics.
const awardData=fixture(['A','B'],[]);
awardData.games.push({id:'awarded',homeTeamId:'A',awayTeamId:'B',status:'final',homeScore:null,awayScore:null,resultType:'awarded',winnerTeamId:'B',statsStatus:'void'});
const award=rules.table(awardData);
assert.equal(award.byId.get('B').w,1);assert.equal(award.byId.get('A').l,1);assert.equal(award.byId.get('A').pa,0);assert.equal(award.byId.get('B').pf,0);

const picture=rules.table(season,content.playoffs);
assert.deepEqual(plain(picture.rows.slice(0,8).map(row=>row.id)),['pink-kangaroos','old-timers','hexxed','ghost','mambas','hellhounds','rat-pack','fang']);
assert.equal(rules.percentage(picture.byId.get('pink-kangaroos').sov),0.5,'SOV must combine opponent records rather than average their percentages');
assert.equal(picture.byId.get('pink-kangaroos').tieReason,'Combined points ranking');
assert.equal(picture.byId.get('red-clover').seed,10);assert.equal(picture.byId.get('red-clover').tieReason,'Head-to-head');
assert(picture.rows.every(row=>row.status==='Undecided'),'A Week 1 team was prematurely clinched/eliminated');
assert.deepEqual(plain(picture.pairings.map(pair=>pair.map(slot=>slot.seed))),[[1,8],[2,7],[3,6],[4,5]]);
assert.equal(content.playoffs.qualifiers,8);assert.equal(content.playoffs.byes,0);
assert(Array.isArray(content.weeklyAwards));
for(const award of content.weeklyAwards){assert(season.schedule.weeks.some(w=>w.number===award.week));assert(season.players.some(p=>p.id===award.playerId));assert(typeof award.label==='string'&&award.label.trim());}

features.init(season,archive);plus.init(season,archive,{...content,weeklyAwards:[]});
const model=features.getModel(),week=plus.weeklySummary(model,1);
assert.equal(week.decisions.length,18);assert.equal(week.played.length,17);assert.equal(week.pending,6);assert.equal(week.points,1280);assert.equal(week.awarded.length,1);
assert.equal(week.closest.id,'i-r02-g07');assert.equal(week.biggest.id,'i-r03-g03');assert.equal(week.shootout.id,'i-r02-g03');
assert.equal(week.players.find(row=>row.id==='csn').stats['Rec Yards'],863);
assert.equal(week.players.find(row=>row.id==='jipper').stats['Pass TDs'],null);
assert(!week.players.some(row=>row.logs.some(stats=>stats['Pass Yards']===456&&stats['Rush Yards']===101)),'Overturned Alien statistics entered recap');
assert.equal(plus.weeklySummary(model,2).decisions.length,0);
const index=plus.buildSearchIndex(model);
assert.equal(plus.search('Chazz','all','all',index)[0].id,'csn');
assert.equal(plus.search('Cole','player','all',index)[0].id,'coleworld');
assert.equal(plus.search('yak','player','current',index)[0].id,'spxrks');
assert.equal(plus.search('PK','team','current',index)[0].id,'pink-kangaroos');
assert(plus.search('Bonillax','player','all',index).length>0);assert.equal(plus.search('Bonillax','player','current',index).length,0);
const csn=plus.milestonesFor(model,'csn'),rec=csn.find(item=>item.key==='Receptions');
assert.equal(rec.value,114);assert.equal(rec.reached,100);assert.equal(rec.next,150);assert.equal(rec.remaining,36);
assert.equal(csn.find(item=>item.key==='Rec Yards').value,2245);
assert.equal(plus.milestonesFor(model,'jipper').find(item=>item.key==='Pass TDs').known,false);
assert.equal(plus.milestonesFor(model,'csn','current').find(item=>item.key==='Receptions').value,38);
for(const [format,size] of Object.entries(plus.graphicFormats)){
  const svg=plus.graphicSVG(model,season.games.find(g=>g.id==='i-r02-g07'),format,'<script>alert(1)</script>');
  assert(svg.includes(`width="${size.width}" height="${size.height}"`));
  assert(svg.includes('>33</text>')&&svg.includes('>26</text>'));
  assert(!svg.includes('<script>'));assert(svg.includes('&lt;SCRIPT&gt;'));
}
const overturned=plus.graphicSVG(model,season.games.find(g=>g.id==='i-r01-g01'));
assert(!/\b106\b/.test(overturned));assert(overturned.includes('AWARDED RESULT'));
assert(plus.graphicSVG(model,season.games.find(g=>g.id==='i-r01-g07')).includes('Kickoff time TBA'));

// Exercise the actual page controls with device storage and independent datasets.
plus.route('my-team',['my-team','I']);node('#followed-team').onchange({target:{value:'pink-kangaroos'}});
assert.equal(saved.get('gfa-followed-team-v1'),'pink-kangaroos');assert(node('main').innerHTML.includes('2,227'));
node('#appearance-mode').onchange({target:{value:'dark'}});assert.equal(document.documentElement.dataset.theme,'dark');assert.equal(saved.get('gfa-theme-v1'),'dark');
assert(plus.favoriteHome().includes('Pink Kangaroos'));
plus.route('weekly',['weekly','I','1']);assert(node('main').innerHTML.includes('Winners have not been announced'));assert(!node('main').innerHTML.includes('undefined'));
plus.route('playoffs',['playoffs','I']);assert(node('main').innerHTML.includes('1 vs 8'));assert(node('main').innerHTML.includes('Net touchdowns'));
node('#milestone-category').value='All';plus.route('milestones',['milestones','I','csn','career']);assert(node('main').innerHTML.includes('CSN'));
const shifted=structuredClone(season);shifted.players.find(p=>p.id==='csn').teamId='nobles';
const shiftedModel=features.createModel(shifted,archive),shiftWeek=plus.weeklySummary(shiftedModel,1);
assert.deepEqual(plain(shiftWeek.players.find(row=>row.id==='csn').teams),['pink-kangaroos']);
assert.equal(JSON.stringify({season,archive}),original,'Hub features mutated saved statistics');
console.log(JSON.stringify({nflHeadToHeadAndSweep:'passed',fourCommonGames:'passed',multiClubRestart:'passed',unresolvedTies:'passed',weightedOpponentRecords:'passed',eightSeedBracket:'passed',awardedResult:'passed',weeklyRecaps:'passed',aliasSearch:'passed',careerMilestones:'passed',graphicScoreIntegrity:'passed',devicePreferences:'passed',recordedTeamOwnership:'passed'}));
