'use strict';
// Island uses the regular game transport. The server controls the throw,
// landing, scoreboard, and ranking. Input is always in field coordinates.
const SevensIsland=(()=>{
  const button=(action,label,cls='',disabled=false)=>`<button type="button" data-isl="${action}" class="${cls}" ${disabled?'disabled':''}>${label}</button>`;
  const round=(v,n=2)=>Math.round(v*10**n)/10**n;
  const ink=['#52ffe5','#ffc062'];
  function kit(id,away=false){
    const c=L.cards[id]||L.cards['I:csn'];
    return Stadium.uniform(c.team,away,{},c.num||11,c.ovr,null,c);
  }
  function hero(canvas,look){
    const c=canvas.getContext('2d'), left=kit(look), right=kit(look==='I:avatard'?'I:csn':'I:avatard',true);
    canvas.appearance=look;
    const paint=()=>{
      if(!canvas.isConnected||canvas.appearance!==look)return;
      c.clearRect(0,0,640,310);
      const sky=c.createLinearGradient(0,0,0,310);
      sky.addColorStop(0,'#332068');sky.addColorStop(.64,'#f05864');sky.addColorStop(.88,'#ffbb71');sky.addColorStop(1,'#0c2036');
      c.fillStyle=sky;c.fillRect(0,0,640,310);
      c.save();c.beginPath();c.arc(358,150,119,0,Math.PI*2);c.clip();c.fillStyle='#fff5a8';
      c.fillRect(210,0,286,123);
      for(let i=0;i<9;i++)c.fillRect(210,125+i*16,286,14-i);
      c.restore();
      c.fillStyle='#282052';
      for(let i=0;i<65;i++){
        const h=20+14*Math.sin(i*.4)+6*Math.sin(i*.22)+18*Math.sin(i*1.62)**2;
        c.fillRect(i*10,245-h,10,h+1);
      }
      c.fillStyle='#162347';c.fillRect(0,245,640,65);
      for(let i=0;i<45;i++){
        c.fillStyle=i%3?'#478caa':'#da8b76';
        c.fillRect(Math.abs(Math.floor(320+280*Math.sin(i*17))),250+i%24*2,i%3?29:65,2);
      }
      for(const [x,y,scale] of [[95,87,1.05],[560,120,.82],[620,56,1.3]]){
        c.save();c.translate(x,y);c.scale(scale,scale);c.fillStyle='#181835';c.strokeStyle=c.fillStyle;
        c.beginPath();c.lineWidth=12;c.moveTo(-33,185);c.quadraticCurveTo(-45,75,0,0);c.stroke();
        for(let j=0;j<6;j++){
          c.save();c.rotate(-.4+j*.44);c.scale(j%2?1:-1,1);c.beginPath();c.moveTo(0,0);c.quadraticCurveTo(60,-55,100,23);c.quadraticCurveTo(55,-12,0,0);c.fill();c.restore();
        }
        c.restore();
      }
      Stadium.drawPlayer(c,right,455,302,194,2,'ready',false,true);
      Stadium.drawPlayer(c,left,279,299,224,2,'sky',true);
    };
    paint();
    if(typeof SevensPlayers!=='undefined')for(const u of [left,right])SevensPlayers.ready(u,paint);
  }
  function grass(vertical){
    const w=vertical?26:42,h=vertical?42:26;
    const canvas=document.createElement('canvas');canvas.width=w*26;canvas.height=h*26;
    const c=canvas.getContext('2d');c.scale(26,26);c.fillStyle='#091d31';c.fillRect(0,0,w,h);
    if(vertical){c.translate(0,h);c.rotate(-Math.PI/2)}
    c.translate(2,2);
    c.fillStyle='#acf0de';c.fillRect(-.21,-.21,38.42,22.42);
    c.fillStyle='#09574f';c.fillRect(0,0,38,22);
    for(let x=0;x<30;x+=2)c.fillStyle=x%4?'#12695d':'#116354',c.fillRect(x,0,2,22);
    const zone=c.createLinearGradient(30,0,38,22);
    zone.addColorStop(0,'#502663');zone.addColorStop(1,'#231547');c.fillStyle=zone;c.fillRect(30,0,8,22);
    c.font='italic 900 3.2px sans-serif';c.textAlign='center';c.fillStyle='#f2c8e589';
    c.save();c.translate(vertical?32.9:35.2,11);c.rotate(vertical?Math.PI/2:-Math.PI/2);
    c.fillText('ISLAND',0,0);c.restore();
    // A low-contrast sun on the turf keeps the landing ring legible.
    c.save();c.translate(18.5,11);if(vertical)c.rotate(Math.PI/2);
    c.beginPath();c.arc(0,0,3.7,0,2*Math.PI);c.clip();
    c.fillStyle='#ffe6a321';c.fillRect(-4,-4,8,3.8);
    for(let i=0;i<6;i++)c.fillRect(-4,i*.59,8,.48-i*.05);
    c.restore();
    for(let i=0;i<38;i++){
      c.fillStyle='#defff84a';c.fillRect(i,0,.04,22);
      if(i>30)continue;
      if(i%5===0){c.fillStyle='#f2ffff88';c.fillRect(i,0,.08,22)}
      for(const y of [0,7,14.5,21.5])c.fillRect(i,y,.08,.5);
    }
    c.font='italic 900 1px sans-serif';c.fillStyle='#d5fff599';
    for(const x of [10,20])for(const y of [2.2,20.5]){
      c.save();c.translate(x-.92,y);if(vertical)c.rotate(Math.PI/2);c.fillText(30-x,0,0);c.restore();
    }
    c.fillStyle='#f9ffca';c.fillRect(30,0,.17,22);
    c.fillStyle='#fff';c.fillRect(7,0,.1,22);
    c.fillStyle='#f77642';c.fillRect(29.8,-.5,.5,.65);c.fillRect(29.8,21.85,.5,.65);
    return canvas;
  }
  function draw(canvas,g,kits,now,lag,vertical,trail){
    const c=canvas.getContext('2d'),w=canvas.width,h=canvas.height,unit=w/(vertical?26:42);
    if(canvas.vertical!==vertical){canvas.vertical=vertical;canvas.field=grass(vertical)}
    c.drawImage(canvas.field,0,0,w,h);
    const point=(x,y)=>vertical?[(y+2)*unit,(40-x)*unit]:[(x+2)*unit,(y+2)*unit];
    const live=g.stage==='live',review=g.stage==='review',t=live?g.t+lag:g.t;
    const [qx,qy]=point(2,11);
    c.save();c.strokeStyle='#dfede969';c.lineWidth=unit*.08;c.setLineDash([unit*.21,unit*.22]);c.beginPath();
    for(const pos of trail)c.lineTo(...point(...pos));
    c.stroke();c.restore();
    const [tx,ty,release,flight]=g.ball||[],a=g.ball?(review?1:Math.min(1,(t-release)/flight)):0;
    const [bx,by]=g.ball?point(tx,ty):[0,0];
    if(g.ball&&live){
      c.save();c.translate(bx,by);
      c.lineWidth=unit*.14;c.strokeStyle='#fffff1';c.fillStyle='#fffff120';
      c.beginPath();c.arc(0,0,unit*1.06,0,2*Math.PI);c.fill();c.stroke();
      c.strokeStyle='#ffca46';c.beginPath();c.arc(0,0,unit*(1+(1-a)*2),0,2*Math.PI);c.stroke();
      c.restore();
    }
    Stadium.drawPlayer(c,kits[2],qx,qy,2.3*unit,now/140,g.ball&&a<.25?'release':'pass',!g.ball);
    const actors=g.p.map(([x,y],i)=>{
      const [dx,dy]=g.v[i];
      const [X,Y]=point(Math.min(37,Math.max(4,x+(live?dx*lag:0))),Math.min(21.4,Math.max(.6,y+(live?dy*lag:0))));
      return {i,X,Y,dx,dy};
    });
    // Keep both jerseys visible during a contested catch. The rings stay
    // at the exact feet positions used by the server.
    const overlap=Math.max(0,1.68*unit-Math.hypot(actors[0].X-actors[1].X,actors[0].Y-actors[1].Y));
    const left=actors[0].X<=actors[1].X?0:1;
    for(const {i,X,Y,dx,dy} of actors.sort((l,r)=>l.Y-r.Y)){
      const own=i===g.side,got=review&&g.last?.owner===i,age=t-g.jump[i];
      const jump=live&&g.jump[i]>=0&&age<=.48;
      const pose=got?'celebrate':jump?'sky':live&&Math.hypot(dx,dy)>.6?'run':'ready';
      const rise=jump?Math.sin(Math.PI*age/.48)*unit*1.05:0;
      const center=X+(i===left?-.5:.5)*overlap;
      c.fillStyle='#05112766';c.strokeStyle=ink[i];c.lineWidth=(own?.18:.07)*unit;
      c.beginPath();c.ellipse(X,Y,unit*1.23,unit*.53,0,0,Math.PI*2);c.fill();c.stroke();
      Stadium.drawPlayer(c,kits[i],center,Math.max(3.2*unit,Y-rise),unit*2.84,now/72,pose,got,vertical?dy<-.1:i!==g.wr?dx<=0:dx<0);
      if(own){
        c.fillStyle=ink[i];const cy=Y<unit*5?Y+unit*1.5:Y-unit*3.3-rise;
        c.beginPath();c.moveTo(center,cy);c.lineTo(center-.44*unit,cy-.56*unit);c.lineTo(center+.44*unit,cy-.56*unit);c.fill();
      }
    }
    if(live&&g.ball){
      const x=qx+(bx-qx)*a,y=qy+(by-qy)*a;
      c.fillStyle='#0e18299e';c.beginPath();c.ellipse(x,y,.44*unit,.19*unit,0,0,Math.PI*2);c.fill();
      c.save();c.translate(x,y-(1.7+Math.sin(a*Math.PI)*2.45)*unit);c.rotate(Math.atan2(by-qy,bx-qx)-.27);
      c.fillStyle='#cb6539';c.strokeStyle='#ffe8b4';c.lineWidth=.09*unit;c.beginPath();c.ellipse(0,0,unit*.56,unit*.30,0,0,Math.PI*2);c.fill();c.stroke();
      c.fillStyle='#fff';c.fillRect(-unit*.27,-unit*.05,unit*.54,unit*.095);c.restore();
    }
    if(review&&g.last){
      const {result,points,owner}=g.last;
      const accent=owner==null?'#dcdeff':ink[owner];
      const label=result.toUpperCase()+(points?'  +'+points:'');
      c.save();
      c.translate(w/2,by<h*.5?h*.74:h*.23);
      c.transform(1,0,-.13,1,0,0);
      c.font='900 '+unit*1.7+'px "Barlow Condensed", sans-serif';
      c.textAlign='center';c.textBaseline='middle';
      const half=Math.min(w*.46,c.measureText(label).width/2+unit*1.7);
      c.fillStyle='#10152df2';c.fillRect(-half,-1.55*unit,half*2,3.1*unit);
      c.fillStyle=accent;c.fillRect(-half,1.44*unit,half*2,.15*unit);
      c.fillText(label,0,0,half*2-2*unit);c.restore();
    }
  }

  function open(root,home,resume=false,sound=()=>{}){
    let look='I:csn',board=S?.island,active=true,link,anim,pulse,g,kits,sides,controller,leave=false,stamp=0;
    let held=new Set(),stick=[0,0],vertical=false,route=[],lastMode,room,cycle=0;
    const q=s=>root.querySelector(s);
    function remember(on){
      try{if(on)sessionStorage.setItem('gfa-active','island');
          else if(sessionStorage.getItem('gfa-active')==='island')sessionStorage.removeItem('gfa-active')}catch{}
    }
    const listen=(el,type,fn)=>el.addEventListener(type,fn,{signal:controller.signal});
    function screen(html){
      controller?.abort();controller=new AbortController();
      cancelAnimationFrame(anim);clearInterval(pulse);
      held.clear();stick=[0,0];leave=false;root.scrollTop=0;
      root.innerHTML='<div class="isl">'+html+'</div>';
      listen(q('.isl'),'click',e=>{
        const b=e.target.closest('[data-isl]');
        if(!b||b.disabled)return;
        const op=b.dataset.isl;
        if(op==='back'){stop();active=false;controller.abort();home()}
        if(op==='menu'){stop();menu()}
        if(op==='signin'){
          const signal=controller.signal;
          modal.addEventListener('close',async()=>{
            if(!token())return;
            try{await refresh()}catch(e){toast(e.message);return}
            if(me&&!signal.aborted&&q('.isl-menu')){board=S.island;menu()}
          },{signal,once:true});
          signIn('login');
        }
        if(op==='refresh')updateBoard();
        if(op==='join'){
          const code=q('#island-code').value.trim().toUpperCase();
          if(!/^[A-Z2-9]{6}$/.test(code))return toast('Enter the six-character room code.');
          start(op,code);
        }
        if(['private','demo','island-ranked','resume'].includes(op))start(op);
        if(op==='copy'){
          if(navigator.clipboard)navigator.clipboard.writeText(room).then(()=>toast('Room code copied.'),()=>toast('Copy the room code on screen.'));
          else toast('Copy the room code on screen.');
        }
        if(op==='exit'){
          if(!g||g.solo||leave){stop();menu();return}
          b.textContent='Forfeit?';leave=true;
          const old=g;setTimeout(()=>{if(b.isConnected&&old.side===g?.side){leave=false;b.textContent='Leave'}},2500);
        }
        if(e.detail===0&&['call','jump','burst'].includes(op))action(op);
      });
    }
    function stop(){
      cycle++;
      if(link?.readyState===1)link.send(JSON.stringify({op:'leave'}));
      link?.close();link=null;g=null;
      remember(false);
    }
    function rankings(){
      const top=board?.top||[],mine=board?.mine;
      return `<div class="isl-head"><h3>Island rankings</h3>${button('refresh','Refresh','line')}</div>
        <p>${me?(mine?`You • ${mine.rating} RP · ${mine.wins}W ${mine.losses}L ${mine.ties}T`:'You start at 1,000 RP. Play a rated match to enter the standings.'):'Sign in to enter ranked duels.'}</p>
        ${top.length?'<ol>'+top.map((r,i)=>`<li><b>${i+1}</b><strong>${esc(r.handle)}</strong><small>${r.wins}–${r.losses}–${r.ties}</small><b>${r.rating} RP</b></li>`).join('')+'</ol>':'<p>The first rated results will appear here.</p>'}`;
    }
    async function updateBoard(){
      try{
        const state=await api('state');board=state.island;
        if(S)S.island=board;
        if(active&&q('.isl-board'))q('.isl-board').innerHTML=rankings();
      }catch(e){if(active&&q('.isl-board'))toast(e.message)}
    }
    function menu(error=''){
      const choices=Object.values(L.cards).filter(c=>c.id.startsWith('I:')&&L.current.includes(c.team)).sort((a,b)=>a.name.localeCompare(b.name));
      document.title='The Island • GFA Sevens';
      screen(`<div class="isl-menu">
        <div class="isl-head">${button('back','← Sevens','line')}<span>GFA / 1 V 1</span></div>
        <section class="isl-hero"><canvas width="640" height="310" aria-hidden="true"></canvas>
        <div><small>WR vs DB</small><h1>THE<br>ISLAND</h1></div></section>
        ${error?'<p class="isl-warn" role="status">'+esc(error)+'</p>':''}
        <div class="isl-grid">
          <div class="isl-panel">
            <h2>Five routes each</h2>
            <p>Run your own route, then cover your opponent. An AI quarterback leads the receiver. Catch for 1 point, score in the end zone for 2 or intercept for 1.</p>
            <label>Player · Equal ratings<select id="isl-look">${choices.map(c=>opt(c.id,c.name+' · '+team(c.team).name,c.id===look)).join('')}</select></label>
            <div class="isl-buttons">${me?button('island-ranked','Ranked 1v1','hot'):button('signin','Sign in to rank','hot')}${button('demo','Practice vs CPU')}</div>
            ${me?`<h3>Private duel</h3><p>Free and unranked. Share your code with a friend.</p>
              ${button('private','Create room','wide')}
              <div class="isl-join"><input id="island-code" aria-label="Six-character room code" maxlength="6" autocomplete="off" placeholder="ROOM CODE">${button('join','Join')}</div>`:''}
            <details><summary>Controls and scoring</summary>
            <p>Move with the stick, WASD or arrows. Press Shift to burst once per snap. As WR, get four yards downfield to call for the pass with F. Otherwise your QB throws when you separate, or after 3.1 seconds.</p>
            <p>Follow the gold ring to the landing point. Tap Jump or Space just before it reaches the white circle. The DB can break up a pass by staying close or jump for the pick. Most points after 10 reps wins. Equal scores are ties.</p>
            <p>Ranked games use a separate rating. Leaving a live ranked duel counts as a loss. Both players must move and finish at least one rep for the winner to earn points. Only the first three duels per pair each hour count.</p></details>
          </div>
          <div class="isl-panel isl-board">${rankings()}</div>
        </div>
      </div>`);
      const picture=q('canvas');hero(picture,look);
      listen(q('#isl-look'),'change',e=>{look=e.target.value;hero(picture,look)});
    }
    function start(kind,code){
      const n=++cycle;
      lastMode=kind;
      g=null;sides=null;kits=null;route=[];room='';
      screen(`<div class="isl-center"><section class="isl-panel"><small>THE ISLAND</small><h2 id="isl-loading">Connecting…</h2><div id="isl-search"></div>${button('exit','Cancel','line')}</section></div>`);
      link=gameLink({mode:'island',kind,code,look,token:token()||'',paid:false},
        m=>{if(cycle===n)receive(m)},
        ()=>{
          if(cycle!==n)return;
          link=null;g=null;
          const again=kind==='demo'?button('demo','Restart practice','hot'):
            '<p>Rejoin within 15 seconds to keep playing.</p>'+button('resume','Rejoin','hot');
          screen(`<div class="isl-center"><section class="isl-panel"><h2>Connection lost</h2>${again}${button('menu','Island menu')}</section></div>`);
        },
        s=>{if(cycle===n){const el=q('#isl-loading')||q('.isl-timing');if(el)el.textContent=s}});
    }
    function receive(m){
      if(m.type==='error'){stop();menu(m.message);return}
      if(m.type==='end'){link=null;g=null;remember(false);recap(m);return}
      if(lastMode!=='demo'&&!g)remember(true);
      if(m.type==='wait'){
        room=m.code;
        q('#isl-loading').textContent=room?'Room open':'Finding an opponent…';
        q('#isl-search').innerHTML=room?`<p>Share this private room code</p><strong class="isl-room">${esc(room)}</strong>${button('copy','Copy code','wide')}`:'<p>Waiting for another player in ranked 1v1.</p>';
        return;
      }
      if(m.type!=='game')return;
      if(m.sides){
        sides=m.sides;
        kits=[kit(sides[0].look),kit(sides[1].look,true),kit('I:mvp')];
      }
      const initial=!g;
      if(m.stage==='live'&&g?.stage==='set')sound('snap');
      if(m.stage==='live'&&m.ball&&!g?.ball)sound('pass');
      if(m.stage==='review'&&g?.stage==='live'){
        sound(m.last.points===2?'score':m.last.points?'catch':'end');
        if(m.last.owner===m.wr&&SevensSpotlight.isCSN(sides[m.wr].look))sound('csn');
      }
      if(initial||m.rep!==g.rep)route=[];
      if(m.stage==='live')route.push(m.p[m.wr]);
      g=m;stamp=performance.now();
      if(initial)field();
      hud();
    }
    function send(op,extra={}){
      if(g&&link?.readyState===1)link.send(JSON.stringify({op,rep:g.rep,...extra}));
    }
    function move(){
      if(!g||g.stage==='review')return;
      const key=(a,b)=>Number(held.has(a)||held.has(b));
      const dx=stick[0]||key('ArrowRight','KeyD')-key('ArrowLeft','KeyA');
      const dy=stick[1]||key('ArrowDown','KeyS')-key('ArrowUp','KeyW');
      send('move',{x:vertical?-dy:dx,y:vertical?dx:dy});
    }
    function action(op){
      if(g?.stage!=='live')return;
      if(op==='call'&&(g.side!==g.wr||g.ball))return;
      send(op);
    }
    function field(){
      screen(`<div class="isl-match">
      <div class="isl-bar">${button('exit','Leave','line')}<div class="isl-score"><span>${esc(sides[0].name)}</span><b></b><i>–</i><b></b><span>${esc(sides[1].name)}</span></div>
        <small class="isl-rep"></small></div>
      <div class="isl-prompt"><strong class="isl-role"></strong><span class="isl-timing"></span></div>
      <div class="isl-field"><canvas aria-label="Island football field"></canvas></div>
      <div class="isl-pad">
        <div class="isl-stick" role="img" aria-label="Movement stick. You can also use arrow keys or WASD."><i></i></div>
        <div class="isl-keys"><b>WASD</b> or arrows to move · <b>Shift</b> to burst<br><b>F</b> to call the pass · <b>Space</b> to jump</div>
        <div class="isl-commands">${button('burst','Burst','boost')}${button('call','Call','ask')}${button('jump','Jump','hot')}</div>
      </div></div>`);
      const canvas=q('canvas'),wrap=q('.isl-field'),pad=q('.isl-stick'),knob=q('.isl-stick i');
      let finger=null,lastMove=0;
      function steer(e){
        if(e.pointerId!==finger)return;
        const b=pad.getBoundingClientRect(),dx=e.clientX-b.left-b.width/2,dy=e.clientY-b.top-b.height/2;
        const size=Math.max(b.width*.31,Math.hypot(dx,dy));
        stick=[round(dx/size),round(dy/size)];
        knob.style.transform=`translate(${stick[0]*66}%,${stick[1]*66}%)`;
        if(e.type==='pointerdown'||performance.now()-lastMove>=40){
          lastMove=performance.now();move();
        }
      }
      function neutral(){
        held.clear();finger=null;stick=[0,0];knob.style.transform='';move();
      }
      listen(pad,'pointerdown',e=>{if(finger===null){finger=e.pointerId;pad.setPointerCapture(finger);steer(e)}});
      listen(pad,'pointermove',steer);
      for(const ev of ['pointerup','pointercancel','lostpointercapture'])listen(pad,ev,e=>{if(e.pointerId===finger)neutral()});
      for(const b of q('.isl-commands').children)listen(b,'pointerdown',e=>{e.preventDefault();action(b.dataset.isl)});
      const keys=['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','KeyW','KeyA','KeyS','KeyD'];
      const shortcut={Space:'jump',KeyF:'call',ShiftLeft:'burst',ShiftRight:'burst'};
      for(const ev of ['keydown','keyup'])listen(window,ev,e=>{
        if(e.ctrlKey||e.altKey||e.metaKey)return;
        if(keys.includes(e.code)){
          e.preventDefault();if(e.repeat)return;
          if(ev==='keydown')held.add(e.code);else held.delete(e.code);move();
        }else if(shortcut[e.code]){
          e.preventDefault();if(ev==='keydown'&&!e.repeat)action(shortcut[e.code]);
        }
      });
      listen(window,'blur',neutral);
      pulse=setInterval(()=>{if(held.size||finger!==null)move()},130);
      function fit(){
        vertical=wrap.clientHeight>wrap.clientWidth*1.08;
        const ratio=vertical?26/42:42/26;
        canvas.width=vertical?650:1050;canvas.height=vertical?1050:650;
        const width=Math.min(wrap.clientWidth,wrap.clientHeight*ratio);
        canvas.style.width=width+'px';canvas.style.height=width/ratio+'px';
        hud();
      }
      fit();listen(window,'resize',fit);
      function paint(t){
        if(!canvas.isConnected||!g)return;
        draw(canvas,g,kits,t,Math.min(.065,Math.max(0,(t-stamp)/1000)),vertical,route);
        anim=requestAnimationFrame(paint);
      }
      anim=requestAnimationFrame(paint);
    }
    function hud(){
      const i=g.side,wr=g.wr===i;
      const update=(el,text)=>{if(el.textContent!==text)el.textContent=text};
      q('.isl-score').querySelectorAll('b').forEach((el,j)=>update(el,String(g.scores[j])));
      update(q('.isl-rep'),g.rep+' / 10');
      q('.isl-role').style.color=ink[i];
      update(q('.isl-role'),wr?'YOU · WR':'YOU · DB');
      const left=g.ball?g.ball[2]+g.ball[3]-g.t:0;
      const jumpNow=g.stage==='live'&&!!g.ball&&g.jump[i]<0&&left<=.44;
      const prompt=g.stage==='review'?g.last.result+(g.last.points?' · +'+g.last.points+' '+sides[g.last.owner].name:''):
        g.stage==='set'?(g.rep===6?'Swap sides! · ':'')+(wr?(vertical?'Run ↑':'Run →'):'Cover WR')+' · '+Math.ceil(g.wait-g.t):
        g.ball?(jumpNow?'JUMP NOW':g.jump[i]>=0?'Jump committed':'Track the ring · '+left.toFixed(1)+'s'):
        wr?(g.called?'Pass called · Run downfield':'Get open · Call for a pass'):'Stay close · Jump for a pick';
      update(q('.isl-timing'),prompt);
      q('.isl-timing').classList.toggle('hot',jumpNow);
      const boost=q('.boost'),ask=q('.ask'),jump=q('[data-isl="jump"]');
      boost.disabled=g.stage!=='live'||g.burst[i]>=0;
      ask.hidden=!wr;ask.disabled=g.stage!=='live'||g.called||!!g.ball;
      jump.disabled=g.stage!=='live'||!g.ball||g.jump[i]>=0;
      jump.classList.toggle('now',jumpNow);
      update(jump,wr?'Jump':'Pick');
    }
    function recap(m){
      const i=m.side,rows=m.history.map(r=>`<li><b>${r.rep}</b><small>${r.wr===i?'WR':'DB'}</small><strong>${esc(r.result)}</strong><b>${r.points?(r.owner===i?'You':'Opp')+' +'+r.points:'—'}</b></li>`).join('');
      const title=m.void?'Duel interrupted':m.winner===null?'Draw':i===m.winner?'Victory':'Defeat';
      screen(`<div class="isl-center"><section class="isl-panel isl-final">
        <small>THE ISLAND · ${m.ranked?'RANKED':'UNRANKED'}</small>
        <h2>${title} &nbsp; ${m.scores[i]}–${m.scores[1-i]}</h2>
        ${m.forfeit!=null&&!m.void?(m.forfeit===i?'<p>You forfeited.</p>':'<p>Opponent forfeited.</p>'):''}
        ${m.ranked?'<p>'+(m.change?`${m.change.delta>0?'+':''}${m.change.delta} RP · ${m.change.rating} total`:'Rating unchanged')+'</p>':''}
        <ol>${rows}</ol><div class="isl-buttons">${button('menu','Island menu','hot')}${button('back','Sevens')}</div>
      </section></div>`);
      if(m.ranked)updateBoard();
    }
    if(resume)start('resume');else menu();
    return {active:()=>active&&!!(g||link),click:()=>{}};
  }
  return {open};
})();
