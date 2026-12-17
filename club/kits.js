'use strict';
// Standard cards share four bodies, one motion system and the same equipment
// rack. The atlas stores dye channels, so neither a new jersey nor a new
// player requires another sheet. All coordinates are in a 224-unit figure.
const SevensKit=(()=>{
  const cell=160,rad=Math.PI/180,cache=new Map();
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
  function ready(u,fn){
    if(!key(u)||!helmets)return;
    init();
    if(!parts)pending?.add(fn);
    else if(!helmets.loaded())helmets.ready(fn);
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
  const bodies={skill:[0,65,69,1,1],power:[1,87,73,1.30,1.16],woman:[2,60,68,.9,1],womanPower:[3,80,72,1.19,1.1]};
  const numerals=['75557','26227','71747','71717','55711','74717','74757','71111','75757','75717'];
  // Keep the printed numbers independent of browser fonts at field size.
  function number(c,u,width,flip){
    const unit=Math.min(4,width*.47/7);
    c.scale(flip?-unit:unit,4);
    c.translate(.5-u.num.length*2,-2.5);
    const pale=parseInt(u.kit.slice(1,3),16)+parseInt(u.kit.slice(3,5),16)*2>535;
    for(const border of [true,false]){
      c.fillStyle=border===(!!pale)?'#fffdf2':'#0d1020';
      const edge=border?.39:0;
      for(let j=0;j<u.num.length;j++){
        const rows=numerals[+u.num[j]];
        if(!rows)continue;
        for(let y=0;y<5;y++)for(let x=0;x<3;x++)if(rows[y]&(4>>x))
          c.fillRect(j*4+x-edge,y-edge,1.07+edge*2,1.07+edge*2);
      }
    }
  }
  const stride=[
    [36,10,0,0],[28,0,0,4],[16,-12,0,6],[3,-25,8,4],
    [-12,-34,25,0],[-26,-43,42,-4],[-34,-61,58,-8],[-32,-90,72,-10],
    [-19,-115,78,-10],[1,-123,70,-7],[25,-111,54,-3],[53,-84,38,1],
    [74,-57,22,1],[78,-30,7,-4],[68,-4,-5,-8],[52,13,-7,-7]
  ];
  // Shoulder and elbow angles are measured from straight down. Plant,
  // reach and recovery are selected from match state, never game inputs.
  // Field runners repeat the same sixteen contact frames. Store the
  // composed frames at 2x typical field size so mobile browsers need a
  // single blit per runner. Keep close-ups at the full asset resolution.
  const runs=new Map();
  function runFrame(c,u,h,held,flip,build,f){
    const tag=[build,u.art?.key,u.look,u.num,u.blank,u.goldCleats,u.kit,u.accent,u.band,u.pants,
      u.gear?.shell,u.gear?.visor,u.dyes?.sleeves,u.dyes?.gloves,u.dyes?.cleats,held,flip,f].join('|');
    let frame=runs.get(tag);
    if(!frame){
      frame=canvas();frame.height=148;
      const ctx=frame.getContext('2d');ctx.translate(80,130);
      draw(ctx,u,112,f/2,'run',held,false,flip);
      if(runs.size>=256)runs.delete(runs.keys().next().value);
    }else runs.delete(tag);
    runs.set(tag,frame);
    const z=h/112;
    c.save();c.imageSmoothingEnabled=true;
    c.drawImage(frame,-80*z,-130*z,160*z,148*z);c.restore();
    return true;
  }
  function draw(c,u,h,t,pose,held,dive,flip){
    const build=key(u);
    if(!build||!helmets)return false;
    init();if(!parts||!helmets.loaded())return false;
    const art=u.art,id=art?.key,texture=art&&SevensEditions.image(art);
    if(art&&!texture)return false;
    const [body,bw,height,bulk,shoulder]=bodies[build],dyes=colors(u);
    const [w,bh]=art?.body||[bw,height];
    const mass=art?Math.max(.80,Math.min(w/66,1.34)):bulk;
    const pad=art?Math.sqrt(mass):shoulder;
    const spot=id==='spot'||id==='spotActive';
    const contrast=id==='sparks'?[null,u.kit,u.band,'#b02718','#e47413','#ffd02d',dyes[6]]:null;
    const f=(Math.floor(t*2)%16+16)%16,swing=Math.cos(f*Math.PI/8+1.05);
    const breath=Math.sin(t*.64),power=body%2===1;
    const advance=(a,n)=>[Math.sin(a*rad)*n,Math.cos(a*rad)*n];
    const run=pose==='run',catching=pose==='sky'||pose==='catch';
    if(run&&!dive&&h<100)return runFrame(c,u,h,held,flip,build,f);
    const contact=pose==='block'||pose==='swim'||pose==='spin';
    let tilt=3+breath*1.6,hip=-102,look=0;
    let near=[-10,-12,0],far=[12,5,0],arm=[-12,17],rear=[8,19],open=false;
    if(run){
      hip+=stride[f][3];tilt=power?23:17;look=7;
      near=stride[f];far=stride[(f+8)%16];
      arm=[-7-54*swing,76-50*swing];rear=[-7+54*swing,76+50*swing];
    }else if(pose==='huddle'||pose==='ready'){
      hip=-81;tilt=24+breath*2;look=9;
      near=[15,-59,2];far=[52,-20,0];arm=[-1,14];rear=[13,22];open=true;
    }else if(pose==='pass'){
      hip=-92;tilt=-7+breath*2;look=-4;
      near=[-10,-41,4];far=[37,3,0];arm=[-65,-177];rear=[65,133];open=true;
    }else if(pose==='release'){
      const follow=Math.min(1,Math.max(0,t/6));
      hip=-88;tilt=19+12*follow;look=6+7*follow;near=[-32,-44,46];far=[44,3,0];
      arm=[128-45*follow,112-60*follow];rear=[-44,14];open=true;
    }else if(catching){
      hip=-107;tilt=11;look=-22;
      near=[-13,-38,36];far=[69,-17,18];
      arm=[95,112];rear=[127,166];open=true;
    }else if(pose==='celebrate'){
      hip=-94;tilt=0;look=-12;
      near=[-8,-35,5];far=[30,0,0];rear=[138,179];
    }else if(pose==='juke'){
      hip=-80;tilt=-23;look=6;
      near=[-34,-21,0];far=[51,37,0];rear=[66,57];open=true;
    }else if(pose==='kick'){
      const kick=Math.sin(Math.PI*f/16);hip=-102;tilt=-13*kick;
      near=[-5,1,0];far=[-32+134*kick,-56+145*kick,0];arm=[-53,0];rear=[72,71];open=true;
    }else if(contact){
      hip=-79;tilt=36+breath*2;look=21;
      near=[-23,-58,38];far=[60,-16,0];
      arm=pose==='swim'?[138,120-5*f]:[58,105];rear=[70,92];open=true;
    }
    if(dive){
      hip=-36;tilt=71;look=32;near=[-72,-103,67];far=[-56,-97,72];
      arm=[91,107];rear=[98,120];open=true;
    }
    if(held&&!catching&&!dive&&pose!=='pass'){
      arm=[-9,103];if(!run&&pose!=='celebrate'&&pose!=='juke')rear=[14,-87];
    }
    c.save();c.scale(h/224,h/224);c.imageSmoothingEnabled=true;
    function part(i,x,y,width,height,a,px=.5,py=.5,tones=dyes){
      c.save();c.translate(x,y);c.rotate(a*rad);
      c.drawImage(item(i,tones),-width*px,-height*py,width,height);c.restore();
    }
    function painted(i,x,y,width,height,a,px,py,mirror=false){
      c.save();c.translate(x,y);c.rotate(a*rad);
      if(mirror)c.scale(-1,1);
      c.drawImage(texture,i%4*224,(i>>2)*224,224,224,-width*px,-height*py,width,height);
      c.restore();
    }
    function portal(x,y,r){
      c.beginPath();c.fillStyle=u.awake?'#ffefff':'#0b0620';
      c.ellipse(x,y,r,r*.8,.6,0,Math.PI*2);c.fill();
    }
    function leg(back,angles){
      const [thigh,shin,foot]=angles;
      const x=(back?9:-9)*mass;
      const [dx,dy]=advance(thigh,48),[ax,ay]=advance(shin,46);
      const kx=x+dx,ky=hip+dy;
      const tones=back&&contrast||dyes;
      part(spot||id==='mvp'?13:5,kx,ky,21*mass,56,-shin-3,.54,.14,tones);
      part(u.goldCleats?15:6,kx+ax,ky+ay,39*pad,u.goldCleats?28*pad:22*pad,foot,.28,u.goldCleats?.55:.44);
      part(id==='banned'?18:id==='live'?12:4,x,hip,32*mass,66,-thigh,.5,.14,tones);
      if(spot){portal(x+dx*.58,hip+dy*.58,6);portal(kx+ax*.3,ky+ay*.3,3)}
    }
    function chest(x,y){
      return [x*Math.cos(tilt*rad)-y*Math.sin(tilt*rad),hip+x*Math.sin(tilt*rad)+y*Math.cos(tilt*rad)];
    }
    let highBall;
    function armAt(back,angles){
      const [shoulder,elbow]=angles;
      const [sx,sy]=chest(w*(back?.335:-.306),-bh*.685-(back&&catching?7:0));
      const tones=back&&contrast||dyes;
      const [ux,uy]=advance(shoulder,32),[fx,fy]=advance(elbow,29);
      const ex=sx+ux,ey=sy+uy,hx=ex+fx,hy=ey+fy;
      part(art?12:7,sx,sy,(art?24:30)*pad,46,-shoulder-4,.44,.23,tones);
      part(art?13:8,ex,ey,(art?18:16)*mass,36,-elbow,.5,.105,tones);
      if(spot){portal(sx+ux*.35,sy+uy*.35,5);portal(ex+fx*.5,ey+fy*.5,3)}
      const grip=held&&(catching||dive?back:!back);
      if(grip){
        if(dive||catching)highBall=[hx+8,hy-12,37,23,dive?-17:-40];
        else if(pose==='pass')part(11,hx,hy-7,36,22,-14);
        else part(11,hx-8,hy-6,37,24,-14);
      }
      if(open&&(!grip||pose==='pass'||dive||catching))part(10,hx,hy,18*pad,22*pad,180-elbow,.5,.83,tones);
      else part(9,hx,hy,20*pad,17*pad,90-elbow,.16,.52,tones);
      if(id==='banned')part(17,ex+fx*.81,ey+fy*.81,20,23,0,.5,.3);
    }
    if(id==='bench'){
      const [hx,hy]=chest(5,-bh*.83);
      helmets.hair(c,hx+1,hy-19,55,(look+breath*5)*rad,true);
    }
    if(art?.cape){
      const [cx,cy]=chest(-w*.31,-bh*.77);
      const wave=Math.sin(t*1.8);
      part(14,cx,cy,run?123:93,119+wave*7,dive?56:run?25+wave*7:-19+wave*3,.91,.10);
    }
    leg(true,far);armAt(true,rear);leg(false,near);
    if(id==='live')part(16,0,hip,71,51,tilt*.35,.5,.17);
    if(id==='reaper')part(19,7,hip,85,80,tilt*.5,.64,.15);
    if(art)painted(art.index+art.offset,0,hip,w,bh,tilt,.5,.93,flip&&id==='jipper');
    else part(body,0,hip,w,bh,tilt,.5,.93);
    if(!u.blank&&u.num){
      const [tx,ty]=chest(w*.14,-bh*.43);
      c.save();c.translate(tx,ty);c.rotate(tilt*rad);
      number(c,u,w,flip);c.restore();
    }
    armAt(false,arm);
    const [nx,ny]=chest(5,-bh*.83),size=53*(power?1.05:1);
    if(art){
      const [width,height,px,py]=art.head;
      painted(art.index,nx,ny,width,height,look,px,py);
    }else helmets.draw(c,u,nx+4,ny-19,size,look*rad);
    if(highBall)part(11,...highBall);
    c.restore();return true;
  }
  function swatch(canvas,u,slot){
    if(!key(u)||!helmets)return false;
    init();if(!parts||!helmets.loaded())return false;
    const c=canvas.getContext('2d'),dyes=colors(u);
    c.clearRect(0,0,canvas.width,canvas.height);
    if(slot==='shell'||slot==='visor')helmets.draw(c,u,56,38,slot==='visor'?69:56,0);
    else if(slot==='cleats')c.drawImage(item(6,dyes),6,7,100,58);
    else if(slot==='gloves')c.drawImage(item(10,dyes),28,3,56,66);
    else {c.drawImage(item(7,dyes),30,1,31,51);c.drawImage(item(8,dyes),55,10,24,58)}
    return true;
  }
  return {key,ready,draw,swatch};
})();
