'use strict';
// All pictures, sounds and game-only awards follow public snapshots. The
// director never pauses the server or sends controls, even in solo games.
const SevensSpotlight=(()=>{
  const clamp=x=>Math.max(0,Math.min(1,x)),tau=Math.PI*2;
  const quiet=()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const canon=name=>{
    const id=(name||'').toLowerCase().replace(/^\[300\]/,'').replace(/[^a-z0-9]/g,'');
    return ({spxrks:'sparks',chazz:'csn',deion:'deionsandals'})[id]||id;
  };
  const isCSN=id=>canon(L.cards[id]?.name)==='csn';
  // A single layered C–S–N crowd call, decoded once per page. Loading and
  // playback are optional so a blocked audio request can never stall a game.
  let recording,chantSerial=0,playing;
  function crowd(ctx){
    if(!ctx?.decodeAudioData||typeof fetch!=='function')return;
    return recording??=fetch('art/csn-chant.mp3?v=1').then(r=>{
      if(!r.ok)throw Error();
      return r.arrayBuffer();
    }).then(data=>ctx.decodeAudioData(data)).catch(()=>{recording=null});
  }
  function stopChant(){
    chantSerial++;
    if(playing)playing.stop();
    playing=null;
  }
  async function chant(ctx,volume){
    if(!volume?.()||!ctx)return;
    stopChant();
    const serial=chantSerial;
    try{
      const buffer=await crowd(ctx);
      if(!buffer||ctx.state!=='running'||serial!==chantSerial||!volume())return;
      const voice=ctx.createBufferSource(),level=ctx.createGain();
      voice.buffer=buffer;
      level.gain.value=.2;
      voice.connect(level).connect(ctx.destination);
      voice.onended=()=>{if(playing===voice)playing=null};
      voice.start();playing=voice;
    }catch{} // The audio context can be interrupted on mobile.
  }
  const pairs=[
    ['lunar','csn','Moonshot'],['gunslinger','dootmean','Quick release'],['mvp','mai','Crown jewels'],
    ['shaq','sparks','Rip current'],['matteh','death','Final whistle'],['jipper','sebb','Peak season']
  ];
  // Same player in different editions only counts once for a reunion.
  function chemistry(keys){
    const cards=keys.map(key=>L.cards[key]).filter(Boolean),names=cards.map(p=>canon(p.name));
    const duos=pairs.flatMap(([a,b,title])=>{
      const first=names.indexOf(a),second=names.indexOf(b);
      if(first<0||second<0)return [];
      return [{first,second,title,label:cards[first].name+' × '+cards[second].name}];
    });
    const champs=(L.champions||[]).map(({team,roster})=>{
      const members=new Set(roster.map(([,n])=>canon(n)));
      const slots=names.flatMap((n,i)=>members.has(n)&&i===names.indexOf(n)?[i]:[]);
      return {team,slots};
    }).filter(x=>x.slots.length>=2).sort((a,b)=>b.slots.length-a.slots.length);
    const themes=new Map();
    cards.forEach((card,i)=>{
      for(const id of card.teams||[]){
        if(!id||!L.teams[id])continue;
        if(!themes.has(id))themes.set(id,new Set());
        themes.get(id).add(names[i]);
      }
    });
    const [tid,matching]=[...themes].sort((a,b)=>b[1].size-a[1].size)[0]||[];
    const theme=matching?.size===7?team(tid):null;
    return {cards,names,duos,champs,theme};
  }
  function links(keys){
    const {duos,champs,theme}=chemistry(keys);
    const lines=duos.map(d=>[d.title,d.label+' · linked catches']);
    if(champs.length)lines.push(['Championship',champs.map(a=>a.team+' × '+a.slots.length).join(' · ')+' · gold celebration']);
    if(theme)lines.push(['Theme team',theme.name+' · crest walkout']);
    return '<details class="sv-links"'+(lines.length?' open':'')+'><summary>Lineup chemistry'+(lines.length?' · '+lines.length+' active':'')+'</summary>'+
      lines.map(([a,b])=>'<div><b>'+esc(a)+'</b> '+esc(b)+'</div>').join('')+
      '<p>Link Lunar and CSN or Gunslinger and Dootmean for a special catch animation. Reunite two champions from one title roster for a gold celebration. Start seven different players from one team to wear its crest in the tunnel. These are cosmetic only.</p></details>';
  }
  function rivalry(groups){
    const pairs=[['gunslinger','matteh','Gunslinger vs Matteh'],['lunar','jipper','Lunar vs Jipper'],
      ['mvp','shaq','Battle of the MVPs'],['csn','dootmean','Deep threat duel'],['sebb','matteh','Scrim night']];
    for(const [a,b,title] of pairs)for(const s of [0,1]){
      const i=groups[s].names.indexOf(a),j=groups[1-s].names.indexOf(b);
      if(i>=0&&j>=0)return {slots:s?[j,i]:[i,j],title};
    }
  }
  const rect=(c,x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x,y,w,h)};
  function polygon(c,color,...pts){
    c.beginPath();
    for(let i=0;i<pts.length;i+=2)c.lineTo(pts[i],pts[i+1]);
    c.closePath();c.fillStyle=color;c.fill();
  }
  function line(c,color,width,...pts){
    c.beginPath();
    for(let i=0;i<pts.length;i+=2)c.lineTo(pts[i],pts[i+1]);
    c.lineWidth=width;c.strokeStyle=color;c.stroke();
  }
  function type(c,str,x,y,size,color,w,align='left'){
    c.fillStyle=color;c.font='italic 900 '+size+'px "Barlow Condensed",sans-serif';
    c.textAlign=align;c.textBaseline='middle';c.fillText(String(str).toUpperCase(),x,y,w);
  }
  function shade(c,x,y,r,col){
    const light=c.createRadialGradient(x,y,0,x,y,r);
    light.addColorStop(0,col);light.addColorStop(1,col.slice(0,7)+'00');
    rect(c,x-r,y-r,r*2,r*2,light);
  }
  function medal(c,x,y,r,ink){
    c.save();c.translate(x,y);c.scale(r,r);
    polygon(c,'#60341d',-1,-.48,-.52,-.2,0,-.94,.52,-.2,1,-.48,.73,.69,-.73,.69);
    polygon(c,ink,-1,-.66,-.5,-.32,0,-1,.5,-.32,1,-.66,.7,.37,-.7,.37);
    rect(c,-.71,.48,1.42,.13,ink);polygon(c,'#fff9db',0,-.56,.16,-.18,0,.13,-.16,-.18);
    c.restore();
  }
  function tunnel(c,w,h,t,sides,groups,rival,kits){
    // The two lanes share a vanishing point. Each roster's lead comes out
    // of the tunnel first, then two teammates follow on a shallow arc.
    const d=clamp(t/1.65),split=w/2;
    c.save();c.globalAlpha=clamp((1-d)*8);
    rect(c,0,0,w,h,'#040b21');
    for(let i=0;i<2;i++){
      c.save();c.translate(i*split,0);c.scale(split/640,h/360);
      c.beginPath();c.rect(0,0,640,360);c.clip();
      const g=groups[i],teamInfo=g.theme||team(sides[i].team),ink=sides[i].identity?.color||teamInfo.color||'#1a7cdf';
      const first=rival?.slots[i]??g.cards.reduce((best,p,j)=>p.ovr>g.cards[best].ovr?j:best,0);
      const crew=[first,...g.cards.map((_,j)=>j).filter(j=>j!==first).sort((a,b)=>g.cards[b].ovr-g.cards[a].ovr)].slice(0,3);
      const player=g.cards[first];
      const rear=i?442:198,sign=i?-1:1;
      const crest=sides[i].identity&&typeof SevensIdentity!=='undefined'?
        SevensIdentity.crest(sides[i].identity):Stadium.picture(teamInfo.logo);
      const flood=g.theme?'#ffdc67':i?'#d9edff':'#65ffef';
      shade(c,rear,152,473,ink);
      polygon(c,'#0d1831',0,355,rear-55,156,rear+55,156,640,355);
      for(let j=1;j<=8;j++){
        const z=(j/8+d*.48)%1,f=z*z,R=48+f*514;
        const y=114-240*f;
        line(c,flood+'62',2+f*4,rear-R,185+166*f,rear-R,y,rear+R,y,rear+R,185+166*f);
        rect(c,rear-26-94*f,y-3,52+188*f,4+f*8,flood);
        rect(c,rear-R,185+166*f,2*R,3,flood+'31');
      }
      line(c,'#ffffff',5,rear-32,161,rear-285,340);
      line(c,'#ffffff',5,rear+32,161,rear+285,340);
      shade(c,rear,149,177,flood+'eb');
      for(let j=0;j<26;j++){
        const f=(j*.48+d*.44)%1;
        rect(c,rear+Math.cos(j*2.8)*(f*425),198-190*f,2+j%4,3+j%6,flood+'cb');
      }
      for(let j=2;j>=0;j--){
        const f=clamp(d*1.48-.11*j),scale=j?.74:1;
        const x=rear+sign*(j===0?30:j===1?-111:140)*f;
        const y=175+f*(j?75:121),size=(70+f*167)*scale;
        c.save();c.translate(x,y);c.scale(h/360/(split/640),1);
        c.fillStyle='#060a1bc3';c.beginPath();c.ellipse(0,0,size*.4,10,0,0,tau);c.fill();
        Stadium.drawPlayer(c,kits[i][crew[j]],0,0,size,t*11+j,f>.96?'idle':'run',false,!!i);
        c.restore();
      }
      const tx=i?21:619,align=i?'left':'right',p=(x)=>i?x:640-x;
      if(crest){
        const ratio=h/360/(split/640);
        c.drawImage(crest,p(100)-50*ratio,55,100*ratio,100);
      }
      polygon(c,'#061229e8',p(0),153,p(234),153,p(276),269,p(0),269);
      type(c,g.theme?'THEME TEAM':player.ovr+' OVR   /   '+player.pos,tx,182,29,flood,210,align);
      type(c,player.name,tx,232,54,'#fff',224,align);
      rect(c,p(250),269,sign*250,4,flood);
      if(g.theme)medal(c,p(205),114,21,'#ffe866');
      c.restore();
    }
    rect(c,split-1,0,2,h,'#071128');rect(c,0,h*.854,w,h*.146,'#071128');
    type(c,rival?'RIVALRY    /    '+rival.title:'GFA   /   '+SevensVenues.info().name,split,.927*h,h*.093,'#ffdb6d',w*.85,'center');
    c.restore();
  }

  // One brief synth mark per signature. Scales, fall/rise, timbre and pitch
  // are deterministic per motif. Reuse the game's audio context and mute.
  function sting(ctx,fx){
    if(!ctx||ctx.state!=='running')return;
    const seed=[...fx].reduce((n,x)=>n*17+x.charCodeAt(0),0)%997;
    const ratio=2**((seed%10)/12);
    const pitches=({
      portal:[620,329,147,64],green:[98,131,196,392],eclipse:[110,165,220,440],
      flash:[1440,720,1740,120],chains:[1466,989,1409,519],admin:[950,1420,540,1210],
      wave:[110,185,293,369],cut:[740,262,830,220],bars:[698,2093,698,174]
    })[fx]||[131,196+(seed%3)*24,262,392].map(n=>n*ratio);
    pitches.forEach((freq,j)=>{
      const at=ctx.currentTime+j*(fx==='flash'?.033:.067),osc=ctx.createOscillator(),amp=ctx.createGain();
      osc.type=['sine','triangle','triangle','square'][(Math.floor(seed)+j)%4];
      osc.frequency.setValueAtTime(freq,at);
      osc.frequency.exponentialRampToValueAtTime(freq*(fx==='portal'?.14:fx==='green'?2:.84),at+.23);
      amp.gain.setValueAtTime(.001,at);amp.gain.linearRampToValueAtTime(j===3?.018:.029,at+.008);
      amp.gain.exponentialRampToValueAtTime(.0001,at+.28);
      osc.connect(amp).connect(ctx.destination);osc.start(at);osc.stop(at+.31);
    });
  }
  function rip(c,x,y,r,ink,d){
    for(let j=0;j<6;j++){
      const a=j*1.047+d*.3;
      const dx=Math.cos(a)*r,dy=Math.sin(a)*r;
      line(c,ink,3,x,y,x+dx*.3+dy*.08,y+dy*.3-dx*.08,x+dx*.57-dy*.11,y+dy*.57+dx*.11,x+dx,y+dy);
    }
  }
  function motif(c,fx,color,t){
    const slow=t*tau;
    switch(fx){
      case 'eclipse':case 'portal':case 'planet':
        for(const j of fx==='portal'?[1,2,0]:[0]){
          const x=j?j===1?28:212:120,y=j?j===1?50:165:111;
          const r=(j?35:115)*(1-.18*Math.cos(t*5)),shadeColor=fx==='portal'?'#35edff':color;
          shade(c,x,y,r*1.5,color);c.beginPath();c.arc(x,y,r*.88,0,tau);c.fillStyle='#020315';c.fill();
          c.strokeStyle=shadeColor;c.lineWidth=6;c.stroke();
          for(let k=0;k<3;k++){
            c.beginPath();c.ellipse(x,y,r*1.28,r*(.16+k*.14),-.4,t*5+k,t*5+k+4);
            c.lineWidth=k===1?4:2;c.strokeStyle=k===2?'#ffffff':color;c.stroke();
          }
        }
        if(fx==='portal')rip(c,116,105,191,'#ff5dc7',t);
        break;
      case 'green':case 'ember':case 'stomp':case 'leap':
        rip(c,130,198,220,color,t);
        for(let k=0;k<25;k++){
          const x=k*10,y=(k*67+t*290)%185;
          polygon(c,color+'8c',x-23,225,x+Math.sin(k)*20,185-y,x+15,225);
          rect(c,x,176-y,5,8,'#e8ffff');
        }
        break;
      case 'admin':case 'glitch':case 'mic':
        for(let j=0;j<19;j++){
          const v=(Math.floor(42*t)*187+j*181)%400;
          rect(c,v-80,j*12,78+j%5*10,3+j%4*3,j%3?'#45fff985':'#ff348cba');
          if(j%3===1)type(c,j%2?'01110011':'11001101',v-40,j*12,16,'#e9fffe',68);
        }
        break;
      case 'chains':case 'bars':
        for(const angle of [-.63,.63]){
          c.save();c.translate(105,106);c.rotate(angle);
          for(let j=-10;j<=10;j++){
            c.beginPath();c.ellipse(32*j+Math.floor(48*t)%32,0,21,9,0,0,tau);
            c.strokeStyle=color;c.lineWidth=6;c.stroke();
          }
          c.restore();
        }
        break;
      case 'flash':case 'bolt':case 'cut':case 'axe':
        for(let j=0;j<5;j++){
          const y=32+j*42+Math.floor(t*12)%3*6;
          const pts=[0,y,87,y-23,100,y+2,154,y-13,182,y+20,226,y-8,308,y+2];
          line(c,j%2?'#2478ff':color,12,...pts);line(c,'#fff9d8',4,...pts);
        }
        break;
      case 'stream':case 'wave':case 'frost':case 'mist':
        for(let i=0;i<5;i++)for(let j=0;j<56;j++){
          const y=85+29*i+24*Math.sin(.17*j+slow+i);
          rect(c,6*j,y,7,60,color+'5a');rect(c,6*j,y,7,5,'#f4fcffb3');
        }
        break;
      default:
        for(let j=0;j<8;j++){
          const angle=t+j*Math.PI/4;
          const x=120+94*Math.cos(angle),y=104+94*Math.sin(angle);
          if(fx==='crowns'||fx==='gild')medal(c,x,y,20,color);
          else line(c,color+'a9',6,120,104,x,y);
        }
    }
  }
  // Anime-style cut-in on the edge of the field. Never pause for the shot,
  // hide the controls or cover the middle of a pass with a full-screen card.
  function power(c,w,h,entry,t){
    const {player,kit,info:{fx,color},name}=entry;
    const scale=Math.min(w*.58/690,h*.22/212),shift=clamp(t*7),opacity=clamp((1-t)*6);
    c.save();c.globalAlpha=opacity;
    const edge=c.createLinearGradient(0,0,0,h);
    edge.addColorStop(0,color+'69');edge.addColorStop(.13,color+'00');edge.addColorStop(.91,color+'00');edge.addColorStop(1,color+'39');
    rect(c,0,0,w,h,edge);
    // Leave the lines and ball visible. Effects break out of the portrait
    // across the sky, touchlines and corners, away from the play.
    const reach=clamp(t*4),p=Math.sin(Math.PI*t);
    if(fx==='portal'){
      for(let j=0;j<4;j++){
        c.save();c.translate(j%2?w:0,j<2?0:h);c.scale(j%2?-1:1,j<2?1:-1);
        const x=w*.15*reach,y=h*.23*reach;
        c.globalAlpha*=.6;
        rip(c,x*.08,y*.15,Math.min(x,y)*1.48,color,t);
        c.beginPath();c.ellipse(0,0,p*w*.068,p*h*.17,.23,0,tau);c.fillStyle='#080615';c.fill();
        c.strokeStyle='#91faff';c.lineWidth=4;c.stroke();c.restore();
      }
    }else if(fx==='eclipse'){
      rect(c,0,0,w,h,'rgba(7,5,26,'+(.26*p)+')');
      const radius=h*.069*p;
      shade(c,w*.72,h*.079,radius*2.8,color);
      c.beginPath();c.arc(w*.72,h*.079,radius,0,tau);c.fillStyle='#06041c';c.fill();
      c.strokeStyle='#ffed93';c.lineWidth=4;c.stroke();
    }else if(fx==='green'||fx==='stomp'){
      for(let j=0;j<7;j++){
        const x=w*(j+.5)/7,y=h-h*((j*3)%7+6)*.011*p;
        line(c,color+'94',3,x,h,x+h*.02,(y+h)/2,x,y,x+h*.033,y-h*.023);
        line(c,color+'94',2,x,y,x-h*.019,y-h*.017);
        rect(c,x+h*.036,y-h*.036,h*.011,h*.011,color);
      }
    }else if(fx==='flash'||fx==='cut'){
      for(const side of [1,-1]){
        const row=side>0?h*.074:h*.94;
        const points=Array.from({length:22},(_,j)=>[w*reach*j/21,row+(Math.sin(77*j+t*13)-.15)*h*.025*side]).flat();
        line(c,color+'95',h*.013,...points);line(c,'#fffbe7c6',h*.004,...points);
      }
    }else if(fx==='admin'||fx==='glitch'){
      for(let j=0;j<16;j++){
        const x=(j*79+Math.floor(t*12)*119)%287/287*w,y=(j<8?0:h*.944)+h*(j%8)*.006;
        rect(c,x,y,w*.085,h*.004,j%3===0?'#ff72faab':'#69fff994');
      }
    }
    const right=entry.right;
    c.translate(right?w-scale*700:0,h*.007);c.scale(scale,scale);c.translate((right?1:-1)*700*(1-shift)**3,0);
    polygon(c,color,0,13,700,13,639,181,35,211,0,211);
    polygon(c,'#080d21',0,19,685,19,629,173,0,205);
    c.beginPath();c.moveTo(0,18);c.lineTo(685,18);c.lineTo(629,173);c.lineTo(0,206);c.clip();
    shade(c,95,91,200,color);
    for(let j=0;j<18;j++){
      const offset=1050-(j*57+t*1580)%1190;
      rect(c,offset-107,j*13,130,2+j%3,color+'55');
    }
    motif(c,fx,color,t);
    const suit=(fx==='green'||fx==='portal')&&t>.23?{...kit,awake:true}:kit;
    const pose=player.role==='QB'?'pass':player.role==='OL'?'block':fx==='green'?'idle':'run';
    Stadium.drawPlayer(c,suit,106+23*shift,310,260+31*t,t*7,pose,player.role==='QB');
    polygon(c,'#081025d9',277,16,720,16,689,186,232,206);
    type(c,player.ovr+'    /    '+player.name,299,65,43,color,328);
    type(c,name,272,129,69,'#fff',351);
    rect(c,274,164,117,4,color);
    c.restore();
  }

  function duoCut(c,w,h,link,kits,age){
    c.save();
    const sc=Math.min(w*.54/540,h*.16/135);
    c.translate(0,h*.008);c.scale(sc,sc);
    c.globalAlpha=clamp((1-age)*6);
    polygon(c,'#51ffdb',0,0,540,0,490,126,0,126);
    polygon(c,'#071127',0,4,532,4,485,121,0,121);
    for(const s of [0,1]){
      const x=s?138:55;
      shade(c,x,61,66,'#43ffdb80');
      Stadium.drawPlayer(c,kits[s?link.second:link.first],x,113,100,2,s?'catch':'pass',!!s,!!s);
    }
    for(let i=0;i<6;i++)rect(c,51+84*clamp(age*1.9-i*.05),46-Math.sin(age*Math.PI)*19,7,3,'#fff');
    type(c,link.title,210,42,48,'#76ffe9',267);
    type(c,link.label,210,91,35,'#fff',243);
    c.restore();
  }
  // Portrait views get a top row so the arms, name and play description
  // stay visible. Wide screens frame the celebration on each side.
  const shotY=(w,h,height)=>w<h*1.08?h*.014:h*.635-height*.5;
  function sideline(c,w,h,group,kits,e,t,scene,level){
    const [side,index,kind]=e,player=group.cards[index];
    const reunion=group.champs.find(q=>q.slots.includes(index));
    const duo=group.duos.find(q=>q.first===index||q.second===index);
    const partner=reunion?.slots.find(k=>k!==index)??(duo?(duo.first===index?duo.second:duo.first):(index+1)%group.cards.length);
    const color=reunion?'#ffcd4e':duo?'#6ffae5':'#dce9ff';
    const sc=Math.min(w*.308/416,h*.36/284);
    c.save();c.translate(w*.01,shotY(w,h,284*sc));c.scale(sc,sc);
    c.beginPath();c.rect(0,0,416,284);c.clip();
    rect(c,0,0,416,284,'#05152d');
    if(scene)SevensVenues.scene(c,scene,416,242,side?.8:.15);
    rect(c,0,0,416,242,'#05102777');
    for(let j=0;j<40;j++){
      const x=j*19%423,y=134+j*31%60-level*6*Math.abs(Math.sin(5*t+j*.45));
      rect(c,x,y,17,22,['#374a72','#48648c','#375686'][j%3]);
      rect(c,x+3,y-9,9,9,'#ce8e6b');
      if(level>=2&&j%2===0){
        rect(c,x-3,y-11,4,17,'#ce8e6b');
        rect(c,x+16,y-11,4,17,'#ce8e6b');
        rect(c,x-3,y-14,24,5,color);
      }
    }
    rect(c,0,168,416,45,'#344665');rect(c,0,163,416,6,'#b4cbde');
    rect(c,0,211,416,34,'#117254');rect(c,0,209,416,7,'#d8e6eb');
    if(level>=2){
      // Let the rest of the bench join the scorer. Draw behind the two
      // featured players so the actual catch or stop remains readable.
      let j=0;
      for(let k=0;k<kits.length&&j<level;k++){
        if(k===index||k===partner)continue;
        const x=[41,375,208][j],wave=Math.max(0,Math.sin(8*t-j*2));
        Stadium.drawPlayer(c,kits[k],x,211-wave*19,104,t*8+j,wave>.4?'catch':'celebrate',false,x>208);
        j++;
      }
    }
    const jump=Math.sin(Math.PI*clamp((t-.3)*2.4)),reach=clamp(t*2.1);
    for(let j=1;j>=0;j--){
      const x=j?350-75*reach:66+68*reach;
      const y=228-jump*(28+level*4);
      shade(c,x,164,118,color+'66');
      Stadium.drawPlayer(c,kits[j?partner:index],x,y,j?146:159,t*9,t<.36?'run':jump>.08?'catch':'celebrate',!j,!!j);
    }
    if(reunion){
      medal(c,208,76+Math.sin(t*4)*6,35,color);
      for(let j=0;j<22;j++)rect(c,j*202%416,47+(t*113+j*71)%157,6,10,color);
    }else if(jump>.25)rip(c,205,99,jump*46,color,t);
    rect(c,0,0,416,43,'#081329ec');rect(c,0,235,416,50,'#081329');
    type(c,reunion?reunion.team+'  /  CHAMPS':duo?.title||'SIDELINE   /   CAM '+(side+1),18,22,32,color,365);
    type(c,player.name+'   /   '+kind,18,260,39,'#fff',378);
    c.strokeStyle=color;c.lineWidth=5;c.strokeRect(0,0,416,284);
    c.restore();
  }

  // Reuse the renderer at a fixed 16:9 ratio for the slow-motion inset
  // and the opt-in highlight export. Never copy pixels from the user's UI.
  function replayField(host,sides,width){
    const tile=document.createElement('canvas');
    tile.className='sv-offscreen-film';
    tile.setAttribute('aria-hidden','true');
    tile.style.setProperty('--film-width',width+'px');
    host.append(tile);
    const engine=Stadium.field(tile,sides);
    let last;
    return {tile,draw(frame,now){
      if(last!==frame){engine.update(frame);engine.stamp(now);last=frame}
      engine.paint(now);
    }};
  }
  function inset(c,w,h,view,clip,t){
    const frames=clip.frames;
    const j=Math.max(0,frames.length-18+Math.floor(t*10));
    view.draw(frames[Math.min(j,frames.length-2)],performance.now());
    const width=Math.min(w*.314,h*.32*1.778),height=width*.5625;
    const x=w-width-w*.01,y=shotY(w,h,height);
    c.save();
    rect(c,x-2,y-2,width+4,height+4,'#edfcff');
    c.drawImage(view.tile,x,y,width,height);
    rect(c,x,y,width*.72,height*.23,'#07162ae6');
    type(c,'REPLAY    /    ½×',x+width*.039,y+.118*height,height*.166,'#87f9ef',width*.63);
    c.restore();
  }
  function replayTitle(c,w,h,label,frame,sides,index,total){
    const game=frame.q===5?'OT':'Q'+frame.q;
    rect(c,0,0,w,49,'#060e23ec');
    rect(c,0,h-57,w,57,'#060e23ec');
    rect(c,0,h-57,w,3,'#6bffe9');
    type(c,'SEVENS   /   '+game,23,25,27,'#ffda66',w*.21);
    type(c,sides[0].identity?.name||team(sides[0].team).name,w*.42,25,25,'#e5faff',w*.19,'right');
    type(c,frame.score.join('  –  '),w*.5,25,32,'#fff',w*.13,'center');
    type(c,sides[1].identity?.name||team(sides[1].team).name,w*.58,25,25,'#e5faff',w*.19);
    type(c,(index+1)+'   /   '+total,w-24,25,25,'#85ffee',w*.12,'right');
    type(c,label,23,h-28,32,'#fff',w*.87);
  }
  function exportReel(host,list,sides,kits,save=true){
    if(save&&typeof SevensIdentity!=='undefined')SevensIdentity.archive(host,list,sides);
    const recorder=window.MediaRecorder;
    const formats=recorder&&['video/mp4;codecs=avc1.42E01F','video/mp4','video/webm;codecs=vp8','video/webm']
      .filter(v=>recorder.isTypeSupported?.(v));
    const bar=document.createElement('div');
    bar.className='sv-share-film';host.append(bar);
    if(!formats?.length||!HTMLCanvasElement.prototype.captureStream){
      bar.textContent='Replay available here. This browser does not support saving a video.';return;
    }
    const btn=document.createElement('button'),note=document.createElement('span');
    btn.type='button';btn.textContent=list.length>1?'Make highlight reel':'Make highlight video';
    note.setAttribute('role','status');note.textContent='Save on this device';
    bar.append(btn,note);
    btn.onclick=()=>{
      let source,capture,stream,rec,mime,elapsed=0,started=0,previous=0,nowPlaying=-1,active=true,id,stalled;
      const reduce=quiet();
      const chunks=[],clips=list.map(clip=>{
        const span=clip.frames.length*50+750;
        return {...clip,span};
      });
      const total=clips.reduce((a,l)=>a+l.span,0);
      function clean(){
        clearTimeout(stalled);cancelAnimationFrame(id);
        if(rec?.state==='recording')rec.stop();
        stream?.getTracks().forEach(track=>track.stop());
        source?.tile.remove();
      }
      function stop(text){
        active=false;clean();btn.disabled=false;btn.textContent='Try again';btn.onclick=begin;
        note.textContent=text;
      }
      const begin=btn.onclick;
      function draw(now){
        if(!active)return;
        if(!host.isConnected||!bar.isConnected||host.closest?.('dialog:not([open])')||document.hidden)return stop('Keep the game open to finish the video.');
        try{
          if(!started)started=now;
          const ms=now-started;
          if(ms>=total&&previous){clean();return}
          id=requestAnimationFrame(draw);
          if(ms-previous<31&&previous)return;
          previous=ms;
          let index=0;
          elapsed=ms;
          while(index<clips.length-1&&elapsed>=clips[index].span)elapsed-=clips[index++].span;
          const {frames,label}=clips[index],frameNo=Math.min(Math.floor(elapsed/50),frames.length-1);
          const frame=frames[frameNo];
          source.draw(frame,now);
          const {width:w,height:h}=capture,c=capture.getContext('2d');
          c.drawImage(source.tile,0,0,w,h);
          if(nowPlaying!==index){
            nowPlaying=index;
            note.textContent='Recording '+(index+1)+' of '+clips.length+' · Keep this tab open';
          }
          if(frame.fx?.length&&!reduce){
            const [s,i,name]=frame.fx[0],player=L.cards[sides[s].cards[i]];
            c.save();c.translate(0,48);
            power(c,w,h,{player,kit:kits[s][i],name,info:L.playbook.signatures[name]},.37+.11*Math.sin(ms/198));
            c.restore();
          }
          replayTitle(c,w,h,label,frame,sides,index,clips.length);
        }catch{stop('Video unavailable here. You can still watch the replay.')}
      }
      try{
        source=replayField(host,sides,768);
        capture=document.createElement('canvas');capture.width=1152;capture.height=648;
        stream=capture.captureStream(30);
        for(const candidate of formats){
          try{
            rec=new recorder(stream,{mimeType:candidate,videoBitsPerSecond:4000000});
            mime=candidate;break;
          }catch{} // Some browsers advertise MP4 without an available encoder.
        }
        if(!rec)return stop('Video encoding is unavailable on this device.');
        rec.ondataavailable=e=>{if(e.data?.size)chunks.push(e.data)};
        rec.onerror=()=>stop('Could not record in this browser.');
        rec.onstop=()=>{
          if(!active||!host.isConnected||!bar.isConnected)return;
          if(!chunks.length)return stop('No video captured.');
          const type=(rec.mimeType||mime).split(';')[0];
          const blob=new Blob(chunks,{type}),save=document.createElement('a');
          const fileName='GFA-Sevens-'+Date.now()+(type==='video/mp4'?'.mp4':'.webm');
          save.textContent='Save video';save.download=fileName;
          save.href=URL.createObjectURL(blob);
          const cleanup=new MutationObserver(()=>{
            if(!save.isConnected){URL.revokeObjectURL(save.href);cleanup.disconnect()}
          });
          bar.replaceChildren(save);
          cleanup.observe(document.documentElement,{childList:true,subtree:true});
          const file=new File([blob],fileName,{type});
          if(navigator.canShare?.({files:[file]})){
            const share=document.createElement('button');
            share.type='button';share.textContent='Share';
            share.onclick=()=>navigator.share({files:[file]}).catch(()=>{});
            bar.append(share);
          }
          note.textContent=(blob.size/1e6).toFixed(1)+' MB · '+type.slice(6).toUpperCase();
          bar.append(note);
        };
        btn.textContent='Cancel';btn.onclick=()=>stop('Recording cancelled.');
        rec.start();
        stalled=setTimeout(()=>stop('Recording timed out. Keep the game open.'),total+8000);
        id=requestAnimationFrame(draw);
      }catch{stop('Could not record in this browser.')}
    };
  }

  // Count only events this viewer actually saw. No official profile writes,
  // synthetic player statistics or guesses about missed frames on reconnect.
  function journalist(groups,kits){
    const players=groups.map(g=>g.cards.map(()=>({TD:0,SACK:0,PICK:0,pass:0,fg:0})));
    let wow=null,lastPower=null;
    function observe(g,old){
      if(g.stage==='live'){
        if(old?.stage!=='live')lastPower=null;
        if(g.fx?.length){
          const [side,slot,power]=g.fx.at(-1);
          players[side][slot].power=power;
          lastPower=groups[side].cards[slot].name+' used '+power;
        }
        return;
      }
      if(g.stage!=='whistle'||old?.stage==='whistle')return;
      if(g.celebrate){
        const [s,i,k]=g.celebrate;
        if(k in players[s][i])players[s][i][k]++;
        if(k==='TD'&&g.highlight?.includes('→'))players[s][0].pass++;
      }else if(g.note?.includes('field goal')&&old?.boot==='kick')players[g.attack][0].fg++;
      if(lastPower&&g.celebrate){
        const [s,i,kind]=g.celebrate;
        const call={TD:'takes it home',PICK:'comes away with the pick',SACK:'drops the QB'}[kind];
        if(call)wow=lastPower+' and '+groups[s].cards[i].name+' '+call;
      }else if(old?.stage==='live'&&g.highlight&&old.o[old.runner][0]-old.x>=38)wow=g.highlight;
      lastPower=null;
    }
    function halftime(){
      if(!wow)return '';
      return ' Cue the replay. '+esc(wow)+'!';
    }
    function interview(result){
      if(!result?.score||!result.stats||result.title==='Run ended')return '';
      const winner=result.score[0]===result.score[1]?null:+(result.score[1]>result.score[0]);
      let best;
      players.forEach((side,s)=>side.forEach((r,i)=>{
        const points=r.TD*6+r.PICK*5+r.pass*4+r.SACK*3+r.fg*3;
        if(points&&(!best||points>best.points)&&(winner===null||s===winner))best={s,i,r,points};
      }));
      if(!best)return '';
      const {s,i,r}=best,card=groups[s].cards[i];
      const stats=[['TD','TD'],['PICK','INT'],['pass','pass TD'],['SACK','sack'],['fg','FG']].flatMap(([k,n])=>r[k]?[r[k]+' '+n+(r[k]>1?'s':'')]:[]);
      const [host,q,a]=r.power&&r.TD?['Marrero','When did you know you had them?','As soon as '+r.power+' lit up. I just needed a step.']:
        r.PICK?['Aidan','How did you read that throw?','I watched the release. Once the ball left his hand, that spot was mine.']:
        r.TD?['Marrero','What were you thinking on the way in?','Get to the line. No looking back until I’m across.']:
        r.pass?['Aidan','What made the passing game click?','Trust the break and let it go early. My guys did the rest.']:
        r.SACK?['Marrero','How did you get home?','I picked a shoulder. The second I felt the blocker turn I knew I had him.']:
        ['Aidan','What was the key to that kick?','Same steps as practice. Pick a spot and follow through.'];
      return '<section class="sv-mic"><div><canvas width="210" height="210" aria-hidden="true" data-side-index="'+s+'" data-slot="'+i+'"></canvas>'+
        '<div><small>Player of the game</small><strong>'+esc(card.name)+'</strong><span>'+esc(stats.join(' · '))+'</span></div></div>'+
        '<details><summary>On-field interview</summary><p><b>'+host+'</b> '+q+'</p><p><b>'+esc(card.name)+'</b> '+esc(a)+'</p></details></section>';
    }
    function portrait(root){
      const canvas=root.querySelector('.sv-mic canvas');
      if(canvas)Stadium.portrait(canvas,kits[canvas.dataset.sideIndex][canvas.dataset.slot],'celebrate');
    }
    return {observe,halftime,interview,portrait};
  }

  function create(sides,kits,volume,audioContext){
    const groups=sides.map(s=>chemistry(s.cards)),rival=rivalry(groups),desk=journalist(groups,kits);
    const reduce=quiet(),venue=SevensVenues.info();
    let cue,duo,offscreen,alreadyLinked=false,opened=false;
    let lastCatch=0;
    if(volume?.()&&sides.some(s=>s.cards.some(isCSN)))crowd(audioContext?.());
    const shown=new Set();
    function observe(g,old){
      desk.observe(g,old);
      // A possession catch or touchdown can go straight to the whistle.
      // Use the original receiver even when a pitch later changes the runner.
      const reception=g.catchId==null?g.catch&&!old?.catch:g.catchId>lastCatch;
      if(g.catchId>lastCatch)lastCatch=g.catchId;
      if(old&&reception&&!g.returning){
        const slot=g.catchSlot??g.catchFx?.slot??g.runner;
        if(isCSN(sides[g.attack].cards[slot]))chant(audioContext?.(),volume);
      }
      if(g.stage==='live'){
        if(old?.stage!=='live'){
          shown.clear();alreadyLinked=false;duo=cue=null;
        }
        let fresh=false;
        for(const [s,i,name] of g.fx||[]){
          const key=s+'-'+i+'-'+name;
          if(shown.has(key))continue;
          shown.add(key);
          const info=L.playbook.signatures[name];
          if(!info)continue;
          const player=groups[s].cards[i],kit=kits[s][i];
          // When several cards activate at the same instant, prefer the top
          // rating. All effects still appear on the field and in the HUD.
          if(cue&&cue.time===g.t&&cue.player.ovr>=player.ovr)continue;
          fresh=true;
          cue={time:g.t,name,info,player,kit,right:g.attack!==s};
        }
        if(fresh&&volume?.())sting(audioContext?.(),cue.info.fx);
        if(!alreadyLinked&&g.runner&&g.catch&&!g.returning){
          const link=groups[g.attack].duos.find(d=>d.first===0&&d.second===g.runner);
          if(link){
            alreadyLinked=true;
            duo={time:g.t,link};if(volume?.())sting(audioContext?.(),'duo');
          }
        }
      }
    }
    function entrance(c,w,h,t){
      if(reduce||t>=1.65)return;
      const height=Math.min(w*.35,h);
      c.save();c.translate(0,(h-height)/2);
      tunnel(c,w,height,t,sides,groups,rival,kits);
      c.restore();
    }
    function paint(canvas,g,now,clip,received){
      if(reduce)return;
      const c=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
      const t=g.t+Math.max(0,Math.min(.12,(now-received)/1000));
      const onAir=g.stage==='live'&&(cue&&t-cue.time<1.07||duo&&t-duo.time<1.1)||
        g.stage==='whistle'&&g.celebrate&&w<h*1.08;
      if(canvas.classList?.contains('sv-on-camera')!==!!onAir)canvas.classList?.toggle('sv-on-camera',!!onAir);
      if(g.stage==='kickoff'&&g.solo&&g.q===1&&!opened&&g.meter==null){
        if(t<1.65)entrance(c,w,h,t);else opened=true;
      }else if(g.stage==='live'){
        opened=true;
        const age=cue?clamp((t-cue.time)/1.07):1;
        const linkAge=duo?clamp((t-duo.time)/1.1):1;
        if(duo&&linkAge<1&&age>.58)duoCut(c,w,h,duo.link,kits[g.attack],linkAge);
        else if(cue&&age<1)power(c,w,h,cue,age);
      }else if(g.stage==='whistle'){
        if(g.celebrate){
          const [s]=g.celebrate;
          const momentum=typeof SevensMomentum!=='undefined'?SevensMomentum.at(g):null;
          sideline(c,w,h,groups[s],kits[s],g.celebrate,t,Stadium.picture(venue.src),momentum?.side===s?momentum.level:0);
        }
        if(clip?.priority&&clip.frames.length>3&&t<1.65&&clip.frames.at(-1).note===g.note){
          offscreen??=replayField(canvas.parentElement,sides,432);
          inset(c,w,h,offscreen,clip,t);
        }
      }
    }
    return {observe,entrance,paint,rival,desk,exportReel:(host,list)=>exportReel(host,list,sides,kits)};
  }
  return {links,create,exportReel,isCSN,chant,stopChant};
})();
