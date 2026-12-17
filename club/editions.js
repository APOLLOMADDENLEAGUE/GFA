'use strict';
// Full-body sheets are selected by key. Sprint geometry is independent of
// the league's ratings: [width, height, neck X, neck Y], [chest W, H].
const SevensEditions=(()=>{
  const capes={sealer:'#66308d',kreck:'#06705c',jipper:'#ec203c',doom:'#138354',reaper:'#3c1c5e',mai:'#b50b28'};
  const art=new Map([
    ['edenup',[46,57,0.43,0.9],[68,71]],
    ['mr200',[46,56,0.4,0.9],[66,70]],
    ['frames',[50,56,0.44,0.89],[67,69]],
    ['sealer',[60,62,0.47,0.89],[68,74]],
    ['kreck',[51,57,0.45,0.89],[70,72]],
    ['tasmanian',[49,64,0.45,0.9],[72,70]],
    ['flavor',[86,83,0.49,0.85],[88,77]],
    ['tech',[55,67,0.48,0.89],[67,70]],
    ['next',[51,56,0.45,0.91],[66,71]],
    ['fear',[47,62,0.55,0.9],[65,70]],
    ['storm',[52,57,0.44,0.88],[70,70]],
    ['jd11',[45,56,0.43,0.9],[66,69]],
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

  // Match the low-resolution fallback and card effects to the full-body art.
  const palettes={
    edenup:['#075a37','#caff34','#132237','#03653a','#ccff44'],
    mr200:['#171a2a','#ffbd20','#e99b10','#131729','#ecfffc'],
    frames:['#6039d6','#00fbea','#191446','#582aca','#23ffff'],
    sealer:['#282044','#b282ff','#1a102d','#671db4','#7efaff'],
    kreck:['#00564e','#ffac32','#006059','#00564e','#ffb541'],
    tasmanian:['#8d122b','#ff6821','#250f25','#db2726','#ffae17'],
    flavor:['#222133','#ff4b20','#1f1932','#e9331a','#ffbe20'],
    tech:['#145ba4','#4defff','#eaf5ff','#134b8d','#4eeeff'],
    next:['#b40e62','#ff78be','#1d112e','#35102b','#ee2781'],
    fear:['#f7fbff','#ecd38a','#c6d4e6','#a9bcd2','#fff5c5'],
    storm:['#133864','#de1d35','#224573','#204f86','#b4fcff'],
    jd11:['#a60e1a','#fbfcff','#180e20','#df122c','#f32327']
  };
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
  // Broadcast outfit. The pose-specific hairline protects the black boom
  // mic, suit and headset. The rest of the warm ramp is skin, except for the
  // football, gold buttons and red hearts whose pigment is kept intact.
  const hairlines=[[97,4,56],[128,4,64],[105,4,63],[94,4,58],
    [76,4,58],[70,18,48],[94,24,53],[86,4,64],
    [105,4,61],[141,66,55],[89,4,53],[71,15,52],
    [135,40,55],[120,12,58],[135,4,60],[128,4,56]];
  const football={2:[150,100,20,26],3:[68,40,24,17],6:[201,22,23,16],
    7:[54,100,19,17],11:[79,124,21,16],12:[230,74,21,16],14:[122,91,22,16]};
  function broadcaster(img,run){
    const w=img.naturalWidth,h=img.naturalHeight,size=run?224:256;
    const sheet=document.createElement('canvas');sheet.width=w;sheet.height=h;
    const c=sheet.getContext('2d',{willReadFrequently:true});
    c.drawImage(img,0,0);
    const frame=c.getImageData(0,0,w,h),p=frame.data;
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const j=4*(y*w+x),r=p[j],g=p[j+1],b=p[j+2];
      if(!p[j+3]||r<13||r-g<5)continue;
      const i=Math.floor(x/size)+4*Math.floor(y/size);
      const hair=run?(i===4?[18,5,175]:null):hairlines[i];
      if(hair){
        const [left,top,width]=hair,px=(x%size-left)/width,py=(y%size-top)/width;
        if(px>0&&px<1&&py>0&&py<(px<.27?.44:px<.55?.35:.29)&&r>b+4){
          p[j]=Math.min(237,88+r*.98);
          p[j+1]=Math.min(190,51+.54*r+.4*g);
          p[j+2]=Math.min(125,25+.27*r+.58*g);
          continue;
        }
      }
      if(r<44||g<b+5||g-b<.19*(r-b)||g-b>.57*(r-b))continue;
      if(run&&i===6&&x%size<104&&y%size<132)continue;
      if(!run&&football[i]&&g-b<.315*(r-b)){
        const [cx,cy,rx,ry]=football[i];
        if(((x%size-cx)/rx)**2+((y%size-cy)/ry)**2<1)continue;
      }
      // Keep the painted shadows. Lift the midtones and soften skin highlights.
      p[j]=r*.82+76;
      p[j+1]=r*.58+g*.48+22;
      p[j+2]=r*.44+b*.54+36;
    }
    c.putImageData(frame,0,0);
    return sheet;
  }
  return {resolve,palettes,broadcaster};
})();
