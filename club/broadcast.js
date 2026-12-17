'use strict';
// Each clock, roster index, toss result and halftime vote comes from the match.
function sevensBroadcast(panel,sides,B,volume,audioContext){
  const name=i=>esc(sides[i].identity?.name||sides[i].name),face=v=>v==='heads'?'Heads':'Tails';
  const badge=i=>sides[i].identity&&typeof SevensIdentity!=='undefined'?
    SevensIdentity.badge(sides[i].identity):logo(sides[i].team);
  const color=i=>sides[i].identity?.color||team(sides[i].team).color;
  const venue=window.SevensVenues?.current()||'classic',info=window.SevensVenues?.info();
  if(info)panel.style.setProperty('--location','url("'+info.src+'")');
  const hosts=['Marrero','Aidan'],pictures=hosts.map(person=>'art/venues/'+person.toLowerCase()+'.webp?v=1');
  let fieldArt,portraits,preloaded=false;
  function masthead(title){
    return `<header><small>GFA <em>SEVENS</em></small><strong>${title}</strong>
      <span class="sv-air"><span>${esc(info?.name||'')}</span><time></time></span></header>`;
  }
  const outfits=sides.map((s,i)=>s.cards.map((k,j)=>{
    const p=L.cards[k];
    const u=Stadium.uniform(s.team,i?!sides[0].away:!!s.away,s.gear[j],p.num||[7,11,88,81,72,55,74][j],p.ovr,p.foil,p);
    return s.neon?SevensModes.kit(u,s.neon):s.identity&&typeof SevensIdentity!=='undefined'?
      SevensIdentity.dress(u,s.identity,i?!sides[0].away:!!s.away):u;
  }));
  const spotlight=SevensSpotlight.create(sides,outfits,volume,audioContext);
  const guest=g=>g.party&&!g.party.captain;
  let stage='',state='',passive,canvas,halftime,started,midfieldAt,reduce=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const label=(side,g)=>side===g.side&&!g.party?.watch?'You':name(side);
  function lineup(g,i){
    const cards=g.show.captains[i].map(j=>{
      const p=L.cards[sides[i].cards[j]];
      const copy=esc(p.name),edition=esc(p.edition||team(p.team).name);
      return `<div class="sv-top-player" title="${copy} · ${edition}">
        <div><b>${p.ovr} <small>${esc(p.pos)}</small></b><canvas width="152" height="152" aria-hidden="true"></canvas></div>
        <strong>${copy}</strong><span>${edition}</span></div>`;
    });
    return `<section style="--stripe:${color(i)}"><header>${badge(i)}<span>${name(i)}</span>${i===g.side&&!g.party?.watch?'<small>YOU</small>':''}</header>
      <div class="sv-top-three">${cards.join('')}</div></section>`;
  }
  function ceremony(g){
    const el=panel.querySelector('.sv-toss'),s=g.show;
    let title='',copy='',actions='';
    if(stage==='midfield'){
      title='Meet at midfield';
      copy=spotlight.rival?'Rivalry • '+esc(spotlight.rival.title):'Top three starters from each side';
    }else if(stage==='call'){
      title='Coin toss';
      copy=g.side===1?'Call it in the air':'Waiting for '+name(1)+' to call';
      if(g.side===1)actions=B('heads','Heads','','sv-main')+B('tails','Tails');
    }else if(stage==='flip'){
      title=face(s.call)+' called';
      copy='Coin in the air';
    }else if(stage==='choose'){
      title=face(s.coin)+' · '+label(s.winner,g)+' won';
      copy=g.side===s.winner?'Choose the opening possession':'Waiting for '+name(s.winner);
      if(g.side===s.winner)actions=B('receive','Receive','','sv-main')+B('kickfirst','Kick');
    }else{
      title=label(s.receiver,g)+(g.side===s.receiver&&!g.party?.watch?' receive':' receives');
      copy=label(1-s.receiver,g)+(g.side===1-s.receiver&&!g.party?.watch?' get':' gets')+' the second half';
    }
    if(guest(g)){
      actions='';
      if(stage==='call')copy='Waiting for '+name(1)+' to call';
      if(stage==='choose')copy='Waiting for '+name(s.winner)+' to choose';
    }
    el.innerHTML=`<div class="sv-call"><strong>${title}</strong><span>${copy}</span></div><div class="sv-buttons">${actions}</div>`;
    const coin=panel.querySelector('.sv-coin');
    coin.className='sv-coin '+(stage==='flip'?'spin':s.coin||'rest');
    coin.style.animationDelay=stage==='flip'?(-g.t)+'s':'';
  }
  // Paint the fifty once per aspect ratio. Leave a lane for the coin
  // between the two captains on the narrowest portrait screens.
  function midfield(w,h){
    const tile=document.createElement('canvas');
    tile.width=w;tile.height=h;
    const c=tile.getContext('2d'),mid=w/2;
    const mark=info?.ink||'#e3ffdc',source=info&&window.SevensVenues.surface(info);
    const scale=Math.max(2,Math.ceil(w/(source?.width||w))),yards=(source?.width||1440)*scale/24;
    if(source){
      const span=source.width*scale;
      c.imageSmoothingEnabled=false;
      c.drawImage(source,mid-span/2,0,span,h);
    }else{
      c.fillStyle='#107252';c.fillRect(0,0,w,h);
    }
    for(let x=mid-yards*Math.ceil(mid/yards);x<w;x+=yards){
      c.fillStyle=mark+'4d';c.fillRect(x-2,0,4,h);
      for(let j=0;j<5;j++)for(const y of [21,h-38])c.fillRect(x+j*yards/5,y,3,17);
    }
    const glow=c.createRadialGradient(mid,h/2,96,mid,h/2,Math.max(mid,380));
    glow.addColorStop(0,mark+'0c');glow.addColorStop(1,'#030d3066');c.fillStyle=glow;c.fillRect(0,0,w,h);
    c.fillStyle=mark+'bc';c.fillRect(mid-3,0,6,h);
    c.strokeStyle=mark+'87';c.lineWidth=4;
    for(const r of [86,98]){c.beginPath();c.arc(mid,h/2,r,0,7);c.stroke()}
    if(mid>410){
      c.font='italic 900 78px "Barlow Condensed",sans-serif';c.textAlign='center';c.textBaseline='middle';
      c.fillStyle=mark+'99';
      for(const sign of [-1,1])c.fillText('50',mid+sign*(mid+268)/2,h/2);
    }
    return tile;
  }
  function field(g,now){
    const c=canvas.getContext('2d'),h=canvas.height;
    const w=Math.round(h*canvas.clientWidth/Math.max(1,canvas.clientHeight));
    if(!w)return;
    if(!fieldArt||canvas.width!==w){
      canvas.width=w;
      fieldArt=midfield(w,h);
    }
    c.drawImage(fieldArt,0,0);
    const age=Math.max(0,(now-midfieldAt)/1000),time=reduce?0:age;
    if(venue==='reef'){
      c.strokeStyle='#c7ffff88';c.lineWidth=2;
      for(let j=0;j<25;j++){
        const x=(j*137.4%w)+Math.sin(time*2+j)*9,y=h+8-(j*109+time*(28+5*(j%6)))%(h+16);
        c.beginPath();c.arc(x,y,2+j%6,0,7);c.stroke();
      }
    }
    if(stage==='midfield')spotlight.entrance(c,w,h,time);
    if(stage==='midfield'&&!reduce&&time<1.52)return;
    // Stagger the arrivals so the three silhouettes stay readable on approach.
    const spread=Math.min(1.42,Math.max(1,w/1024));
    for(const j of [1,0,2])for(const i of [0,1]){
      const kit=outfits[i][g.show.captains[i][j]];
      const walk=reduce?1:Math.min(1,Math.max(0,age-1.45-.09*j)/1.57);
      const x=w/2+(i?1:-1)*((j===0?121:237)*spread+(1-walk)*(w/2-94));
      const y=[240,161,327][j];
      c.fillStyle='#05142f77';c.beginPath();c.ellipse(x,y,59,11,0,0,7);c.fill();
      Stadium.drawPlayer(c,kit,x,y,139,reduce?2:age*10+j,walk<1?'run':'idle',false,!!i);
    }
  }
  function report(g){
    const [a,b]=g.score,leader=+(b>a),stats=g.stats;
    const lead=a===b?(a?'All tied at '+a+'.':'Scoreless at the break.'):name(leader)+' leads '+Math.max(a,b)+'–'+Math.min(a,b)+'.';
    const last=g.show.last;
    const key=['picks','sacks','passYds','rushYds','firsts'].find(k=>stats[0][k]!==stats[1][k]);
    const better=key?+(stats[1][key]>stats[0][key]):0,high=stats[better][key],low=stats[1-better][key];
    const detail=last?' Last big play for '+name(last.side)+' — '+esc(last.line)+'.':
      ' The offenses have combined for '+(g.yards[0]+g.yards[1])+' yards.';
    const analysis={
      picks:'Watch the coverage. '+name(better)+' has '+high+' interception'+(high===1?'':'s')+' to '+low+'.',
      sacks:name(better)+' is winning up front, '+high+'–'+low+' in sacks.',
      passYds:name(better)+' has the edge through the air, '+high+' yards to '+low+'.',
      rushYds:name(better)+' leads on the ground, '+high+' yards to '+low+'.',
      firsts:name(better)+' has moved the chains '+(high-low)+' more time'+(high-low===1?'':'s')+'.'
    };
    const qb=L.cards[sides[g.show.receiver].cards[0]].name;
    return [lead+(spotlight.desk.halftime()||detail),(analysis[key]||'Even on both sides of the ball.')+' '+name(g.show.receiver)+' gets the kickoff with '+esc(qb)+' at QB.'];
  }
  function desk(g){
    const lines=report(g);
    const scoreboard=sides.map((side,i)=>`<div style="--stripe:${color(i)}">
        ${badge(i)}<span>${name(i)}</span><b>${g.score[i]}</b></div>`);
    const stat=(title,a,b)=>`<span><b>${a}</b>${title}<b>${b}</b></span>`;
    return `<div class="sv-studio">${masthead('HALFTIME')}
      <div class="sv-tvscore">${scoreboard.join('')}</div>
      <div class="sv-hosts">${hosts.map((person,i)=>`<section>
        <div class="sv-onair"><canvas width="104" height="75" aria-hidden="true"></canvas><img alt="" hidden></div>
        <h3>${person}<span aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span></h3><p>${lines[i]}</p></section>`).join('')}</div>
      <footer>${stat('Total yards',...g.yards)}${stat('First downs',g.stats[0].firsts,g.stats[1].firsts)}
        <div class="sv-vote"></div></footer></div>`;
  }
  // Two original pixel broadcasters with headsets, blinking and alternating speech.
  function host(c,i,t,speaking){
    c.clearRect(0,0,104,75);
    const box=(x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x,y,w,h)};
    const dark='#091128',skin=i?'#f1b18d':'#ba7049',shadow=i?'#b4644e':'#773e32',hair=i?'#75422b':'#171732';
    const trim=i?'#fcbb44':'#48e2db';
    c.save();
    if(i){c.translate(104,0);c.scale(-1,1)}
    box(16,59,72,16,dark);box(23,56,58,4,dark);box(25,58,54,17,'#253b61');box(19,62,66,13,'#365488');
    box(42,54,21,21,'#f4f6ff');box(49,62,7,13,trim);
    box(45,47,15,12,shadow);box(44,58,17,3,skin);
    if(speaking)c.translate(0,Math.round(Math.sin(t*6)));
    box(31,18,43,27,dark);box(35,10,35,40,dark);box(39,7,27,47,dark);box(43,52,20,4,dark);
    box(35,21,36,22,skin);box(38,18,31,30,skin);box(41,46,24,6,skin);
    box(36,20,5,23,shadow);box(40,42,4,6,shadow);box(55,32,3,6,shadow);
    box(32,12,41,10,hair);box(38,8,29,10,hair);box(31,18,10,12,hair);
    if(i){box(40,6,32,7,hair);box(46,4,16,3,'#af6941');box(65,11,12,6,hair)}
    else{box(35,14,34,3,'#323454');box(39,43,5,7,hair);box(43,48,22,6,hair);box(63,44,5,7,hair)}
    for(const x of [44,61]){
      box(x-1,25,8,2,hair);
      if(t%3.5>.13){box(x,29,7,5,'#fff');box(x+3,29,4,5,dark)}else box(x,31,7,1,dark);
      if(!i){box(x-3,27,12,2,dark);box(x-3,34,12,2,dark);box(x-3,28,2,6,dark);box(x+8,28,2,6,dark)}
    }
    if(!i)box(52,29,7,2,dark);
    box(50,41,12,2,dark);
    if(speaking&&Math.sin(t*19)>.03){box(50,42,12,5,dark);box(51,42,10,2,'white');box(53,45,6,2,'#dd7062')}
    box(32,9,4,25,dark);box(35,5,35,4,dark);box(68,8,4,15,dark);box(27,27,12,16,dark);
    box(29,30,7,10,trim);box(32,42,3,6,dark);box(35,46,11,2,dark);box(43,44,6,5,dark);
    box(44,45,3,2,trim);c.restore();
  }
  function update(g){
    if(!preloaded&&!g.drill&&g.q===2){
      preloaded=true;pictures.forEach(src=>Stadium.picture(src));
    }
    if(!g.show){
      if(stage){panel.replaceChildren();fieldArt=canvas=portraits=null;panel.hidden=true;stage=''}
      return;
    }
    const next=g.stage;
    if(!stage||next==='halftime'&&stage!==next){
      panel.hidden=false;halftime=next==='halftime';
      panel.innerHTML=halftime?desk(g):`<div class="sv-meet">
        ${masthead('HEAD TO HEAD')}
        <div class="sv-rosters">${lineup(g,0)}${lineup(g,1)}</div>
        <div class="sv-fifty"><canvas width="1080" height="360" aria-label="Both teams’ three top starters meet at the fifty"></canvas>
          <b class="sv-coin" aria-hidden="true"><span>GFA</span><span>7</span></b></div>
        <div class="sv-toss" aria-live="polite"></div></div>`;
      canvas=panel.querySelector('.sv-fifty canvas');
      if(halftime){
        portraits=Array.from(panel.querySelectorAll('.sv-hosts section'),(card,i)=>{
          const el=card.querySelector('canvas'),img=card.querySelector('img');
          img.onload=()=>{el.hidden=true;img.hidden=false};
          img.src=pictures[i];
          return {card,el};
        });
      }else panel.querySelectorAll('.sv-top-player canvas').forEach((el,k)=>{
        const side=Math.floor(k/3),slot=g.show.captains[side][k%3];
        Stadium.portrait(el,outfits[side][slot],slot===0?'pass':slot>=4?'block':'run');
      });
      midfieldAt=performance.now()-(next==='midfield'?g.t*1000:4000);
      state='';
    }
    if(stage!==next||passive!==guest(g)){
      stage=next;passive=guest(g);state='';
      started=performance.now()-g.t*1000;
      if(!halftime)ceremony(g);
    }
    if(halftime&&state!==String(g.show.votes.length)){
      state=String(g.show.votes.length);
      panel.querySelector('.sv-vote').innerHTML=guest(g)?'Captains ready • '+state+'/2':g.show.votes.includes(g.side)?'Waiting for rival':B('continue',g.solo?'Second half →':'Ready • '+state+'/2','','sv-main');
    }
    const clock=panel.querySelector('time'),text=g.remaining+'s';
    if(clock.textContent!==text)clock.textContent=text;
  }
  function paint(g,now){
    if(!halftime)return field(g,now);
    const t=reduce?1:(now-started)/1000;
    portraits.forEach(({card,el},i)=>{
      const active=!reduce&&+(t>=6)===i;
      card.classList.toggle('speaking',active);
      if(!el.hidden)host(el.getContext('2d'),i,t+i*1.4,active);
    });
  }
  return {update,paint,spotlight};
}
