// Regression checks for game-owned totals, incomplete sources, leaders, and sorting.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const data=JSON.parse(fs.readFileSync(path.join(root,'current-season.json'),'utf8'));
// Keep the reconciled fixture stable when later match results are added.
const fixtureIds=new Set(['i-r01-g01','i-r01-g02','i-r01-g03','i-r01-g04','i-r01-g05','i-r01-g06','i-r01-g08','i-r02-g03','i-r02-g04','i-r02-g05','i-r02-g07','i-r02-g08','i-r03-g01','i-r03-g02','i-r03-g03','i-r03-g04','i-r03-g05','i-r03-g06']);
const season={...data,games:data.games.filter(g=>fixtureIds.has(g.id)),gameLogs:data.gameLogs.filter(log=>fixtureIds.has(log.gameId))};
const context=vm.createContext({window:{},Intl,document:{querySelector:()=>null}});
vm.runInContext(fs.readFileSync(path.join(root,'season-stats.js'),'utf8'),context);
vm.runInContext(fs.readFileSync(path.join(root,'stats-sort.js'),'utf8'),context);
const model=context.window.GFAStats;
const plain=value=>JSON.parse(JSON.stringify(value));
const totals=plain(model.teamTotals(season));
const byId=new Map(totals.map(row=>[row.id,row.stats]));
// Independently reconciled from the valid game box scores. Current rosters and
// summed receiver yards cannot supply these values (some sources disagree).
const expected={
  'pink-kangaroos':[3,2227,2054,173,1173,42,156,25,633],
  fang:[2,1106,834,272,1080,21,112,10,369],
  hexxed:[3,2224,1965,259,1310,27,160,22,772],
  spartans:[1,382,257,125,608,16,57,8,222],
  hellhounds:[2,1169,1000,169,670,23,88,15,378],
  mambas:[3,1823,1738,85,1537,38,131,22,580],
  'the-burger-people':[3,1220,917,303,1837,18,131,12,741],
  'rat-pack':[2,824,721,103,1398,20,110,13,419],
  'red-clover':[3,1263,901,362,1765,29,161,11,737],
  alien:[1,505,468,37,477,8,45,2,281],
  ghost:[3,1689,1466,223,1182,41,163,24,604],
  nobles:[1,300,163,137,704,3,39,2,256],
  'pink-flamingos':[2,992,916,76,1089,14,99,9,502],
  tapirs:[3,1220,767,453,1769,29,146,18,668],
  primetime:[1,511,498,13,675,8,56,3,182],
  'old-timers':[1,380,264,116,561,12,50,2,211]
};
const fields=['Stat Games','Total Yards','Pass Yards','Rush Yards','Yards Allowed','Sacks','Tackles','INTs','Blocks'];
for(const [id,values] of Object.entries(expected))assert.deepEqual(fields.map(key=>byId.get(id)[key]),values,id);
const sum=key=>totals.reduce((total,row)=>total+(row.stats[key]??0),0);
for(const [offense,defense] of [['Total Yards','Yards Allowed'],['Pass Yards','Pass Yards Allowed'],['Rush Yards','Rush Yards Allowed'],['Points For','Points Against'],['INTs','Pass INTs'],['Sacks','Sacks Allowed']])assert.equal(sum(offense),sum(defense),offense+' conservation');
assert.equal(sum('Points For'),1280);
assert.equal(sum('Point Differential'),0);
assert.equal(byId.get('pink-kangaroos')['Pass TDs'],18);
assert.equal(byId.get('pink-kangaroos')['Comp %'],100*93/154,'Team passing must include Icczz’s 1/1 trick play');
assert.equal(byId.get('pink-kangaroos')['Yards per Game'],2227/3);
assert.equal(byId.get('ghost')['Pass TDs'],25,'QB default passing TDs must remain with their recorded team');
assert.equal(byId.get('ghost').YAC,null,'Missing YAC became zero');
assert.equal(byId.get('nobles').Wins,1);
assert.equal(byId.get('nobles').Losses,1);
assert.equal(byId.get('nobles')['Games Played'],2);
assert.equal(byId.get('nobles')['Stat Games'],1);
assert.equal(byId.get('nobles')['Points Against'],97);
assert.equal(byId.get('alien')['Points For'],34);
assert.equal(byId.get('alien')['Yards per Game'],505,'Awarded game diluted a per-game average');

const transferred=structuredClone(season);
const csn=transferred.players.find(p=>p.id==='csn');
csn.teamId='nobles';
for(const key of Object.keys(csn.stats))if(typeof csn.stats[key]==='number')csn.stats[key]=999999;
assert.deepEqual(plain(model.teamTotals(transferred)),totals,'A transfer moved or inflated team stats');
assert.deepEqual(plain(model.teamTotals({...season,players:[]})),totals,'Team totals depend on current players');
const voided=structuredClone(season);
const ruling=voided.games.find(g=>g.id==='i-r01-g01');
ruling.teamStats={alien:{'Total Yards':999999},nobles:{'Total Yards':999999}};
assert.deepEqual(plain(model.teamTotals(voided)),totals,'Voided source stats leaked into totals');
const missing=structuredClone(season);
delete missing.games.find(g=>g.id==='i-r03-g05').teamStats['pink-kangaroos']['Pass Yards'];
delete missing.gameLogs.find(log=>log.gameId==='i-r03-g05'&&log.playerId==='lunar').stats['Pass Yards'];
assert.equal(model.teamTotals(missing).find(row=>row.id==='pink-kangaroos').stats['Pass Yards'],null,'An incomplete field became a partial season total');
const unplayed=model.teamTotals({...season,games:[],gameLogs:[]})[0];
assert.equal(unplayed.stats['Total Yards'],null);
assert.equal(unplayed.stats['Games Played'],0);

