// откуда пришёл игрок — для цифр на сервере: Телега, ссылка друга, метка в адресе (?from=vk) или сайт-источник
function netSrc(){try{if(typeof TG!=='undefined'&&TG.on){
    if(/^st_[0-9a-f]{16}$/.test(TG.startParam))return 'tg:evening';
    return /^ref_/.test(TG.startParam)?'ref':(TG.startParam?('tg:'+TG.startParam).slice(0,24):'tg');
  }
  const q=new URLSearchParams(location.search),u=q.get('from')||q.get('utm_source');if(u)return ('web:'+u).slice(0,24);
  if(/^[0-9a-f]{16}$/.test(q.get('table')||''))return 'web:evening';
  const r=document.referrer?new URL(document.referrer).hostname:'';return r&&r!==location.hostname?('web:'+r).slice(0,24):'web';}catch(e){return 'web';}}
// ===== Сеть: комната claude.ai или свой сервер (api.php) =====
// Режимы: 'room' — внутри claude.ai; 'http' — на своём сайте; 'off' — одиночная игра.
const Net={mode:'off',me:null,peers:[],rooms:new Map(),llm:false};
let myCid=null;try{myCid=localStorage.getItem('zk.cid');}catch(e){}
// zk.cid — секрет игрока, уходит только серверу; в чате и в мире у игрока публичный номер (pid), его присылает сервер
function myPid(){return (typeof Net!=='undefined'&&Net.pid)||myCid;}
if(!myCid||!/^[a-f0-9]{16}$/.test(myCid)){myCid=Array.from(crypto.getRandomValues(new Uint8Array(8))).map(b=>b.toString(16).padStart(2,'0')).join('');try{localStorage.setItem('zk.cid',myCid);}catch(e){}}
let outSeq=0;const outbox=[];        // последние исходящие (для комнаты)
const lastSeen=new Map();             // peer → последний прочитанный номер сообщения
const httpContacts=[];
let httpOut=[],httpSince=0,httpFirst=true;
let publishedPhoto=null,photoRev=null,httpPhotoRev=null,wsPhotoRev=null;
function presencePhoto(){
  const photo=player.thumb&&validPeerPhoto(player.avatar,8000)?player.avatar:null;
  if(photo!==publishedPhoto){
    publishedPhoto=photo;
    photoRev=photo?Array.from(crypto.getRandomValues(new Uint8Array(8)),n=>n.toString(16).padStart(2,'0')).join(''):null;
  }
  return photoRev;
}

function buildPresence(){const p={x:Math.round(player.x*10)/10,y:Math.round(player.y*10)/10,n:player.name.slice(0,24),r:player.role,hx:Math.round(player.hx*100)/100,hy:Math.round(player.hy*100)/100,b:(player.bus||player.inside)?1:0,c:myClothes(),w:wornIds(),cs:typeof citySpend==='object'&&citySpend.pack?citySpend.pack(player&&player.cosmetics):'',fk:typeof cityFame==='object'&&cityFame.key?cityFame.key():'new',v:player.vehicle?player.vehicle.kind:null,vc:player.vehicle?player.vehicle.color:null};
  sharedPresence(p);p.sy=saySent;p.g=player.rally?{s:player.rally.sq.i,k:player.rally.kind,t:player.rally.title}:null;
  if(Net.mode==='room')p.m=outbox.slice(-4);
  p.a=validPeerPhoto(player.thumb,2600);
  if(Net.peerPhotos)p.av=presencePhoto();
  p.mp=!!(p.a&&player.mapPortrait&&ownsMapPortrait());
  if(Net.mode==='room'){let s=JSON.stringify(p);while(s.length>3900&&p.m&&p.m.length){p.m.shift();s=JSON.stringify(p);}if(s.length>3900){delete p.a;}}
  return p;}
function pushPresence(){if(Net.mode==='ws'){wsPush();return;}if(Net.mode!=='room'||!roomNs)return;roomNs.presence(buildPresence()).catch(()=>{});}

// отправить сообщение: to=null — всем (общий чат), to=ключ игрока — лично
function netSend(to,text){text=String(text).trim().slice(0,240);if(!text)return false;
  if(Net.mode==='room'){outbox.push({i:++outSeq,to:to||null,t:text,ts:Date.now()});while(outbox.length>4)outbox.shift();pushPresence();return true;}
  if(Net.mode==='http'){httpOut.push({to:to||null,t:text});return true;}
  if(Net.mode==='ws'){if(!wsSock||wsSock.readyState!==1)return false;wsSock.send(JSON.stringify({t:'msg',to:to||null,text}));return true;}
  return false;}

function roomPeers(){if(!roomNs)return[];const all=roomNs.peers();const me=all.find(p=>p.isMe&&p.sameTab);if(me)Net.me=me.peer;return all.filter(p=>!p.isMe&&p.kind==='viewer'&&p.presence&&typeof p.presence.x==='number').map(p=>({peer:p.peer,presence:p.presence}));}
function readRoomMsgs(list){for(const p of list){const m=p.presence.m;if(!Array.isArray(m))continue;const seen=lastSeen.get(p.peer);const first=seen===undefined;let max=seen||0;
  for(const x of m){if(!x||typeof x.i!=='number'||typeof x.t!=='string')continue;if(x.i>max)max=x.i;if(first||x.i<=(seen||0))continue;if(x.to&&x.to!==Net.me)continue;
    chatDeliver(p.peer,String(p.presence.n||'Игрок').slice(0,24),x.to?'dm':'city',x.t.slice(0,240),false);}
  lastSeen.set(p.peer,max);}}

