// Тематические кадры заведений. Показываются при входе поверх обычной комнаты.
// Для пары мест — особые сцены (дебош).
const VIBES={
  cafe:{img:'img/video/loc-cafe.webp',clip:'img/video/loc-cafe.mp4',text:'Казанская кофейня · аромат свежего кофе и разговоры.'},
  bar:{img:'img/video/loc-bar.webp',clip:'img/video/loc-bar.mp4',text:'Вечерний бар в центре · тёплый свет и живые разговоры.'},
  restaurant:{img:'img/video/loc-tea.webp',clip:'img/video/loc-tea.mp4',text:'Татарская кухня · на столе горячий чай и эчпочмак.'},
  tea:{img:'img/video/loc-tea.webp',clip:'img/video/loc-tea.mp4',text:'Чайхана на Баумана · самовар, эчпочмак и чак-чак.'},
  gym:{img:'img/vibes/gym.jpg',clip:'img/vibes/gym-loop.mp4',text:'Железо и зеркала.'},
  library:{img:'img/vibes/library.jpg',clip:'img/vibes/library-loop.mp4',text:'Тихо. Книги и конспекты.'},
  bath:{img:'img/vibes/bath.jpg',clip:'img/vibes/bath-loop.mp4',text:'Пар, дерево, никуда не спешат.'},
  hotel:{img:'img/vibes/hotel.jpg',clip:'img/vibes/hotel-loop.mp4',text:'Лобби. Кто-то только приехал.'},
  market:{img:'img/vibes/market-hall.jpg',text:'Прилавки, специи, все что-то выбирают.'},
  pharmacy:{img:'img/vibes/pharmacy.jpg',clip:'img/vibes/pharmacy-loop.mp4',text:'Полки ровные, свет яркий.'},
  streetfood:{img:'img/vibes/market-hall.jpg',clip:'img/vibes/streetfood-loop.mp4',text:'Гриль, дым, очередь.'},
  courtyard:{img:'img/video/loc-yard.webp',clip:'img/video/loc-yard.mp4',text:'Свой двор в Казани · встреча друзей и соседей.'},
  theatre:{img:'img/vibes/hotel.jpg',clip:'img/vibes/theatre-loop.mp4',text:'Фойе. Люстры, пальто, скоро начнётся.'},
  drive:{img:'img/weather/snow-street.jpg',clip:'img/rides/night-drive.mp4',text:'Ночь. Свет фар, город за стеклом.'},
  club:{img:'img/video/loc-club.webp',clip:'img/video/loc-club.mp4',text:'Ночной клуб Казани · бас, свет, танцпол живёт.'},
  snow:{img:'img/weather/snow-street.jpg',clip:'img/weather/snow.mp4',text:'Снег. Город стал тише.'},
  kremlin:{img:'img/video/loc-kremlin.webp',clip:'img/video/loc-kremlin.mp4',text:'Казанский Кремль · флаг Татарстана над белыми стенами.'},
  kaban:{img:'img/video/loc-kaban.webp',clip:'img/video/loc-kaban.mp4',text:'Озеро Кабан · вечерние огни и поющие фонтаны.'},
  embankment:{img:'img/video/loc-embankment.webp',clip:'img/video/loc-embankment.mp4',text:'Кремлёвская набережная · закат над Казанкой.'},
  bauman:{img:'img/video/loc-bauman.webp',clip:'img/video/loc-bauman.mp4',text:'Улица Баумана · огни, музыка и сердце Казани.'},
  // Вторая волна видео
  baumanpov:{img:'img/video/loc-bauman-pov.webp',clip:'img/video/loc-bauman-pov.mp4',text:'Баумана от первого лица · витрины, музыка и прохожие.'},
  embankfriends:{img:'img/video/loc-embankment-friends.webp',clip:'img/video/loc-embankment-friends.mp4',text:'Кремлёвская набережная · встреча друзей под гирляндами.'},
  yardevening:{img:'img/video/loc-yard-evening.webp',clip:'img/video/loc-yard-evening.mp4',text:'Вечерний двор · гитара, чай и соседи под гирляндами.'},
  oldtatartea:{img:'img/video/loc-oldtatar-tea.webp',clip:'img/video/loc-oldtatar-tea.mp4',text:'Чайхана Старо-Татарской слободы · самовар, чак-чак и деревянные дома.'},
  metro:{img:'img/video/loc-metro.webp',clip:'img/video/loc-metro.mp4',text:'Казанское метро · мраморные своды и поезда.'},
  akbars:{img:'img/video/loc-akbars.webp',clip:'img/video/loc-akbars.mp4',text:'Ак Барс Арена · вечер матча, трибуны и гол!'},
  rink:{img:'img/video/loc-rink.webp',clip:'img/video/loc-rink.mp4',text:'Каток на Чёрном озере · зимний вечер и гирлянды.'},
  bloggers:{img:'img/video/loc-bloggers.webp',clip:'img/video/loc-bloggers.mp4',text:'Набережная у Кул-Шарифа · скандал блогеров собрал толпу.'}
};
const BRAWL_CHANCE=0.08; // в пабах иногда
let vibeEl=null,vibeTimer=null;
function showVibe(kind,extra){
  const v=VIBES[kind];if(!v)return;
  if(!vibeEl){vibeEl=document.createElement('div');vibeEl.id='vibeShot';vibeEl.style.cssText='position:fixed;inset:0;z-index:40;background:#000 center/cover no-repeat;display:flex;align-items:flex-end;justify-content:center;padding:40px;box-sizing:border-box;cursor:pointer;';
    vibeEl.addEventListener('click',hideVibe);document.body.appendChild(vibeEl);}
  if(v.clip){const posterAttr=v.img?` poster="${v.img}"`:'';vibeEl.style.backgroundImage=v.img?`url(${v.img})`:'none';vibeEl.innerHTML=`<video src="${v.clip}"${posterAttr} autoplay muted loop playsinline webkit-playsinline style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover"></video><div style="position:relative;background:rgba(0,0,0,.68);color:#fff;padding:12px 18px;border-radius:10px;font:15px system-ui;max-width:480px;text-align:center">${extra||v.text}<br><small style="opacity:.7">клик — дальше</small></div>`;}
  else{vibeEl.style.backgroundImage=`url(${v.img})`;vibeEl.innerHTML=`<div style="background:rgba(0,0,0,.65);color:#fff;padding:12px 18px;border-radius:10px;font:15px system-ui;max-width:480px;text-align:center">${extra||v.text}<br><small style="opacity:.7">клик — дальше</small></div>`;}
  vibeEl.hidden=false;
  clearTimeout(vibeTimer);vibeTimer=setTimeout(hideVibe,4500);
}
function hideVibe(){if(vibeEl){vibeEl.hidden=true;const v=vibeEl.querySelector('video');if(v){v.pause();v.removeAttribute('src');v.load();v.remove();}}clearTimeout(vibeTimer);}
function maybeBrawl(it){
  if(!it||it.kind!=='bar'||Math.random()>BRAWL_CHANCE)return false;
  showVibe('bar','Дебош. Стулья уже не на месте, кто-то кричит. Охрана идёт.');
  addEvent('В баре дебош. Лучше не лезть.','alert');
  if(player)player.mood=Math.max(0,(player.mood||70)-8);
  return true;
}
// Хук на вход в заведение
if(typeof enterInterior==='function'&&!enterInterior._vibe){
  const prev=enterInterior;
  function wrapped(src){const r=prev.apply(this,arguments);
    setTimeout(()=>{
      if(!interior)return;
      const k=interior.kind;
      if(k==='bar'&&maybeBrawl(interior))return;
      const nm=(interior.name||'').toLowerCase();
      if(/слобод|старо-татар|иске татар/.test(nm))showVibe('oldtatartea');
      else if(/чайхан|татар|чак-чак|түбәтәй|тюбетей/.test(nm))showVibe('tea');
      else if(/кабан/.test(nm))showVibe('kaban');
      else if(/кремл/.test(nm))showVibe('kremlin');
      else if(/набереж/.test(nm))showVibe('embankment');
      else if(k==='metro'||/метро|станци/.test(nm))showVibe('metro');
      else if(/ак барс|арена|стадион/.test(nm))showVibe('akbars');
      else if(/каток/.test(nm))showVibe('rink');
      else if(k==='courtyard'&&typeof isNightNow==='function'&&isNightNow())showVibe('yardevening');
      else if(VIBES[k])showVibe(k);
      else if(k==='cafe')showVibe('cafe');
      else if(/bath|баня/.test(nm))showVibe('bath');
    },400);
    return r;}
  wrapped._vibe=1;enterInterior=wrapped;window.enterInterior=wrapped;
}

