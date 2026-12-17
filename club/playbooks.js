'use strict';
// Only formations, plays, releases and relative routes travel in a code. No roster,
// handle, token, inventory or remote URL. Old one-play saves remain readable.
const SevensBooks=(()=>{
  const key='sv-playbook-2',legacy='sevens-play-v1',limit=24;
  const label=p=>Object.keys(L.playbook.forms)[p.form]+' · '+Object.keys(L.playbook.plays)[p.play];
  const styles=['Standard','Speed','Hesitation','Diamond','Split','Double move'];
  const summary=p=>Object.entries(p.releases||{}).map(([i,[style,option]])=>
    'WR'+i+' '+styles[style]+(option?' + option':'')).join(' · ');
  function check(p){
    if(!p||!Number.isInteger(p.form)||p.form<0||p.form>=Object.keys(L.playbook.forms).length||
       !Number.isInteger(p.play)||p.play<0||p.play>5||!Array.isArray(p.routes)||
       (![1,3].includes(p.routes.length)&&!(p.form===5&&p.routes.length===6)))throw Error('Invalid formation or play.');
    const routes=p.routes.map(r=>{
      if(!Array.isArray(r)||r.length>32)throw Error('A route has too many points.');
      return r.map(q=>{
        if(!Array.isArray(q)||q.length!==2||q.some(v=>!Number.isFinite(v))||
          q[0]<-8||q[0]>50||q[1]<0||q[1]>50)throw Error('A route goes outside the field.');
        return q.map(v=>Math.round(v*10)/10);
      });
    });
    const releases={};
    if(p.releases!==undefined){
      if(!p.releases||typeof p.releases!=='object'||Array.isArray(p.releases))throw Error('Invalid release plan.');
      for(const [i,move] of Object.entries(p.releases)){
        if(!/^[123]$/.test(i)||+i>routes.length||!Array.isArray(move)||move.length!==2||
           !Number.isInteger(move[0])||move[0]<0||move[0]>=styles.length||typeof move[1]!=='boolean')throw Error('Invalid release plan.');
        if(move[0]||move[1])releases[i]=move;
      }
    }
    return {form:p.form,play:p.play,routes,...(Object.keys(releases).length?{releases}:{}),
      name:typeof p.name==='string'&&p.name.trim()?p.name.trim().slice(0,32):label(p)};
  }
  function read(){
    try{
      const books=localStorage.getItem(key);
      if(books)return JSON.parse(books).slice(0,limit).map(check);
      const old=JSON.parse(localStorage.getItem(legacy));if(old)return [check(old)];
    }catch{}
    return [];
  }
  function save(books){localStorage.setItem(key,JSON.stringify(books))}
  function add(list){
    const result=read(),added=[];
    for(const p of list){
      const k=JSON.stringify(p);
      if(result.some(q=>JSON.stringify(q)===k))continue;
      result.push(p);added.push(p);
    }
    if(result.length>limit)throw Error('Up to 24 plays fit here. Remove a play first.');
    save(result);return added.length;
  }
  function store(g){
    try{
      // Save the underlying routes. Otherwise the server adds the same
      // footwork a second time when loading the play.
      const p=check({form:g.form,play:g.play,releases:g.releases,
        routes:(g.baseRoutes||g.routes).map(path=>path.map(([x,y])=>[x-g.x,y]))});
      toast(add([p])?'Saved '+p.name+' • Rename or share in Playbooks':'Already in your playbook');
    }catch(e){toast(e.message)}
  }
  const encode=plays=>'GFA2.'+btoa(Array.from(new TextEncoder().encode(JSON.stringify(plays)),n=>String.fromCharCode(n)).join(''));
  function decode(code){
    if(code.length>100000||!code.startsWith('GFA2.'))throw Error('Paste a Sevens playbook code.');
    const plays=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(code.slice(5)),q=>q.charCodeAt(0))));
    if(!Array.isArray(plays)||!plays.length||plays.length>limit)throw Error('Invalid play count.');
    return plays.map(check);
  }
  function diagram(p){
    const starts=[...Object.values(L.playbook.forms)[p.form],[-1,20],[-1,25],[-1,30]];
    return '<svg class="sv-diagram" viewBox="-9 -1 60 52" aria-hidden="true"><path stroke="#99faee42" stroke-width=".4" d="M0 0V50M10 0V50M20 0V50M30 0V50M40 0V50"/>'+
      p.routes.map((r,i)=>{
        const [x,y]=starts[i],color=['#ffcf44','#39efec','#ff88c5','#ffa251','#cd97ff','#ceed4f'][i];
        return '<circle fill="'+color+'" cx="'+x+'" cy="'+y+'" r="1.7"/><polyline points="'+[starts[i],...r].map(q=>q.join(',')).join(' ')+'" fill="none" stroke="'+color+'" stroke-width="1.15"/>';
      }).join('')+'</svg>';
  }
  function page(B){
    const list=read();
    return `<p>Save up to 24 plays on this device. Open Practice, draw your routes, set releases and options in Adjustments, then hit Save. Pick Load in an offensive huddle.</p>
      <div class="sv-row">${B('mode','Go to practice','practice','sv-main')}${list.length?B('books','Share all','all'):''}${B('books','Import code','import')}</div>
      <div class="sv-box sv-defense-link"><div><h2>Defensive calls</h2><p>Pick a shell, assign each defender and save the call on this device. Open Assignments in the defensive huddle to use it.</p></div>${B('defenseBook','Build a defense','','sv-main')}</div>
      <div class="sv-schemes">${list.map((p,i)=>`<div class="sv-box">${diagram(p)}<small>${esc(label(p))}</small><h3>${esc(p.name)}</h3>${p.releases?'<p>'+summary(p)+'</p>':''}<div class="sv-row">${['Rename','Share','Remove'].map(op=>B('books',op,op+i)).join('')}</div></div>`).join('')}</div>`;
  }
  function click(v,redraw){
    const list=read(),i=Number(v.match(/\d+$/)?.[0]);
    if(v==='import'){
      dialog('Import plays','<label>Playbook code<textarea id="sv-import" maxlength="100000" rows="4" placeholder="GFA2."></textarea></label><button id="sv-add" class="primary">Add plays</button>');
      $('#sv-add').onclick=()=>{
        try{
          const count=add(decode($('#sv-import').value.trim()));
          modal.close();toast(count+' plays added');redraw();
        }catch{toast('Check the code and room in your 24-play library.')}
      };
      return;
    }
    if(!list[i]&&v!=='all')return;
    if(v.startsWith('Remove')){
      if(!confirm('Remove '+list[i].name+' from this device?'))return;
      list.splice(i,1);save(list);return redraw();
    }
    if(v.startsWith('Rename')){
      dialog('Name your play','<label>Play name<input id="sv-name" maxlength="32" value="'+esc(list[i].name)+'"></label><button id="sv-rename" class="primary">Save name</button>');
      $('#sv-rename').onclick=()=>{list[i]=check({...list[i],name:$('#sv-name').value});save(list);modal.close();redraw()};
      return;
    }
    const code=encode(v==='all'?list:[list[i]]);
    dialog('Share plays','<p>Give this code to a friend. Open Playbooks and choose Import code.</p><textarea rows="3" readonly id="sv-export">'+code+'</textarea><button class="primary" id="sv-copybook">Copy code</button>');
    $('#sv-copybook').onclick=async()=>{
      $('#sv-export').select();
      try{await navigator.clipboard.writeText(code);toast('Playbook code copied')}catch{toast('Select and copy the code above.')}
    };
  }
  function load(run){
    const list=read();
    dialog('Call a saved play','<p>The play clock keeps running.</p><div class="sv-quickbook">'+list.map((p,i)=>
      '<button data-call="'+i+'">'+diagram(p)+'<span>'+esc(p.name)+(p.releases?'<br><small>'+summary(p)+'</small>':'')+'</span></button>').join('')+'</div>','wide');
    modal.querySelector('.sv-quickbook').onclick=e=>{
      const b=e.target.closest('[data-call]');if(!b)return;
      modal.close();run(list[+b.dataset.call]);
    };
  }
  return {store,read,load,page,click};
})();