async function httpLoop(){for(;;){
  try{const body={a:'sync',id:myCid,p:buildPresence(),out:httpOut.splice(0),since:httpSince,src:netSrc()};if(acct)body.token=acct.token;if(httpContacts.length)body.contacts=httpContacts.splice(0);
    if(Net.peerPhotos&&body.p.av!==httpPhotoRev)body.p.photo=publishedPhoto;
    if(window.cityGuards){const queued=cityGuards.take();if(queued.length)body.guard=queued;}
    const r=await fetch('api.php',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),cache:'no-store'});const j=await r.json();
    if(Array.isArray(j.players)){Net.peers=j.players.filter(pl=>pl&&pl.p&&typeof pl.p.x==='number').map(pl=>({peer:pl.id,presence:pl.p}));syncPeers(Net.peers);}
    httpPhotoRev=j.av||null;
    if(j.pid)Net.pid=j.pid;if(Array.isArray(j.msgs)){for(const m of j.msgs){if(m.from===myPid()){if(httpFirst||(m.to&&Net.contacts))chatDeliver('me',player.name,m.to?'dm':'city',m.t,true,m.to);continue;}if(m.to&&m.to!==myPid())continue;chatDeliver(m.from,m.n||'Игрок',m.to?'dm':'city',m.t,httpFirst);}}
    for(const event of j.contacts||[])window.contactControls?.receive(event);
    if(j.guard)window.cityGuards?.applyMine(j.guard);
    for(const event of j.guards||[])window.cityGuards?.receive(event);
    if(typeof j.seq==='number')httpSince=j.seq;httpFirst=false;setNetStatus(true);
    if(Array.isArray(j.rooms)){Net.rooms=new Map();for(const row of j.rooms)if(row&&typeof row[0]==='string')Net.rooms.set(row[0],row[1]|0);}
    if(j.full)venueFull(j.full);
  }catch(e){Net.peers=[];syncPeers([]);setNetStatus(false);}
  await new Promise(r=>setTimeout(r,document.hidden?3000:800));}}

function makeHttpSample(){
  const call=async(input,json,options)=>{const signal=options?.signal;const controller=signal?null:new AbortController();const timeout=controller&&setTimeout(()=>controller.abort(),8000);
    const flags=options?.kind==='dialogue'?['episodes','advice','direction','confidence'].filter(k=>options[k]===true):[];
    try{const msgs=typeof input==='string'?[{role:'user',content:input}]:input;const r=await fetch('api.php',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({a:'llm',id:myCid,messages:msgs,json:!!json,kind:options?.kind,...(flags.length===1?{[flags[0]]:true}:{})}),cache:'no-store',signal:signal||controller.signal});const j=await r.json();if(!j.text){if((j.err==='quota'||j.err==='budget')&&!Net.quotaTold){Net.quotaTold=true;setHint(j.err==='quota'?'Лимит живых ответов на сегодня исчерпан — жители отвечают по-простому':'Жители сегодня наговорились — отвечают по-простому');}throw {code:j.err||'upstream_error'};}return j.text;}finally{clearTimeout(timeout);}};
  const f=async(input,opts)=>({text:await call(input,false,opts)});
  f.json=async(input,opts)=>{const t=await call(input,true,opts);let v=null;try{v=JSON.parse(t);}catch(e){const m=t.match(/[\[{][\s\S]*[\]}]/);if(m)try{v=JSON.parse(m[0]);}catch(_){}}
    if(v===null)throw {code:'invalid_json',text:t};if(v&&!Array.isArray(v)&&typeof v==='object'){const ks=Object.keys(v);if(ks.length===1&&Array.isArray(v[ks[0]]))return v[ks[0]];}return v;};
  return f;}

function setNetStatus(ok){const el=$('#netLbl');if(!el)return;const n=Net.online||Net.peers.length+1;el.textContent=Net.mode==='off'?'одиночная игра':ok?`онлайн: ${n.toLocaleString('ru-RU')}`:'нет связи с сервером';}

// ---------- WebSocket (свой сервер на VPS): мгновенные позиции и чат ----------
// Сервер присылает только соседей: {t:'w', p:[[sid,x10,y10,hx100,hy100,b]], m:[[sid,id,meta]], g:[sid], c:[[cx,cy,n]], n:онлайн}
let wsSock=null,wsFails=0,wsLastPush=0,wsLastMeta='';const wsPeers=new Map();
let wsLastP=null;
// координаты — только если сдвинулся или повернулся, а стоя на месте — раз в 3 секунды (раньше ~7 раз в секунду всегда: трафик и батарея)
function wsPush(){const t=performance.now();if(!wsSock||wsSock.readyState!==1||t-wsLastPush<140)return;const p=buildPresence();
  const m={n:p.n,r:p.r,c:p.c,w:p.w,cs:p.cs,fk:p.fk,v:p.v,vc:p.vc,sy:p.sy,g:p.g,a:p.a,av:p.av,mp:p.mp,hk:p.hk,ho:p.ho,hn:p.hn},ms=JSON.stringify(m);
  const pos={x:p.x,y:p.y,hx:p.hx,hy:p.hy,b:p.b,room:p.room,ix:p.ix,iy:p.iy,ihx:p.ihx,ihy:p.ihy},ps=JSON.stringify(pos);
  if(ps===wsLastP&&ms===wsLastMeta&&t-wsLastPush<3000)return;wsLastPush=t;
  // Position first: the server must know the room before accepting its speech.
  if(ps!==wsLastP||ms===wsLastMeta){wsSock.send(JSON.stringify(Object.assign({t:'p'},pos)));wsLastP=ps;}
  if(ms!==wsLastMeta){
    wsLastMeta=ms;
    if(Net.peerPhotos&&p.av!==wsPhotoRev){m.photo=publishedPhoto;wsPhotoRev=p.av;}
    wsSock.send(JSON.stringify({t:'m',m}));
  }}
function wsApply(d){
  if(d.m)for(const [sid,id,meta] of d.m){let e=wsPeers.get(sid);if(!e){e={peer:id,presence:{x:0,y:0,hx:0,hy:1,b:0}};wsPeers.set(sid,e);}e.peer=id;Object.assign(e.presence,meta);}
  if(d.p)for(const [sid,x,y,hx,hy,b,room,ix,iy,ihx,ihy,seated] of d.p){const e=wsPeers.get(sid);if(!e)continue;e.presence.x=x/10;e.presence.y=y/10;e.presence.hx=hx/100;e.presence.hy=hy/100;e.presence.b=b;e.presence.room=room||null;e.presence.ix=ix/100;e.presence.iy=iy/100;e.presence.ihx=ihx/100;e.presence.ihy=ihy/100;e.presence.seated=!!seated;}
  if(d.g)for(const sid of d.g)wsPeers.delete(sid);
  if(d.c){Net.crowd=d.c;}if(typeof d.n==='number')Net.online=d.n;
  if(Array.isArray(d.r)){Net.rooms=new Map();for(const row of d.r)if(row&&typeof row[0]==='string')Net.rooms.set(row[0],row[1]|0);}
  Net.peers=[...wsPeers.values()];syncPeers(Net.peers);setNetStatus(true);}
