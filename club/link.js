'use strict';
// All four Club games use this transport. Only the server owns the match.
// The HTTPS path uses the same admission id even if the first reply was lost.
function gameLink(data,onMessage,onClose,onStatus=()=>{}){
  const attempt=data.attempt||crypto.randomUUID?.()||Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('');
  const start={...data,attempt};
  let ws,watchdog,link,accepted=false,backup=false,closed=false,seq=0,writing=false;
  const pending=[],requests=new Set();
  function stop(){
    if(closed)return;
    closed=true;clearTimeout(watchdog);
    for(const c of requests)c.abort();
    pending.length=0;
    if(ws){const old=ws;ws=null;old.close()}
  }
  function lost(){
    if(closed)return;
    stop();onClose();
  }
  function receive(m){
    if(closed||!m)return;
    clearTimeout(watchdog);
    if(m.type==='error'||m.type==='end')stop();
    else accepted=true;
    try{onMessage(m)}
    catch(error){
      console.error('Game display failed',error);
      lost();
    }
  }
  async function post(path,body,timeout=4500){
    const c=new AbortController(),timer=setTimeout(()=>c.abort(),timeout);
    requests.add(c);
    try{
      const r=await fetch(API+path,{method:'POST',headers:{'Content-Type':'application/json'},
        cache:'no-store',body:JSON.stringify(body),signal:c.signal});
      const result=await r.json();
      if(!r.ok){
        if(path==='link'&&result.error&&r.status<500)receive({type:'error',message:result.error});
        throw Error('Game link unavailable');
      }
      return result;
    }finally{clearTimeout(timer);requests.delete(c)}
  }
  // Only one batch of controls travels at a time. Retry the identical sequence
  // if its acknowledgement is lost, so taps and coin toss calls never repeat.
  async function flush(){
    if(writing||closed)return;
    writing=true;
    try{
      while(pending.length&&!closed){
        const batch={link,seq:++seq,inputs:pending.splice(0,32)};
        try{await post('input',batch,1800)}
        catch{if(!closed)await post('input',batch,1800)}
      }
    }catch{lost()}
    finally{writing=false}
  }
  function send(text){
    if(closed)return;
    if(ws?.readyState===1){ws.send(text);return}
    if(!link)return;
    const op=JSON.parse(text);
    if(op.op==='leave'){
      // The UI tears down immediately. This request must survive stop().
      fetch(API+'input',{method:'POST',headers:{'Content-Type':'application/json'},keepalive:true,
        body:JSON.stringify({link,inputs:[op]})}).catch(()=>{});
      return;
    }
    if(op.op==='move'&&pending.at(-1)?.op==='move')pending.pop();
    if(pending.length>=64)return lost();
    pending.push(op);flush();
  }
  async function fallback(){
    if(closed||backup)return;
    backup=true;clearTimeout(watchdog);
    if(ws){const old=ws;ws=null;old.close()}
    onStatus(accepted?'Restoring game…':'Connecting over HTTPS…');
    const request=accepted&&start.kind!=='demo'?{...start,kind:'resume',paid:false}:start;
    let first;
    try{first=await post('link',request,6000)}
    catch{return lost()}
    if(closed)return;
    if(!first?.link||!first.frame)return lost();
    link=first.link;receive(first.frame);
    let ack=first.ack,failures=0;
    while(!closed){
      let next;
      try{next=await post('frame',{link,ack});failures=0}
      catch{
        if(closed)return;
        if(++failures>=2)return lost();
        continue;
      }
      if(next.frame){ack=next.ack;receive(next.frame)}
    }
  }
  // A completed socket upgrade does not mean any game data arrived.
  // Wait for the first frame, including a valid waiting room or rejection.
  function open(){
    if(closed)return;
    if(globalThis.location?.href&&new URL(location.href).searchParams.get('connection')==='https')return queueMicrotask(fallback);
    try{ws=new WebSocket(API.replace(/^http/,'ws')+'live')}
    catch{return queueMicrotask(fallback)}
    const socket=ws;
    watchdog=setTimeout(fallback,4000);
    socket.onopen=()=>{
      if(socket!==ws)return;
      try{socket.send(JSON.stringify(start))}catch{fallback()}
    };
    socket.onmessage=e=>{
      if(socket!==ws)return;
      let frame;
      try{frame=JSON.parse(e.data)}catch{return fallback()}
      receive(frame);
    };
    socket.onclose=e=>{
      if(socket!==ws||closed)return;
      if(e.code===4001)return receive({type:'error',message:'Game opened in another tab.'});
      fallback();
    };
  }
  open();
  return {attempt,send,close:stop,get readyState(){return closed?3:link||ws?.readyState===1?1:0}};
}
