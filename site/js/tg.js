// ===== Мини-приложение Телеги: та же игра, вход по аккаунту Телеги, прогресс на сервере =====
// Открыто из Телеги → в адресе есть tgWebAppData. Тогда грузим telegram-web-app.js, разворачиваем на весь экран,
// входим через initData (сервер проверяет подпись токеном бота), продолжаем с того же места на любом телефоне.
// Вне Телеги этот файл ничего не делает.
const TG={on:false,W:null,startParam:'',user:null,state:'off',ensureSession:tgEnsureSession};
const TG_BOT='zhivaya_kazan_bot',TG_APP='game';   // @бот и короткое имя мини-приложения (BotFather /newapp)
let tgRawLaunch='',tgPrevious=null,tgVerifiedToken=null,tgAttempt=null,tgSdkReady;
(function(){
  const hash=new URLSearchParams(location.hash.slice(1)),query=new URLSearchParams(location.search);
  tgRawLaunch=hash.get('tgWebAppData')||query.get('tgWebAppData')||'';
  const sdk=window.Telegram?.WebApp;
  const marker=k=>k==='tgWebAppData'||k==='tgWebAppPlatform'||k==='tgWebAppVersion';
  let reload=false;
  try{reload=performance.getEntriesByType('navigation')[0]?.type==='reload'&&sessionStorage.getItem('zk.tgMini')==='1';}catch(e){}
  if(!sdk?.initData&&![...hash.keys(),...query.keys()].some(marker)&&!reload){try{sessionStorage.removeItem('zk.tgMini');}catch(e){}return;}
  TG.on=true;TG.state='loading';window.zkTg=TG;document.documentElement.classList.add('tg');
  // Пока сервер выбирает игрока этого запуска, старый ключ устройства нельзя подставлять в покупки/сохранения.
  tgPrevious=acct;acct=null;Net.syncReady=false;
  try{sessionStorage.setItem('zk.tgMini','1');}catch(e){}
  if(sdk){tgBoot();}else{
    tgSdkReady=new Promise(resolve=>{
      const sc=document.createElement('script');sc.src='https://telegram.org/js/telegram-web-app.js';
      const timer=setTimeout(resolve,5000);
      sc.onload=()=>{clearTimeout(timer);tgBoot();resolve();if(TG.state==='nodata')tgEnsureSession();};
      sc.onerror=()=>{clearTimeout(timer);resolve();};document.head.append(sc);
    });
  }
  tgEnsureSession();
})();
function tgBoot(){const W=window.Telegram?.WebApp;if(!W||W===TG.W)return;TG.W=W;
  try{W.ready();W.expand();}catch(e){}
  try{if(W.disableVerticalSwipes)W.disableVerticalSwipes();}catch(e){}         // свайп вниз не закрывает игру, когда тянешь карту
  try{W.setHeaderColor('#10161A');W.setBackgroundColor('#10161A');}catch(e){}
  const u=W.initDataUnsafe||{};if(TG.state!=='ok'){TG.user=u.user||null;TG.startParam=u.start_param||'';}
  try{W.BackButton.onClick(tgBack);}catch(e){}setInterval(()=>{tgBackSync();tgSwapHowto();},400);
  const ib=document.getElementById('inviteBtn');if(ib&&TG.user)ib.hidden=false;
  // имя из Телеги подставляем в анкету персонажа, если игрок ещё не создан
  const pn=document.getElementById('pName');if(pn&&!pn.value)pn.value=tgDefaultName();
  // свернули мини-приложение — сразу сохраняем на сервер
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&typeof acctSave==='function')acctSave();});
}
// «Назад» Телеги закрывает открытое окно (как Esc)
function tgOpenThing(){const today=document.getElementById('zkTodayPanel');return !!(today&&!today.hidden)||[...document.querySelectorAll('.modal')].some(m=>!m.hidden)||(document.body.classList.contains('chat-open'))||(typeof scene!=='undefined'&&scene==='interior');}
function tgBackSync(){const W=TG.W;if(!W||!W.BackButton)return;const need=tgOpenThing();if(need&&!W.BackButton.isVisible)W.BackButton.show();else if(!need&&W.BackButton.isVisible)W.BackButton.hide();}
function tgBack(){if(typeof window.uiCloseDialog==='function'&&window.uiCloseDialog())return;const ti=document.getElementById('tgIntro');if(ti&&!ti.hidden){tgIntroClose();return;}if([...document.querySelectorAll('.modal')].some(m=>!m.hidden)||document.body.classList.contains('chat-open')){window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}));if(document.body.classList.contains('chat-open')&&typeof closeChatPanel==='function')closeChatPanel();return;}
  if(typeof scene!=='undefined'&&scene==='interior'&&typeof exitInterior==='function'&&!(typeof METRO!=='undefined'&&METRO.ride&&METRO.ride.phase==='go'))exitInterior();}