function wsConnect(){const url=(location.protocol==='https:'?'wss://':'ws://')+location.host+'/ws';let opened=false;
  try{wsSock=new WebSocket(url);}catch(e){wsFallback();return;}
  wsSock.onopen=()=>{opened=true;wsFails=0;Net.mode='ws';wsPeers.clear();wsLastMeta='';wsLastP=null;wsLastPush=0;Net.peers=[];syncPeers([]);const p=buildPresence();wsPhotoRev=p.av||null;if(wsPhotoRev)p.photo=publishedPhoto;wsSock.send(JSON.stringify({t:'hello',id:myCid,p,tok:acct?.token,src:netSrc()}));wsLastMeta=JSON.stringify({n:p.n,r:p.r,c:p.c,v:p.v,vc:p.vc,sy:p.sy,g:p.g,a:p.a});setNetStatus(true);};
  wsSock.onmessage=ev=>{let d;try{d=JSON.parse(ev.data);}catch(e){return;}
    if(d.t==='w')wsApply(d);
    else if(d.t==='city'){if(typeof rwApply==='function')rwApply(d);}
    else if(d.t==='statues'){window.cityStatues?.sync(d);}
    else if(d.t==='sev'){if(typeof sevApply==='function')sevApply(d.list);}
    else if(d.t==='bar'){if(typeof barApply==='function')barApply(d);}
    else if(d.t==='taxi'){if(typeof tpApply==='function')tpApply(d);}
    else if(d.t==='contact'){window.contactControls?.receive(d);}
    else if(d.t==='guard'){window.cityGuards?.receive(d);}
    else if(d.t==='social'){window.socialEvenings?.receive(d);}
    else if(d.t==='msg'){const m=d.m;if(m.from===myPid()){if(m.to&&Net.contacts)chatDeliver('me',player.name,'dm',m.t,true,m.to);return;}if(m.to&&m.to!==myPid())return;chatDeliver(m.from,m.n||'Игрок',m.to?'dm':'city',m.t,false);}
    else if(d.t==='hist'){if(d.pid)Net.pid=d.pid;for(const m of d.msgs||[]){if(m.from===myPid())chatDeliver('me',player.name,m.to?'dm':'city',m.t,true,m.to);else chatDeliver(m.from,m.n||'Игрок',m.to?'dm':'city',m.t,true);}}
    else if(d.t==='err')setHint({contact:'Сейчас связаться с этим игроком нельзя',busy:'В общем чате сейчас слишком много сообщений — попробуйте через пару секунд',muted:'Общий чат для вас временно отключён: на ваши сообщения пожаловались',banned:'Модератор закрыл вам чат за нарушение правил',dup:'Это сообщение вы только что отправили'}[d.e]||'Не так часто: подождите пару секунд');
    else if(d.t==='full')venueFull(d);};
  wsSock.onclose=()=>{window.contactControls?.reset();window.socialEvenings?.disconnect();Net.peers=[];wsPeers.clear();Net.crowd=[];Net.rooms=new Map();syncPeers([]);setNetStatus(false);wsSock=null;if(!opened)wsFails++;if(wsFails>=3){wsFallback();return;}setTimeout(wsConnect,opened?1500:3000);};
  wsSock.onerror=()=>{};}
function wsFallback(){if(Net.mode==='http')return;Net.mode='http';httpLoop();}
function venueFull(d){
  const msg='Пока нет места: внутри уже '+(d&&d.cap?d.cap:'все')+'. Подождите на улице.';
  if(typeof scene!=='undefined'&&scene==='interior'&&interior&&(!d||!d.room||interior.room===d.room)&&typeof exitInterior==='function')exitInterior();
  if(typeof addEvent==='function')addEvent(msg);
  if(typeof setHint==='function')setHint(msg);
}
// толпа сверх показанных игроков: сервер шлёт только сколько человек в каждой клетке 10×10 м
function drawCrowd(toS,z){const c=Net.crowd;if(!c||!c.length||scene!=='city')return;ctx.save();
  const seen=new Map();for(const e of wsPeers.values()){const k=Math.floor(e.presence.x/10)+','+Math.floor(e.presence.y/10);seen.set(k,(seen.get(k)||0)+1);}{const k=Math.floor(player.x/10)+','+Math.floor(player.y/10);seen.set(k,(seen.get(k)||0)+1);}
  for(const [cx,cy,n0] of c){const n=n0-(seen.get(cx+','+cy)||0);if(n<=0)continue;const x0=cx*10,y0=cy*10;const [sx,sy]=toS(x0+5,y0+5);if(sx<-40||sx>W+40||sy<-40||sy>H+40)continue;
    if(z<1.3){ctx.fillStyle=`rgba(74,144,226,${Math.min(0.55,0.1+n*0.03)})`;const s=Math.max(3,10*z);ctx.fillRect(sx-s/2,sy-s/2,s,s);continue;}
    const k=Math.min(n,36);for(let i=0;i<k;i++){const h=((cx*73856093)^(cy*19349663)^(i*83492791))>>>0;const px=x0+(h%1000)/100,py=y0+((h>>10)%1000)/100;const [qx,qy]=toS(px,py);
      ctx.fillStyle=['#4A90E2','#D64545','#2BB062','#E0A030','#8E44AD','#3A3F47'][h%6];ctx.beginPath();ctx.arc(qx,qy,Math.max(1.5,0.32*z),0,TAU);ctx.fill();}}
  ctx.restore();}

