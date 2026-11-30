const $=id=>document.getElementById(id);
// recebimento de arquivos em memoria -> link de download
const inc={};window.mr={fileBegin:async(id,n)=>{inc[id]={n,p:[]};return n},fileChunk:async(id,b)=>{if(inc[id])inc[id].p.push(b)},fileAbort:async id=>{delete inc[id]},fileEnd:async id=>{const o=inc[id];delete inc[id];return URL.createObjectURL(new Blob(o.p))}};
const chat=MR_Chat(()=>conn,{mine:t=>say(t,'me'),theirs:t=>{say(tech+': '+t);document.title='(1) MEDUSA Remote'},mark:(el,ok)=>{el.textContent+=ok?' ✓':' ⚠ não entregue'}});
addEventListener('focus',()=>document.title='MEDUSA Remote');
let peer,conn,call,stream,mic=null,aud=null,muted=false,tech='',perms={files:false,voice:false},active=false,pending=null,xfer,code='';
const show=v=>{for(const i of ['home','ask','sess'])$(i).classList.toggle('hidden',i!==v)};
let chatEl=null;const say=(t,c,link)=>{const d=document.createElement('div');d.className='m '+(c||'');if(link){const a=document.createElement('a');a.href=link;a.download=t;a.textContent='Baixar: '+t;a.style.color='#b98cff';d.appendChild(a)}else d.textContent=t;$('msgs').appendChild(d);$('msgs').scrollTop=1e9;return d};
function newCode(){const a=new Uint32Array(2);crypto.getRandomValues(a);return String((a[0]*4294967296+a[1])%900000000+100000000)}
const fmt=c=>c.replace(/(\d{3})(?=\d)/g,'$1 ');
function boot(){
  if(peer)try{peer.destroy()}catch{}
  code=newCode();$('code').textContent=fmt(code);$('st').textContent='Conectando ao servidor...';$('dot').classList.remove('on');
  peer=new Peer(MR_ID(code),MR_ICE());
  peer.on('open',()=>{$('st').textContent='Pronto. Aguardando o técnico. Deixe esta aba aberta.';$('dot').classList.add('on')});
  peer.on('error',e=>{if(e.type==='unavailable-id')return boot();$('dot').classList.remove('on');$('st').textContent='Sem conexão com o servidor ('+e.type+'). Tentando de novo...';if(!active)setTimeout(boot,5000)});
  peer.on('disconnected',()=>{if(!active){try{peer.reconnect()}catch{}}});
  peer.on('connection',c=>{
    if(active||pending){c.on('open',()=>{c.send({t:'busy'});setTimeout(()=>c.close(),300)});return}
    try{const inv=MR_validIce(c.metadata&&c.metadata.ice);if(inv.length){c.peerConnection.setConfiguration({iceServers:[...MR_ICELIST,...inv]});c._inv=inv}}catch{}
    let h=false;c.on('data',m=>{if(!h){if(m&&m.t==='hello'&&m.resume){try{c.send({t:'busy'})}catch{}setTimeout(()=>c.close(),300);return}if(m&&m.t==='hello'&&!pending&&!active){h=true;pending={c,name:String(m.name||'Técnico').slice(0,40)};$('who').textContent=pending.name;show('ask')}else c.close();return}onData(m)});
    c.on('close',()=>{if(conn===c&&active)endSession(false);if(pending&&pending.c===c){pending=null;show('home')}});
  });
}
$('deny').onclick=()=>{if(!pending)return;pending.c.send({t:'denied'});const c=pending.c;pending=null;setTimeout(()=>c.close(),300);show('home')};
$('acc').onclick=()=>{
  if(!pending)return;
  // getDisplayMedia precisa ser chamado direto do clique
  const c=pending.c;tech=pending.name;perms={files:$('pf').checked,voice:$('pm').checked};pending=null;
  navigator.mediaDevices.getDisplayMedia({video:{frameRate:{ideal:30,max:30}},audio:false}).then(async s=>{
    stream=s;active=true;conn=c;
    if(perms.voice){try{mic=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true},video:false});stream.addTrack(mic.getAudioTracks()[0])}catch{perms.voice=false;mic=null}}
    const vt=stream.getVideoTracks()[0];try{vt.contentHint='detail'}catch{}vt.onended=()=>endSession(true);
    xfer=MR_Transfer(c,{progress:prog,received:(n,f)=>say(n,'',f)});
    const st=vt.getSettings();c.send({t:'accepted',control:false,files:perms.files,voice:perms.voice,w:st.width,h:st.height});
    try{if(c._inv&&c._inv.length)peer.options.config={...(peer.options.config||{}),iceServers:[...MR_ICELIST,...c._inv]}}catch{}
    call=peer.call(c.peer,stream);
    call.on('stream',a=>{if(perms.voice){const e=new Audio();e.srcObject=a;e.play().catch(()=>{});aud=e}});
    call.on('close',()=>{if(active)endSession(true)});
    const tune=setInterval(()=>{const pc=call.peerConnection;if(!pc)return;clearInterval(tune);pc.getSenders().forEach(se=>{if(se.track&&se.track.kind==='video'){const p=se.getParameters();p.encodings=p.encodings||[{}];p.encodings[0].maxBitrate=6e6;se.setParameters(p).catch(()=>{})}})},300);
    $('tn').textContent=tech;paint();$('msgs').innerHTML='';say('Sessão iniciada com '+tech,'sys');show('sess');
  }).catch(async e=>{try{c.send({t:'denied'})}catch{}try{c.close()}catch{}active=false;conn=null;show('home');$('st').textContent='Compartilhamento cancelado.';});
};
function paint(){$('perm').textContent='Somente visualização (neste modo o técnico não controla) · Arquivos: '+(perms.files?'permitidos':'bloqueados')+' · Voz: '+(perms.voice?'ligada':'desligada');
  $('sendf').disabled=!perms.files;$('mic').classList.toggle('hidden',!perms.voice);$('mic').textContent=muted?'Microfone: mudo':'Microfone: ligado';$('mc').textContent=perms.voice?(muted?' · mic mudo':' · mic ligado'):''}
