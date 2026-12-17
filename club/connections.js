'use strict';
// Use the match's own assignment and state for live play. In the locker the
// seven are still in inventory order, so preview the same sort as arrange().
const SevensConnections=(()=>{
  const labels={charging:'Building',ready:'Ready',active:'Active',spent:'Used',linked:'Linked'};
  function starters(cards){
    const sorted=cards.filter(Boolean).slice();
    if(!sorted.length)return [];
    const score=c=>(c.role==='QB'?1000:0)+c.skill;
    const qb=sorted.reduce((a,b)=>score(b)>score(a)?b:a);
    sorted.splice(sorted.indexOf(qb),1);
    sorted.sort((a,b)=>(a.role==='OL')-(b.role==='OL')||b.speed-a.speed);
    return [qb,...sorted];
  }
  function links(cards){
    const names=starters(cards).map(c=>c.name.trim().toLowerCase());
    const rows=[];
    for(const [id,p] of Object.entries(L.playbook.pairs||{})){
      const slots=p.aliases.map((aliases,j)=>p.slots[j].find(i=>aliases.includes(names[i])));
      if(slots.every(i=>i!=null))rows.push({id,a:slots[0],b:slots[1],state:'linked'});
    }
    return rows;
  }
  function guide({cards,progress,onlyLinked=false,button}={}){
    const rules=L.playbook.pairs||{},linked=progress||links(cards||[]);
    const ids=onlyLinked?linked.map(p=>p.id):Object.keys(rules);
    const list=ids.filter(id=>rules[id]).map(id=>{
      const rule=rules[id],row=linked.find(link=>link.id===id);
      const trial=button&&L.showcase?.find(entry=>entry.id==='pair-'+id);
      return `<article class="sv-connection" style="--link-color:${esc(rule.color)}">
        <div><strong>${esc(rule.name)}</strong>${row?`<b data-state="${row.state}">${labels[row.state]}</b>`:''}</div>
        <small>${esc(rule.players.join('  +  '))}</small><p>${esc(rule.description)}</p>
        ${trial?button('showcase','Try this duo  ›','set/'+trial.id,'sv-duo-try'):''}</article>`;
    });
    if(!list.length)return '';
    const box=`<div class="sv-connections">${list.join('')}</div>`;
    if(onlyLinked)return '<h3>Signature combos</h3>'+box;
    return `<details class="sv-duos"><summary>Signature combos${cards?' · '+linked.length+' linked':''}</summary>
      <p>Each combo fires once per game on a standard play. Use any edition in the right spot. Put CSN, Dong, Icczz and Seen in receiving slots for their combos. Fly and Mesh use the original routes.</p>${box}</details>`;
  }
  function cues(g){
    const book=L.playbook.pairs||{};
    const live=(g.pairFx||[]).filter(e=>book[e.id]);
    const ready=(g.pairs||[]).filter(p=>p.state==='ready'&&book[p.id]&&g.attack===g.side);
    const hints={thunder:'Target CSN',hexxed:'Call Fly',chip:'Call Mesh',dna:'Next snap'};
    return {active:live.map(e=>book[e.id].name),color:book[live[0]?.id]?.color,
      ready:ready.map(p=>book[p.id].name+' · '+hints[p.id])};
  }
  const tau=Math.PI*2;
  function ring(c,x,y,r,col,weight){
    c.beginPath();c.ellipse(x,y,r,r*.34,0,0,tau);
    c.strokeStyle=col;c.lineWidth=weight;c.stroke();
  }
  // Echoes go behind the athlete. Preserve a faint silhouette on the
  // opponent's screen so a human-controlled defender still has a read.
  function linkFX(c,fx,u,x,y,h,frame,pose,held,left,draw,quiet){
    const {id,age,a,b,mark}=fx,rule=L.playbook.pairs?.[id];
    if(!rule)return 1;
    const k=h/100,t=quiet?0:age,dir=left?1:-1;
    let alpha=1;
    c.save();c.translate(x,y);c.scale(k,k);
    ring(c,0,0,46,rule.color,3);
    if(id==='hexxed'&&fx.slot===b){
      if(!quiet){
        const shimmer=Math.sin(Math.min(1,Math.max(0,(age-.56)/.63))*Math.PI);
        for(let j=1;j<=2;j++){
          c.globalAlpha=.23*shimmer/j;
          draw(c,u,dir*(j*28+shimmer*15),-9*j,100,frame-j,pose,held,left);
        }
        alpha=1-shimmer*.75;
        c.globalAlpha=1;
        for(let j=0;j<8;j++){
          c.fillStyle=j%2?rule.color:'#fff';
          c.fillRect(dir*(12+(t*130+j*17)%64),-14-j*10,16,2);
        }
      }
    }else if(id==='dna'){
      // Two crossing strands of gold and violet travel with both partners.
      for(let j=0;j<2;j++){
        c.beginPath();
        for(let n=0;n<=20;n++){
          const px=dir*n*3,py=-38+16*Math.sin(t*9+n*.37+j*Math.PI);
          if(n)c.lineTo(px,py);else c.moveTo(px,py);
        }
        c.lineWidth=4;c.strokeStyle=j?rule.color:'#c185ff';c.stroke();
      }
    }else if(id==='chip'&&fx.slot===a&&mark!=null&&fx.hitAge<.4){
      c.strokeStyle=rule.color;c.lineWidth=5;
      c.beginPath();c.moveTo(25,-73);c.lineTo(39,-51);c.lineTo(25,-30);c.stroke();
      if(!quiet)for(let i=0;i<6;i++){
        const a=(i-2.5)*.62,r=12+(i*19+t*100)%27;
        c.fillStyle=i%2?rule.color:'#fff';c.fillRect(35+Math.cos(a)*r,-50+Math.sin(a)*r,6,4);
      }
    }else if(id==='thunder'){
      for(let j=0;j<2;j++){
        c.beginPath();c.moveTo(-29+j*61,-9);
        for(let i=1;i<=9;i++)c.lineTo(-29+j*61+Math.sin(t*15+i*3.6+j)*9,-10-i*9);
        c.lineWidth=7;c.strokeStyle='#1979ff70';c.stroke();
        c.lineWidth=2;c.strokeStyle='#ceffff';c.stroke();
      }
    }
    c.restore();
    return alpha;
  }
  function duel(c,g,X,Y,unit,badge,W,H,text,quiet){
    const d=g.duel;
    if(!d?.result||!d.point||d.age>=.69)return;
    const special=['Swatted','Ripped back','Won in traffic'].includes(d.result);
    if(!special&&!d.collision&&!d.jump)return;
    const [x,y]=d.point,px=X(x),py=Y(y)-unit*.82;
    const f=quiet?.38:Math.min(1,d.age/.69);
    const color=d.result==='Swatted'||d.result==='Picked'?'#ffbb8e':'#99fff0';
    c.save();c.globalAlpha=Math.min(1,(1-f)*4);
    if(!quiet){
      c.save();c.translate(px,py);
      for(let j=0;j<12;j++){
        c.rotate(tau/12);
        c.fillStyle=j%2?color:'#fffbdb';
        c.fillRect(0,unit*(.18+f*.85),unit*.042,unit*(1-f)*(j%2?.18:.31));
      }
      c.restore();
      // A knockdown is a loose, tumbling pass. Its shadow falls with it.
      if(d.result==='Swatted'){
        c.save();c.translate(px+unit*f*.93,py+unit*(.73*f*f-.29*Math.sin(f*Math.PI)));
        c.rotate(12*f);ball(c,unit);c.restore();
      }
    }
    const label=special?d.result:d.jump==='won'?'WR wins the jump':d.jump==='lost'?'DB wins the jump':d.jump==='even'?'Even jump':d.result;
    text(label.toUpperCase(),Math.max(110,Math.min(px,W-110)),Math.max(18,Math.min(py-unit*(1.16+.28*f),H-21)),badge*.94,color,true);
    c.restore();
  }
  function ball(c,h){
    c.scale(h/100,h/100);c.beginPath();c.ellipse(0,0,16,9,0,0,tau);
    c.fillStyle='#8f3e23';c.strokeStyle='#210e18';c.lineWidth=2;c.fill();c.stroke();
    c.fillStyle='#fff';c.fillRect(-6,-4,12,2);
  }
  return {links,guide,cues,linkFX,duel};
})();
