'use strict';
// All art is painted on integer grids. A sprite atlas is cached per uniform.
const Stadium=(()=>{
  const ink='#0b1028',white='#fffbe7',colors=['#ffdd45','#81faff','#ff9abc','#c6ff75','#ff996e','#c296ff'];
  const bound=(v,a,b)=>Math.max(a,Math.min(b,v));
  const mix=(a,b,f)=>a+(b-a)*f;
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
  function riftHead(c,key,active,f){
    const {box:r,beam:l,disk:d}=toolbox(c);
    const dark='#08051a',aqua='#54ffef',pink='#ff31ab',gold='#ffbf30';
    if(key==='spot'){
      const a=active?dark:'#fbfbff',b=active?'#fffefe':'#060512';
      if(active)for(let j=0;j<6;j++){
        const y=-24-j*3,w=-14-j*2;
        l(-2,y,w,y+(j%2?5:-5),3,j%2?pink:aqua);
        l(-2,y,w,y+(j%2?4:-4),2,dark);
      }
      d(0,-36,9,active?pink:ink);d(0,-36,8,active?aqua:'#a6aac7');d(1,-36,7,a);
      r(-5,-38,12,12,a);r(-3,-29,9,3,a);d(4,-35,5,b);d(2,-37,4,b);
      if(active)for(let i=0;i<32;i++){
        const t=i*.38+f*.6;r(4+Math.cos(t)*i/8,-35+Math.sin(t)*i/8,2,1,dark);
      }
      d(-4,-40,1,b);d(-5,-31,2,b);d(3,-28,1,b);
    }else if(key==='world'){
      d(0,-36,11,ink);d(0,-36,10,'#92ffff');d(0,-35,9,'#146eef');d(1,-37,7,'#10b3ff');
      for(const [x,y,w,h] of [[-7,-41,7,4],[-5,-37,4,2],[-3,-35,5,4],[-2,-32,2,4],[4,-41,4,5],[2,-38,4,2],[5,-33,3,2]]){
        r(x,y,w,h,'#52e78c');r(x,y,w,1,'#bef96a');
      }
      r(-6,-43,6,1,white);r(2,-34,6,1,white);
      l(-14,-31,-6,-31,1,aqua);l(-6,-31,10,-36,1,white);l(10,-36,14,-40,1,aqua);
    }else if(key==='sandal'){
      for(const [w,b] of [[10,ink],[9,'#f96327'],[7,'#ffce75']]){
        d(0,-37,w,b);r(-w+1,-37,w*2-1,12,b);d(0,-26,w-2,b);
      }
      for(let j=-6;j<8;j+=3)d(j,-39+Math.abs(j)*.35,1,'#e68939');
      for(const x of [-9,9]){
        l(0,-36,x,-27,5,ink);l(0,-36,x,-27,3,'#eb3619');l(0,-37,x,-28,1,'#fff896');
      }
      d(0,-36,2,white);
    }else if(['creator','glitch','chazz'].includes(key)){
      const z=key==='chazz'?gold:aqua;
      d(0,-36,10,ink);d(0,-36,9,z);d(1,-35,8,'#24345e');
      r(-4,-38,15,9,ink);r(-1,-36,10,2,z);
      if(key==='creator'){
        r(2,-38,2,7,aqua);r(6,-32,3,1,aqua);
        l(-10,-43,-5,-48,2,z);l(-5,-48,9,-48,2,z);l(9,-48,12,-44,2,z);
        for(let j=0;j<3;j++)r(-16-j*2,-39+j*6,3,3,z);
      }else if(key==='glitch'){
        for(let j=0;j<10;j++)r(-18+(f+j*7)%11,-44+2*j,4+(j%6),2,j%2?pink:aqua);
        r(-8,-35,12,1,pink);r(5,-32,10,2,aqua);r(6,-40,7,2,pink);
      }else{
        l(-5,-37,-18,-41,3,z);l(-5,-34,-14,-35,2,white);
        l(-3,-43,3,-39,3,z);l(3,-39,9,-42,2,z);
      }
    }else{
      d(0,-35,9,ink);r(-7,-41,15,13,'#ec995f');r(-4,-40,12,10,'#ffc084');
      r(0,-35,2,2,ink);r(6,-35,2,2,ink);r(3,-30,4,1,'#8e4140');
      if(key==='confidence'){
        const z=active?'#77fc27':dark;
        for(let i=-3;i<=3;i++){
          const x=i*3,y=(active?-51:-45)+Math.abs(i);
          l(i*2,-39,x-(active?0:3),y,3,ink);l(i*2,-38,x-(active?0:3),y+1,2,z);
          l(i*2,-38,i*2,-42,3,z);
        }
        r(-8,-41,6,9,z);r(2,-40,2,4,z);r(0,-36,3,1,z);
      }else if(key==='banned'){
        for(let j=-3;j<4;j++){
          const y=-43+Math.abs(j)*1.3;
          d(j*3,y,3,'#b2631d');d(j*3,y-1,2,gold);r(j*3-1,y-2,2,1,white);
        }
        d(-7,-35,3,gold);r(-1,-37,4,1,ink);
      }else if(key==='viking'){
        for(let i=-1;i<=1;i+=2){
          l(i*7,-39,i*15,-41,6,ink);l(i*15,-41,i*17,-47,4,ink);
          l(i*7,-39,i*15,-41,4,'#ffc564');l(i*15,-41,i*17,-47,2,white);
        }
        d(0,-39,9,ink);d(0,-39,8,'#7999be');r(-8,-36,18,5,ink);
        r(-8,-39,18,2,white);r(2,-46,2,13,'#e6faff');r(0,-35,2,1,aqua);r(6,-35,2,1,aqua);
        for(let j=-3;j<=3;j++)l(j*2,-30,1+j,-21-Math.abs(j)*2,3,j%2?'#cb5720':'#ff9335');
      }else{
        r(-7,-43,14,6,ink);r(-10,-40,5,9,'#3b3f62');r(-9,-42,2,9,'#ec4551');
        l(-7,-33,3,-29,2,ink);r(3,-31,6,3,ink);r(7,-30,2,1,pink);
      }
    }
  }
  const skins={...rift,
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
  function uniform(tid,away,gear={},number=7,ovr,skin){
    const t=team(tid),custom=skins[skin];
    const [kit,band,pants,accent,glass]=custom||[away?'#f0f7ff':t.color,away?t.color:(t.trim||'#ffffff'),away?t.color:'#edf6ff',t.color];
    return {team:tid,kit,band,pants,accent,glass,skin,gear:custom?{}:gear,num:String(number===100?1:number||7).slice(-2),goldCleats:ovr>=99};
  }

  // Original pixel masks are anchored to the moving helmet joint. A dot is clear.
  const masks={
    reaper:[
      '.........kkkkkk........',
      '.......kkPPppppkk......',
      '......kPVppppppppk.....',
      '.....kVPppppppppppk....',
      '....kVpppppkkkkkpppk...',
      '...kPppppkkwwWWWkkpk...',
      '...kPpppkwWWWWWWWWkk...',
      '..kPpppkwWWWWWWWWWWk...',
      '..kppppkwWWWWWWWWWWk...',
      '..kpppkkwkkkkWWWkkkk...',
      '.kPpppkkwkCCkkWkkCCk...',
      '.kPpppkkwkkkkWWWkkwk...',
      '.kpppppkwWWWkkWkWWWk...',
      'kppppppkkwwWkkWkWwk....',
      'kpppppppkkwWWWWWWk.....',
      'kpppkppppkwWkWkWkk.....',
      'kppkkkpppkkwwwwwkpk....',
      'kpk..kppppkkkkkkpppk...',
      'kk..kVpppppkkkppppppk..',
      '...kkPPpppppppPPkkkkk..',
      '...kpppkkkkkkkkk.......'],
    bullfrog:[
      '....kkkkk......kkkkk....',
      '...kBBLLLk....kBLLLLk...',
      '..kBLWWWLBkkkkBLWWWLLk..',
      '..kLWWkkWWLBBBLWWkkWWLk.',
      '..kLWWkWkWLBBBLWWkWkWLk.',
      '..kLLWkkWLLBBBLWWkkWLLk.',
      '.kBLBLLLBBLLLLLBLLLLBBk.',
      '.kBLBBBBBLLLLLLLBBBBBBk.',
      'kBBBBBBBBBBBBBkBBBkBBBBk',
      'kBBBBBLBBBBBBBBBBBBBLLBk',
      'kBBBgggBBBBBBBBBBBBBBBBk',
      'kgggBBkkkkkkkkkkkkkkkkk.',
      '.kggBBBBBkkkkkRRRRRRkk..',
      '..kggBLLLBBBBBkkkkkkk...',
      '...kgBLLLYYYYYYYYYYk....',
      '....kgBBLLLYYYYYYkk.....',
      '.....kkgBBBBBBBkk.......',
      '.......kkkkkkkk.........'],
    eclipse:[
      '..kk.............kkk.......',
      '..kYk..........kkYYk.......',
      '..kYYk........kYYOk........',
      '..kYOOk.....kkYOOkkkkkk....',
      '...kYOOkk.kkYYYOOOYYYk.....',
      '...kYOrOOkkWYOYYYYOOk......',
      '....kOOOOkYWYOOOkkkk.......',
      '....krrOOkkWOOOOOYYYkk.....',
      '...krOOrrkYWOYYYYYOOOOk....',
      '...kOYYOrrkWYOkWWWWkkk.....',
      '...krOOkOOkkYOkWWkkWWk.....',
      '..krOOkkRROkWOkWWkkWWkk....',
      '..kOOrrkkRkkWYOkWWWkYYYkk..',
      '..kOrOOrrrkkWOOYYYYYYYYOOk.',
      '..krrrOOrrkYWOOOkkkkkkkkkk.',
      '...krkYkkkkkYOOOOOOOOk.....',
      '...krkYYkYkkWOOOkkkkk......',
      '....krkkrkkkYOOOk..........',
      '.....krOOrrkWOOkk..........',
      '......kkkkkkkkk............'],
    jbx:[
      '.........kkgkk.......',
      '........kgGGk........',
      '........kgGkk........',
      '.....kkkkggkkkkk.....',
      '...kkorrrooorrrrkk...',
      '..korroOOYOOOorrook..',
      '.koroOYYOOOYOOorOook.',
      '.krOOYoOOOOOOOorOook.',
      'kroOOookkOOOOookkOork',
      'krOOOookkkkOookkkOork',
      'kroOOookYYkkokYYkOork',
      'kroOOookkkkOookkkOork',
      'kroOOoOOOOOOkOOOooork',
      'kroOooOkOOOkkkOOkOork',
      '.kroOookkkOOOOkkkoork',
      '.kroOookYYkkkkYYkorok',
      '..kroookkkYYkYkkorok.',
      '...krooorokkkkroork..',
      '....kkrrrooorrrrkk...',
      '......kkkkkkkkkk.....'],
    gunslinger:[
      '..kkk...........kkk....',
      '.khhk..........khhk....',
      'khHk...........kHhk....',
      'khHhk...........kHhk...',
      'khHHhkkkkkkkkkkkkHhk...',
      '.khHHhHhkwWWWWkwHhk....',
      '..kkhHHkwWWWWWWwkk.....',
      'kkwwkkkwWWWWWWWWWk.....',
      'kwWwwwwWWWWwwWWWWwk....',
      '.kkkkwwWWWkkkkWWkwk....',
      '....kwwWWwkYkWWWWwk....',
      '....kwwWWwwwwWWWWWwk...',
      '....kwwwwwwWWWWwhhhhk..',
      '.....kwwwwwWWWwhhkhkk..',
      '.....kwwwwwwWwwhhhhhk..',
      '......kwwwwwkkkkkkkk...',
      '.......kkwwwwwwkk......',
      '.........kwwwwk........',
      '.........kwWwk.........',
      '..........kwk..........',
      '...........k...........'],
    kenny:[
      '......kkk.kkk.......',
      '.....krRRkRRRk......',
      '....kRrrrrrrkk......',
      '....krrkbbbbbkk.....',
      '....krkbCCCCCCbk....',
      '....kkbCCWWCCCCbk...',
      '....kbCCCCkkkkCCk...',
      '....kbCCCkWWWkCbk...',
      '....kbCCCkWkkkCkkk..',
      '....kbbCCkWkkkkoOOk.',
      '....kbbCCCkkkOYYYYOk',
      '.....kbbbCCCkOooooOk',
      '.....khhbbCkRkkkkkk.',
      '....khHhhhkRRRk.....',
      '...khhHHhhkrRRk.....',
      '..khhHHHhhkrrk......',
      '.kkhhhHHhhHkk.......',
      '...kkkhhhkk.........',
      '......kkk...........']
  };
  const palette={P:'#613997',p:'#291748',V:'#ac89ff',B:'#1fbb50',L:'#92ee51',k:ink,W:'#fffbee',w:'#acbbce',H:'#e6b276',h:'#916049',b:'#246894',C:'#62d6eb',
    Y:'#fff375',O:'#ffa018',o:'#ed5809',r:'#922425',R:'#ff3342',g:'#4e6b28',G:'#8cc543'};
  function costume(c,skin,f){
    const {box:r,beam:l,disk}=toolbox(c);
    if(masks[skin]){
      const rows=masks[skin],x=-Math.floor(rows[0].length/2),y=skin==='kenny'?-44:-46;
      rows.forEach((row,i)=>[...row].forEach((v,j)=>{if(palette[v])r(x+j,y+i,1,1,palette[v])}));
      return;
    }
    const gold='#ffc018',lemon='#fff395',aqua='#5effff';
    function crown(x,y){
      r(x-1,y+2,9,4,ink);
      for(const i of [0,3,6]){
        r(x+i-1,y+(i===3?-1:0),3,4,ink);
        r(x+i,y+(i===3?0:1),1,3,lemon);
      }
      r(x,y+3,7,2,gold);r(x+3,y+3,1,1,'#f3204f');r(x,y+4,7,1,'#ed8218');
    }
    if(skin==='mai'){
      crown(-12,-44);crown(5,-44);crown(-3,-47);
    }
    if(skin==='shaq'||skin==='sparks'){
      // Swept wave crest, foam and a luminous sea crown.
      for(const [x,y,n] of [[-7,-34,7],[-5,-39,6],[0,-40,5],[-9,-30,4]]){
        disk(x,y,n,ink);disk(x,y,n-1,'#005598');disk(x-1,y-1,n-3,'#0cc7f0');
      }
      l(-5,-44,-14,-42,3,'#99ffff');l(-15,-41,-16,-38,2,aqua);
      l(-5,-40,-13,-37,3,'#3cebee');l(-4,-35,-13,-30,2,'#69ffff');
      r(-15,-32+(f%2),2,2,white);r(-17,-36,1,2,aqua);
      if(skin==='shaq'){
        r(-3,-39,12,4,gold);
        for(const x of [-3,2,7]){
          const y=x===2?-47:-44;
          r(x-1,y,4,-37-y,ink);r(x,y+1,2,-38-y,gold);r(x,y+1,1,3,lemon);
        }
        r(-3,-39,12,1,lemon);disk(3,-37,2,'#047ea8');disk(3,-37,1,aqua);
        r(2,-34,8,2,aqua);r(5,-34,3,1,white);
      }else{
        // Road Runner plumage, eye stripe and beak on the other half.
        l(2,-38,9,-44,6,ink);l(2,-38,9,-44,4,'#ff103d');l(3,-38,12,-40,3,'#eb1444');
        r(0,-40,8,12,'#6725c1');r(1,-36,10,6,ink);r(4,-35,5,3,white);r(6,-35,2,3,ink);
        r(6,-32,10,4,ink);r(7,-32,7,2,gold);r(6,-30,5,1,'#ff8121');r(1,-29,5,2,'#d71948');
      }
    }
    if(skin==='quan'){
      r(-8,-36,16,7,ink);r(-8,-34,8,2,'#606f96');
      for(const x of [2,9]){
        disk(x,-33,4,ink);disk(x,-33,3,'#d3e6fc');disk(x,-33,2,'#015eb4');
        r(x-1,-34,2,2,'#97fbff');r(x,-32,2,1,'#153476');
      }
      r(-8,-39,18,2,'#fff359');r(0,-41,2,2,'#1866cb');
    }
    if(skin==='mvp'||skin==='dootmean'||skin==='icczz'){
      const light=skin==='dootmean'?aqua:lemon;
      for(let j=0;j<3;j++){
        r(-11-j*2,-36+j*3,7+j*2,2,ink);r(-10-j*2,-36+j*3,6+j*2,1,light);
      }
      r(2,-34,8,1,light);r(-4,-42,8,1,light);
      r(-10,-43+f%3,5,1,light);r(-8,-45+f%3,1,5,light);
    }
  }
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
  function sprite(u,f=0,pose='run',held=false){
    const id=[u.skin,u.awake,u.kit,u.band,u.pants,u.accent,u.num,u.gear.shell,u.gear.visor,u.gear.gloves,u.gear.sleeves,u.gear.cleats,u.goldCleats,f,pose,held].join('|');
    if(atlas.has(id))return atlas.get(id);
    if(atlas.size>1000)atlas.clear();
    const b=bitmap(60,58),c=b.getContext('2d'),{box:r,beam:l,disk}=toolbox(c);
    const {kit,band,pants,gear}=u,trim=shade(band,.22);
    const gold=u.skin==='mvp'||u.skin==='eclipse';
    const shine=gold?'#fff091':white;
    const gl=gold?'#ffd34d':u.skin==='quan'?ink:({lemon:'#deff18',candy:'#ff4b9d',gold:'#ffc734',plasma:'#c956ff',glacier:'#79e5ff',ember:'#ff5020',midnight:'#343458'})[gear.gloves]||white;
    const shell=({glacier:'#ecf4ff',carbon:'#2a3449',royal:'#ffb619',nova:'#7028f5',falcon:'#244186',comet:'#821244',ronin:'#321630',orca:'#055476',circuit:'#151734',ram:'#8632af',cherry:'#ff83ba'})[gear.shell]||u.accent;
    const line=gear.shell==='nova'?'#ff64c8':gear.shell==='royal'?'#fffa95':gear.shell==='glacier'?u.accent:trim;
    const glass=u.glass||({black:'#283451',ice:'#00d4ff',flare:'#ff5e12',prism:'#02ffd5',toxic:'#bbff13',rose:'#ff4990',violet:'#a674ff'})[gear.visor]||'#7ca1b9';
    const shoe=({ice:'#65d9ff',rose:'#ff63ad',neon:'#bbff16',eclipse:'#7046dc',flame:'#ff4618'})[gear.cleats]||white;
    const sleeve=({black:'#20233d',arctic:'#9be5ff',wrap:'#fefff6',blaze:'#e03614',pulse:'#763dd5'})[gear.sleeves];
    const sprint=pose==='run'||pose==='catch',phase=f*Math.PI/4,swing=sprint?Math.sin(phase):0;
    const rise=sprint?Math.round(Math.abs(swing)*2):0;
    c.translate(27,54-rise);
    const skin=u.skin;
    if(skin==='viking')c.scale(1.26,1.06);
    if(skin==='confidence')c.scale(u.awake?1.36:.84,1);
    if(skin==='reaper'){
      for(let j=0;j<16;j++){
        const y=-26+Math.round(j*.37+Math.sin(phase-j*.35)*2),len=Math.round(22-j*.9-j%4);
        r(-4-j,y,1,len,ink);r(-4-j,y+1,1,len-3,j%5?'#281444':'#503288');
        r(-4-j,y+len-3,1,2,j%3?'#5935a0':'#aa80fa');
      }
    }
    if(skin==='eclipse'){
      for(let j=0;j<3;j++){
        l(-3,-25,-19-j*2,-25+j*4,4,'#893019');
        l(-4,-26,-19-j*2,-26+j*4,3,j%2?'#ffc52c':'#fff288');
      }
    }
    if(skin==='jipper'){
      for(let j=0;j<20;j++){
        const y=-26+Math.round(j*(sprint?.17:.47)+Math.sin(phase-j*.42)*2);
        r(-6-j,y,1,14,ink);r(-6-j,y+1,1,12,j%9<4?'#b90a3a':'#ec1435');
        r(-6-j,y+2,1,2,'#ff5c44');r(-6-j,y+11,1,1,'#ffbd2c');
      }
    }
    if(skin==='kenny'){
      for(let j=0;j<6;j++){
        const x=-9-j*3,y=-37+j*5;
        l(-5,-16,x,y,7,ink);l(-5,-16,x,y,5,j%2?'#c64a19':'#8b3015');
        disk(x,y,3,'#ffce64');disk(x,y,2,'#9a3520');
      }
    }
    function leg(side){
      if(pose==='kick'&&side===1){
        const a=(f/7)*2.16-.72;
        const kneeX=-2+Math.round(9*Math.sin(a)),kneeY=-14+Math.round(8*Math.cos(a));
        const toeX=kneeX+Math.round(10*Math.sin(1.44*a)),toeY=kneeY+Math.round(8*Math.cos(1.44*a));
        l(-2,-14,kneeX,kneeY,7,ink);l(kneeX,kneeY,toeX,toeY,5,ink);
        l(-2,-14,kneeX,kneeY,5,pants);l(kneeX,kneeY,toeX,toeY,3,kit);
        r(toeX-2,toeY-3,7,5,ink);r(toeX-1,toeY-2,5,3,u.goldCleats?'#ffbf15':shoe);
        r(toeX,toeY-2,3,1,u.goldCleats?'#fff19b':shade(shoe,.45));
        return;
      }
      const direction=sprint?side*swing:side*.5,x=Math.round(direction*8)-2+(sprint&&Math.abs(swing)<.25?side*2:0);
      const kneeY=-7-Math.round(Math.max(direction,0)*3);
      const footX=x-Math.round(sprint?4-3*direction+Math.max(0,side*Math.cos(phase))*4:1);
      const footY=sprint?-1-Math.round(Math.max(-direction,0)*6+Math.max(0,side*Math.cos(phase))*3):-1;
      l(-2,-14,x,kneeY,7,ink);l(x,kneeY,footX,footY-2,5,ink);
      l(-2,-14,x,kneeY,5,shade(pants,side===1?0:-.35));l(-2,-13,x,kneeY,2,trim);
      l(x,kneeY+1,footX,footY-2,3,shade(kit,-.08));
      if(u.goldCleats){
        // Stepped high-top, bright toe and bronze sole stay distinct at field scale.
        r(footX-3,footY-4,6,6,ink);r(footX,footY-3,6,5,ink);
        r(footX-2,footY-3,4,3,'#ffb000');r(footX-2,footY-2,7,2,'#ffdb24');
        r(footX-2,footY-2,1,2,'#e88700');r(footX+1,footY-2,3,1,'#fff7af');
        r(footX-2,footY,7,1,'#b56100');r(footX-2,footY+1,2,1,'#ffcd21');r(footX+3,footY+1,2,1,'#ffcd21');
      }else{
        r(footX-3,footY-3,5,5,ink);r(footX,footY-2,6,4,ink);
        r(footX-2,footY-2,4,3,shoe);r(footX,footY-1,5,2,shoe);
        r(footX-2,footY,7,1,shade(shoe,-.44));r(footX+1,footY-1,2,1,white);
        r(footX-1,footY+1,1,1,shoe);r(footX+3,footY+1,1,1,shoe);
        if(gear.cleats==='flame'||gear.cleats==='eclipse'){
          const tip=gear.cleats==='flame'?'#ffbf43':'#dd82ff';
          l(footX-5,footY-4,footX-1,footY-1,2,tip);r(footX-7,footY-2,3,1,tip);
        }
      }
    }
    leg(-1);leg(1);
    const lean=sprint?2:pose==='idle'?0:1;
    function arm(side){
      const far=side===-1,x=far?4:-6,angle=side*swing;
      let ex=x-Math.round(angle*6),ey=-18,hx=ex+5,hy=-16-Math.round(Math.max(0,-angle)*5);
      if(pose==='kick'){ex=x+(far?5:-4);ey=-20;hx=ex+(far?3:-4);hy=-23}
      if(pose==='idle'){ex=x*1.5;hx=ex+2;hy=-14}
      if(held&&!far){ex=-6;ey=-18;hx=6;hy=skin==='jipper'?-13:-18}
      if(held&&far){ex=8;ey=-19;hx=10;hy=-21}
      if(pose==='catch'){ex=far?14:5;ey=-25;hx=far?19:16;hy=far?-35:-32}
      if(pose==='swim'&&!far){
        ex=-6+f*2;ey=-29-Math.round(7*Math.sin(f*.45));hx=ex+7;hy=ey-6;
      }
      if(pose==='block'||pose==='spin'||pose==='swim'&&far){ex=x+6;ey=-23;hx=far?14:11;hy=far?-27:-24}
      if(pose==='pass'&&!far){ex=-15;ey=-23;hx=-17;hy=-30}
      l(x,-24,ex,ey,6,ink);l(ex,ey,hx,hy,5,ink);
      l(x,-24,ex,ey,4,shade(kit,far?-.42:-.13));l(ex,ey,hx,hy,3,gold?'#ffce39':skin==='quan'?'#ffda15':far?'#556078':'#d8e1ed');
      if(sleeve){
        l(x,-24,ex,ey,4,shade(sleeve,far?-.4:-.15));l(ex,ey,hx,hy,4,shade(sleeve,far?-.3:0));
        const stripe=({arctic:'#1568c0',wrap:'#9db0c6',blaze:'#ffb933',pulse:'#69ffef',black:'#3c4259'})[gear.sleeves];
        for(const k of [.08,.48])r(mix(ex,hx,k)-1,mix(ey,hy,k)-2,2,4,stripe);
      }else r(ex-2,ey-2,4,3,trim);
      disk(hx,hy,3,ink);disk(hx,hy,2,gl);r(hx-1,hy-1,3,1,shine);
      r(hx-1,hy+1,3,1,shade(gl,-.38));
      if(skin==='banned'){
        r(hx-4,hy-3,3,6,'#66798e');r(hx-3,hy-3,1,6,white);
        for(let j=0;j<3;j++)r(hx-3+j%2,hy+3+j*2,2,1,'#abc4d1');
      }
      if(held&&!far)football(c,pose==='pass'?hx-1:hx+2,hy-2);
    }
    arm(-1);
    r(-8,-26,16,11,ink);r(-7,-17,13,5,ink);r(-6,-17,11,4,shade(kit,-.45));
    r(-6,-25,13,9,kit);r(-5,-15,10,1,shine);r(-6,-18,2,4,band);
    r(-8+lean,-28,16,5,ink);r(-7+lean,-27,14,5,shade(kit,.21));
    r(-8,-25,16,4,kit);r(-7,-25,2,7,shade(kit,-.41));r(6,-22,1,4,shade(kit,.37));
    r(-2+lean,-27,6,2,ink);r(-1+lean,-25,4,1,trim);
    const fill=shade(kit,0),bright=parseInt(fill.slice(1,3),16)+parseInt(fill.slice(3,5),16)*2>560;
    [...u.num].forEach((digit,j)=>{
      [...(numbers[+digit]||numbers[7])].forEach((mask,y)=>{
        for(let x=0;x<3;x++)if(+mask&(4>>x))r(3-u.num.length*2+j*4+x,y-23,1,1,bright?ink:white);
      });
    });
    if(skin==='reaper'){
      for(let j=0;j<3;j++){r(-3,-24+j*3,9-j,1,'#d1c8ec');r(0,-24+j*3,2,3,'#8362ac')}
      r(0,-25,2,2,'#5cfcff');
    }
    if(skin==='bullfrog'){r(-4,-24,10,8,'#bafb64');r(-2,-23,7,6,'#fffdb5');r(-4,-16,8,1,'#60bd27')}
    if(skin==='eclipse'){
      r(-5,-25,6,10,'#c8680e');r(0,-25,1,11,'#fffbc1');r(1,-25,6,10,'#ffda26');
      l(-3,-23,0,-19,2,'#95125a');l(1,-19,6,-24,2,'#fffac8');r(0,-21,2,3,white);
    }
    if(skin==='sparks'){
      r(0,-25,7,10,'#612acd');r(0,-24,1,9,white);r(1,-18,6,2,'#ff1943');
      r(2,-24,4,2,'#ff1943');r(0,-15,6,2,'#32105b');
    }
    if(skin==='quan'){
      r(-5,-25,11,9,'#ffda26');r(-5,-19,11,5,'#2350bc');
      for(const x of [-4,4]){r(x,-25,2,8,'#163b96');r(x,-20,1,1,white)}
      r(-1,-19,4,3,'#388cf7');
    }
    if(skin==='jipper'){
      r(-4,-24,12,8,ink);r(-3,-23,10,6,'#ac0925');
      r(-3,-23,4,1,'#fff750');r(-2,-23,2,6,'#fff750');r(-3,-18,4,1,'#fff750');
      r(2,-23,2,6,'#fff750');r(2,-23,5,1,'#fff750');r(2,-20,4,1,'#fff750');
    }
    if(skin==='spot'){
      r(-6,-25,14,11,kit);
      for(const [x,y,w] of [[-5,-22,3],[5,-25,2],[2,-20,2],[-3,-15,1],[6,-15,1],[-4,-10,1]])disk(x,y,w,u.awake?white:ink);
    }else if(skin==='confidence'){
      r(-7,-25,15,11,kit);
      for(const j of [0,4,7])r(-4,-23+j,10,1,'#ab5934');
      r(1,-25,1,10,'#aa5538');
      if(u.awake)for(const x of [-8,7]){disk(x,-25,5,ink);disk(x,-25,4,kit);r(x-2,-28,4,1,'#ffe5a2')}
    }else if(skin==='live'){
      r(-3,-26,8,10,white);r(0,-25,2,8,'#bc1634');r(-4,-25,10,3,'#fe3344');
      r(-7,-16,14,5,'#ffacba');r(-7,-16,14,1,white);
      for(let j=-5;j<7;j+=4)r(j,-14,2,2,'#dd1851');
    }else if(skin==='banned'){
      for(let j=-25;j<-13;j+=4)r(-6,j,13,2,ink);
      r(-2,-22,8,4,'#ff581c');r(0,-21,4,2,ink);
    }else if(skin==='chazz'){
      l(4,-26,-2,-20,3,band);r(-2,-21,7,2,white);l(4,-19,0,-15,2,band);
    }
    arm(1);
    r(-9,-26,7,5,ink);r(-8,-26,5,4,kit);r(-8,-25,5,1,shade(kit,.5));r(-8,-22,5,1,line);
    // Shell, shoulder shadows, center stripes, ear cup and steel face guard.
    c.translate(lean+1,pose==='block'?2:0);
    if(rift[skin])riftHead(c,skin,u.awake,f);
    else if(!masks[skin]){
      r(-7,-41,13,15,ink);r(-9,-39,17,11,ink);r(-5,-43,10,2,ink);r(-2,-35,13,9,ink);
      r(-6,-40,12,12,shell);r(-8,-38,15,9,shell);r(-4,-42,8,2,shell);
      r(-7,-32,7,4,shade(shell,-.37));r(-6,-30,9,3,shade(shell,-.45));r(-8,-35,2,4,shade(shell,-.24));
      r(-4,-41,7,1,shade(shell,.57));r(-6,-40,4,1,shade(shell,.69));r(-7,-39,2,2,shade(shell,.69));
      r(1,-42,2,3,line);r(3,-40,2,2,line);r(4,-38,3,2,line);r(-8,-36,3,1,line);
      if(gear.shell==='nova'){r(-6,-36,4,1,'#68fff9');r(-5,-35,2,2,'#fd58ed');r(-4,-34,2,1,'#68fff9')}
      else{r(-5,-37,4,2,line);r(-4,-35,2,1,line)}
      r(1,-36,10,2,ink);r(2,-35,8,6,ink);r(2,-35,8,2,glass);r(4,-33,5,1,shade(glass,-.3));
      r(3,-35,3,1,shade(glass,.8));r(8,-35,1,1,shine);r(6,-32,3,1,'#b66e49');
      r(0,-32,3,4,skin==='mvp'?'#bb7509':'#657896');r(1,-32,10,1,skin==='mvp'?shine:'#c9dcf8');r(2,-29,9,1,skin==='mvp'?shine:'#b6c3db');
      r(10,-32,1,4,'#e8fbff');r(6,-32,1,4,'#8399b1');r(3,-27,6,1,'#f0faff');
      disk(-2,-31,2,shade(shell,.23));r(-3,-32,2,2,ink);
      if(!skin){
        // Small highlights on the helmet glass and the face cage.
        r(2,-36,7,1,shade(glass,.18));r(2,-35,2,2,shade(glass,.68));
        r(3,-33,6,1,shade(glass,-.45));r(7,-36,1,2,white);
        if(gear.visor==='prism'){
          ['#6b53ff','#6f8aff','#4afffc','#aff970','#ffbe31','#ec5c91'].forEach((v,j)=>r(j+3,-35,1,2,v));
        }
        r(3,-29,2,1,white);r(-5,-29,3,1,shade(shell,.28));
        if(gear.shell==='falcon'){
          for(let j=0;j<3;j++){
            l(-4,-34-j,-13-j*2,-35-j*3,4,ink);
            l(-4,-34-j,-13-j*2,-35-j*3,2,j===2?white:'#a0d5ff');
          }
          l(-9,-37,-3,-34,2,'#ffd854');
        }else if(gear.shell==='comet'){
          for(let j=0;j<3;j++){
            const tx=-16+j*2-Math.round(Math.sin(phase+j)*2);
            l(-5,-36+j,tx,-40+j*4,3,'#ff481b');
            l(-4,-35+j,tx+3,-39+j*4,2,'#ffc232');
          }
          disk(-5,-35,3,'#ff8017');disk(-5,-35,2,'#fffca0');
        }else if(gear.shell==='ronin'){
          for(let j=0;j<12;j++){
            const h=Math.round(4+4*Math.sin((j+1)*.25));
            r(j-8,-41-h,1,h+1,ink);r(j-8,-40-h,1,h-1,j%3?'#f83345':'#ab0d39');
          }
          r(-8,-42,12,2,'#fcbc60');r(-9,-40,3,5,'#e0273e');r(-8,-33,3,1,'#f9a43c');
        }else if(gear.shell==='orca'){
          for(let j=0;j<11;j++){
            r(j-8,-50+j,1,11-j,ink);
          }
          for(let j=0;j<8;j++)r(j-7,-48+j,1,8-j,j<2?white:'#34e4ef');
          l(-8,-34,-4,-35,2,white);l(-4,-35,-3,-38,2,white);
        }else if(gear.shell==='circuit'){
          l(-8,-38,-5,-38,2,'#26fff6');l(-5,-38,-2,-35,2,'#26fff6');
          r(-8,-34,3,1,'#ff68fd');r(-4,-42,8,1,'#ff68fd');r(-1,-34,1,5,'#27ede6');
        }else if(gear.shell==='ram'){
          for(const [w,color] of [[6,ink],[4,'#e9b569'],[2,'#fff1b5']]){
            for(let a=0;a<5.1;a+=.18){
              const radius=9-a*1.33;
              r(-6+Math.cos(a-1.3)*radius-w/2,-34+Math.sin(a-1.3)*radius-w/2,w,w,color);
            }
          }
        }else if(gear.shell==='cherry'){
          for(let j=0;j<5;j++)disk(-4+Math.round(Math.cos(j*1.26)*2.8),-36+Math.round(Math.sin(j*1.26)*2.8),1,white);
          disk(-4,-36,1,'#bd205e');r(-7,-40,2,1,'#fffdaa');
        }
      }
      if(gear.shell==='royal'){r(-5,-43,10,1,'#ffe47d');for(let k=-5;k<6;k+=4)r(k,-45,2,3,'#fff091')}
    }
    if(skin&&!rift[skin])costume(c,skin,f);
    atlas.set(id,b);return b;
  }
  // Pixel motifs use the same coordinate grid as the player. Draw only on
  // authoritative activations, apart from the 100 edition's ambient halo.
  const sigils={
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
    const img=sprite(u,Math.floor(t)%8,pose,held),sc=h/43;
    c.save();c.imageSmoothingEnabled=false;c.translate(Math.round(x),Math.round(y));c.scale(flip?-1:1,1);
    if(u.skin==='eclipse')aura(c,0,0,h,t);
    if(pose==='spin'){
      const angle=t/7*Math.PI*2;
      c.translate(0,-Math.abs(Math.sin(angle))*h*.08);
      c.scale((Math.cos(angle)<0?-1:1)*(.48+.52*Math.abs(Math.cos(angle))),1);
    }
    if(dive){c.translate(-h*.2,-h*.13);c.rotate(1.27)}
    c.drawImage(img,-27*sc,-54*sc,60*sc,58*sc);c.restore();
  }
  function portrait(canvas,u,pose='run',f=2){
    const c=canvas.getContext('2d');c.clearRect(0,0,canvas.width,canvas.height);
    drawPlayer(c,u,canvas.width*.51,canvas.height*.93,canvas.height*.80,f,pose,true);
  }
  function swatch(canvas,u,slot){
    const c=canvas.getContext('2d'),img=sprite(u,0,'idle',false);
    const [x,y,w,h]=({visor:[26,16,15,9],gloves:[15,36,11,9],cleats:[13,48,23,9],sleeves:[14,27,12,18]})[slot]||[8,2,35,27];
    const z=Math.min(canvas.width/w,canvas.height/h);
    c.imageSmoothingEnabled=false;
    c.drawImage(img,x,y,w,h,(canvas.width-w*z)/2,(canvas.height-h*z)/2,w*z,h*z);
  }
  // A deterministic print for each power. Tournament teammates share a kit,
  // but have independent palettes, stances and scenery.
  const prints={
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
    canvas.width=240;canvas.height=224;c.scale(2,2);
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
    // Print the in-game ability symbol beside the player, above the nameplate.
    for(const [x,y] of [[18,70],[91,36],[38,15],[103,88],[27,91],[82,12]])star(x,y,pick(3)+1,white);
    for(let n=0;n<6;n++)r(21+n*3,97+n,80-6*n,2,n%2?ink:dark);
    r(26,98,70,1,color);r(33,103,54,1,color);
    const run=pose==='run'||pose==='catch',frame=pose==='swim'?4:run?(pick(2)?2:6):0;
    drawPlayer(c,u,pose==='block'?54:60,98,u.skin==='eclipse'?73:77,frame,pose,pose==='pass'||pose==='catch'||run&&power.role!=='OL');
    for(const [n,t] of [[10,ink],[9,color],[8,dark]])disk(103,85,n,t);
    rune(c,fx,103,85,2,white);
  }
  function badge(canvas,mode,kit){
    const c=canvas.getContext('2d'),{box:r,beam:l,disk}=toolbox(c);
    c.imageSmoothingEnabled=false;
    const gold='#ffbe32',lemon='#fff993',bronze='#d9651c',aqua='#66fafb';
    if(mode==='gear'){
      const helmet=uniform(kit.team,false,{shell:'ronin',visor:'prism'});
      c.drawImage(sprite(helmet,0,'idle'),14,3,30,25,0,1,36,30);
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
  function banner(canvas,kit,loading=false){
    let w=0,h=0,b,then=0;
    return t=>{
      if(t-then<42)return;
      then=t;
      const ratio=canvas.clientWidth/Math.max(canvas.clientHeight,1);
      if(!w||Math.abs(ratio-w/h)>.02){
        h=canvas.height=240;w=canvas.width=Math.max(1,Math.round(h*ratio));
        b=bitmap(w,h);skyline(b.getContext('2d'),w,h);
      }
      const c=canvas.getContext('2d');c.drawImage(b,0,0);
      const {box:r}=toolbox(c),x=w*(loading?.50:.72),y=h*.925;
      for(let i=0;i<30;i++){
        const z=(i*137-t*.048)%w;
        r(z<0?z+w:z,(113*i)%h,6+i%12,1,'#ffc08b77');
      }
      c.fillStyle='#09153597';c.beginPath();c.ellipse(x-2,y,67,7,0,0,7);c.fill();
      for(let j=0;j<12;j++)r(x-26-(j*9+t*.083)%90,y-2-j%3*3,13,2,'#fedd9499');
      const size=loading?123:Math.min(174,w*.57);
      for(let j=0;j<24;j++){
        const px=((j*71+t*.018)%w),py=(j*39+t*.026)%h;
        r(px,py,2+Math.round(Math.sin(t*.004+j)),3,['#ffdc71','#76fff5','#ff6cab'][j%3]);
      }
      drawPlayer(c,kit,x,y,size,t/94,'run',true);
    };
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

  function field(canvas,sides){
    const reduceMotion=typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches;
    const c=canvas.getContext('2d',{alpha:false});
    const kits=sides.map((s,i)=>s.cards.map((key,j)=>{
      const card=L.cards[key];
      return uniform(s.team,i?!sides[0].away:!!s.away,s.gear[j],card?.num||[7,11,88,81,72,55,74][j],card?.ovr,card?.foil);
    }));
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
      const scale=Math.max(18,size*.44)/50*(state===3?1.32+.08*pulse:state===2?1.12+.04*pulse:1);
      const cx=Math.round(x),cy=Math.round(Math.min(H-20*scale,y+size*.24));
      c.drawImage(crossSprite(state),cx-56*scale,cy-40*scale,112*scale,80*scale);
    }
    // Cache the crowd strip once per side. Keep the rails outside the playing area.
    const stands=sides.map(side=>{
      const b=bitmap(192,36),pen=b.getContext('2d'),{box,beam}=toolbox(pen);
      const t=team(side.team),accent=shade(t.color,.36);
      box(0,0,192,36,'#101d34');
      for(let j=0;j<3;j++)for(let i=0;i<24;i++){
        const x=i*8+j%2*3,y=j*8;
        if(i===8||i===9)continue;
        const n=(i*7+i*i+j*3)%11;
        box(x,y+2,6,5,[t.color,'#385576',accent,'#adbccc',t.trim||white][n%5]);
        box(x+1,y,4,3,['#ffd28e','#77474f','#da9573','#c5e4ed'][n%4]);
        if(n<4)box(x+1,y-1,4,1,white);
      }
      box(0,24,192,11,'#0a1334');box(0,25,192,1,accent);
      for(let i=0;i<192;i+=48){
        box(i,28,45,5,t.color);box(i,28,45,1,accent);
        for(let j=0;j<5;j++)beam(i+2+j*5,32,i+5+j*5,28,1,white);
      }
      return b;
    });
    function turf(g){
      r(0,0,W,H,'#12253d');
      for(const edge of [0,50]){
        const y=Y(edge);
        c.save();c.translate(0,y);if(edge)c.scale(1,-1);
        const span=Math.ceil(v*22);
        for(let x=Math.round(X(0))%span-span;x<W;x+=span)c.drawImage(stands[edge?1:0],x,-4*v,span,4*v);
        r(0,-5,W,5,'#ebfff3');c.restore();
      }
      for(let n=-10;n<110;n+=5)if(X(n+5)>0&&X(n)<W)r(X(n),Y(0),k*5+1,50*v,n%10?'#198459':'#157550');
      for(let i=0;i<700;i++){
        const x=X((i*317.345)%120-10);
        if(x>=0&&x<W)r(x,Y(i*74.93%50),3+i%4,2,'#04383023');
      }
      for(const end of [0,1]){
        const home=team(sides[end?g.attack:1-g.attack].team);
        const x=end?100:-10;
        r(X(x),Y(0),10*k,50*v,shade(home.color,-.40));
        for(let y=0;y<50;y+=2){
          r(X(x),Y(y),10*k,v,'#ffffff08');
          const tile=y%4?0:1;
          for(const col of [tile,9-tile])r(X(x+col),Y(y),k,2*v,'#ffffff24');
        }
        for(const mark of [2,8])r(X(x+mark),Y(0),2,50*v,'#ffffff50');
        c.save();c.translate(X(x+5),Y(25));c.rotate(end?Math.PI/2:-Math.PI/2);
        c.font='italic 900 '+Math.min(57,k*5)+'px "Barlow Condensed",sans-serif';c.fillStyle=white;c.textAlign='center';
        c.textBaseline='middle';c.fillText(home.name.toUpperCase(),0,0,43*v);c.restore();
        for(const y of [0,50])r(X(end*100)-3,Y(y)-5,7,10,'#ff731b');
      }
      c.save();
      const shadeTurf=c.createLinearGradient(0,Y(0),0,Y(50));
      for(const [stop,col] of [[0,'#061b3590'],[.12,'#05223612'],[.5,'#e2ffdf0b'],[.88,'#05223612'],[1,'#061b3590']])shadeTurf.addColorStop(stop,col);
      r(0,Y(0),W,50*v,shadeTurf);
      c.globalAlpha=.23;
      const crest=picture(team(sides[0].team).logo);
      if(crest&&X(50)>-v*9&&X(50)<W+v*9){
        c.beginPath();c.arc(X(50),Y(25),v*8.2,0,Math.PI*2);c.strokeStyle=white;c.lineWidth=2;c.stroke();
        c.drawImage(crest,X(50)-v*7,Y(18),v*14,v*14);
      }
      c.restore();
      for(let n=0;n<=100;n++){
        const x=X(n);if(x<-24||x>W+24)continue;
        if(n%5===0)r(x-1,Y(0),n%10?2:3,50*v,n===0||n===100?'#f3ffec':'#d6ffec70');
        else for(const y of [0,18,31,49])r(x,Y(y),2,v,'#dbffea9a');
        if(n>0&&n<100&&n%10===0){
          const a=Math.min(n,100-n);
          text(a,x,Y(44),unit*.73,'#f3ffe596');
          c.save();c.translate(x,Y(6));c.rotate(Math.PI);text(a,0,0,unit*.73,'#f3ffe596');c.restore();
        }
      }
      if(g.returning||g.stage==='flight')return;
      r(X(g.x)-2,Y(0),4,v*50,'#6db9ff');r(X(g.line)-2,Y(0),4,v*50,'#ffda39');
      for(const y of [Y(0)-9,Y(50)+9]){
        r(X(g.x)-10,y-8,20,16,'#142238');text(g.down,X(g.x),y,15,'#ff993a');
        r(X(g.line)-3,y-8,6,16,'#ff8e29');
      }
    }
    let endzone;
    function placeKick(g,f,now){
      const frameWidth=Math.round(288*W/H);
      if(!endzone||endzone.width!==frameWidth){
        endzone=bitmap(frameWidth,288);skyline(endzone.getContext('2d'),frameWidth,288);
      }
      c.drawImage(endzone,0,0,W,H);
      const mid=W*.5,span=Math.min(W*.245,H*.245)*(1-(100-g.x)*.006);
      const post=Math.max(4,H/93),base=H*.755,bar=H*.565,top=H*.12;
      const pole=(x,y,w,h)=>{r(x-2,y-2,w+4,h+4,ink);r(x,y,w,h,'#ffd03c');r(x,y,w>h?w:2,w>h?2:h,white)};
      r(0,H*.77,W,H*.036,shade(team(sides[1-g.attack].team).color,-.16));
      ellipse(mid,base,post*4,post*.6,'#0f152fcc');
      pole(mid-post/2,bar,post,base-bar);
      r(mid-post*1.4,base-H*.079,post*2.8,H*.079,ink);
      for(const dir of [-1,1]){
        const x=mid+span*dir;
        pole(x-post/2,top,post,bar-top);
        r(x-post/2,top,post*3,post*.86,'#ff4f60');
      }
      pole(mid-span-post/2,bar,2*span+post,post);
      const kicking=g.stage==='flight',phase=kicking?mix(prev?.phase||0,g.phase,f):0;
      const kick=bound(phase/.19,0,1),flight=bound((phase-.13)/.87,0,1);
      const height=Math.min(H*.35,W*.42);
      const x=mid+span*((g.land?.[1]??25)-25)/3.1*flight;
      const y=H*(.915-.52*flight-.27*Math.sin(flight*Math.PI));
      const player=mid-height*(.53-.20*kick),kit=kits[g.attack][0];
      ellipse(player,H*.944,height*.42,height*.06,'#0e182890');
      mark(markers[g.attack][0],player,H*.945,height*.56,now);
      drawPlayer(c,kit,player,H*.945,height,kicking?kick*7:0,kicking?'kick':'idle');
      const size=bound(height/41,2.3,6)*(1-.63*flight);
      c.save();c.translate(x,y);c.rotate(-1.29+flight*20);c.scale(size,size);football(c,0,0);c.restore();
      if(g.stage!=='flight'){
        const label=g.trying?'33 YD   /   PAT':(117-g.x)+' YD   /   FIELD GOAL';
        text(label,mid,H*.079,Math.min(W*.061,H*.072),white,true);
      }
    }
    function paint(now,draft,aim){
      const g=frame;if(!g||!canvas.clientWidth)return;
      const ratio=canvas.clientWidth/canvas.clientHeight;
      W=Math.round(bound(canvas.clientWidth*1.5,760,1650));H=Math.round(W/ratio);
      if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H;c.imageSmoothingEnabled=false}
      const atk=g.attack===g.side,pre=g.stage==='huddle',live=g.stage==='live';
      const f=prev?bound((now-stamp)/55,0,1):1;
      const smooth=(p,q)=>q?p.map((n,i)=>mix(q[i],n,f)):p;
      const o=g.o.map((p,i)=>smooth(p,prev?.o[i])),d=g.d.map((p,i)=>smooth(p,prev?.d[i]));
      const ball=g.ball&&smooth(g.ball,prev?.ball);
      const tee=g.stage==='kickoff',flying=g.stage==='flight',place=g.stage==='try'||pre&&g.meter!=null;
      if(place||flying&&['pat','kick'].includes(g.boot)){
        placeKick(g,f,now);return;
      }
      const focus=ball||o[g.runner],passing=!ball&&!g.runner&&!g.scramble;
      const range=bound(45+(ratio-1)*9,43,65);
      const width=tee||flying&&g.returning?86:flying?Math.max(44,128-g.x):
        aim?Math.max(range,g.reach+14):pre||passing?range:range*.89;
      const target=bound(tee||flying&&g.returning?-9:flying?115-width:
        pre?g.x-11:focus[0]-width*(passing?.18:.29),-11,(flying?115:111)-width);
      const reset=pre||tee||flying||pan===undefined;
      pan=reset?target:mix(pan,target,.19);
      scale=reset?width:mix(scale,width,.14);
      left=pan;k=W/scale;v=H/58;offset=4*v;X=x=>(x-left)*k;Y=y=>y*v+offset;
      unit=bound(Math.min(W/12.1,H/9.5),34,84);
      const badge=bound(unit*.37,18,26);
      if(shake>0)shake-=1;
      c.save();c.translate(0,shake>0?Math.sin(shake*2)*3:0);
      turf(g);
      if(tee){
        const goal=g.onside?[54,10+g.lane*15]:[4,9+g.lane*16];
        path([[65,25],goal],'#ffe762',4,[8,10],true);
        ellipse(X(goal[0]),Y(goal[1]),k*3,v*3,'#ffea6c77');
        c.save();c.translate(X(65),Y(25)-6);c.rotate(-1.1);c.scale(1.6,1.6);football(c,0,0);c.restore();
      }
      if(atk&&pre&&!place){
        if(g.play>=6){
          const start=g.play===6?o[2]:o[0];
          const run=[start,[g.x+1,g.play===6?34:23],[Math.min(108,g.x+14),g.play===6?34:23]];
          path(run,'#132644a8',9);path(run,'#ffda3d',5,[],true);
        }
        g.routes.forEach((route,i)=>{
          const drawn=draft?.slot===i+1&&draft.points.length;
          if(!route.length&&!drawn)return;
          const pt=[o[i+1],...(drawn?draft.points.map(([x,y])=>[g.x+x,y]):route)];
          path(pt,'#08173493',8);path(pt,colors[i],4,[],true);
        });
      }
      if(!atk&&pre&&!place){
        d.forEach((p,i)=>{
          const q=i>=4||i===0&&g.call===2?o[0]:g.call===1||i===0?[g.x+(i?10:17),i?9+(i-1)*16:25]:o[i];
          path([p,q],'#aafff3b5',3,[5,6],true);
          if(i<4&&g.call===1)ellipse(X(q[0]),Y(q[1]),k*4,v*6,'#84fbfb47');
        });
      }
      const ring=(p,color)=>{ellipse(X(p[0]),Y(p[1]),unit*.48,unit*.17,ink,6);ellipse(X(p[0]),Y(p[1]),unit*.48,unit*.17,color,3)};
      if(g.land)ring(g.land,'#ffce26');
      if(aim){
        const [ax,ay]=aim,bin=o[0],len=Math.hypot(ax-bin[0],ay-bin[1]);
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
      const selected=atk?(live&&ball?g.target:g.runner):g.selected;
      const objects=[...o.map((p,i)=>({p,i,off:true})),...d.map((p,i)=>({p,i,off:false}))].sort((a,b)=>a.p[1]-b.p[1]);
      for(const {p,i,off} of objects){
        if(g.drill==='duel'&&i!==1&&(!off||i!==0))continue;
        const x=X(p[0]),y=Y(p[1]),active=off===atk&&selected===i;
        const teamId=off?g.attack:1-g.attack;
        const kit=kits[teamId][i],held=off&&i===g.runner&&!ball&&!tee&&!place&&!g.boot;
        const old=(off?prev?.o:prev?.d)?.[i];
        const moving=(live||flying&&g.returning)&&(!old||Math.hypot(p[0]-old[0],p[1]-old[1])>.025);
        const catchBall=live&&ball&&Math.hypot(ball[0]-p[0],ball[1]-p[1])<3;
        const effort=!off&&g.moves?.[i],kicker=flying&&off!==g.returning&&i===0&&g.t<.52;
        const reception=held&&g.catching;
        const pose=kicker?'kick':effort?({speed:'run',bull:'block'}[effort[0]]||effort[0]):catchBall||reception&&g.catch!=='Catch & run'?'catch':i>=4&&(!live||!moving)?'block':held&&!g.scramble&&!i&&live&&aim?'pass':moving?'run':'idle';
        const dive=reception&&g.catch==='Diving'||!off&&g.dive===i||held&&g.stage==='whistle'&&/Tackled|Sack/.test(g.note);
        ellipse(x,y,unit*.4,unit*.13,'#042a37ac');
        if(active)ring(p,'#63ffed');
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
        const frameNo=kicker?Math.min(7,g.t*24):effort?Math.min(7,effort[1]*15):now/83+i*1.32;
        if(held&&g.phantom){
          c.save();
          for(let n=3;n>0;n--){
            c.globalAlpha=(4-n)*.18;
            drawPlayer(c,kit,x-n*size*.39,y,size,frameNo-n,'run',true);
          }
          c.restore();
        }
        const effect=powers.find(([s,j])=>s===teamId&&j===i);
        const power=effect&&L.playbook.signatures[effect[2]];
        const leap=power?.fx==='leap'&&g.ball?size*.68*ball[2]:
          reception&&g.catch==='High point'?size*.41:reception&&g.catch==='Toe tap'?size*.12:0;
        if(effort?.[0]==='speed'||effort?.[0]==='bull'){
          const bull=effort[0]==='bull';
          for(let j=0;j<3;j++)r(x+size*(.28+j*.07),y-size*(.28+j*.12),size*(bull?.12:.4),bull?5:2,bull?'#ffd473':'#76ffff');
        }
        if(power)magic(c,power,x,y,size,now,off?1:-1);
        if(power&&['wraith','ghost'].includes(power.fx)){
          c.save();c.globalAlpha=.33;
          drawPlayer(c,kit,x-size*.52,y,size,frameNo-1,pose,held);
          c.globalAlpha=.78;
        }
        const awake=power&&['portal','green'].includes(power.fx);
        const suit=awake?{...kit,awake:true,...(power.fx==='portal'?{kit:'#090515',pants:'#0a0411',band:'#fd42ac'}:{})}:kit;
        drawPlayer(c,suit,x,y-leap,size,frameNo,leap?'catch':pose,held,!off&&(!live||!old||old[0]>=p[0]),dive);
        if(power&&['wraith','ghost'].includes(power.fx))c.restore();
        if(off&&g.cage===i){
          for(let j=-2;j<=2;j++)r(x+j*size*.24,y-size,size*.056,size,'#d6efffcc');
          for(const iy of [y-size,y-size*.93,y])r(x-size*.55,iy,size*1.12,size*.055,'#ffa719');
        }
        if(atk&&off&&i>0&&(pre?i<=(g.form===5?6:3):g.eligible?.includes(i))&&passing&&(!pre||g.play<6)){
          const tag=pre?i+'  '+(L.cards[sides[g.attack].cards[i]]?.name||'').slice(0,11):String(i);
          const side=pre&&g.form!==3&&x>unit*1.5;
          const w=pre?Math.min(tag.length*badge*.46+14,side?x-unit*.4-5:W/4):badge*1.33;
          const ty=side?y-unit*.49:Math.max(14,y-unit-badge*.64);
          const tx=side?x-w/2-unit*.39:bound(x,w/2+3,W-w/2-3);
          r(tx-w/2,ty-badge*.55,w,badge*1.1,colors[i-1]);text(tag.slice(0,Math.max(1,Math.floor((w-4)/(badge*.41)))),tx,ty,badge,ink);
        }else if(active){
          const tag=L.cards[sides[g.side].cards[i]]?.name||'YOU';
          text(tag.slice(0,12),bound(x,44,W-44),Math.max(13,y-unit*1.20),badge,'#b3fff6',true);
        }
      }
      if(ball){
        const [x,y,z]=ball;
        ellipse(X(x),Y(y),11,4,'#0b304080');
        c.save();
        const rise=g.boot==='onside'?.12+Math.abs(Math.sin(g.phase*9))*.32:flying?.25+z*2.16:.62+.64*z;
        c.translate(X(x),Math.max(12,Y(y)-unit*rise));
        if(flying){
          c.rotate(now/104);c.scale(unit/24,unit/24);football(c,0,0);
        }else{
          const [sx,sy]=g.origin,[ex,ey]=g.land;
          const angle=Math.atan2((ey-sy)*v,(ex-sx)*k);
          c.rotate(angle+Math.sin(now*.019)*.04);
          const sc=bound(unit/35,1.08,2);
          c.scale(sc,sc);
          const spell=powers.find(([s,i])=>s===g.attack&&i===0);
          if(spell)tracer(c,L.playbook.signatures[spell[2]],now);
          spiral(c,now*.028,g.effects.includes('Cannon'));
        }
        c.restore();
      }
      if(g.weather?.rain){
        const phase=reduceMotion?0:now*.72;
        for(let j=0;j<Math.floor(W/8);j++){
          const y=(phase+47*j)%H;
          const x=(79*j+j*j+Math.floor(phase/9)+W)%W;
          r(x,y,2,6+(j%5),'#c4e4ff66');
        }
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
        const pose=kind==='SACK'?['block','swim','spin'][move]:['catch','run','catch'][move];
        const beat=reduceMotion?0:elapsed*6;
        const lift=move===1?0:Math.abs(Math.sin(beat))*H*.058;
        const slide=move===0?0:Math.sin(beat)*big*.25;
        drawPlayer(c,jersey,W*.5+slide,H*.8-lift,big,beat,pose,kind!=='SACK',move===2&&slide>0);
        text(g.highlight||kind+' • '+player.name,W*.5,H*.88,badge*1.26,white,true);
      }
      c.restore();
    }
    return {paint,update(g){
      updateMarkers(g);
      if(g.stage==='whistle'&&frame?.stage==='live')shake=7;
      prev=frame&&frame.stage===g.stage&&frame.attack===g.attack&&['live','flight'].includes(g.stage)?frame:null;
      frame=g;
    },stamp(t){stamp=t},point(e){
      const b=canvas.getBoundingClientRect();
      return [bound((e.clientX-b.left)*W/b.width/k+left,-9,108),bound(((e.clientY-b.top)*H/b.height-offset)/v,.4,49.6)];
    }};
  }
  return {field,banner,portrait,swatch,edition,badge,uniform,colors,picture,skyline,drawPlayer,football};
})();
