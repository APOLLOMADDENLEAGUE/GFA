'use strict';
// The booth listens to the original live feed. Replay canvases never get a
// microphone, and skipping an animation does not create another call.
const SevensBooth=(()=>{
  const hosts=['Marrero','Aidan'],options={off:'Off',text:'Captions',voice:'Voice + captions'};
  const read=key=>{try{return localStorage.getItem(key)}catch{return null}};
  const save=(key,value)=>{try{localStorage.setItem(key,value)}catch{}};
  const valid=score=>Number.isInteger(score)&&score>=0;
  // A completed game against another coach on this device. Guest games,
  // teams of bots, spectators, forfeits and disconnections never count.
  function meetings(g,sides){
    if(g.solo||g.demo||g.drill||g.party||typeof me==='undefined'||!me?.id||
       !me.handle||sides[g.side]?.name!==me.handle)return;
    const other=sides[1-g.side]?.name;
    if(!other||other===me.handle)return;
    const account=me.id,key='sv-meetings-1-'+account;
    function games(){
      try{
        const rows=JSON.parse(read(key));
        return Array.isArray(rows)?rows.filter(r=>Array.isArray(r)&&typeof r[0]==='string'&&
          valid(r[1])&&valid(r[2])&&Number.isInteger(r[3])).slice(0,24):[];
      }catch{return []}
    }
    const last=games().find(row=>row[0]===other);
    function opening(){
      if(!last)return '';
      const [,a,b,streak]=last;
      if(streak>=3)return 'You’ve won '+streak+' straight against this coach. Can they stop you?';
      if(streak<=-3)return 'You’ve dropped '+(-streak)+' straight to this coach. Time for payback!';
      if(a===b)return 'Last time, a '+a+'–'+b+' draw. Who breaks the tie?';
      return 'You '+(a>b?'won':'lost')+' the last meeting '+a+'–'+b+'. Here we go again!';
    }
    function record(result){
      if(me?.id!==account||!['Victory','Defeat','Draw'].includes(result?.title)||!result.score)return;
      const a=result.score[g.side],b=result.score[1-g.side];
      if(!valid(a)||!valid(b))return;
      const dir=Math.sign(a-b),old=last?.[3]||0;
      const run=dir+(Math.sign(old)===dir?old:0);
      save(key,JSON.stringify([[other,a,b,run],...games().filter(row=>row[0]!==other).slice(0,23)]));
    }
    return {opening,record};
  }
  function create(grass,sides,volume,rival,audioContext){
    const momentum=typeof SevensMomentum!=='undefined'?SevensMomentum.create(audioContext):null;
    const panel=document.createElement('div'),name=document.createElement('b'),quote=document.createElement('span');
    panel.className='sv-booth';panel.hidden=true;panel.setAttribute('role','status');
    panel.setAttribute('aria-atomic','true');panel.append(name,quote);grass.append(panel);
    const speech=window.speechSynthesis,canSpeak=!!(speech?.speak&&window.SpeechSynthesisUtterance);
    const preference='sv-booth-v1',saved=read(preference);
    let mode=saved==='off'||saved==='voice'&&canSpeak?saved:'text',voice,timer,open=false,history,finished=false;
    let lastAt=-Infinity,lastRank=0,catchId=0,beatId=-1;
    const calls=[],runs=[],pairs=new Set(),used=new Set(),counts=new Map();
    const player=(s,i)=>L.cards[sides[s]?.cards[i]]?.name||'The playmaker';
    function silence(){
      if(voice){
        voice=null;
        try{speech.cancel()}catch{}
      }
    }
    function quiet(){
      clearTimeout(timer);panel.hidden=true;silence();
    }
    function audible(){
      try{return !document.hidden&&!!volume()}catch{return false}
    }
    function speak(host,line){
      if(mode!=='voice'||!canSpeak||!audible())return;
      try{
        if(speech.speaking||speech.pending)return;
        const text=line.replace(/\bCSN\b/g,'C S N').replace(/\bMvP\b/gi,'M V P').replace(/(\d)–(\d)/g,'$1 to $2');
        const u=new window.SpeechSynthesisUtterance(text);
        const list=speech.getVoices(),voices=list.filter(v=>v.lang.startsWith('en')&&v.localService);
        // Some browsers expose the default voice before publishing a list.
        if(!voices.length&&list.length)return;
        if(voices.length)u.voice=voices[host%voices.length];
        u.lang=u.voice?.lang||'en-US';u.pitch=host ? .91 : 1.08;u.rate=host?1.01:1.12;u.volume=.82;
        u.onend=u.onerror=()=>{if(voice===u)voice=null};
        voice=u;speech.speak(u);
      }catch{voice=null} // Captions stay available if synthesis is blocked.
    }
    function announce(host,line,rank,g){
      if(mode==='off'||document.hidden||!line)return;
      const now=performance.now(),elapsed=now-lastAt;
      // A touchdown can cut in over a catch. Routine calls never queue up
      // behind a big moment or run into the following snap.
      if(elapsed<(rank>lastRank?0:rank>=4?1450:rank>=3?2400:4200))return;
      if(calls[0]?.line===line&&elapsed<9000)return;
      quiet();lastAt=now;lastRank=rank;
      const period=g.drill?'Rep '+g.rep:g.rules==='redzone'?'R'+g.roundNo:g.q===5?'OT':'Q'+g.q;
      calls.unshift({host,line,period});if(calls.length>6)calls.pop();
      name.textContent=hosts[host];quote.textContent=line;
      panel.dataset.host=String(host);panel.hidden=false;
      speak(host,line);
      timer=setTimeout(()=>{panel.hidden=true},Math.min(4100,1750+line.length*35));
    }
    function log(){
      if(!calls.length||mode==='off')return '';
      return '<details class="sv-booth-log"><summary>Last calls from the booth</summary>'+
        calls.map(({host,line,period})=>'<div><b>'+esc(period)+' · '+hosts[host]+'</b> '+esc(line)+'</div>').join('')+'</details>';
    }
    function settings(){
      return '<section class="sv-booth-settings"><h3>Live booth · Marrero &amp; Aidan</h3><div role="group" aria-label="Live commentary">'+
        Object.entries(options).map(([key,title])=>'<button type="button" data-s="booth" data-v="'+key+'" aria-pressed="'+(key===mode)+'"'+
          (key==='voice'&&!canSpeak?' disabled':'')+'>'+title+'</button>').join('')+'</div><p>'+
        (canSpeak?'Voices use device speech when available and game sound is on.':'Voice playback is unavailable in this browser.')+
        (history?' Rematches use completed games on this device.':'')+'</p>'+log()+'</section>';
    }
    function set(value,button){
      if(!Object.hasOwn(options,value)||value==='voice'&&!canSpeak)return;
      quiet();mode=value;save(preference,mode);
      for(const b of button.parentElement.querySelectorAll('[data-s="booth"]'))
        b.setAttribute('aria-pressed',String(b.dataset.v===mode));
      const details=button.closest('.sv-booth-settings')?.querySelector('details');
      if(details)details.hidden=mode==='off';
      if(mode==='voice')speak(0,'Marrero and Aidan, live from the booth!');
    }
    function choose(key,...lines){
      const index=counts.get(key)||0;
      counts.set(key,index+1);return lines[index%lines.length];
    }
    function observe(g,old,paused){
      if(finished)return;
      const crowd=momentum?.observe(g,old,!paused&&!g.paused&&!g.show&&audible());
      if(voice&&!audible())silence();
      if(!old)history=meetings(g,sides);
      const live=g.stage==='live',whistle=g.stage==='whistle',change=g.stage!==old?.stage;
      const event=g.beat,duel=g.duel,a=g.attack;
      const fresh=event&&event.id>beatId&&event.age<1.1;
      const caught=g.catchId>catchId&&g.catchSlot!=null&&!g.returning;
      if(event)beatId=Math.max(beatId,event.id);
      if(g.catchId!=null)catchId=Math.max(catchId,g.catchId);
      if(!old||live&&change)used.clear();
      // Suppress power and exchange callouts already in progress when a
      // reconnect starts in the middle of a play.
      if(!old&&live){
        for(const {side,id} of g.pairFx||[])pairs.add(side+'-'+id);
        for(const [, ,ability] of g.fx||[])used.add(ability);
        if(g.trick)used.add('trick');
        if(g.heat>.42)used.add('heat');
      }
      let call;
      const offer=(rank,host,line)=>{if(line&&(!call||rank>call.rank))call={rank,host,line}};
      if(!open&&!g.show){
        open=true;
        if(!g.drill&&g.q===1&&g.stage==='kickoff'&&g.score?.every(n=>!n)){
          const rematch=history?.opening();
          if(rematch)offer(2,1,rematch);
          else if(rival)offer(2,0,rival.title+'! Circle this matchup.');
          else offer(1,0,'Here we go! Who’s taking the opening kick back?');
        }
      }
      if(g.show||g.paused||paused||document.hidden||mode==='off'){
        if(!panel.hidden||document.hidden&&voice)quiet();
        return;
      }
      if(change&&g.stage==='huddle'&&g.down===4&&!g.trying&&!g.drill){
        offer(2,1,g.line===100?'Fourth and goal. One shot at the end zone.':
          'Fourth and '+(g.line-g.x)+'. Do you trust the offense?');
      }
      if(old&&(live||whistle)){
        if(caught){
          const slot=g.catchSlot,p=player(a,slot),kind=g.catchFx?.kind||g.catch;
          const r=runs[a],attempt=g.stats?.[a]?.attempts;
          if(!g.trying&&attempt>0)runs[a]={slot,attempt,n:r?.slot===slot&&r.attempt+1===attempt?r.n+1:1};
          if(kind==='Moss')offer(4,0,choose('moss','HE JUST MOSSED HIM!',p+' went up over the top!'));
          if(kind==='Toe tap')offer(3,1,choose('toe','Look at the feet! '+p+' stayed in.','Just enough room for the toes!'));
          if(kind==='Diving')offer(3,0,p+' lays out and gets it!');
          if(kind==='One-handed')offer(3,0,choose('hand','ONE HAND! Are you kidding me?',p+' plucked it out of the air!'));
          if(!g.trying&&runs[a]?.n>=3)offer(3,1,'That’s '+runs[a].n+' straight completions to '+p+'.');
          if(/^(csn|chazz)$/i.test(p))offer(3,0,choose('csn','CSN AGAIN?!','Listen to that crowd! C! S! N!','They keep finding CSN!'));
          if(kind==='High point')offer(2,0,p+' goes up and gets it!');
          offer(1,0,choose('catch',p+' makes the catch.',p+' brings it in!', 'Complete to '+p+'.'));
        }
        if(duel?.result&&duel.age<.75&&!old.duel?.result){
          if(duel.result==='Ripped back')offer(4,0,player(a,duel.slot)+' ripped it right back!');
          if(duel.result==='Swatted')offer(4,1,player(1-a,duel.defender)+' bats it down!');
          if(duel.collision&&duel.result==='Dropped')offer(4,1,'Midair contact! That ball came loose.');
          if(duel.collision&&caught)offer(3,1,'They collide in the air and '+player(a,duel.slot)+' hangs on!');
          if(duel.jump==='won'&&caught)offer(2,1,'Perfect timing at the top of that jump.');
        }
        if(fresh||whistle&&change&&g.celebrate){
          const [s,i,kind]=fresh?[event.side,event.slot,event.type]:g.celebrate;
          const p=player(s,i);
          if(kind==='touchdown'||kind==='TD'){
            const lead=g.score[s]>g.score[1-s]&&g.score[s]-6<=g.score[1-s];
            const line=g.returning?p+' takes the kick all the way!':
              g.score[0]===g.score[1]?'Touchdown, '+p+'! We’re tied!':
              lead&&g.q>=4?p+' puts them in front!':choose('td','TOUCHDOWN, '+p+'!',p+' takes it home!',p+' for six!');
            offer(6,0,line);
          }
          if(kind==='pick'||kind==='PICK'){
            const line=/Lockdown/i.test(g.note)?p+' dives for the pick!':
              fresh&&event.clutch?p+' with the pick when they needed it most!':
              choose('pick','YOU CANNOT THROW THAT! '+p+' picked it!',p+' read that all the way!', 'Intercepted by '+p+'!');
            offer(5,1,line);
          }
          if(kind==='sack'||kind==='SACK')offer(5,1,choose('sack','Somebody get this man some help. '+p+' got home!',p+' gets the sack!',p+' shuts that down in the backfield.'));
          if(kind==='drop')offer(3,1,p+' can’t hang on to it.');
          if(kind==='break')offer(2,0,p+' shakes off the tackle!');
          if(kind==='recovery'||kind==='RECOVERY'){
            const lateral=/lateral/i.test(fresh?event.note:g.note);
            offer(5,0,p+(lateral?' steals the lateral!':' recovers the fumble!'));
          }
        }
        if(whistle&&change){
          const note=g.note||'';
          if(note.includes('field goal'))offer(4,0,'Through the uprights! '+note.split(' yd')[0]+' yards!');
          if(note.startsWith('Kick wide'))offer(3,1,'Wide of the post. No good!');
          if(note.startsWith('Kick short'))offer(3,1,'Right idea. Just didn’t have the leg.');
          if(note.includes('Onside recovered'))offer(4,0,'The kicking team got it back!');
          if(note.startsWith('Two-point'))offer(3,0,note.includes('stopped')?'They stop the two!':'Two more on the board!');
          if(note.startsWith('First down')){
            const yards=Number(note.match(/\+(\d+) yd/)?.[1]);
            offer(2,1,g.down===4?'They got it on fourth down!':yards>=25?yards+' yards in one play!':'That’ll move the chains.');
          }
          if(note.includes('Turnover on downs'))offer(3,1,'That’s a stop on fourth down!');
          if(note.startsWith('Incomplete'))offer(1,1,choose('miss','Falls incomplete.','Back to the huddle.','That one hits the turf.'));
        }
        if(live){
          for(const pair of g.pairFx||[]){
            const key=pair.side+'-'+pair.id;
            if(pairs.has(key))continue;
            pairs.add(key);
            if(pair.age<.9)offer(3,0,({thunder:'Thunder Down Under! Look up for CSN!',
              hexxed:'Hexxed Connection! Watch that double move.',chip:'Chip and drag! Watch Icczz clear the way.',
              dna:'Championship DNA! Kreck and Seen are fired up.'})[pair.id]);
          }
          const trick=g.trick;
          if(trick?.id&&!used.has('trick')&&trick.phase!=='set'&&(trick.id!==5||g.contact?.free==='pitch')){
            used.add('trick');
            offer(3,0,[null,'Flea flicker! Watch the deep route.','That first pass went backwards!','It’s a reverse. Watch the wideout!',
              'THEY FAKED THE KICK!','Hook and ladder! The ball’s going back!'][trick.id]);
          }
          if(g.contact?.action?.[0]==='slide'&&old.contact?.action?.[0]!=='slide')offer(3,0,'He faked the slide!');
          if(g.contact?.free==='pitch'&&old.contact?.free!=='pitch')offer(2,0,'Another way out! The lateral’s live.');
          if(g.contact?.free==='fumble'&&old.contact?.free!=='fumble')offer(4,0,'BALL’S OUT! Who’s got it?');
          if(g.heat>.42&&!used.has('heat')&&!g.scramble&&!g.ball){used.add('heat');offer(1,1,'Pocket’s closing. Get rid of it!')}
          if(g.storm&&change)offer(2,0,['Watch the lightning pass!','Cole’s calling down the thunder!','Watch out for the flying quarterback!'][g.storm.mode]);
          for(const [s,i,ability] of g.fx||[]){
            if(used.has(ability))continue;
            used.add(ability);offer(1,1,player(s,i)+' has '+ability+'!');
          }
        }
      }
      // Let the same voice finish the thought. Never stack a second call
      // over a scoring play or remove an existing priority call.
      if(crowd){
        const line=crowd==='swing'?
          choose('swing','The other sideline erupts!','The noise just switched sides!'):
          choose('surge','The whole place is shaking!','Listen to those fans!','The bench is on its feet!');
        if(call&&call.line.length<53)call.line+=' '+line;
        else if(!call)offer(3,1,line);
      }
      if(call)announce(call.host,call.line,call.rank,g);
    }
    function finish(result){
      if(!finished)history?.record(result);
      finished=true;quiet();momentum?.stop();
    }
    return {observe,quiet(){quiet();momentum?.stop()},settings,set,log,finish};
  }
  return {create};
})();
