/* One accessible sorter for season, career, archive, and box-score tables. */
window.GFAStatsSort = (() => {
  const collator=new Intl.Collator('en',{numeric:true,sensitivity:'base'});
  const states=new Map();
  function value(cell) {
    const raw=(cell?.getAttribute('data-sort-value')??cell?.textContent??'').trim();
    if(!raw||/^(?:—|–|-|N\/?A|unknown)$/i.test(raw))return null;
    const cleaned=raw.replaceAll(',','').replace(/[%*]$/g,'').trim();
    return /^[-+]?\d+(?:\.\d+)?$/.test(cleaned)?Number(cleaned):raw;
  }
  function sortTable(table,index,direction) {
    const body=table.tBodies[0];if(!body)return;
    const headers=[...table.tHead.rows[0].cells];
    const header=headers[index];if(!header)return;
    const rows=[...body.rows];
    const numeric=rows.some(row=>typeof value(row.cells[index])==='number');
    const order=direction||(header.dataset.order==='desc'?'asc':header.dataset.order==='asc'?'desc':numeric?'desc':'asc');
    if(table.dataset.sortId)states.set(table.dataset.sortId,{index,order});
    headers.forEach(th=>{delete th.dataset.order;th.setAttribute('aria-sort','none');});
    header.dataset.order=order;header.setAttribute('aria-sort',order==='desc'?'descending':'ascending');
    rows.sort((a,b)=>{
      const av=value(a.cells[index]),bv=value(b.cells[index]);
      if(av===null&&bv===null)return collator.compare(a.cells[0]?.textContent||'',b.cells[0]?.textContent||'');
      if(av===null)return 1;if(bv===null)return -1;
      const compared=typeof av==='number'&&typeof bv==='number'?av-bv:collator.compare(String(av),String(bv));
      return compared?(order==='asc'?compared:-compared):collator.compare(a.cells[0]?.textContent||'',b.cells[0]?.textContent||'');
    }).forEach(row=>body.appendChild(row));
  }
  function enhance(root) {
    for(const table of root.querySelectorAll('table')){
      // Comparison tables list different metrics down the rows, not competing
      // players/teams. Sorting those values would mix yards with percentages.
      if(table.closest('.box-team-comparison')||!table.tHead||!table.tBodies[0])continue;
      table.classList.add('sortable-stats');
      for(const [index,th] of [...table.tHead.rows[0].cells].entries()){
        if(th.dataset.statSortReady||th.dataset.sortDisabled==='true')continue;
        const name=th.querySelector('abbr')?.getAttribute('title')||th.textContent.trim();
        if(!name)continue;
        th.dataset.statSortReady='true';th.dataset.sortKey=th.dataset.sortKey||name;
        th.setAttribute('scope','col');th.setAttribute('aria-sort',th.dataset.order==='desc'?'descending':th.dataset.order==='asc'?'ascending':'none');
        th.removeAttribute('title');
        const button=document.createElement('button');button.type='button';button.className='stat-sort-button';
        button.setAttribute('aria-label','Sort by '+name);
        while(th.firstChild)button.appendChild(th.firstChild);
        th.appendChild(button);
        button.addEventListener('click',()=>sortTable(table,index));
      }
      if(!table.dataset.statSortInitialized){
        table.dataset.statSortInitialized='true';
        const state=states.get(table.dataset.sortId);
        if(state)sortTable(table,state.index,state.order);
      }
    }
  }
  const root=document.querySelector('main');
  if(root&&typeof MutationObserver!=='undefined'){
    enhance(root);
    new MutationObserver(()=>enhance(root)).observe(root,{childList:true,subtree:true});
  }
  return {enhance,sortTable};
})();
