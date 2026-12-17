'use strict';
// Painted editions use the same articulated skeleton as standard kits.
// Each sheet contains the heads first, followed by the corresponding
// jerseys. Head geometry is [width, height, neck pivot X, neck pivot Y].
const SevensEditions=(()=>{
  const art=new Map(),sheets=new Map();
  const capes={jipper:'#ec203c',doom:'#138354',reaper:'#3c1c5e',mai:'#b50b28'};
  function collection(sheet,parts){
    parts.forEach(([key,head,body,arm,glove,pants,shoe],index)=>{
      art.set(key,{sheet,key,index,offset:parts.length,head,body,arm,glove,pants,shoe,cape:capes[key]});
    });
  }
  collection('transform',[
    ['spot',[43,54,0.35,0.89],[64,69],'#eeeaff','#ffffff','#f4f0ff','#ffba18'],
    ['spotActive',[46,55,0.36,0.9],[65,71],'#1a1231','#140d24','#110f25','#ffba18'],
    ['confidence',[54,55,0.45,0.89],[53,66],'#ef995d','#ec965a','#512280','#5728b8'],
    ['confidenceActive',[57,72,0.45,0.87],[89,77],'#ffb571','#ed9c60','#512280','#7fe73e']
  ]);
  collection('champs',[
    ['shaq',[69,69,0.621,0.811],[71,70],'#2e9ed6','#116abc','#0e5593','#ffba18'],
    ['dootmean',[57,57,0.595,0.92],[69,69],'#413555','#a05adf','#332047','#ffba18'],
    ['mvp',[68,69,0.64,0.827],[62,68],'#ffcf4b','#ffbf20','#eb9510','#ffba18'],
    ['mai',[56,76,0.48,0.936],[67,69],'#d59366','#c51230','#aa1125','#ffba18'],
    ['gunslinger',[62,62,0.517,0.827],[70,71],'#e3d5ce','#592281','#532077','#ffba18'],
    ['sparks',[65,58,0.5,0.91],[66,69],'#37a0d9','#0079b2','#11679a','#ffba18'],
    ['reaper',[67,60,0.57,0.815],[65,69],'#413357','#dbcfca','#302345','#ffba18'],
    ['bullfrog',[65,53,0.524,0.912],[74,71],'#80bf18','#8dce27','#212a2c','#ffba18']
  ]);
  collection('sideline',[
    ['viking',[83,82,0.547,0.696],[89,75],'#e79a65','#294483','#1e3361','#284686'],
    ['creator',[61,59,0.53,0.835],[70,70],'#283698','#34ecff','#263baf','#ffba18'],
    ['live',[49,54,0.449,0.962],[83,74],'#202035','#984922','#ff81a3','#222738'],
    ['scrim',[57,55,0.5,0.925],[68,69],'#dc9048','#d68739','#632fa9','#e4dafa'],
    ['doom',[65,64,0.552,0.791],[71,71],'#adb6c5','#ced6de','#08683e','#bfc8c5'],
    ['bench',[59,62,0.521,0.827],[62,68],'#dc8f5d','#ff77ac','#fff2f7','#f15aa3'],
    ['yac',[67,62,0.598,0.837],[71,71],'#8c4529','#fff4e5','#ebae39','#ffba18'],
    ['banned',[54,53,0.462,0.937],[67,69],'#ec9a65','#e5915a','#e5e0e7','#22252b']
  ]);
  collection('spotlight',[
    ['jbx',[57,59,0.5,0.91],[69,70],'#642496','#341746','#4b176e','#ff770f'],
    ['kenny',[75,70,0.55,0.86],[67,69],'#a94f22','#69311d','#bf2a16','#f39422'],
    ['quan',[51,54,0.423,0.895],[68,70],'#ef9a63','#262840','#2062ac','#e0ac28'],
    ['jipper',[49,54,0.431,0.899],[70,71],'#194acc','#eb2540','#123cb0','#f22c40'],
    ['glitch',[55,52,0.44,0.912],[65,69],'#201d4a','#151938','#171a45','#17ecdf'],
    ['chazz',[58,56,0.478,0.902],[66,69],'#ae532e','#f79419','#13268b','#ffae19'],
    ['world',[53,53,0.5,0.918],[66,69],'#147ec9','#279ad7','#0760c9','#ffba18'],
    ['sandal',[49,64,0.53,0.927],[87,74],'#ff7623','#f9851a','#fc6921','#ffba18']
  ]);

  // Both teams wear uniform sets. The visor tint follows the card motif.
  // Only the two MVPs get a custom tournament silhouette.
  const lenses={mist:'toxic',bats:'violet',ghost:'ice',slice:'rose',claw:'flare',shock:'prism',
    orbit:'clear',moon:'flare',rush:'black',slash:'rose',vortex:'ice'};
  function resolve(u){
    const id=u.skin;
    if(!id)return u;
    if(id==='halloween'||id==='turkey'||id==='icczz'){
      const autumn=id!=='halloween',lens=lenses[u.motif]||(autumn?'rose':'toxic');
      return {...u,skin:null,look:id==='icczz'?'twintail':'',gear:{visor:lens},
        kit:autumn?'#af1027':'#461174',accent:autumn?'#ce202b':'#fc5711',pants:'#f7f5ff',
        dyes:{sleeves:autumn?'#661833':'#251043',gloves:u.band,cleats:autumn?'#dc263e':'#ff6d0b'}};
    }
    const design=art.get(u.awake&&art.has(id+'Active')?id+'Active':id);
    if(!design)return u;
    return {...u,skin:null,art:design,pants:design.pants,blank:true,
      dyes:{sleeves:design.arm,gloves:design.glove,cleats:design.shoe}};
  }
  function image(design,repaint){
    let entry=sheets.get(design.sheet);
    if(!entry){
      const img=new Image();
      entry={waiting:new Set()};
      sheets.set(design.sheet,entry);
      img.decoding='async';
      img.onload=()=>{
        const jobs=entry.waiting;entry.waiting=null;
        if(img.naturalWidth!==896||img.naturalHeight!==design.offset*112)return;
        entry.img=img;
        for(const fn of jobs)fn();
      };
      img.onerror=()=>{entry.waiting=null};
      img.src='art/'+design.sheet+'.webp?v=1';
    }
    if(repaint&&!entry.img)entry.waiting?.add(repaint);
    return entry.img;
  }
  return {resolve,image};
})();
