'use strict';
// The same field rig drives the fitting room, multiplayer and replays.
// Wearables are drawn in the coordinates of the joint they attach to.
// No item changes a player's collision, speed or eligibility for an X.
const SevensGear=(()=>{
  const dark='#090d28',cream='#fff9dc',steel='#bce6ff',tau=Math.PI*2;
  const styles={
    fire:['#9a172d','#f34023','#ffc447'],snow:['#557699','#bedbea','#ffffff'],
    volt:['#188861','#a2f522','#ffffce'],check:['#15182e','#494980','#f9faff'],
    gold:['#672948','#ffa812','#ffff9f'],flame:['#471841','#ff364f','#ffdf80'],
    pixel:['#32187c','#cb45ec','#72ffff'],chrome:['#203c67','#87a3c7','#ecffff'],
    cage:['#193564','#93a5c7','#f1f3ff'],gilt:['#9f4a12','#f8b12c','#fff6b5'],
    voltage:['#0a635a','#adff12','#ffffc4'],fang:['#6f0f36','#f73a48','#fffcdb']
  };
  const auras={solar:'#ff9924',orbit:'#8154ff',bloom:'#ff42a0',ghost:'#14ffce'};
  const visible=(k)=>k&&k!=='team';
  const box=(c,col,x,y,w,h)=>{c.fillStyle=col;c.fillRect(Math.round(x),Math.round(y),w,h)};
  function line(c,col,w,x,y,...pts){
    c.beginPath();c.moveTo(x,y);
    for(let i=0;i<pts.length;i+=2)c.lineTo(pts[i],pts[i+1]);
    c.lineWidth=w;c.strokeStyle=col;c.stroke();
  }
  function facet(c,col,...pts){
    c.fillStyle=col;c.beginPath();c.moveTo(pts[0],pts[1]);
    for(let i=2;i<pts.length;i+=2)c.lineTo(pts[i],pts[i+1]);
    c.closePath();c.fill();
  }
  function star(c,x,y,s,color=cream){
    facet(c,color,x,y-s,x+s*.26,y-s*.25,x+s,y,x+s*.26,y+s*.25,x,y+s,x-s*.26,y+s*.25,x-s,y,x-s*.26,y-s*.25);
  }
  // Face hardware and earned shells use the original 192-pixel helmet cell.
  function helmet(c,shell,mask){
    if(shell==='champion'){
      for(const side of [-1,1]){
        c.save();c.translate(61,93);c.scale(side,1);
        for(let j=0;j<5;j++){
          const x=16+Math.sin(j*.75)*14,y=18-j*10;
          facet(c,dark,x-5,y+5,x-4,y-1,x+11,y-12,x+9,y+1,x+1,y+6);
          facet(c,j===4?cream:'#ffdf59',x-2,y+3,x-2,y,x+8,y-8,x+5,y);
        }
        c.restore();
      }
      star(c,61,86,20,dark);star(c,61,86,15,cream);star(c,61,86,9,'#feb831');
      star(c,110,49,10);
    }
    if(shell==='ice'){
      for(let j=0;j<5;j++){
        const x=34+20*j,y=63-21*Math.sin(j*.72),h=31+8*Math.sin(j*2.5);
        facet(c,dark,x-6,y+10,x-25,y-h-4,x+13,y+2,x+10,y+14);
        facet(c,'#58ebff',x-5,y+7,x-20,y-h+5,x+10,y+2,x+7,y+11);
        facet(c,'#eaffff',x-19,y-h+8,x+2,y-3,x+9,y+2,x+3,y+3);
        facet(c,'#3885ff',x-5,y+6,x-9,y-8,x+4,y+7);
      }
      star(c,26,38,10);star(c,100,58,8);
    }
    if(!visible(mask)||!styles[mask])return;
    const [edge,body,glint]=styles[mask];
    c.save();c.lineJoin='round';c.lineCap='round';
    const tubes=[[96,124,143,134,174,132,169,157,139,159,103,142]];
    if(mask==='cage')tubes.push([111,129,163,146,170,146],[127,133,125,149],[146,135,145,157],[162,133,157,156]);
    if(mask==='gilt')tubes.push([107,136,144,147,171,146],[151,134,147,158]);
    if(mask==='voltage')tubes.push([111,128,121,142,140,135,151,154,168,135]);
    if(mask==='fang'){
      facet(c,'#300d23',104,124,143,132,176,130,169,157,141,157,108,143);
      for(let i=0;i<5;i++){
        const x=111+13*i,y=i<3?129+3*i:134;
        facet(c,cream,x,y,x+9,y+1,x+4,y+([1,3].includes(i)?19:11));
      }
    }
    for(const [w,color,dy] of [[10,dark,1],[7,edge,0],[4,body,-1],[1.5,glint,-2]]){
      c.save();c.translate(0,dy);
      for(const t of tubes)line(c,color,w,...t);
      c.restore();
    }
    box(c,glint,93,121,5,5);c.restore();
  }
  // Determine which painted arm owns the pixel. The running rig has two
  // independent shoulder joints; flat action cells use pose-specific seams.
  function farArm(i,x,y){
    switch(i){
      case 2:return x>165;
      case 5:return x+y*.68>184;
      case 7:return x>140;
      case 8:return y<87&&x<213;
      case 9:return y<130;
      case 11:return x>130;
      case 12:return false;
      case 13:return x>155;
      case 14:return x>175;
      case 15:return x>163;
      default:return x>([133,151,165,132,135,160,130,137,210,181,144][i]||135);
    }
  }
  // Ink lives entirely inside the sleeve mask. Work in coordinates of the
  // forearm, including when the separate runner joint has rotated forward.
  function ink(style,x,y){
    if(style==='bands')return y%24<7||y%24>19;
    if(style==='bolt')return ((x+Math.floor(y/12)*7+y*.58)%21)<7;
    if(style==='waves')return ((y+4*Math.sin(x/4))%13)<5;
    if(style==='scales')return (y+Math.abs((x+6*(Math.floor(y/10)%2))%12-6))%10<4;
    return false;
  }
  // The hinged back plate sits behind the hips. The towel flutters on the
  // forward side of the belt. Neither prop is baked into the athlete artwork.
  function plate(c,k){
    if(!styles[k])return;
    const [shade,body,shine]=styles[k];
    facet(c,dark,-16,-15,12,-15,18,-4,15,9,7,15,-15,13,-21,4);
    facet(c,shade,-14,-13,10,-13,16,-3,13,8,7,12,-13,10,-18,4);
    facet(c,body,-13,-11,10,-11,13,-2,9,6,-12,7,-16,3);
    line(c,shine,2,-15,-5,-14,-10,10,-10);
    for(const x of [-12,7])box(c,shine,x,-8,2,2);
    if(k==='gold'){star(c,-3,-1,9,shade);star(c,-3,-1,7,shine)}
    else if(k==='pixel')for(const [x,y] of [[-11,-5],[-7,-1],[-3,3],[1,-1],[5,-5]])box(c,shine,x,y,4,4);
    else for(let i=0;i<3;i++)line(c,i<2?shade:shine,2,-12+i*6,4,-7+i*6,-5);
  }
  function towel(c,k,tail=0){
    if(!styles[k])return;
    const [shade,body,shine]=styles[k];
    for(const edge of [true,false])for(let j=19;j>=0;j--){
      const p=j/19,x=-tail*p*p+Math.sin(p*4+tail*.14)*3;
      if(edge){box(c,dark,x-8,j*2-1,18,5);continue}
      box(c,shade,x-6,j*2,14,2);
      box(c,body,x-3,j*2,9,2);
      box(c,shine,x+3,j*2,2,2);
      if(k==='check')for(let i=0;i<3;i++)box(c,(Math.floor(j/2)+i)%2?dark:shine,x-5+i*4,j*2,4,2);
      else if(k==='volt')box(c,dark,x+3-j%9,j*2,3,2);
      else if(j===15||j===17)box(c,shine,x-5,j*2,12,2);
    }
    box(c,dark,-6,-3,14,6);box(c,steel,-4,-2,9,2);
  }
  const belts=[[128,108,0],[126,121,28],[109,128,12],[115,113,3],[103,120,12],[103,111,38],[119,117,18],[98,122,14],
    [100,119,47],[115,155,72],[122,111,-8],[130,116,-9],[111,145,53],[136,126,23],[117,116,35],[117,111,35]];
  function belt(c,u,x,y,w,angle,phase,back){
    const k=back?u.gear?.plate:u.gear?.towel;
    if(!visible(k))return;
    c.save();c.translate(x,y);c.rotate(angle*Math.PI/180);
    c.translate(w*(back?(phase==null?-.49:-.37):.18),back?-4:1);
    if(back)plate(c,k);
    else{
      const speed=phase==null?0:1;
      c.rotate(.22+speed*(.84+Math.sin(phase*2)*.12));
      towel(c,k,speed*(5+Math.cos(phase*2)*5));
    }
    c.restore();
  }
  function dress(c,u,id,i,back){
    const [x,y,angle]=belts[i],f=id.startsWith('woman');
    belt(c,u,x+(f&&[0,3,4].includes(i)?15:0),y+(f&&i<5?7:0),id.toLowerCase().includes('power')?83:60,angle,null,back);
  }
  function aura(c,k,x,y,h,t){
    if(!auras[k])return;
    const col=auras[k],rr=h*.58;
    c.save();c.translate(x,y-h*.45);
    const glow=c.createRadialGradient(0,0,h*.08,0,0,h*.73);
    glow.addColorStop(0,col+'c8');glow.addColorStop(.55,col+'80');glow.addColorStop(1,col+'00');
    c.fillStyle=glow;c.fillRect(-h,-h,h*2,h*2);
    for(let j=0;j<14;j++){
      const a=t*.003+j*tau/14,v=(j*.37+t*.0006)%1;
      const px=Math.cos(a)*rr*(1-v*.27),py=h*(.52-1.15*v);
      if(k==='orbit'){
        c.beginPath();c.ellipse(0,0,rr,.32*h,.36,a,a+.23);
        c.strokeStyle=j%2?cream:col;c.lineWidth=h*.028;c.stroke();
      }else if(k==='bloom')star(c,px,py,h*(.024+.035*v),j%2?col:'#fff2fb');
      else if(k==='solar'){
        const r=rr*(1.12+.23*Math.sin(6*a));
        facet(c,j%3?col:'#ffef93',Math.cos(a-.1)*rr*.86,Math.sin(a-.1)*rr*.86,
          Math.cos(a)*r,Math.sin(a)*r,Math.cos(a+.1)*rr*.86,Math.sin(a+.1)*rr*.86);
      }else box(c,j%3?col:cream,px,py,h*.033,h*(.04+.14*v));
    }
    c.restore();
  }
  // TD choreography uses only existing grounded action frames. The movement
  // here has no effect on the ball or the player's location in the simulation.
  function dance(c,k,x,y,h,t,player){
    const p=t/1550%1,s=Math.sin(p*tau);
    c.save();c.translate(x,y);
    if(k==='shuffle'){
      const hop=Math.abs(Math.sin(p*4*tau)),cross=Math.sin(p*2*tau);
      player(h*s*.19,-h*.063*hop,h,8*p,'juke',true,cross<0);
    }else if(k==='spin'){
      const leap=Math.sin(Math.PI*p)**2;
      c.save();c.translate(0,-h*.22*leap);
      c.scale(.48+.52*Math.abs(Math.cos(p*tau)),1);
      player(0,0,h,8*p,p>.18&&p<.82?'catch':'celebrate',true,Math.cos(p*tau)<0);
      c.restore();
    }else if(k==='spike'){
      const f=(p-.28)/.28,drop=Math.min(1,Math.max(0,f));
      player(-h*.08,0,h,8*p,p<.28?'pass':p<.69?'release':'huddle',p<.28,false);
      if(f>=0){
        c.save();c.translate(h*(.21+.18*drop+.24*Math.max(0,f-1)),h*(-.81+drop*.78-.19*Math.abs(Math.sin(4*Math.max(0,f-1)))/(1+Math.max(0,f-1))));
        c.rotate(7*f);c.scale(h*.011,h*.011);Stadium.football(c,0,0);c.restore();
        if(f>=1&&f<1.56)for(let j=0;j<7;j++){
          const q=j*.46+.2;
          box(c,j%2?'#ffdb45':cream,h*(.39+(f-1)*.44*Math.cos(q)),-h*.52*(f-1)*Math.sin(q),h*.026,h*.03);
        }
      }
    }else if(k==='snowball'){
      const f=Math.max(0,(p-.31)/.4);
      player(-h*.17,0,h,8*p,p<.31?'pass':p<.72?'release':'celebrate',p<.31,false);
      if(f<1){
        const bx=h*(p<.31?-.41:.12+.4*f),by=h*(p<.31?-.90:-.79+.48*f*f);
        for(const [size,col,dy] of [[.11,'#234074',0],[.094,'#8decff',0],[.076,'#f0fdff',-.014]]){
          c.beginPath();c.arc(bx,by+dy*h,size*h,0,tau);c.fillStyle=col;c.fill();
        }
      }else for(let j=0;j<23;j++){
        const a=j*tau/23,r=h*(f-1)*(.32+.09*(j%4));
        star(c,h*.52+Math.cos(a)*r,-h*.31+Math.sin(a)*r,h*.059*(1.74-f),j%3?cream:'#68eaff');
      }
    }else player(0,-.06*h*Math.abs(s),h,p*8,'celebrate',true,false);
    c.restore();
  }
  function sample(c,u,slot,style){
    c.save();c.translate(56,36);
    if(slot==='number'){
      c.font='italic 900 40px sans-serif';c.textAlign='center';c.fillStyle=cream;c.fillText(u.num,0,14);
    }else if(!visible(style)){
      line(c,steel,4,-12,0,12,0);
    }else if(slot==='towel'){
      c.translate(0,-26);c.scale(1.35,1.35);towel(c,style);
    }else if(slot==='plate'){
      c.scale(2,2);plate(c,style);
    }else if(slot==='aura'){
      aura(c,style,0,21,48,144);
      line(c,cream,6,-9,-10,9,8);line(c,cream,6,9,-10,-9,8);
    }else if(slot==='tattoo'){
      for(let y=0;y<52;y++)for(let x=0;x<25;x++){
        box(c,ink(style,x,y)?dark:'#e5a673',x-12-Math.floor(y/7),y-26,1,1);
      }
    }else{
      const run=slot==='stride';
      if(run)Stadium.drawPlayer(c,u,0,67/2,58,2,'run');
      else dance(c,style,0,31,49,style==='snowball'?192:style==='spike'?650:485,
        (...args)=>Stadium.drawPlayer(c,u,...args));
    }
    c.restore();
  }
  return {helmet,farArm,ink,belt,dress,aura,dance,sample};
})();
