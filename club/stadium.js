'use strict';
// All art is painted on integer grids. A sprite atlas is cached per uniform.
const Stadium=(()=>{
  const ink='#0b1028',white='#fffbe7',colors=['#ffdd45','#81faff','#ff9abc','#c6ff75','#ff996e','#c296ff'];
  const bound=(v,a,b)=>Math.max(a,Math.min(b,v));
  const mix=(a,b,f)=>a+(b-a)*f;
  const accessories=typeof SevensGear==='undefined'?null:SevensGear;
  const strideRig=typeof SevensStride==='undefined'?null:SevensStride;
  const strike=strideRig?.strike??.30;
  const illustrated=typeof SevensPlayers==='undefined'?null:SevensPlayers;
  const atlas=new Map(),photos=new Map();
  function shade(hex,n){
    const val=parseInt(hex.replace('#',''),16);
    return '#'+[16,8,0].map(i=>Math.round(mix((val>>i)&255,n<0?5:255,Math.abs(n))).toString(16).padStart(2,'0')).join('');
  }
  function bitmap(w,h){
    const b=document.createElement('canvas');b.width=w;b.height=h;return b;
  }
  function picture(src){
    if(!src)return null;
    if(!photos.has(src)){const img=new Image();img.src=src;photos.set(src,img)}
    const img=photos.get(src);return img.complete&&img.naturalWidth?img:null;
  }
  function toolbox(c){
    const box=(x,y,w,h,t)=>{c.fillStyle=t;c.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h))};
    const beam=(x,y,u,v,r,t)=>{
      const count=Math.ceil(Math.max(Math.abs(x-u),Math.abs(y-v)))||1;
      for(let i=0;i<=count;i++)box(mix(x,u,i/count)-Math.floor(r/2),mix(y,v,i/count)-Math.floor(r/2),r,r,t);
    };
    const disk=(x,y,r,t)=>{for(let j=-r;j<=r;j++){const k=Math.round(Math.sqrt(r*r-j*j));box(x-k,y+j,2*k+1,1,t)}};
    return {box,beam,disk};
  }
  const numbers=['75557','26227','71747','71717','55711','74717','74757','71111','75757','75717'];
  // Edition colours belong to the player. They never inherit the home or road kit.
  const rift={
    spot:['#f3f4ff','#16192f','#f8fbff','#070515','#fbf7ff'],
    glitch:['#09102a','#00fff0','#18132f','#29fff7','#eb128d'],
    chazz:['#151a34','#f5b422','#111b37','#ffba28','#ffe699'],
    world:['#0b98ea','#95ffff','#0949c6','#23daff','#144492'],
    sandal:['#ff882a','#fff685','#ffbe4b','#de5927','#ffa443'],
    viking:['#284162','#d2f4ff','#383655','#adc0db','#81d6ff'],
    creator:['#132743','#47ffd9','#113267','#708dff','#e5fffd'],
    confidence:['#df8b51','#ffdaa3','#432381','#0a0d26','#aaff6c'],
    live:['#181830','#d94757','#fc99be','#141737','#ffd092'],
    banned:['#fff7e0','#171b30','#ff8020','#fdab28','#ff7842']
  };
  const personas=typeof SevensPersonality==='undefined'?null:SevensPersonality;
  const connections=typeof SevensConnections==='undefined'?null:SevensConnections;
  const presentation=typeof SevensPowers==='undefined'?null:SevensPowers;
  const skins={...rift,
    ...(typeof SevensEditions==='undefined'?{}:SevensEditions.palettes),
    scrim:['#4d259f','#ffdc65','#181333','#ffa821','#ffdc65'],
    doom:['#086944','#d9be64','#07372d','#07824b','#82ff57'],
    yac:['#cc1835','#fff7ee','#daa14d','#ffc654','#821d29'],
    bench:['#e8659f','#ffe6f7','#fff2fb','#f593c3','#ffc4db'],
    eclipse:['#ffb917','#fff98c','#d88810','#ffc32e','#ff6414'],
    reaper:['#221436','#9e75fd','#14132d','#443763','#74faff'],
    bullfrog:['#16ae54','#daff69','#0c6c45','#84ec41','#d0ff87'],
    shaq:['#008bb2','#77fffa','#084571','#12cfea','#003451'],
    sparks:['#159ac6','#75ffff','#284579','#039fc8','#081d5a'],
    mvp:['#ffb216','#ffed76','#ea9213','#ffd02b','#9d5006'],
    mai:['#99254e','#ffcc31','#3d1638','#bb1b41','#ffbd1e'],
    gunslinger:['#292644','#e3c38d','#59536a','#ffffff','#8c795a'],
    dootmean:['#372186','#85feff','#160c41','#8934ed','#2dfafa'],
    jbx:['#4c187e','#fc791b','#281535','#ee640e','#ffcc2a'],
    kenny:['#b83817','#ffc753','#783619','#d34b20','#ff9914'],
    quan:['#1367ce','#ffde20','#194aac','#ffd21b','#1870b5'],
    jipper:['#153ed3','#f72a44','#143798','#1263ee','#ffe022'],
    icczz:['#841d15','#ffe9ac','#f8c263','#9b140f','#ffc429'],
    turkey:['#9a2517','#ffd780','#742316','#ffd680','#7d2015'],
    halloween:['#301733','#ff7318','#120e22','#24112b','#ff730a']
  };
  function football(c,x,y){
    const {box}=toolbox(c);
    box(x-5,y-2,12,5,ink);box(x-3,y-3,8,7,ink);box(x-6,y-1,14,3,ink);
    box(x-4,y-1,10,3,'#944025');box(x-2,y-2,6,5,'#c55721');
    box(x-2,y-1,6,1,'#ff9f53');box(x-1,y-1,4,1,white);box(x-4,y,1,2,white);box(x+5,y,1,2,white);
  }
  // The nose follows the throw. Only the seams and laces roll round its long axis.
  function spiral(c,phase,hot){
    const {box}=toolbox(c);
    for(let x=-11;x<=11;x++){
      const h=Math.round(5.6*(1-(Math.abs(x)/12)**1.7));
      box(x,-h-1,1,h*2+3,ink);
      const band=Math.abs(x)===7||Math.abs(x)===8;
      box(x,-h,1,2*h+1,band?'#f7dec0':'#a9431c');
      box(x,-h,1,Math.max(1,h*.6),band?white:hot?'#ffe975':'#f08c41');
      box(x,h*.48,1,Math.ceil(h*.52),band?'#cab1a2':'#642317');
      const y=Math.sin(phase)*h;
      box(x,y,1,1,'#732e18');
      if(Math.cos(phase)>0&&Math.abs(x)<5){
        box(x,y,1,1,white);
        if(x%2===0)box(x,y-1,1,3,white);
      }
    }
  }
  // Integer scanlines keep the silhouettes sharp even on the small field canvas.
  function brush(c){
    const {box:r,beam:l,disk:d}=toolbox(c);
    function shape(col,...xy){
      const rows=xy.filter((_,i)=>i%2);
      for(let y=Math.min(...rows);y<Math.max(...rows);y++){
        const cross=[];
        for(let i=0,j=xy.length-2;i<xy.length;j=i,i+=2){
          const a=xy[i+1],b=xy[j+1];
          if((a>y)!==(b>y))cross.push(Math.round(mix(xy[i],xy[j],(y-a)/(b-a))));
        }
        cross.sort((a,b)=>a-b);
        for(let j=0;j<cross.length;j+=2)r(cross[j],y,cross[j+1]-cross[j]+1,1,col);
      }
    }
    function line(color,w,...p){
      for(let j=2;j<p.length;j+=2)l(p[j-2],p[j-1],p[j],p[j+1],w,color);
    }
    return {r,l,d,shape,line};
  }
  // A player is drawn on a 112-pixel grid. Paint into the atlas at native
  // resolution, then reuse the same frame for field, cards and locker room.
  const W0=152,H0=148,AX=76,AY=137,HEIGHT=112;
  const tones=new Map();
  function pigment(hex){
    if(!tones.has(hex)){
      const rgb=parseInt(hex.slice(1),16);
      tones.set(hex,0xff000000|((rgb&255)<<16)|(rgb&65280)|(rgb>>16));
    }
    return tones.get(hex);
  }
  function tint(a,b,t){
    const u=parseInt(a.slice(1),16),v=parseInt(b.slice(1),16);
    let rgb=0;
    for(const shift of [0,8,16])rgb|=Math.round(mix(u>>shift&255,v>>shift&255,t))<<shift;
    return '#'+(rgb+0x1000000).toString(16).slice(1);
  }
  const ramps=new Map();
  function ramp(base){
    if(!ramps.has(base)){
      // Cool reflected light under the pads, warm light from the upper left.
      const deep=tint(base,'#140e31',.72),dim=tint(base,'#211841',.41);
      ramps.set(base,[deep,dim,base,tint(base,'#fff3dc',.38),tint(base,'#fffbda',.79)]);
    }
    return ramps.get(base);
  }
  function pixelStudio(ctx){
    const image=ctx.createImageData(W0,H0),bits=new Uint32Array(image.data.buffer);
    let X=AX,Y=AY-HEIGHT;
    const round=Math.round;
    function shift(x,y){X=AX+round(x);Y=AY-HEIGHT+round(y)}
    function fill(x,u,y,col){
      if(y<0||y>=H0||u<0||x>=W0)return;
      const a=y*W0;
      bits.fill(col,a+Math.max(0,x),a+Math.min(u+1,W0));
    }
    function r(x,y,w,h,t){
      const a=X+round(x),b=Y+round(y),col=pigment(t);
      for(let j=0;j<h;j++)fill(a,a+w-1,b+j,col);
    }
    function l(x,y,u,v,w,t){
      const n=Math.ceil(Math.max(Math.abs(x-u),Math.abs(y-v)))||1,col=pigment(t);
      for(let i=0;i<=n;i++){
        const a=X+round(mix(x,u,i/n))-(w>>1),b=Y+round(mix(y,v,i/n))-(w>>1);
        for(let j=0;j<w;j++)fill(a,a+w-1,b+j,col);
      }
    }
    function e(t,w,...a){for(let i=2;i<a.length;i+=2)l(a[i-2],a[i-1],a[i],a[i+1],w,t)}
    function d(x,y,b,t,h=b){
      const col=pigment(t);
      for(let j=-h;j<=h;j++){
        const k=round(Math.sqrt(1-j*j/(h*h))*b);
        fill(X+round(x)-k,X+round(x)+k,Y+round(y)+j,col);
      }
    }
    function p(color,...a){
      let lo=1e3,hi=-1e3;
      for(let i=1;i<a.length;i+=2){a[i]=round(a[i]);lo=Math.min(lo,a[i]);hi=Math.max(hi,a[i])}
      const col=pigment(color),cross=[];
      for(let y=lo;y<hi;y++){
        cross.length=0;
        for(let i=0,j=a.length-2;i<a.length;j=i,i+=2){
          const h=a[i+1],k=a[j+1];
          if((h>y)!==(k>y))cross.push(round(mix(a[i],a[j],(y-h)/(k-h))));
        }
        if(cross.length===2)fill(X+Math.min(...cross),X+Math.max(...cross),Y+y,col);
        else{
          cross.sort((a,b)=>a-b);
          for(let i=0;i<cross.length;i+=2)fill(X+cross[i],X+cross[i+1],Y+y,col);
        }
      }
    }
    function done(){ctx.putImageData(image,0,0)}
    return {r,l,e,d,p,shift,done};
  }
  const golds=['#602538','#ab4c23','#ee9320','#ffdb52','#fff8ac'];
  const frost=['#222242','#49536b','#8598af','#cbd9e2','#fffcee'];
  const skinTones=[
    ['#4b1c35','#9b4948','#d77857','#f6a779','#ffe1af'],
    ['#32142a','#5f2732','#8e4338','#c97653','#f3ad7f'],
    ['#5c2842','#bd655b','#ee9675','#ffcb96','#ffedc0'],
    ['#49253b','#b15b55','#ed9679','#ffdbb2','#fff0ca']
  ];
  const charcoal=['#100e24','#1a1931','#312e48','#545675','#91859a'];
  const identities={
    csn:'prism',chazz:'prism',mvp:'ponytail',icczz:'twintail',alto:'crest',sushi:'maw',angy:'bite',
    lunar:'shade',matteh:'mirror',kalios:'pulse',vishy:'hood',death:'nebula',meritor:'starlight',
    davante:'racer',lyndeaux:'horn',majorsyn:'spikes',pulzy:'balaclava',uki:'wrap',
    rocketman:'beak',pants:'spark',leadoffplague:'tint'
  };
  function playerKey(card){
    return (card?.name||'').toLowerCase().replace(/^\[300\]\s*/,'').replace(/[^a-z0-9]/g,'');
  }
  function uniform(tid,away,gear={},number=7,ovr,skin,card){
    const t=team(tid),custom=skins[skin],name=playerKey(card);
    const [kit,band,pants,accent,glass]=custom||[away?'#f0f7ff':t.color,away?t.color:(t.trim||'#ffffff'),away?t.color:'#edf6ff',t.color];
    let seed=0;
    for(const ch of name||String(number))seed=(seed*31+ch.charCodeAt(0))&65535;
    const motif=card?.print?.fx||(card?.signature&&typeof L!=='undefined'&&L?.playbook?.signatures?.[card.signature]?.fx)||'';
    const worn=Object.fromEntries(Object.entries(gear||{}).filter(([k,v])=>
      (!custom||['dance','stride','aura'].includes(k))&&(k.includes(':')||!['standard','team'].includes(v))));
    const num=worn.number||String(number===100?1:number||7).slice(-2);
    const dyes={gloves:clothTones[worn.gloves],sleeves:clothTones[worn.sleeves],cleats:clothTones[worn.cleats]};
    for(const arm of ['left','right']){
      for(const slot of ['sleeves','gloves']){
        const k=arm+':'+slot;
        dyes[k]=worn[k]?clothTones[worn[k]]:dyes[slot];
      }
      dyes[arm+':tattoo']=worn[arm+':tattoo']||worn.tattoo;
    }
    return {team:tid,kit,band,pants,accent,glass,skin,gear:worn,num,goldCleats:ovr>=99,dyes,
      model:card?.model,role:card?.role,editionId:card?.id,motif,look:skin?'':identities[name]||'',seed};
  }

  const clothTones={mint:'#42ffc1',onyx:'#161834',lemon:'#baf51f',candy:'#f62c8b',gold:'#ffa90f',plasma:'#be59ff',glacier:'#57d9fc',
    ember:'#ff4318',midnight:'#383852',black:'#141933',arctic:'#65cdf8',wrap:'#f4ece1',blaze:'#d82c19',
    pulse:'#8c45ff',ice:'#63edff',rose:'#ff52a6',neon:'#d0ff19',eclipse:'#7046dc',flame:'#ff4618'};
  const shells={glacier:'#dff7ff',carbon:'#34394a',royal:'#ffb619',nova:'#7028f5',falcon:'#244186',
    comet:'#821244',ronin:'#321630',orca:'#055476',circuit:'#151734',ram:'#8632af',cherry:'#ff83ba'};
  const glasses={black:'#283451',ice:'#00d4ff',flare:'#ff5e12',prism:'#02ffd5',toxic:'#bbff13',rose:'#ff4990',violet:'#a674ff'};
  const teamMasks={
    mist:'#8bf575',bats:'#d79aff',ghost:'#aaeaff',slice:'#ff7d94',claw:'#ff4738',shock:'#bd65ff',
    orbit:'#fff0c4',moon:'#fc993b',rush:'#f9452b',slash:'#ef7c30',vortex:'#66e9df'
  };
  // Offsets from the hip. Every other entry is a passing or contact pose.
  // The down leg travels back at turf speed as the other knee comes through.
  const cycle=[
    [12,-22,22,-1,0],[9,-20,12,0,0],[4,-20,1,0,0],[-2,-20,-11,-1,1],
    [-9,-22,-22,-5,1],[-14,-26,-30,-11,2],[-14,-28,-34,-20,2],[-10,-27,-32,-28,3],
    [-5,-25,-25,-35,3],[3,-20,-18,-32,3],[11,-24,-10,-28,3],[18,-30,-3,-24,2],
    [22,-39,9,-22,2],[22,-40,23,-19,1],[21,-34,31,-15,0],[17,-28,30,-9,0]
  ];
  function sprite(u,f=0,pose='run',held=false,mirror=false){
    const {gear,skin:k,look,seed=0,awake,role}=u;
    const fx=u.motif||'';
    const id=[k,awake,fx,look,role,seed,u.kit,u.band,u.pants,u.accent,u.num,u.blank,gear.shell,gear.visor,gear.gloves,gear.sleeves,gear.cleats,u.goldCleats,pose,f,held,mirror].join('|');
    const cached=atlas.get(id);
    if(cached){
      // Keep live frames hot while the next team or pack is being drawn.
      if(atlas.size>=410){atlas.delete(id);atlas.set(id,cached)}
      return cached;
    }
    if(atlas.size>=410)atlas.delete(atlas.keys().next().value);
    const b=bitmap(W0,H0),{r,l,e,d,p,shift,done}=pixelStudio(b.getContext('2d'));
    const outline='#120e25',paper='#fff9e9',glint='#fffed3',gold=golds,steel=frost,black=charcoal;
    const goldBody=k==='mvp'||k==='eclipse',spirit=k==='shaq'||k==='sparks',spotted=k==='spot',bon=k==='yac';
    const olympic=k==='viking'||k==='confidence'&&awake;
    // Keep the same appearance across seasons, jerseys and lineup slots.
    const standard=!k&&!look;
    const style=standard?((seed>>2)^seed)%8:-1;
    const hairColor=standard?[charcoal,ramp('#653736'),ramp('#d0934a'),ramp('#392230')][seed>>5&3]:null;
    const pony=k==='mvp'||k==='eclipse'||look==='ponytail',twins=k==='bench'||look==='twintail';
    const leanBuild=twins||pony||(standard&&role==='WR'&&!!(seed&32))||(k==='confidence'&&!awake)||k==='glitch'||k==='chazz';
    const big=olympic||role==='OL'||k==='sandal'||k==='live';
    const width=olympic?5:big?3:leanBuild?-2:role==='QB'?1:0;
    const hallow=k==='halloween',harvest=k==='turkey',festival=hallow||harvest;
    const ring=teamMasks[fx]||u.band;
    const kit=goldBody?gold:spotted?(awake?black:ramp('#e6edf9')):ramp(u.kit);
    const trim=ramp(festival?ring:u.band),pants=goldBody?gold:spotted?kit:ramp(u.pants);
    const flesh=skinTones[bon||look==='spikes'?1:twins||pony||look==='shade'?3:k==='banned'?2:!k?seed%4:0];
    const skin=goldBody?gold:spotted?kit:k==='bullfrog'?ramp('#73cd32'):k==='doom'||k==='creator'?steel:
      k==='live'?ramp('#f5c49d'):k==='scrim'?ramp('#d79659'):k==='reaper'?ramp('#dbcdb9'):spirit||k==='world'?ramp('#20bdde'):flesh;
    const cloves=goldBody?gold:k==='banned'||k==='confidence'||k==='bullfrog'||spotted?skin:
      k==='doom'||k==='viking'||k==='creator'?steel:k==='quan'||k==='live'||k==='jbx'||k==='glitch'?black:
      k==='jipper'?ramp('#ed2042'):ramp(clothTones[gear.gloves]||'#f3eee6');
    const socks=goldBody?gold:k==='live'?skin:spotted?kit:ramp('#dee8fc');
    const shoes=u.goldCleats?gold:ramp(clothTones[gear.cleats]||(!k?'#e9ebf9':u.accent));
    const phase=f*Math.PI/8,wave=Math.sin(phase),sway=Math.round(wave*2),bob=Math.round(Math.cos(phase)*1.4);
    const dash=pose==='juke',sky=pose==='sky'||pose==='catch',run=pose==='run'||dash;
    const press=pose==='block'||pose==='swim'||pose==='spin',cock=pose==='pass',release=pose==='release',boot=pose==='kick'||pose==='punt',sit=pose==='bench';
    const kicking=boot&&strideRig?.kickPose(f*.86/15,pose==='punt');
    // Ready stances are built around the same planted foot as the stride.
    const idle=pose==='idle',ready=idle&&!held,listen=pose==='huddle';
    const force=ready&&(big||k==='banned');
    const cocky=ready&&(!big&&(style===1||style===4)||twins||pony||k==='mai'||bon||k==='scrim'||k==='glitch'||k==='jipper');
    const lift=run?[-2,1,2,2,0,-2,-4,-5][f%8]:0;
    const crouch=sit?15:press?11:listen?8:dash?6:force?3:0;
    const hipX=kicking?Math.round(kicking[0].shift*.5):run?Math.round(wave*(dash?9:2)):cocky?-4:leanBuild?-2:0,hipY=kicking?112+Math.round(kicking[0].hip*.5):62+lift+crouch;
    const lean=kicking?Math.round(kicking[0].lean*.49):press?14:listen?9:dash?12+2*sway:run?10:sky?7:cock?-5:boot?-4:release?7:sit?5:force?4:cocky?3:leanBuild?2:1;
    const cx=hipX+lean,cy=hipY-28+(press?4:run?2:0)+(run?0:Math.round(wave));
    const hx=cx+(press?8:run?6:sky?5:2),hy=cy-19+(press?5:listen?2+Math.max(0,bob):run?3:0);
    const HH=held&&!sky,swish=Math.round(Math.sin(phase-.7)*3);
    const broad=width+12;
    function pin(x,y,stone='#e3343d',s=3){
      d(x,y,s+1,outline);d(x,y,s,gold[2]);d(x,y-1,s-1,gold[4]);
      d(x,y,s-1,stone);r(x-1,y-1,1,1,paper);
    }
    // Rounded, tapered muscle with a separate shadow plane and reflected rim.
    function segment(x,y,a,z,w,v,col,far=false){
      const length=Math.hypot(a-x,z-y)||1;
      let nx=(z-y)/length,ny=(x-a)/length;
      if(nx+ny<0){nx=-nx;ny=-ny}
      const point=(t,q)=>[mix(x,a,t)+nx*q,mix(y,z,t)+ny*q];
      const panel=(c,...pairs)=>p(c,...pairs.flatMap(([t,q])=>point(t,q)));
      d(x,y,w,outline);d(a,z,v,outline);
      panel(outline,[0,-w],[.4,-w-1],[1,-v],[1,v],[.4,w+1],[0,w]);
      d(x,y,w-1,col[0]);d(a,z,v-1,col[0]);
      panel(col[0],[0,1-w],[.39,-w],[1,1-v],[1,v],[.36,w],[0,w-1]);
      panel(col[1],[0,1-w],[.32,1-w],[1,1-v],[1,v-2],[.45,w-2],[.24,w-1],[0,w-2]);
      panel(col[far?1:2],[0,2-w],[.36,1-w],[.99,1-v],[.92,v*.22],[.61,0],[.32,w*.48],[.14,w*.33]);
      panel(col[far?2:3],[.12,2-w],[.43,1-w],[.82,1-v],[.54,3-v],[.24,3-w]);
      if(!far)l(...point(.28,1-w),...point(.49,1-w),1,col[4]);
      if(length>12)l(...point(.6,v-1),...point(.85,v-1),1,col[2]);
    }
    function cuff(x,y,a,z,t,h,col){
      const u=mix(x,a,t),v=mix(y,z,t),n=Math.hypot(a-x,z-y)||1,dx=(z-y)/n*h,dy=(x-a)/n*h;
      l(u-dx,v-dy,u+dx,v+dy,3,col[0]);l(u-dx,v-dy-1,u+dx,v+dy-1,2,col[2]);l(u-dx,v-dy-1,u,v-1,1,col[4]);
    }
    function foot(x,y,angle,far){
      const a=shoes,t=far?1:2;
      shift(x,y);
      // Three toe-off angles, heel lifted for the recovery.
      function pt(x,y){
        return [[x,y],[x-.38*y,.4*x+y],[.55*x-.87*y,.84*x+.55*y],[-y,x]][angle].map(Math.round);
      }
      const sole=(c,...points)=>{const v=[];for(let i=0;i<points.length;i+=2)v.push(...pt(points[i],points[i+1]));p(c,...v)};
      const seam=(col,w,...points)=>{for(let i=2;i<points.length;i+=2)l(...pt(points[i-2],points[i-1]),...pt(points[i],points[i+1]),w,col)};
      sole(outline,-6,-7,3,-7,5,-4,12,0,13,4,9,6,-5,6,-7,4);
      sole(a[0],-5,-5,2,-6,6,-2,11,1,12,4,-5,5);
      sole(a[t],-5,-4,2,-5,4,-2,10,1,10,3,-5,3);
      sole(a[t+1],-5,-4,1,-4,-1,0,-4,2);seam(a[4],1,4,-1,10,1,11,2);
      seam(a[1],2,-4,0,0,1,4,-1);
      seam(a[4],1,-3,3,10,3);
      for(let j=0;j<3;j++){seam(outline,1,j*2,-5+j,j*2-2,-3+j);seam(a[4],1,j*2,-4+j,j*2-1,-3+j);seam(outline,2,j*6-4,5,j*6-3,6)}
    }
    function leg(far){
      const dir=far?1:-1,x=hipX+dir*(6+Math.max(width,0)),y=hipY+1;
      let m=x+dir*3+3,n=84+(far?-2:0),a=x+dir*(leanBuild?3:6),z=106-(far?3:0),angle=0;
      if(force){m+=dir*5;n+=2;a+=dir*5}
      if(cocky){m+=far?7:-1;a+=far?11:-1;if(far)n-=3}
      if(run){
        const step=(f+(far?8:0))%16;
        [m,n,a,z,angle]=cycle[step];
        m+=x;n+=105+Math.round(lift*.5);a+=x;z+=105;
        if(dash){m+=dir*3;n+=4;a+=dir*5;z=Math.min(105,z+3)}
      }else if(press){[m,n,a,z]=far?[21,84,17,104]:[-7,87,-25,104];angle=far?0:1}
      else if(listen){[m,n,a,z]=far?[19,84,14,104]:[-5,85,-17,106]}
      else if(sky){[m,n,a,z,angle]=far?[25,59,18,80,2]:[-11,80,-31,91,2]}
      else if(cock||release){[m,n,a,z]=far?[18,84,23,103]:[-11,82,-18,105]}
      else if(sit){[m,n,a,z]=far?[19,79,21,105]:[-12,78,-14,106]}
      else if(kicking){
        const limb=kicking[+far];
        m=x+Math.round(limb.kx*.5);n=112+Math.round(limb.ky*.5);
        a=x+Math.round(limb.x*.5);z=112+Math.round(limb.y*.5);
        angle=limb.toe>70?3:limb.toe>40?2:limb.toe>14?1:0;
      }else if(boot&&far){
        const v=f/15*2.3-.7;
        m=x+Math.round(22*Math.sin(v));n=y+Math.round(22*Math.cos(v));
        a=m+Math.round(23*Math.sin(v*1.36));z=n+Math.round(21*Math.cos(v*1.36));angle=f<6?2:f<10?1:0;
      }
      const bulk=big?1:0;
      segment(m,n,a,z,5+bulk,4,socks,far);
      if(k!=='live'&&!spotted){
        const wrap=k==='viking'||k==='doom'||k==='creator'?steel:k==='jipper'||k==='banned'?trim:kit;
        segment(m,n,mix(m,a,.56),mix(n,z,.56),5+bulk,4,wrap,far);
        cuff(m,n,a,z,.49,4,trim);
        if(k==='viking'||k==='doom'||goldBody)l(m-2,n,mix(m,a,.55)-1,mix(n,z,.55),2,wrap[4]);
      }
      const cloth=k==='live'?skin:k==='banned'?ramp('#fe7425'):pants;
      segment(x,y,m,n,7+bulk,6+bulk,cloth,far);
      if(spotted){
        d(mix(x,m,.44),mix(y,n,.44),4,awake?paper:outline,3);
        d(mix(m,a,.51),mix(n,z,.51),2,awake?paper:outline,3);
      }else if(k==='live'){
        const pink=ramp('#ff8ea8');
        segment(x,y,mix(x,m,.55),mix(y,n,.55),8,7,pink,far);cuff(x,y,m,n,.63,7,ramp('#ffdfef'));
        for(let j=0;j<2;j++)d(x+j*3,y+j*5,1,'#b71a42');
      }else{
        if(k==='banned')for(const j of [.14,.45,.76])cuff(x,y,m,n,j,6,black);
        else{
          l(x-5,y-1,m-5,n,3,kit[1]);l(x-5,y-1,m-5,n,1,trim[3]);
          l(x-4,y+1,mix(x,m,.67)-4,mix(y,n,.67),1,trim[2]);
        }
        shift(m,n);
        const pad=goldBody?gold:k==='doom'||k==='creator'||k==='viking'?steel:cloth;
        p(outline,-6,-4,-1,-7,5,-5,6,1,2,6,-4,5,-6,2);
        p(pad[1],-5,-3,0,-6,5,-4,4,2,0,5,-5,2);
        p(pad[far?1:2],-4,-3,1,-5,4,-3,3,1,0,3,-3,1);
        e(pad[3],1,-4,0,-4,-3,1,-5,3,-4);r(-2,-3,3,1,pad[4]);
        if(k==='chazz'||spirit||goldBody)e(trim[3],1,-3,-2,0,1,4,-3);
        shift(0,0);
      }
      foot(a,z,angle,far);shift(0,0);
    }

    function feather(x,y,dx,dy,w,a){
      const h=Math.hypot(dx,dy)||1;
      const pt=(t,n)=>[x+t*dx+n*dy/h,y+t*dy-n*dx/h];
      p(outline,...pt(0,0),...pt(.4,w+1),...pt(1,1),...pt(.8,-w),...pt(.28,-w-1));
      p(a[1],...pt(0,0),...pt(.4,w),...pt(.96,1),...pt(.76,1-w),...pt(.28,-w));
      p(a[2],...pt(0,0),...pt(.35,w-1),...pt(.91,1),...pt(.5,0),...pt(.65,-w*.6),...pt(.25,-1));
      l(...pt(.18,0),...pt(.81,1),1,a[3]);l(...pt(.53,-.8),...pt(.75,0),1,a[4]);
    }
    function drape(a,ragged=false){
      const v=run?21:4+swish,w=run?16:0;
      shift(cx,cy);
      p(outline,-10,-2,-19,4,-22-v,28-w,-25-v,43-w,-31-v,57-w,-16-v,54-w,-8-v,60-w,4,56-w,12,58-w,10,1);
      p(a[0],-9,0,-17,6,-20-v,28-w,-23-v,43-w,-27-v,55-w,-16-v,52-w,-8-v,58-w,5,53-w,10,55-w,7,5);
      p(a[1],-10,1,-17,8,-21-v,32-w,-22-v,45-w,-26-v,54-w,-17-v,51-w,-13,29,-4,20);
      p(a[2],-11,2,-19-v,26-w,-21-v,45-w,-17-v,35-w,-14-v,22-w/2);
      e(a[3],1,-12,3,-18-v,27-w,-21-v,42-w);
      p(a[1],-9,27,-16-v,51-w,-8-v,56-w,-6-v,41-w);
      e(ragged?a[3]:gold[2],1,-25-v,51-w,-16-v,49-w,-8-v,54-w,-3,49-w);
      if(ragged)for(let i=0;i<4;i++)p(outline,-26-v+i*7,58-w,-21-v+i*7,46-w+i,-24-v+i*7,60-w);
      shift(0,0);
    }
    function lock(x,y,w,h,a,bend){
      // Stepped S-curves preserve separate clumps even on the small portraits.
      shift(x,y);
      const m=Math.round(bend*.62);
      p(outline,-w,-1,-2,-w,w,0,w+1,h*.34,w+m,h*.57,bend+w,h*.84,bend-2,h,bend-w,h-3,m-w-1,h*.67,-w-2,h*.34);
      p(a[0],1-w,0,0,1-w,w-1,1,w,h*.32,w+m-1,h*.6,bend+w-1,h*.8,bend-2,h-2,m-w,h*.65,-w-1,h*.36);
      p(a[1],2-w,0,1,0,2,h*.25,m+w-1,h*.74,bend-2,h-4,m-w+1,h*.65,-w,h*.34);
      e(a[2],2,1-w,2,1-w,h*.36,m,h*.65,bend-1,h*.77);
      e(a[3],1,1-w,h*.31,m-1,h*.55);
      r(2-w,Math.round(h*.32),2,2,a[3]);r(3-w,Math.round(h*.32)-1,1,1,a[4]);
      shift(0,0);
    }
    function train(){
      if(k==='jipper'||k==='reaper'||k==='doom')drape(ramp(k==='jipper'?'#eb193f':k==='doom'?'#098451':'#522885'),k==='reaper');
      if(k==='kenny'||harvest){
        const a=ramp('#f47a29'),b=ramp('#ab251d'),g=ramp('#ffd481');
        shift(cx-8,cy+14);
        if(k==='kenny')for(let j=0;j<8;j++){
          const angle=(j-3.5)*.34;
          feather(0,0,-34*Math.cos(angle)-2,-34*Math.sin(angle)+sway,6,j%2?b:a);
          feather(0,0,-24*Math.cos(angle),-24*Math.sin(angle),4,j%2?g:b);
        }
        else for(let j=0;j<3;j++)feather(-6,-10,-20+j*5,-4-j*7+swish,4,j===1?g:a);
        shift(0,0);
      }
      if(style===1||style===5){
        for(let i=0;i<3;i++)lock(hx-12-i,hy+6,3,21+i*4,hairColor,-i*5+sway-(run?16:2));
      }
      if(pony||k==='mai'){
        const a=pony&&k?gold:k==='mai'?ramp('#723944'):ramp('#262348');
        lock(hx-12,hy-8,6,run?29:40,a,run?-24:-9+sway);
        lock(hx-15,hy-8,5,run?23:31,a,run?-28:-13+swish);
        lock(hx-13,hy-11,6,run?20:27,a,run?-19:-14+sway);
      }
      if(twins||bon){
        const a=ramp(twins?'#925043':'#382134');
        for(const sign of [-1,1])for(let i=0;i<3;i++)
          lock(hx+sign*(10+i),hy+7,twins?4:2,twins?33-i*3:24+i*2,a,sign*(4+i*2)+sway-(run?15:0));
      }
      if(k==='scrim'){
        const h=hipY,tail=[hipX-8,h,hipX-23,h+5,hipX-34,h-2,hipX-36,h-13+swish,hipX-31,h-19+swish];
        e(outline,6,...tail);e('#9f5035',4,...tail);e('#f4b564',2,...tail);
        for(let j=0;j<4;j++)r(hipX-37+j%2,h-j*4+swish,4,2,'#5b2933');
        d(hipX-31,h-19+swish,2,'#ffdfae');
      }
      if(k==='confidence'||k==='mai'||k==='mvp'||k==='viking'){
        const a=k==='viking'?ramp('#3369a1'):k==='mvp'?gold:ramp('#d21e48');
        shift(hipX-8,hipY-3);
        for(const j of [1,0]){
          const x=-(run?32:15)-j*6,y=(run?-1:22)+j*9+swish;
          p(outline,2,-3,-10,2,x-4,y-6,x-3,y+5,x+5,y+1,4,3);
          p(a[1],1,-1,-9,3,x-3,y-4,x-2,y+3,x+4,y,2,2);
          p(a[2],1,-2,-9,2,x-3,y-4,x+2,y,-6,4);
          e(a[3],1,-3,0,-10,3,x-1,y-3);
          e(gold[3],1,x+1,y-4,x+1,y-1,x+3,y+1);
        }
        shift(0,0);
      }
      if(k==='chazz'||k==='icczz'||k==='glitch'||k==='creator'||k==='dootmean'||hallow||style===2){
        const a=k==='chazz'?gold:hallow||style===2?trim:k==='icczz'?ramp('#cd3223'):ramp(k==='glitch'?'#ff0c88':'#53ebfc');
        shift(cx,cy);
        for(let j=0;j<2;j++){
          const x=-31-j*5-(run?15:0),y=(run?1:16)+swish+j*9;
          p(outline,-7,-6,-20,1,x+8,y-3,x,y-5,x+4,y+7,x+10,y+4,-6,2);
          p(a[1],-7,-4,-20,2,x+7,y-1,x+2,y-3,x+5,y+5,-8,1);
          e(a[3],2,-8,-4,-19,2,x+7,y+1,x+2,y-2);l(x+6,y,x+10,y-1,1,a[4]);
        }
        shift(0,0);
      }
    }
    function glove(x,y,far,open){
      const a=cloves;
      shift(x,y);
      if(open){
        for(let j=0;j<4;j++){
          const q=j*2-3,v=-8+Math.abs(j-1);
          l(q,-2,q*1.5,v,3,outline);l(q,-2,q*1.5,v,1,a[j<2?3:2]);
        }
        l(-3,0,-7,-4,4,outline);l(-3,0,-7,-4,2,a[3]);
      }
      p(outline,-6,-3,-2,-6,3,-5,6,-2,6,3,2,7,-3,5,-6,2);
      p(a[0],-5,-3,-2,-5,3,-4,5,-2,4,3,2,5,-3,4,-5,1);
      p(a[far?1:2],-4,-2,-2,-5,3,-3,4,0,2,3,-4,1);
      r(-3,-3,3,4,a[3]);r(-3,-4,2,2,a[4]);l(3,-2,4,0,1,a[4]);
      if(!open){
        for(let j=0;j<3;j++){l(j*2-2,0,j*2-3,3,1,a[0]);r(j*2-1,1,1,2,a[3])}
        if(!held&&pose==='idle'&&!far){
          p(outline,-6,0,-4,7,1,9,4,6,6,1,2,-3);p(a[1],-5,0,-3,6,1,7,4,3,1,-2);
          l(-4,-1,-1,4,2,a[2]);e(a[3],1,-4,0,-3,3,0,5);l(3,-1,5,3,3,outline);l(3,-1,4,3,2,a[3]);
          for(let j=0;j<3;j++)r(j*2-3,5+j%2,1,1,a[3]);
        }
      }
      if(gear.gloves||goldBody)e(a[4],1,-4,-2,-2,0,2,-2);
      shift(0,0);
    }
    function ball(x,y){
      shift(x,y);
      p(outline,-13,2,-10,-4,-5,-8,3,-9,10,-7,13,-4,11,2,6,6,0,8,-8,7,-12,5);
      p('#52212e',-11,2,-8,-4,-3,-7,5,-8,11,-5,10,0,5,5,-2,7,-10,5);
      p('#a34527',-11,2,-8,-3,-3,-6,5,-7,10,-5,7,0,-2,4,-10,4);
      p('#e28042',-10,1,-6,-4,2,-6,8,-6,-1,-1,-8,2);
      l(-5,-1,4,-4,2,'#783331');l(-5,-2,4,-5,1,paper);
      for(let i=0;i<5;i++)l(-5+2*i,-3-i*.7,-4+2*i,-1-i*.7,1,paper);
      for(const s of [-1,1])e('#ffedce',2,7*s-2,-5-2*s,7*s,0-2*s,7*s,4-2*s);
      l(-9,2,-5,4,2,cloves[3]);l(-9,4,-5,5,1,cloves[4]);shift(0,0);
    }
    function pad(x,y,far){
      const v=k==='doom'||k==='viking'||k==='creator'?steel:k==='reaper'?black:k==='jipper'?ramp('#2354c5'):kit;
      const line=k==='viking'||k==='doom'||k==='mai'||k==='jipper'||spirit?gold:trim;
      shift(x,y);
      if(k==='confidence'||spotted){
        d(0,0,awake&&k==='confidence'?10:7,outline);d(0,0,awake&&k==='confidence'?9:6,skin[1]);
        d(-1,-2,awake&&k==='confidence'?7:5,skin[2]);e(skin[3],2,-5,0,-4,-4,0,-6,3,-5);
        if(spotted)d(1,-2,4,awake?paper:outline,3);
      }else{
        p(outline,-10,2,-9,-4,-5,-8,4,-9,8,-6,9,3,6,10,-1,12,-10,8);
        p(v[0],-9,1,-7,-5,-4,-7,3,-8,7,-5,8,3,5,9,-1,10,-8,8);
        p(v[1],-8,0,-6,-5,-1,-7,5,-6,7,0,3,6,-4,6,-8,4);
        p(v[far?1:2],-8,1,-6,-4,-2,-6,4,-6,5,-1,1,3,-8,4);
        p(v[3],-8,0,-6,-4,0,-6,4,-6,0,-3,-4,-2);
        e(v[4],1,-8,-1,-5,-5,-1,-6,1,-6);r(-6,-3,2,1,paper);
        e(line[1],3,-8,5,0,8,6,6);e(line[3],2,-8,4,-1,6,6,5);
        if(k==='viking'||look==='spikes'||hallow&&fx==='claw'){
          for(let i=0;i<3;i++)feather(-6+i*4,-4,-5+i*2,-6-i%2*3,2,steel);
        }else if(k==='live'){
          e(black[3],1,-6,-4,-1,-6,4,-4);r(-6,5,11,3,black[0]);
        }else if(k==='banned')r(-8,-2,14,4,outline);
        else if(k==='doom'||k==='creator'||k==='mai'||k==='viking'||goldBody||spirit)pin(-1,0,k==='doom'?'#1cdb73':k==='viking'?'#2871a9':spirit?'#33dcfe':'#d11d45');
        else{e(line[2],1,-5,0,-1,2,3,-2,0,-1);r(-6,7,7,1,line[3])}
      }
      shift(0,0);
    }
    const hands=[];
    function arm(far){
      const dir=far?1:-1,x=cx+dir*broad,y=cy+(far?0:2),arc=Math.cos(phase-.1)*dir;
      let m=x+dir*(far?7:8),n=y+15,a=m-dir*(far?5:1),z=y+(far?25:30);
      if(far&&leanBuild){m+=2;a-=3;z-=4}
      if(!far&&!HH&&!run&&!press){a+=bob;m+=Math.round(wave);z+=1}
      if(force){m+=dir*2; a-=dir*4; z-=4}
      if(cocky&&far){m=x+10;n=y+14;a=x+1;z=y+22}
      if(ready&&k==='creator'&&far){m=x+10;n=y+13;a=x+14;z=y-3+sway}
      if(ready&&k==='live'&&!far){m=x-10;n=y+14;a=x-3;z=y-8+sway}
      if(ready&&(k==='doom'||k==='shaq'||k==='confidence'&&awake)&&!far){
        m=x-10;n=y+14;a=x-17;z=y+sway;
      }
      if(run){
        m=x+Math.round(arc*13)-5;n=y+14-Math.round(arc*arc*5);
        a=m+Math.round(11+arc*4);z=n-Math.round(arc*13);
      }
      if(HH){
        if(!far){m=x-(run?8:5);n=y+16;a=m+14;z=n-(run?2:0)}
        else if(!run){m=x+4;n=y+14;a=x+1;z=n+10}
        if(cock||release){
          if(!far){
            const v=release?Math.min(1,f/13):0;
            m=x-14+Math.round(v*34);n=y+1-Math.round(10*Math.sin(v*Math.PI));
            a=m-4+Math.round(v*21);z=n-15+Math.round(v*22);
          }else{m=x+7;n=y+11;a=m+11;z=n-8}
        }
      }
      if(release&&!held&&!far){
        const v=Math.min(1,f/13);
        m=x-13+Math.round(v*36);n=y+1-Math.round(12*Math.sin(v*Math.PI));
        a=m-4+Math.round(v*23);z=n-14+Math.round(v*23);
      }
      if(dash&&far){m=x+11;n=y+8;a=m+14;z=n-3+sway}
      if(sit){m=x+dir*6;n=y+17;a=m-dir*4;z=n+13}
      if(listen){
        m=x+dir*2;n=y+16;
        a=far?19:-5;z=far?77:78;
      }
      if(press){m=x+(far?10:5);n=y+14;a=m+15;z=n-5+(far?-7:1)+sway}
      if(pose==='swim'&&!far){m=x-7+f;n=y-9-Math.round(9*wave);a=m+4+f;z=n-12}
      if(boot){m=x+dir*11;n=y+10;a=m+dir*13;z=n+4}
      if(sky){[m,n,a,z]=far?[x+14,y-12,x+23,y-26]:pose==='sky'?[x-14,y+9,x-30,y+12]:[x+9,y-10,x+20,y-20]}
      const sleeve=clothTones[gear.sleeves]?ramp(clothTones[gear.sleeves]):null;
      const long=goldBody||k==='chazz'||k==='live'||k==='glitch'||k==='dootmean'||k==='reaper'||k==='jipper'||k==='creator';
      const bicep=sleeve||(long?kit:skin),fore=k==='viking'||k==='doom'?steel:bicep;
      const size=olympic?8:big?7:leanBuild?5:6;
      segment(x,y,m,n,size,size-1,bicep,far);
      segment(m,n,a,z,size-1,4,fore,far);
      if(k==='confidence'||spotted){
        if(spotted)d(m,n,3,awake?paper:outline);
        else cuff(m,n,a,z,.76,4,ramp('#6b287f'));
      }else{
        cuff(m,n,a,z,.73,4,k==='banned'?steel:k==='doom'||spirit||goldBody?gold:k==='live'?frost:trim);
        if(k==='banned'||k==='doom'||k==='viking'||k==='creator'||gear.sleeves==='wrap')cuff(m,n,a,z,.41,4,k==='banned'||k==='creator'?steel:fore);
        else if(k!=='live')cuff(x,y,m,n,.81,size-2,gear.sleeves?sleeve:kit);
        if(standard&&!gear.sleeves){
          if((seed&64)&&!far)cuff(m,n,a,z,.43,4,steel);
          if(style===3||style===6)cuff(x,y,m,n,.62,size-1,trim);
        }
        if(k==='creator'||k==='glitch'||spirit||k==='chazz')l(m-2,n,a-2,z,2,k==='chazz'?gold[3]:'#48f8ff');
      }
      glove(a,z,far,listen||sky||press||release||dash&&far);
      hands[far?1:0]=[a,z];
      if(held&&sky===far)ball(a+(sky?2:cock?0:7),z-(sky?7:cock?6:4));
      if(far)pad(x,y,true);
    }

    function jersey(){
      const a=k==='confidence'?skin:k==='banned'?ramp('#fcecce'):k==='live'?black:kit;
      const b=hipX-cx,h=hipY-cy,w=14+width,v=10+Math.round(width*.66);
      shift(cx,cy);
      p(outline,-w,-3,-5,-7,8,-6,w+2,-3,w+2,9,b+v+1,h-3,b+v+2,h+4,b+5,h+7,b-v,h+4,b-v-1,h-8,-w-2,8);
      p(a[0],-w,-1,-6,-6,8,-4,w+1,-1,w,9,b+v-1,h-2,b+v,h+4,b-2,h+4,b-v+1,h,-w+1,7);
      p(a[1],-w+2,-1,4,-5,w,-1,w,9,b+v-2,h-2,b-1,h-3,b-v+2,h-9);
      p(a[2],-8,2,4,0,w-1,2,w-1,11,b+6,h-10,b+v-1,h-7,b+4,h-6,b-5,h-10,-2,12,-6,9);
      p(a[3],-6,3,2,5,w,1,w,5,3,8);l(-5,5,2,8,1,a[4]);
      e(a[0],2,-1,0,4,5,9,0);r(2,4,4,3,trim[2]);r(3,4,2,2,trim[4]);
      const left=b-v,right=b+v;
      e(a[0],2,left,h-6,b+1,h-9,left+4,h-9);e(a[3],1,b-4,h-6,b+2,h-7,b+7,h-9);
      e(a[0],1,-w+4,4,b-6,h-8,b-3,h-5);
      p(k==='live'?'#e86584':pants[1],left,h-1,b+2,h+1,right,h-2,right,h+3,b,h+7,left,h+4);
      if(k!=='live'){
        p(pants[2],left+2,h-1,b,h+1,b+5,h+1,b+1,h+5,left+1,h+4);
        e(pants[0],1,right-1,h+1,b+1,h+4,right-6,h+3);l(left+4,h+2,b+1,h+4,1,pants[3]);
        l(b-1,h+1,b+1,h+2,1,pants[0]);l(left+2,h+1,b-5,h+1,1,pants[4]);
      }
      e(outline,4,left,h-3,b,h-1,right,h-3);e(trim[2],1,left+1,h-4,b,h-2,right,h-4);
      r(b+1,h-4,6,4,steel[3]);r(b+2,h-3,4,2,outline);
      if(!k||['scrim','bench','yac','icczz','jbx','dootmean','chazz'].includes(k)){
        const x=b-v+2,z=(run?13:3)+swish;
        p(outline,x-2,h-4,x+4,h-3,x+1,h+6,x-z+1,h+13,x-z-6,h+11,x-4,h+3);
        p(trim[0],x-1,h-3,x+3,h-3,x,h+5,x-z,h+12,x-z-4,h+10,x-3,h+3);
        e(trim[3],2,x,h-3,x-2,h+4,x-z-3,h+10);l(x-z-3,h+9,x-z+1,h+10,1,trim[2]);
      }
      if(k==='viking'||k==='mai'||k==='doom'){
        const material=k==='viking'?ramp('#944d34'):kit;
        for(const j of [-2,2,-1,1,0]){
          const u=b+j*6,z=u+j*2-(run?7:1),n=h+15-Math.abs(j)*3;
          p(outline,u-4,h-3,u+4,h-3,z+5,n-2,z,n+2,z-5,n-1);
          p(material[1],u-3,h-2,u+3,h-2,z+3,n-2,z,n,z-4,n-2);
          p(material[2],u-3,h-1,u+1,h-1,z-2,n-3,z-4,n-2);
          e(gold[2],1,z-3,n-3,z,n-1,z+3,n-3);r(z-2,n-4,2,1,gold[4]);
        }
        e(outline,6,b-14,h-4,b+2,h-2,b+14,h-4);
        e('#89402a',4,b-14,h-4,b+2,h-2,b+14,h-4);
        e(gold[3],1,b-13,h-6,b+2,h-4,b+13,h-6);pin(b+2,h-3,k==='doom'?'#1ec25b':k==='mai'?'#c72646':'#40cff2',4);
      }
      shift(cx+Math.round(b*.43)+3,cy+9);
      function digits(){
        const light=parseInt(u.kit.slice(1,3),16)+parseInt(u.kit.slice(3,5),16)*2>553;
        for(const a of [true,false])for(const [j,ch] of [...u.num].entries()){
          for(const [y,m] of [...(numbers[+ch]||numbers[7])].entries())for(let x=0;x<3;x++){
            if(!(m&(4>>x)))continue;
            // Counter the field reflection so the chest still reads left to right.
            const col=(mirror?u.num.length-1-j:j)*8+(mirror?2-x:x)*2;
            const dx=1-u.num.length*4+col-Math.round(y*lean/26);
            r(dx-(a?1:0),y*2-(a?1:0),a?4:2,a?4:2,a?kit[0]:light?ink:y===4?trim[3]:paper);
          }
        }
      }
      if(k==='reaper'){
        for(let j=0;j<4;j++)e(j<2?'#efe5ff':'#b3a0d1',2,-8+j,j*4-1,0,j*4+1,8-j,j*4-1);
        r(-1,-1,2,16,'#907798');pin(0,1,'#18fcff',2);
      }else if(k==='confidence'){
        for(let j=0;j<3;j++){
          const x=j===0?11+width:6,y=j*6;
          e(skin[1],2,-x,y-2,-x+4,y+1,0,y,3,y+1,x,y-2);
          l(-x+2,y-3,-3,y-2,1,skin[3]);
        }
        l(-1,-4,-2,11,1,skin[1]);r(0,8,3,1,skin[3]);
        e('#a92850',4,-14,15,-5,18,10,15);e('#fc6560',1,-13,14,-3,16,9,14);
      }else if(k==='doom'){
        for(let j=0;j<4;j++)for(let z=0;z<4;z++){
          const x=-11+5*j-z,y=-3+4*z;
          r(x,y,5,4,'#08262a');r(x,y,4,3,'#317245');r(x,y,3,1,'#8aaa58');r(x+1,y+1,2,2,'#164433');
        }
        l(-14,13,6,15,5,'#4b2331');r(-9,12,9,7,gold[2]);r(-8,13,7,5,black[0]);r(-6,14,3,3,gold[3]);
      }else if(k==='banned'){
        for(let j=-1;j<=15;j+=6)r(-11,j,21,3,outline);
        r(-7,3,15,7,'#d32e21');r(-6,3,13,5,'#ff991c');
        for(let j=0;j<5;j++)r(-5+2*j,4,j%2+1,3,outline);
      }else if(k==='live'){
        p(paper,-9,-10,10,-9,1,13);p('#555470',-10,-10,-8,-1,-11,0,0,16);
        p('#63627e',10,-8,8,-1,10,1,2,12);
        p('#eb132f',-7,-6,1,-3,6,-6,6,2,0,-1,-7,2);r(-2,-4,4,4,'#981628');
        for(let j=1;j<=3;j++)r(0,4*j-2,1,2,outline);
        r(-13,15,23,5,'#fe97ad');r(-13,14,24,2,white);
      }else if(k==='jipper'){
        p('#ffda67',-10,-4,10,-4,9,5,0,14,-10,5);p('#be1127',-9,-3,9,-3,7,5,0,12,-9,5);
        const glyph=(x,y,w,h)=>r(mirror?-x-w:x,y,w,h,glint);
        for(const j of [0,7])glyph(-6,j,6,2);
        glyph(-4,0,2,9);glyph(1,0,2,9);glyph(1,0,6,2);glyph(2,4,4,2);
      }else if(k==='bullfrog'){
        d(0,6,9,'#85c249',12);d(1,6,8,'#e1ee86',10);e('#fffbc4',2,-3,0,2,0,5,3);r(-3,10,7,1,'#b4c267');
      }else if(k==='quan'){
        p('#ffcb1d',-13,-8,10,-7,9,7,-12,8);
        for(const j of [-10,5]){l(j,-8,j+1,6,4,'#182763');l(j,-8,j,5,2,'#397fe6');pin(j,6,outline,1)}
        r(-7,6,11,8,'#1e3579');r(-6,7,9,5,'#337be2');r(-5,7,8,1,'#99dbff');
      }else if(spotted){
        for(const [x,y,w] of [[-6,1,4],[5,-3,3],[3,11,3],[-9,14,2]])d(x,y,w,awake?paper:outline);
      }else if(k==='chazz'||k==='glitch'||k==='creator'){
        if(k==='chazz'){
          d(0,3,9,outline);d(0,3,8,'#452853');p(gold[3],7,-7,-6,4,-1,4,-7,14,7,1,2,1);e(white,1,6,-6,-5,3,0,3);
        }else{
          const color=k==='glitch'?'#fa1f86':'#5488ff';
          for(const dir of [-1,1]){e(color,3,dir*6,-2,dir*2,3,dir*7,8);e('#5dfff1',2,dir*5,-3,dir*1,2,dir*6,7)}
          r(-1,1,2,4,paper);l(-9,12,4,12,1,color);
        }
      }else if(k==='viking'||spirit||goldBody||k==='mai'){
        const offset=k==='sparks'||k==='eclipse';
        if(offset)p(k==='sparks'?'#6327a9':'#b6471a',0,-5,10,-4,7,12,-2,17);
        for(let i=0;i<3;i++){
          e(gold[0],3,-10+i,-3+5*i,-1,2+5*i,8-i,-3+5*i);
          e(gold[3],1,-10+i,-4+5*i,-1,1+5*i,8-i,-4+5*i);
        }
        pin(-1,3,spirit?'#00f7ff':k==='viking'?'#1781ab':'#e71943',3);
      }else if(u.blank){
        // The archive has no squad number for this card. Use a kit crest.
        p(outline,-8,-1,8,-1,7,8,0,14,-7,8);
        p(trim[2],-6,0,6,0,5,7,0,12,-5,7);
        e(kit[1],2,-5,2,5,2,0,9,-1,6,4,6);l(-4,1,3,1,1,paper);
      }else digits();
      shift(0,0);
    }

    // Heads use a common three-quarter eye line. Hair and gear can break the
    // silhouette without covering the eyes or the throwing hand.
    function eyes(x,y,a,iris,soft=false,angry=false,blink=false){
      for(const side of [-1,1]){
        const u=x+5*side,v=y+(side<0?0:-1),w=side<0?6:5;
        r(u-3,v-1,w,5,a[1]);r(u-3,v,w,4,'#fff9f3');
        if(!blink){
          r(u-1,v,3,4,outline);r(u,v+2,2,2,iris);r(u-1,v+1,1,1,paper);
          if(soft)r(u-2,v+4,4,1,a[2]);
        }else r(u-3,v,w,4,a[3]);
        e(outline,1,u-4,v-(soft?2:1),u-2,v-1,u+1,v-1,u+2,v);
        if(soft){l(u+side*2,v-1,u+side*4,v-3,1,outline);r(u-2,v-2,4,1,outline)}
        if(angry)l(u-side*2,v-1,u+side*3,v-3,2,outline);
        if(blink)r(u-3,v+2,w,1,outline);
      }
    }
    function human(a,iris,soft=false,angry=false){
      p(outline,-12,-7,-6,-12,9,-10,13,-5,13,4,11,10,6,14,0,14,-8,9,-11,4);
      p(a[1],-10,-6,4,-11,11,-7,12,3,9,10,5,13,0,12,-9,6);
      p(a[2],-6,-7,6,-9,12,-4,11,7,6,11,0,11,-4,6);
      p(a[3],-3,-3,8,-6,11,0,10,7,5,11,1,10,-3,6);
      r(-9,1,3,5,a[2]);r(-9,2,2,2,a[3]);l(-3,6,0,7,1,a[4]);
      eyes(5,0,a,iris,soft,angry,f===15);
      l(5,3,6,6,1,a[2]);r(6,5,2,1,a[4]);r(3,8,5,1,a[0]);r(5,9,2,1,a[4]);
      if(soft){r(0,5,3,1,a[1]);l(7,8,8,7,1,a[0])}
    }
    function lens(base,prism=false){
      const a=ramp(base);
      p(outline,-7,-3,14,-5,15,2,11,7,0,8,-5,5);
      p(a[0],-6,-2,13,-4,14,2,10,6,1,7,-4,4);
      p(a[1],-5,-2,13,-3,12,2,7,4,0,4,-3,2);
      p(a[2],-4,-1,13,-3,11,0,5,1,-1,4);
      p(a[3],-4,0,3,-1,0,5,-3,3);e(a[3],1,0,6,9,4,12,3);
      if(prism)['#769bff','#6ffcee','#a3fb65','#ffc535','#ff406d'].forEach((v,j)=>l(4+j*2,-2,1+j*2,3,2,v));
      e(paper,1,-4,0,-1,-1,10,-2);r(-2,0,2,2,paper);l(5,-1,4,1,1,paper);
    }
    function crest(x,y,a){
      p(outline,x-7,y+3,x-9,y-7,x-4,y-4,x,y-10,x+4,y-4,x+8,y-7,x+7,y+4,x,y+5);
      p(gold[1],x-6,y+2,x-7,y-5,x-3,y-2,x,y-8,x+4,y-2,x+7,y-5,x+6,y+3,x,y+4);
      e(gold[3],2,x-6,y+2,x-7,y-4,x-3,y,x,y-7,x+3,y,x+7,y-4,x+6,y+2);
      e(gold[4],1,x-6,y+1,x,y+2,x+6,y+1);pin(x,y-1,a,2);
      for(const [u,v] of [[-8,-6],[0,-9],[7,-6]]){d(x+u,y+v,1,gold[3]);r(x+u,y+v-1,1,1,paper)}
    }
    function plumage(sel,a){
      switch(sel){
        case 'falcon':
          for(let j=0;j<3;j++)feather(-7,0,-20+j*4,-13+7*j,3,j===0?steel:ramp('#a1bcff'));
          e(gold[3],2,-17,1,-10,3,-6,1);break;
        case 'ronin':case 'crest':
          for(let i=-4;i<=6;i++)feather(i-3,-12,i-5,-6-Math.round(4*Math.cos(i*.44)),2,ramp(i%3?'#dd133c':'#f63f27'));
          e(gold[2],2,-10,-12,-5,-15,7,-15);l(-6,-14,0,-15,1,gold[4]);break;
        case 'comet':
          for(let j=0;j<3;j++)feather(-9,0,-19+j*3-sway,j*6-7,3,ramp('#ff5015'));
          d(-10,-1,4,'#ff5019');d(-9,-1,3,'#ffb623');d(-9,-2,1,paper);break;
        case 'orca':
          p(outline,-15,-10,-17,-24,-8,-22,4,-12);p('#00acc2',-14,-11,-16,-22,-9,-20,2,-12);
          e('#b1fffd',2,-14,-11,-16,-21,-12,-21);l(-11,-13,-9,-17,1,paper);break;
        case 'circuit':
          for(const j of [0,4])e('#22fafc',1,-14,j,-10,j-4,-10,j-7,-4,j-9);
          r(-12,-6,3,2,'#ff3994');r(-5,-10,2,2,paper);break;
        case 'ram':
          for(const [w,color] of [[6,outline],[4,'#c17539'],[2,'#ffe68c']])
            for(let z=0;z<5.6;z+=.12){const n=10-z*1.6;d(Math.cos(z+4)*n-9,Math.sin(z+4)*n,Math.round(w/2),color)}
          e(paper,1,-4,-5,-2,-3,-3,0);break;
        case 'cherry':
          for(let j=0;j<5;j++)d(-9+Math.cos(j*1.26)*3,-3+Math.sin(j*1.26)*3,2,paper);
          d(-9,-3,2,'#ff6094');r(-9,-4,1,1,gold[4]);break;
        case 'royal':crest(-6,-6,'#ff3333');break;
        case 'horn':
          for(const j of [-8,7]){feather(j,-10,j*.86,-11,4,black);l(j,-12,j*1.58,-18,2,'#ed1539')}break;
        default:
          p(a[0],-14,-2,-8,-7,-5,-6,-9,-3,-5,-3,-13,2,-10,-2);
          e(a[3],1,-13,-3,-8,-6,-11,-2,-7,-3,-12,0);
      }
    }
    // Portrait details for the standard cards. An equipped shell or visor
    // always takes priority over a player's personal headwear.
    function signatureFace(){
      const cap=look==='balaclava'||look==='wrap';
      if(look==='hood'){
        const red=ramp('#d32b4f');
        hood(red);
        p(steel[1],-9,8,-6,-2,5,-11,12,-8,15,5,8,15,0,15);
        p(steel[2],-4,-3,4,-10,10,-8,0,11);
        e(steel[3],2,0,-5,5,-10,9,-8);l(5,-7,5,-4,2,paper);
        l(-13,9,-7,14,2,red[3]);
        for(const s of [-1,1]){
          feather(s*12,-6,6*s,-18,3,black);l(14*s,-10,17*s,-19,1,steel[3]);
        }
        return true;
      }
      if(cap){
        const a=look==='wrap'?black:ramp('#de3434');
        human(skin,'#794438',false,true);
        p(outline,-13,-8,14,-5,14,9,8,17,-4,15,-12,10);
        p(black[2],-10,0,13,0,12,9,7,15,-3,13,-9,9);
        p(black[1],-6,7,4,5,12,8,7,14,0,13);
        p(skin[1],-6,-1,12,-2,13,4,6,3,1,6,-6,5);
        eyes(4,0,skin,'#955444',false,true,f===15);
        e(black[3],1,-8,7,-1,8,6,5,11,6);l(5,8,11,9,1,black[0]);
        if(look==='wrap'){d(-2,-15,5,outline);d(-2,-16,3,a[2])}
        p(outline,-16,0,-15,-9,-10,-15,-3,-18,7,-17,13,-13,16,-6,16,-1,6,-3);
        p(a[1],-14,-4,-13,-10,-7,-15,3,-16,11,-12,14,-5);
        p(a[2],-13,-6,-10,-12,-5,-15,2,-16,9,-13,3,-9);
        e(a[3],1,-12,-9,-7,-14,-1,-15);
        e(outline,7,-14,-3,2,-5,14,-5);e(a[2],5,-14,-3,2,-5,14,-5);
        e(a[3],1,-15,-4,-1,-7,8,-7);r(-7,-6,4,3,black[1]);r(-6,-6,2,1,steel[4]);
        return true;
      }
      if(look==='ponytail'){
        const a=['#0e0c21','#171531','#242046','#433a64','#816490'];
        human(skin,'#b94147',true);
        p(outline,-13,9,-17,0,-15,-10,-8,-17,2,-20,11,-16,16,-10,16,5,12,1,6,-8,-3,-2,-7,9,-10,6,-9,13);
        p(a[1],-14,1,-13,-11,-5,-17,4,-18,11,-14,14,-7,14,0,5,-10,-6,-2,-9,6,-10,1);
        p(a[2],-13,-4,-10,-12,-2,-17,4,-16,0,-11,-5,-9,-10,0);
        e(a[3],2,-12,-7,-7,-12,-2,-14);l(-9,-11,-6,-13,1,a[4]);
        e(a[3],1,7,-15,12,-10,14,-5);e(a[2],2,-13,1,-9,-4,-5,-5,0,-10);
        e(outline,6,-8,2,5,2,14,0);e('#aa1d36',4,-7,2,5,2,14,0);
        e('#ff5c41',2,-6,1,5,1,13,-1);l(-4,1,4,1,1,paper);r(-7,2,2,1,'#ffb48a');
        e('#7d3448',1,4,8,8,8,10,7);r(2,6,2,1,skin[2]);l(-6,6,-4,10,1,gold[3]);
        return true;
      }
      if(look==='mirror'){
        d(-1,0,15,outline,17);d(-1,0,14,black[2],16);d(1,1,13,black[1],15);
        e(black[3],1,-14,-4,-11,-11,-6,-15,-2,-16);
        e(black[3],2,-13,1,-4,-1,12,-2);d(-2,1,7,outline,5);d(10,0,6,outline,5);
        for(const x of [-2,10]){
          d(x,0,5,steel[3],4);d(x,0,4,black[2],3);l(x-3,1,x,-2,2,steel[2]);r(x-2,-1,2,1,paper);
        }
        l(3,0,5,-1,2,steel[3]);e(black[3],1,-4,7,3,10,10,7);return true;
      }
      return false;
    }
    function helmet(){
      if(look&&!gear.shell&&!gear.visor&&signatureFace())return;
      const sel=gear.shell||look;
      const masks={bite:'#f31720',maw:'#a46d46',spikes:'#100e20',horn:'#191824',nebula:'#777588',starlight:'#15122a',spark:'#0e1424',pulse:'#e4a83b',tint:'#231935'};
      const base=goldBody?gold:ramp(shells[sel]||masks[sel]||(look==='prism'?'#fa2782':look==='crest'?'#c58a27':
        look==='shade'||look==='racer'||look==='beak'?'#18162e':look==='twintail'?'#e684ae':u.accent));
      const stripe=sel==='nova'?ramp('#ff1ca8'):sel==='glacier'?ramp(u.accent):twins?black:trim;
      const metal=goldBody?gold:bon?ramp('#e92732'):twins?ramp('#eef7ff'):steel;
      let glass=glasses[gear.visor]||u.glass||({prism:'#ca108a',tint:'#5444b7',shade:'#211b31',starlight:'#612da2',crest:'#e62524',spikes:'#aa34cd',
        racer:'#de2223',mirror:'#d0e1e3',pulse:'#13a7b9',beak:'#fff433',nebula:'#9149ff',spark:'#312343',horn:'#be041f'})[look];
      if(festival)glass=ring;
      if(sel==='horn')plumage(sel,base);
      p(outline,-17,2,-16,-6,-12,-12,-6,-15,4,-16,12,-13,16,-8,18,-1,15,7,10,14,1,16,-8,14,-15,10);
      p(base[0],-15,0,-14,-7,-10,-12,-4,-14,6,-14,12,-11,15,-6,16,0,10,12,1,14,-11,10);
      p(base[1],-15,-1,-13,-7,-8,-12,2,-15,11,-12,15,-6,13,2,-6,8,-14,6);
      p(base[2],-14,-2,-12,-8,-8,-11,-2,-14,5,-14,11,-11,14,-7,0,-3,-8,1,-13,2);
      p(base[3],-14,-3,-10,-10,-4,-13,3,-13,0,-10,-6,-9,-12,-2);
      e(base[4],1,-13,-5,-9,-10,-5,-12,0,-13,5,-13);
      e(paper,1,-10,-8,-7,-11,-3,-11);r(-10,-7,2,2,paper);r(-6,-9,2,1,paper);
      p(stripe[0],-3,-14,4,-14,10,-10,13,-4,6,-4,3,-11);
      p(stripe[2],-2,-14,3,-14,8,-10,11,-5,7,-4,4,-10);
      e(stripe[4],1,2,-14,8,-10,10,-6);l(7,-13,11,-10,1,base[4]);
      p(outline,-6,-4,15,-6,15,3,11,12,4,15,-2,11,-6,5);
      p(skin[1],-4,-1,13,-4,13,4,9,12,2,10,-3,5);
      p(skin[2],-3,1,12,-3,12,4,8,10,2,8);r(5,4,4,3,skin[3]);
      if(gear.visor!=='clear'&&glass&&(gear.visor||!twins&&!bon&&!pony)){
        lens(glass,gear.visor==='prism');
        if(!gear.visor){
          if(look==='pulse')for(let i=0;i<9;i++){
            const q=1+(i*7+(f>>1))%5;r(-3+i*2,4-q-(i%2),1,q,i%2?paper:'#46f6f7');
          }
          if(look==='spark')for(let j=0;j<4;j++)r(-4+(j*7+f)%8,j,7-j,1,['#4ae6ff','#f71b82','#e0ff51','#c67bff'][j]);
          if(look==='nebula'||look==='starlight'){
            for(let j=0;j<13;j++)r(-4+j*7%16,j*5%7-1,1,1,j%3?'#ae71fa':'#fcaeff');
            l(6,-2,6,2,1,'#fff7ff');l(5,0,7,0,1,'#fff7ff');
          }
        }
      }else{
        const iris=twins?'#903641':pony?'#a96226':standard?['#422a21','#175f7d','#287064','#754131'][seed>>4&3]:'#362349';
        eyes(5,0,skin,iris,twins||pony,!twins&&!pony&&style!==1&&style!==2,f===15&&idle);
        if(standard&&style===4)e(hairColor[2],2,-4,-2,2,-3,-3,3);
        if(standard&&style===5)e(hairColor[2],2,9,-3,13,-3,12,2);
        if(!twins&&(style<0||style%2===0))for(const x of [-3,9])r(x,5,4,1,outline);
      }
      e(outline,3,-6,-3,6,-5,16,-5);e(base[4],1,-6,-5,6,-7,13,-7);r(7,-6,4,1,base[2]);
      d(-8,6,5,outline);d(-8,6,4,base[1]);d(-9,5,3,base[2]);d(-8,5,2,base[3]);d(-8,6,1,outline);
      e(base[3],1,-14,6,-11,10,-6,12);r(-13,2,1,2,paper);r(-14,5,2,2,base[4]);
      if((look==='maw'||look==='bite')&&!gear.shell||fx==='claw'){
        if(!gear.shell)for(const s of [-1,1]){
          d(12*s,-8,5,outline);d(12*s,-8,4,paper);d(12*s+1,-8,2,outline);r(12*s,-9,1,1,paper);
        }
        p(outline,-4,4,13,3,18,6,15,13,10,17,0,15);
        for(let j=0;j<5;j++){
          const x=4*j-2;p('#ffefb8',x,5,x+3,5,x+2,10+j%2);
          p('#f7ae74',x+1,14,x+4,14,x+3,10);
        }
        e('#d74880',3,8,13,10,18,15,19,18,16);
      }else if(sel==='prism'||sel==='crest'||['beak','mirror','racer','pulse','nebula','spark'].includes(look)||(!gear.shell&&(style===3||style===7))){
        p(outline,-5,4,3,7,15,5,13,13,7,16,1,14);
        p(base[1],-3,6,4,9,13,6,11,12,6,14);e(stripe[2],1,-1,7,5,11,12,8);
        for(let i=0;i<3;i++)r(6+2*i,11,1,3,outline);
        if(sel==='prism'){
          e('#f25fbb',2,-5,5,1,9,11,8,15,5);e('#ffb3dc',1,-2,7,1,8,8,8);
          l(-6,9,-1,14,1,base[3]);r(7,9,2,6,base[2]);r(8,10,1,2,paper);
        }
        if(sel==='crest'||sel==='beak'){
          p(gold[0],-2,2,2,2,6,6,13,2,15,1,10,9,7,16);
          e(gold[3],2,-2,2,6,7,13,2);e(gold[4],1,3,5,7,7,7,13);
        }
      }else{
        e(outline,4,-5,6,1,9,18,7,18,10,15,15,7,16,0,13,-5,9);
        e(metal[2],2,-5,6,1,9,18,7,18,10,15,15,7,16,0,13,-5,9);
        e(metal[4],1,-4,5,1,8,17,6);e(metal[3],1,1,11,7,14,15,13,17,10);
        for(const x of [3,13])l(x,8,x+1,14,1,metal[3]);
        r(4,10,8,2,skin[1]);r(5,10,5,1,skin[3]);r(6,14,6,3,metal[2]);r(6,14,5,1,metal[4]);r(-5,6,2,2,paper);
      }
      if(sel!=='horn')plumage(sel,stripe);
      if(standard&&!gear.shell){
        if(style===2||style===6){
          for(const i of [0,4])e(stripe[2],2,-14,i-5,-10,i-2,-6,i-5);
          l(-14,-6,-10,-3,1,stripe[4]);
        }
        if(style===4||style===5)for(let j=0;j<3;j++)l(-15+j*3,-1,-12+j*3,-5,1,paper);
        if(style===7||role==='OL'&&style%3===0){
          e(outline,4,-6,7,0,14,15,12);e(stripe[3],2,-6,7,0,14,15,12);
          for(let i=0;i<3;i++)l(2+i*4,9,3+i*4,14,1,steel[4]);
        }
        if(style===1||style===5)for(let i=0;i<3;i++){
          const x=-11-i*2,m=x-4-i*2+sway,z=18+i*4;
          e(outline,4,x,8,m,15,m-3,z);e(hairColor[2],2,x,8,m,15,m-3,z);
          r(m-3,z-3,2,2,trim[3]);
        }
        if(style===0||style===3){
          l(-2,-13,3,-9,1,base[0]);l(4,-12,9,-8,1,base[0]);
          d(-10,-3,4,outline);d(-10,-3,3,kit[2]);r(-12,-4,5,1,stripe[4]);
        }
      }
      if(sel==='shade')feather(-10,1,-10,-8,4,kit);
      if(sel==='spikes'||sel==='starlight'){
        const c=sel==='spikes'?steel:ramp('#ff272f');
        e(c[2],4,-3,-13,1,-14,4,-12,7,-7);l(1,-14,5,-9,1,c[4]);
      }
      if(twins){p('#69343b',-5,-1,0,-2,-4,3);l(12,-3,13,2,1,'#622b32');r(2,5,2,1,'#e07372')}
      if(twins||bon){
        if(bon){
          for(let j=4;j>=0;j--){
            const x=-11-j,y=25+j%3*4,u=x+4-j*5+sway-(run?14:0),m=x-j*2-(run?6:0);
            const path=[x,7,m,13,u+2,y-4,u,y];
            e(outline,5,...path);e('#342037',3,...path);
            e('#633b44',1,x-1,9,m-1,14,u+1,y-5);
            if(j%2===0){r(u,y-5,4,3,gold[1]);r(u,y-5,3,2,gold[3]);r(u,y-5,1,1,paper)}
          }
        }else{
          const brown=['#36122a','#622f38','#a95141','#e47f5b','#ffbd8b'];
          lock(hx-14,hy+12,5,24,brown,sway-(run?17:11));
          lock(hx-13,hy+11,4,20,brown,sway-(run?8:0));
          shift(hx,hy);
          for(const side of [-1,1]){
            p(outline,-14,11,-14+7*side,6,-14+8*side,14,-14+5*side,16);
            p('#ef2372',-14,11,-14+6*side,8,-14+6*side,14);
            l(-14+side*3,10,-14+side*5,9,1,'#ffb7cf');
          }
          pin(-14,11,'#ff408d',2);
        }
      }
    }

    function tabby(){
      const fur=['#261627','#673030','#ac5b32','#e9a44c','#ffdb93'],ear='#ed8772';
      p(outline,-18,-17,-5,-12,7,-13,17,-18,16,-3,19,2,16,4,18,7,12,10,5,15,-3,14,-15,10,-19,6,-16,4,-19,2,-15,-4);
      p(fur[1],-16,-15,-6,-11,7,-11,15,-15,14,-3,17,1,14,4,16,6,11,9,5,13,-4,12,-16,7,-13,4,-17,2,-13,-4);
      p(fur[2],-14,-13,-4,-10,9,-10,14,-13,12,-3,16,3,9,11,0,12,-14,6,-10,-1);
      p(fur[3],-9,-7,1,-10,10,-7,14,2,10,9,0,12,-9,7,-5,0);
      for(const side of [-1,1]){
        const x=side*15;
        p(fur[0],x,-14,x*.54,-9,x*.88,-4);p(ear,x*.9,-12,x*.66,-9,x*.85,-7);
        l(x,-14,x*.53,-11,1,fur[4]);
        for(let j=0;j<3;j++)l(x,1+j*3,x*.52,3+j*1.7,2,fur[1]);
        p(fur[4],side*10+1,5,side*16,6,side*9,9,2,12,1,8);
        const u=2+side*7;
        d(u,0,6,fur[0],5);d(u,0,5,'#807036',4);d(u,1,4,'#cbd269',3);
        if(f!==15){
          d(u+1,0,2,'#21121f',4);r(u-2,-2,2,2,white);r(u+3,1,1,1,glint);r(u-2,3,3,1,'#ffe884');
        }else{d(u,0,5,fur[2],4);l(u-4,1,u+4,1,1,outline)}
        e(fur[0],2,u-side*4,-2,u+side*3,-6,u+side*5,-5);l(u-side*3,-4,u+side*2,-7,1,fur[4]);
        d(2+side*4,8,4,fur[4],3);d(2+side*3,8,3,'#fff3d1',2);
        for(let i=0;i<3;i++)l(2+side*6,7+i,side*21,5+i*4,1,i===2?fur[0]:white);
      }
      for(let j=-1;j<=1;j++)p(fur[1],j*5-1,-10,j*5+3,-11,j*3+1,j===0?-2:-5);
      l(-10,-10,-5,-12,1,fur[4]);r(-12,-9,2,2,glint);
      p(fur[1],-1,5,5,5,2,9);r(0,5,4,1,ear);r(1,6,2,1,'#602532');
      e(fur[0],1,-2,10,0,10,2,8,4,10,6,10);r(0,11,5,2,fur[4]);
    }
    function hood(a){
      p(outline,-19,16,-17,6,-16,-4,-11,-13,-4,-18,5,-20,12,-16,17,-7,18,3,21,14,13,18,-4,16,-16,20);
      p(a[0],-17,16,-15,1,-13,-7,-9,-13,1,-18,7,-17,13,-12,16,-5,17,4,19,13,11,17,1,15);
      p(a[1],-16,13,-14,-5,-7,-14,3,-18,11,-14,15,-5,10,-9,1,-8,-7,3,-10,13);
      p(a[2],-15,7,-13,-6,-6,-14,4,-17,10,-13,0,-12,-8,-3);
      e(a[3],1,-15,1,-12,-8,-5,-14,2,-17,6,-16);l(-10,-9,-7,-12,1,a[4]);r(-12,-6,2,2,a[3]);
      p(outline,-12,13,-9,1,-2,-8,7,-13,13,-9,17,5,15,14,8,19,-5,16);
      e(a[2],2,-16,13,-9,-1,-3,-8,6,-13,13,-10,17,2);
      e(a[4],1,-7,-3,0,-11,6,-14,12,-11);
      e(a[1],2,-8,14,0,18,10,18,16,14);
    }
    function skull(){
      hood(ramp('#633997'));
      const bone=['#352347','#615580','#a6a0b9','#eae4d6','#fffddf'];
      p(bone[1],-7,0,-1,-7,7,-10,13,-7,15,4,11,7,10,13,3,15,-3,10,-3,7,-7,6);
      p(bone[3],-6,-1,0,-7,8,-9,13,-6,14,4,9,6,9,11,2,12,0,6,-5,4);
      e(bone[4],2,-5,0,0,-6,7,-8,10,-7);p(bone[2],-5,0,5,-2,4,2,8,-1,13,-3,13,5,9,7);
      for(const x of [0,10]){
        d(x,1,4,outline,3);r(x-2,1,5,2,'#058994');r(x,0,2,2,'#5dffff');r(x,0,1,1,paper);
        l(x-2,-2,x+2,x? -4:0,2,outline);
      }
      p(outline,3,7,5,3,7,7);l(1,9,10,8,1,outline);
      for(let x=1;x<10;x+=2)r(x,8,1,4,bone[0]);
      for(let i=0;i<3;i++)p('#4ffcfd',-13-i,8-4*i,-12-i*2+sway,-2-4*i,-10-i,4-4*i);
    }
    function ironMask(){
      hood(ramp('#109659'));
      const a=ramp('#94a4ac'),acid='#85ff74';
      p(a[0],-7,-1,0,-8,7,-11,13,-8,16,3,12,12,8,16,1,14,-7,7);
      p(a[2],-6,-1,1,-8,7,-10,12,-8,14,3,11,12,7,14,1,13,-5,6);
      p(a[3],-6,-1,3,-9,7,-9,4,-3,-4,1);p(a[1],8,-9,13,-5,14,4,10,9,9,2);
      e(a[4],1,-5,-2,1,-7,6,-9,4,-7);
      e(a[0],2,-6,4,-2,5,2,11,10,11,14,4);
      e(outline,3,-5,-1,3,1,7,1,14,-2);e(outline,1,-4,0,3,3,11,2);
      r(-1,0,4,1,acid);r(10,-1,3,1,acid);r(1,0,1,1,paper);r(11,-1,1,1,paper);
      p(a[0],4,-4,7,-4,10,6,3,6);p(a[3],5,-4,6,-4,7,5,4,5);l(5,-1,5,4,1,glint);
      r(1,7,10,3,outline);r(2,7,8,1,a[3]);r(3,9,7,1,a[1]);r(2,11,8,1,a[3]);
      for(const x of [2,4,6,8])r(x,12,1,2,a[0]);
      for(const [x,y] of [[-4,-3],[-3,4],[0,7],[11,-5],[12,3]]){r(x,y,2,2,a[0]);r(x,y,1,1,a[4])}
      e(acid,1,12,-7,15,2,11,11);l(-8,1,-5,-3,1,'#60da95');
    }
    function frog(){
      const a=ramp('#67d431');
      p(outline,-17,4,-14,-6,-8,-12,8,-12,14,-8,18,2,15,10,7,14,-6,14,-15,9);
      d(0,1,15,a[1],11);d(2,2,14,a[2],9);d(3,8,11,'#defb90',5);
      for(const x of [-8,10]){
        d(x,-7,8,outline,9);d(x,-7,7,a[2],8);d(x,-7,6,a[3]);
        d(x+1,-6,5,outline,6);d(x+2,-6,4,'#ffe65c',5);
        d(x+2,-6,3,outline,f===15?1:4);r(x,-9,2,2,paper);r(x+4,-5,1,1,paper);
        e(a[4],1,x-6,-10,x-3,-13,x+2,-13);
        d(x,3,3,'#ff9d62',1);r(x-2,2,2,1,'#ffe694');
      }
      r(0,1,1,2,a[0]);r(5,1,1,2,a[0]);
      e(outline,2,-12,4,-6,7,8,7,15,4);e('#fffec4',1,-6,9,3,10,8,9);
      if(run||sky){e(outline,5,6,8,11,10,17,8,22,3+sway);e('#fa5272',3,6,8,11,10,17,8,22,3+sway);l(12,9,16,8,1,'#ffaab0')}
      for(const x of [-15,-11,-8,12])d(x,x>0?0:2,1,a[1]);
    }
    function goat(){
      for(const s of [-1,1]){
        const a=gold,x=s*9;
        e(outline,7,x,-5,s*16,-10,s*18,-16,s*16,-22);
        e(a[1],5,x,-5,s*16,-10,s*18,-16,s*16,-22);
        e(a[3],3,x,-6,s*15,-11,s*17,-16,s*16,-22);
        e(a[4],1,x,-7,s*15,-12,s*16,-18);
        for(let i=0;i<3;i++)l(s*(13+i),-8-i*3,s*(16+i),-7-i*3,1,a[0]);
        feather(x,-2,s*14,3,5,frost);l(x,-2,s*19,1,2,'#d88b78');
      }
      p(outline,-13,3,-10,-11,-3,-15,8,-15,14,-9,14,0,17,7,12,12,8,20,1,15,-5,9,-10,9);
      p(frost[2],-11,3,-9,-10,0,-13,8,-13,12,-8,13,0,15,8,9,11,7,17,-3,8,-8,7);
      p(frost[4],-9,-7,-5,-12,5,-14,12,-8,9,-4,14,7,5,10,-3,5,-4,-4);
      for(const x of [-7,-2,3])feather(x,-6,-6,-10,4,frost);
      p('#e1e5ed',-6,0,3,-4,12,3,7,9,0,5);
      for(const x of [-2,10]){l(x-2,-2,x+2,-1,3,outline);r(x-1,-2,3,2,gold[3]);r(x,-2,3,1,outline)}
      p('#fff4dc',4,-4,10,3,15,4,11,9,4,7);
      p(outline,6,4,14,3,11,7,8,7);r(9,4,4,1,'#c68b72');
      e(outline,1,3,8,8,9,10,6,13,7);l(1,10,7,15,2,white);
    }

    function plume(a,x,y,s=1){
      for(let j=0;j<5;j++){
        const q=j-2;
        feather(x-j*2,y-q*2,(-20-Math.abs(q)*2+swish)*s,-2-q*5+j%2*3,5,j%2? a:ramp(tint(a[2],a[0],.3)));
      }
    }
    function tidal(split){
      const sea=['#0d2151','#134e94','#009cc6','#4bf6fb','#d8fffa'];
      shift(hx,hy);
      // A curling breaker frames the face and froths at the tips.
      plume(sea,-1,1);
      p(outline,-18,7,-24,-4,-23,-14,-29,-10,-23,-19,-13,-23,0,-18,9,-19,16,-11,14,1,-3,9);
      p(sea[1],-18,5,-22,-7,-21,-16,-25,-14,-20,-19,-10,-21,1,-15,8,-17,14,-10,11,0,-7,8);
      e(sea[2],5,-18,0,-19,-12,-14,-16,-9,-16,2,-10,8,-12);
      e(sea[3],3,-16,1,-15,-8,-20,-13,-17,-18,-11,-19,-4,-16,2,-14);
      e(sea[4],1,-26,-13,-22,-18,-14,-21,-10,-21,-1,-17);l(-19,-7,-11,-3,2,sea[4]);
      for(let j=0;j<8;j++)d(-24+(j*13%21),-17-(j*19%7)-swish,j%2+1,j%3?sea[4]:sea[3]);
      p(outline,-11,-7,-2,-13,10,-10,14,-2,12,9,5,16,0,16,-9,8);
      p(sea[1],-10,-5,0,-11,9,-8,12,-2,10,9,5,14,1,13,-7,8);
      p(sea[2],-7,-4,4,-8,11,-4,10,6,5,11,-1,7);
      e(sea[3],1,-7,-4,-4,3,1,5,-2,6,3,9,8,8);r(2,5,2,1,paper);
      for(const x of [-2,9]){
        const dir=x<0?-1:1;
        e(outline,4,x+dir*4,-2,x-dir*2,1);e(sea[3],2,x+dir*3,-1,x-dir*2,1);r(x-1,0,3,2,paper);
      }
      if(!split){
        e(ink,2,-2,7,4,8,9,7);e(sea[4],1,1,6,5,7,8,6);
        for(let j=-2;j<=2;j++)feather(4+j*3,9,j*3-4,10-Math.abs(j)*2,3,sea);
        crest(0,-8,'#00ced9');
        for(const s of [-1,1]){feather(8*s,-6,9*s,-12,3,gold);pin(10*s,-6,sea[2],2)}
      }else{
        crest(-6,-8,'#06ced3');
        for(let j=0;j<3;j++)feather(5,-7,-4+j*5,-19+j*3,4,ramp(j===1?'#8427ca':'#ee1544'));
        p(outline,1,-12,11,-12,17,-5,16,6,12,11,3,15,0,10);
        p('#591987',2,-11,10,-10,15,-5,14,5,10,10,3,13);
        p('#9746fd',4,-10,11,-9,15,-3,7,4,4,2);
        d(10,0,6,outline);d(10,0,5,paper);d(12,0,3,outline);r(11,-2,2,2,white);
        e('#d41438',3,3,-6,10,-4,15,-7);
        p(outline,4,4,15,2,26,7,17,8,7,11);
        p(gold[2],6,5,15,4,23,7,8,9);l(9,5,16,5,1,gold[4]);e(white,1,1,-11,1,2,2,11);
      }
    }
    function champion(split){
      const a=gold;
      if(split){
        for(const dir of [-1,1]){
          if(dir<0){
            e(outline,7,-7,-5,-17,-12,-20,-23);e(a[2],5,-7,-5,-17,-12,-20,-23);
            e(a[4],1,-8,-8,-15,-13,-19,-22);r(-18,-15,3,1,a[0]);
          }else for(let j=0;j<4;j++)feather(6,-5,1+j*4,-19+j*4,4,a);
        }
        p(outline,-17,-5,-8,-13,8,-14,15,-9,18,3,10,13,1,17,-11,11);
        p(a[1],-15,-5,-8,-11,9,-12,14,-7,15,3,9,12,1,15,-9,9);
        p(a[2],-15,-5,0,-11,2,10,-6,7,-10,2);p(a[3],1,-11,9,-11,14,-7,16,1,11,9,2,13);
        p(outline,-13,-6,-3,-2,0,3,-7,2);e('#ff3741',2,-10,-3,-4,0);r(-6,-1,3,2,glint);
        e(a[0],3,-10,4,-4,7,1,6);
        for(let j=0;j<3;j++)p(a[4],-9+j*3,4+j,-6+j*3,5+j,-6+j*3,9+j);
        p(a[0],-9,8,-2,11,1,15,-6,12);
        d(10,-1,6,outline);d(10,-1,5,glint);d(12,-1,3,a[1]);r(11,-2,3,3,ink);r(11,-2,1,1,paper);
        e(a[0],2,4,-6,10,-4,17,-7);p(outline,5,4,16,1,25,6,16,7,7,10);p(a[2],6,5,16,3,22,6,8,8);
        e(glint,1,8,5,16,4,20,5);l(1,-10,2,12,2,a[4]);pin(1,-10,'#fffbc6',3);
        for(let i=0;i<4;i++)feather(-9,2+i*3,-12-i,3+i,3,a);
      }else{
        human(a,'#d67b16',true);
        p(outline,-16,-1,-14,-10,-5,-16,5,-18,15,-10,15,-1,7,-4,-1,0,-5,10,-12,2);
        p(a[2],-14,-1,-12,-9,-4,-15,5,-16,13,-9,14,-3,7,-6,-3,-1,-5,6,-9,0);
        p(a[3],-13,-4,-8,-12,3,-15,10,-12,1,-9,-3,-6);
        e(a[4],2,-10,-7,-5,-12,3,-14,7,-13);
        for(let i=0;i<4;i++)feather(-6,-2,-17-i*2,-12+i*6,3,a);
        e(a[0],2,-5,-3,4,-5,12,-5);e(a[4],1,-3,-4,4,-6,12,-6);
        pin(5,-5,'#ffe158',2);r(-6,6,2,6,a[3]);r(-7,10,3,2,a[4]);
      }
    }
    function monarch(){
      human(skin,'#b53753',false,true);
      for(let i=0;i<6;i++)feather(-9+i*4,-9,i-7,8-i,3,ramp('#451733'));
      p('#2c132d',-11,0,-15,-5,-9,-14,3,-13,14,-8,9,-8,1,-4,-4,4,-6,-4);
      l(-10,-6,-5,-9,2,'#a53956');e('#be183b',3,-11,-5,1,-8,12,-6);
      for(const dir of [-1,1]){
        crest(12*dir,-8,'#e91746');pin(dir*10,1,'#d31839',2);
      }
      crest(0,-14,'#ff154e');l(-8,-10,8,-12,1,gold[4]);
      e('#932342',2,-6,5,1,14,9,14,14,10);
    }
    function pumpkin(){
      const orange=['#5f1428','#ac291d','#ef5714','#ffa32c','#ffe083'];
      e(outline,7,0,-9,-3,-18,1,-21,5,-20);e('#64853d',4,0,-9,-3,-18,2,-21,5,-20);
      l(-1,-17,1,-20,1,'#c3df63');feather(-3,-16,-9,-4,4,ramp('#6b9c31'));
      d(0,0,18,outline,15);
      for(const j of [-2,2,-1,1,0]){
        const x=j*5;
        d(x,0,7,orange[0],14-Math.abs(j));d(x-1,-1,6,orange[1],12-Math.abs(j));
        d(x-1,-3,5,orange[2],10-Math.abs(j));e(orange[3],2,x-5,-6,x-4,-10,x-1,-12);r(x-4,-9,2,1,glint);
      }
      p(outline,-12,-6,1,-1,-4,3,-10,2);p(outline,4,-1,14,-7,13,1,8,3);
      for(const x of [-6,10]){l(x-2,-1,x+2,0,2,'#ff7e19');r(x-1,-1,2,2,'#ffff78')}
      p(outline,0,4,2,1,4,4);
      e(ink,4,-12,4,-6,9,-2,7,2,10,5,7,9,8,14,4);e('#ffe346',1,-11,5,-6,8,-2,7,2,10,5,7,9,8,13,5);
    }
    function gobble(){
      const brown=ramp('#a94121'),red=ramp('#ee3331');
      for(let i=0;i<3;i++)feather(-6,-4,-14+i*7,-8-i*4,4,i===1?gold:red);
      d(0,0,15,outline,14);d(0,0,13,brown[2]);d(-3,-4,10,brown[3],8);
      for(let j=0;j<3;j++)feather(-6,j*4,-9,1+j*3,4,brown);
      d(5,9,8,red[0],11);d(6,10,6,red[2],8);l(4,12,5,16,2,red[3]);
      for(const x of [-3,9]){
        d(x,-3,6,outline,7);d(x,-3,5,paper,6);d(x+1,-2,3,ink,4);r(x,-4,2,2,paper);
        l(x-4,-9,x+2,-6,2,outline);
      }
      p(outline,-4,4,5,-1,13,1,20,7,7,10);p(gold[2],-1,4,6,1,13,3,17,6,6,8);l(3,4,11,3,2,gold[4]);
      e(red[0],5,3,-2,6,0,9,7,7,12);e(red[2],3,3,-2,6,0,9,7,7,12);
    }

    function mantle(){
      const fur=['#23172a','#584050','#a57c68','#edc78b','#fff1c1'];
      for(const side of [-1,1]){
        shift(cx+side*16,cy-2);
        for(let i=0;i<7;i++){
          const x=side*(9-i*3),y=i<3?1-i:-2+(i-3)*2;
          feather(x,y,side*(5+i%2),5+(i%3)*3,4,fur);
        }
        e(fur[3],4,-9*side,1,-2*side,-3,6*side,-2,9*side,1);
        e(fur[4],2,-9*side,0,-3*side,-5,3*side,-3,6*side,-4);
        pin(0,3,'#1dace4',4);
      }
      shift(0,0);
    }
    function norse(){
      const beard=ramp('#d45a22');
      for(const dir of [-1,1]){
        const path=[12*dir,-3,21*dir,-6,25*dir,-14,23*dir,-22];
        e(outline,8,...path);e('#a7653c',6,...path);e('#fbca80',4,...path);l(24*dir,-12,23*dir,-22,2,glint);
        l(18*dir,-7,21*dir,-3,2,gold[1]);
      }
      human(skin,'#65e2ff',false,true);
      for(let j=-3;j<=3;j++)feather(j*3+2,7,j*2-5,19-Math.abs(j)*3,4,beard);
      for(const dir of [-1,1]){
        feather(6,6,dir*12,5,5,ramp('#fb9545'));
        for(let j=0;j<4;j++)d(10*dir+2+(j%2),9+j*3,3,j%2?beard[1]:beard[2],2);
        pin(dir*10+2,17,'#eeae39',2);
      }
      p(outline,-17,7,-16,-5,-9,-13,1,-17,11,-15,16,-6,15,-2,9,-1,6,8,3,8,3,-1,-5,-2,-6,9);
      p(steel[1],-15,5,-14,-5,-8,-12,4,-15,11,-13,14,-7,14,-4,-6,-4,-8,7);
      p(steel[2],-14,-6,-9,-11,4,-14,0,-7,-11,-3);
      e(steel[4],2,-13,-7,-7,-12,-2,-13);e(gold[2],3,-15,-3,-3,-6,14,-5);
      e(gold[4],1,-14,-4,-2,-7,13,-6);e(steel[2],3,0,-14,5,-6,5,6);
      pin(4,-6,'#35cbfb');l(4,-2,4,5,1,steel[4]);
      for(const x of [-11,-6,10])r(x,-5,2,2,gold[4]);
    }
    function cosmos(){
      const ocean=ramp('#018de4'),land=ramp('#41c69e');
      d(0,0,17,outline);d(0,0,15,ocean[1]);d(-1,-2,14,ocean[2],13);
      for(const dir of [-1,1])for(let i=0;i<2;i++){
        const x=dir*7+sway;
        e(ocean[3],1,x+dir*3,11,x,6,x*.5,0,x,-9,x+dir*2,-11);
      }
      for(const y of [-8,0,8])e(ocean[3],1,-13,y+1,0,y-2,13,y+1);
      p(land[1],-13,-5,-8,-11,-5,-12,-2,-10,4,-12,1,-5,-5,-4,-6,0,-8,2,-12,-1);
      p(land[2],-13,-6,-8,-11,-4,-11,-1,-9,3,-11,0,-6,-6,-4,-7,-1,-10,-1);
      p(land[1],-7,0,0,1,4,5,0,9,-2,15,-5,8);
      p(land[2],-6,0,1,2,2,5,-2,10,-4,5);
      p(land[2],6,-6,13,-8,15,-2,9,4,4,0);p(land[1],10,2,14,0,10,9,6,7);
      e('#d8ffff',2,-13,-7,-10,-11,-5,-14,2,-15,7,-13);
      for(const [x,y] of [[-10,-6],[0,-3],[-5,8],[3,11],[8,-9],[-14,2]]){
        l(x+sway,y,x+4+sway,y,1,paper);r(x+2+sway,y-1,3,1,ocean[4]);
      }
      e('#62ecff',1,-20,9,-16,11,6,3,20,-7,18,-10);
      d(17,-5+sway,2,white);r(20,4,1,1,paper);
    }
    function flipflop(){
      // Foreshortened sole with layered foam, a split toe strap and stitching.
      const a=ramp('#fc8d23'),b=ramp('#fa3921');
      for(let j=0;j<3;j++){
        const x=2*j;
        p(outline,-12+x,-8,-11+x,-15,-7+x,-19,3+x,-18,10+x,-12,10+x,-5,5+x,6,6+x,15,0+x,18,-10+x,16,-13+x,10);
        p(j===2?a[2]:a[j],-11+x,-8,-10+x,-14,-6+x,-17,3+x,-16,9+x,-11,9+x,-5,4+x,7,5+x,14,0+x,16,-9+x,15,-12+x,10);
      }
      p('#ffc14d',-6,-10,-3,-15,5,-14,11,-10,8,-3,2,8,3,13,-5,12,-6,5);
      for(let i=0;i<6;i++)l(-4,1+2*i,4,2+2*i,1,a[2]);
      for(let j=0;j<5;j++)d(-4+j*3,-12+Math.abs(2-j),1,a[4],2);
      e(outline,7,-7,4,5,-7,11,4);e(b[1],5,-7,4,5,-7,11,4);e(b[2],3,-7,3,5,-8,11,3);
      l(-7,2,4,-8,1,paper);pin(5,-6,'#ff4227',2);
      for(let j=0;j<6;j++)r(-10,j*4-8,2,1,gold[3]);
    }
    function holes(){
      const a=awake?black:ramp('#eeeaf5'),dot=awake?paper:'#0a0813';
      p(outline,-12,2,-10,-9,-4,-14,5,-15,12,-10,15,-2,10,12,3,15,-5,10);
      p(a[1],-10,1,-9,-7,-2,-13,7,-13,12,-7,13,-1,10,10,4,13,-5,8);
      d(2,-1,11,a[2],12);e(a[3],2,-8,-4,-6,-9,-1,-12,6,-12,10,-9);
      d(5,2,8,dot,10);d(-8,-7,3,dot,2);r(-6,-5,3,1,dot);r(0,11,3,2,dot);d(11,-9,1,dot);
      for(let j=0;j<22;j++)r(5+Math.cos(j)*8,1+Math.sin(j)*10,j%2+1,2,dot);
      if(awake){
        d(5,2,5,outline,7);d(6,1,3,white,4);d(7,0,2,ink);
        for(let i=0;i<5;i++){
          const x=-9-i*3,off=Math.sin(phase+i)*6;
          e('#141027',4,-5,4-i*2,x-5,-5+i*3,x-16,-15+off+i*4);
          e(i%2?'#f61a8c':'#19beff',1,-7,4-i*2,x-5,-3+i*3,x-16,-13+off+i*4);
        }
      }
    }
    function hair(){
      const curls=k==='banned',headset=k==='live';
      const a=headset?ramp('#bd8141'):curls?ramp('#fabc3e'):awake?ramp('#7ce931'):black;
      human(skin,awake?'#22fc61':curls?'#367ba4':'#805443',false,!headset);
      if(curls){
        for(const [x,y,s] of [[-12,-5,5],[-7,-11,5],[1,-13,6],[9,-12,5],[13,-8,4],[-13,1,3],[-6,-5,5],[2,-6,5],[9,-4,3]]){
          d(x,y,s+1,outline);d(x,y,s,a[1]);d(x-1,y-1,s-1,a[2]);e(a[3],2,x-3,y,x-2,y-3,x+1,y-3,x+2,y-1);
          r(x-2,y-3,2,1,glint);r(x,y,2,2,a[1]);
        }
        e('#582637',1,2,9,5,10,9,7);r(-4,4,1,1,outline);
      }else if(headset){
        p(outline,-14,2,-14,-8,-10,-14,6,-16,15,-11,14,-5,4,-2,6,-5,-6,-2,-8,4);
        p(a[2],-12,-6,-8,-11,4,-14,11,-11,5,-7,-6,-4);
        for(let i=0;i<4;i++)l(-9+i*4,-6,0+i*3,-12,1,a[3]);
        e(outline,5,-12,5,-14,-8,-7,-16,4,-17,12,-12,15,-1);e(steel[2],2,-14,2,-14,-8,-6,-16,3,-16,10,-12);
        d(-11,2,7,ink,9);d(-11,1,5,steel[2],7);d(-12,1,4,black[1],5);
        for(let i=0;i<3;i++)r(-14+i*2,-i,1,3+i,'#fd5160');
        e(outline,3,-10,6,-7,11,2,11);e(steel[2],1,-10,6,-7,10,2,10);
        d(2,10,3,outline,2);r(1,9,3,1,steel[2]);l(5,9,9,8,1,ink);
      }else{
        // The outer tufts flare first, then the shorter locks along the hairline.
        const tuft=awake?['#153440','#126440','#63bd2f','#b0fc39','#f6ff91']:['#100e22','#1b1830','#312940','#584867','#9b83ad'];
        p(outline,-14,8,-17,-5,-10,-16,4,-19,16,-9,14,0,10,-5,0,-4,-5,6,-8,2,-10,9);
        const tufts=awake?
          [[-11,4,-24,-12,5],[-10,-1,-20,-25,7],[-7,-6,-10,-34,8],[0,-9,5,-31,8],[9,-7,20,-27,7],[12,-2,23,-16,5],[-4,-5,-1,-24,7],[5,-6,12,-21,5]]:
          [[-11,5,-23,0,4],[-11,0,-26,-10,5],[-8,-5,-22,-20,7],[-6,-10,-10,-25,7],[1,-10,6,-22,7],[8,-7,17,-17,6],[10,-4,19,-8,5]];
        for(const [x,y,u,v,w] of tufts){
          const q=u+(run?-3:0),m=mix(x,q,.54)-2,n=mix(y,v,.48);
          p(outline,x-w,y-2,m-w+2,n,q,v,m+w+2,n,x+2,y+2);
          p(tuft[1],x-w+2,y-3,m-w+4,n,q,v+3,m+w,n,x+1,y);
          p(tuft[2],x-w+2,y-3,m-w+4,n,q,v+3,m+1,n,x-1,y-3);
          e(tuft[3],2,m-2,n+1,m-2,n-1,mix(m,q,.6),mix(n,v,.57));r(m-3,n,2,1,tuft[4]);
        }
        p(tuft[0],-15,-5,-11,-11,-4,-9,4,-14,13,-12,16,-5,14,3,10,-4,5,-6,-1,0,-1,-4,-5,4,-8,-1,-12,0);
        p(tuft[2],-11,-6,-6,-10,0,-9,7,-13,2,-6,0,-7,-5,0,-4,-6,-10,-3);
        e(tuft[3],1,-9,-7,-6,-8,-3,-8);e(tuft[3],2,0,-8,4,-10,6,-10);r(11,-8,2,2,tuft[2]);
        if(awake){l(-3,-2,2,0,1,tuft[2]);l(9,0,12,-3,1,tuft[2]);r(1,2,1,2,tuft[4])}
        l(4,8,8,7,1,skin[0]);r(2,5,1,1,skin[1]);
      }
    }
    function engineer(){
      const yellow=ramp('#ffcb32');
      p(outline,-13,6,-14,-5,-9,-13,2,-17,13,-11,16,-1,11,8,7,15,-2,13);
      p(yellow[2],-11,4,-12,-5,-7,-12,2,-15,12,-10,14,0,10,6,5,13,-2,11);
      e(yellow[4],2,-10,-6,-7,-11,2,-14,8,-11);
      for(let i=0;i<3;i++)l(-5+i*4,-13,-7+i*5,-17-i%2*2,2,ink);
      l(-12,-3,15,-4,6,outline);r(-13,-2,6,2,steel[2]);
      for(const x of [-3,10]){
        d(x,-2,8,ink);d(x,-2,7,steel[2]);d(x,-3,6,steel[3]);d(x,-2,5,outline);
        d(x,-2,4,'#064498');l(x-3,0,x+2,-5,2,'#69d8ff');r(x+1,-5,2,1,white);
      }
      e(ink,2,-1,8,2,9,8,8,10,6);r(2,8,5,1,white);
    }

    function specialHelmet(){
      helmet();
      if(k==='chazz'){
        const a=ramp('#ffa919');
        // Apollo sunburst, two backward fins and a lightning split at the brow.
        p(outline,-7,7,-22,2,-16,0,-28,-11,-8,-6);
        p(a[2],-8,5,-19,2,-14,0,-24,-9,-8,-5);
        e(a[4],1,-11,-4,-22,-8,-13,0,-18,1,-11,4);
        d(-9,4,5,ink);d(-9,4,4,a[3]);d(-9,4,3,'#38235b');
        e(a[4],1,-8,1,-11,4,-8,4,-10,7);
        e(a[3],2,-8,-13,-3,-12,2,-6,6,-11,12,-11);
        l(9,-2,14,-3,1,'#fffda2');
      }else if(k==='dootmean'){
        const ice=ramp('#38f3ff');
        for(let j=0;j<5;j++)feather(-7,1+j*2,-23+j*3,-16+j*6,4,j%2?ice:steel);
        e(ice[3],1,-4,-9,-12,-5,-4,-1);r(-11,-5,2,2,paper);
        e(ice[3],2,0,5,6,10,15,6);
        for(const x of [1,5,10])p(ice[2],x,8,x+3,9,x+1,16+Math.abs(x-5));
      }else if(k==='glitch'){
        const pink='#ff207f',mint='#30ffe3';
        for(let j=0;j<5;j++){
          const x=-24+(j*11+f*7)%9,y=-10+j*5;
          r(x,y,12-j,1,j%2?pink:mint);r(x-4,y-1,2,1,white);
        }
        p(outline,-10,-5,13,-8,16,-4,15,6,5,12,-5,7);
        r(-10,-6,18,1,pink);r(1,-4,16,1,mint);r(-13,0,29,3,pink);r(-6,2,16,2,mint);
        r(-3,0,11,1,paper);r(11,2,4,1,paper);r(-10,5,12,1,pink);
        for(const x of [-6,8,12])r(x,6,2,3,kit[3]);
      }else if(k==='creator'){
        hood(ramp('#244e89'));
        const neon='#40ffdd';
        p('#0b233f',-6,4,-2,-5,7,-9,14,-6,16,5,10,13,1,11);
        e(neon,2,-4,0,1,4,-4,8);l(5,7,11,7,2,neon);
        e('#8dfff5',1,2,-9,8,-12,13,-8);
        e(neon,2,-16,7,-11,3,-8,-7);r(-14,9,4,2,white);
        for(const x of [-19,19]){r(x,-11+sway,2,5,neon);r(x-1,-10+sway,4,1,paper)}
      }else if(k==='jipper'){
        e('#b6163e',4,-15,-7,-8,-4,4,-7,12,-9);e('#ffd332',1,-15,-8,-9,-5,5,-8,11,-10);
        r(-12,-8,7,3,gold[3]);r(-10,-7,2,6,gold[3]);r(-12,-2,7,2,gold[3]);
        for(let j=0;j<3;j++)feather(-12,6,-12+j*2,-6+j*5,2,j===2?gold:ramp('#f51c43'));
      }else if(k==='icczz'){
        for(let j=0;j<5;j++)feather(-6,-8,-14+j*6,-8-j%3*3,4,j%2?gold:ramp('#e33e1f'));
        e(gold[2],2,-12,1,-5,-6,9,-7);pin(-10,0,'#b83717');
        for(let j=0;j<3;j++)l(-16,1+j*3,-12,j*3-1,1,gold[4]);
      }
    }
    function eventHelmet(){
      helmet();
      const a=ramp(ring),violet=ramp('#7742bd'),bronze=ramp('#be4522');
      switch(fx){
        case 'mist':
          for(const i of [-1,1]){
            d(8*i,-11,7,outline);d(8*i,-11,6,'#409644');d(8*i,-12,5,'#96e33e');
            d(8*i+1,-11,4,paper);d(8*i+2,-11,3,outline);r(8*i+1,-12,1,1,white);
          }
          e('#adff55',2,-8,-3,0,-5,12,-5);r(-12,2,3,2,'#9bea33');
          break;
        case 'bats':
          for(const s of [-1,1]){
            p(outline,11*s,-10,21*s,-21,17*s,-1,13*s,3);
            p(violet[2],13*s,-10,19*s,-17,15*s,-2);
          }
          p(outline,-9,-3,0,-6,5,-3,14,-8,13,2,6,6,-4,5);
          e(a[2],2,-6,-2,3,1,13,-3);r(1,1,3,1,white);r(8,0,4,1,white);
          for(let j=0;j<2;j++)p(paper,j*9,8,j*9+3,8,j*9+1,14);
          break;
        case 'ghost':
          hood(ramp('#bbc7f6'));d(5,2,11,'#1f2154',10);
          d(1,0,2,'#92f9ff',4);d(10,-1,2,'#92f9ff',4);
          d(6,8,2,'#027fcf',3);
          e('#74dcfc',2,-17,16,-12,11,-7,14,-3,12,3,17,6,14,11,16,18,12);
          break;
        case 'slice':
          for(const j of [-1,1])feather(-6,0,-17,10*j,5,ramp('#ee493f'));
          e(paper,4,-13,-5,-7,-8,2,-8,14,-7);r(4,-10,4,4,'#e12a4f');
          e(outline,4,-4,6,8,8,15,5);
          for(let i=0;i<5;i++)p('#ffe6ac',i*4-3,6,i*4,6,i*4-1,12);
          l(7,12,15,16,3,'#df2964');break;
        case 'claw':
          for(let i=0;i<3;i++)e(i%2?'#ffc136':'#f13c1b',2,-10+i*4,-11,-6+i*4,-6,-8+i*4,-1);
          for(const s of [-1,1])feather(9*s,-11,s*7,-10,4,bronze);
          break;
        case 'shock':
          for(const s of [-1,1]){
            e(outline,4,s*13,-5,19*s,-10,19*s,-20);d(19*s,-20,3,a[2]);r(19*s-1,-22,2,2,paper);
            e(a[2],1,19*s,-19,(13+swish)*s,-15,9*s,-19,4*s,-16);
          }
          e(a[2],2,-12,1,-5,-8,-3,-4,0,-8);r(-10,2,2,1,paper);
          break;
        case 'orbit':
          e(outline,4,-17,-15,-14,-19,0,-21,16,-18,17,-14,1,-12,-17,-15);
          e(glint,2,-17,-15,-14,-19,0,-21,16,-18,17,-14,1,-12,-17,-15);
          for(let j=0;j<4;j++)feather(-9,3,-18+j*2,-11+j*5,3,j%2?gold:frost);
          break;
        case 'moon':
          d(-10,-4,8,outline);d(-10,-4,7,gold[3]);d(-7,-7,6,'#511835');d(-8,-6,1,paper);
          e('#fc6535',2,0,-11,7,-9,16,-9);r(13,-11,2,6,paper);
          break;
        case 'rush':
          for(let j=0;j<4;j++)feather(-6,2,-22+j*4,-16+j*6,4,j%2?bronze:gold);
          e('#9a1b22',3,-9,4,-2,-7,4,-10,11,-9);pin(-8,1,'#c31622',2);break;
        case 'slash':
          plume(ramp('#d82719'),3,-13,.7);
          for(let i=0;i<3;i++)l(-8+i*5,-11,-13+i*5,1,2,outline);
          e(a[0],3,-5,4,3,8,16,5);break;
        case 'vortex':
          for(const s of [-1,1]){
            e(outline,6,10*s,-8,18*s,-11,19*s,-16,16*s,-18);
            e(a[2],4,10*s,-8,18*s,-11,19*s,-16,16*s,-18);
            e(glint,1,12*s,-8,17*s,-12,18*s,-15);
          }
          d(-9,1,6,outline);d(-9,1,5,a[1]);d(-9,1,3,a[3]);d(-8,0,2,outline);d(-7,0,1,paper);
          break;
      }
    }

    train();leg(true);leg(false);
    arm(true);jersey();
    arm(false);pad(cx-broad,cy+2,false);
    if(k==='viking')mantle();
    if(k==='banned'){
      const [[x,y],[a,z]]=hands;
      for(let i=0;i<=10;i++){
        const u=mix(x,a,i/10),v=mix(y,z,i/10)+11*Math.sin(i*Math.PI/10);
        d(u,v,2,outline);r(u-1,v-1,3,2,steel[2]);r(u-1,v-1,1,1,paper);
      }
    }
    shift(hx,hy);
    switch(k){
      case 'scrim':tabby();break;
      case 'doom':ironMask();break;
      case 'reaper':skull();break;
      case 'bullfrog':frog();break;
      case 'gunslinger':goat();break;
      case 'shaq':tidal(false);break;
      case 'sparks':tidal(true);break;
      case 'mvp':champion(false);break;
      case 'eclipse':champion(true);break;
      case 'mai':monarch();break;
      case 'jbx':pumpkin();break;
      case 'kenny':gobble();break;
      case 'viking':norse();break;
      case 'world':cosmos();break;
      case 'sandal':flipflop();break;
      case 'spot':holes();break;
      case 'confidence':hair();break;
      case 'live':hair();break;
      case 'banned':hair();break;
      case 'quan':engineer();break;
      case 'halloween':eventHelmet();break;
      case 'turkey':eventHelmet();break;
      case 'dootmean':specialHelmet();break;
      case 'glitch':specialHelmet();break;
      case 'chazz':specialHelmet();break;
      case 'creator':specialHelmet();break;
      case 'jipper':specialHelmet();break;
      case 'icczz':specialHelmet();break;
      default:helmet();
    }
    shift(0,0);
    done();atlas.set(id,b);return b;
  }
  // Pixel motifs use the same coordinate grid as the player. Draw only on
  // authoritative activations, apart from the 100 edition's ambient halo.
  const sigils={
    fangs:['##...##','#.....#','#.....#','.#...#.'],
    mile:['#..#..#','#######','#..#..#','#######','#..#..#'],
    frames:['##...##','#.....#','..###..','#.....#','##...##'],
    seal:['..###..','.#...#.','#######','###.###','.#####.'],
    philly:['...#...','.#.#.#.','.#.#.##','#######','#######'],
    tornado:['#######','.####..','..####.','..##...','...##..','..#....'],
    flame:['...#..','..##..','#.###.','#####.','##.###','.####.'],
    tech:['..#..','.###.','##.##','.###.','..#..'],
    next:['#..#..','.#..#.','..#..#','.#..#.','#..#..'],
    tribute:['..#..','..#..','#####','..#..','..#..'],
    hammer:['#######','#######','...#...','...#...','...#...'],
    jd11:['.#..#.','##.##.','.#..#.','.#..#.','######'],
    chains:['.##.##.','#..#..#','#.#.#.#','.#####.','..#.#..','.#####.'],
    cat:['#....#','######','#.##.#','##..##','.####.'],
    spirit:['.##.##.','#######','.#####.','..###..','...#...'],
    cut:['..###.','...#..','..#...','.###..','...#.','..#...'],
    portal:['.####.','##...#','#.##.#','#.#..#','#...##','.####.'],
    glitch:['###..#','..###.','#..#.#','.####.','##..##'],
    flash:['..#..#','.##.##','######','.#..#.','#..#..'],
    planet:['.###.','#.#.#','#####','#.#.#','.###.'],
    stomp:['.###.','#####','#.#.#','.###.','.###.','..#..'],
    axe:['#..#..#','#######','.#####.','...#...','...#...'],
    admin:['..##..','..##..','######','######','..##..','..##..'],
    green:['..#..','#.#.#','#####','.###.','..#..'],
    mic:['..##..','..##..','#.##.#','.#..#.','..##..','.####.'],
    bars:['#####','#.#.#','#.#.#','#.#.#','#####'],
    eclipse:['...#..','.##..#','###.#.','.###..','..###.','.#.###','#..##.','..#...'],
    wraith:['.###.','#####','#.#.#','##.##','.###.','.#.#.'],
    leap:['..#..','.###.','##.##','..#..','.###.','##.##'],
    wave:['..####.','.##..##','.###...','#####.#','#######'],
    gild:['..#..','.###.','##.##','.###.','..#..'],
    bolt:['...##','..##.','.##..','####.','..#..','.#...'],
    crowns:['#..#..#','##.#.##','.#####.','.#####.','.#####.'],
    frost:['#..#..#','.#.#.#.','..###..','#######','..###..','.#.#.#.','#..#..#'],
    stream:['##..##.','.##..##','##..##.'],cape:['####.','.#.##','.###.','.#...','###..'],
    ember:['..#..','..##.','.#.##','##.##','#...#','.###.'],
    gear:['..#..','#.#.#','.###.','##.##','.###.','#.#.#','..#..'],
    feast:['#.#.#','#.#.#','#####','..#..','..#..'],
    feather:['...##','..###','.##.#','####.','.##..','#....'],
    orbit:['..##..','.#..#.','#.##.#','.#..#.','..##..'],
    moon:['.###.','##...','##...','##..#','.###.'],
    mist:['..#..','.###.','#####','.###.'],
    bats:['#.....#','##.#.##','#######','..###..','...#...'],
    ghost:['.###.','#####','#.#.#','#####','#.#.#'],
    slice:['....#','...##','..##.','.##..','##...'],
    claw:['..#.#.#','.##.#.#','.#.#.#.','#.#.#..'],
    shock:['..##..','.#..#.','#.##.#','#.##.#','.#..#.','..##..'],
    rush:['#.#.','.###','..##','.###','#.#.'],
    slash:['..#','#.#','.#.','#.#','#..'],
    vortex:['.####.','#....#','#.##.#','#..#.#','.###.#','.....#']
  };
  function rune(c,fx,x,y,s,color){
    const rows=sigils[fx];if(!rows)return;
    const n=Math.max(1,Math.round(s));
    c.fillStyle=color;
    const l=Math.round(x-rows[0].length*n/2),t=Math.round(y-rows.length*n/2);
    for(let i=0;i<rows.length;i++)for(let j=0;j<rows[i].length;j++)if(rows[i][j]==='#')c.fillRect(l+j*n,t+i*n,n,n);
  }
  function aura(c,x,y,h,t){
    c.save();c.translate(x,y-h*.49);c.scale(h/48,h/48);
    const gradient=c.createRadialGradient(0,0,5,0,0,28);
    gradient.addColorStop(0,'#fffa86bb');gradient.addColorStop(.64,'#ffb11399');gradient.addColorStop(1,'#ffad0c00');
    c.fillStyle=gradient;c.fillRect(-28,-28,56,56);
    for(let j=0;j<2;j++){
      const dir=j?1:-1;
      c.beginPath();c.strokeStyle=j?'#fffdb3':'#ff9238';c.lineWidth=1.6;
      for(let i=0;i<=12;i++){
        const a=i*Math.PI/12,r=19+i%2*2+Math.sin(3*a+t)*1.3;
        c.lineTo(dir*Math.sin(a)*r,Math.cos(a)*r*1.17);
      }
      c.stroke();
      for(let i=0;i<7;i++){
        const d=(i*17+t*4)%41;
        c.fillStyle=i%2?'#fffeb1':j?'#faed53':'#ff6636';
        c.fillRect(Math.round(dir*(12+i%3*4+Math.sin(d)*2)),Math.round(19-d),1+i%2,2+i%3);
      }
    }
    c.restore();
  }
  function magic(c,p,x,y,h,t,dir){
    c.save();c.translate(x,y);c.scale(dir,1);
    const k=t/240,fx=p.fx,color=p.color;
    if(fx==='hammer'||fx==='tornado'){c.restore();return}
    if(presentation&&['fangs','mile','frames','seal','philly','flame','tech','next','tribute','jd11'].includes(fx))
      presentation.signature(c,fx,color,0,0,h,t,1);
    if(fx==='flash'||fx==='glitch'||fx==='admin'){
      for(let i=0;i<4;i++){
        c.beginPath();c.moveTo(0,-h*.42);
        c.strokeStyle=i%2?white:color;c.lineWidth=h*.044;
        for(let j=1;j<10;j++)c.lineTo(-h*j*.25,-h*(.15+i*.17+Math.sin(j*2.8+k*7+i)*.1));
        c.stroke();
      }
    }
    const wave=['axe','stomp','planet','green','portal','admin'].includes(fx)||fx==='vortex'||fx==='frost'||fx==='shock'||fx==='mist';
    c.lineWidth=Math.max(2,h*.055);
    for(let i=0;i<2;i++){
      const f=(k*.38+i*.5)%1;
      c.strokeStyle=i?color:'#ffffea';c.globalAlpha=.94*(1-f);
      c.beginPath();c.ellipse(0,0,h*(.37+f*(wave?1.42:.4)),h*(.15+f*(wave?.58:.17)),0,0,2*Math.PI);c.stroke();
    }
    c.globalAlpha=1;
    for(let j=0;j<3;j++){
      const a=k+j*2.094;
      const rx=fx==='crowns'?(j-1)*.42:Math.cos(a)*.64,ry=fx==='crowns'?-1.1+(j===1?-.16:0):-.53+Math.sin(a)*.54;
      rune(c,fx,h*rx,h*ry,h/31,j===1?'#fff9ec':color);
    }
    for(let j=0;j<11;j++){
      const f=(j*.41+k*.33)%1;
      c.fillStyle=j%3===1?(fx==='stream'?'#ff4b90':'#fffbd4'):color;
      c.globalAlpha=1-f;
      c.fillRect(-f*h*1.48,-h*(.14+(j%6)*.13),h*(fx==='stream'?.37:.1),h*.048);
    }
    c.restore();
  }
  function tracer(c,p,t){
    if(p.fx==='hammer'&&presentation)return presentation.trail(c,t);
    const dual=p.fx==='eclipse';
    for(const dir of dual?[-1,1]:[0]){
      for(let j=12;j>0;j--){
        const offset=dir*(6+j*.5)*Math.sin(t/95-j*.32);
        c.globalAlpha=1-j/14;c.fillStyle=j%4===0?'#fffdea':dir<0?'#ff4e2f':p.color;
        c.fillRect(-j*3-4,offset-1.9,5,3.8);
      }
    }
    c.globalAlpha=1;
    rune(c,p.fx,-20,-8+Math.sin(t/100)*2,1.3,p.color);
  }
  function drawPlayer(c,u,x,y,h,t,pose,held=false,flip=false,dive=false){
    const sc=h/HEIGHT;
    c.save();
    // Filter sub-pixel detail only at distance on the field. Cards and
    // close-ups always keep the hand-drawn pixel edges.
    c.imageSmoothingEnabled=h<77;
    const boot=pose==='kick'||pose==='punt';
    if(pose==='run'||boot)c.translate(x,y);
    else c.translate(Math.round(x),Math.round(y));
    c.scale(flip?-1:1,1);
    if(!dive)personas?.motion(c,u,h,t,pose,held);
    if(u.skin==='eclipse')aura(c,0,dive?h*.22:0,dive?h*.78:h,t);
    if(pose==='spin'){
      const angle=t/7*Math.PI*2;
      c.translate(0,-Math.abs(Math.sin(angle))*h*.08);
      c.scale((Math.cos(angle)<0?-1:1)*(.48+.52*Math.abs(Math.cos(angle))),1);
    }
    if(illustrated?.draw(c,u,h,t,pose,held,dive,flip)){c.restore();return}
    // A first visit can start a throw before the run atlas has decoded.
    if(pose==='deliver')pose=held?'pass':'release';
    const img=sprite(u,boot?Math.round(bound(t/.86,0,1)*15):((Math.floor(t*2)%16)+16)%16,pose,held,flip);
    if(dive){c.translate(-h*.2,-h*.13);c.rotate(1.27)}
    c.drawImage(img,-AX*sc,-AY*sc,W0*sc,H0*sc);c.restore();
  }
  function portrait(canvas,u,pose='run',f=2){
    const c=canvas.getContext('2d');c.clearRect(0,0,canvas.width,canvas.height);
    drawPlayer(c,u,canvas.width*.51,canvas.height*.93,canvas.height*.80,f,pose,true);
    illustrated?.ready(u,()=>{if(canvas.isConnected)portrait(canvas,u,pose,f)});
  }
  function standardPortrait(canvas,card){
    // Frame the face below the rating and crest, leaving room for the
    // edition name across the bottom. Keep the jersey colours from that year.
    const u=uniform(card.team,false,{},card.num,card.ovr,null,card);
    u.blank=!card.num;
    const front=card.role==='OL',qb=card.role==='QB';
    const variant=u.seed>>7&3;
    const pose=front?['block','idle','swim','run'][variant]:qb?'idle':variant===2?'juke':'run';
    const frame=front?[1,0,2,5][variant]:qb?0:[1,2,6.5,7][variant];
    const c=canvas.getContext('2d'),{box:r,beam:l}=toolbox(c);
    const factor=illustrated?.key(u)?2:1;
    canvas.width=96*factor;canvas.height=100*factor;c.scale(factor,factor);
    illustrated?.ready(u,()=>{if(canvas.isConnected)standardPortrait(canvas,card)});
    const halo=c.createRadialGradient(48,43,4,48,43,51);
    halo.addColorStop(0,shade(u.accent,.72));halo.addColorStop(1,'#09162e00');
    r(0,0,96,100,halo);
    for(let i=0;i<8;i++){
      const x=(u.seed+17*i)%103;
      l(x,31+i*7,x+8+i,26+i*7,1,i%2?'#fff8ca85':'#d2edff60');
      r(x+12,24+i*7,1,1,'#ffffff93');
    }
    const anchor=pose==='idle'?[48,158]:pose==='block'||pose==='swim'?[23,130]:pose==='juke'?[55,144]:[31,158];
    drawPlayer(c,u,...anchor,144,frame,pose,!front);
  }
  // A close-up uses the live player atlas at native resolution. Drawing it
  // separately keeps the card and its ratings in place when the view changes.
  function modelStage(canvas,kit,pose,power,time){
    const c=canvas.getContext('2d'),x=pose==='block'?67:pose==='pass'?85:78,y=137;
    c.save();c.scale(canvas.width/156,canvas.height/158);
    const {box:r,beam:l}=toolbox(c),t=time/1000;
    const glow=power?.color||shade(kit.accent,.42);
    const bg=c.createRadialGradient(78,62,1,78,68,102);
    bg.addColorStop(0,shade(glow,-.48));bg.addColorStop(.65,'#172342');bg.addColorStop(1,'#070d1e');
    r(0,0,156,158,bg);
    for(const side of [-1,1]){
      const u=side>0?126:10;
      l(u+10,21,u+10,112,3,ink);
      r(u-2,10,24,13,ink);
      for(let i=0;i<10;i++)r(u+i%5*4,12+Math.floor(i/5)*5,3,3,(i&1)?glow:white);
      for(let j=0;j<4;j++)l(u-3,74+j*4,u+23,74+j*4,1,'#ffffff21');
    }
    r(0,99,156,59,'#07132a');
    for(let j=0;j<5;j++)r(0,99+3*j*j,156,1,'#25395d');
    for(let i=-6;i<=6;i++)l(78+i*13,99,78+i*33,158,1,'#21355b');
    for(const [a,b,col] of [[69,15,'#09091e'],[65,13,glow],[63,12,'#1d2a4c'],[49,8,'#304566'],[40,6,'#091023']]){
      c.fillStyle=col;c.beginPath();c.ellipse(78,y,a,b,0,0,7);c.fill();
    }
    for(let i=0;i<24;i++){
      const u=(i*57+kit.seed)%155,v=120-(i*31+Math.floor(t*9))%115;
      r(u,v,1,1,i%4?'#ffffff66':glow);
    }
    const active=power&&['green','portal','hammer'].includes(power.fx);
    const storm=power?.fx==='hammer';
    if(storm)presentation?.sky(c,156,158,time,false);
    const suit=active?{...kit,awake:true}:kit;
    const move=pose==='run'&&power?.fx==='cut'?'juke':pose;
    const frame=move==='sky'?2:move==='run'||move==='juke'?time/94:time/200;
    if(power)magic(c,power,x,y,84,time,1);
    if(illustrated?.key(kit))actionPreview(c,suit,move==='juke'?'cut':move,time,y,power);
    else drawPlayer(c,suit,x,y,112,frame,move,move==='pass'||move==='sky'||(move==='run'||move==='juke')&&kit.role!=='OL');
    if(storm)presentation?.rain(c,156,158,time,false);
    c.restore();
  }
  // Short, repeatable drills in the model viewer only. The real match
  // always uses the server's possession, release and catch timing.
  function actionPreview(c,kit,move,time,y,power){
    const ms=time%1900,phase=(a,b)=>bound((ms-a)/(b-a),0,1);
    if(move==='signature'&&personas?.signature(c,kit,78,y,ms/1000,drawPlayer))return;
    if(move==='celebrate'&&personas?.celebrate(c,kit,'TD',78,y,kit.skin==='storm'?89:99,ms/1000,drawPlayer))return;
    const arc=(a,b,height)=>4*height*phase(a,b)*(1-phase(a,b));
    let pose=move,held=move==='run',dive=false,x=78,h=112;
    if(move==='pass'){
      pose=ms<310?'idle':ms<910?'pass':ms<1230?'release':'idle';
      held=ms<910||ms>1480;x+=phase(750,970)*7-phase(1230,1480)*7;
    }else if(move==='sky'){
      pose=ms<180?'ready':ms<560?'sky':ms<950?'catch':'idle';
      held=ms>=560&&ms<1510;h=99;y-=arc(180,970,16);
      if(ms>=160&&ms<560){
        const travel=phase(160,560);
        spiralPreview(c,165-travel*57,6+travel*13,time);
      }
    }else if(move==='cut'){
      pose=ms<360||ms>860?'run':'juke';held=true;
      x+=-16+phase(0,440)*28-phase(440,900)*25+phase(900,1900)*26;
      if(ms>400&&ms<790)for(let i=1;i<=5;i++){
        const p=phase(400,790);
        c.fillStyle=i%2?'#91efef':'#eefbff';
        c.fillRect(x+41-p*i*4,134-p*(i%3+1)*3,4*(1-p),2);
      }
    }else if(move==='dive'){
      dive=ms>=320&&ms<1220;held=ms>=560&&ms<1640;
      pose=ms<320?'run':'ready';h=103;
      x+=-27+phase(0,320)*17+phase(320,1030)*20-phase(1220,1900)*10;
      y-=arc(320,1030,26);
      if(ms>200&&ms<560)spiralPreview(c,164-38*phase(200,560),64+14*phase(200,560),time);
    }else if(move==='celebrate'){
      pose=ms<280?'run':ms<1500?'celebrate':'idle';held=true;
      y-=arc(280,850,13);
      for(let i=0;i<18;i++){
        c.fillStyle=['#fff8b5',kit.accent,'#ffa74f'][i%3];
        c.fillRect((i*91+7*Math.sin(i+time/137))%156,phase(240,1840)*(161+i%4*17)-24,2,4);
      }
    }
    const frame=pose==='release'?phase(910,1230)*6:time/(pose==='run'?69:200);
    const storm=power?.fx==='hammer',tornado=power?.fx==='tornado';
    const flight=storm&&move==='run'?arc(150,1170,1):0;
    const raised=storm&&(move==='idle'||pose==='celebrate'||flight>.05);
    if(storm){
      if(move==='run'||move==='celebrate')h=89;
      if(move==='idle')h=98;
      if(raised){pose='celebrate';held=true}
    }
    y-=flight*13;
    if(tornado)presentation?.cyclone(c,x,y,h,time,false);
    if(power?.fx==='seal')presentation?.lock(c,x,y,h,phase(300,950),time);
    if(flight>.05)presentation?.flight(c,x,y,h,time,1,flight);
    drawPlayer(c,kit,x,y,h,frame,pose,held,false,dive);
    if(tornado)presentation?.cyclone(c,x,y,h,time,true);
    if(kit.skin==='frames'){
      const catches=power&&(move==='sky'||move==='dive')?Math.floor((time+1340)/1900)%5:0;
      const rate=30+10*catches;
      presentation?.label(c,x,Math.max(10,y-h*(dive ? .81 : 1.11)),64,rate);
    }
    if(move==='pass'&&ms>=910&&ms<1170){
      const travel=phase(910,1170);
      if(storm){
        c.save();c.translate(122+travel*62,48-travel*22);c.scale(.86,.86);
        presentation?.trail(c,time);c.restore();
      }
      spiralPreview(c,122+travel*62,48-travel*22,time);
    }
  }
  function spiralPreview(c,x,y,time){
    c.save();c.translate(x,y);c.scale(.82,.82);spiral(c,time*.02,false);c.restore();
  }
  function celebration(c,u,x,y,h,ms){
    if(accessories)accessories.dance(c,u.gear?.dance,x,y,h,ms,(...args)=>drawPlayer(c,u,...args));
    else drawPlayer(c,u,x,y,h,ms/140,'celebrate',true);
  }
  function swatch(canvas,u,slot){
    if(accessories&&['plate','tattoo','towel','aura','dance','stride','number'].includes(slot)){
      const c=canvas.getContext('2d');
      const paint=()=>{c.clearRect(0,0,canvas.width,canvas.height);accessories.sample(c,u,slot,u.gear[slot])};
      paint();
      if(['dance','stride'].includes(slot))illustrated?.ready(u,()=>{if(canvas.isConnected)paint()});
      return;
    }
    if(illustrated?.swatch(canvas,u,slot))return;
    illustrated?.ready(u,()=>{if(canvas.isConnected)swatch(canvas,u,slot)});
    const c=canvas.getContext('2d'),img=sprite(u,0,'idle',false);
    const [x,y,w,h]=({visor:[68,30,35,21],gloves:[45,81,26,19],cleats:[47,117,32,23],sleeves:[42,65,32,24]})[slot]||[48,11,62,49];
    const z=Math.min(canvas.width/w,canvas.height/h);
    c.imageSmoothingEnabled=false;
    c.drawImage(img,x,y,w,h,(canvas.width-w*z)/2,(canvas.height-h*z)/2,w*z,h*z);
  }
  // A deterministic print for each power. Tournament teammates share a kit,
  // but have independent palettes, stances and scenery.
  const prints={
    fangs:['#092131','#1ea73e','pond','run'],mile:['#131427','#d49f1e','lights','juke'],
    frames:['#32146d','#106bd3','grid','run'],seal:['#1b0e3d','#814dcc','crypt','catch'],
    philly:['#052f37','#14ac9e','rooftop','run'],tornado:['#2a1622','#ba4617','autumn','juke'],
    flame:['#321724','#ef4e19','crypt','block'],tech:['#06133b','#197fb3','grid','run'],
    next:['#341044','#d82189','lights','catch'],tribute:['#34477a','#eec782','vault','idle'],
    hammer:['#102252','#2881ba','peak','pass'],jd11:['#3f1626','#b42936','rooftop','catch'],
    cat:['#302056','#c23980','rooftop','pass'],chains:['#101b36','#14ba61','castle','block'],
    spirit:['#642751','#f985ab','locker','bench'],cut:['#731635','#f45130','lights','juke'],
    portal:['#180f49','#e527b0','eclipse','catch'],glitch:['#230442','#e230bd','grid','run'],
    flash:['#121747','#c48116','comic','run'],planet:['#152798','#07aeff','surf','catch'],
    stomp:['#512435','#fb7530','autumn','block'],axe:['#1d3057','#4898d6','peak','block'],
    admin:['#071461','#009a97','grid','pass'],green:['#251149','#478b1f','peak','run'],
    mic:['#451339','#b22044','grid','idle'],bars:['#561745','#c84913','vault','catch'],
    eclipse:['#521251','#ff681b','eclipse','pass'],wraith:['#321259','#8b4fcf','crypt','run'],
    leap:['#07505d','#53cc66','pond','catch'],wave:['#113c9c','#23dde8','surf','pass'],
    stream:['#075189','#009ed8','surf','run'],bolt:['#321d57','#e58d5e','peak','pass'],
    gild:['#803115','#ffb70e','vault','run'],crowns:['#7f1239','#fc566a','vault','catch'],
    frost:['#251980','#439cf9','peak','run'],cape:['#162695','#1878ff','comic','run'],
    gear:['#142e8a','#26a2f5','grid','pass'],ember:['#471353','#ff6222','crypt','run'],
    mist:['#124442','#6aaa76','pond','run'],bats:['#42195f','#ad59d6','crypt','catch'],
    ghost:['#133170','#5386bf','crypt','run'],slice:['#621266','#fc69ae','crypt','swim'],
    claw:['#52102e','#df2835','crypt','block'],shock:['#290e6d','#7044d2','crypt','run'],
    feast:['#782117','#f79a25','autumn','pass'],feather:['#7f1426','#fb6642','autumn','run'],
    orbit:['#552054','#e06b13','autumn','catch'],moon:['#891935','#f79244','autumn','run'],
    rush:['#801e14','#df5332','autumn','run'],slash:['#632744','#fc8246','autumn','swim'],
    vortex:['#264449','#c6810d','autumn','block']
  };
  function edition(canvas,u,power){
    const {fx,color}=power,[dark,mid,scene,pose]=prints[fx]||prints.gild;
    const c=canvas.getContext('2d'),{box:r,beam:l,disk}=toolbox(c);
    canvas.width=360;canvas.height=336;c.scale(3,3);c.imageSmoothingEnabled=false;
    let seed=13;
    for(const v of fx)seed=(seed*101+v.charCodeAt(0))%2147483647;
    const pick=n=>Math.floor((seed=seed*16807%2147483647)/2147483647*n);
    const halo=c.createRadialGradient(60,55,8,60,55,79);
    [shade(color,.6),mid,dark,ink].forEach((v,j)=>halo.addColorStop([0,.38,.76,1][j],v));
    r(0,0,120,112,halo);
    const ray=(x,y,a,d,w,t)=>l(x+Math.cos(a)*d,y+Math.sin(a)*d,x+Math.cos(a)*87,y+Math.sin(a)*87,w,t);
    const star=(x,y,n,t)=>{r(x-n,y,n*2+1,1,t);r(x,y-n,1,n*2+1,t);r(x,y,1,1,white)};
    for(let j=0;j<70;j++)r(pick(120),pick(90),1,1,white+'72');
    if(scene==='eclipse'||scene==='vault'||scene==='comic'){
      if(scene==='eclipse'){
        const g=c.createLinearGradient(60,0,120,0);
        g.addColorStop(0,'#cb4aff');g.addColorStop(1,'#30105f');r(60,0,60,112,g);
      }
      for(let i=0;i<60;i++)ray(60,51,i*Math.PI/30,24+pick(13),i%3?1:5,i%3?color+'88':'#fffdd82b');
      if(scene==='comic'){
        for(let x=0;x<120;x+=4)for(let y=0;y<110;y+=4)r(x,y,2,2,'#17155a65');
        for(let i=0;i<3;i++)l(-5,90+i*8,126,12+i*8,[9,5,3][i],['#d81443',white,'#ffdc42'][i]);
      }else{
        for(const n of [40,37,33]){disk(60,50,n,color);disk(60,50,n-1,dark)}
        disk(60,50,31,white);disk(60,50,29,scene==='eclipse'?'#170d30':mid);
        if(scene==='eclipse'){
          disk(60,50,26,'#2a103f');r(59,0,2,99,'#fff6b8');star(60,18,6,white);
        }else{
          for(let j=0;j<5;j++)for(const x of [j*6,115-j*6]){
            r(x,58+j*7,5,48,dark);r(x,57+j*7,5,1,color);r(x+1,58+j*7,1,44,mid);
          }
          if(fx==='crowns')for(const x of [17,60,103])rune(c,'crowns',x,x===60?12:51,2,color);
        }
      }
    }else if(scene==='peak'||scene==='surf'){
      if(fx==='stream'){
        r(60,0,60,112,'#7c26b8');
        for(let j=0;j<8;j++)l(60,37+j*11,122,6+j*11,j%2?6:2,j%2?'#5714aa':'#e33180');
      }
      for(let j=0;j<2;j++){
        for(let x=0;x<120;x++){
          if(fx==='stream'&&x>60)continue;
          const y=scene==='peak'?35+Math.abs((x+j*11)%36-18)*1.7+20*j:68+Math.sin(x/10+j*3)*9+j*13;
          r(x,y,1,112,j?dark:mid);r(x,y,1,pick(7)+2,j?color:white);
        }
      }
      if(scene==='surf'){
        for(const x of fx==='stream'?[18]:[17,102]){
          disk(x,71,17,white);disk(x,72,16,'#4cfff1');disk(x,73,14,'#1269bd');
          disk(x+(x>60?-4:4),70,9,mid);disk(x,67,5,white);disk(x,69,4,color);
          for(let i=0;i<24;i++)r(x-15+pick(29),48+pick(24),2,2,white);
        }
      }else if(fx==='bolt'){
        for(const x of [9,92]){
          l(x+21,28,x,52,3,color);l(x,52,x+14,49,3,white);l(x+14,49,x-3,76,2,color);
        }
      }else for(let i=0;i<55;i++)r(pick(120),pick(108),2,2,white);
    }else if(scene==='grid'){
      for(let j=0;j<21;j++){
        const x=pick(120),y=pick(110);
        l(x,y,x+10,y-10,1,color+'a0');r(x+10,y-10,29,1,color+'a0');disk(x,y,2,color);disk(x,y,1,ink);
      }
    }else{
      const moon=46+pick(29),rad=23+pick(9);
      disk(moon,42,rad+2,color+'77');disk(moon,42,rad,shade(color,.54));
      for(let j=0;j<20;j++)r(pick(120),28+pick(42),10+pick(28),1+pick(3),dark+'55');
      if(scene==='pond'){
        r(0,76,120,36,dark);
        for(let i=0;i<55;i++)r(pick(120),77+pick(34),pick(19),1,mid);
        for(let i=0;i<14;i++){
          const x=pick(120),y=81+pick(26);
          r(x-5,y,11,2,'#53c44e');r(x-3,y-1,6,1,'#b4fa71');
          if(i%2)r(x-2,y-4,4,3,'#ff86b6');
        }
        for(let j=0;j<30;j++){
          const x=pick(120),y=25+pick(60),n=2+pick(3);
          disk(x,y,n,color+'b0');disk(x,y,n-1,dark+'cc');r(x-1,y-n+1,2,1,white);
        }
      }else if(scene==='crypt'){
        for(let j=0;j<9;j++){
          const x=j*15,y=65+pick(22);
          r(x-5,y,11,41,ink);disk(x,y,5,ink);r(x-1,y-1,2,9,mid);r(x-3,y+1,6,2,mid);
        }
        for(const x of [8,112]){
          l(x,87,x,35,3,dark);l(x,49,x+(x<60?9:-9),41,2,dark);
          rune(c,'bats',x<60?21:99,33+pick(13),2,ink);
        }
        for(let j=0;j<13;j++)r(pick(120),69+pick(31),32,2,mid+'57');
        if(fx==='claw'||fx==='slice')for(let j=0;j<3;j++)l(73+j*7,84,101+j*7,40,2,color);
      }else{
        for(let i=0;i<18;i++){
          const x=i*7,y=75+pick(22);
          r(x,y,2,37,ink);disk(x,y,11,dark);disk(x,y-3,9,mid);disk(x-2,y-7,4,color);
        }
        for(let i=0;i<19;i++){
          const x=pick(120),y=27+pick(61);
          r(x,y,4,3,i%2?'#ff5620':color);r(x+2,y-2,2,5,i%2?'#ffa32b':white);
        }
      }
    }
    // Painted backdrops. The same seed is used for binder and pack views.
    const {shape:poly,line:edge}=brush(c);
    const sky=(...stops)=>{
      const g=c.createLinearGradient(0,0,0,88);
      stops.forEach((t,j)=>g.addColorStop(j/(stops.length-1),t));r(0,0,120,112,g);
      for(let k=0;k<25;k++){
        const x=pick(120),y=10+pick(55),w=pick(23)+5;
        r(x,y,w,1,'#fff09980');r(x+3,y-2,w*.5,2,'#faafaa46');
      }
    };
    if(scene==='surf'||scene==='rooftop'||scene==='lights'){
      sky(dark,scene==='lights'?'#eb3053':'#8065d7','#ff8579','#ffde79');
      disk(37,56,18,'#ffdf75');disk(37,56,15,'#fff8be');
      if(scene==='surf'){
        r(0,67,120,46,'#13338a');
        for(let i=0;i<98;i++)r(pick(120),68+pick(44),pick(16)+1,1,i%2?mid:'#527fff');
        for(let j=0;j<23;j++)r(23+pick(19),67+j,3+pick(12),1,'#ffca68');
        poly('#3b235b',78,68,87,57,103,55,118,48,120,68);
        poly(white,91,55,94,35,99,35,103,55);r(93,42,8,5,'#ef4257');
        r(91,34,11,2,ink);r(94,29,5,5,'#ffed6a');r(92,28,9,2,ink);r(95,25,3,4,ink);
        for(let j=0;j<3;j++){
          for(let x=0;x<120;x++){
            const y=80+j*11+Math.round(6*Math.sin(x/7+j*1.8));
            r(x,y,1,18,['#0656b7','#1788c5','#164282'][j]);r(x,y,1,1+pick(4),white);r(x,y+3,1,1+pick(5),'#32cfef');
          }
        }
        for(const side of [-1,1])for(let k=0;k<32;k++){
          const x=60+side*(48-6*Math.sin(k/6)),y=104-k;
          disk(x,y,7-k/7|0,ink);disk(x,y,6-k/7|0,mid);if(k%4===0)disk(x-side*2,y,1,white);
        }
        for(let n=0;n<60;n++)r(pick(120),61+pick(43),1,2,white);
      }else{
        for(let j=0;j<24;j++){
          const x=j*5,y=40+pick(31);
          r(x,y,8,62,dark);r(x,y+1,7,1,color);
          for(let k=0;k<9;k++)if(pick(2))r(x+1,y+3+k*4,3,1,'#ffbaa2');
        }
        r(0,78,120,40,ink);
        for(const x of [11,95]){
          r(x+6,29,2,48,ink);r(x-1,27,17,10,ink);
          for(let j=0;j<6;j++)r(x+j%3*5,28+Math.floor(j/3)*4,4,3,white);
        }
        for(let i=0;i<23;i++){r(0,78+i,120,1,i%3===0?'#ffffff56':dark);r(pick(120),82+i,19,2,mid)}
        for(let i=0;i<6;i++)l(13+i*19,83,-28+i*32,112,1,white);
        if(fx==='cut')for(let i=0;i<52;i++)r(pick(120),45+pick(55),8+pick(9),1,i%3?color:white);
        if(fx==='cat')for(const x of [14,95]){
          disk(x,49,7,'#391833');disk(x,49,5,'#ffe078');r(x-1,44,3,10,ink);r(x+1,46,2,2,white);
        }
      }
    }else if(scene==='castle'){
      sky('#07192b','#096451','#51ff88','#defa86');
      for(let i=0;i<9;i++){
        const x=i*15,y=30+pick(43);
        r(x,y,12,90,'#154538');poly('#10312d',x-2,y,x+6,y-18,x+14,y);
        for(let j=0;j<7;j++)r(x+4,y+j*7,2,4,'#9bf868');
      }
      for(const a of [-1,1]){
        for(let k=0;k<22;k++){
          const x=60+a*(53-8*Math.sin(k/4)),y=15+4*k;
          disk(x,y,4,ink);disk(x,y,3,'#ffe975');disk(x,y,2,'#174134');r(x-2,y-2,3,1,white);
        }
      }
      for(let h=0;h<3;h++)for(let i=0;i<150;i++)r(60+(40-h*6)*Math.cos(i*.042),94+(11-h*3)*Math.sin(i*.042),2,1,h===1?white:color);
      edge(white,1,79,2,68,24,81,20,69,44,90,19);
    }else if(scene==='locker'){
      for(let i=0;i<6;i++){
        const x=i*20;r(x,0,20,88,'#24152d');r(x+1,2,18,79,'#b92561');r(x+2,5,16,72,'#de4579');
        r(x+2,20,1,56,'#ffa789');r(x+17,5,1,70,'#902146');
        for(let j=0;j<4;j++){r(x+5,21+j*3,10,2,'#681838');r(x+5,23+j*3,10,1,'#ef91a8')}
        r(x+3,52,4,9,ink);r(x+4,52,3,7,'#a597ac');r(x+5,52,1,7,white);
        r(x+2,78,16,2,'#621139');
      }
      for(let j=0;j<5;j++){
        r(0,83+j*6,120,1,dark);l(35+j*12,81,1+j*28,113,1,dark);
      }
      for(const x of [21,94]){r(x,79,5,20,ink);r(x+1,81,1,15,white)}
      r(7,70,106,11,ink);r(9,71,102,7,'#9c4b43');r(9,71,102,3,'#ffc06a');
      for(let j=0;j<3;j++){r(11,66-j*4,17,4,'#cebbff');r(12,66-j*4,14,2,white)}
      r(97,61,6,11,'#89fbff');r(98,63,6,6,'#2181ac');r(98,58,4,3,ink);
    }else if(['grid','peak','crypt','pond','autumn'].includes(scene)){
      for(let i=0;i<19;i++){
        const x=pick(120),y=pick(55)+39;
        if(scene==='peak'||scene==='crypt'){
          r(x,y,1,100,ink);
          for(let j=0;j<7;j++)poly(ink,x,y+j*3,x-2-j,y+j*3+6,x+2+j,y+j*3+6);
        }
        if(scene==='grid')r(i*7,y+19,5,80,'#0a033356');
      }
      if(scene==='grid')for(let j=0;j<12;j++){l(60,73,j*15-27,112,1,mid);r(0,80+j*j/3,120,1,color+'55')}
      if(scene==='crypt')for(let j=0;j<16;j++)r(pick(120),73+pick(34),8+pick(12),2,color+'55');
      if(scene==='autumn')for(let j=0;j<45;j++){
        const x=pick(120),y=43+pick(64);
        l(x,y,x+3,y-3,2,j%2?'#ff8d22':'#ffeb63');r(x+2,y-1,2,2,'#e74411');
      }
      if(scene==='pond')for(let j=0;j<9;j++){
        const x=pick(120);l(x,108,x-3,72+pick(18),2,'#8ace4d');r(x-4,76,3,7,'#974225');
      }
    }
    const move=pose==='catch'?'sky':pose;
    const keyframes={wraith:3.5,glitch:7,stream:3,feather:6.5,cape:7,gild:3.5,moon:7,
      ghost:2.5,ember:2.5,frost:6.5,flash:3.5,rush:2.5,green:6,shock:7,slash:4.5};
    const frame=keyframes[fx]??(pose==='swim'?4:pose==='juke'?2:pose==='run'?6:0);
    const x=move==='sky'?54:move==='pass'?65:move==='juke'?51:move==='block'?53:58;
    const floor=move==='bench'?98:move==='sky'?101:103;
    for(let j=0;j<5;j++)r(27+j*3,96+j*2,68-j*6,2,j===4?color:'#080a2770');
    const hasBall=move==='pass'||move==='sky'||(pose==='run'||move==='juke')&&(u.role||power.role)!=='OL';
    const size=move==='sky'?78:move==='bench'?80:82;
    const kit={...u,motif:fx,awake:fx==='green'||fx==='hammer'};
    if(fx==='cut'||fx==='flash'||fx==='glitch'){
      c.save();c.globalAlpha=.33;drawPlayer(c,kit,x-15,floor-3,size,frame-.5,move,hasBall);c.restore();
    }
    if(fx==='hammer'){
      drawPlayer(c,kit,x,floor,73,frame,'celebrate',true);
    }else drawPlayer(c,kit,x,floor,size,frame,move,hasBall);
    if(fx==='frames')presentation?.label(c,x,17,49,30);
    for(const [x,y] of [[18,70],[91,36],[38,15],[103,88],[27,91],[82,12]])star(x,y,pick(3)+1,white);
    for(let i=0;i<25;i++){
      const x=pick(120),y=86+pick(24);r(x,y,1+pick(3),1,i%2?white:color);
    }
  }
  function badge(canvas,mode,kit){
    const c=canvas.getContext('2d'),{box:r,beam:l,disk}=toolbox(c);
    c.imageSmoothingEnabled=false;
    const gold='#ffbe32',lemon='#fff993',bronze='#d9651c',aqua='#66fafb';
    if(mode==='gear'){
      const helmet=uniform(kit.team,false,{shell:'ronin',visor:'prism'});
      c.drawImage(sprite(helmet,0,'idle'),53,12,50,46,1,0,34,32);
    }else if(mode==='kickoff'){
      c.translate(17,16);c.rotate(-.6);
      for(const [w,h,t] of [[15,4,ink],[13,7,ink],[9,9,ink],[6,10,ink],[14,3,'#913022'],[12,6,'#ad3927'],[8,8,'#e96932']])r(-w,-h,w*2,h*2,t);
      r(-11,-5,22,8,'#d95224');r(-7,-6,13,2,'#ffb153');
      for(const x of [-10,8])r(x,-5,2,10,white);
      r(-6,-2,13,2,ink);for(let i=-5;i<6;i+=3)r(i,-3,2,5,white);
    }else if(mode==='season'){
      for(const x of [3,24]){
        r(x,5,9,9,gold);r(x+2,7,5,5,ink);r(x+3,14,6,2,bronze);
      }
      r(9,3,18,10,bronze);r(11,11,14,5,bronze);r(14,15,8,3,bronze);
      r(10,4,14,10,gold);r(12,5,3,8,lemon);r(8,2,20,3,gold);r(8,2,20,1,white);
      r(16,16,4,8,gold);r(16,17,1,6,lemon);r(13,22,10,2,gold);
      r(9,24,18,6,ink);r(10,25,16,4,'#7b4274');r(14,25,8,3,gold);
      r(13,1,1,6,white);r(10,3,7,1,white);
    }else if(mode==='online'){
      for(const [x,t] of [[1,aqua],[19,'#f38aff']]){
        r(x,15,16,12,ink);r(x+2,13,12,13,t);r(x+5,12,6,10,t);
        r(x+4,17,11,5,ink);r(x+6,17,6,1,white);r(x+3,25,10,2,shade(t,-.38));
      }
      for(let j=0;j<3;j++){
        const w=10-j*4,y=2+j*4;
        r(18-w,y,w*2,2,white);r(16-w,y+2,3,2,aqua);r(17+w,y+2,3,2,aqua);
      }
    }else if(mode==='locker'){
      r(9,3,18,27,ink);r(3,6,30,11,ink);
      r(10,4,16,24,kit.kit);r(4,7,28,8,kit.kit);r(8,5,20,6,kit.kit);
      for(const x of [4,26]){r(x,11,6,2,kit.band);r(x,14,6,1,white)}
      r(14,3,8,4,kit.band);r(15,3,6,3,ink);r(11,26,14,1,kit.band);
      r(14,11,9,3,white);l(21,14,17,21,3,white);
    }else{
      for(const [x,y,t] of [[4,6,'#875aff'],[11,2,gold]]){
        r(x,y,19,24,ink);r(x+1,y+1,17,22,t);r(x+2,y+2,15,20,'#341468');
        r(x+4,y+18,11,2,t);r(x+4,y+21,7,1,white);
      }
      rune(c,'gild',20,12,2,lemon);r(29,2,1,7,white);r(26,5,7,1,white);
    }
  }
  function skyline(c,w,h){
    const {box:r,beam:l,disk}=toolbox(c);
    let seed=697;
    function rand(n){seed=seed*16807%2147483647;return Math.floor(seed/2147483647*n)}
    const ground=Math.round(.74*h),sunX=Math.round(.715*w),sunY=Math.round(.4*h);
    const sky=['#101c47','#253276','#6553a2','#c6619c','#ff847d','#ffb66e','#ffdc95'];
    const g=c.createLinearGradient(0,0,0,h*.64);
    sky.forEach((v,i)=>g.addColorStop(i/(sky.length-1),v));r(0,0,w,h,g);
    for(let i=0;i<w*.6;i++)r(rand(w),rand(h/3),1,1,rand(2)?'#fbfbffc0':'#fff5');
    const rad=Math.floor(h*.265);
    const dusk=c.createRadialGradient(sunX,sunY,rad*.9,sunX,sunY,rad*1.85);
    dusk.addColorStop(0,'#ff9c58bf');dusk.addColorStop(1,'#ff657700');r(0,0,w,h,dusk);
    disk(sunX,sunY,rad,'#ffe5a3');
    for(let i=0;i<4;i++){
      const x=rand(w),y=7+rand(h*.17);
      l(x,y,x+45,y-12,1,'#ffffff55');r(x-2,y,5,1,white);r(x,y-2,1,5,white);
    }
    for(let i=0;i<8;i++)r(sunX-rad,sunY+3+i*6,rad*2+1,1+Math.floor(i/3),'#ff9975');
    for(let i=0;i<25;i++){
      const x=rand(w),y=rand(h*.3)+h*.14;
      for(let j=0;j<8;j++)r(x+rand(42),y+rand(7),rand(50)+16,rand(3)+1,'#feb4ad70');
    }
    for(let k=0;k<2;k++)for(let i=-10;i<w;){
      const wide=rand(15)+6,top=ground-rand(h*.26)-h*(k?.09:.18);
      r(i,top,wide,h,k?'#372d65':'#854885');r(i+3,top-4,wide/2,5,k?'#362969':'#944984');
      if(rand(4)===0){r(i+5,top-16,1,13,'#593662');r(i+5,top-16,1,1,white)}
      for(let a=i+2;a<i+wide-2;a+=3)for(let j=top+4;j<ground;j+=4)if(rand(3)===0)r(a,j,1,2,rand(2)?'#ed9182':'#fac488');
      i+=wide+rand(5);
    }
    for(const x of [w*.085,w*.52,w*.923]){
      const y=h*(x>w*.85?.18:.27);
      c.beginPath();c.moveTo(x-22,y);c.lineTo(x-97,ground);
      c.lineTo(x+97,ground);c.lineTo(x+22,y);c.closePath();c.fillStyle='#fffac815';c.fill();
      r(x-3,y+5,6,ground,'#111835');r(x-27,y-4,54,22,ink);
      for(let j=0;j<3;j++)for(let i=0;i<10;i++)r(x-24+i*5,y+j*5,4,4,rand(5)?'#fff5c3':'#ffb08c');
      const halo=c.createRadialGradient(x,y,1,x,y,43);halo.addColorStop(0,'#fffdd4a8');halo.addColorStop(1,'#ffe49e00');
      r(x-45,y-44,90,90,halo);
    }
    for(let x=0;x<w;x+=4){
      const edge=ground-39-38*((x/w-.5)*2)**2;
      if(x%72===0){
        r(x,edge-20,1,21,ink);
        for(let j=0;j<6;j++)r(x+1,edge-20+j,14-j*2,1,x%144?'#ff537c':'#53f6ef');
      }
      r(x,edge,4,h,'#141933');r(x,edge,4,2,'#fca263');r(x,edge+4,4,4,'#303359');
      for(let y=edge+9;y<ground;y+=4)if(x%96>8)r(x,y,3,rand(3)+1,['#9d6681','#3a3967','#736492','#f8bd7c','#25335f'][rand(5)]);
    }
    r(0,ground-16,w,3,'#34395c');r(0,ground-15,w,1,'#ffcb90');
    r(0,ground-5,w,13,ink);
    for(let i=0;i<w;i+=38){
      const glow=i%76?'#39f6f1':'#fc4a96';
      r(i,ground-3,35,1,glow);r(i,ground+4,35,1,glow);
      for(let n=0;n<6;n++)l(i+4+n*5,ground+2,i+6+n*5,ground-1,1,glow);
    }
    r(0,ground+8,w,h,'#23777b');
    for(let x=-w;x<w*2;x+=65)l(w/2+(x-w/2)*.29,ground+8,x,h,2,'#69aa95');
    for(let i=0;i<580;i++)r(rand(w),ground+rand(h-ground),rand(28),rand(3),'#0d314944');
    r(0,ground+18,w,3,'#94d2aa');r(0,h-24,w,6,'#66a690');
  }
  // The exhibition pairing has a short opening play before the solo reels.
  function openingPlay(c,w,t,qb,wr){
    const qx=w*.516,qh=Math.min(122,w*.333),qy=181;
    const wh=Math.min(151,w*.413),wy=216;
    const step=(a,b)=>bound((t-a)/(b-a),0,1);
    const wx=w*(.744+.057*step(0,1930)-.033*step(2300,4100));
    const lift=Math.sin(step(1030,2030)*Math.PI)*25;
    for(const [x,y,h] of [[qx,qy,qh],[wx,wy,wh]]){
      c.fillStyle='#09153597';c.beginPath();c.ellipse(x,y,h*.36,h*.047,0,0,7);c.fill();
    }
    const windup=t<320?'idle':t<810?'pass':t<1460?'release':'idle';
    drawPlayer(c,qb,qx,qy,qh,t/167,windup,t<810);
    const route=t<1030?'run':t<1960?'sky':t<2220?'juke':t<3760?'run':'celebrate';
    drawPlayer(c,wr,wx,wy-lift,wh,t/70,route,t>=1480);
    if(t>=810&&t<1480){
      const p=step(810,1480);
      const bx=mix(qx+qh*.4,wx+wh*.29,p),by=mix(qy-qh*.78,wy-lift-wh*.95,p)-72*p*(1-p);
      c.save();c.translate(bx,by);c.rotate(-.48+p*.9);
      c.scale(wh/136,wh/136);spiral(c,t/43,true);c.restore();
    }
  }
  function banner(canvas,kit,loading=false,stars=[]){
    let start;
    let w=0,h=0,b,then=0,backdrop,loaded=false;
    const world=SevensVenues.info(),art=new Image();
    art.onload=()=>{loaded=true;if(canvas.isConnected)draw(then,true)};
    art.src=world.src;
    const roster=[kit,...stars],qb=roster.find(u=>u.skin==='eclipse');
    function draw(t,force=false){
      if(!force&&t-then<15)return;
      then=t;
      const ratio=canvas.clientWidth/Math.max(canvas.clientHeight,1);
      const ready=loaded;
      if(!w||Math.abs(ratio-w/h)>.02||backdrop!==ready){
        backdrop=ready;
        h=240;w=Math.max(1,Math.round(h*ratio));
        canvas.width=w*2;canvas.height=h*2;
        b=bitmap(w*2,h*2);
        if(ready)SevensVenues.scene(b.getContext('2d'),art,w*2,h*2,loading?.5:.665);
        else skyline(b.getContext('2d'),w*2,h*2);
      }
      const c=canvas.getContext('2d');c.setTransform(2,0,0,2,0,0);c.imageSmoothingEnabled=false;c.drawImage(b,0,0,w,h);
      start??=t;
      const age=t-start;
      const {box:r}=toolbox(c),x=w*(loading?.50:.705),y=h*(loading?.80:.91);
      const index=loading?0:Math.floor(age/4700)%roster.length;
      const main=roster[index];
      const duo=!loading&&qb&&main.editionId==='I:csn'&&illustrated?.key(main);
      const half=loading?54:Math.min(w*.155,112);
      c.imageSmoothingEnabled=false;
      // Sweep two banks of lights across the upper deck.
      for(const side of [-1,1]){
        const pole=w/2+side*w*.29;
        c.beginPath();c.moveTo(pole,113);
        c.lineTo(pole+Math.sin(t/1900+side)*95-32,0);c.lineTo(pole+Math.sin(t/1900+side)*95+32,0);
        c.fillStyle='#ffefbf20';c.fill();
      }
      if(stars.length&&!duo){
        for(const side of [-1,1]){
          const back=roster[(index+side+roster.length)%roster.length],spread=half+(loading?Math.max(0,1-age/650)*100:0);
          const by=y-15,bx=x+side*spread;
          c.globalAlpha=loading?.96:.78;
          drawPlayer(c,back,bx,by,loading?78:Math.min(w*.29,102),t/161+side*2,'idle',false,side>0);
        }
        c.globalAlpha=1;
      }
      for(let i=0;i<30;i++){
        const z=(i*137-t*.048)%w;
        r(z<0?z+w:z,(113*i)%h,3+i%7,1,world.light+'77');
      }
      if(!duo){
        c.fillStyle='#09153597';c.beginPath();c.ellipse(x-2,y,67,7,0,0,7);c.fill();
        for(let j=0;j<12;j++)r(x-26-(j*9+t*.083)%90,y-2-j%3*3,13,2,'#fedd9499');
      }
      const size=loading?109:Math.min(167,w*.51);
      for(let j=0;j<24;j++){
        const px=((j*71+t*.018)%w),py=(j*39+t*.026)%h;
        r(px,py,2+Math.round(Math.sin(t*.004+j)),3,[world.light,'#76fff5',world.accent][j%3]);
      }
      if(duo)openingPlay(c,w,age%4700,qb,main);
      else drawPlayer(c,main,x,y,size,t/71,main.skin==='yac'?'juke':'run',true);
      if(!loading)for(let n=0;n<=stars.length;n++){
        const selected=Math.floor(age/4700)%(stars.length+1)===n;
        r(w-13-(stars.length-n)*11,h-9,8,2,selected?'#ffdf48':'#c0d2e68c');
      }
    }
    return draw;
  }

  // Cache the three X sprites so the bloom costs one draw per player on mobile.
  const crosses=[];
  function crossSprite(state){
    if(crosses[state])return crosses[state];
    const img=bitmap(112,80),c=img.getContext('2d');
    c.translate(56,40);
    if(state>1){
      const glow=c.createRadialGradient(0,0,5,0,0,40);
      glow.addColorStop(0,state===3?'#fff68e':'#ffdd52db');
      glow.addColorStop(.55,state===3?'#ff7a13ed':'#ffae245e');
      glow.addColorStop(1,'#ff631200');
      c.save();c.scale(1.4,1);c.fillStyle=glow;c.fillRect(-40,-40,80,80);c.restore();
    }
    c.beginPath();
    c.moveTo(-25,-16);c.lineTo(-9,-16);c.lineTo(0,-7);c.lineTo(10,-16);c.lineTo(25,-16);
    c.lineTo(9,0);c.lineTo(25,16);c.lineTo(9,16);c.lineTo(0,7);
    c.lineTo(-10,16);c.lineTo(-25,16);c.lineTo(-9,0);c.closePath();
    c.lineJoin='round';c.strokeStyle=ink;c.lineWidth=7;c.stroke();
    if(state>1){c.strokeStyle=state===3?'#ff7917':'#a85a12';c.lineWidth=4;c.stroke()}
    c.fillStyle=state===3?'#ffffdc':state===2?'#ffdf39':'#d5e6ff';c.fill();
    if(state===3){
      c.fillStyle=white;
      for(const sign of [-1,1]){
        c.fillRect(sign*35-5,-1,10,2);
        c.fillRect(sign*35-1,-5,2,10);
      }
    }
    return crosses[state]=img;
  }

  // A reception is already resolved in this frame. Keep both feet anchored to
  // the server position while the catch pose reaches, lands and tucks the ball.
  function spectacular(c,u,x,y,h,left,fx,age,leap){
    const t=bound(age/.62,0,1),kind=fx.kind,sign=left?-1:1;
    const dive=kind==='Diving',toe=kind==='Toe tap',high=kind==='Moss'||kind==='High point';
    const reach=kind==='One-handed';
    if(!(dive||toe||high||reach)||t>=1)return false;
    const landing=bound((t-.18)/.65,0,1);
    const lift=Math.cos(landing*Math.PI*.5)*(kind==='Moss'?.63:high?.49:dive?.27:toe?.16:.32);
    const ease=Math.sin(Math.PI*bound((t-.63)/.36,0,1));
    const angle=sign*(toe?-.31:reach?.21:high?-.14:.04)*(1-landing);
    const flash=kind==='Moss'?'#ffdc78':'#a7fff9';
    c.save();c.translate(x,y);
    if(dive||toe){
      c.save();c.globalAlpha*=ease;c.fillStyle=flash;
      for(let n=0;n<7;n++){
        const z=(n+1)/7;
        c.fillRect(-h*z*sign*(.16+t*.5),-h*.14*Math.sin(z*t*13),h*(dive?.18:.06),Math.max(1,h*.032));
      }
      c.restore();
    }
    c.translate(0,-Math.max(leap,h*lift));
    c.rotate(angle);c.scale(1,1-ease*(dive?.04:.145));
    if(t<.62){
      const px=h*sign*(dive?.46:.31),py=-h*(dive?.55:1.045);
      c.save();c.translate(px,py);c.globalAlpha*=1-t/.62;c.fillStyle=flash;
      for(let j=0;j<9;j++){
        c.rotate(2*Math.PI/9);
        c.fillRect(-.014*h,h*(.1+t*.48),Math.max(h*.03,1),h*(j%2?.11:.19));
      }
      c.restore();
    }
    const pose=t<.68?'sky':toe&&t<.91?'juke':dive?'ready':'idle';
    drawPlayer(c,u,0,0,h,age*8,pose,true,left,dive&&t<.86);
    c.restore();return true;
  }

  function field(canvas,sides){
    const reduceMotion=typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches;
    const c=canvas.getContext('2d',{alpha:false});
    const kits=sides.map((s,i)=>s.cards.map((key,j)=>{
      const card=L.cards[key];
      const u=uniform(s.team,i?!sides[0].away:!!s.away,s.gear[j],card?.num||[7,11,88,81,72,55,74][j],card?.ovr,card?.foil,card);
      return s.neon?SevensModes.kit(u,s.neon):s.identity&&typeof SevensIdentity!=='undefined'?
        SevensIdentity.dress(u,s.identity,i?!sides[0].away:!!s.away):u;
    }));
    // Warm the two sheets for each distinct player design during the
    // coin toss. Do not gate the match or the network on image loading.
    if(kits.some(row=>row.some(u=>['sealer','flavor','tasmanian'].includes(u.skin))))personas?.ready();
    if(illustrated)for(const side of kits)for(const suit of side)illustrated.ready(suit,()=>{});
    // Show base eligibility before marker data is available. Only the
    // match server can advance an X to ready or active.
    const baseMarkers=sides.map(s=>s.cards.map(key=>Number(!!L.cards[key]?.signature||L.cards[key]?.ovr>=L.playbook?.abilityOvr)));
    const fieldLabel=canvas.ariaLabel||'Football field.';
    let markers=baseMarkers,markerKey;
    function updateMarkers(g){
      markers=g.markers??baseMarkers;
      const key=markers[0].join('')+markers[1].join('');
      if(key===markerKey)return;
      markerKey=key;
      const states=['','silver X','gold X ready','glowing X active'];
      const labels=markers.map((row,side)=>{
        const names=row.map((state,i)=>state&&L.cards[sides[side].cards[i]]?.name
          ?L.cards[sides[side].cards[i]].name+' '+states[state]:'').filter(Boolean);
        return names.length?(side===g.side?'Your team, ':'Rival, ')+names.join(', ')+'.':'';
      });
      canvas.ariaLabel=[fieldLabel,...labels].filter(Boolean).join(' ');
    }
    let W,H,X,Y,k,v,left,offset,unit,prev,frame,stamp,pan,scale,shake=0;
    const {box:r}=toolbox(c);
    const text=(value,x,y,size,t='#ffffff',stroke=false)=>{
      c.textAlign='center';c.textBaseline='middle';c.font='900 '+size+'px "Barlow Condensed",sans-serif';
      if(stroke){c.lineWidth=4;c.strokeStyle=ink;c.strokeText(value,x,y)}
      c.fillStyle=t;c.fillText(value,x,y);
    };
    function path(points,color,width,dash=[],arrow=false){
      c.beginPath();c.lineWidth=width;c.strokeStyle=color;c.setLineDash(dash);c.lineCap='round';c.lineJoin='round';
      points.forEach(([x,y],i)=>i?c.lineTo(X(x),Y(y)):c.moveTo(X(x),Y(y)));c.stroke();c.setLineDash([]);
      if(arrow){
        const [px,py]=points.at(-2),[x,y]=points.at(-1),angle=Math.atan2(Y(y)-Y(py),X(x)-X(px));
        c.save();c.translate(X(x),Y(y));c.rotate(angle);c.beginPath();c.moveTo(7,0);c.lineTo(-10,-7);c.lineTo(-10,7);c.closePath();
        c.fillStyle=color;c.fill();c.restore();
      }
    }
    function ellipse(x,y,w,h,t,outline=0){
      c.beginPath();c.ellipse(x,y,w,h,0,0,7);
      if(outline){c.lineWidth=outline;c.strokeStyle=t;c.stroke()}else{c.fillStyle=t;c.fill()}
    }
    function mark(state,x,y,size,now){
      if(!state)return;
      const pulse=reduceMotion?0:Math.sin(now*.009);
      const scale=Math.max(16,size*(SevensVenues.wide()?.37:.44))/50*(state===3?1.32+.08*pulse:state===2?1.12+.04*pulse:1);
      const cx=Math.round(x),cy=Math.round(Math.min(H-20*scale,y+size*.24));
      c.drawImage(crossSprite(state),cx-56*scale,cy-40*scale,112*scale,80*scale);
    }
    const world=SevensVenues.info(),grass=SevensVenues.surface(world);
    const seats=window.SevensGrandstand.create(world.id,sides,reduceMotion);
    const climate=SevensAtmosphere.create(world.id,reduceMotion,world.mode);
    const stripe=world.ink,glint=world.light;
    const scene=(g,now,place=false)=>({g,now,W,H,X,Y,k,v,place});
    let skylineH,top,bottom;
    // Team wordmark, two-tone rails, tapered corners and raised goal pylons.
    function paintEndzone(g,end){
      const side=sides[end?g.attack:1-g.attack];
      const design=side.identity,club=design||team(side.team);
      const goal=X(end*100),x=goal-(end?0:10*k);
      const a=Y(0),len=50*v;
      if(x>W||x+10*k<0)return;
      const paint=c.createLinearGradient(x,0,x+10*k,0);
      paint.addColorStop(0,shade(club.color,-.58));
      paint.addColorStop(.52,shade(club.color,-.18));
      paint.addColorStop(1,shade(club.color,-.56));
      r(x,a,k*10,len,paint);
      if(design&&typeof SevensIdentity!=='undefined')SevensIdentity.pattern(c,design,x,a,k*10,len);
      c.save();
      c.beginPath();c.rect(x,a,k*10,len);c.clip();
      c.translate(x+k*5,Y(25));c.rotate(end?Math.PI/2:-Math.PI/2);
      if(!design)for(let j=-39;j<36;j+=2.25){
        c.beginPath();c.moveTo(j*v,-k*5);c.lineTo(j*v+3*k,k*5);
        c.strokeStyle='#efffff0d';c.lineWidth=v*1.2;c.stroke();
      }
      for(const sign of [-1,1]){
        r(-25*v,sign*4.36*k,len,2,'#fffc');r(-25*v,sign*4.1*k,len,1,(design?.trim||glint)+'bf');
        for(let j=0;j<11;j++){
          r((j%2?22:23.3)*v,(j-5)*k,1.28*v,k,'#ffffff36');
          r((j%2?-23.3:-24.58)*v,(j-5)*k,1.28*v,k,'#ffffff36');
        }
      }
      const size=Math.min(6.6*k,8.4*v);
      c.font='italic 900 '+size+'px "Barlow Condensed", sans-serif';c.textAlign='center';c.textBaseline='middle';
      const word=(design?.zone||club.name).toUpperCase();
      c.lineJoin='round';c.lineWidth=Math.min(6,size*.1);c.strokeStyle=ink;
      c.scale(Math.min(1,41*v/Math.max(1,c.measureText(word).width)),1);
      c.strokeText(word,0,1);c.fillStyle=white;c.fillText(word,0,0);
      c.restore();
      for(const y of [a,a+len]){
        r(goal-5,y-9,10,16,ink);r(goal-4,y-8,8,14,'#f6511a');r(goal-4,y-8,8,4,'#ffba5a');
      }
    }
    function turf(g,now){
      const frame=scene(g,now);
      r(0,0,W,H,'#0e2139');
      const drift=reduceMotion?0:bound((X(50)-W*.5)/W,-1,1);
      SevensVenues.horizon(c,picture(world.src),world,W,skylineH+1,drift,g.weather,now);
      seats.draw(c,{...frame,top,bottom});
      const origin=X(-10),a=Y(0),b=Y(50);
      c.drawImage(grass,origin,a,120*k,v*50);
      climate.ground(c,frame);
      for(const end of [0,1])paintEndzone(g,end);
      // Flat painted crest sits behind the hashes and never obscures a route.
      const cx=X(50),cy=Y(25),radius=Math.min(9*v,8*k);
      if(cx>-radius&&cx<W+radius){
        const crest=sides[0].identity&&typeof SevensIdentity!=='undefined'?
          SevensIdentity.crest(sides[0].identity):picture(team(sides[0].team).logo);
        c.save();c.translate(cx,cy);c.globalAlpha=.32;
        c.beginPath();c.arc(0,0,radius,0,Math.PI*2);
        c.lineWidth=radius*.055;c.strokeStyle=stripe;c.stroke();c.fillStyle='#06192888';c.fill();
        c.setLineDash([radius*.07,radius*.083]);c.lineWidth=radius*.024;
        c.beginPath();c.arc(0,0,radius*.885,0,Math.PI*2);c.stroke();
        if(crest){
          c.globalAlpha=.47;c.imageSmoothingEnabled=true;
          c.drawImage(crest,-radius*.75,-radius*.75,radius*1.5,radius*1.5);
        }
        c.restore();
      }
      const yard=Math.min(v*4.6,k*3.5);
      for(let n=0;n<=100;n++){
        const x=X(n);if(x<-yard*2||x>W+yard*2)continue;
        if(n%5===0){
          const major=n%10===0,width=major?3:2;
          r(x-width/2,a,width,50*v,n===0||n===100?stripe:stripe+(major?'88':'59'));
          for(const mark of [a,b-v*.9])r(x-2,mark,4,v*.9,stripe);
        }else for(const y of [0,18,31,49])r(x-1,Y(y),2,v,stripe+'9a');
        if(n>0&&n<100&&n%10===0){
          for(const far of [0,1]){
            c.save();c.translate(x,Y(far?6:44));if(far)c.rotate(Math.PI);
            c.scale(.88,1);text(Math.min(n,100-n),0,0,yard,stripe+'af');
            if(n!==50){
              const dir=(n<50?-1:1)*(far?-1:1);
              c.scale(dir*yard,yard);
              c.beginPath();c.moveTo(.69,-.21);c.lineTo(.69,.12);c.lineTo(.91,-.045);c.closePath();c.fill();
            }
            c.restore();
          }
        }
      }
      for(const y of [a,b]){
        r(0,y-2,W,4,stripe);r(0,y+(y===a?3:-4),W,1,glint);
      }
      if(g.variant==='yard'){
        const check=X(40);
        r(0,a,Math.max(0,check),b-a,'#0c193f77');
        r(check-2,a,4,b-a,'#6ffff0');
        c.save();c.translate(check-1.6*k,Y(25));c.rotate(-Math.PI/2);
        text('CHECK LINE',0,0,Math.min(v*3,k*2.1),'#a7fff4',true);c.restore();
      }
      if(g.returning||g.stage==='flight')return;
      for(const [spot,tone] of [[g.x,'#5ecbff'],[g.line,'#ffdb35']]){
        const x=X(spot);
        r(x-3,a,6,b-a,'#0b193f55');r(x-1.5,a,3,b-a,tone);r(x,a,1,b-a,white+'85');
      }
      for(const y of [a-10,b+10]){
        r(X(g.x)-10,y-9,20,18,'#091227');text(g.down,X(g.x),y,15,'#ffad49');
        r(X(g.line)-4,y-9,8,18,'#13132c');r(X(g.line)-2,y-8,4,16,'#ff8633');
      }
    }
    let endzone,source;
    // Clock and landing point stay authoritative. Reserve the opening part
    // of the flight for planting the foot and striking the ball. Sample the
    // same clock for foot and ball, including when rendering a slow replay.
    function kickTiming(g,f){
      const time=mix(prev?.t??g.t,g.t,f),phase=mix(prev?.phase??g.phase,g.phase,f);
      const travel=phase>0&&time>strike?bound((time-strike)/(time/phase-strike),0,1):0;
      return {time,travel};
    }
    function strikeEffect(x,y,h,time,dir){
      const amount=(time-strike)/.14;
      if(reduceMotion||amount<0||amount>=1)return;
      c.save();c.globalAlpha=1-amount;
      c.translate(x,y);c.scale(dir*h/224,h/224);
      for(let i=0;i<5;i++){
        const angle=-2.8+i*.64,arm=17+amount*24;
        c.rotate(angle);r(arm,0,12-amount*6,3,i%2?white:'#ffcd43');c.rotate(-angle);
      }
      c.restore();
    }
    function placeKick(g,f,now){
      const frameWidth=Math.round(288*W/H);
      const panorama=picture(world.src);
      if(!endzone||endzone.width!==frameWidth||source!==panorama){
        source=panorama;
        endzone=bitmap(frameWidth,288);
        const pen=endzone.getContext('2d');
        if(panorama)SevensVenues.scene(pen,panorama,frameWidth,288);
        else skyline(pen,frameWidth,288);
        // Perspective foreground: the seat deck ends at 76% of the view.
        pen.drawImage(grass,0,120,grass.width,260,0,218,frameWidth,70);
        for(let i=-6;i<=6;i++){
          pen.beginPath();pen.moveTo(frameWidth/2+i*38,218);pen.lineTo(frameWidth/2+i*116,288);
          pen.strokeStyle=stripe+'68';pen.lineWidth=1.75;pen.stroke();
        }
        for(const y of [219,234,264]){
          pen.fillStyle=stripe+'ac';pen.fillRect(0,y,frameWidth,y===264?2:1);
        }
      }
      c.drawImage(endzone,0,0,W,H);
      const context=scene(g,now,true);
      climate.sky(c,context);
      seats.draw(c,{...context,Y:()=>H*.76,top:H*.14,bottom:0});
      const mid=W*.5,span=Math.min(W*.245,H*.245)*(1-(100-g.x)*.006);
      const post=Math.max(4,H/93),base=H*.755,bar=H*.565,top=H*.12;
      const pole=(x,y,w,h)=>{r(x-2,y-2,w+4,h+4,ink);r(x,y,w,h,'#ffd03c');r(x,y,w>h?w:2,w>h?2:h,white)};
      r(0,H*.77,W,H*.036,shade(sides[1-g.attack].identity?.color||team(sides[1-g.attack].team).color,-.16));
      ellipse(mid,base,post*4,post*.6,'#0f152fcc');
      pole(mid-post/2,bar,post,base-bar);
      r(mid-post*1.4,base-H*.079,post*2.8,H*.079,ink);
      for(const dir of [-1,1]){
        const x=mid+span*dir;
        pole(x-post/2,top,post,bar-top);
        const wind=g.weather?.wind||0,windDir=wind<0?-1:1;
        const flutter=reduceMotion?0:Math.sin(now*.016)*.32;
        for(let j=0;j<6;j++)
          r(x+windDir*post*j*(.33+Math.abs(wind)),top+post*(.23+flutter)*(j/3),windDir*post,post*(1-j*.08),j&1?'#ff4442':'#ff7441');
      }
      pole(mid-span-post/2,bar,2*span+post,post);
      const done=g.stage==='whistle',flying=g.stage==='flight';
      const {time,travel}=flying?kickTiming(g,f):{time:done?.86:0,travel:0};
      const height=Math.min(H*.35,W*.42),ground=H*.945;
      const player=mid-height*83/224,kit=kits[g.attack][0],contactY=ground-height*21/224;
      ellipse(player,ground,height*.39,height*.05,'#0e182890');
      mark(markers[g.attack][0],player,ground,height*.56,now);
      drawPlayer(c,kit,player,ground,height,time,'kick');
      if(!done){
        const x=mid+span*((g.land?.[1]??25)-25)/3.1*travel;
        const y=contactY-H*((g.land?.[0]<110?.25:.52)*travel+.27*Math.sin(travel*Math.PI));
        const size=height/128*(1-.63*travel);
        c.save();c.translate(x,y);c.rotate(-1.34+travel*20);c.scale(size,size);spiral(c,-.28+travel*5,false);c.restore();
        strikeEffect(mid,contactY,height,time,1);
      }
      if(!flying){
        const label=done?g.note:g.trying?'33 YD   /   PAT':(117-g.x)+' YD   /   FIELD GOAL';
        text(label,mid,H*.079,Math.min(W*.061,H*.072),white,true);
      }
    }
    function gathered(g,now){
      const narrow=canvas.clientWidth<canvas.clientHeight;
      const w=narrow?W:W*(canvas.clientHeight<=290?.34:.39),h=narrow?H*.37:H;
      const x=w*.5,y=h*(narrow?.734:.71),size=Math.min(w*.282,h*(g.storm&&g.side===g.attack ? .362 : narrow?.42:.43));
      const t=reduceMotion?1:bound(g.t+(now-stamp)*.001,0,1);
      const players=kits[g.side].map((kit,i)=>({kit,i})).filter(({i})=>
        !(g.side===g.attack&&i===g.bench)&&(!g.drill||g.drill!=='duel'||i===1||!i&&g.attack===g.side));
      r(0,0,W,H,'#06162c69');
      const halo=c.createRadialGradient(x,y,0,x,y,size*1.9);
      halo.addColorStop(0,'#9affe884');halo.addColorStop(1,'#86edeb00');r(0,0,W,H,halo);
      players.forEach((p,i)=>{
        const angle=i/players.length*Math.PI*2-Math.PI/2;
        p.x=x+Math.cos(angle)*size*(1.04+1.8*(1-t)**4);
        p.y=y+Math.sin(angle)*size*.48;
      });
      for(const p of players.sort((a,b)=>a.y-b.y)){
        ellipse(p.x,p.y,size*.34,size*.086,'#062c36b0');
        const incoming=t<.36;
        const phase=reduceMotion?0:now/(incoming?108:206)+p.i*1.9;
        const storm=g.storm&&p.i===0&&g.side===g.attack;
        const stance=incoming?'run':storm?'celebrate':p.i===0?'idle':'huddle';
        drawPlayer(c,storm?{...p.kit,awake:true,recall:reduceMotion?1:bound((t-.36)/.55,0,1)}:p.kit,p.x,p.y,size,phase,stance,!p.i&&g.side===g.attack,p.x>x);
        const rate=g.fps?.find(([s,j])=>s===g.side&&j===p.i);
        if(rate)presentation?.label(c,p.x,Math.max(12,p.y-size*1.16),Math.min(size,95),rate[2]);
      }
      if(!narrow)text(g.bench!=null&&g.side===g.attack?'SIX STRONG':g.side===g.attack?'OFFENSE':'DEFENSE',x,h*.12,Math.min(w*.074,h*.089),white,true);
    }
    function prison(x,y,h,time){
      c.save();c.translate(x,y);
      for(let j=0;j<2;j++){
        c.beginPath();c.ellipse(0,0,h*(.52+.13*j),h*(.14+.07*j),0,0,7);
        c.lineWidth=h*.04;c.strokeStyle=j?'#50ff8a':white;c.stroke();
      }
      const reach=reduceMotion?1:bound(time*6,0,1);
      for(let j=0;j<12;j++){
        const a=j*Math.PI/6+time;
        r(Math.cos(a)*h*.63,h*.21*Math.sin(a),h*.05,h*.05,white);
      }
      for(const s of [-1,1])for(let j=0;j<=11*reach;j++){
        const n=j/11;
        c.save();c.translate(s*h*(.43-.78*n),-h*n*.85);c.rotate(-s*.75);
        c.strokeStyle='#062a25';c.lineWidth=h*.053;c.strokeRect(-h*.04,-h*.062,h*.08,h*.124);
        c.strokeStyle=j%2?'#8aff88':white;c.lineWidth=h*.025;c.strokeRect(-h*.04,-h*.062,h*.08,h*.124);
        c.restore();
      }
      c.restore();
    }
    // Integrate the distance actually covered between display frames. Each
    // full stride moves the hips 378 design pixels on a 224-pixel athlete.
    // Pan and zoom must not advance the legs of a stationary receiver.
    const feet=new Array(14);
    let lastPaint,from,interval=50;
    const tween=(p,q,f)=>q?p.map((n,i)=>mix(q[i],n,f)):p;
    function motion(i,off,p,old,dt,go){
      const index=i+(off?0:7);
      let a=feet[index];
      if(!go||!a||!old){
        if(!a||a.live!==go||!old&&go)a=feet[index]={live:go,phase:(i*1.31+(off?0:3.2))%8,
          left:!off,dx:0,pace:0,coast:0,x:p[0],y:p[1]};
        return a;
      }
      if(dt<=0)return a;
      const dx=p[0]-a.x,dy=p[1]-a.y;
      a.x=p[0];a.y=p[1];
      // A cut toward the camera should not flip left and right on every
      // packet. Turn once the new horizontal direction is established.
      const rate=1-Math.exp(-dt/.043);
      a.dx=mix(a.dx,dx/dt,rate);
      if(Math.abs(a.dx)>1.1)a.left=a.dx<0;
      const speed=Math.hypot(dx,dy)/dt;
      const travel=Math.hypot(dx*k,dy*v)/unit;
      const cycles=Math.min(2.85,travel/(dt*1.6875));
      if(speed>.7)a.coast=.073;
      else a.coast=Math.max(0,a.coast-dt);
      const drive=Math.min(1,speed/6);
      const target=mix(cycles,1.32+.33*drive,.42*drive);
      a.pace=mix(a.pace,target,rate);
      if(a.coast>0)a.phase=(a.phase+8*dt*(.62*target+.38*a.pace))%8;
      return a;
    }
    function paint(now,draft,aim,huddle=false){
      const g=frame;if(!g||!canvas.clientWidth)return;
      const ratio=canvas.clientWidth/canvas.clientHeight;
      W=Math.round(bound(canvas.clientWidth*1.5,760,1650));H=Math.round(W/ratio);
      if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H;c.imageSmoothingEnabled=false}
      const atk=g.attack===g.side,pre=g.stage==='huddle',live=g.stage==='live';
      const dt=lastPaint==null?1/60:bound((now-lastPaint)/1000,0,.08);lastPaint=now;
      const f=prev?bound((now-stamp)/interval,0,1):1;
      const smooth=(p,q)=>tween(p,q,f);
      const o=pre?g.o:g.o.map((p,i)=>smooth(p,prev?.o[i])),d=g.d.map((p,i)=>smooth(p,prev?.d[i]));
      const ball=g.ball&&smooth(g.ball,prev?.ball);
      const tee=g.stage==='kickoff',flying=g.stage==='flight',place=g.stage==='try'||pre&&atk&&(g.meter!=null||g.ready==='kick');
      if(place||(flying||g.stage==='whistle')&&['pat','kick'].includes(g.boot)){
        placeKick(g,f,now);climate.overlay(c,scene(g,now,true));return;
      }
      const punt=flying&&g.boot==='punt',onside=flying&&g.boot==='onside';
      const {time:bootTime,travel}=flying?kickTiming(g,f):{time:0,travel:0};
      // On kick coverage, lower the foot into the first running stride.
      const swingTime=punt?bootTime:bootTime+Math.max(0,bootTime-.455)*.6;
      // A backward toss can leave a WR as the legal passer. His range,
      // camera, release and outlet labels follow the same server snapshot.
      const passer=g.trick?.passer??0;
      const focus=ball||o[g.runner],passing=!ball&&(g.trick?g.trick.phase==='throw'||pre:!g.runner&&!g.scramble);
      const wide=SevensVenues.wide();
      const range=wide?bound(51+(ratio-1)*11,49,75):bound(45+(ratio-1)*9,43,65);
      // Keep the controlled player and the ball visible on downfield routes.
      const tracked=!atk&&(pre||live)&&g.selected!=null?d[g.selected]:
        live&&g.party?.slot!=null?(atk?o:d)[g.party.slot]:live&&atk&&g.lockSlot!=null?o[g.lockSlot]:null;
      const spread=tracked?Math.abs(tracked[0]-focus[0])+14:0;
      const width=Math.max(spread,tee||flying&&g.returning?86:punt?76:flying?Math.max(44,128-g.x):
        aim?Math.max(range,g.reach+14):pre||passing?range:range*(wide?.94:.89));
      const lead=focus[0]-width*(passing?.18:.29);
      const target=bound(tee||flying&&g.returning?-9:punt?g.origin[0]-10:flying?115-width:
        pre?g.x-11:tracked?bound(lead,tracked[0]+6-width,tracked[0]-6):lead,punt?-14:-11,(flying?115:111)-width);
      const reset=pre||tee||flying||pan===undefined;
      // The same following distance on a 30 Hz phone and a 120 Hz monitor.
      pan=reset?target:mix(pan,target,1-Math.exp(-dt/.078));
      scale=reset?width:mix(scale,width,1-Math.exp(-dt/.11));
      left=pan;k=W/scale;
      top=bottom=Math.round(H*(ratio<1?.071:.063));
      skylineH=Math.round(H*(ratio<1?.126:.115));
      offset=skylineH+top;v=(H-offset-bottom)/50;
      X=x=>(x-left)*k;Y=y=>y*v+offset;
      // Fit a little more turf between bodies in the pocket. Field
      // coordinates for aim, receiver selection and routes still use X/Y.
      unit=wide?bound(Math.min(W/11.4,H/9.8),34,106):bound(Math.min(W/9.3,H/7.95),36,112);
      const badge=bound(unit*.37,18,26);
      if(shake>0)shake-=dt*60;
      c.save();c.translate(0,shake>0?Math.sin(shake*2)*3:0);
      turf(g,now);
      const fxTime=reduceMotion?0:now;
      if(g.storm)presentation?.sky(c,W,H,fxTime,reduceMotion);
      if(huddle&&pre){
        gathered(g,now);climate.overlay(c,scene(g,now));
        if(g.storm)presentation?.rain(c,W,H,fxTime,reduceMotion);
        c.restore();return;
      }
      if(tee){
        const goal=g.onside?[54,10+g.lane*15]:[4,9+g.lane*16];
        path([[65,25],goal],'#ffe762',4,[8,10],true);
        ellipse(X(goal[0]),Y(goal[1]),k*3,v*3,'#ffea6c77');
      }
      if(atk&&pre&&!place&&!g.party?.watch){
        if(g.play>=6){
          const start=g.play===6?o[g.bench===2?3:2]:o[0];
          const run=[start,[g.x+1,g.play===6?34:23],[Math.min(108,g.x+14),g.play===6?34:23]];
          path(run,'#132644a8',9);path(run,'#ffda3d',5,[],true);
        }
        g.routes.forEach((route,i)=>{
          if(i+1===g.bench)return;
          const drawn=draft?.slot===i+1&&draft.points.length;
          if(!route.length&&!drawn)return;
          const pt=[o[i+1],...(drawn?draft.points.map(([x,y])=>[g.x+x,y]):route)];
          path(pt,'#08173493',8);path(pt,colors[i],4,[],true);
        });
      }
      if(!atk&&pre&&!place&&!g.party?.watch){
        if(g.plan)SevensCoverage.field(g,o,d,{path,ellipse,X,Y,k,v});
      }
      if(live&&!atk&&g.zonePairs)SevensCoverage.training(g,o,d,path);
      const ringAt=(x,y,color)=>{ellipse(x,y,unit*.48,unit*.17,ink,6);ellipse(x,y,unit*.48,unit*.17,color,3)};
      const ring=(p,color)=>ringAt(X(p[0]),Y(p[1]),color);
      const contact=g.contact||{};
      const delivery=g.qbMove;
      const qbMotion=live&&delivery?.length>0&&delivery.age<delivery.length&&
        (delivery.phase==='pump'||delivery.style>0)&&!reduceMotion?
        {...delivery,progress:bound((delivery.age+(g.paused?0:bound((now-stamp)/1000,0,.05)))/delivery.length,0,1)}:null;
      const pile=contact.pile;
      if(g.land){
        ring(g.land,contact.free==='fumble'?'#ff774a':'#ffce26');
        if(live&&contact.eta!=null){
          // A shrinking ring closes at the jump window for both teams.
          const time=contact.eta,span=bound(time-.23,0,1);
          ellipse(X(g.land[0]),Y(g.land[1]),unit*(.51+span),unit*(.19+.36*span),
            time>.05&&time<.43?'#59fff5':'#ffffff8c',3);
        }
      }
      if(atk&&contact.pitch!=null){
        path([o[g.runner],o[contact.pitch]],'#9df8ff9a',3,[4,7]);
        ring(o[contact.pitch],'#9df8ff');
      }
      if(aim){
        const [ax,ay]=aim,bin=o[passer],len=Math.hypot(ax-bin[0],ay-bin[1]);
        const reach=g.reach;
        const color=len>reach?'#ff785c':'#ffec65';
        path([bin,aim],color,3,[6,8]);ring(aim,color);
        text('+',X(ax),Y(ay)-1,unit*.58,color,true);
        text(Math.round(len)+' YD'+(len>reach?' • SHORT':''),X(ax),Y(ay)-unit*.52,unit*.39,white,true);
      }
      const powers=g.fx||[];
      if(g.portal)for(const [a,b] of g.portal.slice(1)){
        const px=X(a),py=Y(b)-unit*.47;
        ellipse(px,py,unit*.45,unit*.78,'#09021cdd');
        for(let j=0;j<3;j++){
          c.beginPath();c.strokeStyle=['#ff35bf','#62faff',white][j];c.lineWidth=unit*.066;
          const phase=now/140+j*2.1;
          c.ellipse(px,py,unit*.49,unit*.8,0,phase,phase+1.95);c.stroke();
        }
      }
      const fakeKick=g.trick?.id===4&&g.trick.phase==='exchange';
      const pairs=g.pairFx||[],duel=g.duel;
      const thunder=pairs.find(fx=>fx.id==='thunder');
      const selected=g.party?g.party.slot:atk?(g.lockSlot??(live&&ball?g.target:g.runner)):g.selected;
      const fpsLabels=[];
      const objects=[...o.map((p,i)=>({p,i,off:true})),...d.map((p,i)=>({p,i,off:false}))].sort((a,b)=>a.p[1]-b.p[1]);
      for(const {p,i,off} of objects){
        if(off&&g.bench===i)continue;
        if(g.drill==='duel'&&i!==1&&(!off||i!==0))continue;
        const kickingSlot=i===0&&(tee||flying)&&(punt?off:!off);
        const pretend=fakeKick&&off&&i===2;
        const kicker=pretend||kickingSlot&&(punt||bootTime<.65);
        let x=X(p[0]),y=Y(p[1]);
        if(kickingSlot){
          // Hold the support foot at the tee while coverage gets downfield.
          // The kicker joins its server position gradually after the swing.
          const runout=punt?0:bound((bootTime-.56)/(onside?.44:.56),0,1);
          const q=runout*runout*(3-2*runout);
          x=mix(punt?X(g.origin[0]):X(65)+unit*83/224,x,q);
          y=mix(Y(25),y,q);
        }
        const active=off===atk&&selected===i;
        const teamId=off?g.attack:1-g.attack;
        const kit=kits[teamId][i],held=off&&i===g.runner&&!ball&&!tee&&!place&&!g.boot;
        const old=(off?prev?.o:prev?.d)?.[i];
        const stride=motion(i,off,p,old,dt,!!(live||flying&&g.returning||pre&&!off));
        const moving=stride.coast>0;
        const catchBall=live&&ball&&Math.hypot(ball[0]-p[0],ball[1]-p[1])<3;
        const effort=!off&&g.moves?.[i];
        const reception=held&&g.catching;
        const diving=off&&duel?.dive?.[0]===i&&duel.dive[1]<.53;
        const db=!off&&duel?.db?.find(row=>row[0]===i&&row[2]<.53);
        const challenged=duel?.collision&&duel.age<.38&&i===(off?duel.slot:duel.defender);
        const pose=kicker?(punt?'punt':'kick'):pre&&!off&&moving?'run':pre&&i<4&&illustrated?.key(kit)?'ready':effort?({speed:'run',bull:'block'}[effort[0]]||effort[0]):catchBall||reception&&g.catch!=='Catch & run'?'catch':i>=4&&(!live||!moving)?'block':held&&passing&&i===passer&&live&&aim?'pass':moving?'run':'idle';
        const seal=!off&&g.seal?.[0]===i;
        const inPile=pile&&(off?i===pile[0]:i===pile[1]||pile.includes(i,3));
        const tackle=!off&&!pile&&contact.tackles?.find(([slot])=>slot===i);
        const technique=tackle&&tackle[2]<({wrap:.56,hitstick:.31,ankle:.37,strip:.40})[tackle[1]]?tackle[1]:'';
        const dive=technique==='ankle'||diving||seal||reception&&g.catch==='Diving'||!off&&g.dive===i||held&&g.stage==='whistle'&&/Tackled|Sack/.test(g.note);
        ellipse(x,y,unit*.4,unit*.13,'#042a37ac');
        if(active)ringAt(x,y,'#63ffed');
        if(effort)ring(p,effort[2]?'#ffdc54':'#ff7373');
        if(off&&g.effects?.includes('High Point')&&i===g.target)ring(p,'#ffbd45');
        if(g.burst?.some(([s,j])=>s===teamId&&j===i)){
          const dx=old?X(old[0])-x:0,dy=old?Y(old[1])-y:0;
          c.save();c.translate(x,y-unit*.36);c.rotate(dx||dy?Math.atan2(dy,dx):off?Math.PI:0);
          for(let j=0;j<3;j++){
            const len=unit*(.4+.16*((Math.floor(now/55)+j)%3));
            r(unit*.27,(j-1)*unit*.13,len,3,j===1?'#fffacf':off?'#65f8ff':'#ffab62');
          }
          c.restore();
        }
        if(held&&g.evade)for(let j=0;j<5;j++)r(x-j*7-10,y-j*3,7,2,'#ffef8d');
        const size=pre&&i>=4?Math.min(unit,5.9*v):unit;
        // Stacked helmets cover the next pair of feet on a shallow field.
        // Keep the X by the outside heel in those crowded blocking lanes.
        const tight=i>=4&&!g.returning&&5*v<1.27*size;
        const shift=tight?.5*size:i>=4&&!g.returning?.13*size:0;
        mark(markers[teamId][i],x+(off?-shift:shift),y-(tight?size*.17:0),size,now);
        const frameNo=pretend?g.t*1.35:kicker?swingTime:pose==='run'?stride.phase:effort?Math.min(7.5,effort[1]*15):now/181+i*1.32;
        const facingLeft=kicker?!off:diving?duel.dive[2]<-.12:db?g.land?.[0]<p[0]:
          moving?stride.left&&!(off&&i===passer&&passing):!off;
        if(held&&g.phantom){
          c.save();
          for(let n=3;n>0;n--){
            c.globalAlpha=(4-n)*.18;
            drawPlayer(c,kit,x+(facingLeft?1:-1)*n*size*.39,y,size,frameNo-n,'run',true,facingLeft);
          }
          c.restore();
        }
        const effect=powers.find(([s,j])=>s===teamId&&j===i);
        const power=effect&&L.playbook.signatures[effect[2]];
        const jumped=contact.jumps?.find(([s,slot])=>s===teamId&&slot===i);
        const move=held&&contact.action;
        const jumpTime=jumped?jumped[2]:0;
        const frameTime=bound((now-stamp)/1000,0,.05);
        const step=move?bound((move[1]+frameTime)/.59,0,1):0;
        const storm=off&&!i&&g.storm,cyclone=g.tornado?.[0]===teamId&&g.tornado[1]===i;
        const flight=live&&held&&g.scramble&&storm?.mode===2&&storm.age<1?
          Math.sin(Math.PI*bound(storm.age+frameTime,0,1)):0;
        const lift=flight?flight*1.28:seal ? .39*Math.sin(Math.PI*g.seal[3]) : jumped?Math.sin(Math.PI*bound((jumpTime+frameTime)/.54,0,1))*.54:
          move?.[0]==='hurdle'?Math.sin(Math.PI*step)*.60:0;
        const lob=off&&i===thunder?.b&&!dive;
        const soar=lob&&ball?bound(1-(contact.eta??1)/.31,0,1):lob&&g.catchFx?bound(1-g.catchFx.age/.36,0,1):0;
        const leap=Math.max(size*lift,size*.61*Math.sin(soar*Math.PI*.5),power?.fx==='leap'&&g.ball?size*.68*ball[2]:
          reception&&g.catch==='High point'&&!jumped?size*.41:reception&&g.catch==='Toe tap'?size*.12:0);
        if(effort?.[0]==='speed'||effort?.[0]==='bull'){
          const bull=effort[0]==='bull';
          for(let j=0;j<3;j++)r(x+size*(.28+j*.07),y-size*(.28+j*.12),size*(bull?.12:.4),bull?5:2,bull?'#ffd473':'#76ffff');
        }
        if(power)magic(c,power,x,y,size,fxTime,off?1:-1);
        if(cyclone)presentation?.cyclone(c,x,y,size,fxTime,false);
        if(seal)presentation?.lock(c,x,y,g.seal[3]===1?size*1.18:size,g.seal[3],fxTime);
        if(markers[teamId][i]===3&&kit.gear.aura)
          accessories?.aura(c,kit.gear.aura,x,y,size,reduceMotion?0:now);
        if(power&&['wraith','ghost'].includes(power.fx)){
          c.save();c.globalAlpha=.33;
          drawPlayer(c,kit,x+(facingLeft?1:-1)*size*.52,y,size,frameNo-1,pose,held,facingLeft);
          c.globalAlpha=.78;
        }
        const awake=storm||power&&['portal','green'].includes(power.fx);
        const suit=awake?{...kit,awake:true,...(power?.fx==='portal'?{kit:'#090515',pants:'#0a0411',band:'#fd42ac'}:{})}:kit;
        const juke=power?.fx==='cut'&&held;
        const release=off&&live&&ball&&!g.returning&&(!contact.free?i===passer:contact.free==='pitch'&&i===g.runner)&&g.t-(g.ballStart||0)<.28;
        if(juke&&!reduceMotion){
          c.save();
          for(let k=3;k>0;k--){
            c.globalAlpha=.17*(4-k);
            drawPlayer(c,kit,x-k*size*.29,y+size*.24*Math.sin(g.t*16-k),size,frameNo-k,'juke',true);
          }
          c.restore();
        }
        if(off&&g.bench!=null&&live){
          r(x-size*.24,y+size*.08,size*.48,3,'#ff99d5');
          if(!reduceMotion)r(x-size*.28,y-size*((now/820+i*.41)%1),3,5,'#ffd1ef');
        }
        const frozen=g.bound?.[teamId]===i;
        // On tall screens line up the front shoulder of a lineman at
        // the line of scrimmage, so opposing helmets aren't superimposed.
        const setBack=pre&&i>=4?bound(size*.38-k,0,size*.16)*(off?-1:1):0;
        const spin=move?.[0]==='cutspin',arm=move?.[0]==='stiff';
        const inContact=contact.hit?.[4]?.includes(i);
        const jam=inContact&&contact.hit[1]<.19&&['jam','release'].includes(contact.hit[0]);
        const shed=inContact&&!off&&contact.hit[0]==='broken';
        const raised=storm&&held&&!frozen&&!release&&(pre||flight>0||storm.mode===1&&storm.age<.46);
        const fakeSlide=move?.[0]==='slide';
        const action=inPile?(off?'juke':'block'):technique==='strip'?'swim':technique?'block':
          raised?'celebrate':fakeSlide?'juke':fakeKick&&off&&i===0?'ready':
          db?(db[1]==='swat'?'block':'sky'):soar?'sky':spin?'spin':arm?'juke':move?.[0]==='hurdle'?'run':jumped?'sky':
          jam?(off?'swim':'block'):shed?'juke':null;
        if(move&&!reduceMotion){
          c.save();
          c.translate(x,y-leap);c.scale(facingLeft?-1:1,1);
          c.globalAlpha=Math.sin(Math.PI*step);
          if(spin){
            const a=step*Math.PI*2;
            for(let n=0;n<3;n++){
              c.beginPath();c.strokeStyle=['#affffc','#ffffff','#71cfef'][n];c.lineWidth=3;
              c.ellipse(0,-size*(.33+n*.12),size*.62,size*.16,0,a+2*n,a+2*n+1.53);
              c.stroke();
            }
          }else if(fakeSlide){
            for(let n=0;n<6;n++)r(-size*(.14+step*n*.17),-size*(.03+n%3*.024),size*.14,2,'#f9eac5');
          }else if(arm){
            for(let n=-1;n<=1;n++)r(size*(.21+step*.27),size*(-.62+.075*n),size*(.4-.12*Math.abs(n)),3,'#fffeca');
          }else{
            for(let n=-1;n<=1;n++)r(size*.13*n,-size*.08,3,size*(.42-.17*Math.abs(n)),'#c5faff');
          }
          c.restore();
        }
        if(shed&&!reduceMotion){
          const stumble=Math.sin(Math.PI*bound((contact.hit[1]+frameTime)/.49,0,1));
          c.save();c.translate(x,y);c.rotate(stumble*.54);c.translate(-x,-y);
        }
        // Attach effects to the player before drawing their real jersey.
        // Local transforms never move the hit box, reticle or player tag.
        const links=off&&pairs.length&&connections?pairs.filter(p=>p.side===teamId&&(p.a===i||p.b===i)):null;
        const posed=(fakeSlide||challenged||duel?.rip&&off&&i===duel.slot&&ball)&&!reduceMotion;
        if(links?.length||posed){
          c.save();
          if(links)for(const p of links)c.globalAlpha*=connections.linkFX(c,{...p,slot:i},suit,x,y-leap,size,frameNo,pose,held,facingLeft,drawPlayer,reduceMotion);
          if(posed){
            const bend=fakeSlide?Math.sin(step*Math.PI):0;
            const bump=challenged?Math.sin(duel.age/.38*Math.PI):0;
            const rip=duel?.rip&&off&&ball&&i===duel.slot;
            c.translate(x,y-leap);
            c.rotate((facingLeft?-1:1)*(-.46*bend+(off?-.28:.32)*bump+(rip?.14:0)));
            c.scale(1,1-.28*bend-.12*bump);c.translate(-x,-y+leap);
          }
        }
        const fx=g.catchFx;
        const special=held&&!reduceMotion&&!frozen&&fx?.side===teamId&&fx.slot===i&&
          spectacular(c,suit,x+setBack,y,size,facingLeft,fx,fx.age+Math.max(0,(now-stamp)/1000),leap);
        if(!special&&flight>.05)presentation?.flight(c,x+setBack,y-leap,size,fxTime,facingLeft?-1:1,flight);
        // Only the actual passer switches rigs, including a WR on a trick play.
        // Anchor the lower body to the field while the throwing arm rotates.
        const armMotion=qbMotion&&off&&i===passer&&!frozen;
        const driving=(technique==='hitstick'||inPile)&&!reduceMotion;
        if(driving){
          const dir=facingLeft?-1:1,beat=inPile?Math.sin(pile[2]*38):Math.sin(Math.PI*tackle[2]/.31);
          c.save();c.translate(x,y);c.rotate(dir*(inPile?.13+.05*beat:.33*beat));c.translate(-x,-y);
          for(let j=0;j<3;j++)r(x-dir*(.31+j*.07)*size,y-(.17+j*.09)*size,-dir*size*(.13+.1*beat),2,inPile?'#fff4b3':'#ff9553');
        }
        if(armMotion)drawPlayer(c,{...suit,qbMotion},x,y,size,qbMotion.progress,'deliver',held,false);
        else if(!special)drawPlayer(c,suit,x+setBack,y-leap,size,frozen?0:release?(g.t-g.ballStart)*26:spin?7*step:frameNo,
          frozen?'idle':release?'release':action||(juke?'juke':leap?'catch':pose),seal?g.seal[3]>=1:held,facingLeft,dive);
        if(driving)c.restore();
        if(links?.length||posed)c.restore();
        if(cyclone)presentation?.cyclone(c,x,y-leap,size,fxTime,true);
        if(!off&&g.storm?.mode===1&&live&&g.storm.slot===i)
          presentation?.strike(c,x,y,size,fxTime,g.storm.age,reduceMotion);
        if(shed&&!reduceMotion)c.restore();
        if(frozen)prison(x,y,size,g.t);
        if(power&&['wraith','ghost'].includes(power.fx))c.restore();
        if(off&&g.cage===i){
          for(let j=-2;j<=2;j++)r(x+j*size*.24,y-size,size*.056,size,'#d6efffcc');
          for(const iy of [y-size,y-size*.93,y])r(x-size*.55,iy,size*1.12,size*.055,'#ffa719');
        }
        const rate=g.fps?.find(([s,j])=>s===teamId&&j===i);
        const chipH=rate?Math.max(23,unit*.39):0;
        if(rate&&x>=0&&x<=W)fpsLabels.push({x,y:Math.max(chipH,y-leap-unit*1.18),fps:rate[2]});
        if(atk&&off&&!g.party?.watch&&(pre?i>0&&i<=(g.form===5?6:3):g.eligible?.includes(i))&&passing&&(!pre||g.play<6)){
          const calling=g.party?.calls?.includes(i);
          const tag=calling?'PASS '+i:pre?i+'  '+(L.cards[sides[g.attack].cards[i]]?.name||'').slice(0,11):String(i);
          const side=pre&&g.form!==3&&x>unit*1.5;
          const w=calling?badge*3.5:pre?Math.min(tag.length*badge*.46+14,side?x-unit*.4-5:W/4):badge*1.33;
          const ty=side?y-unit*.49:Math.max(14,y-unit-badge*.64-chipH);
          const tx=side?x-w/2-unit*.39:bound(x,w/2+3,W-w/2-3);
          r(tx-w/2,ty-badge*.55,w,badge*1.1,calling?'#fff26a':i===0?'#81f4c8':colors[i-1]);text(tag.slice(0,Math.max(1,Math.floor((w-4)/(badge*.41)))),tx,ty,badge,ink);
        }else if(active){
          const tag=L.cards[sides[g.side].cards[i]]?.name||'YOU';
          text(tag.slice(0,12),bound(x,44,W-44),Math.max(13,y-leap-unit*(raised?1.58:1.20)-chipH),badge,'#b3fff6',true);
        }
      }
      // In a mirror match, both Edens can line up directly opposite each
      // other. Draw their counters above the players and separate the labels.
      if(fpsLabels.length)presentation?.counters(c,fpsLabels,Math.max(68,unit),W);
      if(tee||flying){
        const [sx,sy]=g.origin||[65,25],[ex,ey]=g.land||[sx,sy];
        const drop=bound(bootTime/strike,0,1);
        const hitX=X(sx)+(punt?unit*113/224:0),hitY=Y(sy)-unit*(punt?55:21)/224;
        const startX=punt?X(sx)+unit*(20+93*drop)/224:hitX;
        const startY=punt?Y(sy)-unit*(109-54*drop*drop)/224:hitY;
        const arc=onside?Math.abs(Math.sin(travel*3*Math.PI))*.34:4*travel*(1-travel)*2.16;
        const x=mix(startX,X(ex),travel),y=mix(startY,Y(ey)-unit*.25,travel)-unit*arc;
        const size=Math.max(.68,unit/108)*(1+Math.min(1,travel*4)*.58);
        ellipse(x,mix(Y(sy),Y(ey),travel),unit*.12,unit*.039,'#0b304080');
        c.save();c.translate(x,Math.max(12,y));
        c.rotate((punt?.27:-1.34)+(punt?1:-1)*(onside?12:25)*travel);
        c.scale(size,size);spiral(c,-.28+travel*6,false);c.restore();
        strikeEffect(hitX,hitY,unit,bootTime,punt?1:-1);
      }else if(ball){
        const [x,y,z]=ball;
        ellipse(X(x),Y(y),11,4,'#0b304080');
        c.save();
        const arc=[.64,.18,1.44][contact.arc]??.64;
        const rise=contact.free==='pitch'?.59+.17*z:contact.free==='fumble'?.10+.41*z:.62+arc*z;
        // Blend the ball from the delivery hand into the authoritative arc.
        const hand=qbMotion?.phase==='release'?Math.max(0,1-qbMotion.progress*2):0;
        const height=hand?[-.02,-.20,.40,.02][qbMotion.style]:0;
        c.translate(X(x)+unit*.21*hand,Math.max(12,Y(y)-unit*(rise+height*hand)));
        if(contact.free==='fumble'){
          c.rotate(now/104);c.scale(unit/24,unit/24);football(c,0,0);
        }else{
          const [sx,sy]=g.origin,[ex,ey]=g.land;
          const angle=Math.atan2((ey-sy)*v,(ex-sx)*k);
          c.rotate(angle+Math.sin(now*.019)*.04);
          const sc=bound(unit/35,1.08,2);
          c.scale(sc,sc);
          const spell=powers.find(([s,i])=>s===g.attack&&i===0);
          if((thunder||g.storm?.mode===0)&&!contact.free)presentation?.trail(c,fxTime);
          else if(spell&&L.playbook.signatures[spell[2]]?.fx!=='hammer')tracer(c,L.playbook.signatures[spell[2]],fxTime);
          spiral(c,now*.028,g.effects.includes('Cannon'));
        }
        c.restore();
      }
      if(contact.hit){
        const [kind,age,px,py]=contact.hit;
        const label={secure:'SECURED',fumble:'FUMBLE!',pitch:'PITCH',broken:'BROKEN TACKLE',jam:'JAM',release:'RELEASE',chip:'CHIP BLOCK'}[kind];
        const tone=kind==='fumble'?'#ffae74':kind==='broken'?'#ffdc59':'#cdffff';
        const rad=unit*(.29+age);
        c.save();c.globalAlpha=bound((.5-age)*5,0,1);
        if(!reduceMotion)for(let j=0;j<8;j++){
          const a=2*Math.PI*j/8;
          r(X(px)+Math.cos(a)*rad,Y(py)+Math.sin(a)*rad-unit*.44,4,5,tone);
        }
        text(label,bound(X(px),88,W-88),bound(Y(py)-unit*(1.62+age),15,H-20),badge*.86,tone,true);
        c.restore();
      }
      climate.overlay(c,scene(g,now));
      if(g.storm)presentation?.rain(c,W,H,fxTime,reduceMotion);
      if(!g.celebrate)connections?.duel(c,g,X,Y,unit,badge,W,H,text,reduceMotion);
      if(g.stage==='whistle'&&g.beat?.type==='drop'&&!g.celebrate){
        const {side,slot,age}=g.beat;
        personas?.celebrate(c,kits[side][slot],'DROP',W*.5,H*.8,Math.min(H*.39,W*.28),age+(now-stamp)/1000,drawPlayer);
      }
      if(g.highlight||g.celebrate){
        const elapsed=g.t+(now-stamp)/1000;
        for(let j=0;j<(reduceMotion?0:g.highlight?110:36);j++){
          const pos=H*((elapsed*(.45+(j%4)*.12)+j*1.47)%1.23);
          const xx=(((j*137)%173)/173)*W+Math.sin(elapsed*5+j)*17;
          r(xx,pos,5,11,colors[j%3]);
        }
        const [side,index,kind]=g.celebrate||[g.attack,g.runner,'TD'];
        const jersey=kits[side][index],big=Math.min(H*.39,W*.28);
        const player=L.cards[sides[side].cards[index]];
        const move=[...player.name].reduce((sum,ch)=>sum+ch.charCodeAt(0),0)%3;
        const pose=kind!=='SACK'&&illustrated?.key(jersey)?'celebrate':kind==='SACK'?['block','swim','spin'][move]:['catch','run','catch'][move];
        const beat=reduceMotion?0:elapsed*6;
        const lift=move===1?0:Math.abs(Math.sin(beat))*H*.058;
        const slide=move===0?0:Math.sin(beat)*big*.25;
        const choice=sides[side].identity?.moves?.[kind];
        if(choice&&choice!=='classic'&&typeof SevensIdentity!=='undefined'){
          SevensIdentity.celebrate(c,jersey,choice,kind,W*.5,H*.8,big,elapsed,reduceMotion);
        }else if(kind==='TD'&&jersey.gear.dance)celebration(c,jersey,W*.5,H*.8,big,reduceMotion?220:elapsed*1000);
        else{
          const hero=g.storm&&side===g.attack&&index===0?{...jersey,awake:true}:jersey;
          if(!personas?.celebrate(c,hero,kind,W*.5,H*.8,big,elapsed,drawPlayer,g.beat?.clutch))
            drawPlayer(c,jersey,W*.5+slide,H*.8-lift,big,beat,pose,kind!=='SACK',move===2&&slide>0);
        }
        text(g.highlight||kind+' • '+player.name,W*.5,H*.88,badge*1.26,white,true);
      }
      c.restore();
    }
    return {paint,update(g){
      updateMarkers(g);
      if(!reduceMotion&&g.stage==='whistle'&&frame?.stage==='live')shake=7;
      from=prev;
      prev=frame&&frame.stage===g.stage&&frame.attack===g.attack&&['huddle','live','flight'].includes(g.stage)?frame:null;
      if(!prev||g.t<prev.t||g.t-prev.t>.24){feet.fill(null);prev=null}
      frame=g;
    },stamp(t){
      // Relay packets may be farther apart than WebSocket snapshots.
      // An early packet begins at the last interpolation evaluated at
      // its arrival, independent of when the display happened to refresh.
      if(prev&&stamp!=null){
        const gap=t-stamp;
        if(from&&gap<interval){
          const f=bound(gap/interval,0,1);
          const origin=(points,old)=>points.map((p,i)=>tween(p,old[i],f));
          prev={o:origin(prev.o,from.o),d:origin(prev.d,from.d),
            t:mix(from.t,prev.t,f),phase:mix(from.phase,prev.phase,f),
            ball:prev.ball&&tween(prev.ball,from.ball,f)};
        }
        if(gap>12&&gap<180)interval=mix(interval,bound(gap,43,98),.22);
      }else interval=50;
      stamp=t;
    },point(e){
      const b=canvas.getBoundingClientRect();
      return [bound((e.clientX-b.left)*W/b.width/k+left,-9,108),bound(((e.clientY-b.top)*H/b.height-offset)/v,.4,49.6)];
    }};
  }
  return {field,banner,celebration,portrait,standardPortrait,modelStage,swatch,edition,badge,uniform,colors,picture,skyline,drawPlayer,football,rune};
})();
