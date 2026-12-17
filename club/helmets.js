'use strict';
// The twelve cells share a visor position and a neck pivot. Their decorative
// crests can extend outside the 144 px diameter of the underlying shell.
const SevensHelmets=(()=>{
  const cell=192,diameter=144;
  const shells=['team','glacier','carbon','royal','nova','falcon','comet','ronin','orca','circuit','ram','cherry'];
  const glass={
    clear:[180,219,236],black:[49,59,89],ice:[0,180,255],flare:[255,96,9],
    toxic:[170,255,10],rose:[255,52,127],violet:[150,82,255],chrome:[226,237,255],csn:[172,7,255]
  };
  const spectrum=[[136,41,255],[40,112,255],[0,255,247],[149,255,39],[255,184,52],[255,56,113]];
  const variants=new Map(),hair=new Map();
  let sheet,waiting=new Set(),decoded=false;

  function ready(callback){
    if(decoded){callback?.();return}
    if(!waiting)return;
    if(callback)waiting.add(callback);
    if(sheet)return;
    sheet=new Image();
    sheet.decoding='async';
    sheet.onerror=()=>{waiting=null};
    sheet.onload=()=>{
      const pending=waiting;
      waiting=null;
      if(sheet.naturalWidth!==cell*4||sheet.naturalHeight!==cell*3)return;
      decoded=true;
      pending.forEach(paint=>paint());
    };
    sheet.src='art/helmets.webp?v=1';
  }
  function canvas(w,h){
    const b=document.createElement('canvas');
    b.width=w;b.height=h;
    return b;
  }

  // Recolour only the pink dye. The steel fittings, whites, dark outlines
  // and the highlights on the dome keep their original shading.
  function colourTeam(data,accent,band){
    const dye=parseInt(accent.slice(1),16),trim=parseInt(band.slice(1),16);
    for(let y=0,i=0;y<cell;y++)for(let x=0;x<cell;x++,i+=4){
      if(!data[i+3])continue;
      const r=data[i],g=data[i+1],b=data[i+2];
      const badge=x>47&&x<88&&y>69&&y<95&&g>145;
      if(!badge&&r-g<10)continue;
      const col=badge?trim:dye;
      const light=badge?g*.25:g,shade=badge?g*.75/255:(r-g)/255;
      data[i]=light+(col>>16)*shade;
      data[i+1]=light+((col>>8)&255)*shade;
      const sheen=b-g-(r-g)*.42;
      data[i+2]=light+(col&255)*shade+(sheen>0?sheen*.3:0);
    }
  }
  // The original cyan glass stores the reflection in its red channel.
  // Keep that glint white, even through the dark Smoke visor.
  function colourGlass(data,visor){
    for(let y=92;y<129;y++)for(let x=101;x<163;x++){
      const i=(y*cell+x)*4;
      const r=data[i],g=data[i+1],b=data[i+2];
      if(g-r<9||b-r<9||g-b>64||b-g>64)continue;
      const k=((x+y*.4-146)/9)|0;
      const tone=visor==='prism'?spectrum[k<0?0:k>5?5:k]:
        visor==='sunset'?spectrum[y<105?5:y<115?4:3]:
        visor==='aurora'?spectrum[(Math.floor((x+y)*.07)%3)]:glass[visor];
      const shade=(g-r)/245;
      for(let j=0;j<3;j++)data[i+j]=r+tone[j]*shade;
    }
  }
  function helmet(u){
    const {shell,mask}=u.gear||{};
    const n=Math.max(0,shells.indexOf(shell==='ice'?'team':shell==='champion'?'carbon':shell));
    const csn=u.look==='prism';
    const lens=u.gear?.visor;
    const visor=csn&&(!lens||lens==='clear')?'csn':['prism','aurora','sunset'].includes(lens)||Object.hasOwn(glass,lens)?lens:'clear';
    const accent=csn?'#ff126b':u.accent||'#ff126b',band=csn?'#ffffff':u.band||'#ffffff';
    const id=[shell,mask,visor,n?'':accent+band].join('|');
    if(variants.has(id))return variants.get(id);
    const b=canvas(cell,cell),c=b.getContext('2d',{willReadFrequently:true});
    c.drawImage(sheet,n%4*cell,Math.floor(n/4)*cell,cell,cell,0,0,cell,cell);
    const pixels=c.getImageData(0,0,cell,cell);
    if(!n)colourTeam(pixels.data,shell==='ice'?'#2363ce':accent,shell==='ice'?'#9cffff':band);
    colourGlass(pixels.data,visor);
    c.putImageData(pixels,0,0);
    if(typeof SevensGear!=='undefined')SevensGear.helmet(c,shell,mask);
    if(variants.size>=64)variants.delete(variants.keys().next().value);
    variants.set(id,b);
    return b;
  }
  // Draw the locks on a coarser grid so they match the helmet's pixel art.
  function tails(twins){
    if(hair.has(twins))return hair.get(twins);
    const b=canvas(84,80),c=b.getContext('2d');
    const [ink,shade,body,lit,shine]=twins?
      ['#300d30','#940b46','#eb296a','#ff76b7','#ffe3ee']:
      ['#09081a','#19132e','#342352','#684380','#baa0ec'];
    c.translate(80,20);
    function lock(x,y,a,s){
      c.save();c.translate(x,y);c.rotate(a);c.scale(s,s);
      function stroke(color,width,x,y,...path){
        c.beginPath();c.moveTo(x,y);
        for(let i=0;i<path.length;i+=6)c.bezierCurveTo(...path.slice(i,i+6));
        c.lineWidth=width;c.strokeStyle=color;c.stroke();
      }
      c.beginPath();
      c.moveTo(6,4);c.bezierCurveTo(-22,-19,-20,29,-47,20);
      c.bezierCurveTo(-38,26,-34,27,-28,24);
      c.quadraticCurveTo(-30,28,-40,30);
      c.bezierCurveTo(-20,34,-17,22,-12,17);
      c.quadraticCurveTo(-12,20,-18,26);
      c.bezierCurveTo(-4,23,-10,10,6,10);
      c.closePath();c.fillStyle=shade;c.fill();c.strokeStyle=ink;c.lineWidth=2.6;c.stroke();
      stroke(body,6,0,5,-16,-1,-19,18,-29,21);
      stroke(lit,2,-2,2,-17,-5,-21,20,-32,21);
      stroke(shine,2,-11,3,-13,4,-15,6,-16,8);
      stroke(body,2,0,7,-14,9,-10,24,-30,28);
      stroke(lit,1,-13,14,-16,19,-20,23,-24,24);
      stroke(ink,6,-4,-1,-5,4,-5,5,-8,10);
      stroke('#ffc24d',3,-4,-1,-5,4,-5,5,-8,10);
      c.fillStyle='#fffee0';c.fillRect(-6,0,2,3);
      c.restore();
    }
    if(twins)lock(-16,12,-.52,.9);
    lock(-25,twins?0:4,twins ? .18 : 0,twins ? .91 : 1.08);
    hair.set(twins,b);
    return b;
  }
  function locks(c,x,y,size,angle,twins){
    c.save();c.translate(x,y);c.rotate(angle);
    c.imageSmoothingEnabled=false;
    c.drawImage(tails(twins),-80*size/64,-20*size/64,84*size/64,80*size/64);
    c.restore();
  }
  function draw(c,u,x,y,size,angle=0){
    if(!decoded){ready();return false}
    const head=helmet(u);
    const twins=u.look==='twintail';
    if(twins||u.look==='ponytail'||u.model==='female')locks(c,x,y,size,angle,twins);
    c.save();c.translate(x,y);c.rotate(angle);
    const w=size*cell/diameter;
    c.imageSmoothingEnabled=true;c.imageSmoothingQuality='medium';
    c.drawImage(head,-w/2,-w/2,w,w);
    c.restore();
    return true;
  }
  return {draw,hair:locks,ready,loaded:()=>decoded};
})();
