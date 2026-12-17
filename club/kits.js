'use strict';
// Shared sprint rig. A stride spans eight animation units. The two legs
// are half a cycle apart, so either plant produces the same compression.
const SevensStride=(()=>{
  // Leave extra room behind the runner for trailing capes.
  const count=40,rad=Math.PI/180,origin=140;
  // Keep the sole planted through loading, then roll around the forward
  // stud. The pitch advances one stride (378 units on a 224-unit runner).
  function plant(t){
    const u=Math.max(0,(t-.10)/.15),a=48*u*u,rot=a*rad;
    return [28-378*t+24*(1-Math.cos(rot))+11*Math.sin(rot),
      -11*Math.cos(rot)-24*Math.sin(rot),a];
  }
  // Recover the heel, fold through, lift the knee, then extend for landing.
  // Interpolate the ankle path, not the character art. Ghost samples at
  // both ends follow the planted foot so the loop has continuous motion.
  const path=[
    [.2499,...plant(.2499)],[.25,...plant(.25)],
    [.32,-69,-46,64],[.40,-71,-75,79],[.48,-50,-86,86],
    [.56,-31,-72,79],[.65,-3,-54,61],[.75,24,-48,33],
    [.822,46,-45,9],[.89,51,-34,-7],[.955,43,-20,-6],
    [1,...plant(0)],[1.0001,...plant(.0001)]
  ];
  function ankle(t){
    if(t<=.25)return plant(t);
    const j=path.findIndex(k=>k[0]>t),[a,b,c,d]=path.slice(j-2,j+2);
    const span=c[0]-b[0],u=(t-b[0])/span;
    return [1,2,3].map(i=>{
      const db=j===2?(b[i]-a[i])*span/(b[0]-a[0]):(c[i]-a[i])*span/(c[0]-a[0]);
      const dc=j===path.length-2?(d[i]-c[i])*span/(d[0]-c[0]):(d[i]-b[i])*span/(d[0]-b[0]);
      return b[i]+u*(db+u*((3-2*u)*(c[i]-b[i])+(u-2)*db+(u-1)*dc));
    });
  }
  function step(t,stride){
    const phase=t*Math.PI*2,load=Math.cos(2*(phase-.66));
    const hip=-100+6.5*load;
    let [x,y,toe]=ankle(t);
    // Extra knee lift exists only during recovery. The stud plant and
    // cadence remain shared across all builds and running styles.
    const lift=t<.25?0:Math.sin((t-.25)*Math.PI/.75)**2;
    if(stride==='high')y-=23*lift;
    if(stride==='dash')x-=9*lift;
    if(stride==='power')y+=11*lift;
    // Solve the forward-facing knee once. Both painted bones stay rigid
    // during the short support phase and throughout the airborne arc.
    const upper=49,lower=46,d=Math.hypot(x,y-hip);
    const bend=Math.acos(Math.min(1,(d*d+upper*upper-lower*lower)/(2*upper*d)));
    const a=Math.atan2(x,y-hip)+bend;
    const kx=upper*Math.sin(a),ky=upper*Math.cos(a)+hip;
    const b=Math.atan2(x-kx,y-ky);
    const pitch=stride==='high'?-10:stride==='dash'?9:stride==='power'?5:0;
    const swing=Math.cos(phase+.95)*(stride==='high'?1.14:stride==='power'?.68:1);
    // The shoulders rotate against the hips. Damp the head at impact
    // so the gaze holds steady while the legs load and spring back.
    return {hip,phase,swing,lean:17+pitch+2.8*load,neck:1.9*load+pitch*.8,nod:6+pitch*.6+2*Math.sin(2*phase),
      x,y,toe,kx,ky,thigh:a/rad,shin:b/rad};
  }
  const strides=Object.fromEntries(['team','dash','power','high'].map(k=>[k,Array.from({length:count},(_,i)=>step(i/count,k))]));
  // Reuse evicted buffers. The field pool holds one full stride for each
  // player plus possession changes. The larger viewer uses a separate pool.
  const runs=new Map(),portraits=new Map();
  function draw(c,t,h,key,paint,stride='team'){
    const phases=strides[stride]||strides.team;
    const f=(Math.round(t*count/8)%count+count)%count;
    // Viewer canvases draw in scaled design units. Keep their details
    // sharp without allocating a high-resolution pool for the whole field.
    const large=h>112||h>72&&Math.abs(c.getTransform?.().a)>1.2;
    const pool=large?portraits:runs,size=large?256:128;
    const id=key+'#'+stride+'#'+f;
    let frame=pool.get(id);
    if(frame){
      pool.delete(id);pool.set(id,frame);
    }else{
      if(pool.size>=(large?64:16*count)){
        const first=pool.keys().next().value;
        frame=pool.get(first);pool.delete(first);
        frame.getContext('2d').clearRect(0,0,size,size);
      }else{
        frame=document.createElement('canvas');frame.width=frame.height=size;
      }
      const pen=frame.getContext('2d');
      pen.save();pen.scale(size/256,size/256);pen.translate(origin,244);
      const ready=paint(pen,phases[f],phases[(f+count/2)%count]);
      pen.restore();
      if(ready!==false)pool.set(id,frame);
    }
    const unit=h/224;
    c.drawImage(frame,-origin*unit,-244*unit,256*unit,256*unit);
  }
  // Separate the far arm and leg when they cross the nearer ones.
  function shade(c){
    c.save();c.globalCompositeOperation='source-atop';
    c.fillStyle='rgba(12,20,55,.20)';
    c.fillRect(-origin,-244,256,256);c.restore();
  }
  // Seconds, hip height, hip advance, thigh, shin, toe, torso, arms, head.
  // The support cleat stays rooted as weight rolls from the backswing to
  // the follow-through. The punter meets the falling ball above the turf.
  const kickKeys=[
    [0,    -101,-19, -9,-26, 3, 13, .05,13],
    [.07,  -100,-13,-18,-54,34, 16, .40,15],
    [.145,  -96, -7,-27,-99,86, 17, .93,17],
    [.21,  -103, -2,  7,-68,61, 11, .70,15],
    [.25,  -105,  2, 23,-26,11,  5, .34,12],
    [.30,  -103,  6, 38, 18,-6, -3,-.30,10],
    [.36,  -105, 10, 72, 55,-32,-9,-.76, 8],
    [.455, -105, 13,108, 96,-65,-7,-.93, 6],
    [.53,  -103, 12, 94, 81,-42,-3,-.68, 6],
    [.625, -100,  8, 62, 34, -9, 3,-.32, 3],
    [.765, -102,  5, 32,  8, -6, 6,-.13, 2],
    [.86,   -96,  6, 33, 13,  0, 6, .00, 1]
  ];
  const strike=kickKeys[5][0];
  function kickPose(time,punt){
    time=Math.max(0,Math.min(.86,time));
    const i=Math.max(1,kickKeys.findIndex(k=>k[0]>=time));
    const b=kickKeys[i-1],c=kickKeys[i],a=kickKeys[i-2]||b,d=kickKeys[i+1]||c;
    const span=c[0]-b[0],u=Math.max(0,Math.min(1,(time-b[0])/span));
    const [hip,shift,thigh,shin,toe,lean,swing,nod]=b.slice(1).map((v,k)=>{
      const j=k+1,db=(c[j]-a[j])*span/(c[0]-a[0]),dc=(d[j]-b[j])*span/(d[0]-b[0]);
      return v+u*(db+u*((3-2*u)*(c[j]-v)+(u-2)*db+(u-1)*dc));
    });
    const lift=punt?Math.exp(-(((time-strike)/.075)**2)):0;
    function bones(top,bottom,pitch){
      const kx=49*Math.sin(top*rad),ky=hip+49*Math.cos(top*rad);
      return {thigh:top,shin:bottom,toe:pitch,kx,ky,x:kx+46*Math.sin(bottom*rad),y:ky+46*Math.cos(bottom*rad)};
    }
    const near=bones(thigh+22*lift,shin+26*lift,toe-13*lift);
    // Solve the supporting knee for a constant ankle location with two
    // fixed segment lengths, in the same 224-unit rig as running.
    const x=3-shift,y=-11-hip,dist=Math.hypot(x,y);
    const theta=Math.atan2(x,y)+Math.acos(Math.min(1,(dist*dist+49*49-46*46)/(98*dist)));
    const far=bones(theta/rad,Math.atan2(x-49*Math.sin(theta),y-49*Math.cos(theta))/rad,0);
    Object.assign(near,{kick:true,hip,shift,lean,phase:time*6,nod,neck:(lean-17)*.99,swing});
    return [near,far];
  }
  const kicks=[false,true].map(punt=>Array.from({length:87},(_,i)=>kickPose(i*.01,punt)));
  // One reusable offscreen buffer clips the far-limb shade to the rig,
  // never the field. The extra width keeps the full toe extension visible.
  let kickFrame;
  function kick(c,t,h,pose,paint){
    const [near,far]=kicks[+(pose==='punt')][Math.max(0,Math.min(86,Math.round(t*100)))];
    if(!kickFrame){
      kickFrame=document.createElement('canvas');kickFrame.width=304;kickFrame.height=268;
    }
    const pen=kickFrame.getContext('2d');
    pen.clearRect(0,0,304,268);
    pen.save();pen.translate(148+near.shift,251);
    paint(pen,near,far);
    pen.restore();
    const unit=h/224;
    c.drawImage(kickFrame,-148*unit,-251*unit,304*unit,268*unit);
  }
  // Passing uses the same painted limbs and pivot coordinates as running.
  // A pump returns the ball to the chest without releasing it. The plant
  // stays anchored except for a jump or the back leg of a moving throw.
  function throwPose({style,phase,progress}){
    const t=Math.max(0,Math.min(1,progress)),fake=phase==='pump',through=phase==='release';
    const side=!fake&&style===1,jump=!fake&&style===2,roll=!fake&&style===3;
    const smooth=x=>x*x*(3-2*x);
    const load=fake?Math.sin(Math.PI*t):through?1-smooth(t):smooth(Math.min(1,t/.54));
    const whip=fake?Math.sin(Math.PI*t)**3*.64:through?1-smooth(t):smooth(Math.max(0,(t-.45)/.55));
    const follow=through?Math.sin(t*Math.PI):0;
    const air=jump?(through?Math.max(0,1-(t/.86)**2):Math.max(0,1-((1-t)/.84)**2)):0;
    const hip=-92+(side?10:0)*load+5*follow,shift=whip*9-4*load;
    const lean=8-11*load+(side?25:roll?-9:10)*whip+15*follow;
    function plantLeg(x,y,toe){
      const d=Math.hypot(x,y-hip);
      const a=Math.atan2(x,y-hip)+Math.acos(Math.min(1,(d*d+49*49-46*46)/(98*d)));
      const kx=49*Math.sin(a),ky=hip+49*Math.cos(a);
      return {x,y,toe,kx,ky,thigh:a/rad,shin:Math.atan2(x-kx,y-ky)/rad};
    }
    const near=plantLeg(-25-shift-18*air,-11-28*air-(roll?38:5)*whip,42*air+(roll?47:9)*whip);
    const far=plantLeg(22-shift+13*air,-11-47*air-14*(roll?load:0),18*air);
    // Shoulder and elbow have different windup and follow-through arcs.
    const upper=12+(side?39:71)*load-(side?126:jump?193:168)*whip-21*follow;
    const lower=-35-(side?10:83)*load+(side?43:jump?76:104)*whip+52*follow;
    Object.assign(near,{hip,shift,lean,phase:t*3,nod:lean*.18,neck:(lean-17)*.86,
      swing:.47*load-.62*whip,delivery:{upper,lower,held:!through,lift:air*60}});
    return [near,far];
  }
  let passFrame;
  function deliver(c,move,h,paint){
    const [near,far]=throwPose(move);
    if(!passFrame){
      passFrame=document.createElement('canvas');passFrame.width=304;passFrame.height=280;
    }
    const pen=passFrame.getContext('2d');
    pen.clearRect(0,0,304,280);
    pen.save();pen.translate(150+near.shift,259);
    paint(pen,near,far);
    pen.restore();
    const unit=h/224;
    c.drawImage(passFrame,-150*unit,-(259+near.delivery.lift)*unit,304*unit,280*unit);
  }
  // The existing arm tile bends at x=.25, y=.80. Overlap the two clipped
  // halves at the elbow and rotate them independently, preserving the gear.
  function throwArm(c,move,x,y,w,h,paint){
    const upper=move.upper*rad,lower=move.lower*rad,len=.58*h;
    c.save();c.translate(x,y);c.rotate(upper);
    c.save();c.beginPath();c.rect(-w,-h,1.18*w,2*h);c.clip();paint();c.restore();
    c.translate(0,len);c.rotate(lower-upper);
    c.save();c.beginPath();c.rect(-.14*w,-.15*h,w,.42*h);c.clip();
    c.translate(0,-len);paint();c.restore();
    if(move.held){
      c.translate(w*.69,0);c.rotate(-lower*.42);
      c.fillStyle='#1b1020';c.beginPath();c.ellipse(0,0,17,10,0,0,Math.PI*2);c.fill();
      c.fillStyle='#a9431c';c.beginPath();c.ellipse(0,0,15,8,0,0,Math.PI*2);c.fill();
      c.fillStyle='#f6ecd3';c.fillRect(-7,-4,14,2);
      for(let n=-5;n<=5;n+=5)c.fillRect(n,-5,1.7,5);
    }
    c.restore();
  }
  return {draw,shade,kick,strike,kickPose,throwPose,deliver,throwArm};
})();

