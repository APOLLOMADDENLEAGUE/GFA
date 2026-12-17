'use strict';
// Club cosmetics are public match data. Replay storage belongs to this browser only.
const SevensIdentity=(()=>{
  const quiet=()=>typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp=t=>Math.max(0,Math.min(1,t)),tau=2*Math.PI;
  const prices={classic:0,hurdle:0,orbit:125,slide:150,impact:175};
  const labels={classic:'Player default',hurdle:'Air time',orbit:'Orbit',slide:'Victory slide',impact:'Aftershock'};
  const events={TD:'Touchdown',SACK:'Sack',PICK:'Interception'};
  const colors=v=>/^#[\da-f]{6}$/i.test(v)?v:'#1261b4';
  const active=s=>s.identity&&s.identity.name?s.identity:null;
  const dress=(u,d,away)=>!d||u.skin?u:{...u,kit:away?'#f0f7ff':d.color,band:away?d.color:d.trim,
    pants:away?d.color:d.pants,accent:d.color};
  function text(c,value,x,y,h,w,fill='#fff'){
    c.save();c.textAlign='center';c.textBaseline='middle';
    c.font='italic 900 '+h+'px "Barlow Condensed", sans-serif';
    c.lineWidth=h*.11;c.lineJoin='round';c.strokeStyle='#050d24';c.strokeText(value,x,y,w);
    c.fillStyle=fill;c.fillText(value,x,y,w);c.restore();
  }
  const emblems=new Map(),sources=new WeakMap();
  function crest(d){
    const key=[d.crest,d.initials,d.color,d.trim].join(',');
    if(emblems.has(key))return emblems.get(key);
    const tile=document.createElement('canvas');tile.width=tile.height=200;
    const c=tile.getContext('2d');
    const shapes={
      shield:[100,12,181,38,174,114,158,148,100,187,42,148,26,114,19,38],
      bolt:[75,14,171,14,132,73,187,73,55,189,73,126,13,126],
      wings:[12,47,65,58,100,23,135,58,188,47,171,85,149,91,163,103,100,176,37,103,51,91,29,85],
      star:[100,10,128,66,189,76,144,118,155,180,100,151,45,180,56,118,11,76,72,66]
    };
    const path=shapes[d.crest]||shapes.shield;
    c.beginPath();for(let i=0;i<path.length;i+=2)c.lineTo(path[i],path[i+1]);c.closePath();
    c.lineJoin='round';c.strokeStyle='#061126';c.lineWidth=19;c.stroke();
    c.lineWidth=11;c.strokeStyle=d.trim;c.stroke();
    const ink=c.createLinearGradient(24,3,74,185);
    ink.addColorStop(0,d.color);ink.addColorStop(.57,d.color);ink.addColorStop(1,'#041125');
    c.fillStyle=ink;c.fill();c.save();c.clip();c.rotate(-.32);c.fillStyle='#ffffff22';
    c.fillRect(-80,10,300,36);c.fillRect(-80,53,300,8);c.restore();
    text(c,d.initials,99,101,78,154);
    if(emblems.size>=24)emblems.delete(emblems.keys().next().value);
    emblems.set(key,tile);return tile;
  }
  function badge(d){
    const canvas=crest(d);
    if(!sources.has(canvas))sources.set(canvas,canvas.toDataURL());
    return '<img class="logo" alt="" src="'+sources.get(canvas)+'">';
  }
  function scoreboard(root,sides){
    sides.forEach((side,i)=>{
      const row=root.querySelector('.sv-score[data-side="'+i+'"]'),d=active(side);
      if(!row||!d)return;
      row.style.setProperty('--club',d.color);
      const who=row.querySelector('span:not(.logo)');
      if(who){who.title=(who.textContent==='YOU'?'You · ':'')+side.name;who.textContent=d.name}
      const old=row.querySelector('.logo');
      if(old)old.outerHTML=badge(d);
    });
  }
  function pattern(c,d,x,y,w,h){
    c.save();c.beginPath();c.rect(x,y,w,h);c.clip();
    c.globalAlpha*=.26;c.fillStyle=d.trim;
    const step=w/4;
    if(d.pattern==='checker'&&step>0){
      for(let j=0;j<h/step;j++)for(let i=j%2;i<4;i+=2)c.fillRect(x+i*step,y+j*step,step,step);
    }else if(d.pattern==='chevron'&&step>0){
      c.lineWidth=step*.86;c.strokeStyle=d.trim;
      for(let j=-1;j<h/step;j+=2){
        const yy=y+j*step;
        c.beginPath();c.moveTo(x,yy);c.lineTo(x+w/2,yy+step);c.lineTo(x+w,yy);c.stroke();
      }
    }else if(d.pattern==='stripe'&&step>0){
      c.lineWidth=step;c.strokeStyle=d.trim;
      for(let j=-2;j<h/step;j+=2){
        c.beginPath();c.moveTo(x,y+j*step);c.lineTo(x+w,y+(j+1.6)*step);c.stroke();
      }
    }
    c.restore();
  }
  function spark(c,x,y,r,color,n=14){
    c.save();c.translate(x,y);c.fillStyle=color;
    for(let i=0;i<n;i++){
      c.rotate(tau/n);const l=r*(.76+.18*(i%3));
      c.fillRect(-r*.018,l,r*.036,r*(i%2?.14:.28));
    }
    c.restore();
  }
  // One animation cycle in seconds. These poses use the same player rig as the field.
  function celebrate(c,u,move,event,x,y,h,seconds,still=false){
    const hasBall=event!=='SACK',p=still?.39:seconds%1.65/1.65;
    const angle=p*tau,beat=Math.sin(p*Math.PI);
    c.save();c.translate(x,y);
    if(move==='orbit'){
      c.save();c.rotate(-.35);
      c.strokeStyle='#6bfceaa8';c.lineWidth=h*.018;
      c.beginPath();c.ellipse(h*.12,-h*.53,h*.69,h*.17,0,angle-2.9,angle);c.stroke();
      const xx=h*(.12+.69*Math.cos(angle)),yy=h*(-.53+.17*Math.sin(angle));
      if(hasBall){c.translate(xx,yy);c.rotate(angle*3);c.scale(h/81,h/81);Stadium.football(c,0,0)}
      else spark(c,xx,yy,.09*h,'#ffdc69',8);
      c.restore();
      Stadium.drawPlayer(c,u,0,-beat*.08*h,h,7*p,'spin',false);
    }else if(move==='slide'){
      const q=1-Math.pow(1-clamp(p*1.9),3),xx=h*(q-.5)*.66;
      c.fillStyle='#ebffffbe';for(let j=0;j<9;j++)c.fillRect(xx-h*(.24+.55*((j*.32+p*1.3)%1)),-j*h*.011,h*.13,h*.012);
      c.translate(xx,0);c.rotate(-q*.37);c.scale(1,1-.18*q);
      Stadium.drawPlayer(c,u,0,0,h,p*12,q>.86?'juke':'run',hasBall);
    }else if(move==='impact'){
      const fall=clamp(p/.4),pulse=clamp((p-.4)*2);
      if(p>.4){
        c.save();c.globalAlpha*=1-pulse;
        c.lineWidth=h*.045;c.strokeStyle='#ffda60';c.beginPath();
        c.ellipse(0,0,h*(.23+pulse*.7),h*(.04+pulse*.13),0,0,tau);c.stroke();
        spark(c,0,-h*.36,h*(.35+pulse*.43),'#ffcf64');c.restore();
      }
      c.scale(1,1-.19*Math.sin(Math.PI*clamp((p-.38)*6)));
      Stadium.drawPlayer(c,u,0,-h*.29*Math.sin(fall*Math.PI),h,p*10,fall<1?'sky':'block',hasBall);
    }else{
      const rise=Math.sin(clamp(p*1.45)*Math.PI);
      c.translate(0,-rise*.24*h);c.rotate(-.22*rise);
      Stadium.drawPlayer(c,u,0,0,h,p*10,rise>.15?'sky':'celebrate',hasBall);
    }
    c.restore();
  }
  function studio(){
    if(!me)return signIn();
    const t=team(me.kit),name=t.name.slice(0,18);
    const d=S.identity||{name,zone:name,initials:name.replace(/[^a-z0-9]/gi,'').slice(0,3).toUpperCase()||'GFA',
      crest:'shield',pattern:'stripe',color:colors(t.color),trim:colors(t.trim||'#ffffff'),pants:'#e8f2fe',
      moves:{TD:'classic',PICK:'classic',SACK:'classic'}};
    const price=k=>me.items.includes('celebration:'+k)?0:prices[k];
    const input=(id,title,max=18,type='text')=>'<label>'+title+'<input required name="'+id+'" type="'+type+'" maxlength="'+max+'" value="'+esc(d[id])+'"></label>';
    const select=(id,title,items,selected=d[id])=>'<label>'+title+'<select name="'+id+'">'+Object.entries(items).map(([k,v])=>opt(k,v,selected===k)).join('')+'</select></label>';
    const list=Object.fromEntries(Object.entries(labels).map(([k,v])=>[k,v+(price(k)?' · '+price(k)+' G':'')]));
    dialog('Team studio','<form class="id-studio"><section><canvas width="700" height="626" aria-label="Home and away uniform preview"></canvas>'+
      '<p class="id-help">Home and away uniforms apply to standard players. Special editions and neon modes keep their own colors.</p></section>'+
      '<section><div class="id-pair">'+input('name','Team name')+input('initials','Initials',3)+
      input('zone','End zone')+select('crest','Crest',{shield:'Shield',bolt:'Bolt',wings:'Wings',star:'Star'})+'</div>'+
      '<div class="id-trio">'+['color','trim','pants'].map((id,i)=>input(id,['Jersey','Trim','Pants'][i],7,'color')).join('')+'</div>'+
      select('pattern','Field pattern',{stripe:'Diagonal stripes',checker:'Checkerboard',chevron:'Chevrons',solid:'Solid'})+
      '<h3>Celebrations</h3><p class="id-help">Unlock each move once and use it for any play. Prices are in GFA coins.</p>'+
      '<div class="id-moves">'+Object.entries(events).map(([k,v])=>select(k,v,list,d.moves[k])).join('')+'</div>'+
      '<div class="id-actions">'+coins(me.balance)+'<button type="submit" class="primary"></button>'+
      (S.identity?'<button type="button" class="id-reset">Reset team</button>':'')+'</div></section></form>','wide');
    const form=modal.querySelector('.id-studio'),canvas=form.querySelector('canvas'),c=canvas.getContext('2d');
    const submit=form.querySelector('[type=submit]'),reset=form.querySelector('.id-reset');
    const sample=me.lineup?.length?L.cards[asset(me.lineup[0])?.card]:null;
    const base=Stadium.uniform(me.kit,false,{},sample?.num||7,90,null,sample);
    let event='TD',design,cost,start=performance.now(),last=0;
    const still=quiet();
    function draw(now){
      if(!form.isConnected||!modal.open)return;
      const {color,zone,name,trim,moves}=design,move=moves[event],elapsed=(now-start)/1000;
      const sky=c.createLinearGradient(0,0,0,630);
      sky.addColorStop(0,'#0f1b37');sky.addColorStop(.67,color);sky.addColorStop(1,'#06112a');
      c.fillStyle=sky;c.fillRect(0,0,700,630);
      c.fillStyle='#040a2250';c.fillRect(0,0,700,630);
      c.fillStyle=trim;c.fillRect(0,0,700,7);
      c.drawImage(crest(design),275,19,150,150);
      text(c,name.toUpperCase(),350,197,55,608);
      for(const i of [0,1]){
        const x=i?515:185;
        const u=dress(base,design,i);
        c.fillStyle='#06152795';c.beginPath();c.ellipse(x,482,111,12,0,0,tau);c.fill();
        if(i||move==='classic')Stadium.drawPlayer(c,u,x,482,211,still?0:elapsed*6,i?'ready':event==='SACK'?'block':'celebrate',!i&&event!=='SACK',!!i);
        else celebrate(c,u,move,event,x,482,203,elapsed,still);
        text(c,i?'AWAY':'HOME',x,525,29,220);
      }
      c.fillStyle=color;c.fillRect(0,552,700,78);
      c.save();c.translate(0,630);c.rotate(-Math.PI/2);pattern(c,design,0,0,78,700);c.restore();
      text(c,zone.toUpperCase(),350,591,50,614);
    }
    function update(e){
      const data=new FormData(form);
      if(e?.target?.name in events){event=e.target.name;start=performance.now()}
      design=Object.fromEntries(Object.keys(d).filter(k=>k!=='moves').map(k=>[k,data.get(k)]));
      design.initials=design.initials.toUpperCase();
      design.moves=Object.fromEntries(Object.keys(events).map(k=>[k,data.get(k)]));
      cost=[...new Set(Object.values(design.moves))].reduce((n,k)=>n+price(k),0);
      submit.textContent=cost?'Unlock & save · '+cost+' G':'Save team';
      submit.disabled=cost>me.balance;
      draw(performance.now());
    }
    form.oninput=update;
    form.onchange=update;
    form.onfocusin=e=>{if(e.target?.name in events)update(e)};
    form.onsubmit=async e=>{
      e.preventDefault();e.stopPropagation();update();
      try{await action('identity',{design,confirmCost:cost});toast('Team saved for your next game.')}
      catch(err){toast(err.message)}
    };
    if(reset)reset.onclick=async()=>{
      if(!confirm('Restore the original team? Unlocked celebrations stay in your collection.'))return;
      try{await action('identity',{reset:true});toast('Original team restored.')}catch(err){toast(err.message)}
    };
    update();
    if(!still)requestAnimationFrame(function tick(now){
      if(!form.isConnected||!modal.open)return;
      if(now-last>=40){draw(now);last=now}
      requestAnimationFrame(tick);
    });
    else if(typeof SevensPlayers!=='undefined')SevensPlayers.ready(base,()=>draw(performance.now()));
  }

  // Animate only cards the server has already awarded. No extra roll or write.
  function reveal(cards){
    if(!modal.open||quiet()||!Array.isArray(cards))return;
    const best=cards.map(key=>L.cards[key]).filter(Boolean).sort((a,b)=>b.ovr-a.ovr)[0];
    if(!best)return;
    const walk=best.ovr>=95,elite=best.ovr>=99;
    const u=Stadium.uniform(best.team,false,{},best.num,best.ovr,best.foil,best);
    const panel=document.createElement('section');
    panel.className='id-arrival';
    panel.innerHTML='<canvas width="960" height="560" aria-hidden="true"></canvas><button type="button">Skip</button>';
    const canvas=panel.querySelector('canvas'),c=canvas.getContext('2d');
    if(!c)return;
    const tint=elite?'#ffdf6d':walk?'#5fffe9':'#9ac3ff',tone=colors(team(best.team).color);
    const length=walk?3200:1100;
    let start=performance.now(),prev=0;
    modal.firstElementChild.after(panel);
    modal.classList.add('id-award');
    const done=()=>panel.remove();
    panel.querySelector('button').onclick=done;
    function draw(now){
      if(!panel.isConnected||!modal.open)return done();
      if(now-start>length)return done();
      requestAnimationFrame(draw);
      if(now-prev<24)return;
      prev=now;
      const p=clamp((now-start)/length),q=clamp((p-.13)*1.8),rise=1-Math.pow(1-q,2);
      const bloom=c.createRadialGradient(480,246,0,480,246,598);
      bloom.addColorStop(0,tint);bloom.addColorStop(.31,tone);bloom.addColorStop(1,'#03081b');
      c.fillStyle=bloom;c.fillRect(0,0,960,560);
      c.save();c.translate(480,266);c.fillStyle=tint+'32';
      for(let i=0;i<12;i++){
        c.rotate(tau/12);
        c.beginPath();c.moveTo(0,0);c.lineTo(-64,610);c.lineTo(26,610);c.closePath();c.fill();
      }
      c.restore();
      c.fillStyle='#071021d8';c.beginPath();c.moveTo(0,560);c.lineTo(344,276);c.lineTo(616,276);c.lineTo(960,560);c.fill();
      for(let j=0;j<8;j++){
        const z=((j/8+p*.58)%1)**2,b=131+z*552,h=122+z*382;
        c.strokeStyle=tint+'91';c.lineWidth=2+z*8;
        c.strokeRect(480-b,276-h,b*2,h+z*244);
      }
      c.save();c.translate(480,270);spark(c,0,0,68+210*rise,tint,24);c.restore();
      if(walk){
        const side=clamp((p-.38)*5);
        c.save();c.globalAlpha=side;
        text(c,best.ovr,174,216,175,257,tint);text(c,'OVR',174,320,50,218);
        text(c,best.pos||best.role,793,260,92,220);c.restore();
        c.fillStyle='#0a1326dd';c.beginPath();c.ellipse(480,286+148*rise,154*rise,16,0,0,tau);c.fill();
        Stadium.drawPlayer(c,u,480,285+148*rise,49+311*rise,(now-start)/104,q<1?'run':'celebrate',true);
        if(p>.57)text(c,best.name,480,495,79,694);
        text(c,elite?'GFA  /  ELITE WALKOUT':'GFA  /  WALKOUT',480,40,32,460,tint);
      }else{
        c.save();c.translate(480,258);c.scale(.48+.6*rise,.48+.6*rise);
        text(c,'GFA',0,-75,95,370);text(c,'SEVENS',0,34,124,642,tint);c.restore();
        text(c,'PACK OPENED',480,427,41,570);
      }
      c.fillStyle=tint;
      for(let j=0;j<63;j++)c.fillRect((j*149+Math.sin(p*7+j)*27)%960,(j*112+p*742)%560,4+j%4,3+j%11);
      c.fillRect(0,555,960*p,5);
    }
    requestAnimationFrame(draw);
  }

  // Keep small metadata separate from frame data. Listing a season of games
  // should never deserialize a season of full match snapshots on a phone.
  const owner=()=>String(me?.id??'guest');
  function library(mode,operation){
    return new Promise((resolve,reject)=>{
      const request=indexedDB.open('gfa-sevens-replays',1);
      request.onupgradeneeded=()=>{
        request.result.createObjectStore('index').createIndex('account','owner');
        request.result.createObjectStore('games');
      };
      request.onerror=()=>reject(request.error);
      request.onsuccess=()=>{
        const db=request.result;
        const tx=db.transaction(['index','games'],mode);
        db.close();
        tx.onabort=()=>reject(tx.error);
        try{
          const result=operation(tx.objectStore('index'),tx.objectStore('games'));
          tx.oncomplete=()=>resolve(result?.result);
        }catch(err){tx.abort();reject(err)}
      };
    });
  }
  const matchup=sides=>sides.map(s=>s.identity?.name||team(s.team).name).join(' vs ');
  function archive(host,list,sides){
    if(!list.length)return;
    const button=document.createElement('button'),account=owner();
    const bar=document.createElement('div');bar.className='sv-share-film';
    button.type='button';button.textContent='Save to My replays';
    const msg=document.createElement('span');msg.setAttribute('role','status');
    msg.textContent='On this browser';bar.append(button,msg);host.append(bar);
    button.onclick=async()=>{
      button.disabled=true;
      try{
        const id=account+'-'+crypto.randomUUID();
        const meta={id,owner:account,date:Date.now(),title:matchup(sides),count:list.length};
        const teams=sides.map(({name,team,cards,gear,away,identity,neon})=>({name,team,cards,gear,away,identity,neon}));
        await library('readwrite',(index,games)=>{
          index.put(meta,id);games.put({sides:teams,list},id);
        });
        button.textContent='Saved';msg.textContent='Open My replays from the Club.';
      }catch{
        button.disabled=false;
        msg.textContent='Could not save. Check browser storage or make a video below.';
      }
    };
  }
  async function films(){
    const account=owner();
    dialog('My replays','<div class="id-films"><p>Loading saved games…</p></div>','wide');
    const root=modal.querySelector('.id-films');
    try{
      const records=await library('readonly',index=>index.index('account').getAll(account));
      if(!root.isConnected||!modal.open||owner()!==account)return;
      root.innerHTML='<p>Saved on this browser. Clearing site data removes these games.</p>';
      if(!records.length)root.innerHTML+='<h3>No saved games</h3><p>Finish a game and tap “Save to My replays” below the highlights.</p>';
      for(const item of records.sort((a,b)=>b.date-a.date)){
        const row=document.createElement('div');
        row.innerHTML='<span><strong>'+esc(item.title)+'</strong><small>'+new Date(item.date).toLocaleString()+
          ' · '+item.count+(item.count===1?' play':' plays')+'</small></span><button type="button" class="primary">Watch</button><button type="button">Delete</button>';
        const [watch,remove]=row.querySelectorAll('button');root.append(row);
        remove.onclick=async()=>{
          if(!confirm('Delete this saved game from this browser?'))return;
          try{
            await library('readwrite',(index,games)=>{index.delete(item.id);games.delete(item.id)});
            if(root.isConnected&&modal.open)films();
          }catch{toast('Could not remove the replay.')}
        };
        watch.onclick=async()=>{
          try{
            const game=await library('readonly',(_,games)=>games.get(item.id));
            if(!root.isConnected||!modal.open||owner()!==account)return;
            watchSaved(game.sides,game.list);
          }catch{toast('This replay is unavailable.')}
        };
      }
    }catch{root.innerHTML='<p>Browser storage is unavailable. You can still watch replays at the end of a game.</p>'}
  }
  function watchSaved(sides,list){
    const kits=sides.map((s,i)=>s.cards.map((key,j)=>{
      const p=L.cards[key],away=i?!sides[0].away:!!s.away;
      const u=Stadium.uniform(s.team,away,s.gear[j],p.num,p.ovr,p.foil,p);
      return s.neon?SevensModes.kit(u,s.neon):dress(u,s.identity,away);
    }));
    dialog(matchup(sides),'<section class="id-watch"><canvas aria-label="Saved play"></canvas>'+
      '<input type="range" aria-label="Replay position" min="0" step="1" value="0">'+
      '<div><button type="button">All games</button><button type="button" class="primary">Play</button>'+
      '<select aria-label="Choose a play">'+list.map((clip,i)=>opt(i,(i+1)+' · '+clip.label)).join('')+
      '</select></div><section class="id-export"></section></section>','wide');
    const box=modal.querySelector('.id-watch'),canvas=box.querySelector('canvas'),seek=box.querySelector('input');
    const choose=box.querySelector('select'),[back,play]=box.querySelectorAll('button');
    let engine,cursor=0,last=0,step=-1,playing=!quiet(),frames;
    function sync(){play.textContent=playing?'Pause':'Play'}
    function select(){
      frames=list[+choose.value].frames;cursor=0;step=-1;last=0;seek.max=frames.length-1;
      engine=Stadium.field(canvas,sides);
      const host=box.querySelector('.id-export');host.replaceChildren();
      SevensSpotlight.exportReel(host,[list[+choose.value]],sides,kits,false);
      if(list.length>1)SevensSpotlight.exportReel(host,list,sides,kits,false);
      sync();
    }
    select();back.onclick=films;choose.onchange=()=>{playing=true;select()};
    play.onclick=()=>{playing=!playing;if(playing&&cursor>=+seek.max)cursor=0;sync()};
    seek.oninput=()=>{playing=false;cursor=+seek.value;sync()};
    requestAnimationFrame(function replay(now){
      if(!box.isConnected||!modal.open)return;
      if(playing&&last)cursor+=Math.min(100,now-last)/50;
      last=now;
      if(cursor>=frames.length+14&&playing){playing=false;sync()}
      const n=Math.min(Math.floor(cursor),frames.length-1);
      if(step!==n){engine.update(frames[n]);engine.stamp(now);step=n;seek.value=n}
      engine.paint(now);
      requestAnimationFrame(replay);
    });
  }
  return {studio,films,archive,reveal,scoreboard,crest,badge,pattern,dress,celebrate};
})();
