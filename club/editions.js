'use strict';
// Full-body sheets are selected by key. Sprint geometry is independent of
// the league's ratings: [width, height, neck X, neck Y], [chest W, H].
const SevensEditions=(()=>{
  const capes={jipper:'#ec203c',doom:'#138354',reaper:'#3c1c5e',mai:'#b50b28'};
  const art=new Map([
    ['spot',[43,54,0.42,0.88],[64,69]],
    ['spotActive',[46,55,0.42,0.88],[65,71]],
    ['confidence',[54,55,0.55,0.88],[53,66]],
    ['confidenceActive',[57,72,0.55,0.86],[89,77]],
    ['shaq',[69,69,0.54,0.935],[71,70]],
    ['dootmean',[57,57,0.56,0.9],[69,69]],
    ['mvp',[68,69,0.58,0.9],[62,68]],
    ['mai',[56,76,0.48,0.916],[67,69]],
    ['gunslinger',[62,62,0.493,0.85],[70,71]],
    ['sparks',[65,58,0.47,0.91],[66,69]],
    ['reaper',[67,60,0.44,0.83],[65,69]],
    ['bullfrog',[65,53,0.43,0.91],[74,71]],
    ['viking',[83,82,0.52,0.78],[89,75]],
    ['creator',[61,59,0.49,0.85],[70,70]],
    ['live',[49,54,0.449,0.962],[83,74]],
    ['scrim',[57,55,0.5,0.925],[68,69]],
    ['doom',[65,64,0.5,0.81],[71,71]],
    ['bench',[59,62,0.44,0.76],[62,68]],
    ['yac',[67,62,0.6,0.94],[71,71]],
    ['banned',[54,53,0.46,0.93],[67,69]],
    ['jbx',[57,59,0.5,0.88],[69,70]],
    ['kenny',[75,70,0.59,0.81],[67,69]],
    ['quan',[51,54,0.423,0.895],[68,70]],
    ['jipper',[49,54,0.431,0.899],[70,71]],
    ['glitch',[55,52,0.44,0.912],[65,69]],
    ['chazz',[58,56,0.54,0.91],[66,69]],
    ['world',[53,53,0.43,0.89],[66,69]],
    ['sandal',[49,64,0.42,0.91],[87,74]]
  ].map(([key,head,body])=>[key,{key,head,body,cape:capes[key]}]));

  // Both teams wear uniform sets. The visor tint follows the card motif.
  // Only the two MVPs get a custom tournament silhouette.
  const lenses={mist:'toxic',bats:'violet',ghost:'ice',slice:'rose',claw:'flare',shock:'prism',
    orbit:'clear',moon:'flare',rush:'black',slash:'rose',vortex:'ice'};
  function resolve(u){
    const id=u.skin;
    if(!id)return u;
    if(id==='halloween'||id==='turkey'||id==='icczz'){
      const autumn=id!=='halloween',lens=lenses[u.motif]||(autumn?'rose':'toxic');
      return {...u,skin:null,look:id==='icczz'?'twintail':'',gear:{...u.gear,visor:lens},
        kit:autumn?'#af1027':'#461174',accent:autumn?'#ce202b':'#fc5711',pants:'#f7f5ff',
        dyes:{sleeves:autumn?'#661833':'#251043',gloves:u.band,cleats:autumn?'#dc263e':'#ff6d0b'}};
    }
    const design=art.get(u.awake&&art.has(id+'Active')?id+'Active':id);
    if(!design)return u;
    return {...u,skin:null,art:design,blank:true};
  }
  return {resolve};
})();