// Standard players wear four interchangeable builds. Each special edition
// has a full action sheet and matching articulated sprint parts.
const SevensKit=(()=>{
  const cell=160,rad=Math.PI/180,cache=new Map();
  const gear=typeof SevensGear==='undefined'?null:SevensGear;
  const helmets=typeof SevensHelmets==='undefined'?null:SevensHelmets;
  let source,parts,pending=new Set();
  function key(u){
    if(u.skin)return;
    const female=u.model==='female'||u.look==='ponytail'||u.look==='twintail';
    return u.role==='OL'?(female?'womanPower':'power'):(female?'woman':'skill');
  }
  function canvas(){
    const b=document.createElement('canvas');b.width=b.height=cell;return b;
  }
  function init(){
    if(source||!helmets)return;
    source=new Image();
    source.onload=()=>{
      if(source.naturalWidth!==4*cell||source.naturalHeight!==5*cell){pending=null;return}
      const c=canvas().getContext('2d',{willReadFrequently:true});
      parts=Array.from({length:20},(_,i)=>{
        c.clearRect(0,0,cell,cell);
        c.drawImage(source,(i%4)*cell,(i>>2)*cell,cell,cell,0,0,cell,cell);
        return c.getImageData(0,0,cell,cell);
      });
      const jobs=pending;pending=null;
      for(const draw of jobs)helmets.ready(draw);
    };
    source.onerror=()=>{pending=null};
    source.src='art/uniform.webp?v=1';
    helmets.ready(()=>{});
  }
  // A palette is shared by every garment of the same colour. Its light
  // end keeps the fabric's highlights, including on dark team uniforms.
  const palettes=new Map();
  function palette(hex){
    if(palettes.has(hex))return palettes.get(hex);
    const out=new Uint8ClampedArray(256*3),rgb=parseInt(hex.slice(1),16);
    for(let i=0;i<256;i++){
      const k=Math.min(1,i/190),light=Math.max(0,(i-190)/65);
      for(let j=0;j<3;j++){
        const color=rgb>>((2-j)*8)&255,shade=[9,8,25][j];
        const base=shade+(color-shade)*k;
        out[3*i+j]=base+(255-base)*light*.54;
      }
    }
    palettes.set(hex,out);return out;
  }
  // R = value, G = material index in steps of 32, B = specular. Channel
  // zero preserves fixed dark piping. The ball and props keep their paint.
  const materials=[[1,2],[1,2],[1,2],[1,2],[1,3],[],[6],[1,2,4],[4],[5],[5],[],
    [4],[4],[7],[],[],[],[],[]];
  function item(i,colors){
    const tag=i+'|'+materials[i].map(j=>colors[j]).join('|');
    if(cache.has(tag))return cache.get(tag);
    const b=canvas(),c=b.getContext('2d'),image=c.createImageData(cell,cell);
    const pixels=image.data;
    pixels.set(parts[i].data);
    if(i!==11&&i<15){
      const ramps=colors.map(hex=>hex&&palette(hex));
      for(let p=0;p<pixels.length;p+=4){
        if(!pixels[p+3])continue;
        const m=Math.round(pixels[p+1]/32),lut=ramps[m];
        if(!lut){pixels[p+1]=pixels[p]*.94;continue}
        const k=pixels[p]*3,light=pixels[p+2]/255;
        for(let j=0;j<3;j++)pixels[p+j]=lut[k+j]+(255-lut[k+j])*light;
      }
    }
    c.putImageData(image,0,0);
    if(cache.size>=164)cache.delete(cache.keys().next().value);
    cache.set(tag,b);return b;
  }
  function colors(u){
    const {gloves,sleeves,cleats}=u.dyes||{};
    return [null,u.kit,u.band,u.pants,sleeves||'#202038',gloves||'#f5f6ff',u.goldCleats?'#ffba18':cleats||u.accent,u.art?.cape];
  }
  // Ten 10×16 athletic block glyphs. Clipped corners and open counters stay
  // legible in the locker at any browser zoom without loading another font.
  const zero='2 0 8 0 10 2 10 14 8 16 2 16 0 14 0 2';
  const topHole='3 3 7 3 7 6.5 3 6.5';
  const glyphs=[
    [zero,'3 3 7 3 7 13 3 13'],
    ['1 2 4 0 7 0 7 13 9 13 9 16 1 16 1 13 3.7 13 3.7 4 1 5'],
    ['0 2 2 0 8 0 10 2 10 7.5 3 12 3 13 10 13 10 16 0 16 0 10.5 7 6 7 3 3 3 3 5 0 5'],
    ['0 0 8 0 10 2 10 6.5 8.5 8 10 9.5 10 14 8 16 0 16 0 13 7 13 7 9.5 3 9.5 3 6.5 7 6.5 7 3 0 3'],
    ['0 0 3 0 3 7.5 6 7.5 6 0 9 0 9 7.5 10 7.5 10 10.5 9 10.5 9 16 6 16 6 10.5 0 10.5'],
    ['0 0 10 0 10 3 3 3 3 6 8 6 10 8 10 14 8 16 0 16 0 13 7 13 7 9 0 9'],
    ['0 2 2 0 9 0 9 3 3 3 3 6 8 6 10 8 10 14 8 16 2 16 0 14','3 9 7 9 7 13 3 13'],
    ['0 0 10 0 10 3 5 16 1.5 16 6.6 3 3 3 3 5 0 5'],
    ['0 2 2 0 8 0 10 2 10 6.5 8.5 8 10 9.5 10 14 8 16 2 16 0 14 0 9.5 1.5 8 0 6.5',topHole,'3 9.5 7 9.5 7 13 3 13'],
    ['0 2 2 0 8 0 10 2 10 14 8 16 1 16 1 13 7 13 7 9.5 2 9.5 0 7.5',topHole]
  ];
  // A single reusable ink mask. Alpha is the whole print and red is its
  // interior. Each cell includes a one-unit seam around the digit.
  let inkMask;
  const density=6,pitch=13,maskWidth=10*pitch*density;
  function stencil(){
    if(inkMask)return inkMask;
    const c=buffer(maskWidth,18*density).getContext('2d',{willReadFrequently:true});
    c.scale(density,density);c.translate(1.5,1);
    c.strokeStyle='#000';c.lineJoin='round';c.lineWidth=1.6;c.fillStyle='#fff';
    for(const paths of glyphs){
      c.beginPath();
      for(const path of paths){
        const pts=path.split(' ').map(Number);
        c.moveTo(pts[0],pts[1]);
        for(let j=2;j<pts.length;j+=2)c.lineTo(pts[j],pts[j+1]);
        c.closePath();
      }
      c.stroke();c.fill('evenodd');c.translate(pitch,0);
    }
    inkMask=c.getImageData(0,0,maskWidth,18*density).data;
    return inkMask;
  }
  // Helmet socket (x, y, diameter, tilt) and chest print in 256px action cells.
  const hats={
    skill:[[127,28,56,0],[177,33,68,11],[147,31,63,5],[111,28,61,4],[112,27,61,-6],[102,37,49,-12],[125,44,49,-8],[121,33,65,10],[156,43,60,7],[175,91,54,5],[126,27,58,0],[108,43,55,-5],[180,68,56,0],[150,52,56,9],[165,31,61,9],[160,28,56,7]],
    power:[[133,27,59,0],[176,32,69,11],[144,30,65,5],[110,26,63,4],[112,26,66,-6],[106,35,51,-12],[129,40,55,-8],[121,32,66,10],[157,41,65,7],[176,91,56,5],[124,25,61,0],[106,44,64,-5],[177,63,64,0],[156,48,60,9],[171,30,61,9],[164,29,61,7]],
    woman:[[139,29,53,0],[171,32,65,11],[161,31,63,5],[130,33,59,4],[118,26,59,-6],[119,36,48,-12],[125,43,49,-8],[124,32,63,10],[155,36,60,7],[174,96,48,5],[122,24,48,0],[116,47,49,-5],[178,69,54,0],[154,53,58,9],[164,35,59,9],[156,30,56,7]],
    womanPower:[[138,32,56,0],[173,39,64,11],[142,35,63,5],[126,32,61,4],[121,33,59,-6],[126,36,44,-12],[132,42,45,-8],[125,42,60,10],[147,38,59,7],[176,95,53,5],[134,29,54,0],[118,41,54,-5],[175,71,58,0],[162,55,56,9],[164,38,60,9],[162,32,59,7]]
  };
  // Center, two-digit width, height and shoulder slope, in source pixels.
  // Skip poses that hide the sternum behind the ball, arms or shoulder.
  const digits={
    skill:[
      [135,74,24,19,5],[163,89,21,17,27],null,[126,77,27,20,-3],
      [132,74,22,17,8],null,[139,81,22,17,-2],[116,86,24,18,22],
      null,null,[133,70,21,16,-9],[129,83,22,17,3],
      null,[146,96,21,16,24],[159,74,19,15,26],[156,72,19,15,24]
    ],
    woman:[
      [151,79,23,18,6],[163,93,21,17,25],null,[135,81,25,18,3],
      [132,78,21,16,7],null,[140,81,21,16,4],[118,82,24,18,17],
      null,null,[132,69,21,16,-8],[134,87,21,16,5],
      null,[152,101,20,15,23],[161,84,19,15,26],[154,80,19,15,23]
    ],
    power:[
      [144,74,31,22,4],[168,91,28,20,24],null,[135,73,30,22,-5],
      [138,71,26,18,5],null,[147,78,26,19,-2],[122,84,29,20,19],
      null,null,[139,69,26,18,-9],[136,80,27,19,2],
      null,[157,96,25,18,21],[171,80,24,18,22],[165,77,24,18,20]
    ],
    womanPower:[
      [149,80,27,20,5],[166,96,26,18,23],null,[138,82,29,20,1],
      [139,82,24,18,5],null,[146,84,24,18,3],[121,90,27,19,18],
      null,null,[142,74,24,18,-8],[142,87,26,19,4],
      null,[162,101,24,17,23],[165,88,23,17,23],[157,83,23,17,22]
    ]
  };
  // Sprint cells use their own coordinates. The number rotates with the
  // torso joint, with the near arm and the carried ball in front of it.
  const runningDigits={
    skill:[[152,91,70,51,5],[161,90,58,42,6]],
    woman:[[147,89,69,51,6],[158,88,57,42,7]],
    power:[[150,95,79,55,5],[164,92,63,44,5]],
    womanPower:[[153,94,74,53,5],[162,93,61,43,6]]
  };
  // Per-athlete runner crops in 224px cells, ordered thigh, shin, shoe, arm, head, torso, carry.
  const motion={
    edenup:[[59,4,105,216],[65,4,93,216],[4,47,216,130],[4,12,216,200],[25,4,173,216],[9,4,206,216],[5,4,214,216]],
    mr200:[[60,4,104,216],[67,4,90,216],[4,45,216,133],[4,11,216,201],[24,4,176,216],[12,4,200,216],[4,5,216,214]],
    frames:[[58,4,108,216],[62,4,99,216],[4,46,216,131],[4,9,216,205],[16,4,192,216],[7,4,209,216],[4,4,216,216]],
    sealer:[[61,4,101,216],[68,4,87,216],[4,47,216,129],[4,8,216,208],[10,4,204,216],[13,4,198,216],[8,4,207,216]],
    kreck:[[61,4,102,216],[65,4,94,216],[4,46,216,131],[4,6,216,211],[14,4,195,216],[10,4,203,216],[4,4,216,216]],
    tasmanian:[[58,4,107,216],[64,4,96,216],[4,49,216,126],[4,13,216,197],[30,4,164,216],[9,4,205,216],[4,7,216,209]],
    flavor:[[52,4,119,216],[65,4,94,216],[4,46,216,132],[4,9,216,206],[4,5,216,213],[4,6,216,212],[4,12,216,200]],
    tech:[[60,4,104,216],[63,4,97,216],[4,50,216,124],[4,12,216,199],[23,4,178,216],[7,4,210,216],[4,4,215,216]],
    next:[[54,4,115,216],[64,4,96,216],[4,49,216,125],[4,10,216,203],[11,4,201,216],[14,4,196,216],[7,4,210,216]],
    fear:[[62,4,99,216],[64,4,95,216],[4,45,216,134],[4,12,216,200],[29,4,165,216],[19,4,185,216],[11,4,201,216]],
    storm:[[60,4,104,216],[64,4,95,216],[4,38,216,147],[4,10,216,203],[17,4,190,216],[4,4,215,216],[4,6,216,212]],
    jd11:[[55,4,114,216],[64,4,96,216],[4,46,216,131],[4,7,216,210],[24,4,176,216],[10,4,204,216],[5,4,213,216]],
    banned:[[63,4,98,216],[66,4,91,216],[4,51,216,122],[5,4,214,216],[10,4,203,216],[11,4,201,216],[4,5,216,213]],
    bench:[[57,4,109,216],[64,4,95,216],[4,50,216,123],[4,12,216,200],[15,4,193,216],[17,4,190,216],[8,4,208,216]],
    bullfrog:[[57,4,110,216],[63,4,98,216],[4,47,216,129],[4,5,216,213],[4,12,216,200],[8,4,207,216],[4,8,216,208]],
    chazz:[[63,4,97,216],[66,4,92,216],[4,46,216,131],[4,11,216,202],[16,4,192,216],[15,4,193,216],[8,4,208,216]],
    confidence:[[62,4,99,216],[71,4,81,216],[4,47,216,129],[4,13,216,198],[8,4,208,216],[21,4,182,216],[4,7,216,209]],
    confidenceActive:[[59,4,105,216],[68,4,88,216],[4,52,216,120],[4,8,216,207],[17,4,189,216],[19,4,185,216],[6,4,212,216]],
    creator:[[64,4,96,216],[66,4,92,216],[4,52,216,120],[4,7,216,210],[11,4,202,216],[15,4,194,216],[6,4,211,216]],
    doom:[[60,4,104,216],[63,4,97,216],[4,48,216,127],[4,14,216,195],[11,4,202,216],[15,4,193,216],[7,4,210,216]],
    dootmean:[[63,4,97,216],[66,4,92,216],[4,52,216,119],[4,5,216,214],[7,4,210,216],[11,4,202,216],[6,4,211,216]],
    glitch:[[60,4,104,216],[66,4,92,216],[4,45,216,133],[4,5,216,214],[9,4,206,216],[16,4,192,216],[4,4,215,216]],
    gunslinger:[[61,4,102,216],[66,4,91,216],[4,50,216,124],[5,4,213,216],[4,6,216,211],[8,4,208,216],[4,8,216,208]],
    jbx:[[60,4,103,216],[67,4,89,216],[4,49,216,126],[4,6,216,211],[22,4,180,216],[12,4,199,216],[4,5,216,214]],
    jipper:[[62,4,100,216],[66,4,91,216],[4,47,216,129],[4,7,216,210],[13,4,198,216],[11,4,202,216],[4,4,215,216]],
    kenny:[[61,4,102,216],[66,4,92,216],[4,44,216,136],[4,7,216,209],[4,6,216,212],[6,4,212,216],[4,8,216,208]],
    live:[[59,4,105,216],[67,4,89,216],[4,47,216,130],[4,4,216,215],[17,4,189,216],[21,4,182,216],[4,4,215,216]],
    mai:[[61,4,102,216],[66,4,91,216],[4,47,216,130],[6,4,212,216],[29,4,166,216],[8,4,207,216],[4,8,216,207]],
    mvp:[[56,4,111,216],[67,4,90,216],[4,46,216,132],[4,10,216,204],[4,5,216,214],[9,4,206,216],[4,4,216,216]],
    power:[[48,4,128,216],[62,4,100,216],[4,51,216,121],[4,8,216,207],[6,4,211,216],[4,4,215,216],[4,7,216,210]],
    quan:[[59,4,106,216],[64,4,96,216],[4,43,216,137],[4,7,216,209],[10,4,204,216],[8,4,208,216],[4,13,216,198]],
    reaper:[[63,4,97,216],[68,4,88,216],[4,52,216,119],[4,4,216,215],[4,5,216,213],[8,4,208,216],[4,6,216,212]],
    sandal:[[61,4,102,216],[69,4,85,216],[4,43,216,137],[4,4,216,216],[36,4,152,216],[12,4,199,216],[4,7,216,210]],
    scrim:[[60,4,104,216],[68,4,88,216],[4,48,216,127],[4,10,216,204],[12,4,199,216],[10,4,204,216],[4,6,216,211]],
    shaq:[[63,4,97,216],[67,4,89,216],[4,45,216,134],[4,6,216,212],[8,4,207,216],[10,4,203,216],[4,5,216,213]],
    skill:[[64,4,95,216],[67,4,90,216],[4,47,216,129],[4,8,216,207],[8,4,207,216],[12,4,199,216],[5,4,214,216]],
    sparks:[[56,4,112,216],[66,4,91,216],[4,50,216,124],[4,7,216,210],[18,4,188,216],[10,4,204,216],[4,9,216,206]],
    spot:[[62,4,100,216],[68,4,88,216],[4,50,216,124],[4,9,216,205],[11,4,201,216],[17,4,190,216],[4,4,216,215]],
    spotActive:[[64,4,95,216],[68,4,88,216],[4,53,216,117],[4,9,216,206],[20,4,184,216],[18,4,187,216],[10,4,204,216]],
    viking:[[58,4,107,216],[68,4,88,216],[4,48,216,127],[4,11,216,202],[4,4,215,216],[11,4,201,216],[4,6,216,212]],
    woman:[[58,4,107,216],[67,4,90,216],[4,52,216,119],[4,12,216,200],[4,23,216,177],[22,4,180,216],[12,4,200,216]],
    womanPower:[[58,4,108,216],[68,4,88,216],[4,48,216,128],[4,6,216,212],[4,10,216,204],[7,4,210,216],[4,7,216,210]],
    world:[[63,4,98,216],[65,4,94,216],[4,46,216,131],[4,4,216,215],[14,4,196,216],[8,4,208,216],[4,7,216,210]],
    yac:[[61,4,101,216],[64,4,95,216],[4,51,216,122],[4,5,216,214],[5,4,214,216],[16,4,192,216],[4,4,215,216]]
  };
  // Each action and runner sheet is lazy-loaded. Defer repainting a static
  // portrait only while one of its own dependencies is still outstanding.
  const sheets=new Map();
  // Quan's illustrated #18 runs in the opposite direction on defense.
  // Mirror just the jersey panel in local cloth coordinates so 18 reads
  // correctly on both sides. Leave occluded numbers behind arms and ball.
  const numberPanels=[
    [140,91,29,32,-.05,.04],[154,111,32,25,-.97,.15],null,[120,94,34,33,.10,-.06],
    [124,90,29,32,.14,-.14],[130,93,23,27,.07,-.05],[143,95,25,27,.13,-.08],[101,100,35,30,-.58,.24],
    [132,113,24,13,-.84,.11],null,[132,81,24,27,-.14,.03],[122,104,30,34,.16,-.17],
    null,[148,106,26,28,-.47,.19],[149,95,26,29,-.67,.31],[150,86,26,28,-.44,.17]
  ];
  function readableNumbers(img,run){
    const size=run?224:256;
    const panels=run?[null,null,null,null,null,[142,95,69,69,-.06,0],[161,89,55,68,.05,0]]:numberPanels;
    const b=buffer(img.naturalWidth,img.naturalHeight),c=b.getContext('2d');
    c.drawImage(img,0,0);
    panels.forEach((r,i)=>{
      if(!r)return;
      const [cx,cy,w,h,k,l]=r,x=i%4*size+cx,y=(i>>2)*size+cy,det=1-k*l;
      c.save();c.translate(x,y);c.transform(1,l,k,1,0,0);
      c.beginPath();c.rect(-w/2,-h/2,w,h);c.clip();c.scale(-1,1);
      c.transform(1/det,-l/det,-k/det,1/det,0,0);c.drawImage(img,-x,-y);
      c.restore();
    });
    return b;
  }
  function sheet(id,run,repaint,flip=false){
    const name=run?id+'-run':id;
    let entry=sheets.get(name);
    if(!entry){
      const img=new Image();
      entry={jobs:new Set()};
      sheets.set(name,entry);
      img.decoding='async';
      img.onload=()=>{
        const tasks=entry.jobs;entry.jobs=null;
        if(img.naturalWidth!==(run?896:1024)||img.naturalHeight!==(run?448:1024))return;
        entry.image=id==='live'?SevensEditions.broadcaster(img,run):img;
        for(const fn of tasks)fn();
      };
      img.onerror=()=>{entry.jobs=null};
      img.src='art/athletes/'+name+'.webp?v='+(id==='jd11'?2:1);
    }
    if(repaint)entry.jobs?.add(repaint);
    if(flip&&id==='next'&&entry.image){
      return entry.away??=readableNumbers(entry.image,run);
    }
    return entry.image;
  }
  function ready(u,fn){
    const id=u.art?.key||key(u);
    if(!id||!motion[id])return;
    if(id==='storm'&&typeof SevensPowers!=='undefined')SevensPowers.readyHammer(fn);
    sheet(id,false,fn);
    sheet(id,true,fn);
    if(!u.art||u.art.cape){
      init();
      if(!parts)pending?.add(fn);
      else if(!helmets.loaded())helmets.ready(fn);
    }
  }
  function buffer(w,h){
    const b=document.createElement('canvas');b.width=w;b.height=h;return b;
  }
  function remember(store,id,value,limit){
    if(store.size>=limit)store.delete(store.keys().next().value);
    store.set(id,value);return value;
  }
  const uniforms=new Map(),actionSize=256,runSize=224;
  function identity(u,id,flip){
    if(u.art&&id==='next'&&flip)return id+'Away';
    if(u.art)return id==='storm'&&u.awake?id+'Charged':id;
    return [id,u.blank?'':u.num,flip?1:0,u.look,u.accent,u.gear?.shell,u.gear?.visor,u.gear?.mask,u.gear?.plate,u.gear?.towel,...arm(u,'left'),...arm(u,'right'),...colors(u)].join('|');
  }
  // Mark pigment bands once per source tile, independent of team, player
  // number and gear. Revisiting a pose only needs a palette lookup.
  const masks=new Map();
  function template(img,id,i,run,s){
    const name=id+(run?'-run':'')+i;
    if(masks.has(name))return masks.get(name);
    const c=buffer(s,s).getContext('2d',{willReadFrequently:true});
    c.drawImage(img,i%4*s,(i>>2)*s,s,s,0,0,s,s);
    const pixels=c.getImageData(0,0,s,s).data;
    const material=new Uint8Array(s*s),index=new Uint8Array(s*s),light=new Uint8Array(s*s);
    const hair=!run&&id.startsWith('woman')&&hats[id][i];
    for(let a=0,p=0;a<pixels.length;a+=4,p++){
      if(!pixels[a+3])continue;
      const r=pixels[a],g=pixels[a+1],b=pixels[a+2];
      const hi=Math.max(r,g,b),lo=Math.min(r,g,b),d=hi-lo;
      if(d<15||hi<34)continue;
      const hue=hi===r?(g-b)/d:hi===g?2+(b-r)/d:4+(r-g)/d;
      const h=(hue<0?hue+6:hue)*60;
      let m=1;
      if(run&&i===2)m=6;
      else if(h<40||h>353)continue; // leather
      else if(h<76)m=5;
      else if(h<154)m=2;
      else if(h<209)m=run&&i<2?3:4;
      else if(h<252)m=3;
      else if(hair&&p%s<hair[0]-hair[2]*.33&&(p>>8)<hair[1]+hair[2]*.78&&h<330
        &&(hi<165||(p>>8)<hair[1]+hair[2]*.30))m=8;
      else if(h<292){
        if(hi<98||d<hi*.53)continue; // ink in the socks
        m=6;
      }
      material[p]=m;
      index[p]=Math.min(255,Math.round(hi*.82+lo*.26));
      light[p]=Math.max(0,lo-44);
    }
    return remember(masks,name,{pixels,material,index,light},48);
  }
  function arm(u,side){
    const sideDye=k=>u.dyes?.[side+':'+k];
    const ink=sideDye('tattoo'),active=ink&&ink!=='team';
    return [sideDye('gloves')||(!u.gear?.[side+':gloves']&&u.dyes?.gloves)||'#f5f6ff',
      sideDye('sleeves')||(!u.gear?.[side+':sleeves']&&u.dyes?.sleeves)||(active?'#d79564':'#202038'),active?ink:''];
  }
  function dye(data,src,tones,near,far,i,run,s){
    const ramps=tones.map(hex=>hex&&palette(hex));
    const {pixels,material,index,light}=src;
    const arms=[near,far].map(([gloves,sleeves,tattoo])=>[palette(sleeves),palette(gloves),tattoo]);
    const ink=palette('#211433');
    data.set(pixels);
    for(let p=0;p<material.length;p++){
      const m=material[p];if(!m)continue;
      const a=p*4,k=index[p]*3;
      let ramp=ramps[m],shine=light[p]/211;
      if(m===4||m===5){
        const x=p%s,y=Math.floor(p/s);
        const side=arms[!run&&gear?.farArm(i,x,y)?1:0];
        ramp=side[m-4];
        if(m===4&&side[2]&&gear?.ink(side[2],run?x*.28:x,run?y*.28:y)){
          ramp=ink;shine*=.25;
        }
      }
      for(let j=0;j<3;j++)data[a+j]=ramp[k+j]+(255-ramp[k+j])*shine;
    }
  }
  // Apply once as the uniform tile is dyed. Inverse-map a shallow curved
  // print onto the chest and preserve the painted fabric's folds and light.
  function print(data,src,u,s,fit,flip){
    if(!fit||u.blank||!/^\d{1,2}$/.test(u.num))return;
    const [cx,cy,width,h,angle]=fit,cs=Math.cos(angle*rad),sn=Math.sin(angle*rad);
    const ink=stencil(),chars=String(u.num),count=chars.length;
    const rgb=parseInt(u.kit.slice(1),16);
    const pale=((rgb>>16)*.299+(rgb>>8&255)*.587+(rgb&255)*.114)>166;
    const face=pale?[18,22,38]:[255,253,246],edge=pale?[255,254,247]:[19,16,33];
    // Turn the lettering back toward the viewer when the whole sprite
    // faces left. Keep the fabric shading and the seam on the same side.
    const scale=2/width,direction=flip?-1:1;
    const halfWidth=width*count*.30,halfHeight=h*.60;
    const rx=Math.ceil(halfWidth*Math.abs(cs)+halfHeight*Math.abs(sn));
    const ry=Math.ceil(halfWidth*Math.abs(sn)+halfHeight*Math.abs(cs));
    const samples=s===runSize?2:3;
    for(let y=cy-ry;y<=cy+ry;y++)for(let x=cx-rx;x<=cx+rx;x++){
      const p=y*s+x;
      if(src.material[p]!==1)continue;
      let fill=0,outline=0;
      for(let b=0;b<samples;b++)for(let a=0;a<samples;a++){
        const dx=x-cx+(a+.5)/samples,dy=y-cy+(b+.5)/samples;
        const across=(dx*cs+dy*sn)*scale,down=(dy*cs-dx*sn)/h;
        const v=down+.5-.05*across*across;
        const t=count*.5+direction*across*(1+.06*down+.08*across);
        if(t<0||t>=count||v<0||v>=1)continue;
        const digit=Math.floor(t);
        const ix=Math.floor((+chars[digit]+t-digit)*pitch*density);
        const k=(Math.floor(v*18*density)*maskWidth+ix)*4;
        const alpha=ink[k+3]/255;
        fill+=alpha*ink[k]/255;
        outline+=alpha*(1-ink[k]/255);
      }
      if(!(fill+outline))continue;
      fill/=samples*samples;outline/=samples*samples;
      const shade=Math.min(1,.66+.34*src.index[p]/168);
      const gleam=Math.max(0,src.index[p]-160)*.18+src.light[p]*.15;
      for(let j=0;j<3;j++){
        const f=4*p+j;
        data[f]=data[f]*(1-fill-outline)+shade*(fill*face[j]+outline*edge[j])+gleam*(fill+outline);
      }
    }
  }
  function dyed(img,u,id,tag,i,run,flip,far=false){
    const tones=colors(u);
    tones.push(u.look==='twintail'?'#ff4388':'#452051');
    // Limbs are shared across a team. Only the two torso cells carry ink.
    const fit=run?runningDigits[id]?.[i-5]:digits[id]?.[i];
    const marking=fit&&!u.blank?'|'+u.num+'|'+Number(!!flip):'';
    const near=arm(u,far?'left':'right'),other=arm(u,'left');
    const k=run?id+'r'+i+tones.join('|')+([3,6].includes(i)?near.join('|'):'')+marking:tag+'a'+i;
    if(uniforms.has(k))return uniforms.get(k);
    const s=run?runSize:actionSize,edge=run?0:18;
    const b=buffer(s+2*edge,s+2*edge),c=b.getContext('2d',{willReadFrequently:true});
    const data=c.createImageData(s,s);
    const src=template(img,id,i,run,s);
    dye(data.data,src,tones,near,other,i,run,s);
    print(data.data,src,u,s,fit,flip);
    c.putImageData(data,edge,edge);
    if(!run){
      c.translate(edge,edge);
      c.save();c.globalCompositeOperation='destination-over';gear?.dress(c,u,id,i,true);c.restore();
      gear?.dress(c,u,id,i,false);
      const [x,y,size,tilt]=hats[id][i];
      // The action art already contains flowing hair. Avoid drawing a
      // second ponytail over the illustrated motion of the first.
      helmets.draw(c,{...u,model:'',look:u.look==='prism'?'prism':''},x,y,size,tilt*rad);
    }
    return remember(uniforms,k,b,104);
  }
  // Seven hand-painted components per runner. The two torso variants
  // switch possession without drawing a duplicate forearm over the ball.
  const builds={
    skill:[67,69],woman:[62,68],power:[87,74],womanPower:[79,72]
  };
  // Eye sockets in each 256px action and the final 224px head cell.
  function runner(c,near,far,img,u,id,tag,held,flip){
    if(!near.kick&&!near.delivery&&typeof SevensPersonality!=='undefined')near=SevensPersonality.stride(u,near);
    const dim=motion[id],art=u.art,[w,h]=art?.body||builds[id];
    const weight=w/69,bulk=Math.pow(weight,.92);
    function joint(i,x,y,angle,width,height,px,py,back=false){
      const [sx,sy,sw,sh]=dim[i];
      c.save();c.translate(x,y);c.rotate(angle*rad);
      if(art)c.drawImage(img,i%4*runSize+sx,(i>>2)*runSize+sy,sw,sh,-px*width,-py*height,width,height);
      else c.drawImage(dyed(img,u,id,tag,i,true,flip,back),sx,sy,sw,sh,-px*width,-py*height,width,height);
      c.restore();
    }
    const {phase,hip,swing,lean,nod,neck}=near;
    function leg(p,x){
      joint(0,x,hip,-p.thigh,33*bulk,70,.47,.17);
      joint(1,x+p.kx,p.ky,-p.shin-5,22*bulk,58,.56,.14);
      joint(2,x+p.x,p.y,p.toe,39*Math.sqrt(bulk),22,.28,.48);
    }
    const shoulder=hip-h*.65;
    if(art?.cape&&parts){
      c.save();c.translate(-5,shoulder-7);c.rotate((25+Math.sin(phase*2)*7)*rad);
      const length=id==='mai'?88:id==='jipper'?112:104;
      c.drawImage(item(14,colors(u)),-length*.90,-10,length,length*.92+Math.cos(phase*2)*6);
      c.restore();
    }
    if(id==='fear'){
      // Follow the upper back with the folded wing from the last sprint cell.
      c.save();c.translate(0,hip+4);c.rotate(lean*rad);
      c.translate(-20,-55);c.rotate((-18+6*Math.sin(phase*2))*rad);
      c.beginPath();c.moveTo(-59,-17);c.lineTo(17,-17);c.lineTo(17,-2);
      c.quadraticCurveTo(3,-6,-7,10);c.quadraticCurveTo(-30,25,-31,32);
      c.lineTo(-31,46);c.lineTo(-59,46);c.closePath();c.clip();
      c.drawImage(img,733,246,76,63,-59,-17,76,63);
      c.restore();
    }
    if(id==='scrim'){
      // The tabby's tail swings independently, behind the planted leg.
      c.save();c.translate(-10,hip-1);c.rotate(Math.sin(phase)*.13);
      const sweep=7*Math.sin(phase*2);
      for(const [radius,off,lighter,darker] of [[9,0,'#210f22','#210f22'],[7.6,0,'#713410','#3b1922'],
        [6,-1,'#c36a1f','#542223'],[3.9,-3,'#f49734','#893d25'],[1.6,-5,'#ffe488','#c85e21']]){
        for(let n=0;n<=20;n++){
          const p=n/20,x=-54*p-11*Math.sin(Math.PI*p),y=8*Math.sin(p*3.9)-21*p*p+sweep*p;
          c.fillStyle=n%8<5?lighter:darker;
          c.beginPath();c.arc(x,y+off,radius,0,2*Math.PI);c.fill();
        }
      }
      c.restore();
    }
    leg(far,4*bulk);
    if(!art)gear?.belt(c,u,0,hip,w,lean,phase,true);
    const reach=(lean-17)*(near.kick?.79:.57);
    joint(3,16+w*.23+4*swing+reach,shoulder+1-swing,1-57*swing,57*bulk,58,.27,.23,true);
    SevensStride.shade(c);
    leg(near,-4*bulk);
    const chest=held?6:5,top=hip+4;
    joint(chest,0,top,lean,w*(held?1.12:1),h,held?.60:.54,.92);
    if(!art)gear?.belt(c,u,0,hip,w,lean,phase,false);
    if(near.delivery)SevensStride.throwArm(c,near.delivery,14-w*.34+reach,shoulder-3,57*bulk,58,
      ()=>joint(3,0,0,0,57*bulk,58,.25,.22));
    else if(!held)joint(3,14-w*.34-4*swing+reach,shoulder-3+swing,6+61*swing,57*bulk,58,.28,.22);
    const headY=hip-h*.77-(near.kick||near.delivery?0:neck);
    if(art){
      const [width,height,px,py]=art.head;
      joint(4,23+neck,headY,nod,width,height,px,py);
      if(id==='storm'&&u.awake&&typeof SevensPowers!=='undefined'){
        const [sx,sy,sw,sh]=dim[4];
        c.save();c.translate(23+neck,headY);c.rotate(nod*rad);
        c.scale(width/sw,height/sh);c.translate(-sx-px*sw,-sy-py*sh);
        SevensPowers.stormDetails(c,16,phase);c.restore();
      }
    }else helmets.draw(c,u,25+neck,headY-19,53*Math.sqrt(bulk),nod*rad);
    return !(art?.cape&&!parts&&pending);
  }
  const offsets=[
    [1.02,0],[.86,.03],[.94,.01],[.98,0],[.98,.075],[1.09,.02],[1.1,.02],[.90,.03],
    [.99,.045],[1.17,0],[1,.09],[1.07,0],[1.17,0],[1.1,0],[.96,0],[.99,0]
  ];
  function draw(c,u,h,t,pose,held,dive,flip){
    const id=u.art?.key||key(u);
    if(!motion[id])return false;
    const kicking=!dive&&(pose==='kick'||pose==='punt');
    const passing=!dive&&pose==='deliver'&&u.qbMotion;
    const run=kicking||!!passing||!dive&&pose==='run';
    const img=sheet(id,run,null,flip);
    if(!u.art||u.art.cape)init();
    if(!img||(!u.art&&!helmets?.loaded()))return false;
    const tag=identity(u,id,flip),f=(Math.floor(t*2)%16+16)%16;
    c.imageSmoothingEnabled=true;
    if(passing){
      SevensStride.deliver(c,passing,h,(pen,near,far)=>runner(pen,near,far,img,u,id,tag,false,flip));
      return true;
    }
    if(kicking){
      SevensStride.kick(c,t,h,pose,(pen,near,far)=>runner(pen,near,far,img,u,id,tag,false,flip));
      return true;
    }
    if(run){
      SevensStride.draw(c,t,h,tag+(u.editionId||'')+(held?'+':'-'),(pen,near,far)=>
        runner(pen,near,far,img,u,id,tag,held,flip),u.gear?.stride);
      return true;
    }
    let i=held?2:0,dy=0;
    if(dive){i=held?12:9;dy=.035}
    else if(pose==='sky'||pose==='catch'){i=held?6:5;dy=-.035}
    else if(pose==='pass')i=held?3:4;
    else if(pose==='release')i=4;
    else if(pose==='celebrate')i=held?11:0;
    else if(pose==='huddle'||pose==='ready')i=held?2:1;
    else if(pose==='juke')i=held?7:13;
    else if(pose==='block'||pose==='swim'||pose==='spin')i=held?2:8;
    const [s,x]=offsets[i],size=h*s;
    const ground=i===9?.725:i===12?.778:i===8?.95:.99;
    const left=x*h-size/2,top=h*dy-size*ground;
    if(u.art){
      if(id==='storm'&&u.awake&&typeof SevensPowers!=='undefined'){
        c.save();c.translate(left,top);c.scale(size/256,size/256);
        SevensPowers.stormPose(c,i,t,u.recall);
        c.drawImage(img,i%4*256,(i>>2)*256,256,256,0,0,256,256);
        SevensPowers.stormDetails(c,i,t);c.restore();
      }else c.drawImage(img,i%4*256,(i>>2)*256,256,256,left,top,size,size);
    }else{
      const tile=dyed(img,u,id,tag,i,false,flip),edge=size*18/256;
      c.drawImage(tile,left-edge,top-edge,size+2*edge,size+2*edge);
    }
    return true;
  }
  function swatch(canvas,u,slot){
    if(!key(u)||!helmets)return false;
    init();if(!parts||!helmets.loaded())return false;
    const c=canvas.getContext('2d'),dyes=colors(u);
    c.clearRect(0,0,canvas.width,canvas.height);
    if(slot==='shell'||slot==='visor'||slot==='mask')helmets.draw(c,u,56,38,slot==='visor'?69:56,0);
    else if(slot==='cleats')c.drawImage(item(6,dyes),6,7,100,58);
    else if(slot==='gloves')c.drawImage(item(10,dyes),28,3,56,66);
    else {c.drawImage(item(7,dyes),30,1,31,51);c.drawImage(item(8,dyes),55,10,24,58)}
    return true;
  }
  return {key,ready,draw,swatch};
})();
