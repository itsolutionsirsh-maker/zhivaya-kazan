// ===== Настоящая Казань: погода и оповещения МЧС с сервера (server/node/realworld.js) =====
// Погода у всех одна, настоящая (MET Norway, подпись обязательна). Пока сервера нет или данные старые — своя случайная, как раньше.
// Тревога — текст ГУ МЧС России по РТ слово в слово, с источником и временем. Игра ничего не придумывает и оповещение не заменяет:
// плашка сверху, жители уходят с улиц, машин меньше. Реплики людей — из realworld-lines.js данных города (cityRealLines), если есть.
const RW={snap:null,t:0,min:false,key:'',endKey:'',sayT:0,credited:false};
const RW_TITLE={drone:'Беспилотная опасность',missile:'Ракетная опасность'};
function rwT(t){return t==null?'':(t>0?'+':t<0?'−':'')+Math.abs(t)+'°';}
function rwTime(at){const d=new Date(at+3*3600e3);return String(d.getUTCHours()).padStart(2,'0')+':'+String(d.getUTCMinutes()).padStart(2,'0');}   // по Москве
function rwAlertOn(){const s=RW.snap;return !!(s&&s.alerts&&s.alerts.length);}
function rwLines(path){let o=window.cityRealLines;for(const k of path){if(!o)return null;o=o[k];}return Array.isArray(o)&&o.length?o:(typeof o==='string'&&o?[o]:null);}
// погода для реплик и ленты: гололёд, мороз, жара, ветер — от настоящей температуры и ветра
function rwWeatherKey(){if(!weather.real)return null;const t=weather.t;
  if(weather.ice)return 'ice';if(weather.kind==='snow')return 'snow';if(weather.kind==='fog')return 'fog';if(t!=null&&t<=-15)return 'frost';
  if(t!=null&&t>=28)return 'heat';if(weather.kind==='rain')return 'rain';if((weather.wind||0)>=10)return 'wind';
  if(weather.kind==='clear'&&!(typeof isNight==='function'&&isNight()))return 'clear';return null;}
const RW_FEED={rain:'Пошёл дождь{t}',snow:'Пошёл снег{t}',ice:'На улицах гололёд{t} — осторожнее',frost:'Мороз{t}',heat:'Жара{t}',fog:'Город в тумане{t}',clear:'Распогодилось{t}',cloudy:'Небо затянуло{t}'};
function rwWeather(w){
  if(!w){if(weather.real){weather.real=false;weather.t=null;weather.ice=false;weather.wind=null;weather.ttl=rnd(120,300);}return;}
  const first=!weather.real,was=weather.kind,wasKey=rwWeatherKey();
  weather.real=true;weather.t=w.t;weather.ice=!!w.ice;weather.wind=w.wind;weather.thunder=!!w.thunder;weather.kind=w.kind;weather.at=w.at;
  const key=rwWeatherKey();if(first){RW.firstPending=true;rwFirst();return;}
  if(was===w.kind&&wasKey===key)return;
  const k=key&&RW_FEED[key]?key:w.kind;const own=rwLines(['feed',k]);
  const text=(own?pick(own):(RW_FEED[k]||'')).replace('{t}',w.t!=null?(own?rwT(w.t):', '+rwT(w.t)):'');
  if(text)addEvent(text);}
// «погода сейчас» — когда игрок уже в городе, а не под анкетой
function rwFirst(){const pm=$('#profileModal');if(!RW.firstPending||!weather.real||scene!=='city'||(pm&&!pm.hidden))return;RW.firstPending=false;addEvent('Погода в Казани сейчас: '+weatherLabel().replace(/^\S+\s/,''));}
function rwSay(path){const L=rwLines(path);if(!L)return;let best=null,bd=30;
  for(const w of walkers){if(w.bus||w.inside||w.state==='hurt'||w.sitBy||w===chatNpc)continue;const d=dist(w.x,w.y,player.x,player.y);if(d<bd){bd=d;best=w;}}
  if(best)say(best,pick(L),6);}
function rwSourceOld(){return !RW.snap?.checkedAt||rwAge(RW.snap.checkedAt)>10*60e3;}
function rwAlerts(j){const list=j.alerts||[];const key=list.map(a=>a.kind+':'+a.at).join('|');
  if(key!==RW.key){const had=!!RW.key;RW.key=key;
    if(list.length){RW.min=false;const a=list[0];addEvent(`⚠️ ${a.title}. Сообщение: ${a.src}, ${rwTime(a.at)} по Москве`,'alert');}
    else if(had&&!(j.ended||[]).length)addEvent('Срок показа истёк или сообщение снято. Это не отбой. Сверьтесь с МЧС.');}
  const end=(j.ended||[]).filter(e=>!list.some(a=>a.kind===e.kind));const ek=end.map(e=>e.kind+':'+e.at).join('|');
  if(ek&&ek!==RW.endKey){RW.endKey=ek;addEvent(`✅ ${end[0].title}: отбой. ${end[0].src}, ${rwTime(end[0].at)} по Москве`);}
  rwRender();}