$('mic').onclick=()=>{muted=!muted;if(mic)mic.getAudioTracks().forEach(t=>t.enabled=!muted);paint()};
function onData(m){if(!active||!m)return;
  if(m.t==='in')return; // sem controle remoto no navegador
  if(m.t==='ping')return;if(m.t==='chat'||m.t==='cack'){chat.onMsg(m);return}
  if(m.t==='end'){endSession(false);return}
  if(String(m.t).startsWith('f')){if(perms.files)xfer.onMsg(m)}}
$('cs').onclick=sendChat;$('ci').onkeydown=e=>{if(e.key==='Enter')sendChat()};
function sendChat(){const t=$('ci').value.trim();if(!t||!conn)return;chat.send(t);$('ci').value=''}
$('sendf').onclick=()=>$('fi').click();$('fi').onchange=async()=>{const f=$('fi').files[0];$('fi').value='';if(f&&perms.files)await xfer.send(f)};
addEventListener('dragover',e=>e.preventDefault());addEventListener('drop',async e=>{e.preventDefault();if(!active||!perms.files)return;for(const f of e.dataTransfer.files)await xfer.send(f)});
function prog(id,name,p,label){let d=$('f'+id);if(!d){d=document.createElement('div');d.id='f'+id;d.innerHTML='<div></div><div class="bar"><i></i></div>';$('files').prepend(d)}d.firstChild.textContent=label+': '+name+' ('+Math.round(p*100)+'%)';d.querySelector('i').style.width=p*100+'%'}
async function endSession(notify){if(!active&&!conn)return;try{xfer&&xfer.abortAll()}catch{}const c=conn;active=false;conn=null;
  try{if(c&&notify!==false)c.send({t:'end'})}catch{}try{call&&call.close()}catch{}call=null;
  if(stream)stream.getTracks().forEach(t=>t.stop());stream=null;if(mic)mic.getTracks().forEach(t=>t.stop());mic=null;if(aud){aud.srcObject=null;aud=null}muted=false;
  setTimeout(()=>{try{c&&c.close()}catch{}},300);show('home');boot()}
$('end').onclick=()=>endSession(true);
$('copy').onclick=()=>{navigator.clipboard.writeText(code);$('copy').textContent='Copiado!';setTimeout(()=>$('copy').textContent='Copiar código',1500)};
addEventListener('beforeunload',()=>{try{conn&&conn.send({t:'end'})}catch{}});
boot();

setInterval(()=>{try{if(active&&conn&&conn.open)conn.send({t:'ping'})}catch{}},2000);