// Снег — редкий кадр при смене погоды
let lastWeather=null;
setInterval(()=>{
  if(typeof weather==='undefined'||typeof showVibe!=='function')return;
  if(weather.kind==='snow'&&lastWeather!=='snow'&&Math.random()<0.3)showVibe('snow');
  lastWeather=weather.kind;
},8000);

// Случайные моменты города. Иногда всплывают, пока гуляешь.
const MOMENTS=[
  {clip:'img/moments/musician.mp4',text:'На углу кто-то играет. Монета в чехол — и дальше.'},
  {clip:'img/moments/cat.mp4',text:'Кот перешёл двор. Окна светятся.'},
  {clip:'img/moments/fireworks.mp4',text:'Где-то салют. Люди остановились.'},
  {clip:'img/moments/nightbus.mp4',text:'Ночной автобус. Почти пусто, город за стеклом.'},
  {clip:'img/moments/sunrise.mp4',text:'Рассвет над рекой. Город ещё тихий.'},
  {clip:'img/moments/snowfall.mp4',text:'Снег пошёл внезапно. Кто-то открыл зонт.'}
];
let momentTimer=0;
function maybeMoment(){
  if(typeof player==='undefined'||player.inside||player.busy||player.vehicle||Math.random()>0.012)return;
  const m=MOMENTS[Math.floor(Math.random()*MOMENTS.length)];
  if(typeof showVibe==='function'){
    const old=VIBES._moment;VIBES._moment={img:'',clip:m.clip,text:m.text};
    showVibe('_moment');
  }
}
setInterval(maybeMoment,12000);
