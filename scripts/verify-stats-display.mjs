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
const fmt=(value,key)=>value===null||value===undefined?(key==='YAC'?'N/A':'—'):typeof value==='number'?value.toLocaleString('en-US'):String(value);

get('#current-stat-category').value='Scoring';
site.route('stats',['stats',season.id]);
let rendered=table(get('#current-stats').innerHTML);
assert.equal(rendered.columns.filter(key=>key==='TD').length,1,'Scoring needs one total TD column');
assert(!rendered.columns.some(key=>/recorded/i.test(key)),'Internal TD provenance leaked into column headings');
const shown=new Map(rendered.rows.map(row=>[row[0],row]));
for(const player of season.players.filter(p=>p.stats)){
  assert.equal(shown.get(player.name)?.[rendered.columns.indexOf('TD')],fmt(player.stats['Recorded TDs']),`Season TDs missing: ${player.name}`);
}
assert(Number(shown.get('Sebb')?.[2].replaceAll(',',''))>=8);
assert(Number(shown.get('Jipper')?.[2].replaceAll(',',''))>=22);
assert(Number(shown.get('Meritor')?.[2].replaceAll(',',''))>=3);

let checked=0;
for(const player of season.players.filter(p=>p.stats)){
  site.route('player',['player',player.id]);
  const header=get('main').innerHTML;
  if(player.stats['Recorded TDs']>0&&(['QB','WR','RB'].includes(player.position)&&['Pass TDs','Rec TDs','Rush TDs'].some(key=>player.stats[key]===null)||['OL','LINE'].includes(player.position))){
    const td=header.match(/<dt>TD<\/dt><dd>([\s\S]*?)<\/dd>/)?.[1];
    assert.equal(text(td||'').replace('*',''),fmt(player.stats['Recorded TDs']),`Player summary hides known TDs: ${player.name}`);
  }
  assert(!/RECORDED TD|TDs \(recorded\)/.test(header),'Duplicate/internal TD label in summary');
  if(player.id==='sebb'){
    const overview=get('#player-profile-content').innerHTML;
    const old=table(overview);
    assert.deepEqual(old.columns,['SEASON','GP','REC','YDS','TD','YAC','AVG']);
    assert.deepEqual(old.rows.map(row=>row.slice(1)),[['7','47','857','8','N/A','18.2'],['5','30','550','6','N/A','18.3']]);
    assert(overview.includes('YAC was not included in the Seasons 1–4 archive.'));
    assert(!overview.includes('RECORDED TD'));
  }
  get('#athlete-stat-category').value='Scoring';
  get('#athlete-stat-stage').value='players';
  buttons[1].onclick();
  const stats=table(get('#athlete-stat-table').innerHTML);
  assert.equal(stats.rows.find(row=>row[0]==='Season '+season.id)?.[stats.columns.indexOf('TD')],fmt(player.stats['Recorded TDs']),`Player stats hides TDs: ${player.name}`);
  if(['sebb','csn'].includes(player.id)){
    get('#athlete-stat-category').value='Receiving';
    get('#athlete-stat-category').onchange();
    const receiving=table(get('#athlete-stat-table').innerHTML);
    assert.deepEqual(receiving.columns,['SEASON','GP','REC','YDS','TD','YAC','AVG']);
    const current=receiving.rows.find(row=>row[0]==='Season '+season.id);
    assert.equal(current[receiving.columns.indexOf('TD')],player.id==='sebb'?'8*':'2');
    assert.equal(current[receiving.columns.indexOf('YAC')],player.id==='sebb'?'N/A':'0');
    const career=cells(get('#athlete-stat-table').innerHTML.match(/<tfoot>([\s\S]*?)<\/tfoot>/)?.[1]||'');
    assert.equal(career[receiving.columns.indexOf('YAC')],'N/A','Missing historical YAC must not turn a partial total into zero');
  }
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
console.log(JSON.stringify({playersChecked:season.players.filter(p=>p.stats).length,gameLogValuesChecked:checked,seasonTDs:'passed',singleReceivingTDColumn:'passed',archiveYACAvailability:'passed',zeroYACPreserved:'passed',allSourceFields:'passed'}));
