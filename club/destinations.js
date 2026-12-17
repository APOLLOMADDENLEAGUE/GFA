'use strict';
// Appearance only. The server owns home-field unlocks, physics and weather.
// Keep the moving landmarks in normalized panorama space for every camera.
const SevensDestinations=(()=>{
  const list=[
    {id:'backyard',name:'The Backyard',area:'Block party',price:300,
      sky:'#8d639b',accent:'#ffca7f',turf:['#3c7538','#48813c'],ink:'#fffbd5',light:'#fff68d',
      detail:'Run routes beneath the treehouse. Fireflies light up the picket fence as the neighborhood gathers under strings of lights.'},
    {id:'tokyo',name:'Neo Tokyo',area:'Shibuya',price:600,
      sky:'#441572',accent:'#f981ff',turf:['#382664','#453078'],ink:'#f6dcff',light:'#6efcff',
      detail:'Follow the magenta koi over the neon skyline. Cyan circuit lines run through violet turf under the elevated train.'},
    {id:'valhalla',name:'Valhalla',area:'Northern fjords',price:700,
      sky:'#14748b',accent:'#8bffe0',turf:['#2a5c75','#396f8b'],ink:'#f2fdff',light:'#8bffeb',
      detail:'A Viking hall overlooks a frozen fjord. The northern lights ripple behind the peaks and frost traces the sidelines.'},
    {id:'underworld',name:'The Underworld',area:'Caldera',price:800,
      sky:'#6a162b',accent:'#ffa767',turf:['#401c2c','#50212e'],ink:'#ffe7cb',light:'#ffa24a',
      detail:'Embers rise above the stands and lava pulses through the volcanic rock as the crater throws sparks across the sky.'},
    {id:'void',name:'The Void',area:'Event horizon',price:900,
      sky:'#1d1254',accent:'#cd98ff',turf:['#191842','#23234f'],ink:'#dfddff',light:'#ba9bff',
      detail:'A field suspended among floating crystals and constellations. Watch stars spiral into the black hole beyond midfield.'},
    {id:'gfa',name:'GFA Stadium',area:'Championship',price:1000,
      sky:'#202764',accent:'#ffdc78',turf:['#09583c','#126c4e'],ink:'#eaffef',light:'#ffdf85',
      detail:'A championship crowd under a retractable roof. The trophy lights up the big screen as fireworks burst overhead.'}
  ];
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  const colors=['#ffdc7d','#ff974b','#fefeed','#8fd3ff','#ff486d'];
  const tau=Math.PI*2;
  // The panorama occupies 56% of the full art height on the sideline.
  // Reuse this space in the shop and on kicks by passing the full image bounds.
  function skyline(c,id,{x=0,y=0,width:w,height:h},now,mode){
    if(!now||reduce.matches)return;
    const t=now*.001,mid=x+w/2,unit=Math.max(1,h/120);
    const point=(px,py,size,col)=>{
      c.fillStyle=col;
      c.fillRect(Math.round(px),Math.round(py),size,size);
    };
    c.save();
    c.beginPath();c.rect(0,y,c.canvas.width,h*.555);c.clip();
    if(id==='underworld'){
      // A ballistic plume blooms with each pulse of the caldera.
      for(let i=0;i<57;i++){
        const u=(t*.51+i*.43)%1;
        const px=mid+Math.sin(i*7)*h*.46*u,py=y+h*(.189-u*(1-u)*(.36+.22*Math.cos(i*5)));
        c.globalAlpha=.93-u*.7;
        point(px,py,unit*(1.15-.6*u),colors[i%3]);
      }
    }else if(id==='void'){
      for(let i=0;i<46;i++){
        const phase=t*(1.17+i%6*.2)+i*tau/46;
        const factor=.2+.38*(1-(i*.13+t*.1)%1);
        const dx=Math.cos(phase)*factor,dy=Math.sin(phase)*factor*.18;
        if(Math.abs(dx)<.15&&dy<0)continue;
        c.globalAlpha=.8-.3*Math.cos(phase);
        point(mid+dx*h,y+h*(.237+dy),unit*.8,i%2?'#fff1ff':'#72d9ff');
      }
    }else if(id==='tokyo'){
      // Holographic scan bars and taxis crossing in two directions.
      for(let z=0;z<2;z++){
        const p=(t*(.058+z*.024)+z*.6)%1,dir=z?-1:1;
        const x=mid+w*(p-.5)*dir,cy=y+h*(.116+.15*z+.013*Math.sin(t*3+z));
        const s=Math.min(w*.004,h*.013);
        c.fillStyle=z?'#fe60ff':'#2cffff';
        c.globalAlpha=.48;c.fillRect(x,cy,-dir*s*11,s*.44);
        c.globalAlpha=1;c.fillRect(x,cy-s*.8,-dir*s*4,s*1.22);
        c.fillStyle='#fff';c.fillRect(x,cy-s*.7,-dir*s*1.4,s*.68);
      }
      c.fillStyle='#ff6ffb40';
      c.fillRect(mid-h*.44,y+h*(.03+t*.12%.19),h*.35,unit);
    }else if(id==='backyard'){
      // A flock crosses high above the houses.
      c.strokeStyle='#2e1e40';c.lineWidth=unit*.7;
      for(let i=0;i<7;i++){
        const cx=mid+w*((t*.034)%1-.5)-h*i*.036,cy=y+(.14+Math.sin(t*1.3+i)*.022+.012*i)*h;
        const wing=Math.sin(t*5+i)*unit*1.4;
        c.beginPath();c.moveTo(cx-unit*2,cy-wing);c.lineTo(cx,cy);c.lineTo(cx+unit*2,cy-wing);c.stroke();
      }
    }else if(id==='gfa'){
      // Curved roof sections on moving trusses retract from center.
      c.save();c.translate(mid,y);c.scale(Math.min(w/3,h),h);
      const open=.006+.232*Math.min(1,(1-Math.cos(t*.33))*1.3);
      for(let i=-1;i<=1;i+=2){
        c.save();c.scale(i,1);
        c.fillStyle='#101937';c.strokeStyle='#8ba4c9';c.lineWidth=.005;
        c.beginPath();c.moveTo(open,0);c.lineTo(.243,0);c.lineTo(.16,.091);c.lineTo(open*.65,.091);
        c.closePath();c.fill();c.stroke();c.clip();
        for(let x=open+.02;x<.25;x+=.026){
          c.beginPath();c.moveTo(x,0);c.lineTo(.68*x,.091);c.stroke();
        }
        c.fillStyle='#fbe57b';c.fillRect(0,.08,.25,.009);c.restore();
      }
      c.restore();
      for(let i=0;i<3;i++){
        const u=(t*.45+i*.341)%1,px=mid+(i-1)*h*.52,py=y+h*(.096+.05*(i%2));
        c.globalAlpha=1-u*u;
        for(let j=0;j<23;j++){
          const angle=j/23*tau,dist=h*.225*u*(1-u*.39);
          point(px+Math.cos(angle)*dist,py+Math.sin(angle)*dist+h*u*u*.077,unit*(1-.46*u),colors[j%2?i+2:0]);
        }
      }
    }
    if(id==='valhalla'||mode==='aurora'){
      const beam=c.createLinearGradient(0,y,0,y+h*.21);
      beam.addColorStop(0,'#15cfff18');beam.addColorStop(.65,'#2bffdcb3');beam.addColorStop(1,'#a595ff00');
      c.globalCompositeOperation='screen';c.fillStyle=beam;
      const dx=c.canvas.width/64;
      for(let i=0;i<64;i++){
        const a=Math.cos(t*1.5+i*.31),b=Math.sin(t*.9+i*.72);
        c.globalAlpha=.48+a*.31+b*.17;
        c.fillRect(i*dx,y,dx+1,h*(.156+.039*a+.02*b));
      }
    }
    if(id==='backyard'||id==='underworld'||id==='valhalla'||mode==='winter'){
      for(let i=1;i<65;i++){
        const phase=t*(.076+.085*(i%9)/9)+i*.83;
        const px=(i*.236%1)*c.canvas.width+Math.sin(i+t)*h*.039;
        const fire=id==='underworld',snow=mode==='winter'||id==='valhalla';
        const py=y+h*(snow?(phase%1)*.56:fire?.56-.3*(phase%1):.27+.23*((i*5%9)/9)+Math.sin(i+t*1.3)*.041);
        c.globalAlpha=.55+.4*Math.sin(t*2.12+i);
        point(px,py,unit*(.66+i%3*.23),snow?'#fff':fire?'#ffde75':'#edff9e');
      }
    }
    c.restore();
  }
  // Bake solid patterns once per turf. Highlights remain behind yard lines.
  function inlay(c,id,w,h,rand,r){
    if(id==='tokyo'){
      for(let i=0;i<85;i++){
        const x=rand(w),y=rand(h),dir=i%2?1:-1,tint=i%4?'#61ddff22':'#ff66d82b';
        c.strokeStyle=tint;c.beginPath();c.moveTo(x,y);c.lineTo(x+23,y);
        c.lineTo(x+38,y+15*dir);c.lineTo(x+73,y+15*dir);c.stroke();
        r(x+71,y+15*dir-1,4,3,tint);
      }
    }else if(id==='underworld'||id==='valhalla'){
      const cold=id==='valhalla';
      for(let i=0;i<64;i++){
        let x=rand(w),y=i%2?h:0;
        c.beginPath();c.moveTo(x,y);
        const len=rand(8)+2;
        for(let n=0;n<len;n++){
          x+=rand(35)-17;y+=(i%2?-1:1)*(rand(14)+2);c.lineTo(x,y);
        }
        c.lineWidth=4;c.strokeStyle=cold?'#051d4126':'#ff5b1425';c.stroke();
        c.lineWidth=1;c.strokeStyle=cold?'#9ffaff33':'#ff7b244f';c.stroke();
      }
    }else if(id==='void'){
      for(let i=0;i<155;i++){
        const x=rand(w),y=rand(h),size=1+rand(4);
        r(x-size,y,size*2,1,'#adc6ff44');r(x,y-size,1,size*2,'#d1b6ff3d');
      }
    }else if(id==='backyard'){
      for(let i=0;i<350;i++){
        const x=rand(w),y=rand(80)+(i%2?h-80:0);
        r(x,y,4,2,i%2?'#ffe68344':'#ef9a6140');
      }
    }else if(id==='gfa'){
      for(let i=-h;i<w;i+=60){
        c.fillStyle='#e0ffba09';
        c.beginPath();c.moveTo(i,0);c.lineTo(i+30,0);c.lineTo(i+h+30,h);c.lineTo(i+h,h);c.fill();
      }
    }
  }
  function accent(c,id,mode,{X,Y,k,v,now},still){
    const t=still?0:now*.001;
    if(!['void','underworld','tokyo','gfa','backyard'].includes(id)&&mode!=='aurora')return;
    c.save();
    const tones={void:['#e074ff','#693af3'],underworld:['#ff2e16','#ffb34c'],tokyo:['#ff42d7','#37dfff'],
      gfa:['#ff9548','#ffdc91'],backyard:['#eaff68','#fff49e']};
    const col=mode==='aurora'?['#53ffdc','#d88bff']:tones[id];
    for(const side of [0,1]){
      const edge=Y(side*50),sign=side?-1:1;
      for(let i=0;i<15;i++){
        const x=X(i*8-10),next=x+8*k;
        if(x>c.canvas.width||next<0)continue;
        const power=.5+.5*Math.sin((i+side)*1.6+t*2);
        c.fillStyle=col[(i+side)%2];
        c.globalAlpha=.33+power*.52;
        c.fillRect(x,edge+sign*4,k*7.65,sign*2);
        c.globalAlpha=.04+power*.06;
        c.fillRect(x,edge,k*7.65,sign*v*1.4);
        if(still)continue;
        if(id==='backyard'||id==='underworld'){
          for(let j=0;j<4;j++){
            const phase=(t*.73+i*.432+j*.14)%1;
            c.globalAlpha=.8*(1-phase);
            const px=x+(j*2+1)*k+Math.sin(i+j+t)*k;
            if(id==='underworld')c.fillRect(px,edge+sign*v*phase*3,2,4);
            else c.fillRect(px,edge+sign*v*(1+Math.sin(t*2+i)+phase),2,2);
          }
        }
      }
    }
    c.restore();
  }
  return {list,skyline,inlay,accent};
})();
