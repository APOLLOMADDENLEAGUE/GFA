'use strict';
// Stadium ownership follows your account. Finishes and camera settings are device-local.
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
  worlds.push(...SevensDestinations.list);
  for(const world of worlds)world.src='art/venues/'+world.id+'.webp?v=1';
  const find=id=>worlds.find(w=>w.id===id);
  let selected=worlds[0];
  try{selected=find(localStorage.getItem(storage))||selected}catch{}
  const member=()=>typeof me==='undefined'?null:me;
  const accountHas=key=>member()?.items?.includes(key);
  const unlocked=w=>w&&(!w.price||accountHas('venue:'+w.id));
  let forced;
  const force=id=>{forced=find(id)};
  function home(){
    const saved=find(member()?.venue);
    return unlocked(saved)?saved:unlocked(selected)?selected:worlds[0];
  }
  const finishes={original:'Original',midnight:'Midnight',winter:'Winter',aurora:'Aurora'};
  const styleKey=()=>storage+'-style-'+(member()?.id||'guest');
  const validStyle=key=>Object.hasOwn(finishes,key)&&(key!=='aurora'||accountHas('stadium:aurora'));
  let cachedStyle;
  function finish(){
    let key;
    try{key=localStorage.getItem(styleKey())}catch{key=cachedStyle}
    return validStyle(key)?key:'original';
  }
  function dress(world,mode){
    if(mode==='winter')return {...world,mode,turf:['#355971','#426780'],light:'#a3f2ff',ink:'#f4ffff'};
    if(mode==='midnight')return {...world,mode,turf:['#112748','#143356'],light:world.accent,ink:'#cdf0ff'};
    if(mode==='aurora')return {...world,mode,turf:['#113b4b','#214560'],light:'#81ffdd',ink:'#e1fff9'};
    return world;
  }
  const info=()=>dress(forced||home(),forced?'original':finish());
  let wide=true;
  try{wide=localStorage.getItem('gfa-sevens-view')!=='close'}catch{}
  const camera=()=>wide?'Wide':'Close';
  function switchCamera(button){
    wide=!wide;
    button.textContent='Camera • '+camera();
    try{localStorage.setItem('gfa-sevens-view',wide?'wide':'close')}catch{}
  }
  function feature(w){
    const owned=unlocked(w),live=home()===w;
    const label=live?'Home field':owned?'In locker':'Preview';
    return `<div class="sv-destination" style="--zone:${w.accent}" data-preview="${w.id}">
      <img alt="" src="${w.src}"><canvas aria-hidden="true"></canvas>
      <div><small>${w.area} &nbsp; / &nbsp; ${label}</small><strong>${w.name}</strong></div></div>
      <div class="sv-next"><p class="sv-local-view">${w.detail}</p>
        ${owned?'':member()?`<button class="sv-main" data-s="venue-buy" data-v="${w.id}">Unlock &amp; equip · ${w.price} G</button>`:
         `<button class="sv-main" data-s="login">Sign in to unlock · ${w.price} G</button>`}</div>`;
  }
  function styles(){
    return `<div class="sv-venue-heading">Turf finish<span>Saved on this device</span></div>
      <div class="sv-fields">${Object.entries(finishes).map(([id,title])=>
      `<button data-s="venue-style" data-v="${id}" aria-pressed="${id===finish()}" ${validStyle(id)?'':'disabled'}>
        <i aria-hidden="true"></i>${title}${validStyle(id)?'':'<small>1,500 RP</small>'}</button>`).join('')}</div>`;
  }
  function picker(full=false){
    const current=home(),available=worlds.filter(unlocked);
    const options=full?worlds:available.length<=3?available:[current,...available.filter(w=>w!==current)];
    if(full)requestAnimationFrame(mount);
    return `<section class="sv-venues${full?' sv-tour':''}" aria-label="Stadium selection">
      ${full?`<div class="sv-showcase" aria-live="polite">${feature(current)}</div>`:'<div class="sv-venue-heading">Stadium<button data-s="mode" data-v="stadiums">Browse all nine ›</button></div>'}
      <div class="sv-places">${options.map(w=>`<button type="button" data-s="venue" data-v="${w.id}" aria-pressed="${w===current}" style="--zone:${w.accent}">
        <img alt="" loading="lazy" src="${w.src}"><span><small>${w.area}</small><strong>${w.name}</strong></span>
        <i aria-hidden="true">✓</i>${unlocked(w)?'':`<b>${w.price} G</b>`}</button>`).join('')}</div>
      ${full?styles()+'<p>Unlock once with play-only GFA coins. Each coach sees their own home field. Special modes can set the venue for a game. Wind and footing stay the same for everyone.</p>':''}
    </section>`;
  }
  // Animate only the featured panorama and stop as soon as the tour closes.
  function mount(){
    const el=document.querySelector('#sevens .sv-destination');
    if(!el?.dataset?.preview||el.dataset.mounted)return;
    el.dataset.mounted='1';
    const world=dress(find(el.dataset.preview),finish()),canvas=el.querySelector('canvas');
    const c=canvas.getContext('2d'),img=el.querySelector('img'),tile=surface(world);
    const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
    let last=-Infinity;
    function paint(now){
      if(!canvas.isConnected||el.closest('[hidden]'))return;
      if(!reduce)requestAnimationFrame(paint);
      if(now-last<42||!img.naturalWidth)return;
      last=now;
      const w=Math.min(1440,Math.round(el.clientWidth*1.5));
      if(!w)return;
      const h=Math.round(w*el.clientHeight/el.clientWidth);
      if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
      const width=Math.max(w,h*3),x=(w-width)/2,y=(h-width/3)*.32;
      scene(c,img,w,h);
      SevensDestinations.skyline(c,world.id,{x,y,width,height:width/3},now,world.mode);
      const edge=h*.814;
      c.drawImage(tile,0,edge,w,h-edge);
      c.strokeStyle=world.ink+'aa';c.lineWidth=2;
      c.beginPath();c.moveTo(0,edge);c.lineTo(w,edge);
      for(let n=-7;n<8;n++){c.moveTo(w*(.5+n/13),edge);c.lineTo(w*(.5+n/9),h)}
      c.stroke();
    }
    if(img.complete)paint(performance.now());else img.addEventListener('load',()=>paint(performance.now()),{once:true});
    if(reduce&&typeof ResizeObserver!=='undefined'){
      const resize=new ResizeObserver(()=>{
        if(!canvas.isConnected||el.closest('[hidden]')){resize.disconnect();return}
        last=-Infinity;paint(performance.now());
      });
      resize.observe(el);
    }
  }
  // Do not rebuild the form on a camera or venue switch. It may hold a room code.
  function preview(node,w){
    for(const b of node.querySelectorAll('[data-s="venue"]')){
      b.setAttribute('aria-pressed',String(b.dataset.v===home().id));
      b.classList.toggle('sv-sample',b.dataset.v===w.id&&!unlocked(w));
    }
    const featurePanel=node.querySelector('.sv-showcase');
    if(featurePanel){
      featurePanel.innerHTML=feature(w);
      mount();
    }
  }
  async function choose(node,id){
    const w=find(id);
    if(!w)return;
    const form=node.querySelector('.sv-venues');
    if(unlocked(w)){
      if(member()){
        if(busy)return;
        if(member().venue!==id)await action('venue',{id,buy:false});
      }else{
        selected=w;
        try{localStorage.setItem(storage,id)}catch{}
      }
    }
    if(form&&!form.isConnected)return;
    preview(node,w);
    const panel=node.querySelector('.sv-showcase');
    if(panel&&panel.getBoundingClientRect().top<0)panel.scrollIntoView({block:'center'});
  }
  async function buy(node,id,show){
    const w=find(id);
    if(!w||!member()||busy||unlocked(w))return;
    if(!confirm('Unlock '+w.name+' for '+w.price+' play coins and make it your home field?'))return;
    await action('venue',{id,buy:true});
    if(node.querySelector('.sv-tour'))show();
    toast('Home field • '+w.name);
  }
  function style(node,id){
    if(!validStyle(id))return;
    cachedStyle=id;
    try{localStorage.setItem(styleKey(),id)}catch{}
    for(const b of node.querySelectorAll('[data-s="venue-style"]'))b.setAttribute('aria-pressed',String(id===b.dataset.v));
    const w=find(node.querySelector('.sv-destination')?.dataset.preview)||home();
    preview(node,w);
    node.querySelector('.sv-showcase')?.scrollIntoView({block:'center'});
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
  function horizon(c,img,world,w,h,pan,weather,now){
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
    SevensDestinations.skyline(c,world.id,{x,y:0,width,height:h/.56},now,world.mode);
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
    const key=world.id+':'+world.mode;
    if(textures.has(key))return textures.get(key);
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
    SevensDestinations.inlay(c,world.id,w,h,rand,r);
    if(world.mode==='winter'||world.id==='valhalla'){
      for(const top of [0,h])for(let x=0;x<w;x+=2){
        const depth=rand(13)+7+6*Math.cos(x/16);
        r(x,top,2,top?-depth:depth,'#dbfaff80');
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
    if(textures.size>=3)textures.delete(textures.keys().next().value);
    textures.set(key,tile);
    return tile;
  }
  return {wide:()=>wide,camera,switchCamera,info,current:()=>info().id,force,picker,choose,buy,style,scene,horizon,surface};
})();
window.SevensVenues=SevensVenues;
