'use strict';
// Each field uses the same football sprites as Sevens. The environment is
// painted once per aspect ratio, with moving players and effects on top.
const ArcadeArt=(()=>{
  const ink='#08112b',gold='#ffdf53',snow='#f7faff',mint='#58ffd0',pink='#ff5779';
  const mix=(a,b,n)=>a+n*(b-a),clamp=(n,a=0,b=1)=>Math.max(a,Math.min(b,n));
  const ease=n=>1-(1-clamp(n))**3,frac=n=>n-Math.floor(n);
  const colors={dash:'#ffbc42',kick:'#5ffadc',read:'#d7adff'};
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  function block(c,x,y,w,h,color){
    c.fillStyle=color;c.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h));
  }
  function line(c,points,color,width=2,dash=[]){
    c.strokeStyle=color;c.lineWidth=width;c.beginPath();c.setLineDash(dash);
    points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.stroke();c.setLineDash([]);
  }
  function oval(c,x,y,w,h,color){
    c.fillStyle=color;c.beginPath();c.ellipse(x,y,w,h,0,0,2*Math.PI);c.fill();
  }
  function glow(c,x,y,size,rgb){
    const g=c.createRadialGradient(x,y,0,x,y,size);g.addColorStop(0,rgb+'cb');g.addColorStop(1,rgb+'00');
    block(c,x-size,y-size,size*2,size*2,g);
  }
  function text(c,s,x,y,size,col=snow,max=1000){
    c.fillStyle=col;c.font='900 '+size+'px "Barlow Condensed",Arial,sans-serif';
    c.textAlign='center';c.textBaseline='middle';c.fillText(s,x,y,max);
  }
  function football(c,x,y,r,rotation=-.5){
    c.save();c.translate(x,y);c.rotate(rotation);c.scale(r/7,r/7);Stadium.football(c,0,0);c.restore();
  }
  function runner(c,kit,x,y,h,index,pose='run',held=false,flip=false){
    oval(c,x,y,h*.38,h*.065,'#030e3173');
    Stadium.drawPlayer(c,kit,x,y,h,index,pose,held,flip);
  }
  function uniform(side,i){
    const card=L.cards[side.cards?.[i]];
    return Stadium.uniform(side.team||'pink-kangaroos',side.away,side.gear?.[i],card?.num||(i?10+i:7),card?.ovr,card?.foil,card);
  }
  function tag(c,txt,x,y,w,h,color=ink,fg=snow){
    block(c,x-w/2+3,y-h/2+3,w,h,'#05081777');
    block(c,x-w/2,y-h/2,w,h,color);
    text(c,txt,x,y+1,h*.78,fg,w-8);
  }
  function glitter(c,t,x,y){
    for(let i=0;i<24;i++){
      const q=frac(t*1.36+i*.131),angle=i*17;
      const dx=Math.sin(angle)*q*100,dy=Math.cos(angle)*q*85;
      c.globalAlpha=1-q;block(c,x+dx,y+dy,3+i%5,4,[gold,mint,snow,pink][i%4]);
    }
    c.globalAlpha=1;
  }
  function posts(c,x,base,cross,width,height){
    const r=clamp(width*.075,5,15);
    for(const [offset,col,thick] of [[2,ink,r+4],[0,'#ffb81a',r],[0,'#fff269',r*.55]]){
      const a=x+offset;
      line(c,[[a,base],[a,cross]],col,thick);
      line(c,[[a-width,cross-height],[a-width,cross],[a+width,cross],[a+width,cross-height]],col,thick);
    }
    block(c,x-r*1.4,base-(base-cross)*.6,2.8*r,(base-cross)*.6,ink);
    block(c,x-r,base-(base-cross)*.56,r*.5,(base-cross)*.53,'#33518b');
  }
  function stripes(c,w,h,t,col){
    for(let i=0;i<46;i++){
      const a=frac(i*.773-t*(.11+i%5*.048));
      block(c,a*w,h*frac(i*.197),4+(i%11)*3,1+i%3,i%2?col+'73':'#ffffff4a');
    }
  }
  function sky(w,h,k){
    const img=document.createElement('canvas');
    img.height=260;img.width=Math.max(320,Math.round(260*w/h));
    const a=img.getContext('2d'),W=img.width;
    Stadium.skyline(a,W,260);
    if(k!=='dash'){
      a.globalCompositeOperation='hard-light';
      block(a,0,0,W,260,k==='kick'?'#004381cc':'#540eabad');
      a.globalCompositeOperation='source-over';
      for(const x of [.085,.52,.923])glow(a,W*x,62,52,k==='kick'?'#a3ffff':'#fbb4ff');
    }
    return img;
  }
  function canvasScene(canvas,k,draw){
    let backdrop,ratio,ctx=canvas.getContext('2d'),w,h;
    return (...args)=>{
      const width=canvas.clientWidth,height=canvas.clientHeight;
      if(!width||!height)return;
      if(width/height!==ratio){
        ratio=width/height;h=400;w=h*ratio;
        const scale=Math.min(2,devicePixelRatio,1500/width,900/height);
        canvas.width=Math.round(width*scale);canvas.height=Math.round(height*scale);
        ctx.setTransform(canvas.width/w,0,0,canvas.height/h,0,0);ctx.imageSmoothingEnabled=false;
        backdrop=sky(w,400,k);
      }
      ctx.save();draw(ctx,w,h,backdrop,...args);ctx.restore();
    };
  }
  function cover(canvas,k,side){
    const kit=uniform(side,k==='dash'?1:0);
    return canvasScene(canvas,k,(c,w,h,b,t)=>{
      if(reduce.matches)t=.6;
      const x=w*.768,d=Math.min(h*.74,w*.405),y=h*.91;
      c.drawImage(b,0,0,w,h);
      if(k==='kick'){
        posts(c,w*.92,h*.8,h*.43,w*.069,h*.35);
        football(c,x+.26*d,y-.24*d,d*.109,t*3);
      }else if(k==='read'){
        for(const offset of [0,.07]){
          line(c,[[w*.52,h],[w*(.69+offset),h*.48],[w*(.85+offset),h*.48],[w*(.85+offset),h*.12]],offset?'#fcb8ff9c':'#75fbfbbb',6,[19,10]);
        }
        text(c,'×',w*.92,33,56,gold);
      }else{
        for(let i=0;i<5;i++)block(c,0,h*(.755+.06*i),w,4,'#ffe7a581');
        stripes(c,w,h,t,gold);
      }
      glow(c,x,y-d*.51,d*.72,colors[k]);
      const bob=Math.sin(t*3)*3;
      runner(c,kit,x-(k==='kick'?d*.12:0),y+bob,d,k==='kick'?6:k==='dash'?t*12:0,
          {dash:'run',kick:'kick',read:'pass'}[k],k==='read');
      const grad=c.createLinearGradient(0,0,w*.8,0);
      grad.addColorStop(0,'#050b23f8');grad.addColorStop(.55,'#080f2dbf');grad.addColorStop(1,'#050d2c00');
      block(c,0,0,w,h,grad);
    });
  }
  function race(c,w,h,b,g,fx,kits){
    const {time,t,dist,speed}=fx;
    const yds=(w*.8)/40;
    c.drawImage(b,-w*.065*dist[0]/40,-12,w*1.07,294);
    for(let j=0;j<2;j++){
      const y=177+104*j;
      block(c,0,y,w,104,j?'#146092':'#174871');
      block(c,0,y,w,3,'#9ad9eb');block(c,0,y+4,w,3,'#061e45');
      for(let i=0;i<=40;i++){
        const x=.1*w+i*yds;
        block(c,x,y+6,i%5?1:2,i%5?12:97,'#c5e4fd55');
        if(i%10===0&&i<40&&j===0)text(c,i||'START',x,155,24,snow,.15*w);
      }
    }
    for(let i=0;i<21;i++)for(let j=0;j<2;j++)block(c,.90*w+j*10,177+i*10,10,10,(i+j)%2?snow:ink);
    tag(c,'40',w*.9+8,152,51,30,gold,ink);
    block(c,0,386,w,15,ink);block(c,0,386,w,3,mint);
    for(let i=1;i>=0;i--){
      const x=.1*w+yds*dist[i],y=i?269:375,v=speed[i],running=v>.43;
      const size=Math.min(79,w*.135);
      if(i===1&&g.solo)c.globalAlpha=.57;
      if(running&&!reduce.matches){
        for(let n=0;n<10;n++){
          const a=frac(t*(1+n%3)+n*.313);
          block(c,x-size*.3-a*size*.94,y-4-(n*7)%(size*.75),size*.3*(1-a),3,i?'#7ddcfa':'#ffe772');
        }
      }
      runner(c,kits[i],x,y,size,dist[i]*2.8,running?'run':'idle',false);
      c.globalAlpha=1;
      const name=i?fx.rival:'YOU';
      tag(c,name,clamp(x,61,w-61),y-size-11,clamp(name.length*13+21,54,120),23,i?ink:gold,i?snow:ink);
    }
    if(time<.59){
      const txt=time<0?Math.ceil(-time):'GO!';
      tag(c,txt,w*.5,72,116,76,ink,time<0?snow:gold);
    }else if(dist[0]>=39.9)glitter(c,t,w*.90,330);
    else if(fx.streak>=5)tag(c,fx.streak+' CLEAN',w*.5,65,147,41,ink,gold);
    if(fx.bad)block(c,0,0,w,400,'#ff24432b');
  }
  function turf(c,w,k){
    const top=k==='kick'?209:70;
    const scale=Math.min(w/710,1.3);
    for(let i=0;i<8;i++){
      const y=top+(400-top)*(i/8)**1.46,y2=top+(400-top)*((i+1)/8)**1.46;
      block(c,0,y,w,y2-y+1,i%2?'#147958':'#186d53');
      block(c,0,y,w,2,'#edfff766');
      const r=(y-top)/(400-top);
      for(const f of [-1,1]){
        block(c,w*(.5+f*(.12+r*.12)),y-1,scale*10,3,'#ccfff987');
        if(i%2===1)text(c,40-5*(i+1),w*(.5+f*(.35+.09*r)),y+12,18*scale,'#bcf7daa3');
      }
    }
    for(const i of [-1,1])line(c,[[w*(.5+i*.37),top],[w*(.5+i*.585),400]],'#f3fff8',5);
    block(c,0,top-5,w,6,'#dcf8eb');
    block(c,0,top-24,w,19,ink);
    for(let i=-1;i<2;i++)text(c,'G F A    •    A R C A D E',w*(.5+.34*i),top-14,14,'#a4b6ff',w*.29);
  }
  function kick(c,w,h,b,g,fx,kits){
    c.drawImage(b,0,0,w,268);
    turf(c,w,'kick');
    const {t,age,aim,time}=fx,mid=w/2,scale=Math.min(w*.40,360);
    const cross=155,half=scale*g.width;
    const result=g.result,shot=result?.mark!=null;
    const d=shot?clamp((age-.23)/.70):0;
    const start=mid,origin=349;
    const aimX=mid+scale*(shot?result.aim:aim);
    const ballX=mix(start,aimX,d)+scale*(shot?result.mark-result.aim:0)*d*d;
    const short=result?.label==='Short',land=short?239:100;
    const ballY=mix(origin,land,d)-4*d*(1-d)*(short?69:121);
    posts(c,mid,229,cross,half,124);
    // A single gauge tick is the displacement of one unit of crosswind.
    for(let i=-7;i<=7;i++){
      const x=mid+scale*i*.12;
      block(c,x-1,161,3,i===0?16:8,'#fffcd8');
    }
    for(const sign of [-1,1]){
      const x=mid+sign*half;
      for(let j=0;j<7;j++)block(c,x+Math.sign(g.wind)*j*4,32+Math.sin(t*9-j)*2,5,8-j*.78,'#ff474d');
    }
    if(!result){
      const y=110;
      line(c,[[mid,origin],[aimX,y]],'#f8ffdfce',3,[7,7]);
      oval(c,aimX,y,12,12,ink);oval(c,aimX,y,9,9,mint);oval(c,aimX,y,5,5,ink);
      for(const m of [-1,1])block(c,aimX+m*14-3,y-1,7,3,mint);
    }
    const stride=shot?ease(age/.23):0;
    const playerX=mid-79+stride*44;
    runner(c,kits[0],playerX,367,99,shot?clamp(Math.round(age*27),0,7):0,shot?'kick':'idle');
    if(!shot)block(c,mid-10,361,20,4,ink);
    if(shot&&d>0)oval(c,ballX,mix(origin+12,short?232:217,d),14-8*d,4,'#0514349c');
    if(d<1||age<1.19)football(c,ballX,ballY,19-10*d,-1.31+19*d);
    if(result&&age>.91&&result.points)glitter(c,t,mid,117);
    if(time<0)tag(c,'SET  '+Math.ceil(-time),mid,274,119,43,ink,snow);
  }
  // Relative route breaks. Each route preserves its lane and number at the catch.
  const looks={
    Flood:[[-.05,-.23,.34],[0,.24,.48],[.02,.18,.23]],
    Switch:[[.17,-.04,.20],[-.18,.11,.43],[-.14,.2,.34]],
    Levels:[[0,.28,.47],[0,.18,.20],[0,-.24,.34]],
    Posts:[[0,.33,.21],[0,0,.38],[0,-.33,.21]],
    Curl:[[-.13,.2,.44],[.09,-.03,.31],[.1,-.17,.44]]
  };
  function read(c,w,h,b,g,fx,kits){
    c.drawImage(b,0,-107,w,205);turf(c,w,'read');
    const {t,age,time}=fx,ball=g.result?.lane,thrown=ball!=null;
    const separation=ease((g.gap??0)/.22),mid=w/2;
    const progress=clamp(time/1.55),size=Math.min(72,w*.118),step=w*.291;
    const nodes=[];
    for(let i=0;i<3;i++){
      const [bend,breakX,depth]=looks[g.play][i],x0=mid+step*(i-1),y0=275,x1=x0+bend*step,y1=y0-71;
      const x2=x0+step*breakX,y2=74+depth*219;
      const a=clamp(progress*2.2),z=clamp((progress-.45)/.55);
      const x=mix(mix(x0,x1,a),x2,z),y=mix(mix(y0,y1,a),y2,z);
      const dir=i===0?-1:i===2?1:bend<0?-1:1,sign=dir*(x+dir*step*.58>w*.94||x+dir*step*.58<w*.06?-1:1);
      const gap=g.free===i?separation:0;
      const defX=x+sign*(size*.5+step*.5*gap),defY=Math.max(size+4,y-size*.45-25*gap);
      nodes.push([x,y,defX,defY]);
      if(progress<1)line(c,[[x,y],...(a<1?[[x1,y1]]:[]),[x2,y2]],'#fff1b493',3,[8,6]);
      if(gap>0&&g.demo){
        oval(c,x,y+3,size*.65,11,mint);oval(c,x,y+3,size*.57,8,'#155448');
      }
      const picked=thrown&&ball===i&&g.result.label==='Picked off'&&age>.4;
      runner(c,kits[1],defX,defY,size*.92,t*12,picked?'catch':time<0?'idle':'run',picked,sign===1);
      const caught=thrown&&ball===i&&g.result.points&&age>.4;
      runner(c,kits[2+i],x,y,size,t*12,caught?'catch':time<0?'idle':'run',!!caught,breakX<0);
      tag(c,String(i+1),x,y+16,32,26,gap&&g.demo?mint:ink,gap&&g.demo?ink:snow);
      if(caught)glitter(c,t,x,y-26);
    }
    const qbHeight=Math.min(82,w*.14),sacked=g.result?.label==='Sacked';
    // Both rushers mirror each other. Their final approach shows how long the pocket lasts.
    const close=thrown?clamp((g.result.ms||0)/1500):clamp((g.gap||0)/1.5);
    const pressure=clamp(time/.66)*.36+close*.64;
    for(const sign of [-1,1]){
      const x=mid+sign*mix(w*.38,qbHeight*.38,pressure),y=mix(311,383,pressure);
      runner(c,kits[1],x,y,qbHeight*.91,t*13,sacked?'block':time<0?'idle':'run',false,sign===1);
    }
    runner(c,kits[0],mid,389,qbHeight,0,thrown||sacked?'block':'pass',!thrown);
    if(thrown&&age<=.42){
      const [x,y,dx,dy]=nodes[ball],p=clamp(age/.42),picked=g.result.label==='Picked off';
      football(c,mix(mid,picked?dx:x,p),mix(380-qbHeight*.67,(picked?dy:y)-size*.6,p)-Math.sin(p*Math.PI)*42,12-3*p,t*18);
    }
    if(time<0)tag(c,'SNAP IN '+Math.ceil(-time),mid,165,156,43,ink,gold);
  }
  function field(canvas,k,sides,side){
    const self=sides[side],other=sides[1-side]||{team:self.team==='fang'?'pink-kangaroos':'fang',away:!self.away};
    const rival=uniform({...other,away:other.away===self.away?!self.away:other.away},k==='dash'?1:0);
    const kits=[uniform(self,k==='dash'?1:0),rival,...[1,2,3].map(n=>uniform(self,n))];
    const paint={dash:race,kick,read}[k];
    const show=canvasScene(canvas,k,(c,w,h,b,g,fx)=>paint(c,w,h,b,g,fx,kits));
    return show;
  }
  return {cover,field};
})();
