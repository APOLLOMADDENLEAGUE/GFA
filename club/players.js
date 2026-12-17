'use strict';
// The field renderer owns positioning, facing and possession. These atlases
// only supply art; no match state is advanced by a render or an image load.
const SevensPlayers=(()=>{
  const sheets=new Map(),strideFrames=new Map();
  const cell=280,columns=6;
  const regular=typeof SevensKit==='undefined'?null:SevensKit;
  const editions=typeof SevensEditions==='undefined'?null:SevensEditions;
  function original(u){
    if(u.skin==='eclipse')return 'eclipse';
    // The illustrated #11 wears the Pink Kangaroos home kit. Keep purchased
    // gear, away colours and every other edition on the customisable rig.
    if(u.editionId==='I:csn'&&!u.skin&&u.num==='11'&&u.team==='pink-kangaroos'&&
      u.kit==='#ff0066'&&!u.goldCleats&&Object.keys(u.gear||{}).every(k=>k==='visor'&&u.gear[k]==='clear'))return 'csn';
  }
  function key(u){
    return original(u)||u.skin||regular?.key(u);
  }
  function sheet(id){
    if(!sheets.has(id)){
      const img=new Image(),entry={img,loaded:false,waiting:new Set()};
      sheets.set(id,entry);
      img.decoding='async';
      // Some engines report the image dimensions before they have decoded
      // the pixels. Don't cache an empty stride on the first visit.
      img.onload=()=>{
        entry.loaded=img.naturalWidth===cell*columns&&img.naturalHeight===cell*4;
        const waiting=entry.waiting;entry.waiting=null;
        if(entry.loaded)for(const draw of waiting)draw();
      };
      img.onerror=()=>{entry.waiting=null};
      img.src='art/'+id+'-field.webp?v=1';
    }
    const entry=sheets.get(id);
    if(entry.loaded)return entry.img;
  }
  function ready(u,paint){
    const id=original(u);
    if(!id){
      regular?.ready(editions?.resolve(u)||u,paint);
      if(u.skin==='spot'||u.skin==='confidence'){
        const alternate=editions?.resolve({...u,awake:!u.awake});
        if(alternate)regular?.ready(alternate,()=>{});
      }
      return;
    }
    if(id&&!sheet(id))sheets.get(id).waiting?.add(paint);
  }
  function tile(c,img,index,x,y,w){
    c.drawImage(img,index%columns*cell,Math.floor(index/columns)*cell,cell,cell,x,y,w,w);
  }
  // Atlas row 3 ends with thigh and shin. Row 4 contains cleat, bent
  // arm, head, open jersey, jersey with a secured ball, and a sprint still.
  // Joint pivots are measured on the respective illustrations.
  const joints={
    csn:[[139,57,74],[150,44,62],[78,137,44],[75,68,66],[120,237,50],[145,255,71],[166,252,73]],
    eclipse:[[138,54,75],[154,52,61],[73,138,43],[76,67,66],[203,180,94],[159,212,91],[174,211,91]]
  };
  // One complete step per leg. Angles in degrees from vertical; toe
  // rolls off after ground contact and the heel folds up on recovery.
  const stride=[
    [36,10,0,0],[28,0,0,4],[16,-12,0,6],[3,-25,8,4],
    [-12,-34,25,0],[-26,-43,42,-4],[-34,-61,58,-8],[-32,-90,72,-10],
    [-19,-115,78,-10],[1,-123,70,-7],[25,-111,54,-3],[53,-84,38,1],
    [74,-57,22,1],[78,-30,7,-4],[68,-4,-5,-8],[52,13,-7,-7]
  ];
  const rad=Math.PI/180;
  function runner(img,id,f,held){
    const tag=id+(held?'+':'-')+f;
    if(strideFrames.has(tag))return strideFrames.get(tag);
    const b=document.createElement('canvas');
    b.width=320;b.height=272;
    const c=b.getContext('2d'),gold=id==='eclipse',parts=joints[id];
    c.translate(160,252);
    function joint(i,x,y,angle){
      const [ax,ay,size]=parts[i];
      c.save();c.translate(x,y);c.rotate(angle*rad);
      tile(c,img,16+i,-ax*size/cell,-ay*size/cell,size);
      c.restore();
    }
    const hip=-102+stride[f][3],phase=f*Math.PI/8;
    function leg(far){
      const [thigh,shin,foot]=stride[(f+(far?8:0))%16];
      const x=far?5:-5;
      const kx=x+Math.sin(thigh*rad)*49,ky=hip+Math.cos(thigh*rad)*49;
      const ax=kx+Math.sin(shin*rad)*46,ay=ky+Math.cos(shin*rad)*46;
      joint(0,x,hip,-thigh);
      joint(1,kx,ky,-shin-5);
      joint(2,ax,ay,foot);
    }
    const swing=Math.cos(phase+1.05),lean=18+Math.sin(phase*2)*2;
    const shoulder=hip-(gold?42:45);
    leg(true);
    joint(3,32,shoulder+1,-10-47*swing);
    leg(false);
    joint(held?6:5,0,hip+(gold?4:-3),lean);
    if(!held)joint(3,gold?1:0,shoulder,9+56*swing);
    joint(4,gold?27:24,hip-(gold?52:60),gold?5+Math.sin(phase*2)*3:9);
    strideFrames.set(tag,b);
    return b;
  }
  // Baseline-relative scale and horizontal corrections. The field point
  // stays under the hips on the plants, not the centre of the hair or arm.
  const offsets={
    csn:[[1.02,-.02],[.85,.02],[.91,.02],[.97,0],[.96,.07],[1.07,.03],[1.1,.03],[.87,.04],
      [1.02,.04],[1.16,0],[.96,.11],[1.09,0],[1.17,0],[1.09,0],[.96,0],[.98,0]],
    eclipse:[[1.04,.075],[.87,.04],[1.02,0],[1.03,.01],[1.02,0],[1.11,0],[1.1,0],[.96,.015],
      [.99,.01],[1.17,0],[1.01,.06],[1.08,0],[1.17,0],[1.1,0],[1.01,0],[.99,0]]
  };
  function draw(c,u,h,t,pose,held,dive,flip){
    const id=original(u);
    if(!id)return regular?.draw(c,editions?.resolve(u)||u,h,t,pose,held,dive,flip);
    const img=sheet(id);if(!img)return false;
    const f=(Math.floor(t*2)%16+16)%16;
    c.imageSmoothingEnabled=true;
    const unit=h/224;
    if(!dive&&pose==='run'){
      c.drawImage(runner(img,id,f,held),-160*unit,-252*unit,320*unit,272*unit);
      return true;
    }
    let i=held?2:0,dy=0;
    if(dive){i=held?12:9;dy=.035}
    else if(pose==='sky'||pose==='catch'){i=held?6:5;dy=-.035}
    else if(pose==='pass')i=held?3:4;
    else if(pose==='release')i=4;
    else if(pose==='celebrate')i=held?11:0;
    else if(pose==='huddle'||pose==='ready')i=held?2:1;
    else if(pose==='kick')i=f<4?15:f<12?10:4;
    else if(pose==='juke')i=held?7:13;
    else if(pose==='block'||pose==='swim'||pose==='spin')i=held?2:8;
    const [s,x]=offsets[id][i],size=h*s;
    // Flight poses have their centre of mass close to the ground.
    const ground=i===9?.725:i===12?(id==='csn'?.815:.778):i===8?(id==='csn'?.93:.95):i===1&&id==='eclipse'?.95:.99;
    tile(c,img,i,x*h-size/2,h*dy-size*ground,size);
    return true;
  }
  return {key,ready,draw,swatch:(c,u,slot)=>regular?.swatch(c,u,slot)};
})();