// ---------- аккаунт на сервере: имя + PIN, прогресс хранится на сервере ----------
let acct=null;try{acct=JSON.parse(localStorage.getItem('zk.acct')||'null');}catch(e){}
// Синхронизация между устройствами. zk.syncRev — версия сервера (updated), которую это устройство видело последней.
// При запуске: на сервере версия новее — туда сохраняло другое устройство, берём игру с сервера; иначе продолжаем свою.
// До этого решения на сервер не сохраняем (раньше первый же кадр делал свою копию «новее» и затирал чужой прогресс).
// Каждое сохранение несёт base=zk.syncRev: устарела (другое устройство, старая вкладка, «Начать заново») — сервер отказывает, берём его копию.
let syncRev=0;try{syncRev=+localStorage.getItem('zk.syncRev')||0;}catch(e){}
const bootLocalT=(()=>{try{return (JSON.parse(localStorage.getItem('zk.state')||'null')||{}).t||0;}catch(e){return 0;}})();   // до первого кадра
function setRev(u){syncRev=+u||0;try{localStorage.setItem('zk.syncRev',String(syncRev));}catch(e){}}
function acctServerNewer(j){if(syncRev)return (j.updated||0)>syncRev+0.001;return !!(j.state&&(j.state.t||0)>bootLocalT+5000);}   // старым сохранениям без zk.syncRev — по времени до первого кадра
// решение при запуске (сайт — acctSyncOnBoot, Телега — tgAfter): true — берём серверную копию и перезапускаемся
// На сервере новее, но это наше же сохранение при закрытии страницы (sendBeacon: ответа нет, версию не записали) —
// в браузере ровно то же самое (то же время снимка). Тогда не перезапускаемся: раньше каждый вход с аккаунтом грузил игру дважды.
function acctOwnBeacon(j){return !!(syncRev&&j.state&&bootLocalT&&j.state.t===bootLocalT);}
function acctBootSync(j){if(acctServerNewer(j)&&(j.state||syncRev)&&!acctOwnBeacon(j)){acctApply(j);return true;}setRev(j.updated||0);Net.syncReady=true;acctSave();return false;}
// тайм-аут: зависший запрос (переключилась мобильная сеть) не держит сохранения минутами — обрыв, следующее через 30 с
async function acctCall(a,body){const r=await fetch('api.php',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(Object.assign({a},body)),cache:'no-store',signal:typeof AbortSignal!=='undefined'&&AbortSignal.timeout?AbortSignal.timeout(20000):undefined});return r.json();}
(function(){try{const r=new URLSearchParams(location.search).get('ref')||'';if(/^(r_[a-f0-9]{10}|ref_\d{3,15})$/.test(r)&&!localStorage.getItem('zk.acct'))localStorage.setItem('zk.ref',r);}catch(e){}})();
function pendingRef(){try{const r=localStorage.getItem('zk.ref')||'';return /^(r_[a-f0-9]{10}|ref_\d{3,15})$/.test(r)?r:'';}catch(e){return '';}}
function clearPendingRef(){try{localStorage.removeItem('zk.ref');}catch(e){}}
function rememberRef(j){if(!acct||!j||typeof j.ref!=='string'||!/^[a-f0-9]{10}$/.test(j.ref))return;acct.ref=j.ref;try{localStorage.setItem('zk.acct',JSON.stringify(acct));}catch(e){}}
function bonusList(j){return Array.isArray(j&&j.bonus)?j.bonus.filter(x=>x&&x.amt>0&&x.name):[];}
function stashBonus(j){const list=bonusList(j);if(list.length){try{sessionStorage.setItem('zk.bonus',JSON.stringify(list));}catch(e){}}return list;}
function invitePitch(){const fmt=typeof fmtGame==='function'?fmtGame:null;return window.cityReferrals&&cityReferrals.pitch?cityReferrals.pitch(fmt):{body:'',ready:''};}
function paintInvitePitch(){const el=$('#inviteBonus'),p=invitePitch();if(el&&p.body)el.textContent=p.body;}
function acctBonus(j){const list=bonusList(j);if(!list.length)return;const sum=list.reduce((s,x)=>s+(+x.amt||0),0);if(typeof walletNote==='function')walletNote(sum);
  for(const x of list){const line=window.cityReferrals&&cityReferrals.notice?cityReferrals.notice(x,typeof fmtGame==='function'?fmtGame:null):`👋 ${x.name} провёл в городе 5 минут. Вам ${typeof fmtGame==='function'?fmtGame(x.amt):x.amt+' игровых ₽'}`;
    if(typeof addEvent==='function')addEvent(line,'say');if(typeof setHint==='function')setHint(line.replace(/^👋\s*/,''));}}
function showStashedBonus(){let raw=[];try{raw=JSON.parse(sessionStorage.getItem('zk.bonus')||'[]');sessionStorage.removeItem('zk.bonus');}catch(e){return;}acctBonus({bonus:raw});}
function inviteUrl(code){if(typeof TG!=='undefined'&&TG.on)return `https://t.me/${typeof TG_BOT==='string'?TG_BOT:'zhivaya_kazan_bot'}/${typeof TG_APP==='string'?TG_APP:'game'}?startapp=r_${code}`;
  const u=new URL(location.href);u.hash='';u.search='';u.searchParams.set('ref','r_'+code);return u.toString();}
function closeInvite(){const m=$('#inviteModal');if(m)m.hidden=true;if(typeof player!=='undefined')player.busy=false;}
async function openInvite(){const m=$('#inviteModal');if(!m)return;const menu=$('#menuModal');if(menu)menu.hidden=true;m.hidden=false;if(typeof player!=='undefined')player.busy=true;
  const link=$('#inviteLink'),msg=$('#inviteMsg'),copy=$('#inviteCopy'),share=$('#inviteShare');
  paintInvitePitch();
  if(!acct){if(link)link.value='';if(msg)msg.textContent='Сначала войдите: меню, блок «Аккаунт». Без входа ссылку не сделать.';if(copy)copy.disabled=true;if(share)share.disabled=true;return;}
  if(!acct.ref){try{const j=await acctCall('load',{token:acct.token});if(j&&j.ok){rememberRef(j);acctBonus(j);}}catch(e){}}
  if(!acct.ref){if(msg)msg.textContent='Не удалось получить ссылку. Проверьте связь и откройте окно ещё раз.';if(copy)copy.disabled=true;if(share)share.disabled=true;return;}
  const url=inviteUrl(acct.ref);if(link)link.value=url;if(copy)copy.disabled=false;if(share)share.disabled=typeof navigator.share!=='function';
  const ready=invitePitch().ready;if(msg)msg.textContent=ready||'Ссылка готова.';}
if($('#inviteClose'))$('#inviteClose').addEventListener('click',closeInvite);
if($('#inviteBtn'))$('#inviteBtn').addEventListener('click',()=>openInvite());
if($('#inviteCopy'))$('#inviteCopy').addEventListener('click',async()=>{const v=$('#inviteLink')&&$('#inviteLink').value;if(!v)return;
  try{await navigator.clipboard.writeText(v);$('#inviteMsg').textContent='Ссылка скопирована.';}catch(e){const el=$('#inviteLink');if(el){el.focus();el.select();}$('#inviteMsg').textContent='Выделите ссылку и скопируйте её.';}});
if($('#inviteShare'))$('#inviteShare').addEventListener('click',async()=>{const v=$('#inviteLink')&&$('#inviteLink').value;if(!v||typeof navigator.share!=='function')return;
  const pitch=invitePitch();const text=pitch.friendText?`Заходи в «Живую Казань». Тебе ${pitch.friendText}, мне ${pitch.youText} — когда пробудешь в городе пять минут.`:'Заходи в «Живую Казань» — живой город.';
  try{await navigator.share({title:'Живая Казань',text,url:v});}catch(e){}});
