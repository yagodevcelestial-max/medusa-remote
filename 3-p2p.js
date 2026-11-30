// Utilitarios comuns de renderer: ICE, transferencia de arquivos e chat
window.MR_BASE=[{urls:'stun:stun.l.google.com:19302'},{urls:'stun:stun1.l.google.com:19302'},{urls:'stun:global.stun.twilio.com:3478'},{urls:'stun:stun.cloudflare.com:3478'}];
window.MR_DYN=[];window.MR_ICELIST=window.MR_BASE;window.MR_RESOLVED_AT=0;
window.MR_loadIce=async()=>{let extra=[],r={dyn:[],err:''};try{r=await window.mr.resolveIce();extra=JSON.parse(r.config.iceServers||'[]')}catch{}
  window.MR_DYN=r.dyn||[];window.MR_ICEERR=r.err||'';window.MR_HASTURN=!!(extra.length||(r.dyn||[]).length);window.MR_RESOLVED_AT=Date.now();
  window.MR_ICELIST=[...window.MR_BASE,...extra,...window.MR_DYN];return r};
window.MR_ICE=()=>({config:{iceServers:window.MR_ICELIST}});
window.MR_validIce=l=>Array.isArray(l)?l.slice(0,8).filter(s=>s&&[].concat(s.urls).every(u=>typeof u==='string'&&/^(stun|turn|turns):[\w.\-:\[\]?=&]+$/.test(u))&&(!s.username||String(s.username).length<400)&&(!s.credential||String(s.credential).length<400)).map(s=>({urls:s.urls,username:s.username,credential:s.credential})):[];
window.MR_ID=(code)=>'medusarmt-'+code;
window.MR_Transfer=function(conn,ui){
  const CH=60*1024,incoming={};
  let aborted=false;
  async function send(file){
    if(!conn||!conn.open)return;aborted=false;
    const id=Math.random().toString(36).slice(2);
    conn.send({t:'fbegin',id,name:file.name,size:file.size});
    let off=0;ui.progress(id,file.name,0,'enviando');
    while(off<file.size){
      if(aborted||!conn.open){ui.progress(id,file.name,off/file.size,'cancelado');return}
      while(conn.dataChannel&&conn.dataChannel.bufferedAmount>262144){if(aborted||!conn.open)break;await new Promise(r=>setTimeout(r,5))}
      const buf=await file.slice(off,off+CH).arrayBuffer();conn.send({t:'fchunk',id,d:buf});off+=buf.byteLength;ui.progress(id,file.name,off/file.size,'enviando');
    }
    conn.send({t:'fend',id});ui.progress(id,file.name,1,'enviado');
  }
  async function onMsg(m){
    if(m.t==='fbegin'){if(Object.keys(incoming).length>=20||typeof m.id!=='string'||m.id.length>40)return true;if(incoming[m.id]){await window.mr.fileAbort(m.id)}const f=await window.mr.fileBegin(m.id,m.name);incoming[m.id]={name:m.name,size:m.size,got:0,f};ui.progress(m.id,m.name,0,'recebendo');}
    else if(m.t==='fchunk'&&incoming[m.id]){const i=incoming[m.id];await window.mr.fileChunk(m.id,m.d);i.got+=m.d.byteLength;ui.progress(m.id,i.name,i.got/i.size,'recebendo');}
    else if(m.t==='fend'&&incoming[m.id]){const f=await window.mr.fileEnd(m.id);ui.progress(m.id,incoming[m.id].name,1,'recebido');ui.received(incoming[m.id].name,f);delete incoming[m.id];}
    else return false;return true;
  }
  async function abortAll(){aborted=true;for(const id of Object.keys(incoming)){try{await window.mr.fileAbort(id)}catch{}ui.progress(id,incoming[id].name,0,'cancelado');delete incoming[id]}}
  return {send,onMsg,abortAll};
};

// chat com confirmacao de entrega (reenvia 1x; marca "nao entregue" se nao chegar)
window.MR_Chat=function(getConn,ui){
  const seen=new Set(),pend={};let n=0;
  function send(text){const id=Date.now().toString(36)+(n++);const el=ui.mine(text);const msg={t:'chat',id,text};
    const tx=()=>{try{const c=getConn();if(c&&c.open)c.send(msg)}catch{}};tx();
    pend[id]={el,t1:setTimeout(()=>{if(pend[id]){tx();pend[id].t2=setTimeout(()=>{if(pend[id]){ui.mark(el,false);delete pend[id]}},4000)}},3000)};}
  function onMsg(m){
    if(m.t==='cack'){const p=pend[m.id];if(p){clearTimeout(p.t1);clearTimeout(p.t2);ui.mark(p.el,true);delete pend[m.id]}return true}
    if(m.t==='chat'){try{const c=getConn();if(c&&c.open&&m.id)c.send({t:'cack',id:m.id})}catch{}
      if(m.id){if(seen.has(m.id))return true;seen.add(m.id)}ui.theirs(String(m.text).slice(0,2000));return true}
    return false}
  return {send,onMsg};
};
