'use strict';
// A saved call contains only a shell, alignment and assignments by position.
// Its receivers follow their slot number even if the next opponent has a different lineup.
const SevensCoverage=(()=>{
  const storage='gfa-defenses-1',limit=24;
  const role=['S','CB1','CB2','CB3','DE1','DT','DE2'];
  const receiver=['QB','WR1','WR2','WR3','LT','C','RT'];
  const lane=['Top','Upper','Middle','Lower','Bottom'];
  const releases=['Standard','Speed','Hesitation','Diamond','Split','Double move'];
  const colors=['#bacfe2','#7cf4f1','#ff937a','#ffdc65','#8efda2','#94cfff','#c79bff'];
  const offsets=[0,0,0,4,5,10,15];
  const auto=n=>Array.from({length:n},()=>[0,0]);
  const title=g=>(L.playbook.cover[g.call]||'Defense')+(g.jobs?.some(([job])=>job)?' +':'')+(g.disguise>=0&&g.disguise!=null?' · Show '+L.playbook.cover[g.disguise]:'');
  const canEdit=g=>g?.stage==='huddle'&&g.attack!==g.side&&!g.ready&&(!g.party||g.party.captain&&!g.party.watch);
  function check(p){
    const valid=(n,max,min=0)=>Number.isInteger(n)&&n>=min&&n<=max;
    return p&&typeof p.name==='string'&&p.name.length>0&&p.name.length<=28&&valid(p.call,L.playbook.cover.length-1)&&
      (p.disguise==null||valid(p.disguise,L.playbook.cover.length-1,-1))&&valid(p.depth,1,-1)&&valid(p.shade,1,-1)&&Array.isArray(p.jobs)&&[4,7].includes(p.jobs.length)&&
      p.jobs.every(a=>Array.isArray(a)&&a.length===2&&valid(a[0],6)&&valid(a[1],a[0]===1?p.jobs.length-1:a[0]>=4?4:0));
  }
  function read(n){
    try{
      const all=JSON.parse(localStorage.getItem(storage)||'[]');
      return all.filter(p=>check(p)&&(!n||p.jobs.length===n)).slice(0,limit);
    }catch{return []}
  }
  function write(list){
    try{localStorage.setItem(storage,JSON.stringify(list));return true}
    catch{toast('Unable to save on this device.');return false}
  }
  function base(call,n){return L.playbook.basePlans[call].slice(0,n)}
  function plan(p){
    return base(p.call,p.jobs.length).map((a,i)=>p.jobs[i][0]?p.jobs[i]:a);
  }
  function describe(g,i){
    const pair=g.plan?.[i];
    if(!pair)return role[i]||'Defense';
    const [j,t]=pair;
    return [role[i],L.playbook.jobs[j],j===1?receiver[t]:j>=4?lane[t]:''].filter(Boolean).join(' · ');
  }

  // Schematic view, drawn entirely from our defensive call and roster size.
  function diagram(call,n,jobs,shade=0,depth=0){
    const chosen=jobs?plan({call,jobs}):base(call,n);
    const top=[38,12,38,64,31,38,45];
    const dot=(x,y,color,r=3.1)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+color+'" stroke="#081d31"/>';
    let zones='',arrows='',markers='';
    for(let i=0;i<n;i++){
      const [j,t]=chosen[i],color=colors[j];
      const x=i>=4?46:(i===0?103:call===3?45:63)+depth*8;
      const y=top[i]+(i<4?shade*3:0);
      const tx=j===1&&t?29:j===2?12:j===3||j===1?55:40+offsets[j]*5+depth*7;
      const ty=j>=4?Math.max(9,Math.min(67,12+13*t+shade*3)):top[t];
      if(j>=4)zones+='<ellipse cx="'+tx+'" cy="'+ty+'" rx="18" ry="8" fill="'+color+'35" stroke="'+color+'"/>';
      const angle=Math.atan2(ty-y,tx-x)*180/Math.PI;
      arrows+='<path d="M'+x+' '+y+'L'+tx+' '+ty+'" stroke="'+color+'" stroke-width="2"/>'+
        '<path transform="translate('+tx+' '+ty+') rotate('+angle+')" d="M2 0L-4 -3L-4 3Z" fill="'+color+'"/>';
      markers+=dot(x,y,color)+dot(i?27:10,top[i],'#c4d6ef',2.2);
    }
    return '<svg viewBox="0 0 144 76" aria-hidden="true"><path d="M10 0V76M65 0V76M90 0V76M115 0V76" stroke="#ffffff25"/>'+
      '<path d="M39 0V76" stroke="#7aafff" stroke-dasharray="3 3"/>'+zones+arrows+markers+'</svg>';
  }
  // The same assignments drawn at the actual line, using only visible player positions.
  function field(g,o,d,{path,ellipse,X,Y,k,v}){
    if(!g.plan||g.party?.watch)return;
    g.plan.forEach(([job,t],i)=>{
      const color=colors[job],z=job>=4;
      const drop=job===5&&g.down>=3?Math.min(14,Math.max(6,g.line-g.x))+g.depth:offsets[job]+g.depth*2;
      const goal=z?[Math.min(106,g.x+drop),5+10*t+g.shade*3]:
        job===3||job===1&&!t?[Math.max(g.x+3,o[0][0]+6)+g.depth,Math.min(49,Math.max(1,o[0][1]+g.shade))]:o[t];
      if(!goal||!d[i])return;
      if(z)ellipse(X(goal[0]),Y(goal[1]),k*4,v*5,color+'40');
      if(Math.hypot(d[i][0]-goal[0],d[i][1]-goal[1])>.8)
        path([d[i],goal],color+(i===g.selected?'ff':'bf'),i===g.selected?5:3,[6,5],true);
    });
  }

  // The zone drill shows the current match, never a future route.
  function training(g,o,d,path){
    if(g.drill!=='zone'||g.party||g.side===g.attack||g.stage!=='live'||g.ball||g.scramble)return;
    for(const [i,j] of g.zonePairs||[]){
      if(i===g.selected||!d[i]||!o[j])continue;
      path([d[i],o[j]],'#0a1631bf',5,[6,6]);
      path([d[i],o[j]],'#85fff0',2.5,[6,6]);
    }
  }

  function close(){
    if(modal.open&&modal.querySelector('.sv-cover-live'))modal.close();
  }
  function tick(g){
    if(!modal.open)return;
    const timer=modal.querySelector('.sv-cover-live .sv-cover-clock');
    if(!timer)return;
    if(!canEdit(g))return close();
    const notice=g.drill?'Practice':(g.waitDefense?'Game clock held · ':'')+'Play '+g.remaining;
    if(timer.textContent!==notice)timer.textContent=notice;
    timer.classList.toggle('urgent',!g.drill&&g.remaining<=4);
  }
  function open(g,sides,send){
    if(g&&!canEdit(g))return;
    const live=!!g,book=L.playbook;
    let n=g?.d.length||7;
    let p={call:g?.call||0,disguise:g?.disguise??-1,shade:g?.shade||0,depth:g?.depth||0,jobs:g?.jobs?.map(a=>a.slice())||auto(n)};
    const name=(side,i)=>live&&L.cards[sides[side].cards[i]]?.name;
    const actor=i=>role[i]+(live?' · '+name(g.side,i):'');
    const rival=i=>receiver[i]+(live?' · '+name(g.attack,i):'');
    const select=(key,items,v,label='',start=0)=>'<select data-rule="'+key+'" aria-label="'+esc(label)+'">'+
      items.map((text,j)=>opt(j+start,text,v===j+start)).join('')+'</select>';
    const group=(key,items,v,label,start=0)=>'<label>'+label+select(key,items,v,label,start)+'</label>';
    const skill=([j,t],i)=>{
      if(j===1)return select('t'+i,receiver.slice(0,n).map((_,k)=>rival(k)),t,actor(i)+' marked player');
      if(j>=4)return select('t'+i,lane,t,actor(i)+' zone');
      const [job,who]=j?[j,t]:book.basePlans[p.call][i];
      return '<span class="sv-cover-lock">'+(job===2?'Chase QB':job===3?'Watch QB':job===1?receiver[who]:lane[who])+'</span>';
    };
    function player([j,t],i){
      const active=j||book.basePlans[p.call][i][0],tags=book.jobs.slice();
      tags[0]='Auto · '+tags[book.basePlans[p.call][i][0]];
      return '<div class="sv-cover-slot" style="--job:'+colors[active]+'"><strong title="'+esc(actor(i))+'">'+
        role[i]+(live?'<small>'+esc(name(g.side,i))+'</small>':'')+'</strong>'+
        select('j'+i,tags,j,actor(i)+' assignment')+skill([j,t],i)+'</div>';
    }
    dialog(live?'Assignments':'Build a defense',
      '<section class="sv-cover-editor'+(live?' sv-cover-live':'')+'"></section>','wide sv-cover-modal');
    const panel=modal.querySelector('.sv-cover-editor');
    // A jam prediction is private to this snap, never part of a saved shell.
    let label='',saved=-1,jamRead=g?.jamRead||0;
    function render(focus=''){
      const list=read(n);
      const timer=panel.querySelector('.sv-cover-clock');
      panel.innerHTML='<div class="sv-cover-top">'+(live?'<b class="sv-cover-clock"></b>':
        '<select data-rule="size" aria-label="Team size">'+opt(7,'7v7',n===7)+opt(4,'4v4',n===4)+'</select>')+
        select('saved',['Saved calls ('+list.length+')',...list.map(s=>s.name)],saved,'Load saved call',-1)+
        (!live&&saved>=0?'<button type="button" data-command="remove">Delete</button>':'')+
        (live?'<button type="button" data-command="lock" class="primary">Set defense</button>':'')+'</div>'+
        '<div class="sv-cover-layout"><div class="sv-cover-front">'+
        '<div class="sv-cover-map">'+diagram(p.call,n,p.jobs,p.shade,p.depth)+'</div>'+
        '<div class="sv-cover-base">'+group('shell',book.cover,p.call,'Base shell')+
        group('disguise',['No disguise',...book.cover],p.disguise??-1,'Show before snap',-1)+
        group('depth',['Shallow','Normal','Deep'],p.depth,'Depth',-1)+
        group('shade',['Top','Even','Bottom'],p.shade,'Shade',-1)+
        (live&&p.call===3?group('jamRead',['Neutral',...releases.slice(1)],jamRead,'Predict WR release'):'')+'</div>'+
        '<p>'+(live?p.call===3?'A correct read strengthens the jam. A miss gives the receiver a step. Neutral takes no risk.':'Zone defenders pick up receivers and pass them to nearby help. A disguise only changes the starting look.':'A disguise changes starting positions only. Auto follows the base shell. Choose Man to mark a receiver, or Flat, Hook and Deep for zones at 5, 10 and 15 yards.')+'</p></div>'+
        '<div class="sv-cover-grid"><div class="sv-cover-slot sv-cover-head"><span>Defender</span><span>Job</span><span>Target</span></div>'+
        p.jobs.map(player).join('')+'</div></div>'+
        '<div class="sv-cover-footer"><input type="text" autocomplete="off" maxlength="28" aria-label="Call name" placeholder="Name this call" value="'+esc(label)+'">'+
        '<button type="button" data-command="save">'+(saved<0?'Save call':'Update')+'</button>'+
        (live?'<button type="button" data-command="field">To field →</button>':'')+'</div>'+
        '<div class="sv-cover-status" aria-live="polite">'+(live?'':'Save up to 24 calls on this device. Changing the base resets assignments.')+'</div>';
      if(timer)panel.querySelector('.sv-cover-clock').replaceWith(timer);
      else if(live)tick(g);
      if(focus)panel.querySelector('[data-rule="'+focus+'"]')?.focus({preventScroll:true});
    }
    function sendPlan(){
      if(p.call!==3)jamRead=0;
      if(live)send('scheme',p.call,{disguise:p.disguise??-1,shade:p.shade,depth:p.depth,jobs:p.jobs});
    }
    // The match closes the panel as soon as the phase changes.
    panel.oninput=e=>{if(e.target.matches('input'))label=e.target.value};
    panel.onchange=e=>{
      const k=e.target.dataset.rule,v=+e.target.value;
      if(!k)return;
      if(k==='size'){
        n=v;label='';saved=-1;p={call:0,disguise:-1,shade:0,depth:0,jobs:auto(n)};
      }else if(k==='saved'){
        saved=v;
        const item=read(n)[v];
        if(item){label=item.name;p=item;sendPlan()}else label='';
      }else if(k==='shell'){
        p.call=v;p.jobs=auto(n);sendPlan();
      }else if(k==='jamRead'){
        if(live&&p.call===3&&v>=0&&v<releases.length){jamRead=v;send('jamRead',v)}
      }else if(k==='shade'||k==='depth'||k==='disguise'){
        p[k]=v;
        if(live)send(k,v);
      }else{
        const i=+k.slice(1);
        if(k[0]==='j'){
          const [last,t]=p.jobs[i];
          const target=v===1?(i>0&&i<4?i:1):v>=4?(last>=4?t:[2,0,2,4,1,2,3][i]):0;
          p.jobs[i]=[v,target];
        }else p.jobs[i][1]=v;
        if(live)send('assign',i,{job:p.jobs[i][0],target:p.jobs[i][1]});
      }
      render(k);
    };
    panel.onclick=e=>{
      const k=e.target.closest('[data-command]')?.dataset.command;
      if(!k)return;
      if(k==='field'||k==='lock'){
        modal.close();if(k==='lock')send('ready');return;
      }
      const list=read(),i=list.indexOf(list.filter(s=>s.jobs.length===n)[saved]);
      if(k==='remove'){
        if(i<0||!confirm('Remove '+list[i].name+' from this device?'))return;
        list.splice(i,1);if(!write(list))return;
        saved=-1;label='';return render();
      }
      if(i<0&&list.length>=limit)return toast('Remove a saved call to make room.');
      const entry={name:label.trim()||book.cover[p.call]+' '+(list.length+1),call:p.call,disguise:p.disguise??-1,depth:p.depth,shade:p.shade,jobs:p.jobs};
      if(!check(entry))return toast('Check your assignments and try again.');
      if(i<0)list.push(entry);else list[i]=entry;
      if(!write(list))return;
      label=entry.name;saved=list.filter(s=>s.jobs.length===n).indexOf(entry);
      render();panel.querySelector('.sv-cover-status').textContent='Saved '+label+' on this device.';
    };
    render();
  }
  return {diagram,title,field,training,describe,open,library:()=>open(),tick,close,read,releases};
})();
