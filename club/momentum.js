'use strict';
// The live booth and stadium read the same crowd reaction. No frame mutation,
// simulation input, replay callback, account state, or network traffic.
const SevensMomentum=(()=>{
  const frames=new WeakMap(),sounds=new WeakMap();
  const silent=Object.freeze({side:null,level:0});
  const at=frame=>frames.get(frame)||silent;
  // Build a short stereo crowd bed once per audio context. Resonant bands
  // shape the voices. Short, irregular transients fill out the applause.
  function crowd(ctx){
    if(sounds.has(ctx))return sounds.get(ctx);
    const rate=16000,n=rate*2,buf=ctx.createBuffer(2,n,rate);
    for(let ch=0;ch<2;ch++){
      const data=buf.getChannelData(ch);
      let seed=341+223*ch,applause=0;
      const noise=()=>2*(seed=seed*16807%2147483647)/2147483647-1;
      for(const [freq,decay,amp] of [[375,.976,.0038],[620,.957,.007],[970,.93,.013],[1550,.91,.017]]){
        const a=2*decay*Math.cos(2*Math.PI*(freq+ch*8)/rate),b=decay*decay;
        let last=0,prev=0;
        for(let i=0;i<n;i++){
          const next=noise()+a*last-b*prev;
          data[i]+=amp*next;
          prev=last;last=next;
        }
      }
      for(let i=0;i<n;i++){
        if(noise()>.996)applause=.15;
        data[i]=Math.tanh(data[i]+applause*noise());
        applause*=.989;
      }
    }
    sounds.set(ctx,buf);
    return buf;
  }
  function create(audioContext){
    let heat=0,state=silent,playing,beat=0;
    function stop(){
      if(!playing)return;
      try{playing.stop()}catch{}
      playing=null;
    }
    function roar(level){
      stop();
      try{
        const ctx=audioContext?.();
        if(ctx?.state!=='running')return;
        const buffer=crowd(ctx),source=ctx.createBufferSource(),mix=ctx.createGain();
        source.buffer=buffer;
        const start=ctx.currentTime,peak=[0,.042,.076,.115][level],duration=.6+.42*level;
        mix.gain.setValueAtTime(0,start);
        mix.gain.linearRampToValueAtTime(peak,start+.13);
        mix.gain.linearRampToValueAtTime(peak*.76,start+duration*.46);
        mix.gain.linearRampToValueAtTime(0,start+duration);
        source.connect(mix);mix.connect(ctx.destination);
        source.onended=()=>{if(playing===source)playing=null};
        playing=source;source.start(start);source.stop(start+duration);
      }catch{stop()} // A missing or suspended audio context never interrupts play.
    }
    function play(g){
      const [side,,kind]=g.celebrate||[],note=g.note||'',a=g.attack;
      if(kind==='TD')return [side,3];
      if(kind==='PICK'||kind==='RECOVERY')return [side,g.beat?.clutch?5:3];
      if(note.startsWith('Safety')||note.startsWith('Turnover on downs'))return [1-a,3];
      if(kind==='SACK')return [side,2];
      if(note.includes('yd field goal'))return [a,2];
      if(note.startsWith('First down'))return [a,g.down===4||parseInt(note.split('+')[1],10)>=25?2:1];
      if(g.duel?.result==='Swatted')return [1-a,1];
      if(g.beat?.type==='break')return [a,1];
      return null;
    }
    function observe(g,old,audible){
      if(!audible)stop();
      if(g.drill||g.stage==='halftime'||!old){
        heat=0;state=silent;beat=g.beat?.id||0;
        stop();return;
      }
      let reaction=null;
      // Count the outcome once. Catches, jukes and a score on the same snap
      // are one play. A muted play still changes the scene, never queued audio.
      if(g.stage==='whistle'&&old.stage!=='whistle'&&!g.trying&&(!g.beat||g.beat.id>beat)){
        if(g.beat)beat=g.beat.id;
        const result=play(g),prior=state;
        if(result){
          const [side,points]=result;
          const swing=side!==prior.side&&prior.level>=2&&points>=2;
          heat=Math.min(6,points+(side===prior.side?heat:swing?1:0));
          state={side,level:heat>=5?3:heat>=3?2:1};
          if(swing)reaction='swing';
          else if(state.level===3&&prior.level!==3)reaction='surge';
          if(audible)roar(state.level);
        }else if(old.stage==='live'&&!g.returning&&heat){
          heat--;
          state=heat?{side:prior.side,level:heat>=5?3:heat>=3?2:1}:silent;
        }
      }
      if(state.level)frames.set(g,state);
      return reaction;
    }
    return {observe,stop};
  }
  return {at,create};
})();
