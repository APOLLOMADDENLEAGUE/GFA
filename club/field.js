
const X=x=>67+x*9.66,Y=y=>22+y*9.6;
function rect(x,y,w,h,color){ctx.fillStyle=color;ctx.fillRect(x,y,w,h)}
function oval(x,y,w,h,color){
  ctx.fillStyle=color;ctx.beginPath();ctx.ellipse(x,y,w,h,0,0,7);ctx.fill();
}
function drawText(s,x,y,size,color='#fff'){
  ctx.textAlign='center';ctx.font='bold '+size+'px Arial';ctx.fillStyle=color;ctx.fillText(s,x,y);
}
function stroke(path,color,width,dash=[]){
  ctx.lineWidth=width;ctx.lineCap='round';ctx.lineJoin='round';ctx.strokeStyle=color;ctx.setLineDash(dash);
  ctx.beginPath();path.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.stroke();ctx.setLineDash([]);
}
function ballAt(x,y,dir=-.4){
  ctx.save();ctx.translate(x,y);ctx.rotate(dir);oval(0,0,10,6,'#32170f');oval(0,0,9,5,'#b95726');
  stroke([[-4,-1],[3,-1]],'white',1.6);ctx.restore();
}
function athlete(x,y,which,run,face=1,scale=1,has=false){
  const side=sides[which],t=team(side.team),light=which===1&&side.away===sides[0].away?!side.away:side.away;
  const kit=light?'#f5f7ff':t.color,trim=light?t.color:'#eef2ff',outline='#071328',skin='#ac6643';
  ctx.save();ctx.translate(x,y);ctx.scale(scale*face,scale);oval(0,2,15,5,'#001c3577');
  const swing=Math.sin(run)*8,hop=Math.abs(Math.cos(run))*1.8;
  ctx.translate(0,-hop);
  for(const dir of [-1,1]){
    const k=dir*swing;
    const leg=[[-2,-13],[k*.6+1,-7],[-2+k,-1+(k<0?-2:0)]];
    stroke(leg,outline,8);stroke(leg,trim,5);
    stroke([leg[2],[leg[2][0]+4,leg[2][1]]],outline,4);
  }
  stroke([[0,-21],[-2,-14]],outline,18);stroke([[0,-21],[-2,-14]],kit,14);
  stroke([[-6,-13],[3,-13]],trim,2);
  const arm=[[-2,-21],[-5-swing*.72,-16],[1-swing,-15]];
  stroke(arm,outline,7);stroke(arm,kit,4);oval(1-swing,-15,2.5,2.5,skin);
  oval(3,-30,11,10,outline);oval(3,-30,9,8,kit);oval(5,-35,5,2,'#ffffff88');
  rect(7,-32,7,5,outline);stroke([[8,-27],[15,-27],[14,-23],[7,-23]],'#bdcfe2',1.8);
  if(has)ballAt(10,-15);
  ctx.restore();
}
function grid(g){
  rect(0,0,1100,528,'#daf3ee');
  for(let i=0;i<20;i++)rect(X(5*i),22,49,480,i%2?'#187653':'#15704c');
  for(let i=0;i<2;i++){
    const x=i?X(100):0;
    rect(x,22,67,480,team(sides[i?g.attack:1-g.attack].team).color);
    ctx.save();ctx.translate(x+34,262);ctx.rotate(-Math.PI/2);drawText('G F A   •   S E V E N S',0,11,29);ctx.restore();
  }
  for(let i=0;i<=100;i++){
    if(i%5===0)rect(X(i)-1,22,2,480,'#ffffff85');
    for(const y of [29,190,329,485])rect(X(i),y,1.4,9,'#ffffffa6');
    if(i>0&&i<100&&i%10===0)for(const y of [99,445])drawText(Math.min(i,100-i),X(i),y,26,'#ffffff99');
  }
  rect(X(g.x)-1,22,3,480,'#6bb8ff');rect(X(g.line)-1,22,4,480,'#ffdb4b');
  g.routes.forEach(route=>stroke(route.map(([x,y])=>[X(x),Y(y)]),'#fff38f',4,[7,7]));
  const f=Math.min(1,(performance.now()-lastRec)/49);
  const people=[];
  for(const k of ['o','d'])g[k].forEach(([x,y],i)=>{
    const before=previous?.[k]?.[i]||[x,y];
    if(g.stage==='live'&&previous?.stage==='live'){x=before[0]*(1-f)+x*f;y=before[1]*(1-f)+y*f}
    const flip=k==='o'||(g.stage==='live'&&x<g.o[g.runner][0])?1:-1;
    people.push({k,i,x:X(x),y:Y(y)+10,flip});
  });
  const tags=[];
  const size=ctx.canvas.clientWidth<570?1.29:.96;
  for(const {k,i,x,y,flip} of people.sort((a,b)=>a.y-b.y)){
    const offense=k==='o',who=offense?g.attack:1-g.attack;
    const has=offense&&i===g.runner&&!g.ball;
    if(has)oval(x,y+1,18,7,g.evade?'#50fffc':'#ffe779');
    athlete(x,y,who,g.stage==='live'?g.t*16+i:0,flip,size,has);
    if(offense&&g.side===g.attack&&i>=1&&i<=3&&!g.runner&&!g.ball&&!g.scramble)tags.push([i,x,y<75?y+27:y-54*size]);
  }
  for(const [n,x,y] of tags){
    oval(x,y,15*size,15*size,'#121c32');drawText(n,x,y+7*size,21*size,'#ffec86');
  }
  if(g.ball){
    const [x,y,z]=g.ball;oval(X(x),Y(y),8,3,'#001c3577');ballAt(X(x),Y(y)-25-z*60,performance.now()/80);
  }
}
function draw(){
  if(!game||!ctx)return;
  const g=game;
  if(mode==='seven')grid(g);
  else if(mode==='dash'){
    rect(0,0,1100,220,'#213a54');
    for(let i=0;i<2;i++){
      const y=i*109;rect(0,y,1100,106,i===g.side?'#255e86':'#16304b');
      for(let j=0;j<=40;j++)rect(52+j*25,y,2,j%5?8:106,'#ffffff33');
      if(sides[i]){
        athlete(52+g.progress[i]*25,y+91,i,g.progress[i]===0?0:performance.now()/67,1,1.62);
        drawText(sides[i].name+(i===g.side?' · you':''),550,y+32,22);
      }
    }
    for(let i=0;i<22;i++)for(let j=0;j<2;j++)rect(1050+j*10,i*10,10,10,(i+j)%2?'white':'black');
  }else if(mode==='kick'){
    rect(0,0,1100,320,'#0a344a');
    for(let i=0;i<7;i++)rect(0,134+i*28,1100,28,i%2?'#166c4a':'#197650');
    const pos=n=>100+n*900,x=pos(g.target);
    stroke([[x,304],[x,192]],'#ffda50',13);stroke([[x-94,28],[x-94,192],[x+94,192],[x+94,28]],'#ffda50',10);
    rect(100,229,900,6,'#bdd5ec');rect(x-94,224,188,16,'#ffda50');
    ctx.save();ctx.translate(pos(g.mark===-1?g.meter:g.mark),g.mark===-1?230:115);ctx.scale(2.6,2.6);ballAt(0,0,-1.1);ctx.restore();
    drawText('WIND   '+(g.wind>0?'→':'←')+'  '+Math.abs(Math.round(g.wind*100)),550,293,25);
  }else{
    rect(0,0,1100,320,'#106b4b');
    for(let i=0;i<4;i++)rect(0,32+i*80,1100,3,'#fff7');
    for(let i=0;i<3;i++){
      const x=210+i*340;
      stroke([[550,295],[x,135]],i===g.free?'#78ff86':'#fae58b',7,[10,9]);
      athlete(x,145,0,performance.now()/133,1,1.7);
      if(g.free!==i)athlete(x+49,136,0,0,-1,1.6);
      drawText(i===g.free?'OPEN':i+1,x,52,30);
    }
    athlete(550,305,0,0,1,1.65,true);
  }
  anim=requestAnimationFrame(draw);
}