paintInvitePitch();
setTimeout(showStashedBonus,2500);
// Снимки и поручение живут в браузере отдельно от zk.state. В аккаунт кладём только короткие пути к файлам
// и само поручение: нарисованная открытка (data:) тяжёлая и на другой телефон не нужна. Нет ключа — не трогаем
// чужое сохранение: пустой телефон не стирает галерею, которая есть на втором устройстве.
function acctPhotoList(raw){
  let list=raw;
  if(list==null)return null;
  if(typeof list==='string'){try{list=JSON.parse(list);}catch(e){return null;}}
  if(!Array.isArray(list))return null;
  const out=[];
  for(const p of list.slice(-12)){
    if(!p||typeof p!=='object')continue;
    const src=typeof p.src==='string'?p.src:'';
    if(src.length>120||src.indexOf('..')>=0||!/^img\/[a-z0-9/_-]+\.(gif|jpe?g|png|webp)$/i.test(src))continue;
    out.push({src,title:String(p.title||'Казань').slice(0,80),at:Number.isFinite(+p.at)?Math.round(+p.at):0});
  }
  return out;
}
function acctErrandPack(raw){
  let e=raw;
  if(e==null)return null;
  if(typeof e==='string'){try{e=JSON.parse(e);}catch(err){return null;}}
  if(!e||typeof e!=='object'||Array.isArray(e))return null;
  let s;try{s=JSON.stringify({active:e.active||null,done:e.done&&typeof e.done==='object'&&!Array.isArray(e.done)?e.done:{},day:e.day|0,count:e.count|0});}catch(err){return null;}
  if(!s||s.length>8000)return null;
  return JSON.parse(s);
}
// снимок для сервера; wallet — изменения денег операциями (wallet.js), проводятся только вместе с этим сохранением
// Быстрый ответ Telegram может опередить spawnAll/loadState. До восстановления карты
// стартовые 20 000 не являются ни сохранением, ни расходом по отношению к балансу сервера.
function acctSnapshot(){if(window.zkNoSave||typeof gameStarted!=='undefined'&&!gameStarted)return null;const wo=typeof walletOut==='function'?walletOut():undefined;try{saveState();}catch(e){}let state=null,profile=null,city=null;try{state=JSON.parse(localStorage.getItem('zk.state')||'null');const prog=JSON.parse(localStorage.getItem('zk.prog')||'null');if(state&&prog)state=Object.assign({},state,{prog});profile=JSON.parse(localStorage.getItem('zk.profile')||'null');city=JSON.parse(localStorage.getItem('zk.citylife')||'null');}catch(e){}if(state)delete state.wal;if(state){try{const rawP=localStorage.getItem('zk.photos');if(rawP!=null){const photos=acctPhotoList(rawP);if(photos&&photos.length)state.photos=photos;}}catch(e){}try{const rawE=localStorage.getItem('zk.errand');if(rawE!=null){const errand=acctErrandPack(rawE);if(errand)state.errand=errand;}}catch(e){}}if(profile&&profile.photo&&profile.photo.length>9000)profile=Object.assign({},profile,{photo:null});return {state,profile,city,wallet:wo?{who:wo.who,ops:wo.ops}:undefined,wsnap:wo?wo.snap:undefined};}
// одно сохранение за раз: второе с той же base, пока первое в пути, сервер счёл бы чужим (конфликт)
function ownsMapPortrait(){return !!(acct&&Net.portraitToken===acct.token&&Net.portraitOwned);}
async function acctSave(buyPortrait){if(!acct||window.zkNoSave||Net.saving)return;if(!Net.syncReady){if(Net.acct&&!(typeof TG!=='undefined'&&TG.on))acctSyncOnBoot();return;}const snap=acctSnapshot();if(!snap||!snap.state)return;
  Net.saving=true;const token=acct.token;const {wsnap,...body}=snap;
  if(buyPortrait===true&&body.wallet)body.wallet.buyMapPortrait=true;
  try{const j=await acctCall('save',Object.assign({token,base:syncRev||undefined},body));if(acct?.token!==token)return;if(j.ok){if(j.updated)setRev(j.updated);rememberRef(j);acctBonus(j);if(typeof walletAfter==='function')walletAfter(j.wallet,wsnap);
      window.payBalanceSync?.();
      Net.portraitToken=typeof j.wallet?.portraitOwned==='boolean'?token:null;Net.portraitOwned=j.wallet?.portraitOwned===true;
      if(typeof updatePortraitControls==='function')updatePortraitControls();
      return j.wallet;}
    if(j.err==='conflict'){if(typeof walletDrop==='function')walletDrop();acctConflict();return;}   // на сервере новее: игра открыта на другом устройстве (или там «Начать заново»)
    if(j.err==='too_big'&&!Net.bigTold){Net.bigTold=true;setHint('Сохранение слишком большое — на сервер не уходит. Напишите нам');}
    if(j.err==='auth'){acct=null;try{localStorage.removeItem('zk.acct');}catch(e){}renderAcct();}}catch(e){}finally{Net.saving=false;}}
let pinAttempt=0;
async function acctLogin(name,pin){const attempt=++pinAttempt;
  const j=await acctCall('login',{name,pin,ref:pendingRef()}).catch(()=>({err:'net'}));
  if(attempt!==pinAttempt||acct)return;
  const E={name:'Имя — от 2 букв',pin:'PIN — от 4 до 8 цифр',wrong_pin:'Неверный PIN для этого имени',locked:'Слишком много попыток. Подождите 15 минут',rate_limited:'Слишком часто. Попробуйте через минуту',net:'Нет связи с сервером'};
  if(j.err){
    $('#acctMsg').textContent=E[j.err]||'Не получилось';
    if(j.err==='wrong_pin'||j.err==='pin')$('#acctPin').focus();
    else if(j.err==='name')$('#acctName').focus();
    return;
  }
  if(!j.created&&j.state&&localHasGame()&&!confirm('У этого игрока на сервере уже есть игра — загрузить её? Прогресс этого браузера заменится.')){$('#acctMsg').textContent='Вход отменён: остаётся игра этого браузера';return;}
  acct={token:j.token,name:j.name,ref:j.ref};try{localStorage.setItem('zk.acct',JSON.stringify(acct));}catch(e){}
  if(j.created)clearPendingRef();if(!j.created&&j.state){stashBonus(j);acctRestore(j,true);return;}
  acctBonus(j);
  setRev(j.updated||0);Net.syncReady=true;pinMode=false;await acctSave();$('#acctMsg').textContent=j.created?'Аккаунт создан. Прогресс сохраняется на сервере':'Вошли. Прогресс сохраняется на сервере';renderAcct();}