function tgDefaultName(){const u=TG.user;return u?[u.first_name,u.last_name].filter(Boolean).join(' ').slice(0,24):'';}
function tgMsg(t){const m=document.getElementById('acctMsg');if(m)m.textContent=t;}
function tgEnsureSession(){
  if(TG.state==='ok'&&acct?.token===tgVerifiedToken)return Promise.resolve(!window.zkNoSave);
  if(!tgAttempt)tgAttempt=tgLogin().catch(()=>{TG.state='net';tgMsg('Нет связи с сервером игры. Проверьте соединение и попробуйте ещё раз.');return false;}).finally(()=>{tgAttempt=null;});
  return tgAttempt;
}
async function tgLaunchDigest(raw){
  try{const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(raw));
    return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');}catch(e){return '';}
}
async function tgLogin(){
  if(document.readyState==='loading')await new Promise(resolve=>document.addEventListener('DOMContentLoaded',resolve,{once:true}));
  if(!TG.W?.initData&&!tgRawLaunch)await tgSdkReady;
  const raw=tgRawLaunch||TG.W?.initData;
  if(!raw){TG.state='nodata';tgMsg('Данные входа не пришли. Откройте игру кнопкой в Телеграме.');return false;}
  TG.state='login';
  const digest=await tgLaunchDigest(raw),old=tgPrevious;
  // Тот же подписанный запуск после reload: перепроверяем ключ на сервере. Новые данные всегда проверяет tglogin.
  let j=null;
  if(digest&&old?.tg&&old.token&&old.tgLaunch===digest){
    j=await acctCall('load',{token:old.token});if(j.ok&&j.tg)j.token=old.token;else j=null;
  }
  if(!j)j=await acctCall('tglogin',{initData:raw,ref:pendingRef()});
  if(!j?.ok||!j.token){TG.state=j?.err==='no_tg'?'no_tg':'err';tgMsg(TG.state==='no_tg'?'Вход через Телеграм ещё не настроен на сервере':'Не получилось подтвердить вход. Откройте игру ещё раз из Телеграма.');return false;}
  const signed=new URLSearchParams(raw);let user=null;try{user=JSON.parse(signed.get('user'));}catch(e){}
  TG.user=user;TG.startParam=signed.get('start_param')||'';const uid=user?.id!=null?String(user.id):null;
  const same=!!(old?.tg&&uid&&String(old.tgId)===uid),switchAccount=!same&&(!!old||!!j.state);
  const next={token:j.token,name:j.name,tg:true,tgId:uid,ref:j.ref,tgLaunch:digest};
  try{localStorage.setItem('zk.acct',JSON.stringify(next));}catch(e){
    if(switchAccount){TG.state='storage';tgMsg('Для загрузки вашего игрока разрешите хранение данных игры на этом устройстве.');return false;}
  }
  acct=next;tgPrevious=acct;tgVerifiedToken=acct.token;
  if(j.created)clearPendingRef();
  TG.state='ok';tgAfter(j,switchAccount);
  return !window.zkNoSave;
}
function tgAfter(j,switchAccount){if(typeof acctBonus==='function')acctBonus(j);
  // приглашения: запомним до перезагрузки, покажем после
  try{const q=JSON.parse(localStorage.getItem('zk.invq')||'[]');if(j.invitedBy)q.push(['invited',j.invitedBy]);for(const v of (j.invites||[]))q.push(['inviter',v.name]);localStorage.setItem('zk.invq',JSON.stringify(q.slice(-10)));}catch(e){}
  if(switchAccount){acctRestore(j,true);return;}
  if(acctBootSync(j))return;   // на сервере новее (другое устройство) — загрузим и перезапустим; иначе своя игра и сразу на сервер (net.js)
  renderAcct();
  tgMsg(j.created?'Вы вошли через Телеграм. Прогресс сохраняется на сервере':'Вошли через Телеграм. Прогресс на сервере');
  setTimeout(tgInvites,4000);}
// показать приглашения: у второго программиста — window.cityOnInvite(kind,name) в people.js; без неё — короткая запись и чуть настроения
function tgInvites(){let q=[];try{q=JSON.parse(localStorage.getItem('zk.invq')||'[]');localStorage.removeItem('zk.invq');}catch(e){}
  for(const [kind,name] of q){if(typeof window.cityOnInvite==='function'){try{window.cityOnInvite(kind,name);continue;}catch(e){}}
    if(typeof addEvent!=='function')continue;if(kind==='invited')addEvent(`👋 Вас позвал в город ${name}. Найдите друг друга — вдвоём веселее`,'say');else addEvent(`👋 По вашей ссылке в город пришёл ${name}`,'say');
    if(typeof player!=='undefined')player.mood=Math.min(100,(player.mood||0)+5);}}
