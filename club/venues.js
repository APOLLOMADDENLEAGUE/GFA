'use strict';
// Stadium selection is a local broadcast preference, like key bindings.
// Match state, weather, clocks and the dimensions of the pitch stay on the server.
const SevensVenues=(()=>{
  const storage='gfa-sevens-venue';
  const worlds=[
    {id:'classic',name:'Sunset Park',area:'Miami',accent:'#ffbd55',sky:'#a3416e',
     turf:['#146748','#177452'],ink:'#e3ffdc',light:'#faffcb',
     detail:'A sunset skyline, floodlit grass and open stands. Watch the turf turn slick in a downpour or white in a blizzard.'},
    {id:'moon',name:'Lunar Bowl',area:'The Moon',accent:'#9dbdff',sky:'#0b143b',
     turf:['#394d78','#405680'],ink:'#e0f4ff',light:'#a2caff',
     detail:'Play beneath Earth on a cratered lunar field. Rain appears as meteor streaks and snow kicks up clouds of moon dust.'},
    {id:'reef',name:'Coral Dome',area:'Underwater',accent:'#56ffdf',sky:'#065279',
     turf:['#075569','#086373'],ink:'#ccfff7',light:'#73fffe',
     detail:'The glass dome looks out on a living reef. Currents, bubbles and marine snow follow the changing forecast.'}
  ];
  for(const world of worlds)world.src='art/venues/'+world.id+'.webp?v=1';
  const find=id=>worlds.find(w=>w.id===id);
  let selected=worlds[0];
  try{selected=find(localStorage.getItem(storage))||selected}catch{}
  let wide=true;
  try{wide=localStorage.getItem('gfa-sevens-view')!=='close'}catch{}
  const camera=()=>wide?'Wide':'Close';
  function switchCamera(button){
    wide=!wide;
    button.textContent='Camera • '+camera();
    try{localStorage.setItem('gfa-sevens-view',wide?'wide':'close')}catch{}
  }
  function select(id){
    const world=find(id);
    if(!world)return;
    selected=world;
    try{localStorage.setItem(storage,id)}catch{}
  }
  // Keep click targets intact when changing venues. Rebuilding the setup form
  // here would also lose a private room code or reset the selected entry.
  function picker(full=false){
    return `<section class="sv-venues${full?' sv-tour':''}" aria-label="Stadium selection">
      ${full?'<div class="sv-destination"><img src="'+selected.src+'" alt=""><div><small>'+selected.area+'</small><strong>'+selected.name+'</strong></div></div>':'<div class="sv-venue-heading">Stadium<span>Choose your view</span></div>'}
      <div class="sv-places">${worlds.map(w=>`<button type="button" data-s="venue" data-v="${w.id}" aria-pressed="${w===selected}" style="--zone:${w.accent}">
        <img alt="" src="${w.src}"><span><small>${w.area}</small><strong>${w.name}</strong></span><i aria-hidden="true">✓</i></button>`).join('')}</div>
      ${full?'<p class="sv-local-view">'+selected.detail+'</p><p>Saved on this device for all modes. Online, each coach picks their own view. Wind and footing are shared.</p>':''}
    </section>`;
  }
  function choose(node,id){
    select(id);
    for(const b of node.querySelectorAll('[data-s="venue"]'))b.setAttribute('aria-pressed',String(b.dataset.v===selected.id));
    const image=node.querySelector('.sv-destination');
    if(image){
      image.querySelector('img').src=selected.src;
      image.querySelector('small').textContent=selected.area;
      image.querySelector('strong').textContent=selected.name;
      node.querySelector('.sv-local-view').textContent=selected.detail;
    }
  }

  // The banner and the end-zone view share a panorama. Keep the planet and
  // the whale shark in proportion even when the phone is vertical.
  function scene(c,img,w,h,x=.5){
    const dw=Math.max(h*img.width/img.height,w),dh=dw*img.height/img.width;
    const dx=Math.min(0,Math.max(w-dw,x*w-dw/2));
    c.drawImage(img,Math.round(dx),Math.round((h-dh)*.32),Math.ceil(dw),Math.ceil(dh));
  }

  // A wide sideline camera needs more scenery on its flanks than a phone.
  // Preserve the round center landmark and extend the grandstands on the sides.
  function horizon(c,img,world,w,h,pan,weather){
    if(!img){
      c.fillStyle=world.sky;c.fillRect(0,0,w,h);
      return;
    }
    const sw=img.width,sh=Math.round(img.height*.56);
    const natural=Math.round(h*sw/sh),width=Math.max(natural,Math.round(w*.49));
    const margin=Math.round((width*.34+width*.5-w*.5));
    const shift=Math.round(Math.min(Math.max(0,margin),w*.067)*pan);
    const x=Math.round((w-width)*.5)+shift;
    c.save();
    c.imageSmoothingEnabled=true;
    if(width===natural)c.drawImage(img,0,0,sw,sh,x,0,width,h);
    else{
      const flank=Math.round(sw*.34),mid=Math.round(natural*(1-2*flank/sw));
      const span=Math.floor((width-mid)/2);
      c.drawImage(img,0,0,flank,sh,x,0,span,h);
      c.drawImage(img,flank,0,sw-2*flank,sh,x+span,0,mid,h);
      c.drawImage(img,sw-flank,0,flank,sh,x+span+mid,0,width-span-mid,h);
    }
    for(const side of [-1,1]){
      const edge=side>0?x+width:x;
      const span=side>0?w-edge:edge;
      if(span<1)continue;
      c.save();c.translate(edge,0);c.scale(-1,1);
      c.drawImage(img,side>0?sw*.67:0,0,sw*.33,sh,side>0?-span:0,0,span,h);
      c.restore();
    }
    const fade=c.createLinearGradient(0,0,w,0);
    for(const [t,col] of [[0,'#020c28c4'],[.22,'#05163428'],[.5,'#05163400'],[.78,'#05163428'],[1,'#020c28c4']])fade.addColorStop(t,col);
    c.fillStyle=fade;c.fillRect(0,0,w,h);
    if(weather?.amount&&world.id==='classic'){
      c.globalAlpha=weather.amount*.55;c.fillStyle=weather.snow?'#c4dbff':'#16254b';c.fillRect(0,0,w,h);
    }
    c.restore();
  }
  // Cache one surface in world coordinates. Fine marks, wear and craters
  // must track the yard lines, including during a zoom or a replay.
  const textures=new Map();
  function surface(world){
    if(textures.has(world.id))return textures.get(world.id);
    const tile=document.createElement('canvas');
    tile.width=1440;tile.height=500;
    const c=tile.getContext('2d'),w=tile.width,h=tile.height;
    const moon=world.id==='moon',reef=world.id==='reef';
    let seed=27191;
    const rand=n=>{seed=Math.imul(seed,16807)>>>0;return Math.floor(n*seed/4294967296)};
    const r=(x,y,a,b,fill)=>{c.fillStyle=fill;c.fillRect(x,y,a,b)};
    for(let n=0;n<24;n++){
      r(n*60,0,60,h,world.turf[n%2]);
      for(let i=0;i<5;i++)r(n*60+i*12,0,6,h,'#030e2806');
    }
    if(moon){
      // Soft crater lips, thrown rock and concentric silver rims on regolith.
      for(let i=0;i<90;i++){
        const x=rand(w),y=rand(h),size=3+rand(i<16?32:8);
        for(const [z,color] of [[1,'#c4eaff28'],[-2,'#0a17344a'],[0,'#35476a90']]){
          c.beginPath();c.ellipse(x,y+z,size,size*.57,0,0,2*Math.PI);
          c.fillStyle=color;c.fill();
        }
        for(let k=0;k<7;k++)r(x+rand(size*3)-size,y+rand(size*2)-size,rand(3)+1,2,'#a4c2ee25');
      }
    }else if(reef){
      for(let i=0;i<130;i++){
        const x=rand(w),y=rand(h);
        for(let j=0;j<18;j++)r(x+rand(54),y+rand(14),1+rand(7),1,j%3?'#00dae713':'#00233929');
      }
    }
    for(let i=0;i<20200;i++){
      const x=rand(w),y=rand(h),col=i%3?'#081b3024':'#ecffde23';
      r(x,y,1+rand(reef?6:3),1,col);
      if(i%5===0)r(x+1,y-1,rand(3)+1,1,col);
      if(!reef&&!moon&&i%11===1)r(x+3,y-2,1,2,'#b3fa9828');
    }
    for(const edge of [0,1]){
      const y=edge?h:0,s=edge?-1:1;
      r(0,y,w,7*s,world.light+'43');
      for(let x=0;x<w;x+=16){
        r(x,y+s*9,8,s*2,world.light+'45');
        if(reef||moon)r(x,y+s*2,7,s*2,world.light);
      }
      for(let i=0;i<1700;i++){
        const x=rand(w),offset=rand(23);
        r(x,y+s*offset,1+rand(5),s*(1+rand(3)),i%2?'#02163130':world.light+'20');
      }
    }
    const light=c.createLinearGradient(0,0,0,h);
    for(const [n,col] of [[0,'#04112a82'],[.14,'#04142b10'],[.5,'#eeffef07'],[.85,'#00102812'],[1,'#04102399']])light.addColorStop(n,col);
    r(0,0,w,h,light);
    textures.set(world.id,tile);
    return tile;
  }
  return {wide:()=>wide,camera,switchCamera,info:()=>selected,current:()=>selected.id,picker,choose,scene,horizon,surface};
})();
window.SevensVenues=SevensVenues;