let loginSource='',pinMode=false;
function openAccount(source='hud',pin=false){
  if(!Net.acct)return;
  loginSource=source;pinMode=pin;
  if(source==='menu')$('#menuModal').hidden=true;
  if(source==='profile')$('#profileModal').hidden=true;
  if(pin)tgwClear();
  $('#acctMsg').textContent='';$('#acctPin').value='';
  $('#loginModal').hidden=false;player.busy=true;renderAcct();
  if(TGW.poll&&!acct)tgwWait();
  if(!$('#acctForm').hidden)$('#acctName').focus();
}
function closeAccount(done=false){
  pinAttempt++;
  const source=loginSource;
  loginSource='';pinMode=false;
  $('#loginModal').hidden=true;$('#acctPin').value='';
  if(source==='menu')$('#menuModal').hidden=false;
  if(source==='profile')$('#profileModal').hidden=false;
  player.busy=!!document.querySelector('.modal:not([hidden])');
  if(source==='shop')window.payResume?.();
  else if(done&&source==='hud'&&acct)setHint('Вы вошли · '+acct.name);
}
function renderAcct(){
  window.paySync?.();
  if(typeof updatePortraitControls==='function')updatePortraitControls();
  const hud=$('#acctHud'),menu=$('#menuLogin'),box=$('#acctBox');
  const mini=!!window.zkTg?.on;
  if(hud)hud.hidden=!!acct||!Net.acct||mini;
  if(menu){
    menu.hidden=!Net.acct;
    menu.textContent=acct?'Аккаунт · '+acct.name:mini?'Мой аккаунт':'Войти в игру';
  }
  if(!box)return;
  box.hidden=!Net.acct;if(!Net.acct)return;
  const tg=!!acct?.tg,canTg=!!Net.tg&&!mini&&!acct;
  const linking=tg&&pinMode,form=linking||!acct&&!mini&&(pinMode||!canTg);
  $('#loginTitle').textContent=linking?'Привязать игрока':acct?'Мой аккаунт':form?'Вход по PIN':'Вход в игру';
  $('#loginClose').textContent=loginSource==='menu'?'В меню':loginSource==='shop'?'К пополнению':'Вернуться в игру';
  $('#acctTgRow').hidden=!canTg||form;
  $('#acctOut').hidden=!acct||form;
  $('#acctOutBtn').hidden=mini||!acct||form;
  $('#acctWho').textContent=acct?acct.name+(tg?' · Telegram':''):'';
  $('#acctForm').hidden=!form;
  $('#acctPinSwitch').hidden=!tg&&!canTg;
  $('#acctPinSwitch').textContent=form?tg?'Вернуться':'Войти через Telegram':tg?'Привязать игрока с PIN':'Войти по имени и PIN';
  $('#acctPinSwitch').setAttribute('aria-expanded',String(form));
  $('#acctPinHelp').textContent=linking?'После привязки Telegram будет открывать игрока с этим именем.':'Если имя свободно, игра создаст новый аккаунт.';
  $('#acctGo').textContent=linking?'Привязать':'Войти';
  if(mini&&!acct&&!$('#acctMsg').textContent)$('#acctMsg').textContent='Проверяем вход в Telegram…';
  const pr=$('#pTgRow');
  if(pr){
    const editing=typeof loadProfile==='function'&&!!loadProfile();
    pr.hidden=!canTg||editing;
    $('#profileTitle').textContent=editing?'Персонаж':acct?'Ваш персонаж':'Живая Казань';
    const intro=$('#profileIntro');if(intro)intro.hidden=editing;
    $('#startBtn').textContent=editing?'Сохранить':pr.hidden?'Выйти в город':'Играть гостем';
    $('#startBtn').classList.toggle('guestAction',!pr.hidden);
    $('#profileHello').hidden=!acct||editing;
    if(acct&&!editing){
      $('#profileHello').textContent='Вы вошли · '+acct.name;
      if(!$('#pName').value)$('#pName').value=(tg?acct.name.split(/\s+/)[0]:acct.name).slice(0,24);
    }
  }
  if(acct&&!$('#loginModal').hidden&&['shop','profile','hud'].includes(loginSource))closeAccount(true);
}
$('#acctForm')?.addEventListener('submit',async e=>{
  e.preventDefault();const go=$('#acctGo');if(go.disabled)return;
  const name=$('#acctName').value.trim(),pin=$('#acctPin').value;
  go.disabled=true;$('#acctMsg').textContent='Проверяем…';
  try{
    if(window.zkTg?.on&&!await window.zkTg.ensureSession())return;
    if(acct?.tg){await tgLink(name,pin);if(acct?.name===name){pinMode=false;renderAcct();}}
    else await acctLogin(name,pin);
  }finally{go.disabled=false;$('#acctPin').value='';}
});
$('#acctPinSwitch')?.addEventListener('click',()=>{
  pinAttempt++;tgwClear();$('#acctMsg').textContent='';$('#acctPin').value='';pinMode=!pinMode;renderAcct();
  if(!pinMode&&!acct){acctTgStart();return;}
  (pinMode?$('#acctName'):$('#acctPinSwitch')).focus();
});
$('#acctOutBtn')?.addEventListener('click',async()=>{
  await acctSave();acct=null;Net.syncReady=false;tgwClear();pinMode=false;
  try{localStorage.removeItem('zk.acct');}catch(e){}
  $('#acctMsg').textContent='Вы вышли. Прогресс сохранён.';renderAcct();
});
$('#acctHud')?.addEventListener('click',e=>{e.stopPropagation();openAccount();});
$('#menuLogin')?.addEventListener('click',()=>openAccount('menu'));
$('#pPinBtn')?.addEventListener('click',()=>openAccount('profile',true));
$('#loginClose')?.addEventListener('click',()=>{if(!acct)tgwClear();closeAccount();});
$('#startBtn')?.addEventListener('click',()=>{if(!acct)tgwClear();});
setInterval(acctSave,30000);
window.addEventListener('pagehide',()=>{if(!acct||!navigator.sendBeacon||window.zkNoSave||!Net.syncReady)return;const snap=acctSnapshot();if(!snap||!snap.state)return;try{navigator.sendBeacon('api.php',new Blob([JSON.stringify(Object.assign({a:'save',token:acct.token,base:syncRev||undefined},snap))],{type:'application/json'}));}catch(e){}});
// ---------- вход на сайте через Телеграм: тот же аккаунт и прогресс, что в мини-приложении ----------
// сервер даёт ссылку на бота с одноразовым кодом; игрок жмёт в боте «Да, войти»; сайт ждёт по своему секрету (до 5 минут)
const TGW={poll:null,timer:null,until:0,link:'',starting:false,checking:false};
const tgwStorage='zk.tgWebPending';
function tgwClear(){
  clearTimeout(TGW.timer);TGW.poll=null;TGW.until=0;TGW.link='';TGW.starting=false;
  if($('#pAuthNote'))$('#pAuthNote').textContent='';
  try{sessionStorage.removeItem(tgwStorage);}catch(e){}
  document.querySelectorAll('[data-tgw-link]').forEach(a=>a.remove());
}
function tgwValid(p){return p&&typeof p.poll==='string'&&/^[\w-]{12,64}$/.test(p.poll)&&
  typeof p.link==='string'&&/^https:\/\/t\.me\/[A-Za-z0-9_]+\?start=login_[A-Za-z0-9_-]{8,40}$/.test(p.link)&&
  Number.isFinite(p.until)&&p.until>Date.now()&&p.until<=Date.now()+300000;}
