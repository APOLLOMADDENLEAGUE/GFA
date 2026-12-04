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
const fmt=value=>value===null||value===undefined?'—':typeof value==='number'?value.toLocaleString('en-US'):String(value);

get('#current-stat-category').value='Scoring';
site.route('stats',['stats',season.id]);
let rendered=table(get('#current-stats').innerHTML);
assert(rendered.columns.includes('Recorded TDs'),'Season leaderboard hides recorded TDs');
const shown=new Map(rendered.rows.map(row=>[row[0],row]));
for(const player of season.players.filter(p=>p.stats)){
  assert.equal(shown.get(player.name)?.[rendered.columns.indexOf('Recorded TDs')],fmt(player.stats['Recorded TDs']),`Season TDs missing: ${player.name}`);
}
assert(Number(shown.get('Sebb')?.[2].replaceAll(',',''))>=8);
assert(Number(shown.get('Jipper')?.[2].replaceAll(',',''))>=22);
assert(Number(shown.get('Meritor')?.[2].replaceAll(',',''))>=3);

let checked=0;
for(const player of season.players.filter(p=>p.stats)){
  site.route('player',['player',player.id]);
  const header=get('main').innerHTML;
  if(player.stats['Recorded TDs']>0&&(['QB','WR','RB'].includes(player.position)&&['Pass TDs','Rec TDs','Rush TDs'].some(key=>player.stats[key]===null)||['OL','LINE'].includes(player.position))){
    assert(header.includes('<dt>TDs (recorded)</dt><dd>'+fmt(player.stats['Recorded TDs'])+'</dd>'),`Player summary hides known TDs: ${player.name}`);
  }
  get('#athlete-stat-category').value='Scoring';
  get('#athlete-stat-stage').value='players';
  buttons[1].onclick();
  const stats=table(get('#athlete-stat-table').innerHTML);
  assert.equal(stats.rows.find(row=>row[0]==='Season '+season.id)?.[stats.columns.indexOf('RECORDED TD')],fmt(player.stats['Recorded TDs']),`Player stats hides TDs: ${player.name}`);
  get('#athlete-log-category').value='All stats';
  buttons[2].onclick();
  const logs=table(get('#athlete-game-log-table').innerHTML);
  const source=season.gameLogs.filter(log=>log.playerId===player.id);
  const titles=[...get('#athlete-game-log-table').innerHTML.matchAll(/<abbr title="([^"]+)">/g)].map(m=>text(m[1]));
  assert.equal(logs.rows.length,source.length,`Missing game: ${player.name}`);
  for(let i=0;i<source.length;i++){
    for(const [key,value] of Object.entries(source[i].stats)){
      if(key==='Games Played')continue;
      const displayKey=key==='Scoreboard TDs'?'Recorded TDs':key;
      const column=titles.indexOf(displayKey);
      assert(column>=0,`Hidden source field: ${displayKey}`);
      assert.equal(logs.rows[i][column+1],fmt(value),`${player.name} ${source[i].gameId}: ${key}`);
      checked++;
    }
  }
}
console.log(JSON.stringify({playersChecked:season.players.filter(p=>p.stats).length,gameLogValuesChecked:checked,seasonTDs:'passed',playerSummaryTDs:'passed',playerStatsTDs:'passed',allSourceFields:'passed'}));
