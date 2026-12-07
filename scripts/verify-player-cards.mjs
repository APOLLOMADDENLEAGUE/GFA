// Verify the exported card data and form links independently of browser canvas.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const season=JSON.parse(fs.readFileSync(path.join(root,'current-season.json'),'utf8'));
const archive=JSON.parse(fs.readFileSync(path.join(root,'data.json'),'utf8'));
const before=JSON.stringify({season,archive});
const element=()=>({innerHTML:'',textContent:'',value:'',dataset:{},style:{},setAttribute(){},classList:{toggle(){}}});
const nodes=new Map(),node=key=>{if(!nodes.has(key))nodes.set(key,element());return nodes.get(key);};
const document={querySelector:node,querySelectorAll:()=>[],documentElement:element(),addEventListener(){}};
const context=vm.createContext({window:{},document,console,Intl,URL,Date,localStorage:{getItem(){return null;}}});
for(const file of ['season-stats.js','league-features.js','league-plus.js','player-cards.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),context,{filename:file});
const {GFAFeatures:features,GFAPlayerCards:cards}=context.window;
features.init(season,archive);cards.init();
const model=features.getModel(),plain=value=>JSON.parse(JSON.stringify(value));
const current=cards.state(model,'Chazz','current','Receiving'),career=cards.state(model,'Chazz','career','Receiving');
assert.equal(current.person.id,'csn');assert.equal(current.scopeLabel,'SEASON I');
assert.equal(career.person.id,'csn');assert.equal(career.scopeLabel,'CAREER');
assert.equal(career.eraLabel,'Seasons 1–4 + Season I');
assert.equal(current.fields.find(row=>row.key==='Rec Yards').value,model.person('csn').stats['Rec Yards']);
const careerRec=archive.players['2'].filter(row=>row['Player Name']==='Chazz').reduce((sum,row)=>sum+Number(row.Receptions||0),0)
  +archive.players['3'].filter(row=>row['Player Name']==='Chazz').reduce((sum,row)=>sum+Number(row.Receptions||0),0)
  +archive.players['4'].filter(row=>row['Player Name']==='Chazz').reduce((sum,row)=>sum+Number(row.Receptions||0),0)
  +model.person('csn').stats.Receptions;
assert.equal(career.fields.find(row=>row.key==='Receptions').value,careerRec,'Current season must enter a career once');
assert.equal(career.fields.find(row=>row.key==='YAC').text,'N/A');
assert.equal(cards.state(model,'jipper','current','Passing').fields.find(row=>row.key==='Pass TDs').value,26);
assert.equal(cards.state(model,'how11e','current','Passing').fields.find(row=>row.key==='Pass TDs').value,14);
assert.equal(cards.state(model,'sebb','current','Receiving').fields.find(row=>row.key==='Rec TDs').text,'8');
assert.equal(cards.state(model,'milky','current','Receiving').fields.find(row=>row.key==='Rec TDs').text,'N/A');
assert(cards.state(model,'milky','current','Receiving').note.includes('total TD credits'));
const matteh=cards.state(model,'matteh','current','Passing');
assert.equal(matteh.portrait,'assets/players/matteh-headshot.webp');
assert(fs.existsSync(path.join(root,matteh.portrait)));
const historical=cards.state(model,'Bonillax','current','Receiving');
assert.equal(historical.scope,'career');assert.equal(historical.team,undefined);assert.equal(historical.person.current,false);
assert.equal(cards.state(model,'Bonillax','week:1','Receiving').scope,'career');
assert.equal(cards.state(model,'csn','week:1','Receiving').scopeLabel,'WEEK 1');
const future=cards.state(model,'csn','week:2','Receiving');
assert.equal(future.games,0);assert(future.fields.every(field=>field.text==='N/A'));assert(future.note.includes('No statistics recorded'));
// Put a single regulation+OT game in another week. Only that appearance counts,
// and the typed passing TDs become known independently of older missing splits.
const weeklyFixture=structuredClone(season);
weeklyFixture.games.find(game=>game.id==='i-r01-g07').week=2;
weeklyFixture.games.find(game=>game.id==='i-r02-g04').week=2;
weeklyFixture.games.find(game=>game.id==='i-r03-g05').week=2;
const weeklyModel=features.createModel(weeklyFixture,archive),howWeek=cards.state(weeklyModel,'how11e','week:2','Passing');
assert.equal(howWeek.games,1);assert.equal(howWeek.fields.find(field=>field.key==='Pass Yards').value,328);
assert.equal(howWeek.fields.find(field=>field.key==='Pass TDs').value,2);assert.equal(howWeek.fields.find(field=>field.key==='Comp %').text,'68.4%');
const csnWeek1=cards.state(weeklyModel,'Chazz','week:1','Receiving'),csnWeek2=cards.state(weeklyModel,'csn','week:2','Receiving');
assert.equal(csnWeek1.games,1);assert.equal(csnWeek1.fields.find(field=>field.key==='Rec Yards').value,379);
assert.equal(csnWeek2.games,2);assert.equal(csnWeek2.fields.find(field=>field.key==='Receptions').value,24);
assert.equal(csnWeek2.fields.find(field=>field.key==='AVG').text,'20.2');assert.equal(csnWeek2.fields.find(field=>field.key==='Rec Yards/Game').text,'242.0');
weeklyFixture.players.find(person=>person.id==='csn').teamId='nobles';
const transferred=cards.state(features.createModel(weeklyFixture,archive),'csn','week:1','Receiving');
assert.equal(transferred.team.id,'pink-kangaroos','A weekly card must identify the recorded game team after a transfer');
assert(cards.cardSVG(weeklyModel,'how11e','week:2','Passing').includes('>WEEK 2</text>'));
for(const [format,size] of Object.entries(context.window.GFAPlus.graphicFormats)){
  const svg=cards.cardSVG(model,'csn','career','Receiving',format);
  assert(svg.includes(`width="${size.width}" height="${size.height}"`));
  assert(svg.includes('>CAREER</text>'));assert(svg.includes('>114</text>'));
  assert(svg.includes('>2,245</text>'));assert(svg.includes('N/A'));
  assert(svg.includes('#11'));assert(svg.includes('csn-headshot.webp'));
}
const fakePerson={id:'sample',name:'A&B <WR>',position:'WR',current:true,number:0,teamId:'sample'};
const sampleStats={Receptions:2,'Rec Yards':10,'Rec TDs':0,YAC:-3,'Games Played':1};
const sample={season:{id:'I',playerPortraits:{}},person:()=>fakePerson,team:()=>({name:'Test',colors:{primary:'not-a-color'}}),stats:()=>sampleStats};
const sampleCard=cards.state(sample,'sample','current','Receiving');
assert.equal(sampleCard.fields.find(row=>row.key==='YAC').text,'-3');assert.equal(sampleCard.fields.find(row=>row.key==='Rec TDs').text,'0');
assert.equal(sampleCard.fields.find(row=>row.key==='AVG').text,'5.0');
const escaped=cards.cardSVG(sample,'sample');assert(escaped.includes('A&amp;B &lt;WR&gt;'));assert(escaped.includes('#0'));assert(!escaped.includes('fill="not-a-color"'));
const spartanForm=features.recentFormGames(model,'spartans');
assert.deepEqual(plain(spartanForm.map(game=>game.id)),['i-r03-g05','i-r01-g07','i-r02-g06']);
assert.deepEqual(plain(spartanForm.map(game=>model.outcome(game,'spartans'))),['L','W','W']);
const spartanLinks=features.form('spartans');assert(spartanLinks.includes('31–28 in overtime'));assert(spartanLinks.includes('#game/I/i-r01-g07'));
const nobles=features.form('nobles');assert(nobles.includes('awarded result'));assert(!nobles.includes('null'));assert(!nobles.includes('106'));
assert.equal(cards.action('Chazz'),'<a href="#player-cards/I/csn/current">Create player card</a>');
assert.equal(JSON.stringify({season,archive}),before,'Player cards or form changed source data');
console.log(JSON.stringify({playerCardScopes:'passed',weeklyFiltersAndAverages:'passed',weeklyTeamOwnership:'passed',overtimeOneWeeklyAppearance:'passed',emptyWeeks:'passed',careerIncludesCurrentOnce:'passed',confirmedAliases:'passed',weightedRates:'passed',unknownAndNegativeValues:'passed',combinedTDNote:'passed',artworkLookup:'passed',threeExportSizes:'passed',xmlEscaping:'passed',recentFormAndOvertime:'passed',awardedForm:'passed',sourceDataUnchanged:'passed'}));