function tgwMsg(t){
  const m=$('#acctMsg');if(m)m.textContent=t;
  const shop=$('#shopModal'),after=$('#shopAfter');if(shop&&!shop.hidden&&after&&!acct){after.hidden=false;after.textContent=t;}
  const note=$('#pAuthNote');if(note)note.textContent=acct?'':t;
}
function tgwShowLink(){
  for(const id of ['#acctMsg','#pAuthNote','#shopAfter']){
    const host=$(id);if(!host||host.querySelector('[data-tgw-link]'))continue;
    const a=document.createElement('a');a.dataset.tgwLink='';a.className='btn tgAction';a.href=TGW.link;
    a.target='_blank';a.rel='noopener noreferrer';a.textContent='Открыть Telegram';
    host.append(a);if(id==='#shopAfter')host.hidden=false;
  }
}
function tgwWait(){tgwMsg('В боте нажмите «Запустить» → «Да, войти». Затем вернитесь в эту вкладку.');tgwShowLink();}
function tgwOpen(tab){
  try{
    if(tab&&!tab.closed)tab.location.replace(TGW.link);
    else window.open(TGW.link,'_blank','noopener,noreferrer');
  }catch(e){try{tab?.close();}catch{}}
  tgwWait();
}
async function acctTgStart(){
  if(window.zkTg?.on)return window.zkTg.ensureSession();
  if(acct||TGW.starting)return;
  if(TGW.poll&&Date.now()<TGW.until){tgwOpen();return;}
  // Окно создаём в самом нажатии, пока iOS ещё разрешает переход в приложение.
  let tab=null;
  try{
    tab=window.open('about:blank','_blank');
    if(tab){tab.opener=null;tab.document.title='Живая Казань';tab.document.body.textContent='Открываем Telegram…';}
  }catch{}
  const attempt=Symbol();TGW.starting=attempt;
  tgwMsg('Открываем Telegram…');
  let j;try{j=await acctCall('tgweb',{});}catch{}
  const pending={poll:j?.poll,link:j?.link,until:Date.now()+Math.min(300,j?.ttl||300)*1000};
  if(TGW.starting!==attempt||acct||!j?.ok||!tgwValid(pending)){
    try{tab?.close();}catch{}
    if(TGW.starting!==attempt)return;
    TGW.starting=false;
    if(!acct)tgwMsg(j?.err==='rate_limited'?'Подождите пару минут и повторите вход.':j?.err==='no_tg'?'Telegram временно недоступен.':'Не удалось открыть Telegram. Повторите вход.');
    return;
  }
  tgwClear();Object.assign(TGW,pending);try{sessionStorage.setItem(tgwStorage,JSON.stringify(pending));}catch(e){}
  tgwOpen(tab);TGW.timer=setTimeout(tgwPoll,2000);
}
async function tgwPoll(){
  if(!TGW.poll||TGW.checking===TGW.poll||document.hidden)return;if(acct){tgwClear();return;}
  clearTimeout(TGW.timer);
  if(Date.now()>=TGW.until){tgwClear();tgwMsg('Время на вход вышло. Повторите вход');return;}
  const poll=TGW.poll;TGW.checking=poll;let j;
  try{j=await acctCall('tgwebpoll',{poll,ref:pendingRef()});}catch(e){}finally{if(TGW.checking===poll)TGW.checking=false;}
  if(poll!==TGW.poll)return;
  if(acct){tgwClear();return;}
  if(!j||j.wait||j.err==='rate_limited'){TGW.timer=setTimeout(tgwPoll,j?.err==='rate_limited'?10000:2000);return;}
  tgwClear();if(!j.ok||!j.token){tgwMsg(j.err==='denied'?'Вход отменён в Telegram':'Ссылка устарела. Повторите вход');return;}
  // в Телеге уже есть игра — загрузится она (как при входе по имени и PIN); новый аккаунт — положим туда то, что уже есть в браузере
  if(!j.created&&j.state){
    // спрашиваем, только если в браузере уже своя игра: персонаж создан и деньги или время ушли от стартовых
    const mine=localHasGame();
    if(mine&&!confirm('В Телеге у вас уже есть игра — загрузить её? Прогресс этого браузера заменится.')){tgwMsg('Вход отменён: остаётся игра этого браузера');return;}}
  acct={token:j.token,name:j.name,tg:true,tgId:j.tgId,ref:j.ref};try{localStorage.setItem('zk.acct',JSON.stringify(acct));}catch(e){}
  if(j.created)clearPendingRef();if(!j.created&&j.state){stashBonus(j);acctRestore(j,true);return;}
  acctBonus(j);
  setRev(j.updated||0);Net.syncReady=true;renderAcct();acctSave();tgwMsg('Вход через Telegram подтверждён.');}