// «Позвать друга»: ссылка на мини-приложение с меткой ref_<мой id>
function tgInvite(){const W=TG.W;if(!W||!TG.user)return;const link=`https://t.me/${TG_BOT}/${TG_APP}?startapp=ref_${TG.user.id}`;
  const url=`https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent('Заходи в «Живую Казань» — живой центр Казани прямо в Телеге. Встретимся на Баумана!')}`;
  try{W.openTelegramLink(url);}catch(e){window.open(url,'_blank');}}
// три коротких экрана при первом запуске в Телеге (вместо подсказок для клавиатуры)
const TG_INTRO=[['🚶','Ходить','Джойстик слева внизу — идти. Нажмите на карту — персонаж дойдёт сам. Двумя пальцами — приблизить.'],
  ['🟢','Кнопка внизу','Подойдите к кафе, человеку, метро «М» или самокату — внизу справа появится жёлтая кнопка с действием. Нажмите её.'],
  ['🏙','Город живёт сам','Утром пробки, ночью такси. 💼 — работа и жильё, «Сегодня» — что в городе, ☰ — всё остальное. Прогресс хранится в вашем Телеграме.']];
let tgIntroI=0;
function tgIntroShow(){tgIntroI=0;tgIntroDraw();document.getElementById('tgIntro').hidden=false;if(typeof player!=='undefined')player.busy=true;}
function tgIntroDraw(){const [ic,t,x]=TG_INTRO[tgIntroI];document.getElementById('tgIntroIc').textContent=ic;document.getElementById('tgIntroT').textContent=t;document.getElementById('tgIntroX').textContent=x;
  document.getElementById('tgIntroDots').textContent=TG_INTRO.map((_,i)=>i===tgIntroI?'●':'○').join('');document.getElementById('tgIntroNext').textContent=tgIntroI<TG_INTRO.length-1?'Дальше':'Играть';}
function tgIntroClose(){document.getElementById('tgIntro').hidden=true;if(typeof player!=='undefined')player.busy=false;try{localStorage.setItem('zk.tgintro','1');}catch(e){}}
(function(){const n=document.getElementById('tgIntroNext'),k=document.getElementById('tgIntroSkip');if(!n)return;
  n.addEventListener('click',()=>{if(tgIntroI<TG_INTRO.length-1){tgIntroI++;tgIntroDraw();}else tgIntroClose();});k.addEventListener('click',tgIntroClose);})();
// подсказки для клавиатуры в Телеге подменяем своими
function tgSwapHowto(){if(!TG.on)return;const h=document.getElementById('howtoModal');if(!h||h.hidden)return;let seen=false;try{seen=!!localStorage.getItem('zk.tgintro');}catch(e){}
  const c=document.getElementById('howtoClose');if(c)c.click();else h.hidden=true;if(!seen)tgIntroShow();}
// «у меня уже есть игрок на сайте»: имя + PIN — дальше Телега открывает его
async function tgLink(name,pin){if(!acct||!acct.tg)return;const token=acct.token;const j=await acctCall('tglink',{token,name,pin}).catch(()=>({err:'net'}));
  if(acct?.token!==token)return;
  const E={name:'Имя — от 2 букв',pin:'PIN — от 4 до 8 цифр',wrong_pin:'Неверный PIN',no_account:'Такого игрока на сайте нет',locked:'Слишком много попыток. Подождите 15 минут',rate_limited:'Слишком часто. Попробуйте через минуту',auth:'Сначала войдите через Телеграм',net:'Нет связи с сервером'};
  if(j.err){tgMsg(E[j.err]||'Не получилось');return;}
  acct={token:j.token,name:j.name,tg:true,tgId:acct.tgId,tgLaunch:acct.tgLaunch,ref:j.ref};
  if(TG.on){tgPrevious=acct;tgVerifiedToken=acct.token;}try{localStorage.setItem('zk.acct',JSON.stringify(acct));}catch(e){}
  if(j.state){acctRestore(j,true);return;}tgMsg('Привязали. Теперь Телеграм открывает игрока «'+j.name+'»');renderAcct();}
// в Телеграме «Правила и конфиденциальность» и бот — через сам Телеграм: из мини-приложения обычная ссылка может не открыться
document.addEventListener('click',e=>{if(!TG.on||!TG.W)return;const a=e.target&&e.target.closest&&e.target.closest('.legal a');if(!a)return;e.preventDefault();
  try{if(/^https:\/\/t\.me\//.test(a.href)&&TG.W.openTelegramLink)TG.W.openTelegramLink(a.href);else if(TG.W.openLink)TG.W.openLink(a.href);else location.href=a.href;}catch(err){location.href=a.href;}});