function rwRender(){const bar=$('#alertBar');if(!bar)return;const list=(RW.snap&&RW.snap.alerts)||[];
  document.body.classList.toggle('rw-alert',list.length>0);if(!list.length){bar.hidden=true;return;}
  bar.hidden=false;bar.classList.toggle('min',RW.min);const a=list[0];
  const old=RW.lost||rwSourceOld();
  $('#alertTitle').textContent='⚠ '+list.map(x=>x.title).join(' · ')+(old?' · данные могли устареть':'');
  $('#alertText').textContent=list.map(x=>x.text).join('\n');
  const src=$('#alertSrc');src.replaceChildren();
  for(const x of list){
    const link=document.createElement('a');
    link.href=/^https:\/\/max\.ru\/mchs_tatarstan\/[\w-]+$/.test(x.url||'')?x.url:'https://max.ru/mchs_tatarstan';
    link.target='_blank';link.rel='noopener noreferrer';link.style.color='inherit';
    link.textContent='Открыть МЧС';
    const date=new Date(x.at+10800000);
    src.append(x.src+' · '+date.getUTCDate()+'.'+String(date.getUTCMonth()+1).padStart(2,'0')+' в '+rwTime(x.at)+' МСК · ',link,document.createElement('br'));
  }
  src.append('Игра не заменяет официальные оповещения. Сверяйтесь с МЧС.'+(old?' Данные могли устареть.':''));
  bar.classList.toggle('stale',!!old);
  $('#alertMin').textContent=RW.min?'Подробнее':'Свернуть';$('#alertMin').setAttribute('aria-expanded',String(!RW.min));}
function rwApply(j){if(!j||!j.ok||RW.snap&&j.at<RW.snap.at)return;RW.snap=j;RW.t=Date.now();RW.lost=false;
  if(rwSourceOld()&&j.alerts)j.alerts=j.alerts.filter(a=>rwAge(a.at)<RW_OLD_MS);
  rwWeather(j.weather);rwAlerts(j);
  if(j.bulletin)window.cityBrief?.apply(j.bulletin,j.at);
  if(Array.isArray(j.sev)&&typeof sevApply==='function')sevApply(j.sev);}   // опрос a=city несёт и общие события рядом (shared-layer.js)
// связь с сервером пропала (телефон без сети, сервер недоступен): сведения не должны выглядеть свежими.
// Через 10 минут без ответа — на плашке «связи нет с …»; тревога и погода старше трёх часов (как на сервере) — убираются.
// Возраст считаем по часам сервера (at в ответе) плюс сколько прошло у нас: часы телефона могут врать.
const RW_LOST_MS=10*60e3,RW_OLD_MS=3*3600e3;
function rwAge(at){const s=RW.snap;return s&&Number.isFinite(s.at)&&Number.isFinite(at)?s.at-at+(Date.now()-RW.t):0;}
function rwCheckStale(){const s=RW.snap;if(!s||!RW.t)return;const lost=Date.now()-RW.t>RW_LOST_MS;
  const old=rwSourceOld();if(lost!==!!RW.lost||old!==RW.old){RW.lost=lost;RW.old=old;rwRender();}
  if(!lost&&!old)return;
  const was=s.alerts||[],keep=was.filter(a=>rwAge(a.at)<RW_OLD_MS);
  if(keep.length!==was.length){s.alerts=keep;RW.key=keep.map(a=>a.kind+':'+a.at).join('|');rwRender();
    addEvent('Старое сообщение скрыто. Это не отбой. Проверьте официальный канал МЧС.');}
  if(lost&&s.weather&&rwAge(s.weather.at)>=RW_OLD_MS){s.weather=null;rwWeather(null);}}
async function rwPoll(){try{const r=await fetch('api.php?a=city',{cache:'no-store'});if(!r.ok)return;rwApply(await r.json());}catch(e){}}
// скорость машин: погода и пробки по модели — час пик на больших улицах, снег и гололёд сильнее (настоящих данных о пробках нет)
function roadSlow(r){let k=1;const w=weather.kind;
  if(weather.ice)k*=0.6;else if(w==='snow')k*=0.7;else if(w==='rain')k*=0.85;else if(w==='fog')k*=0.8;
  if(r&&r.c<=5&&typeof rushHour==='function'&&rushHour())k*=(w==='snow'||weather.ice)?0.5:0.65;
  return k;}
$('#alertMin')&&$('#alertMin').addEventListener('click',()=>{RW.min=!RW.min;rwRender();});
$('#alertTitle')&&$('#alertTitle').addEventListener('click',()=>{if(RW.min){RW.min=false;rwRender();}});
if(/^https?:/.test(location.protocol)){setTimeout(rwPoll,3000);setInterval(rwPoll,120000);setInterval(rwCheckStale,15000);}
// Оповещения и отбой не озвучиваем от лица вымышленных жителей.
if(typeof defWatch==='function')defWatch(dt=>{rwFirst();});
// таксист, водитель автобуса и прохожие у большой улицы — о пробке и погоде (realworld-lines.js данных города), раз в минуту-полторы;
// начало часа пик — строка в ленте (пробки по модели: rushHour и roadSlow)
RW.tT=40;RW.rush=false;
if(typeof defWatch==='function')defWatch(dt=>{RW.tT-=dt||0;if(RW.tT>0)return;RW.tT=rnd(60,100);
  const jam=typeof rushHour==='function'&&rushHour(),w=weather.kind,slick=w==='snow'||weather.ice;
  if(jam&&!RW.rush&&scene==='city'){const f=rwLines(['feed','jam']);if(f)addEvent(pick(f));}RW.rush=jam;
  if(player.vehicle&&player.vehicle.kind==='taxi'){const k=jam?'jam':slick?'snow':w==='rain'?'rain':null;const L=k&&rwLines(['taxi',k]);if(L)nearLine(player.vehicle.driver||'Таксист',pick(L),false);return;}
  if(player.bus){const k=jam?'jam':slick?'snow':null;const L=k&&rwLines(['bus',k]);if(L)nearLine('Водитель автобуса',pick(L),false);return;}
  if(scene==='city'&&jam&&!player.vehicle){const ns=nearestRoadSeg(player.x,player.y,40);if(ns&&ns.seg.r.c<=4)rwSay(['walker','jam']);}});
