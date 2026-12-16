'use strict';
function ArcadeGame(el,mode,sides,side,prior,send,sound,title){
  const dash=mode==='dash',kick=mode==='kick',other=1-side,opponent=sides[other];
  const name=opponent?.name||(prior?'PB pace':'15s pace');
  const kit=sides[side],keys=['qwertyuiop','asdfghjkl','zxcvbnm',' '];
  const select=q=>el.querySelector(q);
  const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
  const now=()=>performance.now()/1000;
  const write=(q,v)=>{const n=select(q);if(n.textContent!==String(v))n.textContent=v};
  const inputs=new AbortController();
  const on=(target,event,fn)=>target.addEventListener(event,fn,{signal:inputs.signal});
  const roster=[1,2,3].map((idx,i)=>L.cards[kit.cards?.[idx]]?.name||['Left','Middle','Right'][i]);
  const fieldKeys=kick?`<div class="ac-meter"><div class="ac-band"></div><div class="ac-needle"></div></div>
    <div class="ac-drive"><button aria-label="Aim left" data-step="-1">◀</button>
    <button id="ac-launch" class="ac-primary">Hold to kick</button>
    <button aria-label="Aim right" data-step="1">▶</button></div>
    <small>Aim one tick into the wind per unit. Hold the button or Space. Release in green.</small>`:
    `<div class="ac-lanes">${roster.map((n,i)=>`<button data-lane="${i}"><b>${i+1}</b><span>${esc(n)}</span></button>`).join('')}</div>
     <small>Wait for a defender to break away. Tap a lane or press 1, 2 or 3.</small>`;
  const qwerty=()=>`<div class="ac-phrase" aria-label="Race phrase"></div><div class="ac-keys">${keys.map(row=>
    `<div>${[...row].map(ch=>`<button type="button" data-key="${ch}">${ch===' '?'Space':ch}</button>`).join('')}</div>`).join('')}</div>`;
  el.innerHTML=`<div class="ac-hud">
    <div>${logo(kit.team)}<span><small>${esc(kit.name)}</small><b id="ac-score"></b></span></div>
    <div class="ac-center"><small>${title}</small><b id="ac-clock"></b></div>
    <div><span><small>${esc(opponent?.name||(dash?name:'Target'))}</small><b id="ac-away"></b></span>${opponent?logo(opponent.team):''}</div>
    </div><div class="ac-live"><canvas aria-label="${title} field"></canvas><div class="ac-banner" role="status" hidden></div>
      <div class="ac-timer"><div></div></div></div>
    <div class="ac-pad">
      <div class="ac-status"><b id="ac-prompt" aria-live="polite"></b><b id="ac-extra"></b></div>
      ${dash?qwerty():fieldKeys}
      <div class="ac-rounds"></div>
    </div>`;
  const field=select('canvas'),paint=ArcadeArt.field(field,mode,sides,side),banner=select('.ac-banner');
  const clockBar=select('.ac-timer div');
  const fx={aim:0,age:0,rival:name,speed:[0,0],dist:[0,0],streak:0};
  let g,received,last=now(),attempted=false,ended=false,finishAt,queued=0,sent=0,miss=0;
  let anim,held=null,drag=null,flashAt=0,keyCell,spoken,flashed=false,split=0,step=0;
  const live=()=>g&&!ended&&g.time>=0&&!g.result&&!attempted&&!modal.open;
  function phrase(){
    if(!g.text)return;
    const cue=select('.ac-phrase');
    if(!cue.children.length){
      cue.innerHTML=[...g.text].map(c=>`<span>${c===' '?'·':esc(c)}</span>`).join('');
      cue.setAttribute('aria-label',g.text);
    }
    for(let i=0;i<cue.children.length;i++){
      cue.children[i].className=i<queued?'typed':i===queued?'next':'';
    }
    keyCell?.classList.remove('lit');
    keyCell=select(`[data-key="${g.text[queued]||''}"]`);keyCell?.classList.add('lit');
  }
  function type(ch){
    if(!g?.text||!live()||queued>=40)return;
    sent++;send('type',0,{key:ch,at:queued});
    if(g.text[queued]!==ch){
      sound('bad');miss=now();fx.streak=0;return;
    }
    queued++;phrase();
    sound(queued%10===0?'milestone':'tap');
  }
  function adjust(n){
    if(!g||g.result||attempted)return;
    fx.aim=clamp(fx.aim+n,-1,1);
  }
  function startHold(e){
    if(!live()||held!==null)return;
    held=now();send('charge',0,{turn:g.turn});
    if(e){
      drag={id:e.pointerId,x:e.clientX,base:fx.aim};
      e.currentTarget.setPointerCapture(e.pointerId);
    }
  }
  function release(){
    if(held===null)return;
    drag=null;held=null;
    if(!g||ended||g.result||attempted)return;
    attempted=true;send('kick',Math.round(fx.aim*1000),{turn:g.turn});
  }
  function throwTo(i){
    if(!live())return;
    attempted=true;send('throw',i,{turn:g.turn});
  }
  function point(e){
    const r=field.getBoundingClientRect();
    if(kick){
      if(!attempted&&!g.result)fx.aim=clamp((e.clientX-r.x-r.width/2)/Math.min(r.width*.4,r.height*.9),-1,1);
    }else{
      throwTo(clamp(Math.floor((e.clientX-r.x)/r.width*3),0,2));
    }
  }
  if(!dash)on(field,'pointerdown',point);
  if(kick){
    const button=select('#ac-launch');
    on(button,'pointerdown',e=>{if(e.button===0)startHold(e)});
    on(button,'pointermove',e=>{
      if(drag&&drag.id===e.pointerId)fx.aim=clamp(drag.base+(e.clientX-drag.x)/Math.min(165,field.clientWidth*.34),-1,1);
    });
    for(const event of ['pointerup','pointercancel','lostpointercapture'])on(button,event,e=>{
      if(drag?.id===e.pointerId)release();
    });
    on(window,'blur',release);
    // Keyboard and switch-control users can also charge and release with two activations.
    on(button,'click',e=>{if(e.detail===0&&e.pointerType!=='touch')held===null?startHold():release()});
  }
  function pad(e){
    const b=e.target.closest('button');if(!b)return;
    if(b.dataset.key!=null)type(b.dataset.key);
    if(b.dataset.step)adjust(Number(b.dataset.step)*.12);
    if(b.dataset.lane)throwTo(Number(b.dataset.lane));
  }
  on(select('.ac-pad'),'pointerdown',e=>{if(e.button===0)pad(e)});
  on(select('.ac-pad'),'click',e=>{if(e.detail===0&&e.pointerType!=='touch')pad(e)});
  on(window,'keydown',e=>{
    if(modal.open||e.ctrlKey||e.altKey||e.metaKey||ended)return;
    if(e.target.closest('.ac-brand')&&['Enter',' '].includes(e.key))return;
    if(dash&&/^[a-z ]$/i.test(e.key)){
      e.preventDefault();if(!e.repeat)type(e.key.toLowerCase());
    }else if(kick&&['ArrowLeft','ArrowRight',' '].includes(e.key)){
      e.preventDefault();
      if(e.key!==' ')adjust(e.key==='ArrowRight'?.12:-.12);
      else if(!e.repeat)startHold();
    }else if(!dash&&!kick&&!e.repeat&&/^[123]$/.test(e.key))throwTo(Number(e.key)-1);
  });
  if(kick)on(window,'keyup',e=>{if(e.key===' '&&!drag)release()});

  function update(frame){
    const old=g;g=frame;received=now();
    if(dash){
      if(!old)sent=g.typed;
      fx.streak=g.clean;
      if(queued<g.progress[side]||(queued!==g.progress[side]&&g.typed>=sent)){
        queued=g.progress[side];phrase();
      }
      if(!old?.text&&g.text)phrase();
      if(g.splits.length>split){
        split=g.splits.length;flashAt=received;
      }
    }else{
      if(old?.turn!==g.turn){
        attempted=false;flashed=false;held=drag=null;fx.aim=0;
        if(kick){
          const band=select('.ac-band');
          band.style.left=(g.ideal-g.margin)*100+'%';band.style.width=2*g.margin*100+'%';
          if(g.held!=null&&!g.result)held=received-g.held;
        }
        select('.ac-rounds').innerHTML=Array.from({length:5},(_,i)=>`<span>${i+1}</span>`).join('');
      }
      if(g.result&&(!old?.result||old.turn!==g.turn)){
        flashAt=received;held=drag=null;if(kick&&g.result.aim!=null)fx.aim=g.result.aim;
        if(g.result.mark!=null||g.result.lane!=null)sound('flight');
      }
      if(!old||old.turn!==g.turn||old.rounds.length!==g.rounds.length){
        [...select('.ac-rounds').children].forEach((n,i)=>{
          n.className=g.rounds[i]>0?'made':g.rounds[i]===0?'missed':i===g.turn-1?'current':'';
          n.textContent=g.rounds[i]==null?i+1:g.rounds[i]?'+'+g.rounds[i]:'×';
        });
      }
    }
    const count=g.time<0?Math.ceil(-g.time):0;
    if(spoken!==count){
      spoken=count;sound(count?'count':dash?'go':'snap');
    }
  }
  function announce(text,good){
    if(banner.textContent!==text)banner.textContent=text;
    banner.hidden=!text;banner.classList.toggle('ac-fail',!good);
  }
  function race(t,dt){
    const d=g.progress[side],pace=prior&&!g.fee?(90000-prior)/1000:15;
    const away=opponent?g.progress[other]:clamp(fx.time/pace)*40;
    for(let i=0;i<2;i++){
      const remain=(i?away:d)-fx.dist[i];
      fx.speed[i]=remain*11;
      fx.dist[i]+=remain*(1-Math.exp(-dt*13));
    }
    fx.bad=!!miss&&t-miss<.19;
    select('.ac-phrase').classList.toggle('ac-error',fx.bad);
    const seconds=Math.max(0,fx.time),wpm=seconds>.5?Math.round(d*12/seconds):0;
    write('#ac-score',d+' / 40 yd');write('#ac-clock',!g.text?'Set':seconds.toFixed(2)+' s');
    write('#ac-away',opponent?away+' yd':pace.toFixed(2)+' s');
    write('#ac-prompt',ended?d===40?'Finished!':'Race over':!g.text?'Get ready':fx.bad?'Try that key again':
      t-flashAt<1&&split?`${split*10} yd · ${(g.splits[split-1]/1000).toFixed(2)} s`:g.text[queued]===' '?'Type a space':'Type the phrase');
    write('#ac-extra',wpm+' WPM');
    clockBar.style.transform='scaleX('+clamp(d/40)+')';
  }
  function series(t){
    const r=g.result,ok=!!r?.points,delay=kick?.91:.44;
    fx.age=r?t-flashAt:0;
    const shown=r&&fx.age>=delay;
    write('#ac-score',g.scores[side]+' pts');
    write('#ac-away',opponent?g.scores[other]+' pts':kick?'9 pts':'225 pts');
    write('#ac-clock',kick?g.distance+' yd':g.play);
    let msg,extra;
    if(kick){
      const duration=held===null?0:t-held;
      const power=r?.power??(held===null?step:1-Math.abs(1-duration/g.period%2));
      if(!attempted&&held===null&&!r)step=0;else step=power;
      select('.ac-needle').style.left=step*100+'%';
      write('#ac-launch',r?ok?'Good!':'Miss':held!==null?'Release · '+Math.round(power*100)+'%':attempted?'Kicking…':'Hold to kick');
      msg='Wind '+(g.wind<0?'← ':'→ ')+Math.abs(g.wind);
      extra=shown?r.power==null?'Time up':Math.round(r.power*100)+'% power':g.time<0?'Aim now':Math.max(0,g.limit-fx.time).toFixed(1)+' s';
      clockBar.style.transform='scaleX('+clamp(1-fx.time/g.limit)+')';
    }else{
      const left=g.gap==null?1.5:Math.max(0,1.5-g.gap-(t-received));
      msg=r?(shown?r.ms!=null?r.ms+' ms':r.label:r.lane==null?'Sacked':'Ball in flight'):g.time<0?'Read the routes':g.free<0?'Watch coverage':'Throw now!';
      extra=shown?'+'+r.points+' pts':g.free<0?'Snap '+g.turn+' / 5':left.toFixed(2)+' s';
      clockBar.style.transform='scaleX('+clamp(left/1.5)+')';
      el.querySelectorAll('[data-lane]').forEach((b,i)=>{
        b.classList.toggle('ac-open-lane',i===g.free&&(g.demo||!!shown));
        b.classList.toggle('ac-wrong',!!shown&&r.lane===i&&!ok);
      });
    }
    if(shown&&!flashed){flashed=true;sound(ok?'good':'bad')}
    announce(shown?r.label+(ok?'  +'+r.points:''):'',ok);
    if(shown&&opponent&&!g.answered[other])extra='Rival playing';
    write('#ac-prompt',msg);write('#ac-extra',extra);
  }
  function frame(){
    if(g){
      const t=now(),dt=clamp(t-last,0,.08);last=t;
      fx.t=t;fx.time=finishAt??g.time+clamp(t-received,0,.10);
      if(dash)race(t,dt);else series(t);
      paint(g,fx);
    }
    anim=requestAnimationFrame(frame);
  }
  frame();
  return {update,end(m){
    ended=true;
    if(dash&&m.progress){
      g={...g,...m};finishAt=m.splits[3]!=null?m.splits[3]/1000:m.time;
      if(m.progress[side]===40){queued=40;phrase();sound('good')}
    }
  },dispose(){inputs.abort();cancelAnimationFrame(anim)}};
}