const players=[
  {id:'lunar',name:'Lunar',stats:{'Games Played':3,Attempts:153,'Pass Yards':2054,'Pass TDs':18,'Comp %':'60.1%'}},
  {id:'mvp',name:'MvP',stats:{'Games Played':3,Attempts:112,'Pass Yards':1965,'Pass TDs':26,'Comp %':'76.8%'}},
  {id:'jipper',name:'Jipper',stats:{'Games Played':3,Attempts:139,'Pass Yards':1738,'Pass TDs':null,'Comp %':'66.9%'}},
  {id:'gunslinger',name:'Gunslinger',stats:{'Games Played':3,Attempts:129,'Pass Yards':1466,'Pass TDs':null,'Comp %':'72.1%'}},
  {id:'icczz',name:'Icczz',stats:{'Games Played':1,Attempts:1,'Pass Yards':0,'Pass TDs':0,'Comp %':'100.0%'}}
];
const pass=model.leaders(players,'Pass Yards',{kind:'passing'});
assert.deepEqual(plain(pass.ranked.map(row=>[row.player.id,row.value,row.rank])),[['lunar',2054,1],['mvp',1965,2],['jipper',1738,3]]);
const touchdowns=model.leaders(players,'Pass TDs',{kind:'passing'});
assert.equal(touchdowns.ranked[0].player.id,'mvp');
assert.equal(touchdowns.ranked[0].value,26);
assert(touchdowns.unknown>0,'Incomplete passing TD totals are not disclosed');
assert(!touchdowns.ranked.some(row=>row.player.id==='gunslinger'));
assert(!model.leaders(players,'Comp %',{kind:'passing',minAttempts:10}).ranked.some(row=>row.player.id==='icczz'),'One trick-play pass won the completion leaderboard');
const tied=[100,90,80,80,70].map((value,index)=>({id:String(index),name:'Player '+index,stats:{'Games Played':1,Tackles:value}}));
assert.deepEqual(plain(model.leaders(tied,'Tackles').ranked.map(row=>row.rank)),[1,2,3,3],'Ties at the cutoff were hidden');
const negative=[-9,-3].map((value,index)=>({id:String(index),name:'Receiver '+index,stats:{'Games Played':1,Receptions:1,YAC:value}}));
assert.equal(model.leaders(negative,'YAC',{kind:'receiving'}).ranked[0].value,-3,'Negative supplied values disappeared');

// Use the real sorter controller with a small DOM adapter: header state,
// repeated clicks, missing values, and tbody-only movement are all exercised.
const cell=(text,override=null)=>({textContent:String(text),dataset:{},attributes:{},getAttribute:key=>key==='data-sort-value'?override:null,setAttribute(key,value){this.attributes[key]=value;}});
function table(values){
  const rows=values.map(([name,value])=>({cells:[cell(name),cell(value)]}));
  const body={rows,appendChild(row){this.rows.splice(this.rows.indexOf(row),1);this.rows.push(row);}};
  return {dataset:{},tHead:{rows:[{cells:[cell('PLAYER'),cell('VALUE')]}]},tBodies:[body],tFoot:{total:'fixed'}};
}
const sort=context.window.GFAStatsSort.sortTable;
const t=table([['Zero','0'],['Missing','N/A'],['Dash','—'],['Negative','-9'],['High','1,322'],['Low','5']]);
sort(t,1);
assert.deepEqual(t.tBodies[0].rows.map(row=>row.cells[0].textContent),['High','Low','Zero','Negative','Dash','Missing']);
assert.equal(t.tHead.rows[0].cells[1].attributes['aria-sort'],'descending');
sort(t,1);
assert.deepEqual(t.tBodies[0].rows.map(row=>row.cells[0].textContent),['Negative','Zero','Low','High','Dash','Missing']);
assert.equal(t.tHead.rows[0].cells[1].attributes['aria-sort'],'ascending');
assert.equal(t.tFoot.total,'fixed');
const percent=table([['A','9.2%'],['B','82.4%'],['C','100.0%']]);sort(percent,1);
assert.deepEqual(percent.tBodies[0].rows.map(row=>row.cells[0].textContent),['C','B','A']);
const credits=table([['A','9'],['B','22*'],['C','N/A']]);sort(credits,1);
assert.deepEqual(credits.tBodies[0].rows.map(row=>row.cells[0].textContent),['B','A','C']);
const rounded=table([['Alice','10.0'],['Zed','10.0'],['Missing','N/A']]);
rounded.tBodies[0].rows[0].cells[1]=cell('10.0','10.01');
rounded.tBodies[0].rows[1].cells[1]=cell('10.0','10.04');
sort(rounded,1);
assert.deepEqual(rounded.tBodies[0].rows.map(row=>row.cells[0].textContent),['Zed','Alice','Missing'],'Rounded display values hid the true rate order');
sort(rounded,1);
assert.deepEqual(rounded.tBodies[0].rows.map(row=>row.cells[0].textContent),['Alice','Zed','Missing']);
const names=table([['Zed','1'],['Alice','2'],['Bob','3']]);sort(names,0);
assert.deepEqual(names.tBodies[0].rows.map(row=>row.cells[0].textContent),['Alice','Bob','Zed']);
console.log(JSON.stringify({teamsChecked:totals.length,transferInvariance:'passed',boxScoreReconciliation:'passed',voidedStatsExcluded:'passed',incompleteTotals:'passed',leaderEligibilityAndTies:'passed',numericAndAccessibleSorting:'passed'}));
