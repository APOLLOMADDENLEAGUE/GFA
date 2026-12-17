'use strict';
// Visuals only. Precipitation and crosswind always come from the same server
// frame as the play, including when scrubbing a highlight.
const SevensAtmosphere=(()=>{
  const wrap=(x,n)=>x-n*Math.floor(x/n);
  // Stable samples keep particles and turf detail from flickering between ticks.
  let seed=781;
  function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
  const drops=Array.from({length:400},()=>({u:random(),v:random(),phase:random()*6.28,speed:.65+.7*random()}));

  // Small, lazily baked surfaces shared by the game and replay cameras.
  const textures=new Map();
  function texture(id,w,h,paint){
    if(!textures.has(id)){
      seed=3181+w+h; // Stable regardless of which weather arrived first.
      const tile=document.createElement('canvas');
      tile.width=w;tile.height=h;
      paint(tile.getContext('2d'),w,h);
      textures.set(id,tile);
    }
    return textures.get(id);
  }
  function frost(c,w,h){
    c.fillStyle='#cbe5ff73';c.fillRect(0,0,w,h);
    // Wind-packed banks outside the hashes and scuffed patches between them.
    for(let x=0;x<w;x+=2){
      for(const edge of [0,h]){
        const depth=5+4*Math.sin(x*.045+edge)+2*Math.cos(x*.133)+random()*5;
        c.fillStyle='#e7f8ff80';c.fillRect(x,edge,2,edge?-depth:depth);
      }
    }
    for(let i=0;i<1200;i++){
      const x=random()*w,y=random()*h;
      c.fillStyle=i%4?'#f5ffff4d':'#153a6638';
      for(let j=0;j<6;j++)c.fillRect(x+(random()-.5)*19|0,y+(random()-.5)*9|0,1+(random()*6|0),1+(j&1));
    }
  }
  function sheen(c,w,h){
    c.fillStyle='#06144665';c.fillRect(0,0,w,h);
    for(let i=0;i<180;i++){
      const x=random()*w,y=random()*h;
      // The brightest reflected light runs under the floodlight banks.
      const light=.42+.58*Math.cos(x*.024)**4;
      for(let j=0;j<13;j++){
        const width=Math.floor(3+random()*(13-j*.8));
        c.fillStyle=j%3?'#8ee3ff':'#081c43';
        c.globalAlpha=(.09+random()*.29)*light;
        c.fillRect(x-width*.5+random()*6|0,y+j*1.15|0,width,1);
      }
    }
  }
  function ripple(c,w,h){
    // Broken caustic lines through a jittered triangular mesh.
    let prev=[];
    for(let row=-1;row<17;row++){
      const points=[];
      for(let j=-1;j<29;j++){
        const x=(j+(row&1)*.5+(random()-.5)*.8)*w/26;
        const y=(row+(random()-.5)*.9)*h/14;
        const other=random()>.42?prev[j+(row&1)]:points[j];
        if(other){
          c.beginPath();c.moveTo(...other);
          c.quadraticCurveTo((other[0]+x)/2+random()*14-7,(other[1]+y)/2+random()*9-4,x,y);
          c.strokeStyle='#adfcff';c.lineWidth=1+random()*.75;c.globalAlpha=.32+random()*.55;c.stroke();
          c.lineWidth=5;c.globalAlpha=.15;c.stroke();
        }
        points.push([x,y]);
      }
      prev=points;
    }
  }
  function mist(c,w,h){
    for(let j=0;j<20;j++){
      const x=w*(.24+random()*.52),y=h*(.35+random()*.3),d=h*(.16+.17*random());
      const cloud=c.createRadialGradient(x,y,0,x,y,d);
      cloud.addColorStop(0,'#daf2ffa3');cloud.addColorStop(1,'#daf2ff00');
      c.fillStyle=cloud;c.fillRect(x-d,y-d,2*d,2*d);
    }
  }
  function bubble(c){
    c.fillStyle='#aeffff';c.fillRect(2,0,4,1);c.fillRect(1,1,2,2);c.fillRect(0,2,1,4);
    c.fillStyle='#73eaff';c.fillRect(2,7,4,1);c.fillRect(6,6,1,1);c.fillRect(7,2,1,4);
    c.fillStyle='#fff';c.fillRect(2,1,2,1);c.fillRect(5,5,1,1);
  }

  function create(venue,reduceMotion,mode){
    const reef=venue==='reef',moon=venue==='moon';
    let drift=0,lastTime;
    const tracks=[],anchors=[];
    // Placekicks use a low camera. Keep cloud cover behind the uprights.
    function sky(c,{g,W,H,now}){
      const {label,amount=0,snow}=g.weather||{};
      const artW=Math.max(W,3*H);
      SevensDestinations.skyline(c,venue,{x:(W-artW)/2,y:(H-artW/3)*.32,width:artW,height:artW/3},now,mode);
      const haze=label==='Mist';
      if(!amount&&!haze)return;
      c.save();
      const fill=c.createLinearGradient(0,0,0,H*.62);
      if(reef||moon){
        fill.addColorStop(0,reef?'#062746':'#2c1853');
        fill.addColorStop(.62,reef?'#07465788':'#10285275');
        c.globalAlpha=haze?.22:amount*.52;
      }else{
        fill.addColorStop(0,snow||haze?'#7897ba':'#151a46');
        fill.addColorStop(.34,snow||haze?'#86a6c2e8':'#25275be0');
        fill.addColorStop(.76,'#687eb18a');
        c.globalAlpha=haze?.71:.86*Math.sqrt(amount);
      }
      fill.addColorStop(1,'#18234800');
      c.fillStyle=fill;c.fillRect(0,0,W,H*.62);
      if(!moon&&!reef){
        const plume=texture('mist',256,96,mist);
        const t=reduceMotion?0:now*.000025;
        c.globalAlpha*=haze?.58:.27;
        for(let i=0;i<3;i++)c.drawImage(plume,W*(wrap(t+i*.64,2)-1),H*(.09*i-.1),W,H*.4);
      }
      c.restore();
    }
    function cleats(c,{g,now,X,Y,k,v},amount,snow){
      if(reduceMotion)return;
      if(g.stage!=='live'||!g.o||!g.d||(!reef&&!moon&&!amount)){
        anchors.length=tracks.length=0;
        return;
      }
      // Only a moving player disturbs the playing surface. Sample in yards
      // so panning the camera never invents a trail under a stationary player.
      for(let i=0;i<14;i++){
        if(i===g.bench||(g.drill==='duel'&&i!==0&&i!==1&&i!==8))continue;
        const p=i<7?g.o[i]:g.d[i-7],q=anchors[i];
        if(!p)continue;
        const dx=q?p[0]-q[0]:0,dy=q?p[1]-q[1]:0;
        const distance=dx*dx+dy*dy;
        if(q&&distance<1+.8*drops[i].v)continue;
        anchors[i]=p;
        if(distance>0&&distance<9)tracks.push({x:q[0],y:q[1],dx,dy,at:now});
      }
      const life=snow?980:350;
      while(tracks.length>60||tracks.length&&now-tracks[0].at>life)tracks.shift();
      const z=Math.max(1,Math.min(k,v)*.21);
      for(const p of tracks){
        const t=(now-p.at)/life,x=X(p.x),y=Y(p.y);
        if(x<-20||x>c.canvas.width+20)continue;
        c.fillStyle=snow?'#0c3157':'#cbf8ff';c.globalAlpha=(1-t)*(snow?.35:.22);
        c.fillRect(x-z*2,y,z*4,z);
        c.fillStyle=moon?'#ffe2b8':'#edffff';c.globalAlpha=(1-t)*.64;
        for(let j=-1;j<2;j++){
          c.fillRect(x-t*p.dx*k*.45+t*j*z*4,y-t*p.dy*v*.45-4*t*(1-t)*z*(j?2:4),z,z);
        }
      }
    }
    function ground(c,ctx){
      const {g,now,W,X,Y,k,v}=ctx,w=g.weather||{},a=w.amount||0;
      const t=reduceMotion?0:now*.001;
      const top=Y(0),h=v*50,x=X(-10),width=120*k;
      c.save();
      c.beginPath();c.rect(x,top,width,h);c.clip();
      SevensDestinations.accent(c,venue,mode,ctx,reduceMotion);
      if(reef){
        // Submerged turf catches wavering caustics, never puddles.
        const web=texture('ripple',700,192,ripple);
        c.globalAlpha=(.27+.036*Math.sin(t*1.9))*(1-a*.55);
        c.drawImage(web,x-k*(4+3*Math.sin(t*.37)),top-v*(3+2*Math.cos(t*.6)),width+k*(8+2*Math.sin(t*.54)),h+v*6);
      }else if(a&&w.snow){
        c.globalAlpha=a*.81;
        c.drawImage(texture('frost',840,220,frost),x,top,width,h);
      }else if(a&&w.rain&&!moon){
        c.globalAlpha=a*.81;
        c.drawImage(texture('sheen',840,220,sheen),x,top,width,h);
      }
      if(w.rain&&!moon&&!reef){
        // Rain impacts stay fixed to the turf as the camera follows the runner.
        c.strokeStyle='#bffaff';c.lineWidth=1.2;
        for(let i=0;i<Math.round(a*78);i++){
          const {u,v:row,phase}=drops[i],sx=X(u*120-10),sy=Y(row*50);
          if(sx<-15||sx>W+15)continue;
          const radius=wrap(t*2.3+phase,1);
          c.globalAlpha=(1-radius)*.63;
          c.beginPath();c.ellipse(sx,sy,1+radius*12,1+radius*3,0,0,6.28);c.stroke();
          if(radius<.3)c.fillRect(sx,sy-3,2,3);
        }
      }
      cleats(c,ctx,a,w.snow);
      c.restore();
    }
    function light(c,W,H,t,power){
      const beam=c.createLinearGradient(0,0,0,H);
      beam.addColorStop(0,reef?'#94feff':'#ffe9a2');beam.addColorStop(1,'#fff2c400');
      c.fillStyle=beam;
      for(let i=0;i<6;i++){
        const x=W*(.12+.16*i+.032*Math.sin(t*.23+i*2));
        const span=W*(i%2?.025:.089),shift=reef?-H*(.31+Math.sin(t*.3+i)*.03):(x-W*.5)*.66;
        c.globalAlpha=power*[.42,.88,1,.6,.28,.74][i];
        c.beginPath();c.moveTo(x,0);c.lineTo(x+span,0);
        c.lineTo(x+shift+span*1.6,H);c.lineTo(x+shift,H);c.fill();
      }
    }
    function overlay(c,{g,now,W,H,place}){
      const {rain,snow,amount:a=0,wind=0,label}=g.weather||{};
      const t=reduceMotion?0:now*.001;
      // Integrate crosswind rather than multiplying by page uptime. A small
      // shift in the live forecast should not teleport the whole snow layer.
      if(lastTime!==undefined)drift+=wind*Math.max(0,Math.min(.1,t-lastTime));
      lastTime=t;
      c.save();
      if(reef||label==='Sunny'&&!moon)light(c,W,H,t,reef?.18-a*.12:.098);
      if(label==='Mist'||snow&&a>.65){
        const plume=texture('mist',256,96,mist);
        c.globalAlpha=label==='Mist'?.29:(a-.65)*.49;
        for(let j=0;j<4;j++){
          const x=W*(wrap(j*.52+.029*t+drift*.1,2)-1);
          c.drawImage(plume,x,H*(j*.39%1-.19),W,H*.38);
        }
      }
      if(a){
        c.fillStyle=snow?'#d0efff':moon?'#4b278a':'#0d1841';
        c.globalAlpha=(snow?.095:reef?.24:.14)*a;c.fillRect(0,0,W,H);
      }
      const density=Math.min(1,(W+H)/2100)*(place?.58:1);
      if(rain&&!reef){
        // Batch near and distant streaks into three paths.
        for(let z=0;z<3;z++){
          const speed=(450+z*180)*(moon?1.4:1);
          c.strokeStyle=moon?['#95d7ff','#d7c0ff','#ffe8aa'][z]:'#ccf4ff';
          c.lineWidth=1+z*.55;c.globalAlpha=.26+z*.105;
          c.beginPath();
          const count=Math.min(133,Math.ceil((8+a*(moon?40:116))*density));
          for(let i=0;i<count;i++){
            const p=drops[i*3+z],len=(7+z*5)*p.speed*(moon?1.65:1);
            const x=wrap(p.u*W+(moon?-t*.74:drift*.62)*speed*p.speed,W+46)-23;
            const y=wrap(p.v*H+speed*t*p.speed,H+40)-40;
            c.moveTo(x,y);c.lineTo(x+(moon?-.74:wind*.62)*len,y+len);
          }
          c.stroke();
        }
      }
      const ambient=reef?55:moon?29:0;
      const gust=snow?18+320*a:reef&&rain?92*a:label==='Breezy'?21:0;
      const count=Math.min(drops.length,Math.ceil(density*(ambient+gust)));
      const ring=reef&&texture('bubble',8,8,bubble);
      for(let i=0;i<count;i++){
        const p=drops[i],z=1+i%3;
        const rising=reef&&i%4===0;
        const speed=p.speed*(snow?46+27*z:14+8*z);
        const x=wrap(p.u*W+drift*speed*(snow?3.6:4.5)+10*Math.sin(t*1.8+p.phase),W+16)-8;
        const y=wrap(p.v*H+speed*t*(rising?-1.5:snow?1:moon?.18:.44),H+16)-8;
        c.globalAlpha=(.19+z*.13)*(.86+.14*Math.sin(t*3+p.phase));
        if(rising){
          const size=z*3+2;c.drawImage(ring,x,y,size,size);
        }else if(snow){
          c.fillStyle='#f5ffff';c.fillRect(x,y,z+1,z+1);
          if(a>.74&&i%4===1)c.fillRect(x,y+1,z*4,1);
        }else{
          c.fillStyle=moon?'#ffe3b1':reef?'#acffff':'#eeffb3';
          c.fillRect(x,y,z,z);
          if(moon&&i%5===1){c.fillRect(x-3,y,8,1);c.fillRect(x,y-3,1,8)}
          if(!reef&&!moon)c.fillRect(x+z,y+1,z,1);
        }
      }
      c.restore();
    }
    return {ground,sky,overlay};
  }
  return {create};
})();
window.SevensAtmosphere=SevensAtmosphere;
