'use strict';
// The field renderer owns positioning, facing and possession. These atlases
// only supply art; no match state is advanced by a render or an image load.
const SevensPlayers=(()=>{
  const sheets=new Map();
  const cell=280,columns=6;
  const regular=typeof SevensKit==='undefined'?null:SevensKit;
  const editions=typeof SevensEditions==='undefined'?null:SevensEditions;
  function original(u){
    if(u.skin==='eclipse')return 'eclipse';
    // The illustrated #11 wears the Pink Kangaroos home kit. Keep purchased
    // gear, away colours and every other edition on the customisable rig.
    if(u.editionId==='I:csn'&&!u.skin&&u.num==='11'&&u.team==='pink-kangaroos'&&
      u.kit==='#ff0066'&&!u.goldCleats&&Object.keys(u.gear||{}).every(k=>['stride','dance','aura'].includes(k)||k==='visor'&&u.gear[k]==='clear'))return 'csn';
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
    csn:[[139,57,74],[150,44,62],[90,150,44],[75,68,66],[120,237,50],[145,255,71],[166,252,73]],
    eclipse:[[138,54,75],[154,52,61],[86,154,43],[76,67,66],[203,180,94],[159,212,91],[174,211,91]]
  };
  const rad=Math.PI/180;
  function runner(c,near,far,img,id,held){
    if(!near.kick&&!near.delivery&&id==='eclipse'&&typeof SevensPersonality!=='undefined')near=SevensPersonality.stride({skin:id},near);
    const gold=id==='eclipse',parts=joints[id];
    function joint(i,x,y,angle){
      const [ax,ay,size]=parts[i];
      c.save();c.translate(x,y);c.rotate(angle*rad);
      tile(c,img,16+i,-ax*size/cell,-ay*size/cell,size);
      c.restore();
    }
    const {hip,swing,lean,nod,neck}=near;
    function leg(p,x){
      joint(0,x,hip,-p.thigh);
      joint(1,x+p.kx,p.ky,-p.shin-5);
      joint(2,x+p.x,p.y,p.toe);
    }
    const shoulder=hip-(gold?42:45),reach=near.kick||near.delivery?(lean-17)*.79:0;
    leg(far,4);
    joint(3,32+4*swing+reach,shoulder+1-swing,1-57*swing);
    SevensStride.shade(c);
    leg(near,-4);
    joint(held?6:5,0,hip+(gold?4:-3),lean);
    if(near.delivery)SevensStride.throwArm(c,near.delivery,reach,shoulder,66,66,()=>joint(3,0,0,0));
    else if(!held)joint(3,(gold?1:0)-4*swing+reach,shoulder+swing,6+61*swing);
    joint(4,(gold?27:24)+neck,hip-(gold?52:60)-(near.kick||near.delivery?0:neck),gold?nod-1:nod+3);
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
    if(!dive&&pose==='deliver'&&u.qbMotion){
      if(typeof SevensStride==='undefined')return false;
      SevensStride.deliver(c,u.qbMotion,h,(pen,near,far)=>runner(pen,near,far,img,id,false));
      return true;
    }
    if(!dive&&(pose==='kick'||pose==='punt')){
      if(typeof SevensStride==='undefined')return false;
      SevensStride.kick(c,t,h,pose,(pen,near,far)=>runner(pen,near,far,img,id,false));
      return true;
    }
    if(!dive&&pose==='run'){
      if(typeof SevensStride==='undefined')return false;
      SevensStride.draw(c,t,h,id+(held?'+':'-'),(pen,near,far)=>
        runner(pen,near,far,img,id,held),u.gear?.stride);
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
    const [s,x]=offsets[id][i],size=h*s;
    // Flight poses have their centre of mass close to the ground.
    const ground=i===9?.725:i===12?(id==='csn'?.815:.778):i===8?(id==='csn'?.93:.95):i===1&&id==='eclipse'?.95:.99;
    tile(c,img,i,x*h-size/2,h*dy-size*ground,size);
    return true;
  }
  return {key,ready,draw,swatch:(c,u,slot)=>regular?.swatch(c,u,slot)};
})();
