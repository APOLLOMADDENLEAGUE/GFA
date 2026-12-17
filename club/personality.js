'use strict';
// Presentation only. Play time drives every gesture so a replay follows the
// same sequence. No intervals, random draws, or edits to the simulation.
const SevensPersonality=(()=>{
  const tau=2*Math.PI;
  const reduce=typeof matchMedia==='function'?matchMedia('(prefers-reduced-motion: reduce)'):null;
  const unit=n=>Math.max(0,Math.min(1,n));
  const ramp=(t,a,b)=>unit((t-a)/(b-a));
  const ease=n=>n*n*(3-2*n);
  const key=u=>u.skin||u.art?.key||'';
  const eden=u=>['edenup','frames','mr200'].includes(u.skin)||/^event:eden-(tb|hh)$/.test(u.editionId);
  // Shoulder drive in degrees, arm swing, idle beat, signature finish, accent.
  // Each entry corresponds to a playable uniform. Tournaments share an outfit.
  const styles={
    flavor:[4,.75,1.02,'stomp','#ff8248'],sealer:[-2,.74,.79,'vanish','#b099ff'],
    edenup:[2,1.10,1.35,'sky','#caff3d'],mr200:[3,.92,1.36,'dash','#ffce46'],
    frames:[3,1.03,1.26,'skip','#48ffff'],tasmanian:[5,1.17,1.49,'drill','#ff8e3d'],
    storm:[-4,.91,.98,'summon','#91e9ff'],jd11:[3,1.12,1.47,'sky','#ff653f'],
    next:[-3,.89,1.21,'cut','#ff92d4'],tech:[4,.94,1.55,'skip','#3bdcff'],
    kreck:[3,.80,1.19,'stomp','#ffc553'],fear:[-4,.73,.68,'tribute','#ffe6a4'],
    spot:[1,.79,1,'vanish','#b46dff'],confidence:[4,.79,.86,'stomp','#a7ff6f'],
    shaq:[2,.92,.99,'dash','#4fffec'],dootmean:[-1,.81,.82,'sky','#92f0ff'],
    mvp:[-3,.82,.9,'crown','#ffce40'],mai:[-2,.84,1.05,'crown','#ffd14d'],
    gunslinger:[1,.89,1.06,'draw','#ffb652'],sparks:[4,1.12,1.4,'dash','#72ecff'],
    reaper:[-1,.83,.72,'vanish','#bd84ff'],bullfrog:[-3,1.17,1.24,'sky','#b8ff66'],
    viking:[5,.73,1.13,'stomp','#ffad45'],creator:[-2,.95,1.1,'skip','#7affdb'],
    live:[2,.89,1.18,'draw','#fa7e9e'],scrim:[2,1.06,1.33,'sky','#beff66'],
    doom:[-2,.76,.84,'vanish','#79ef90'],bench:[3,.93,1.14,'cut','#ff94b6'],
    yac:[4,1.16,1.38,'cut','#f58cfa'],banned:[4,.86,.96,'stomp','#ff7a68'],
    jbx:[3,.97,1.07,'draw','#ff9632'],kenny:[1,1.11,1.18,'sky','#ffca62'],
    quan:[3,1.04,1.41,'skip','#33d3ff'],jipper:[-4,.85,.96,'sky','#95cbff'],
    glitch:[1,1.06,1.27,'skip','#b5ff4a'],chazz:[5,1.12,1.5,'dash','#ff84cc'],
    world:[2,1.12,1.22,'cut','#6cd4ff'],sandal:[3,.8,1.04,'stomp','#fdd077'],
    eclipse:[1,.78,.94,'vanish','#feca63'],halloween:[3,1.11,1.22,'vanish','#ffc243'],
    turkey:[1,1.01,1.18,'cut','#ffbb73'],icczz:[4,.76,1.08,'stomp','#ffb94c']
  };
  styles.spotActive=styles.spot;styles.confidenceActive=styles.confidence;
  // Older tournament cards share a uniform. Identify them by the card ID
  // even after the equipment resolver has removed that uniform's skin key.
  const tournament={
    'event:dongfrog':[2,.95,1.04,'sky','#8bf9a2'],
    'event:eden-hh':[3,1.08,1.20,'skip','#beafff'],
    'event:flows':[1,.77,.96,'vanish','#d8f0ff'],
    'event:sushi':[2,.90,1.11,'cut','#ce99ee'],
    'event:deion':[4,.84,1.15,'stomp','#ff6973'],
    'event:vishy':[3,.91,1.05,'dash','#c8a8ff'],
    'event:death':[-1,.87,1.07,'vanish','#ffb048'],
    'event:eden-tb':[1,1.01,1.22,'dash','#fff7cf'],
    'event:velcarus':[4,1.04,1.29,'dash','#ff945a'],
    'event:rj':[3,.89,1.18,'cut','#ffde76'],
    'event:stach':[4,.81,1.09,'stomp','#f8df67'],
    'event:icczz':styles.icczz
  };
  const profileOf=u=>tournament[u.editionId]||styles[key(u)];
  // Never change cleat positions, stride cadence or the shared cached pose.
  function stride(u,near){
    const profile=profileOf(u);
    if(!profile||near.kick||u.gear?.stride||reduce?.matches)return near;
    const [angle,drive,beat]=profile,roll=Math.sin(near.phase+beat);
    const tilt=angle+1.4*roll;
    return {...near,lean:near.lean+tilt,neck:near.neck+.64*tilt,
      nod:near.nod+angle*.52+roll*(drive-.7)*7,swing:near.swing*drive};
  }
  function oval(c,x,y,w,h,fill){
    c.fillStyle=fill;c.beginPath();c.ellipse(x,y,w,h,0,0,tau);c.fill();
  }
  function glow(c,x,y,size,col){
    const g=c.createRadialGradient(x,y,0,x,y,size);
    g.addColorStop(0,col);g.addColorStop(1,col.slice(0,7)+'00');
    c.fillStyle=g;c.fillRect(x-size,y-size,size*2,size*2);
  }
  function glint(c,x,y,r,col){
    c.fillStyle=col;c.beginPath();c.moveTo(x,y-r);
    c.lineTo(x+r*.22,y-r*.18);c.lineTo(x+r*.78,y);c.lineTo(x+r*.22,y+r*.18);
    c.lineTo(x,y+r);c.lineTo(x-r*.22,y+r*.18);c.lineTo(x-r*.78,y);c.lineTo(x-r*.22,y-r*.18);
    c.closePath();c.fill();
  }
  // A limited weight shift around a planted boot. Keep the ball, hands and
  // shoulders in the same transform. Up close only, so tiny players stay clear.
  function motion(c,u,h,t,pose,held){
    const profile=profileOf(u);
    if(!profile||reduce?.matches||u.finish)return;
    const [,drive,beat,style,col]=profile;
    if(pose==='run'){
      if(h<76||style==='summon'&&!u.awake)return;
      c.save();c.scale(h/100,h/100);
      for(let j=0;j<4;j++){
        const age=((t/4+j*.25)%1+1)%1;
        c.globalAlpha*=1-.11*j;
        const x=-20-age*(20+16*drive),y=-5-12*Math.sin(Math.PI*age);
        if(style==='tribute'||style==='crown')glint(c,x,y,2*(1-age),col);
        else {c.fillStyle=col;c.fillRect(x,y,(style==='dash'||style==='skip'?10:3)*(1-age),1.2)}
      }
      c.restore();return;
    }
    if(pose!=='idle'&&pose!=='ready'&&pose!=='huddle')return;
    const phase=t*beat+(u.seed||0)%13;
    const lean=Math.sin(phase)*.013*drive+Math.sin(phase*2)*.003;
    c.rotate(lean);
    if(h<75||style==='summon'||held)return;
    c.save();c.scale(h/100,h/100);
    for(let j=0;j<5;j++){
      const age=((phase*.16+j*.23)%1+1)%1;
      c.globalAlpha=.75*Math.sin(Math.PI*age);
      const x=(j%2?1:-1)*(26+6*Math.sin(phase+j)),y=-10-77*age;
      if(style==='skip'||style==='dash'){
        c.fillStyle=col;c.fillRect(x,y,2+j,1.4);
      }else if(style==='tribute'||style==='sky'||style==='crown'){
        glint(c,x,y,2.3+Math.sin(phase+j),col);
      }else{
        oval(c,x,y,1.2,style==='stomp'?2.5:1.3,col);
      }
    }
    c.restore();
  }
  let atlas,queue,loaded=false;
  function ready(paint){
    if(!atlas&&typeof Image!=='undefined'){
      queue=new Set();atlas=new Image();atlas.decoding='async';
      atlas.onload=()=>{
        loaded=atlas.naturalWidth===1024&&atlas.naturalHeight===1024;
        const pending=queue;queue=null;
        if(loaded)for(const fn of pending)fn();
      };
      atlas.onerror=()=>{queue=null};
      atlas.src='art/personality.webp?v=1';
    }
    if(paint)queue?.add(paint);
    return loaded;
  }
  // Model coordinates of the hammer's *head*. Rotate about its mass instead
  // of the handle, then meet the exact hand socket used during normal play.
  function recall(c,amount,seed,drawHammer){
    if(reduce?.matches||amount>=1)return drawHammer(c,seed);
    const p=unit(amount),z=1-p;
    const X=q=>189-344*(1-q)**1.18;
    const Y=q=>-12+95*(1-q)**2-65*Math.sin(Math.PI*q);
    c.save();c.lineCap='round';
    for(let k=-1;k<=1;k++){
      c.beginPath();
      for(let j=0;j<=12;j++){
        const q=Math.max(0,p-j*.02),a=X(q),b=Y(q)+k*(3+j)+Math.sin(j*1.8+k)*3;
        if(j)c.lineTo(a,b);else c.moveTo(a,b);
      }
      c.lineWidth=k?1.35:3;c.strokeStyle=k?'#51bbffba':'#d4feff';c.stroke();
    }
    c.translate(X(p),Y(p));c.rotate(-tau*z*z);c.translate(-189,12);
    drawHammer(c,seed);
    c.restore();
  }
  // All effects below are relative to the ground under a 100-unit athlete.
  function emberBurst(c,t,x,y,col,count=17){
    if(t<0||t>1)return;
    c.save();c.globalAlpha*=1-t*t;
    for(let i=0;i<count;i++){
      const theta=tau*i/count,reach=45+23*Math.sin(i*15);
      const a=x+Math.cos(theta)*t*reach,b=y+Math.sin(theta)*t*reach*.75+25*t*t;
      if(i%3===0)glint(c,a,b,3.2*(1-t),col);
      else {c.fillStyle=i%2?col:'#fff6da';c.fillRect(a,b,1.6,2.3)}
    }
    c.restore();
  }
  function gesture(c,row,t,quiet){
    if(!ready())return false;
    const sleep=row===1;
    const f=quiet?(sleep?3:2):sleep?(t<.16?0:t<.32?1:t<.50?2:3):
      (t<.16?0:t<.31?1:t<.61?2:3);
    const tone=sleep?'#956cfc':'#ff7726';
    glow(c,0,-56,69,tone+'69');
    if(sleep){
      // A crescent fading in behind the hood.
      c.save();c.translate(-30,-82);c.rotate(-.45);
      c.fillStyle='#ffe799';c.beginPath();c.arc(0,0,15,.8,2*Math.PI-.8);
      c.bezierCurveTo(-7,-10,-7,10,15*Math.cos(.8),15*Math.sin(.8));c.fill();c.restore();
    }else if(!quiet){
      for(let j=0;j<15;j++){
        const age=(t*1.2+j*.173)%1,x=(j%2?1:-1)*(13+17*age+3*Math.sin(j+age*5));
        c.fillStyle=j%2?'#ffcd4b':'#ff6649';c.fillRect(x,-age*73,1.2,3*(1-age));
      }
    }
    c.save();c.imageSmoothingEnabled=true;
    c.drawImage(atlas,f*256,row*256,256,256,-52,-(sleep?100:99),104,104);
    c.restore();
    if(sleep&&f>=2){
      c.save();c.lineCap='round';c.lineJoin='round';
      for(let i=0;i<3;i++){
        const age=quiet?i*.33:((t-.32)*.85+i*.33)%1;
        const x=31+17*age+3*Math.sin(age*7),y=-75-40*age,w=4+5*age;
        c.globalAlpha=quiet?1:Math.min(1,5*age,6*(1-age));
        c.beginPath();c.moveTo(x,y);c.lineTo(x+w,y-w*.1);
        c.lineTo(x,y+w);c.lineTo(x+w,y+w*.88);
        c.lineWidth=3.7;c.strokeStyle='#27144d';c.stroke();
        c.lineWidth=1.9;c.strokeStyle='#c7faff';c.stroke();
      }
      c.restore();
    }else if(!sleep&&!quiet){
      // Golden bun crumbs fly out as the muzzle lifts from the bite.
      const a=ramp(t,.34,.89);
      if(a>0&&a<1)for(let j=0;j<12;j++){
        const dx=16+(j%4)*5,dy=10+23*Math.cos(j*7);
        c.fillStyle=j%3?'#ffca6a':'#ffe7a4';
        c.fillRect(14+dx*a,-65-dy*a+57*a*a,1.7,1.35);
      }
      if(t>.61)glint(c,14,-91,3*Math.sin(Math.PI*ramp(t,.61,1.1)),'#fffecd');
    }
    return true;
  }
  function drop(c,t,actor,quiet){
    // Deliberately hold and lose frames on the receiver only. The ball keeps
    // falling in real time. This gag never slows the clock, input or replay.
    const lag=!quiet&&t>.13&&t<.91;
    const f=lag?Math.floor((t-.13)*9):0;
    const offset=lag?[0,-7,6,0,9,0,-3,1][f%8]:0;
    const pose=quiet?'ready':t<.62?'sky':t<1.2?'ready':'idle';
    if(lag){
      c.save();c.globalAlpha=.32;
      actor(pose,false,-5-offset,0);
      c.restore();
    }
    actor(pose,false,offset,0);
    if(lag){
      for(let j=0;j<9;j++){
        const x=-38+((j*13+f*31)%63),y=-98+(j*53+f*19)%91;
        c.fillStyle=j%2?'#45ffffa8':'#e351edbf';c.fillRect(x,y,4+(f+j*7)%24,1.25+j%2);
      }
    }
    const p=quiet?1:ramp(t,.03,.76);
    const height=97*(1-p*p)+Math.sin(Math.PI*ramp(t,.76,1.09))*13+Math.sin(Math.PI*ramp(t,1.09,1.32))*4;
    c.save();c.translate(18+25*p,-6-height);c.rotate(quiet?0:t*8);c.scale(1.2,1.2);
    Stadium.football(c,0,0);c.restore();
    if(lag||quiet){
      c.save();c.translate(-37,-72);
      c.fillStyle='#0b132f';c.fillRect(-11,-9,21,14);
      for(let j=0;j<3;j++){
        c.fillStyle=j?'#67436e':'#ff6759';c.fillRect(-7+5*j,3-j*3,3,-4);
      }
      c.lineWidth=1.7;c.strokeStyle='#ff5c88';
      c.beginPath();c.moveTo(-8,4);c.lineTo(7,-8);c.stroke();c.restore();
    }
  }
  function drill(c,t,actor,quiet){
    const spin=quiet?0:ramp(t,.08,1.12),out=quiet?1:ramp(t,1.13,1.51);
    const depth=quiet?0:107*(ease(ramp(t,.27,1.13))-ease(out));
    const dust=quiet?.58:Math.sin(Math.PI*ramp(t,0,1.62));
    // The feet descend below a fixed turf plane. Split every dust band at
    // the player silhouette and use the same phases for both halves.
    oval(c,0,0,38*dust,7*dust,'#0d0b18');
    function wind(front){
      c.save();c.globalAlpha=dust;
      const start=front?0:Math.PI;
      for(let i=0;i<10;i++){
        const r=16+2.5*i,v=-3-i*7+Math.sin(t*24+i)*2;
        const a=spin*29-i*.85;
        c.beginPath();c.ellipse(0,v,r,4+i*.4,-.06,start,start+Math.PI);
        c.lineWidth=front?4.7:6.7;c.strokeStyle=front?'#be472fba':'#492838';c.stroke();
        for(let j=0;j<3;j++){
          const arc=a+j*tau/3;
          if((Math.sin(arc)>0)!==front)continue;
          c.beginPath();c.ellipse(0,v,r,4+i*.4,-.06,arc,arc+.58);
          c.lineWidth=j?1.8:2.4;c.strokeStyle=['#ffbf49','#ffe1a6','#ff6d31'][j];c.stroke();
        }
      }
      c.restore();
    }
    wind(false);
    c.save();c.beginPath();c.rect(-75,-143,150,143);c.clip();
    const lift=15*Math.sin(Math.PI*ramp(t,1.32,1.66));
    if(quiet||out>.8)actor('celebrate',true,0,depth-lift);
    else if(depth<101&&ready()){
      // Eight angles of one compact, toes-down pose. Four rotations, with
      // a slow wind-up and the last complete turn on the way back out.
      const i=8+Math.floor(24*spin**1.35+8*out)%8;
      c.imageSmoothingEnabled=true;
      c.drawImage(atlas,i%4*256,(i>>2)*256,256,256,-52,-100+depth-lift,104,104);
    }else if(depth<101)actor('idle',true,0,depth-lift);
    c.restore();wind(true);
    if(!quiet)for(let i=0;i<24;i++){
      const p=((t*2.3+i*.17)%1),side=i%2?1:-1;
      const x=side*(12+p*(27+i%5*5)),y=-4*p*(1-p)*(9+i%6*4)*dust;
      c.fillStyle=['#784332','#d8883c','#e5b270'][i%3];
      c.fillRect(x,y,(3+i%3)*dust,3*dust);
    }
  }
  function tribute(c,t,actor){
    if(typeof SevensPowers!=='undefined')SevensPowers.signature(c,'tribute','#ffecae',0,0,94,t*1000,1);
    for(let j=0;j<11;j++){
      const p=(j*.33+t*.16)%1;
      const x=(j%2?1:-1)*(24+24*Math.cos(j*7+p)**2),y=-118*p;
      glint(c,x,y,Math.sin(Math.PI*p)*3.7,'#fff6cf');
    }
    actor('idle',false);
  }
  // Secondary gestures echo the print on the card. Only painted during a
  // close-up, never drawn over the live defenders or their coverage tells.
  function accents(c,u,t,col){
    const id=key(u),fx=u.motif;
    if(id==='fear'||id==='storm'||id==='tasmanian')return;
    const a=age=>Math.sin(Math.PI*unit(age));
    const ring=(x,y,r,v,rotation,color,weight)=>{
      c.beginPath();c.ellipse(x,y,r,v,rotation,0,tau);
      c.lineWidth=weight;c.strokeStyle=color;c.stroke();
    };
    c.save();
    if(id==='jd11'||id==='kreck'){
      if(id==='jd11'){
        // Two different fireworks echo the night sky on his portrait.
        for(const side of [-1,1]){
          const p=ramp(t,side<0?.03:.52,side<0?1:1.52);
          for(let j=0;j<16;j++){
            const b=j*tau/16,x=side*38,y=-89-8*side;
            const r=p*(j%2?26:35);
            c.beginPath();c.moveTo(x+.67*r*Math.cos(b),y+.67*r*Math.sin(b)+7*p*p);
            c.lineTo(x+r*Math.cos(b),y+r*Math.sin(b)+13*p*p);
            c.lineWidth=1.3;c.globalAlpha=a(p);
            c.strokeStyle=j%3?'#ffba4a':side===1?'#ff5378':'#e8ffff';c.stroke();
          }
        }
      }else{
        for(let i=0;i<18;i++){
          const p=(i*.412+t*.62)%1;
          c.save();c.translate((i*37)%103-52,-126+128*p);c.rotate(i+6*t);
          c.fillStyle=i%2?'#ffa93a':'#c8ffed';c.fillRect(-1,-2,2,4);c.restore();
        }
      }
    }else if(id==='next'||id==='chazz'||id==='bench'){
      for(let i=0;i<7;i++){
        const p=(i*.37+t*.58)%1,x=(i%2?1:-1)*(29+12*Math.sin(4*p+i));
        c.globalAlpha=a(p);
        if(id==='chazz'){
          c.beginPath();c.moveTo(x,-100*p);c.lineTo(x-10,-100*p+13);
          c.lineTo(x-3,-100*p+11);c.lineTo(x-18,-100*p+28);
          c.lineWidth=1.7;c.strokeStyle=i%3?col:'#fffbbb';c.stroke();
        }else{
          c.save();c.translate(x,-113*p);c.rotate(.18*Math.sin(i+t*5));
          c.fillStyle=i%3?col:'#fff2fd';c.beginPath();c.moveTo(0,5);
          c.bezierCurveTo(-11,-2,-4,-8,0,-3);c.bezierCurveTo(4,-8,11,-2,0,5);c.fill();c.restore();
        }
      }
    }else if(id==='world'||id==='spot'||id==='eclipse'){
      for(let j=0;j<3;j++){
        const angle=t*1.7+j*2.3;
        ring(0,-56,51,11+j*4,angle,j===1?'#fcf2da9a':col+'9e',1.7);
        const x=51*Math.cos(angle),y=-56+51*Math.sin(angle);
        glow(c,x,y,9,col+'e3');oval(c,x,y,2.4,2.4,'#ffffff');
      }
    }else if(id==='live'||id==='tech'||id==='creator'||id==='glitch'){
      for(const side of [-1,1])for(const v of [-1,1]){
        const x=side*(43+6*Math.sin(t*6)),y=-56+v*50;
        c.beginPath();c.moveTo(x-side*12,y);c.lineTo(x,y);c.lineTo(x,y-v*10);
        c.lineWidth=2;c.strokeStyle=col;c.stroke();
      }
      if(id==='live'){
        glow(c,-32,-95,8,'#ff3074d9');oval(c,-32,-95,3,3,'#ff5252');
      }else{
        const y=-108+102*((t*1.08)%1);
        c.fillStyle=col+'9c';c.fillRect(-42,y,84,1.7);
      }
    }else if(id==='mai'||id==='mvp'){
      const top=-115+5*Math.cos(5*t);
      c.beginPath();c.moveTo(-11,top+6);c.lineTo(-15,top-7);c.lineTo(-6,top-2);
      c.lineTo(0,top-11);c.lineTo(6,top-2);c.lineTo(15,top-7);c.lineTo(11,top+6);
      c.closePath();c.fillStyle='#ffc342';c.fill();c.strokeStyle='#fffbc1';c.lineWidth=1.3;c.stroke();
      glint(c,0,top,4,'#fffbea');
    }else if(fx&&typeof Stadium.rune==='function'){
      // The two sides rise together on the plant, then settle at shoulder level.
      c.globalAlpha=.86;
      for(const side of [-1,1]){
        const x=side*(37+6*Math.sin(t*5+side)),y=-48-40*a(t/1.62);
        glow(c,x,y,18,col+'66');Stadium.rune(c,fx,x,y,2,col);
      }
    }
    c.restore();
  }
  function finish(c,profile,t,actor,kind,quiet){
    const [,,beat,style,col]=profile;
    const hasBall=kind!=='SACK';
    if(style==='tribute')return tribute(c,t,actor);
    if(style==='drill'&&kind==='TD')return drill(c,t,actor,quiet);
    glow(c,0,-57,67,col+'62');
    const pop=Math.sin(Math.PI*ramp(t,.20,.85));
    if(quiet){actor(hasBall?'celebrate':'block',hasBall);return}
    const hero=()=>actor(hasBall?'celebrate':'block',hasBall);
    const p=ramp(t,0,.45);
    if(!hasBall||style==='stomp'){
      if(t<.22)actor('ready',hasBall);
      else if(t<.57)actor('juke',hasBall,0,-13*Math.sin(Math.PI*ramp(t,.22,.57)));
      else hero();
      if(t>=.57){
        const wave=ramp(t,.57,1.11);
        c.save();c.globalAlpha=1-wave;
        c.beginPath();c.ellipse(0,-2,12+55*wave,4+10*wave,0,0,tau);
        c.strokeStyle=col;c.lineWidth=3;c.stroke();c.restore();
        emberBurst(c,wave,0,-18,col);
      }
    }else if(style==='sky'){
      const lift=22*Math.sin(Math.PI*ramp(t,.20,.78));
      if(t<.20)actor('run',true,-23+t*56);
      else if(t<.78)actor('sky',true,-11+11*ramp(t,.20,.78),-lift);
      else hero();
      emberBurst(c,(t-.45)/.72,16,-97,col);
    }else if(style==='cut'||style==='dash'){
      const dir=style==='cut'&&t<.45?-1:1;
      const x=style==='cut'?27*(1-ease(ramp(t,.13,.89)))*(1-2*ease(p)):-39*(1-ease(ramp(t,0,.65)));
      if(t<.77){
        c.save();c.globalAlpha=.19;actor('run',true,x-11*dir,0,dir<0);c.restore();
        actor(style==='cut'&&t>.33&&t<.56?'juke':'run',true,x,0,dir<0);
      }else hero();
      emberBurst(c,(t-.65)/.69,0,-27,col);
    }else if(style==='skip'){
      const i=Math.floor(t*8);
      const dx=[-31,-18,-9,6,16,0,-4][i]||0;
      if(i<6){
        for(let j=0;j<10;j++){
          const y=-100+(i*19+j*13)%91;
          c.fillStyle=j%3?col:'#e2ffff';c.fillRect(dx-42+(i+j*8)%37,y,18-j,1.1);
        }
        actor('juke',true,dx);
      }else hero();
      emberBurst(c,(t-.57)/.66,0,-52,col);
    }else if(style==='draw'){
      if(t<.32)actor('pass',true);
      else if(t<.96){
        actor('release',false);
        const flight=ramp(t,.32,.96);
        c.save();c.translate(34-27*flight,-82-34*Math.sin(Math.PI*flight));
        c.rotate(flight*12);Stadium.football(c,0,0);c.restore();
      }else hero();
      emberBurst(c,(t-.91)/.6,5,-82,col);
    }else if(style==='vanish'){
      for(const side of [-1,1]){
        c.save();c.globalAlpha=.37*pop;actor('celebrate',true,side*pop*25,-3,side<0);c.restore();
      }
      actor(t<.38?'juke':'celebrate',true,0,-6*pop);
      emberBurst(c,(t-.55)/.7,0,-58,col);
    }else{
      hero();
      for(let j=0;j<10;j++){
        const a=j*tau/10+t*beat;
        glint(c,43*Math.cos(a),-86+32*Math.sin(a),2+Math.sin(t*6+j),col);
      }
    }
  }
  function celebrate(c,u,kind,x,y,h,elapsed,draw,clutch=true){
    const id=key(u),profile=profileOf(u);
    if(!profile||kind==='DROP'&&!eden(u))return false;
    const quiet=!!reduce?.matches;
    const t=quiet?.95:Math.max(0,elapsed);
    const kit={...u,finish:true};
    c.save();c.translate(x,y);c.scale(h/100,h/100);
    const actor=(pose,held,dx=0,dy=0,left=false)=>draw(c,kit,dx,dy,100,quiet?0:t*14,pose,held,left);
    oval(c,0,0,33,5,'#0b132982');
    if(kind==='DROP')drop(c,t,actor,quiet);
    else if(id==='flavor'&&kind==='SACK'){
      if(!gesture(c,0,t,quiet))actor('ready',false);
    }else if(id==='sealer'&&kind==='PICK'&&clutch){
      if(!gesture(c,1,t,quiet))actor('idle',true);
    }else if(id==='storm'&&u.awake){
      kit.recall=quiet?1:ramp(t,0,.54);
      actor('celebrate',true);
    }else{
      if(!quiet)accents(c,u,t,profile[4]);
      finish(c,profile,t,actor,kind,quiet);
    }
    c.restore();return true;
  }
  function signature(c,u,x,y,elapsed,draw){
    const id=key(u),kind=id==='flavor'?'SACK':id==='sealer'?'PICK':eden(u)?'DROP':'TD';
    return celebrate(c,id==='storm'?{...u,awake:true}:u,kind,x,y,id==='storm'?89:99,elapsed,draw,true);
  }
  return {ready,signature,celebrate,motion,stride,recall};
})();
