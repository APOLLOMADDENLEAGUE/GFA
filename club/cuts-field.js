'use strict';
// Deep Cuts. The scenery and in-stadium displays share a low-resolution
// pixel grid. Paint the actual Sevens athlete over it at screen resolution.
window.CutsField=(()=>{
  const stadiums=['Sunset Strip','Aurora Bowl','Ember Canyon'];
  const runners=['CSN','Eden','Kreck'];
  const celebrations=['Fireworks','Starburst','Gold Rush'];
  const players=[
    {editionId:'I:csn',kit:'#ff0066',team:'pink-kangaroos',num:'11'},
    {skin:'edenup',gear:{stride:'high'}},
    {skin:'kreck',gear:{stride:'power'}}
  ];
  const themes=[
    {sky:['#42147c','#be48b8','#ff8372','#ffdc85'],sun:'#fff398',trim:'#ff3f93',lights:'#49faff',grass:['#1ca478','#07695d','#064b4e'],zone:'#501c72'},
    {sky:['#071743','#12489c','#5993df','#9df7ff'],sun:'#d6fff3',trim:'#a194ff',lights:'#4cfff1',grass:['#318da3','#1b5980','#153665'],zone:'#472d88'},
    {sky:['#4e124f','#da4640','#ff873a','#ffd65d'],sun:'#fff4ac',trim:'#ff732f',lights:'#ffe588',grass:['#97ad4b','#48764d','#244e46'],zone:'#98312d'}
  ];
  const height=160,ground=135,playerHeight=88;
  const {sin,cos,PI,round,floor,min,max}=Math;
  const clamp=v=>max(0,min(v,1));
  function random(seed){
    return ()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
  }
  function surface(w,h){
    const b=document.createElement('canvas');
    b.width=w;b.height=h;
    const c=b.getContext('2d');
    c.imageSmoothingEnabled=false;
    return c;
  }
  function rect(c,color,x,y,w=1,h=1){
    c.fillStyle=color;c.fillRect(round(x),round(y),round(w),round(h));
  }
  function gradient(c,y,h,colors){
    const g=c.createLinearGradient(0,y,0,y+h);
    colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color));
    return g;
  }
  function glow(c,color,x,y,r){
    const g=c.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,color);g.addColorStop(1,color.slice(0,7)+'00');
    rect(c,g,x-r,y-r,2*r,2*r);
  }
  function ellipse(c,color,x,y,w,h){
    for(let i=-h;i<=h;i++){
      const dx=round(w*Math.sqrt(1-i*i/(h*h)));
      rect(c,color,x-dx,y+i,2*dx+1);
    }
  }
  // Five-by-seven LED characters. Use the same proportions for the
  // jumbotron and the foreshortened field numerals.
  const letters={
    '0':[14,17,17,17,17,17,14],'1':[4,12,4,4,4,4,14],'2':[30,1,1,14,16,16,31],
    '3':[30,1,1,14,1,1,30],'4':[17,17,17,31,1,1,1],'5':[31,16,16,30,1,1,30],
    '6':[14,16,16,30,17,17,14],'7':[31,1,2,4,8,8,8],'8':[14,17,17,14,17,17,14],
    '9':[14,17,17,15,1,1,14],'+':[0,4,4,31,4,4,0],
    A:[14,17,17,31,17,17,17],C:[15,16,16,16,16,16,15],D:[30,17,17,17,17,17,30],
    E:[31,16,16,30,16,16,31],F:[31,16,16,30,16,16,16],G:[15,16,16,23,17,17,15],
    H:[17,17,17,31,17,17,17],I:[14,4,4,4,4,4,14],N:[17,25,25,21,19,19,17],
    O:[14,17,17,17,17,17,14],P:[30,17,17,30,16,16,16],S:[15,16,16,14,1,1,30],
    T:[31,4,4,4,4,4,4],U:[17,17,17,17,17,17,14],W:[17,17,17,21,21,21,10],
    Y:[17,17,17,10,4,4,4]
  };
  function led(c,word,x,y,color,size=1){
    let dx=round(x-(word.length*6-1)*size/2);
    for(const letter of word){
      letters[letter]?.forEach((row,i)=>{
        for(let j=0;j<5;j++)if(row&(16>>j))rect(c,color,dx+j*size,y+i*size,size,size);
      });
      dx+=size*6;
    }
  }

  function palm(c,x,y,direction,scale){
    const dark='#191440';
    c.save();c.translate(round(x),y);c.scale(direction*scale,scale);
    for(let i=0;i<50;i++){
      const dx=i*.19-i*i*.011;
      rect(c,dark,dx-2,i,4+floor(i/20));
      if(i%4===1)rect(c,'#682561',dx-1,i,2);
    }
    for(const [length,tilt,sag] of [[25,-1.1,25],[19,-1.7,18],[26,-.16,16],[13,.18,20],[-25,-.93,25],[-16,-1.7,16],[-23,-.12,18],[-10,.36,21]]){
      for(let i=0;i<Math.abs(length);i++){
        const u=i/Math.abs(length);
        const dx=length*u,dy=i*tilt+sag*u*u;
        const h=1+6*sin(u*PI)*(i%4===2?.5:1);
        rect(c,dark,dx,dy,2,h);
        if(i%4!==2)rect(c,'#562067',dx,dy-1);
      }
    }
    c.restore();
  }
  function landscape(c,w,index,theme){
    const rnd=random(721),span=c.canvas.width;
    rect(c,gradient(c,0,58,theme.sky),0,0,span,72);
    if(index===1){
      for(let i=0;i<span;i++){
        const y=10+8*sin(i/39)+2*sin(i/9);
        for(let j=0;j<20;j++){
          const a=clamp((.13+.55*sin(i/85)**2+.2*rnd())*(1-j/20)**2);
          rect(c,'rgba(37,255,197,'+a+')',i,y-j);
          rect(c,'rgba(165,121,255,'+a*.68+')',i,23+9*cos(i/47)-j);
        }
      }
    }
    for(let i=0;i<w*.1;i++)rect(c,'#fffde1a0',rnd()*w,rnd()*26);
    const sx=round(w*.455),sy=index===1?21:33,sr=[23,12,29][index];
    glow(c,theme.sun+'99',sx,sy,69);
    ellipse(c,gradient(c,sy-sr,2*sr,[theme.sun,index===1?'#81ebff':'#ffb24e']),sx,sy,sr,sr);
    if(index===0){
      for(let i=0;i<5;i++)rect(c,['#ff9a65','#ff8f61','#ff826a','#fc7775','#ff7774'][i],sx-sr,sy+i*5,2*sr+1,i<2?1:2);
    }else if(index===1){
      for(let i=0;i<6;i++)ellipse(c,'#7fdae776',sx-7+rnd()*12,sy-5+rnd()*11,1+i%2,1);
    }
    if(index!==1){
      for(let i=0;i<w/12;i++){
        const x=rnd()*w,y=5+rnd()*36,width=7+rnd()*30;
        rect(c,'#ffa6ac68',x,y,width);
        if(i%3===0){
          rect(c,'#ff8c98aa',x+4,y-2,width*.7,2);
          rect(c,'#ffcd9466',x+8,y-3,width*.3);
        }
      }
    }
    if(index===0){
      // The farther towers catch the last sunlight above the stands.
      for(let layer=0;layer<2;layer++){
        for(let x=-10;x<span;){
          const width=5+floor(rnd()*13),y=floor(30+layer*5+rnd()*20);
          const face=layer?'#352360':'#90447b';
          rect(c,face,x,y,width,64-y);
          rect(c,layer?'#672c74':'#d66280',x,y,2,60-y);
          if(rnd()>.66){
            rect(c,face,x+3,y-4,width-5,4);
            rect(c,face,x+5,y-9,1,6);
            rect(c,'#ffbbc5',x+5,y-9);
          }
          for(let j=y+2;j<56;j+=3)for(let k=3;k<width-1;k+=3)
            if(rnd()>.53)rect(c,rnd()>.45?'#ffaabd':'#d789cb',x+k,j,2);
          x+=width+floor(rnd()*3);
        }
      }
      for(const [x,y,d,k] of [[.056,23,1,1.11],[.103,36,-1,.67],[.31,38,1,.78],[.81,34,-1,.74],[.969,19,-1,1.18]])
        palm(c,x*w,y,d,k);
    }else if(index===1){
      for(let i=0;i<span+70;i+=48){
        const y=19+rnd()*19;
        for(let j=-57;j<57;j++){
          const top=y+Math.abs(j)*.9+3*sin(j*.42)+rnd()*3;
          rect(c,j<0?'#4964c0':'#252a78',i+j,top,1,max(0,66-top));
          if(top<y+10+6*cos(j*.91))rect(c,j<0?'#bceefb':'#6483e2',i+j,top,1,4+rnd()*4);
        }
      }
      for(let x=0;x<span;x+=4){
        const h=4+floor(rnd()*18);
        for(let j=0;j<h;j++){
          const width=1+floor(j/6)+floor((j%5)/3);
          rect(c,'#132651',x-width,57-h+j,2*width);
          if(j%5===3)rect(c,'#70b7da',x-width,57-h+j,width);
        }
      }
    }else{
      for(let layer=0;layer<2;layer++){
        for(let x=-8;x<span+50;){
          const my=13+floor(rnd()*22)+layer*12,width=round(8+rnd()*22);
          for(let y=my;y<=60;y++){
            const inset=y===my?3:y<my+4?0:y<my+14?1:-floor((y-my-14)*.9);
            rect(c,layer?'#592052':'#b63c46',x+inset,y,width-2*inset);
            rect(c,layer?'#b03d3e':'#f97336',x+inset,y,y%7===0?width*.5:width*.21);
          }
          x+=width+rnd()*40;
        }
      }
      for(let x=9;x<span;x+=floor(rnd()*90)+22){
        const h=11+floor(rnd()*21);
        rect(c,'#361843',x,56-h,4,h);rect(c,'#361843',x-6,63-h,3,6);
        rect(c,'#361843',x-6,68-h,6,3);rect(c,'#361843',x+6,59-h,3,6);
        rect(c,'#361843',x+2,64-h,7,3);
      }
    }
  }
  function stands(c,w,theme){
    const rnd=random(559);
    const shirts=[theme.trim,theme.lights,'#fb876b','#d1eeff','#8086d6','#7584dc','#e14d7e','#494489','#64569c'];
    const skin=['#f58873','#ffce8b','#a986bb','#6972ba','#c6847b'];
    rect(c,'#12112e',0,54,w,48);
    for(const y of [55,76]){
      rect(c,'#5d4e87',0,y-2,w,1);
      rect(c,'#a8bbec',0,y-1,w,1);
      for(let row=0;row<4;row++){
        const h=row+y*.05,dy=y+row*4;
        for(let x=row%2;x<w;x+=3+floor(2*rnd())){
          if((x+row)%92<9)continue;
          const py=dy+floor(rnd()*2);
          rect(c,shirts[floor(rnd()*shirts.length)],x,py+2,3,h*.46);
          rect(c,skin[floor(rnd()*skin.length)],x+1,py,2,2);
          if(rnd()>.79)rect(c,'#dfecff',x,py,1,3);
        }
      }
      rect(c,gradient(c,y,17,['#30194530','#101239cb']),0,y,w,18);
    }
    rect(c,'#161135',0,68,w,7);
    for(let x=0;x<w;x+=37){
      rect(c,x%2?theme.lights:theme.trim,x,69,35,2);
      rect(c,x%2?theme.trim:'#436cac',x,72,35);
    }
    rect(c,'#0e153b',0,91,w,10);
    rect(c,theme.lights,0,91,w);
    for(let x=0;x<w;x+=50){
      led(c,'GFA',x+11,93,'#ceecff');
      for(let j=0;j<3;j++)for(let k=0;k<7;k++)
        rect(c,j===2?theme.trim:theme.lights,x+24+j*6+3-Math.abs(3-k),93+k,4);
    }
  }
  function floodlight(c,x,y,d){
    c.save();c.translate(round(x),y);c.scale(d,1);
    rect(c,'#16153c',-4,4,9,51);rect(c,'#4f4275',-3,4,2,51);
    for(let j=0;j<38;j+=7)rect(c,'#73609c',-5,12+j,11);
    rect(c,'#141134',-17,-9,34,17);rect(c,'#534778',-16,-8,32,15);
    rect(c,'#b9deff',-16,-8,32);
    for(let i=0;i<3;i++)for(let j=0;j<7;j++){
      rect(c,'#9de4ff',-14+j*4,-6+i*4,3,3);
      rect(c,'#fffff9',-14+j*4,-6+i*4,3,2);
    }
    glow(c,'#d6faffad',1,0,27);
    for(let i=0;i<3;i++){
      c.beginPath();c.moveTo(-12+i*10,3);c.lineTo(0+i*10,3);
      c.lineTo(68+i*31,86);c.lineTo(3+i*31,86);
      c.fillStyle=gradient(c,3,85,['#fffdff40','#9aefff00']);c.fill();
    }
    c.restore();
  }
  function board(c,w,theme,t,yards){
    const x=round(w*.676),y=43;
    const word=yards===null?'DEEP CUTS':yards===99?'TOUCHDOWN':yards===0?'NO GAIN':'+'+yards+' YDS';
    const size=w<300?1:2,half=size*27+8;
    const ledColor=yards===0?'#ff8d91':yards===null?theme.lights:'#ffdb62';
    for(const side of [-1,1]){
      rect(c,'#191435',x+side*(half-20)-2,y+12,5,18);
      rect(c,'#534582',x+side*(half-20)-1,y+12,1,15);
    }
    rect(c,'#0e1230',x-half-2,y-17,2*half+4,35);
    rect(c,'#43457b',x-half,y-16,2*half,32);
    rect(c,'#090e27',x-half+1,y-14,2*half-2,28);
    rect(c,gradient(c,y-10,20,['#242660','#0b0f27']),x-half+4,y-10,2*half-8,20);
    for(let i=-half+3;i<=half-4;i+=4){
      const light=(i+half+floor(t*22))%17<5;
      for(const dy of [-13,12])rect(c,light?'#ffffff':ledColor,i+x,y+dy,2);
    }
    led(c,word,x,y-round(3.5*size)+1,theme.trim,size);
    led(c,word,x,y-round(3.5*size),ledColor,size);
    if(yards===null&&size===2)led(c,'DEEP',x-30,y-7,'#f7feff',2);
    for(let j=0;j<7;j++)rect(c,'#1a134029',x-half+3,y-6+j*2,2*half-6);
    glow(c,ledColor+'22',x,y,half);
  }
  // Field coordinates are in yards. The runner begins on the one. Let
  // him coast a few yards into the paint after he breaks the goal line.
  const spacing=13;
  function turf(c,w,theme,runnerX,yard){
    const mid=w/2;
    const at=(n,y=ground)=>round(mid+(runnerX+(n-yard)*spacing-mid)*(1+(y-ground)*.008));
    rect(c,gradient(c,102,58,theme.grass),0,101,w,59);
    for(let n=0;n<=100;n+=5){
      const x=at(n);
      if(x<-w*.5||x>1.5*w)continue;
      for(let y=103;y<height;y++){
        const left=at(n,y);
        if(n%10===0&&n<100)rect(c,'#caffff14',left,y,at(n+5,y)-left);
        if(n===0)rect(c,theme.zone,0,y,max(0,left));
        if(n===100)rect(c,theme.zone,left,y,max(0,w-left));
        // Leave a clean break in the line under the field numbers.
        if(n===0||n===100||n%10!==0||y<138||y>156)
          rect(c,n%10===0?'#d4ffedce':'#cdebe671',left-1,y,n%10===0?3:2);
      }
      if(n===0||n===100){
        for(let i=0;i<8;i++){
          for(let y=103;y<height;y++){
            const edge=at(n,y),offset=i*26+9+round((29-Math.abs(131-y))*.51);
            rect(c,i%2?'#ffffff12':'#ffffff22',edge+(n===0?-offset-6:offset),y,7);
          }
        }
        rect(c,'#401833',at(n,102)-2,95,5,9);rect(c,'#ff782a',at(n,102)-1,95,3,8);
        rect(c,'#ffedba',at(n,102)-1,95,2,2);
      }else if(n%10===0){
        const num=String(min(n,100-n)),x=at(n,147);
        led(c,num,x,141,'#e6fff6db',2);
        if(n!==50)for(let j=0;j<4;j++)rect(c,'#defff1bd',x+(n<50?-1:1)*(17+j),145+j,1,7-j*2);
      }
    }
    for(let i=1;i<100;i++){
      if(i%5===0)continue;
      for(const y of [107,121,157])rect(c,'#dcffff9e',at(i,y),y,2,y===107?2:3);
    }
    const dx=round(yard*spacing-runnerX);
    for(let i=0;i<w*1.1;i++){
      const x=((i*43+floor(i/53)*17-dx)%w+w)%w;
      const y=104+(i*23+floor(i/7)*5)%56;
      rect(c,i%2?'#02282826':'#b7ffe129',x,y,i%3+1);
    }
    // End zone stencilling enters with the goal line.
    if(at(100)<w){
      const x=at(100)+round(w*.4);
      const scale=min(5,max(2,floor(w/106)));
      led(c,'GFA',x,132-3*scale,'#2b103273',scale);
      led(c,'GFA',x,130-3*scale,'#ffffff99',scale);
    }
    rect(c,'#151b3f',0,101,w);rect(c,'#eaffff',0,102,w);
    rect(c,'#162a4240',0,103,w,2);
  }
  function bursts(c,w,style,time,still){
    const rnd=random(style+94);
    const palette=[['#fff596','#ff559a','#8dfffb','#ead7ff'],['#77fff0','#cb9eff','#d8fbff','#89affe'],['#ffc526','#ffe86f','#ff9226','#ffffc4']][style];
    for(let i=0;i<6;i++){
      const phase=still?.68:clamp((time-i*.115)/1.1);
      const x=round(w*[.19,.84,.4,.1,.93,.55][i]),y=round([36,23,27,63,56,14][i]);
      const ink=palette[i%4];
      if(phase>0&&phase<1){
        const rad=(1-(1-phase)**3)*(i%2===0?39:32);
        glow(c,ink+'59',x,y,rad*.8);
        c.save();c.globalAlpha=clamp((1-phase)*2.65);
        for(let j=0;j<38;j++){
          const a=j*PI/19;
          const r=style===1?rad*(.65+.35*cos(a*5)):rad*(j%2?.73:1);
          for(const trail of [1,.86,.74]){
            rect(c,trail===1&&j%2===1?'#fffbe1':ink,x+r*trail*sin(a),y-r*trail*cos(a)+phase*phase*12,2,trail===1?2:1);
          }
        }
        c.restore();
      }
    }
    for(let i=0;i<95;i++){
      const x=rnd()*w,y=-20-rnd()*120,timeScale=44+76*rnd();
      const v=still?rnd()*124:y+time*timeScale;
      if(v<0||v>160)continue;
      const px=x+12*sin(i+time*5);
      if(style===2&&i%3===1){
        // Gold Rush coins turn edge-on as they fall.
        const wide=round(3*Math.abs(cos(i+time*10)));
        ellipse(c,'#a63d15',px,v,wide+1,4);
        ellipse(c,'#ffb213',px,v,wide,3);
        rect(c,'#fff293',px-wide,v-2,wide+1,2);
      }else if(style===1&&i%4===0){
        rect(c,'#e9ffff',px,v-4,1,9);rect(c,'#e9ffff',px-3,v,7);
        rect(c,'#80eeff',px-1,v-1,3,3);rect(c,'#ffffff',px,v);
      }else rect(c,palette[i%4],px,v,i%3+1,3-i%3);
    }
  }
  function fallback(c,runner,t,moving){
    const kit=['#ff0066','#13c964','#ffad20'][runner];
    c.save();c.scale(3,3);
    for(const side of [1,-1]){
      const step=moving?side*sin(t*PI/4):side*.5;
      c.save();c.translate(side*1.6,-13);c.rotate(step*.68);
      rect(c,'#101230',-3,0,6,12);rect(c,'#f9f7ff',-2,1,4,10);
      rect(c,kit,-2,10,6,2);c.restore();
    }
    rect(c,'#100f2e',-6,-21,14,10);rect(c,kit,-5,-20,12,8);
    rect(c,'#141130',-4,-29,11,10);rect(c,kit,-3,-28,9,7);
    rect(c,'#181834',1,-26,7,4);rect(c,'#a9ffff',2,-26,5);
    ellipse(c,'#24142c',4,-15,6,4);ellipse(c,'#ae4318',4,-15,5,3);
    rect(c,'#ffdfb3',2,-16,4);c.restore();
  }
  function athlete(c,t,runner,x,step,running,scoring,jump,still){
    const baseline=ground-jump;
    c.save();c.translate(x,baseline);
    if(!running&&!scoring&&!still)c.scale(1,1+.008*sin(t*2.5));
    const pose=running?'run':scoring?'celebrate':'ready';
    if(typeof SevensPlayers==='undefined'||!SevensPlayers.draw(c,players[runner],playerHeight,step,pose,true,false,false))
      fallback(c,runner,step,running);
    c.restore();
  }
  // One reusable audio context. Only create or resume it from a gesture.
  let audio;
  function unlockAudio(){
    try{
      const Audio=window.AudioContext||window.webkitAudioContext;
      if(!Audio)return;
      if(!audio||audio.state==='closed')audio=new Audio();
      if(audio.state==='suspended')audio.resume().catch(()=>{});
    }catch{}
  }
  function sound(yards,duration){
    const master=audio.createGain(),start=audio.currentTime;
    master.gain.value=.32;master.connect(audio.destination);
    const note=(delay,frequency,volume,seconds)=>{
      const osc=audio.createOscillator(),gain=audio.createGain(),at=start+delay;
      osc.type='triangle';osc.frequency.value=frequency;
      osc.connect(gain).connect(master);
      gain.gain.setValueAtTime(.0001,at);
      gain.gain.linearRampToValueAtTime(volume,at+.015);
      gain.gain.exponentialRampToValueAtTime(.0001,at+seconds);
      osc.start(at);osc.stop(at+seconds);
    };
    if(!yards){
      note(0,220,.35,.19);note(.12,147,.38,.26);
    }else{
      note(0,523,.35,.2);note(.072,784,.39,.26);
      for(let i=0;i<duration;i+=.16)note(i,89,.32,.088);
      if(yards===99){
        [523,659,784,1047,988,1175,1568].forEach((n,i)=>note(duration+i*.086,n,.35,i===6?.58:.25));
        // Band-limited crowd bed swells as the runner crosses the line.
        const b=audio.createBuffer(1,round(1.6*audio.sampleRate),audio.sampleRate);
        const data=b.getChannelData(0);
        for(let j=0;j<data.length;j++)data[j]=(Math.random()*2-1)*sin(PI*j/data.length);
        const crowd=audio.createBufferSource(),filter=audio.createBiquadFilter();
        filter.type='bandpass';filter.frequency.value=850;filter.Q.value=.72;
        crowd.buffer=b;crowd.connect(filter).connect(master);
        crowd.start(start+max(0,duration-.18));
      }else{
        const gainNotes=yards<35?[1047]:yards<60?[988,1175]:yards<85?[880,1175,1397]:[988,1175,1480,1760];
        gainNotes.forEach((n,i)=>note(duration+i*.073,n,.31,.3));
      }
    }
    return ()=>master.disconnect();
  }
  function mount(canvas,{stadium=0,runner=0,celebration=0,muted=true}={}){
    const option=n=>[0,1,2].includes(Number(n))?Number(n):0;
    stadium=option(stadium);runner=option(runner);celebration=option(celebration);
    const theme=themes[stadium],c=canvas.getContext('2d');
    const motion=window.matchMedia('(prefers-reduced-motion: reduce)');
    let w=0,sky,seats,stage,rest,restYards=null,raf=0,last=-Infinity,job=null,done=null,alarm=0,disconnect=null,disposed=false;
    function finish(){
      clearTimeout(alarm);
      if(done){done();done=null}
    }
    function draw(now){
      if(disposed||!w)return;
      const still=motion.matches,t=still?0:now/1000;
      const elapsed=job?(still?job.duration+1:max(0,(now-job.at)/1000)):0;
      const p=job?clamp(elapsed/job.duration):0;
      const yards=job?.yards??null,td=yards===99&&p>=1;
      const running=yards>0&&p<1;
      const travel=(yards+(yards===99?3:0))*p;
      const arrival=elapsed-(job?.duration||0);
      const track=clamp(travel/28);
      const x=round(w*(.265+.118*track));
      const jump=td&&!still&&arrival<.6?round(sin(arrival*PI/.6)*11):0;
      const shift=round(travel*3.8);
      stage.drawImage(sky.canvas,-round(travel*.31),0);
      if(stadium===1){
        for(let i=0;i<w/5;i++)rect(stage,'#edfbffb0',(i*103+sin(i+t)*6+w)%w,(i*19+t*15)%93);
      }
      stage.drawImage(seats.canvas,-shift,0);
      // A wave of raised arms travels through each bank of seats.
      for(let row=0;row<2;row++){
        const start=(t*(td?127:52)+row*w*.44)%(w+55);
        const y=row?86:63;
        for(let j=0;j<15;j++){
          const x=round(start-j*3);
          if(x<0||x>=w)continue;
          const lift=round(4*sin(j*PI/14));
          rect(stage,'#e89b92',x,y-lift,1,lift+1);
          rect(stage,j%2?theme.trim:theme.lights,x,y,2,3);
        }
      }
      for(let i=0;i<w/11;i++){
        const a=(i*155+floor(t/1.45)*19)%w,b=58+(i*83)%29;
        if(b>67&&b<76)continue;
        const v=sin(i*17+t*5);
        if(v>.42)rect(stage,v>.96?'#fffce7':theme.lights,a,b,1,2);
        if(v>.986){rect(stage,'#ffffffb0',a-2,b,5);rect(stage,'#ffffffb0',a,b-2,1,5)}
      }
      floodlight(stage,w*.162,15,1);floodlight(stage,w*.886,15,-1);
      if(td&&(still||arrival<3.5))bursts(stage,w,celebration,arrival,still);
      board(stage,w,theme,t,yards===null?null:running?max(1,floor(yards*p)):yards);
      if(running)turf(stage,w,theme,x,1+travel);
      else{
        if(restYards!==travel){
          rest.clearRect(0,0,w,height);
          turf(rest,w,theme,x,1+travel);
          restYards=travel;
        }
        stage.drawImage(rest.canvas,0,0);
      }
      ellipse(stage,'#060d314d',x,ground+1,35,5);
      ellipse(stage,'#041630ae',x,ground,25,3);
      if(running){
        for(let i=0;i<16;i++){
          const u=(i*.37+t*1.75)%1;
          rect(stage,i%3===0?theme.lights+'be':'#ffffff7f',x-u*60-13,134-u*(6+i%7*2),1+i%3);
        }
      }
      c.setTransform(1,0,0,1,0,0);c.imageSmoothingEnabled=false;
      c.drawImage(stage.canvas,0,0,canvas.width,canvas.height);
      c.setTransform(canvas.width/w,0,0,canvas.height/height,0,0);
      const step=8*travel*spacing/(playerHeight*378/224);
      athlete(c,t,runner,x,step,running,td,jump,still);
    }
    function tick(now){
      raf=0;
      if(disposed||!w)return;
      if(now-last>=(done?15:52)||motion.matches){draw(now);last=now}
      if(!motion.matches)raf=requestAnimationFrame(tick);
    }
    function redraw(){
      if(disposed)return;
      if(raf)cancelAnimationFrame(raf);
      last=-Infinity;tick(performance.now());
    }
    function resize(){
      if(disposed)return;
      const {clientWidth:width,clientHeight:h}=canvas;
      if(!width||!h){w=0;return}
      const ratio=min(window.devicePixelRatio||1,2);
      const next=round(min(7,width/h)*height);
      if(w===next&&canvas.width===round(width*ratio)&&canvas.height===round(h*ratio))return;
      canvas.width=round(width*ratio);canvas.height=round(h*ratio);
      w=next;
      sky=surface(w+34,height);landscape(sky,w,stadium,theme);
      seats=surface(w+400,104);stands(seats,w+400,theme);
      stage=surface(w,height);rest=surface(w,height);restYards=null;
      redraw();
    }
    function mute(value){
      muted=!!value;
      if(muted){disconnect?.();disconnect=null}
      else unlockAudio();
    }
    function run(gain){
      if(disposed)return Promise.resolve();
      finish();disconnect?.();disconnect=null;
      const yards=max(0,min(99,round(Number(gain)||0)));
      const duration=yards===99?1.66:yards>0?.52+yards*.013:.55;
      job={at:performance.now(),yards,duration};
      if(!muted&&audio?.state==='running'){
        try{disconnect=sound(yards,motion.matches?.05:duration)}catch{}
      }
      return new Promise(resolve=>{
        done=resolve;
        alarm=setTimeout(()=>{
          if(!disposed)draw(performance.now());
          finish();
        },motion.matches?180:round(duration*1000)+(yards===99?970:435));
        redraw();
      });
    }
    const observer=new ResizeObserver(resize);
    observer.observe(canvas);resize();
    motion.addEventListener?.('change',redraw);
    if(typeof SevensPlayers!=='undefined')SevensPlayers.ready(players[runner],redraw);
    function destroy(){
      if(disposed)return;
      disposed=true;
      observer.disconnect();motion.removeEventListener?.('change',redraw);
      cancelAnimationFrame(raf);disconnect?.();finish();
    }
    return {run,destroy,unlockAudio,mute};
  }
  return {mount,stadiums,runners,celebrations,unlockAudio};
})();
