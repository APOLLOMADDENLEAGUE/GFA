'use strict';
// Card effects are projections of play snapshots. The field, replay and
// inspection turntable share the same drawings and never mutate the cards.
const SevensPowers=(()=>{
  const tau=Math.PI*2,white='#f5ffff',blue='#7fecff';
  function line(c,col,w,...points){
    c.beginPath();c.moveTo(points[0],points[1]);
    for(let i=2;i<points.length;i+=2)c.lineTo(points[i],points[i+1]);
    c.lineWidth=w;c.strokeStyle=col;c.stroke();
  }
  function halo(c,x,y,r,color){
    const g=c.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,color);g.addColorStop(1,color.slice(0,7)+'00');
    c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2);
  }
  // Displace the midpoints of successively shorter segments. The small
  // forks leave the same path, so there's no gap as the charge changes.
  function bolt(c,x,y,u,v,width,seed){
    const dx=u-x,dy=v-y,len=Math.hypot(dx,dy);
    if(len<.01)return;
    let state=(Math.floor(seed*1009)^0x723aff)>>>0;
    const jitter=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296)-.5;
    const a=[0],n=16;
    a[n]=0;
    for(let step=n;step>=2;step/=2){
      for(let k=0;k<n;k+=step)a[k+step/2]=(a[k]+a[k+step])/2+jitter()*.32*step/n;
    }
    c.save();c.lineJoin='round';c.lineCap='round';
    c.beginPath();c.moveTo(x,y);
    for(let j=1;j<=n;j++)c.lineTo(x+dx*j/n-dy*a[j],y+dy*j/n+dx*a[j]);
    for(const [from,mid,w] of [['#247eff3d','#0775ff1a',8],['#45cbffae','#44cbff4c',2.7],[white,'#cbfaffdc',1]]){
      const color=c.createLinearGradient(x,y,u,v);
      color.addColorStop(0,from);color.addColorStop(.58,mid);color.addColorStop(1,mid.slice(0,7)+'00');
      c.strokeStyle=color;c.lineWidth=width*w;c.stroke();
    }
    if(len>width*25){
      c.beginPath();
      for(const j of [5,10]){
        const f=j===5?1:-1;
        let X=x+dx*j/n-dy*a[j],Y=y+dy*j/n+dx*a[j];
        c.moveTo(X,Y);
        for(let k=0;k<4;k++){
          const p=.035+.095*jitter(),q=f*(.035+.11*jitter());
          c.lineTo(X+=dx*p-dy*q,Y+=dy*p+dx*q);
        }
      }
      c.lineWidth=width*.54;c.strokeStyle='#a6eaffc9';c.stroke();
    }
    c.restore();
  }
  function sky(c,W,H,time,quiet){
    const t=quiet?0:time*.001;
    c.save();
    const cloud=c.createLinearGradient(0,0,0,H);
    cloud.addColorStop(0,'#040c2dfc');cloud.addColorStop(.15,'#182958bd');
    cloud.addColorStop(.49,'#15355b3d');cloud.addColorStop(1,'#14234624');
    c.fillStyle=cloud;c.fillRect(0,0,W,H);
    for(let i=0;i<10;i++){
      const x=W*(i*.12-.05)+Math.sin(t*.38+i)*H*.08;
      halo(c,x,-H*.07,H*(.15+.07*Math.cos(i*.6+t*.3)),i%2?'#273879c4':'#496195b7');
    }
    // Restrict flashes to the horizon. No full-screen strobe.
    const strike=quiet ? .3 : t%3.8;
    if(strike<.51){
      const x=(Math.floor(t/3.8)%2 ? .25 : .72)*W;
      c.globalAlpha=quiet ? .32 : 1-strike/.51;
      halo(c,x,0,H*.28,'#91daffd0');
      bolt(c,x,0,x-.04*H,H*.14,H*.003,1);
      bolt(c,x-.01*H,H*.04,x+.06*H,H*.11,H*.0016,2);
    }
    c.restore();
  }
  // A windblown foreground layer, including over normally sheltered venues.
  function rain(c,W,H,time,quiet){
    c.save();c.beginPath();
    const t=quiet?0:time/1000,count=Math.min(140,Math.ceil(W*.14)+24);
    for(let i=0;i<count;i++){
      const delta=t*(.92+(i%7)*.126),len=H*(.018+.005*(i%5));
      const x=((i*.5878-delta*.17)%1+1)%1*(W+18),y=(i*.41421+delta)%1*(H+len)-len;
      c.moveTo(x,y);c.lineTo(x-len*.21,y+len);
    }
    c.strokeStyle=quiet?'#9fe3ff35':'#bce5ff68';c.lineWidth=Math.max(.55,H*.002);c.stroke();c.restore();
  }
  function strike(c,x,y,h,time,age,quiet){
    if(age==null||age<0||age>1.25)return;
    c.save();
    const py=y-h*.65,t=quiet?0:time*.01;
    c.globalAlpha=Math.min(1,(1.25-age)*5);
    if(age<.56){
      const w=h*.032;
      const u=x+h*.29;
      bolt(c,u,0,x,py,w,Math.floor(t*.83));
      bolt(c,u*.4+x*.6,py*.5,x-h*.41,py-h*.1,w*.45,Math.floor(t*.6));
      halo(c,x,py,h*.88,'#82eeffc2');
    }
    for(let j=0;j<4;j++){
      const a=t*.58+j*tau/4;
      bolt(c,x+Math.cos(a)*h*.33,y-h*.81,x+Math.cos(a+.9)*h*.37,y-h*.18,h*.012,a);
    }
    c.restore();
  }
  let steel,waiting;
  function readyHammer(paint){
    if(!steel&&typeof Image!=='undefined'){
      steel=new Image();waiting=new Set();
      steel.decoding='async';
      steel.onload=()=>{
        const jobs=waiting;waiting=null;
        for(const run of jobs)run();
      };
      steel.onerror=()=>{waiting=null};
      steel.src='art/mjolnir.webp?v=1';
    }
    if(paint)waiting?.add(paint);
  }
  // Work in the sprite's 256px cell. The same translation, reflection and
  // rounding apply to the glove and the prop, even during a leap or spin.
  function hammer(c,seed){
    readyHammer();
    c.save();c.translate(164,19);c.rotate(.69);
    halo(c,0,-40,72,'#0a79f7b0');
    halo(c,0,-40,44,'#82edfff0');
    bolt(c,-26,-41,-124,2,1.65,seed);
    bolt(c,23,-39,110,-53,1.35,seed+3);
    bolt(c,10,-50,8,-92,1,seed+1);
    bolt(c,-20,-30,-66,24,.85,seed+2);
    // The glove covers the leather at (53, 98) on the 108 x 138 texture.
    // The silver cap peeks out just below the fist.
    if(steel?.naturalWidth)c.drawImage(steel,-29.15,-53.9,59.4,75.9);
    halo(c,-24,-52,12,'#c0faffc4');
    halo(c,26,-33,10,'#92eaffb4');
    c.restore();
  }
  // Passes, cuts and dives put the charge on the ball or fingertips.
  // Only the raised, closed fist can physically hold the hammer.
  const contact={2:[147,110],3:[53,42],4:[223,43],5:[172,31],
    6:[201,24],7:[58,92],9:[226,126],12:[225,83]};
  function stormPose(c,i,t,recall=1){
    const seed=Math.floor(t*1.4);
    if(i===11){
      if(recall<1&&typeof SevensPersonality!=='undefined')return SevensPersonality.recall(c,recall,seed,hammer);
      return hammer(c,seed);
    }
    if(!contact[i])return;
    const [x,y]=contact[i],side=x>128?1:-1;
    halo(c,x,y,48,'#4fcfffea');
    bolt(c,x,y,x+54*side,y-20,1.45,seed);
    bolt(c,x,y,x+43*side,y+39,1.1,seed+2);
    bolt(c,x,y,x-26*side,y-38,1,seed+3);
  }
  function flight(c,x,y,h,time,dir,air){
    c.save();c.translate(x,y);c.scale(dir*h/100,h/100);
    const seed=Math.floor(time/140);
    for(const [u,v] of [[20,-7],[-28,-8],[-22,-21]]){
      bolt(c,u,v,u-41*air,v+24*air,.81,u+seed);
    }
    c.restore();
  }
  const stormEyes=[
    [138,36,153,38],[181,40,198,44],[150,39,167,42],[122,37,138,40],
    [119,36,134,39],[114,41,128,42],[133,52,147,52],[129,40,146,44],
    [148,41,164,45],[176,99,190,101],[136,32,150,33],[115,49,130,49],
    [172,76,186,76],[161,50,177,54],[168,36,183,39],[163,35,177,39],[111,109,164,116]
  ];
  function stormDetails(c,i,t){
    if(i===11)halo(c,170,10,23,'#67c7ff5c');
    if(contact[i]){
      const [u,v]=contact[i];
      halo(c,u,v-14,24,'#5bc8ff59');
    }
    const [x,y,a,b]=stormEyes[i],seed=Math.floor(t*1.4);
    c.save();c.translate(x,y);c.rotate(Math.atan2(b-y,a-x));
    const scale=Math.hypot(a-x,b-y)/16;
    c.scale(scale,scale);
    bolt(c,0,0,-27,-3+Math.sin(t*3)*5,.92,seed+5);
    bolt(c,16,0,31,-8+Math.sin(t*2)*3,.72,seed);
    for(const dx of [0,16]){
      halo(c,dx,0,8,'#007bfffa');
      halo(c,dx,0,6,'#83fbfffb');
      c.beginPath();c.ellipse(dx,0,dx?2.7:3.8,1.38,dx?-.24:.19,0,tau);
      c.fillStyle=white;c.fill();
    }
    c.restore();
  }
  function cyclone(c,x,y,h,time,front){
    c.save();c.translate(x,y);c.scale(h/100,h/100);
    const t=time*.009;
    // Draw the far halves of the bands behind the player and the near
    // halves across the body. More radius at the shoulder, tight at turf.
    const start=front?0:Math.PI;
    for(let i=0;i<13;i++){
      const f=i/12,w=12+40*f+Math.cos(t+i)*2;
      const u=Math.cos(t*.59-f*3)*7,v=-4-f*98;
      const a=t*(1.06-f*.3)-f*9;
      c.beginPath();c.ellipse(u,v,w,4+7*f,.12,start,start+Math.PI);
      c.lineWidth=front?8:11;c.strokeStyle=front?'#622936b5':'#301937e6';c.stroke();
      for(let j=0;j<3;j++){
        const p=(a+2*j)%tau;
        if((Math.sin(p)>0)!==front)continue;
        c.beginPath();c.ellipse(u,v,w,4+7*f,.12,p,p+.83);
        c.strokeStyle=['#ffd272','#ff613d','#fff4db'][j];c.lineWidth=1.5+2*f;c.stroke();
      }
      if(front&&i%2===0){
        c.fillStyle=i%4?'#e7bd76':'#ffd8ad';
        c.fillRect(u+Math.sin(a)*w*1.44,v+Math.cos(a)*9,5,2);
      }
    }
    c.restore();
  }
  function lock(c,x,y,h,f,t){
    c.save();c.translate(x,y-h*.51);c.scale(h/100,h/100);
    halo(c,0,0,62,'#8639ddd4');
    for(let j=0;j<2;j++){
      const a=t/240+Math.PI*j,r=39-19*f;
      c.beginPath();c.arc(0,0,r,a,a+2.54);c.strokeStyle=j?'#82f6ff':'#d4baff';c.lineWidth=3;c.stroke();
    }
    for(const dx of [-1,1]){
      const u=dx*(52-f*30);
      line(c,'#daabff',3,u,-16,u+dx*10,-16,u+dx*10,16,u,16);
    }
    c.restore();
  }
  function label(c,x,y,h,fps){
    const size=Math.max(10,h*.21),w=size*(fps>=100?4.56:4);
    c.save();c.translate(x,y);
    c.fillStyle='#07152ff5';c.fillRect(-w/2,-size*.67,w,size*1.36);
    c.fillStyle=blue;c.fillRect(-w/2,size*.6,w,size*.1);
    c.textAlign='center';c.textBaseline='middle';
    c.font='900 '+size+'px "Barlow Condensed", sans-serif';
    c.fillStyle=fps>30?'#87ffc4':white;
    c.fillText(fps+' FPS',0,0,w-4);c.restore();
  }
  function counters(c,rows,h,W){
    const size=h*.21;
    rows.sort((a,b)=>a.x-b.x);
    let prev=null;
    for(const row of rows){
      row.w=size*(row.fps>=100?4.56:4);
      row.x=Math.max(row.w/2,Math.min(W-row.w/2,row.x));
      if(prev&&Math.abs(row.y-prev.y)<size*1.55){
        const gap=(row.w+prev.w)/2+2;
        if(row.x-prev.x<gap){
          prev.x=Math.max(prev.w/2,Math.min(W-row.w/2-gap,(prev.x+row.x-gap)/2));
          row.x=prev.x+gap;
        }
      }
      prev=row;
    }
    for(const {x,y,fps} of rows)label(c,x,y,h,fps);
  }
  function trail(c,t){
    c.save();
    for(let i=0;i<3;i++)bolt(c,0,i*2-2,-38+i*5,Math.sin(t*.017+i)*7,i===0?1.1:.62,Math.floor(t/100)+i);
    c.restore();
  }
  // Each signature adds a hand-designed silhouette behind its athlete.
  function signature(c,fx,col,x,y,h,time,dir){
    c.save();c.translate(x,y);c.scale(dir*h/100,h/100);
    const t=time/440;
    if(fx==='tribute'){
      halo(c,0,-65,80,'#ffe4a55c');
      for(const side of [-1,1])for(let i=0;i<7;i++){
        const u=(60-i*3)*side,v=-110+i*9+Math.sin(t*.6)*4;
        c.beginPath();c.moveTo(side*7,-46);c.quadraticCurveTo(side*39,-62+i*3,u,v);
        c.quadraticCurveTo(u+side*4,v+21,side*11,-39);c.fillStyle=i%2?'#ffde91c9':'#fff9dbc9';c.fill();
      }
    }else if(fx==='flame'){
      for(let i=0;i<15;i++){
        const u=(i-7)*6,h=20+Math.abs(u)*1.4+15*Math.sin(t*4+i);
        for(let j=0;j<2;j++){
          c.beginPath();c.moveTo(u-12,0);c.quadraticCurveTo(u-8,-h*.7,u+Math.sin(t*3+i)*11,-h*(1-j*.36));
          c.lineTo(u+11,0);c.fillStyle=j?'#ffc95dcc':'#ff4f21bf';c.fill();
        }
      }
    }else if(fx==='tech'||fx==='frames'){
      for(let j=0;j<5;j++){
        const u=((j*16+t*18)%78)-62,v=-19-j*15;
        line(c,col,2,u-18,v+12,u,v+12,u+12,v,u+47,v);
        c.fillStyle=white;c.fillRect(u+46,v-2,4,4);
      }
    }else if(['next','jd11','mile','philly','fangs'].includes(fx)){
      for(const s of [-1,1])for(let j=0;j<3;j++){
        const u=(29+8*j+4*Math.sin(t*2.3+j))*s;
        if(fx==='fangs')line(c,col,5,u,-89,u*.9,-49,u*.6,-42);
        else if(fx==='philly')line(c,col,6,u-5,-8,u-5,-80+j*13,u+5,-80+j*13,u+5,-8);
        else if(fx==='jd11')line(c,j===1?white:col,5,u+8,-79,u-18,-23);
        else line(c,j===1?white:col,4,u-7,-69,u+6,-50,u-7,-31);
      }
    }
    c.restore();
  }
  // Triggered by state transitions only. Replays and late packets never
  // start their own thunder track. A single short, filtered noise burst.
  function thunder(ctx,hit){
    if(!ctx||ctx.state!=='running')return;
    const len=hit?1.52:1.08;
    const noise=ctx.createBuffer(1,Math.round(ctx.sampleRate*len),ctx.sampleRate);
    const samples=noise.getChannelData(0);
    for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1;
    const src=ctx.createBufferSource(),low=ctx.createBiquadFilter(),gain=ctx.createGain();
    const t=ctx.currentTime;
    src.buffer=noise;low.type='lowpass';
    low.frequency.setValueAtTime(hit?2600:670,t);
    low.frequency.exponentialRampToValueAtTime(190,t+.18);
    low.frequency.exponentialRampToValueAtTime(78,t+len);
    const env=gain.gain;
    env.setValueAtTime(.0001,t);env.linearRampToValueAtTime(hit ? .33 : .18,t+.012);
    env.exponentialRampToValueAtTime(.12,t+.19);env.linearRampToValueAtTime(.26,t+.31);
    env.exponentialRampToValueAtTime(.0001,t+len);
    src.connect(low).connect(gain).connect(ctx.destination);src.start(t);
  }
  return {sky,rain,strike,readyHammer,stormPose,stormDetails,flight,cyclone,lock,label,counters,trail,signature,thunder};
})();
