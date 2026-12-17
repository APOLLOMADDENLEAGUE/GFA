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

  // Each outfit keeps its own colours and model in the shop, on the field
  // and in replays. These five inks also drive the low-resolution fallback.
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
  // Visor, compression sleeves, gloves, cage, back plate, belt towel.
  const outfits={
    edenup:['toxic','#22873a','#d6ff71','fang','volt'],
    mr200:['chrome','#bf7a1c','#fff2bf','gilt','gold','check'],
    frames:['ice','#201853','#14ffff','chrome','pixel','pixel'],
    sealer:['ice','#201731','#d5dfff',null,'pixel'],
    kreck:['flare','#fff2cf','#f2f2ff','gilt','gold'],
    tasmanian:['flare','#b7191b','#ef5826',null,'fire'],
    flavor:['sunset','#c8300b','#ffb322',null,'fire','fire'],
    tech:['ice','#113571','#9bfaff','chrome','chrome'],
    next:['rose','#321134','#ffcee4','cage','flame','flame'],
    fear:['chrome','#b6bfde','#ffeda1','gilt','gold'],
    storm:[null,'#eef4ff','#e91b39',null,null],
    jd11:['black','#242032','#ffffff','cage','cage','chrome']
  };
  function outfit(u,id){
    const [kit,band,pants,accent,glass]=palettes[id];
    const [visor,sleeves,gloves,mask,plate,towel]=outfits[id];
    const gear={...u.gear,visor,mask,plate,towel};
    return {...u,skin:null,outfit:id,gear,kit,band,pants,accent,glass,
      dyes:{sleeves,gloves,cleats:band},look:'',model:'male',blank:false,
      num:id==='jd11'?'11':u.num};
  }

  // The emblems are outlined at the same scale as the stitched helmet
  // details. They rotate and pitch with the helmet socket, never the screen.
  const ink='#0e0c21',white='#fffdf6';
  function nib(c){
    c.lineJoin='round';c.lineCap='round';
    const path=(points)=>{
      c.beginPath();c.moveTo(points[0],points[1]);
      for(let i=2;i<points.length;i+=2)c.lineTo(points[i],points[i+1]);
    };
    function face(fill,...points){
      path(points);c.closePath();c.fillStyle=fill;c.fill();
    }
    function edge(fill,...points){
      face(fill,...points);c.strokeStyle=ink;c.lineWidth=3.2;c.stroke();
    }
    function line(color,w,...points){
      path(points);c.strokeStyle=color;c.lineWidth=w;c.stroke();
    }
    function oval(color,x,y,w,h,a=0){
      c.beginPath();c.ellipse(x,y,w,h,a,0,Math.PI*2);c.fillStyle=color;c.fill();
    }
    function grad(y1,y2,...colors){
      const g=c.createLinearGradient(0,y1,0,y2);
      colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v));return g;
    }
    function spark(x,y,h,glow){
      face(glow,x,y-h,x+h*.18,y-h*.16,x+h*.8,y,x+h*.16,y+h*.18,x,y+h,x-h*.14,y+h*.14,x-h*.8,y,x-h*.14,y-h*.14);
    }
    return {face,edge,line,oval,grad,spark};
  }

  // A copper charger in a fireproof collar and mirrored racing glasses.
  function charger({face,edge,line,oval,grad,spark}){
    const mane=grad(-48,29,white,'#d7eeff','#8196be','#354265');
    const copper=grad(-36,48,'#ffb251','#ca632d','#8b3829','#442033');
    edge('#6d2a21',10,-29,15,-58,24,-48,24,-28);
    face('#ffc383',15,-34,16,-51,20,-43,21,-35);
    edge(mane,-16,38,-41,40,-35,27,-64,32,-52,17,-73,16,-58,1,-74,-3,-51,-14,
      -66,-21,-42,-28,-55,-40,-33,-37,-34,-53,-16,-45,1,-54,18,-43,2,2);
    face('#8196b7',-8,-30,-28,-13,-55,-6,-43,0,-53,9,-32,5,-49,23,-18,9,-24,23,3,3);
    line(white,4,-50,-16,-24,-22,-11,-31);
    line(white,4,-46,-32,-26,-31,-18,-37);
    line('#e8f9ff',3,-53,9,-33,-1,-22,-10);
    edge(copper,-35,37,-24,9,-19,-24,-6,-39,15,-36,30,-25,33,-11,62,14,67,26,63,38,
      54,44,39,42,19,32,7,29,-1,46,-17,49);
    edge('#bc552b',-18,-20,-28,-54,-16,-51,-7,-42,-2,-27);
    face('#491936',-17,-26,-23,-47,-15,-43,-9,-34);
    line('#ffca84',2,-23,-50,-16,-47,-9,-39);
    face('#7c3027',-24,30,-11,15,-12,-2,2,11,17,14,7,25,-7,34,-12,44);
    face('#ffae62',-21,20,-13,-11,0,11,-11,7);
    face('#66252a',7,5,23,6,46,24,32,27,12,19);
    face('#ffad56',17,3,27,5,50,15,43,19,29,16);
    edge(grad(12,42,'#e58145','#b04d31','#693136'),35,22,51,13,63,15,68,24,65,38,56,43,41,42,24,33);
    oval('#41162a',59,24,3.8,6,.29);oval('#ffb573',54,21,3,1.5,-.8);
    line(ink,3,29,26,40,33,51,36,62,34);
    face(white,30,26,42,31,54,33,42,33);
    face(mane,-4,-37,13,-47,30,-39,17,-40,36,-26,18,-32,22,-21,11,-25,8,-14,0,-22);
    line(white,3,11,-38,25,-34);
    face('#fff9eb',13,-22,18,-26,31,-4,52,13,44,17,24,4);
    edge('#221a32',-22,-13,8,-22,35,-20,43,-12,42,0,35,4,29,0,25,6,11,9,0,4,-4,-6,-21,-5);
    const glass=grad(-17,4,'#ef2840','#f97615','#ffed50','#ff670a');
    face(glass,0,-11,8,-17,26,-16,24,-4,20,2,10,4,4,1);
    face(glass,29,-16,38,-14,39,-3,35,0,31,-4);
    face('#fff4c4',6,-13,12,-15,8,-2,5,-4);
    line('#fff4c4',2,15,-14,12,-5);spark(23,-15,10,white);
    edge('#192444',-34,28,-17,39,0,40,3,47,-9,53,-20,52,-37,40);
    line('#fe4619',4,-32,34,-18,44,-5,45);
    oval('#ffd25d',-17,44,4,4);
  }

  function devil({face,edge,line,oval,grad,spark}){
    const horn=grad(-62,-15,'#fff1a8','#ff9218','#ba3214','#661023');
    edge(horn,8,-19,21,-40,33,-63,42,-48,43,-29,32,-9);
    const red=grad(-49,44,'#ff6141','#d52129','#910e21','#520d29');
    edge(red,-42,27,-34,15,-55,6,-37,-2,-55,-20,-28,-17,-44,-39,-22,-35,-21,-54,-3,-42,
      6,-54,15,-41,29,-36,35,-23,35,-6,48,6,45,15,38,17,32,35,21,47,7,48,-13,36,-24,44);
    face('#780f26',-28,-9,-42,-29,-18,-21,-14,-38,2,-30,-9,5,-33,19,-30,10,-41,3);
    edge(horn,-24,-6,-43,-23,-55,-43,-49,-67,-37,-47,-25,-39,-9,-32,-4,-19);
    face('#ffca3f',-46,-55,-42,-35,-27,-19,-42,-27,-50,-42);
    line('#9a2216',2,-42,-29,-30,-40);line('#9a2216',2,-33,-19,-16,-33);
    line('#ffdd7c',3,28,-32,34,-54,37,-40);
    edge('#f0342a',-19,0,-53,-10,-40,7,-23,15);
    face('#7d0e27',-21,4,-43,-6,-33,6,-19,10);
    face('#ff422c',-12,-13,9,-28,28,-30,35,-16,21,-11,4,-18);
    edge('#f98823',-8,-11,17,-4,12,5,4,5,-1,0);
    edge('#f98823',27,-3,38,-12,35,0,28,4);
    line('#fffccc',4,1,-6,12,-3);line('#fffccc',3,31,-3,35,-6);spark(6,-5,9,white);
    face('#ff6e33',21,2,29,1,39,9,25,8);
    line('#6d1023',3,20,7,28,11,34,9);
    edge('#2e0a22',-10,6,6,14,25,18,39,15,33,28,24,35,11,32,-2,21);
    face(white,-6,9,4,15,12,25,12,17,31,20,34,23,37,18,34,25,22,27,10,25,3,20);
    face('#ffa223',-2,16,6,23,1,7);
    face('#e43b28',3,27,20,35,31,29,21,40,9,36);
    line('#ffa132',3,-28,26,-13,17,-6,25);
  }
  function warden({face,edge,line,oval,grad}){
    edge(grad(-52,50,'#8552bc','#3f2366','#181534'),-47,42,-44,15,-55,-2,-43,-34,
      -12,-50,14,-48,40,-27,49,4,41,41,47,56,23,47,-2,54,-29,45,-57,53);
    face('#33244e',-35,-3,-34,-29,-21,-39,-28,-15,-15,-19,-25,7,-39,23,-21,29,-43,40);
    face(ink,-13,-5,18,-31,39,-18,42,4,34,33,15,42,-13,28);
    edge(grad(-5,38,'#fffce7','#cbd0de','#7966bd'),-9,4,1,-12,20,-19,36,-10,41,3,37,17,29,33,13,37,-4,29);
    face(ink,-6,-1,17,7,13,14,3,14,-5,8);face(ink,24,7,39,-3,35,9,27,12);
    line('#64fbff',4,-1,5,10,9);line('#64fbff',4,29,7,35,3);
    face(ink,16,21,21,13,27,21,21,19);
    for(let i=0;i<4;i++)line(ink,2,7+i*6,23,10+i*6,31);
    edge('#6f46ac',-36,14,-20,-21,14,-41,39,-27,46,-5,23,-16,0,-8,-21,18,-21,42);
    line('#d4aaef',3,-27,-3,-7,-24,16,-31,36,-23);
    line('#b06aff',4,-39,38,-17,34,11,42,34,38);
    oval('#fcd455',-16,37,7,7);oval('#ea6fff',-16,36,4,4);
  }
  function trim(id,{face,line,edge,oval,grad,spark}){
    const silver=grad(-39,14,white,'#88aece','#f4feff','#566a92');
    const gold=grad(-55,8,'#fff9ba','#ffa313','#fff09a','#ca6912');
    switch(id){
      case 'edenup':
        edge('#124532',-45,-2,-63,-22,-30,-23,-42,-39,-18,-35,-8,-51,15,-43,43,-18,18,-19,4,-10,-9,7,-12,-4,-25,13);
        face('#65c720',-52,-17,-16,-19,-24,-29,-11,-27,-5,-40,15,-37,33,-22,10,-27,-3,-19,-18,-9,-32,1,-32,-10);
        face(ink,-8,-38,18,-32,6,-26,-4,-30);
        oval('#ffff50',5,-31,4,3);line('#217530',2,5,-34,5,-29);
        edge(white,22,23,32,26,23,42);edge(white,41,25,49,24,40,40);break;
      case 'mr200':
        edge(gold,-52,-17,-29,-25,-43,-32,-16,-34,-30,-46,7,-46,29,-25,3,-31,9,-22,-19,-25,-11,-16);
        for(let j=0;j<3;j++)for(let i=0;i<4;i++){
          const x=-38+i*8,y=-9+j*7-i;
          face((i+j)%2?ink:white,x,y,x+8,y-1,x+8,y+6,x,y+7);
        }
        line('#ffcc38',2,-37,13,-5,9);spark(24,-25,9,white);break;
      case 'frames':
        edge('#321657',-51,-5,-45,-24,-4,-29,0,-12,-4,8,-30,18,-49,13);
        for(let y=0;y<4;y++)for(let x=0;x<5;x++){
          const n=x+y*5;
          if((n%7===1||n%7===6)&&y<3)continue;
          const a=x*7-42,b=y*7-16-x;
          face(y===0?'#ff66eb':y<3?'#40e8ff':'#af70f8',a,b,a+6,b-1,a+6,b+5,a,b+6);
        }
        line('#fd99f9',3,-22,-33,2,-36,28,-20);
        for(let x=0;x<4;x++)line('#b6ffff',2,10+x*10,-2,7+x*10,6);break;
      case 'kreck':
        edge(gold,-42,-18,-46,-50,-27,-37,-20,-62,-3,-43,10,-63,19,-39,32,-48,29,-22,-2,-25);
        line('#8e4c18',4,-39,-25,-10,-32,24,-27);
        line(white,2,-39,-28,-9,-35,24,-30);
        for(const [x,y] of [[-44,-51],[-20,-62],[10,-63],[32,-48]])oval('#ffe778',x,y,4,4);
        edge('#00564e',-17,-43,-8,-53,1,-44,-6,-35);spark(-10,-44,6,'#87ffe0');
        edge('#fec045',-42,-5,-33,-17,-15,-20,1,-13,-4,0,-21,8,-36,7);
        line('#8c4422',5,-34,-1,-12,-9);line('#fff1c5',3,-32,-4,-14,-11);break;
      case 'tech':
        for(let i=0;i<3;i++){
          const y=8*i;
          edge(i===2?'#041a42':'#22488d',-44,y,-18,y-7,-7,y+6,-49,y+16,-55,y+14);
          line('#51eaff',2.3,-50,y+11,-11,y+2);
        }
        edge(gold,-57,-54,-18,-37,13,-19,47,-59,44,-26,20,-6,2,-6,-44,-30);
        line('#1279ae',7,-45,-43,11,-15,39,-43);line('#63fdff',5,-35,-41,11,-18,38,-47);
        oval(ink,14,-17,10,10);oval('#74f9ff',14,-17,7,7);spark(14,-17,12,white);
        edge('#1e4784',-4,16,22,26,45,26,39,42,23,50,4,38);line('#5ffffc',3,5,27,24,36,39,33);break;
      case 'next':
        edge('#9a1550',-4,-29,-19,-30,-27,-22,-40,-27,-49,-19,-48,-7,-27,13,-5,3,2,-10);
        face('#ff80c5',-6,-24,-18,-25,-26,-15,-39,-22,-44,-17,-43,-9,-26,8,-8,0,-3,-11);
        line(ink,4,-26,-19,-22,-13,-31,-10,-25,4);
        edge(white,-18,-5,1,-15,-4,-20,13,-15,1,1,2,-7);
        spark(-40,-19,8,white);spark(-15,-32,7,white);break;
      case 'fear':
        for(let i=3;i>=0;i--){
          const y=i*11;
          edge(i%2?'#cedcef':white,-6,-7+y*.68,-26,-7+y*.55,-64+i*4,-42+y*1.25,-46,-37+y*1.24,-19,-21+y*.7,-6,-18+y*.68);
          line('#8caac6',2,-49+i*4,-31+y*1.25,-27,-14+y*.6,-15,-12+y*.6);
        }
        oval('#fff0a7',-12,2,6,7);
        oval('#fff0a75e',0,-56,39,9);oval('#ffc236',0,-56,34,6);
        oval('#fffbe2',0,-56,34,4);oval('#586790',1,-57,28,2);
        spark(-26,-56,12,white);spark(22,-55,9,white);break;
      case 'jd11':
        for(const dx of [-13,1]){
          edge(white,dx+1,-23,dx+11,-29,dx-2,4,dx-14,9);
        }
        line('#f34039',3,-42,14,-8,7);line(white,2,-44,19,-15,14);break;
    }
  }
  // ColeWorld's cowl and wing tabs follow the supplied comic reference.
  function captain({face,edge,line,oval,grad,spark},charge){
    const navy=grad(-52,38,'#afdeff','#3a78c0','#103267','#061029','#1a4681');
    const silver=grad(-41,7,white,'#d1edff','#8294c2');
    const skin=grad(2,46,'#a75949','#ffbd84','#ffdbab','#c6805e');
    edge(silver,34,-18,47,-25,53,-38,55,-25,52,-16,59,-21,53,-8,37,3);
    edge(navy,-42,20,-46,-1,-42,-22,-32,-37,-16,-46,2,-49,21,-44,35,-32,
      41,-16,43,0,41,7,44,16,40,35,33,46,15,50,2,43,-12,48,-32,38);
    face('#071129',-39,2,-28,11,-15,9,-22,-4,-15,-18,-2,-31,17,-39,33,-30,40,-14,27,-21,4,-12,0,-3,13,7,17,33,8,36,-4,32,-13,41,-33,30);
    line('#96dfff',3,-42,-9,-36,-24,-27,-33,-12,-41);
    line('#408bcc',3,-35,24,-22,36,-13,36);
    edge(silver,-25,5,-43,-4,-52,-16,-56,-33,-44,-23,-36,-20,-44,-34,-44,-41,-30,-31,-25,-17,-16,-7);
    face(white,-25,-6,-47,-21,-42,-12,-32,-5);
    line('#4c6898',2,-44,-22,-34,-14,-30,-7);
    edge('#d9986d',-22,7,-15,0,-7,6,-8,18,-14,23,-21,17);
    line('#7a3642',2,-18,10,-16,7,-13,11,-15,16);
    // Open jaw and chin, with the cowl dipping over the cheekbones.
    edge(skin,-3,14,7,10,19,14,28,8,39,9,42,22,38,36,33,45,19,47,7,40,1,30);
    face('#b4674d',-1,18,5,14,12,17,7,25,12,37,25,45,17,44,6,36);
    face('#a45b4c',34,11,39,12,41,24,34,21);
    line('#562d35',2.5,11,29,19,27,31,27,36,30);
    face(white,15,30,32,29,27,32,18,32);
    line('#8e4b43',1.6,18,34,26,34);
    face('#fff4c5',20,39,32,37,27,42,20,42);
    edge('#1a4585',-8,11,-10,-6,8,-6,19,0,24,1,35,-6,41,-4,42,7,34,12,30,11,27,17,21,14,16,10,9,12,-2,16);
    face('#81beff',-9,-5,3,-4,21,4,14,4,-5,-1);
    face('#183160',19,2,28,4,30,11,27,17,22,15);
    line('#8d533f',2,22,19,28,21,32,18);
    edge(white,-2,-4,6,-33,19,-36,34,-9,25,-7,22,-13,9,-11,7,-4);
    face('#131c3e',11,-18,13,-28,18,-19);
    for(const pts of [[-4,1,5,0,17,6,13,10,4,10,-2,7],[30,5,39,0,42,1,39,7,32,8]]){
      edge('#f8c48d',...pts);
    }
    face(white,0,3,13,6,11,8,5,8);face(white,32,6,40,2,37,6);
    oval('#052450',10,6,2.5,3);oval('#052450',37,4,1.6,2.4);
    if(charge){
      const large=charge===2;
      const arcs=large?[[8,6,-7,9,-18,4,-36,14,-52,5,-67,9,-79,-5],
        [36,4,52,8,47,-4,64,-14,61,-26,77,-33]]:
        [[8,6,-17,-2,-26,7,-36,1,-45,10,-60,4],[36,4,50,-9,58,-5,67,-20]];
      for(const arc of arcs){
        line('#073fff',11,...arc);line('#54eaff',6,...arc);line(white,2.5,...arc);
      }
      oval('#c2ffff',8,6,12,5,.14);oval('#c2ffff',37,4,6,4,-.2);
      spark(8,6,large?21:13,white);spark(37,4,large?13:9,white);
    }
  }

  // Share the finished helmet between the stride and action rigs.
  const faces={flavor:charger,tasmanian:devil,sealer:warden,storm:captain},heads=new Map();
  function head(c,u,x,y,size,angle,helmets){
    const id=u.outfit,charge=u.surge||0;
    const name=id+charge;
    let cap=heads.get(name);
    if(!cap){
      cap=document.createElement('canvas');cap.width=cap.height=168;
      const pen=cap.getContext('2d');
      pen.translate(84,84);
      const brush=nib(pen);
      if(faces[id])faces[id](brush,charge);
      else{
        helmets.draw(pen,u,0,0,100);
        trim(id,brush);
      }
      heads.set(name,cap);
    }
    c.save();c.translate(x,y);c.rotate(angle);c.scale(size/100,size/100);
    c.drawImage(cap,-84,-84);c.restore();
  }

  // Both teams wear uniform sets. The visor tint follows the card motif.
  // Only the two MVPs get a custom tournament silhouette.
  const lenses={mist:'toxic',bats:'violet',ghost:'ice',slice:'rose',claw:'flare',shock:'prism',
    orbit:'clear',moon:'flare',rush:'black',slash:'rose',vortex:'ice'};
  function resolve(u){
    const id=u.skin;
    if(!id)return u;
    if(outfits[id])return outfit(u,id);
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
  return {resolve,head,palettes,broadcaster};
})();
