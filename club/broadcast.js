'use strict';
// Each clock, roster index, toss result and halftime vote comes from the match.
function sevensBroadcast(panel,sides,B){
  const name=i=>esc(sides[i].name),face=v=>v==='heads'?'Heads':'Tails';
  const outfits=sides.map((s,i)=>s.cards.map((k,j)=>{
    const p=L.cards[k];
    return Stadium.uniform(s.team,i?!sides[0].away:!!s.away,s.gear[j],p.num||[7,11,88,81,72,55,74][j],p.ovr,p.foil,p);
  }));
  let stage='',state='',canvas,halftime,started,midfieldAt,reduce=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const label=(side,g)=>side===g.side?'You':name(side);
  function lineup(g,i){
    const cards=g.show.captains[i].map(j=>{
      const p=L.cards[sides[i].cards[j]];
      return `<div class="sv-top-player"><canvas width="96" height="96" aria-hidden="true"></canvas><b>${p.ovr} <small>${esc(p.pos)}</small></b><strong>${esc(p.name)}</strong>
        <span>${esc(p.edition||team(p.team).name)}</span></div>`;
    });
    return `<section style="--stripe:${team(sides[i].team).color}"><header>${logo(sides[i].team)}${name(i)}${i===g.side?'<small>YOU</small>':''}</header>
      <div class="sv-top-three">${cards.join('')}</div></section>`;
  }
  function ceremony(g){
    const el=panel.querySelector('.sv-toss'),s=g.show;
    let title='',copy='',actions='';
    if(stage==='midfield'){
      title='Meet at midfield';
      copy='Top three starters from each side';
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
      title=label(s.receiver,g)+(g.side===s.receiver?' receive':' receives');
      copy=label(1-s.receiver,g)+(g.side===1-s.receiver?' get':' gets')+' the second half';
    }
    el.innerHTML=`<div class="sv-call"><strong>${title}</strong><span>${copy}</span></div><div class="sv-buttons">${actions}</div>`;
    panel.querySelector('.sv-coin').className='sv-coin '+(stage==='flip'?'spin':s.coin||'rest');
    panel.querySelector('.sv-coin').textContent=s.coin==='tails'?'7':'G';
  }
  function field(g,now){
    const c=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
    const age=(now-midfieldAt)/1000;
    const walk=reduce?1:Math.min(1,age/1.7);
    c.fillStyle='#136447';c.fillRect(0,0,w,h);
    for(let j=-5;j<=5;j++){
      const x=w/2+j*96;
      c.fillStyle='#20855a';c.fillRect(x-48,0,48,h);
      c.fillStyle=j?'#ffffff57':'#edfff4';c.fillRect(x-1,0,j?2:4,h);
      for(let k=0;k<5;k++)for(const y of [23,h-31])c.fillRect(x+k*19,y,2,8);
    }
    for(const i of [0,1]){
      const dir=i?1:-1;
      c.fillStyle='#cfffe7a3';c.textAlign='center';c.font='italic 900 44px "Barlow Condensed",sans-serif';
      c.fillText('50',w*.5+dir*224,h*.5+14);
      for(const j of [2,1,0]){
        const kit=outfits[i][g.show.captains[i][j]];
        const x=w*.5+dir*((j===0?48:110)+(1-walk)*(240+j*26)),y=h*.5+(j===0?34:j===1?-3:75);
        c.fillStyle='#00163185';c.beginPath();c.ellipse(x,y,32,7,0,0,Math.PI*2);c.fill();
        Stadium.drawPlayer(c,kit,x,y,72,reduce?2:age*10,walk<1?'run':'idle',false,!!i);
      }
    }
  }
  function report(g){
    const [a,b]=g.score,leader=+(b>a),stats=g.stats;
    const lead=a===b?(a?'All tied at '+a+'.':'Scoreless at the break.'):name(leader)+' leads '+Math.max(a,b)+'–'+Math.min(a,b)+'.';
    const last=g.show.last;
    const key=['picks','sacks','passYds','rushYds','firsts'].find(k=>stats[0][k]!==stats[1][k]);
    const better=key?+(stats[1][key]>stats[0][key]):0,high=stats[better][key],low=stats[1-better][key];
    const detail=last?' The latest big play was '+esc(last.line)+' for '+name(last.side)+'.':
      ' The offenses have combined for '+(g.yards[0]+g.yards[1])+' yards.';
    const analysis={
      picks:'Watch the coverage. '+name(better)+' has '+high+' interception'+(high===1?'':'s')+' to '+low+'.',
      sacks:name(better)+' is winning up front, '+high+'–'+low+' in sacks.',
      passYds:name(better)+' has the edge through the air, '+high+' yards to '+low+'.',
      rushYds:name(better)+' leads on the ground, '+high+' yards to '+low+'.',
      firsts:name(better)+' has moved the chains '+(high-low)+' more time'+(high-low===1?'':'s')+'.'
    };
    const qb=L.cards[sides[g.show.receiver].cards[0]].name;
    return [lead+detail,(analysis[key]||'Even on both sides of the ball.')+' '+name(g.show.receiver)+' gets the kickoff with '+esc(qb)+' at QB.'];
  }
  function desk(g){
    const lines=report(g);
    return `<div class="sv-studio"><header><small>GFA &nbsp; / &nbsp; SEVENS</small><strong>HALFTIME</strong><time></time></header>
      <div class="sv-tvscore">${logo(sides[0].team)}<span>${name(0)}</span><b>${g.score[0]} – ${g.score[1]}</b><span>${name(1)}</span>${logo(sides[1].team)}</div>
      <div class="sv-hosts">${['Marrero','Aidan'].map((person,i)=>`<section>
        <canvas width="104" height="75" aria-hidden="true"></canvas><h3>${person}</h3><p>${lines[i]}</p></section>`).join('')}</div>
      <footer><span>${g.yards[0]} – ${g.yards[1]} &nbsp; TOTAL YARDS</span><div class="sv-vote"></div></footer></div>`;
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
    if(!g.show){if(stage)panel.replaceChildren();stage='';panel.hidden=true;return}
    const next=g.stage;
    if(!stage||next==='halftime'&&stage!==next){
      panel.hidden=false;halftime=next==='halftime';
      panel.innerHTML=halftime?desk(g):`<div class="sv-meet">
        <header><small>GFA &nbsp; / &nbsp; SEVENS</small><strong>HEAD TO HEAD</strong><time></time></header>
        <div class="sv-rosters">${lineup(g,0)}${lineup(g,1)}</div>
        <div class="sv-fifty"><canvas width="680" height="173" aria-label="Both teams’ three top starters meet at the fifty"></canvas><b class="sv-coin" aria-hidden="true"></b></div>
        <div class="sv-toss" aria-live="polite"></div></div>`;
      canvas=panel.querySelector('.sv-fifty canvas');
      if(!halftime)panel.querySelectorAll('.sv-top-player canvas').forEach((el,k)=>{
        const side=Math.floor(k/3),slot=g.show.captains[side][k%3];
        Stadium.portrait(el,outfits[side][slot],slot===0?'pass':slot>=4?'block':'run');
      });
      midfieldAt=performance.now()-(next==='midfield'?g.t*1000:4000);
      state='';
    }
    if(stage!==next){stage=next;started=performance.now()-g.t*1000;if(!halftime)ceremony(g)}
    if(halftime&&state!==String(g.show.votes.length)){
      state=String(g.show.votes.length);
      panel.querySelector('.sv-vote').innerHTML=g.show.votes.includes(g.side)?'Waiting for rival':B('continue',g.solo?'Second half →':'Ready • '+state+'/2','','sv-main');
    }
    const clock=panel.querySelector('time'),text=g.remaining+'s';
    if(clock.textContent!==text)clock.textContent=text;
  }
  function paint(g,now){
    if(!halftime)return field(g,now);
    const t=reduce?1:(now-started)/1000;
    panel.querySelectorAll('.sv-hosts canvas').forEach((el,i)=>{
      const active=!reduce&&+(t>=6)===i;
      el.parentElement.classList.toggle('speaking',active);
      host(el.getContext('2d'),i,t+i*1.4,active);
    });
  }
  return {update,paint};
}
