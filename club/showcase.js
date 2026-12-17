'use strict';
// Catalog IDs and slot permutations only. This screen has no collection actions.
const SevensShowcase=(()=>{
  const positions=['QB','WR 1','WR 2','WR 3','LT','C','RT'];
  let selection='',picked=-1,slots=[],opponent='',revision;
  const active=()=>L.showcase.find(item=>item.id===selection)||L.showcase[0];
  function select(entry){
    selection=entry.id;slots=entry.lineup.slice();picked=-1;revision=L.synced;
    if(!opponent||opponent===entry.home)opponent=entry.home==='fang'?'hexxed':'fang';
  }
  function page(B){
    if(!L.showcase?.length)return '<p>Exhibitions will appear after the next league sync.</p>';
    const entry=active();
    if(selection!==entry.id||revision!==L.synced)select(entry);
    const editable=selection==='what-if';
    const groups=[...new Set(L.showcase.map(item=>item.group))];
    const tabs=groups.map(name=>B('showcase',esc(name),'set/'+L.showcase.find(item=>item.group===name).id,name===entry.group?'sv-main':'')).join('');
    const teams=L.showcase.filter(item=>item.group===entry.group);
    const choices=teams.length>1?'<div class="sf-choices">'+teams.map(item=>B('showcase',esc(item.name),'set/'+item.id,item.id===selection?'sf-selected':'')).join('')+'</div>':'';
    const lead=entry.stars.length?entry.stars:slots.slice(0,2);
    const roster=slots.map((id,i)=>{
      const c=L.cards[id],row=`<small>${positions[i]}</small><span>${esc(c.name)}</span><strong>${c.ovr}</strong>`;
      return editable?B('showcase',row,'slot/'+i,'sf-player'+(picked===i?' sf-selected':'')):`<div class="sf-player">${row}</div>`;
    }).join('');
    const lines=entry.lines.map(line=>'<li>'+esc(line)+'</li>').join('');
    return `<div class="sv-row sf-tabs">${tabs}</div>${choices}
      <article class="sf-spot" style="--club-tone:${esc(team(entry.home).color)}">
        <div class="sf-stars">${lead.map(k=>card(k)).join('')}</div>
        <div class="sf-title"><small>FREE EXHIBITION　/　${esc(entry.group)}</small>
        <h2>${esc(entry.name)}</h2><p>${esc(entry.info)}</p>
        <label>Play against<select id="sv-feature-rival">${L.current.map(k=>opt(k,team(k).name,k===opponent)).join('')}</select></label>
        ${B('showcase','Play exhibition　›','go','sv-main')}</div>
      </article>
      <div class="sf-roster"><section><h2>Starting seven</h2>
        ${editable?'<p role="status">'+(picked<0?'Choose a player to move.':'Swap '+esc(L.cards[slots[picked]].name)+' with another starter. Tap again to cancel.')+'</p>':''}
        ${roster}${editable?B('showcase','Reset positions','set/'+selection):''}</section>
        <section><h2>${lines?'From the league':'Exhibition rules'}</h2>
        ${lines?'<ul>'+lines+'</ul>':''}<p>Use the existing players for this game only. No entry fee, rewards or rating changes. League records stay separate.</p>
        ${B('mode','How to play','controls')}</section>
      </div>`;
  }
  function click(value,draw,join){
    const [action,id]=value.split('/');
    opponent=document.getElementById('sv-feature-rival')?.value||opponent;
    if(action==='go')return join('demo',{home:active().home,team:opponent,feature:selection,slots:slots.slice(),showcase:'',paid:false});
    if(action==='set')select(L.showcase.find(item=>item.id===id));
    if(action==='slot'&&selection==='what-if'){
      const i=+id;
      if(picked===-1)picked=i;
      else{[slots[picked],slots[i]]=[slots[i],slots[picked]];picked=-1}
    }
    draw();
  }
  return {page,click};
})();
