'use strict';
// The foreground deck faces away from the camera. Both stands are anchored
// to midfield, so the fans keep their seats as the camera follows a drive.
window.SevensGrandstand=(()=>{
  const width=672,height=46,rows=33,belt=height-rows,cache=new Map();
  const ink=0x090e23,ice=0xeefdff;
  const letters={
    A:'0e111f1111',C:'0f1010100f',D:'1e1111111e',E:'1f101e101f',
    F:'1f101e1010',G:'0f1017110f',H:'11111f1111',I:'0e0404040e',
    K:'11121c1211',L:'101010101f',N:'1119151311',O:'0e1111110e',P:'1e111e1010',
    S:'0f100e011e',T:'1f04040404',U:'111111110e',V:'11110a0a04',
    W:'111115151b'
  };
  function blend(a,b,t){
    let col=0;
    for(let shift=0;shift<24;shift+=8){
      col|=Math.round(((a>>shift)&255)*(1-t)+((b>>shift)&255)*t)<<shift;
    }
    return col;
  }

  // Bake the seating sections and ribbons into separate short loops. The
  // play clock never has to draw (or randomize) hundreds of individuals.
  function deck(venue,color,near){
    const key=venue+':'+color+':'+near;
    if(cache.has(key))return cache.get(key);
    const moon=venue==='moon',reef=venue==='reef',space=moon||reef;
    const accent=({moon:0xffb153,reef:0x48ffec,underworld:0xff6822,tokyo:0xff3dae,
      valhalla:0x71fcdd,void:0xb88dff,gfa:0xffca46})[venue]||0xffdc8c;
    const steel=moon?0x647194:reef?0x237086:0x575783;
    const primary=parseInt(color.slice(1),16),flash=blend(primary,ice,.60);
    const dark=blend(primary,ink,.54),deep=blend(primary,ink,.81);
    const crowd=[primary,primary,primary,blend(primary,ice,.25),dark,0xe3f5ff,0xffe5b9,0x2c4164,0x60859e];
    const tones=[0xc17950,0x84443e,0x693935,0xffc282,0xffd298,0xe29c6c];
    const hair=[0x311c31,0x532933,0xffae46,0x942c35,ink,ink];
    const sheet=document.createElement('canvas');
    const events=['GFA','TOUCHDOWN','SACK','PICK','GET LOUD'];
    const lamps=rows*6+belt*events.length*2;
    sheet.width=width;sheet.height=lamps+rows;
    const ctx=sheet.getContext('2d'),image=ctx.createImageData(sheet.width,sheet.height);
    const pixels=new Uint32Array(image.data.buffer);
    let base=0,seed;
    const rand=n=>Math.floor((seed=seed*16807%2147483647)*n/2147483647);
    function r(x,y,w,h,col){
      const left=Math.max(x,0),right=Math.min(x+w,width);
      if(left>=right)return;
      const rgba=0xff000000|((col&255)<<16)|(col&0xff00)|(col>>16);
      for(let j=Math.max(0,y);j<y+h&&j<rows;j++){
        const offset=base+j*width;
        if(left+1===right)pixels[offset+left]=rgba;
        else pixels.fill(rgba,offset+left,offset+right);
      }
    }
    function word(text,x,y,tint){
      let x0=x-text.length*3;
      for(const ch of text){
        if(ch===' '){x0+=6;continue}
        for(let j=0;j<5;j++){
          const mask=parseInt(letters[ch].slice(2*j,2*j+2),16);
          for(let i=0;i<5;i++)if(mask&(16>>i))r(x0+i,y+j,1,1,tint);
        }
        x0+=6;
      }
    }
    function fan(x,y,angle,level,cheer){
      const coat=crowd[rand(crowd.length)],skin=tones[rand(tones.length)],locks=hair[rand(hair.length)];
      const hat=rand(6),motion=rand(4),wave=rand(10),sign=rand(2)?1:-1;
      const shiny=blend(coat,ice,.56),shadow=blend(coat,ink,.57);
      const phase=(angle+motion)%4;
      const up=cheer||wave<3;
      y-=up?(phase===1?2:phase===3?0:1)+(cheer?1:0):phase===1&&wave===4?1:0;
      const shell=moon?hat>2?0xf8fbff:coat:hat>1?0x0c2438:coat;
      // Shoulders, sleeve stripes and the contrasting yoke.
      r(x-5,y+6,11,6,ink);r(x-4,y+6,9,5,shadow);r(x-4,y+6,7,4,coat);
      r(x-4,y+6,3,1,shiny);r(x+2,y+6,2,1,shiny);
      r(x-4,y+8,2,1,shiny);r(x+3,y+8,2,1,shiny);
      if(near&&hat<3){r(x-1,y+8,3,1,ice);r(x,y+9,1,2,ice)}
      // Alternate arms. The occasional scarf rides above both fists.
      if(up){
        const scarf=wave===0&&level===1;
        for(const s of [-1,1]){
          if(!scarf&&s!==sign&&wave>1)continue;
          const hand=y+(scarf?-2:phase===1?0:phase===3?4:2);
          const at=x+(s>0?4:-6);
          r(at-1,hand-1,4,y+9-hand,ink);
          r(at,hand,2,y+7-hand,coat);r(at,hand,2,2,space?ice:skin);
          r(at,hand+3,2,1,shiny);
        }
        if(scarf){
          r(x-7,y-4,14,3,ink);r(x-6,y-4,12,2,primary);
          for(let i=-6;i<=5;i+=4)r(x+i,y-4,2,2,ice);
        }
      }
      if(space){
        // Reflective gold EVA visors and twin-lens dive masks.
        r(x-4,y,9,6,ink);r(x-3,y-1,7,8,ink);
        r(x-3,y+1,7,4,shell);r(x-2,y,5,6,shell);
        r(x-2,y,4,1,blend(shell,ice,.69));
        r(x+2,y+4,1,2,steel);r(x-3,y+2,1,2,accent);
        if(!near){
          r(x-2,y+1,5,4,ink);
          r(x-2,y+2,5,2,moon?0xda611f:0x0884ad);
          r(x-1,y+2,3,1,moon?0xffc548:0x57f6ff);
          r(x-2,y+2,1,1,ice);r(x-1,y+1,2,1,ice);
          if(reef){r(x,y+2,1,2,ink);r(x-1,y+5,3,2,ink);r(x,y+5,1,1,accent)}
        }else{
          r(x-2,y+3,5,2,steel);r(x-1,y+4,3,1,coat);
        }
        if(reef){
          r(x+3,y-2,1,6,accent);r(x+3,y-2,2,1,0xff754d);
          if(hat<2)r(x+2,y-4-phase,1,1,ice);
        }
      }else{
        r(x-3,y,7,5,ink);r(x-2,y-1,5,8,ink);
        r(x-2,y,5,5,locks);r(x-1,y+4,3,2,locks);
        if(!near){
          r(x-2,y+2,5,3,skin);r(x-1,y+5,3,1,skin);
          r(x+2,y+2,1,3,blend(skin,ink,.34));
          r(x-1,y+3,1,1,ink);r(x+1,y+3,1,1,ink);
          if(up)r(x,y+5,1,1,ink);
        }
        if(venue==='valhalla'||venue==='underworld'){
          const iron=venue==='valhalla';
          r(x-3,y,7,2,iron?0x91a4bb:0x661835);
          r(x-2,y-1,5,2,iron?0x5579a1:0x8e123b);r(x-2,y-1,3,1,accent);
          for(const side of [-1,1]){
            r(x+side*3,y-1,1,2,iron?ice:accent);r(x+side*4,y-2,1,2,iron?ice:accent);
            if(!iron&&!near)r(x+side,y+3,1,1,0xffc934);
          }
        }else if(venue==='tokyo'||venue==='void'){
          r(x-2,y,5,1,hat%2?accent:0x55faff);
          if(!near){
            r(x-3,y+2,7,2,ink);r(x-2,y+2,5,1,hat%2?accent:0x55faff);
          }
        }else if(hat<3){
          r(x-2,y,5,2,coat);r(x-1,y-1,3,1,shiny);
          r(x-3,y+1,near?6:7,1,shadow);r(x-1,y,1,1,ice);
        }else if(hat===3){
          r(x-2,y+1,5,1,flash);r(x-2,y-1,2,1,locks);r(x+1,y-1,2,1,locks);
        }else if(hat===4){
          r(x+2,y+2,2,6,locks);r(x+2,y+3,2,1,primary);
        }
      }
    }
    function flag(x,y,f){
      r(x-1,y-1,3,26,ink);r(x,y,1,24,0x9fb9dd);r(x,y-2,1,2,ice);
      for(let i=0;i<25;i++){
        const wave=(Math.floor(i/4)+f)%4;
        const top=y+[1,0,1,2][wave];
        r(x+1+i,top-1,1,15,ink);
        r(x+1+i,top,1,13,wave===3?dark:primary);
        r(x+1+i,top,1,1,flash);r(x+1+i,top+10,1,2,deep);
        if(i>=7&&i<=16)r(x+1+i,top+2,1,2,ice);
        if(i>=10&&i<=15)r(x+1+i,top+4+15-i,1,2,ice);
      }
    }
    // Aisle gates double as the arena's section markers. They catch a
    // little of the landscape lighting on the concourse behind the seats.
    function entrance(x){
      r(x-15,10,31,23,ink);r(x-14,11,29,22,steel);
      r(x-13,12,27,21,deep);r(x-12,14,25,19,ink);
      r(x-10,17,21,16,steel);r(x-9,18,19,15,ink);r(x-8,19,17,14,deep);
      r(x-11,12,23,1,accent);r(x-7,15,15,1,ice);
      for(let i=0;i<4;i++){
        r(x-8-i,26+2*i,17+2*i,1,steel);
        r(x-8-i,26+2*i,1,1,ice);r(x+8+i,26+2*i,1,1,ice);
      }
      for(const s of [-1,1]){
        r(x+s*12,18,1,8,accent);r(x+s*12,18,1,4,ice);
      }
      r(x-4,21,4,4,ink);r(x-3,20,2,6,ink);r(x-5,24,6,4,ink);
      r(x-4,21,3,1,primary);r(x-5,25,5,1,dark);
    }
    for(let frame=0;frame<6;frame++){
      base=frame*rows*width;
      seed=near?973:271;
      r(0,0,width,rows,ink);
      // The upper rows sit in shadow. Leave real stepped aisles and rails.
      for(let lane=0;lane<width;lane+=168){
        const stairs=lane+13;
        r(stairs-9,0,18,rows,deep);
        for(let j=0;j<rows;j+=4){
          r(stairs-8,j,16,2,steel);r(stairs-8,j,16,1,0x7785ac);
          r(stairs-6,j,2,1,accent);r(stairs+4,j,2,1,accent);
        }
        for(const x of [stairs-8,stairs+7]){
          r(x-1,0,3,rows,ink);r(x,0,1,rows,steel);
          for(let j=0;j<rows;j+=9)r(x,j,1,2,ice);
        }
        for(let level=0;level<3;level++){
          for(let i=lane+28;i<lane+175;i+=level===0?9:11){
            fan(i,level*10+2+rand(3),frame,level,frame>=4);
          }
          if(level<2)r(lane+21,level*10+12,151,1,0x131934);
        }
      }
      entrance(near?181:517);
      for(let j=0;j<4;j++){
        const x=[52,282,408,569][j];
        flag(near?width-x-24:x,near?4:3,(frame+j)%4);
      }
      if(near){
        // First row is nearest the rail, in the shadow of the fascia.
        r(0,0,width,1,ink);r(0,1,width,1,dark);
      }
    }
    for(let frame=0;frame<events.length*2;frame++){
      base=(6*rows+frame*belt)*width;
      const event=frame>>1;
      r(0,0,width,belt,ink);
      r(0,1,width,1,steel);r(0,11,width,1,deep);
      for(let x=0;x<width;x+=84){
        const bright=(x%168===0)!==!!(frame%2);
        r(x+1,2,82,9,bright?deep:0x10182c);
        r(x+1,2,82,1,bright?primary:steel);r(x+1,10,82,1,bright?dark:steel);
        const copy=x%168?(event?'GFA SEVENS':'SEVENS'):events[event];
        word(copy,x+42,4,bright?ice:flash);
        for(let s of [-1,1])for(let i=0;i<3;i++)for(let j=-2;j<=2;j++){
          const xx=x+42+s*(30+i*4+Math.abs(j));
          r(xx,6+j,2,1,i===(frame%2)*2?ice:primary);
        }
      }
    }
    ctx.putImageData(image,0,0);
    for(let i=0;i<6;i++){
      const y=i*rows;
      const wash=ctx.createLinearGradient(0,y,0,y+rows);
      wash.addColorStop(0,near?'#06142794':reef?'#043954bd':moon?'#1a184dbd':'#221642b3');
      wash.addColorStop(.78,'#0a132414');
      wash.addColorStop(1,near?'#0712293d':'#07122988');
      ctx.fillStyle=wash;ctx.fillRect(0,y,width,rows);
      // A few spectators with luminous phones, never a full-screen flash.
      seed=(near?221:427)+i*103;
      for(let j=0;j<(i<4?2:5);j++){
        const sx=168*((j+i)%4)+35+rand(118),sy=y+8+rand(14);
        const halo=ctx.createRadialGradient(sx,sy,0,sx,sy,6);
        halo.addColorStop(0,'#bdfffead');halo.addColorStop(1,'#82ccff00');
        ctx.fillStyle=halo;ctx.fillRect(sx-6,sy-6,12,12);
        ctx.fillStyle='#fcffff';ctx.fillRect(sx-1,sy,3,1);ctx.fillRect(sx,sy-1,1,3);
      }
    }
    // Bake a bank of floodlights once per section. Rendering the crowd at
    // peak intensity still only adds one strip per visible seating section.
    const tint='#'+blend(primary,ice,.32).toString(16).padStart(6,'0');
    for(let x=42;x<width;x+=84){
      const y=lamps+(near?rows-5:5),halo=ctx.createRadialGradient(x,y,0,x,y,37);
      halo.addColorStop(0,'#ffffffd9');halo.addColorStop(.3,tint+'88');halo.addColorStop(1,tint+'00');
      ctx.fillStyle=halo;ctx.fillRect(x-37,lamps,74,rows);
      ctx.fillStyle='#ffffff';
      for(let j=-2;j<=2;j++)ctx.fillRect(x+j*4-1,y,3,2);
    }
    if(cache.size>=4)cache.delete(cache.keys().next().value);
    cache.set(key,sheet);
    return sheet;
  }
  function create(venue,sides,reduceMotion){
    const seats=sides.map((s,i)=>deck(venue,team(s.team).color,!!i));
    function draw(c,{g,now,W,X,Y,top,bottom,place}){
      const event=g.celebrate?.[2]||(g.highlight?'TD':'');
      const scorer=g.celebrate?.[0]??g.attack;
      const momentum=typeof SevensMomentum!=='undefined'?SevensMomentum.at(g):null;
      c.save();c.imageSmoothingEnabled=false;
      for(let i=0;i<2;i++){
        const h=Math.round(i?bottom:top);if(!(h>0))continue;
        const level=momentum?.side===i?momentum.level:0;
        const cheering=(!!event&&scorer===i)||level>=2;
        const tick=reduceMotion?0:Math.floor(now/(cheering?level===3?120:154:level?200:248));
        const y=Math.round(Y(i?50:0))-(i?0:h);
        const gap=Math.round(h*belt/height),span=Math.max(1,Math.round(width*h/height));
        const mid=place?W/2:W/2+(X(50)-W/2)*(i ? .98 : .82);
        const start=Math.round(mid-span/2);
        const f=cheering?4+tick%2:tick%4;
        const led=event==='TD'?1:event==='SACK'?2:event==='PICK'?3:level>=2?4:0;
        const phase=(Math.floor(tick/(cheering?2:6))+i)%2;
        for(let x=start-Math.ceil(start/span)*span;x<W;x+=span){
          c.drawImage(seats[i],0,f*rows,width,rows,x,y+(i?gap:0),span,h-gap);
          if(gap)c.drawImage(seats[i],0,rows*6+(led*2+phase)*belt,width,belt,x,y+(i?0:h-gap),span,gap);
          if(level){
            const alpha=c.globalAlpha;
            c.globalAlpha=alpha*level*(reduceMotion?.22:.22+.07*Math.sin(now*.005));
            c.drawImage(seats[i],0,seats[i].height-rows,width,rows,x,y+(i?gap:0),span,h-gap);
            c.globalAlpha=alpha;
          }
        }
      }
      c.restore();
    }
    return {draw};
  }
  return {create};
})();