function tgwResume(){
  if(typeof TG!=='undefined'&&TG.on){tgwClear();return;}
  if(!TGW.poll){
    let p;try{p=JSON.parse(sessionStorage.getItem(tgwStorage));}catch(e){}
    if(!p)return;if(acct||!tgwValid(p)){tgwClear();return;}
    Object.assign(TGW,p);tgwWait();
  }
  tgwPoll();
}
window.addEventListener('pageshow',tgwResume);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)tgwResume();});
for(const id of ['#acctTgBtn','#pTgBtn'])if($(id))$(id).addEventListener('click',acctTgStart);
// загрузить прогресс с сервера и перезапустить (локальные сохранения на это время выключены)
function acctApply(j){acctRestore(j,false);}
function acctRestore(j,switchAccount){
  // Поздний ответ с тем же неоплаченным снимком не откатывает уже закрытый счёт.
  // Сохраняем весь локальный прогресс, включая профиль/город/задания, а не только деньги.
  const keepLocal=!switchAccount&&typeof journeyKeepLocal==='function'&&journeyKeepLocal(j.state);
  window.zkNoSave=true;
  try{setRev(j.updated||0);if(!keepLocal){
    if(switchAccount)for(const key of ['zk.profile','zk.prog','zk.photos','zk.errand','zk.folk'])localStorage.removeItem(key);
    if(j.state&&j.state.wal)delete j.state.wal;   // состояние кошелька — только своё (wallet.js); загруженная игра начинает с баланса сервера
    const state=j.state&&typeof j.state==='object'?Object.assign({},j.state):j.state;
    if(state&&Object.prototype.hasOwnProperty.call(j.state,'photos')){const photos=acctPhotoList(j.state.photos);if(photos)localStorage.setItem('zk.photos',JSON.stringify(photos));delete state.photos;}
    if(state&&Object.prototype.hasOwnProperty.call(j.state,'errand')){const errand=acctErrandPack(j.state.errand);if(errand)localStorage.setItem('zk.errand',JSON.stringify(errand));delete state.errand;}
    localStorage.setItem('zk.state',JSON.stringify(state));
    if(j.state&&j.state.prog)localStorage.setItem('zk.prog',JSON.stringify(j.state.prog));
    if(j.profile)localStorage.setItem('zk.profile',JSON.stringify(j.profile));
    if(switchAccount&&j.profile?.name&&j.state&&!window.zkTg?.on)localStorage.setItem('zk.howto','1');
    if(j.city)localStorage.setItem('zk.citylife',JSON.stringify(j.city));else localStorage.removeItem('zk.citylife');
  }}catch(e){}
  const m=$('#acctMsg');if(m)m.textContent=keepLocal?'Поездка уже оплачена — продолжаем сохранённую игру…':'Прогресс загружен с сервера — перезапускаем…';location.reload();
}
// при запуске: если на сервере сохранение новее (играли с другого устройства) — взять его
async function acctSyncOnBoot(){if(!acct||Net.syncing||Net.syncReady||(typeof TG!=='undefined'&&TG.on))return;
  const token=acct.token;
  Net.syncing=true;try{const j=await acctCall('load',{token});if(acct?.token!==token||(typeof TG!=='undefined'&&TG.on))return;
  if(j.err==='auth'){acct=null;localStorage.removeItem('zk.acct');renderAcct();return;}
  if(j.ok){rememberRef(j);stashBonus(j);if(!acctBootSync(j)){showStashedBonus();renderAcct();}}}catch(e){}finally{Net.syncing=false;}}
// Игра открыта на другом устройстве и оно сохранилось позже: здесь пауза и ни одного сохранения, пока игрок не выберет «Играть здесь»
// (тогда берём свежую копию с сервера). Побеждает устройство, открытое последним, — без перезагрузок туда-сюда каждые 30 секунд.
function acctConflict(){Net.syncReady=false;const m=$('#otherDevModal');if(!m)return;if(!m.hidden)return;m.hidden=false;player.busy=true;}
function acctConflictClear(){const m=$('#otherDevModal');if(m)m.hidden=true;if(typeof player!=='undefined')player.busy=false;document.body.classList.remove('ui-dialog-open');const hud=$('#hud');if(hud)hud.inert=false;}
if($('#otherDevGo'))$('#otherDevGo').addEventListener('click',async()=>{$('#otherDevGo').disabled=true;try{const j=await acctCall('load',{token:acct.token});if(j.ok){acctConflictClear();acctApply(j);return;}}catch(e){}$('#otherDevGo').disabled=false;setHint('Нет связи с сервером — попробуйте ещё раз');});
// своя игра в браузере: персонаж создан и деньги или время ушли от стартовых
function localHasGame(){let local=null;try{local=JSON.parse(localStorage.getItem('zk.state')||'null');}catch(e){}return !!localStorage.getItem('zk.profile')&&!!local&&(local.money!==20000||(local.minutes||0)>10*60);}

async function netInit(){
  if(window.claude&&window.claude.use){
    window.claude.use('sample').then(s=>{if(s)sampleFn=s;}).catch(()=>{});
    const r=await window.claude.use('room').catch(()=>null);
    if(r){roomNs=r;Net.mode='room';r.onPeers(()=>{const list=roomPeers();Net.peers=list;syncPeers(list);readRoomMsgs(list);setNetStatus(true);},()=>{roomNs=null;Net.mode='off';peerRender.clear();setNetStatus(false);});pushPresence();setNetStatus(true);return;}}
  if(location.protocol.startsWith('http')&&!/claude\.ai|claudeusercontent/.test(location.hostname)){
    try{const t0=Date.now();const r=await fetch('api.php?a=ping',{cache:'no-store'});if(r.ok){const j=await r.json();if(j&&j.ok){if(j.now>1e12){const off=j.now-(t0+Date.now())/2;if(Math.abs(off)>2000)clockOff=off;}   // часы игры у всех по серверу, даже если на телефоне время сбито
      Net.llm=!!j.llm;Net.acct=!!j.acct;Net.tg=!!j.tg;Net.wallet=!!j.wallet;Net.territories=!!j.territories;Net.yardStory=!!j.yardStory;Net.yardReunion=!!j.yardReunion;Net.courtGame=!!j.courtGame;Net.roles=!!j.roles;Net.taxi=!!j.taxi;Net.contacts=!!j.contacts;Net.peerPhotos=!!j.peerPhotos;Net.socialTables=!!j.socialTables;Net.pay=!!j.pay;renderAcct();if(Net.acct)acctSyncOnBoot();if(j.llm)sampleFn=makeHttpSample();if(j.ws&&'WebSocket' in window){Net.mode='ws';wsConnect();}else{Net.mode='http';setNetStatus(true);httpLoop();}return;}}}catch(e){}}
  Net.mode='off';setNetStatus(false);}
