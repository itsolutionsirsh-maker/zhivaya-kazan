// Тематические кадры заведений. Показываются при входе поверх обычной комнаты.
// Для пары мест — особые сцены (дебош).
const VIBES={
  cafe:{img:'img/vibes/cafe-night.jpg',clip:'img/vibes/cafe-loop.mp4',text:'Тепло, кофе, за окном снег.'},
  bar:{img:'img/vibes/pub-live.jpg',clip:'img/vibes/bar-loop.mp4',text:'Вечер, краны, разговоры.'},
  restaurant:{img:'img/vibes/restaurant.jpg',clip:'img/vibes/restaurant-loop.mp4',text:'Стол накрыт, чай уже стоит.'},
  tea:{img:'img/vibes/tea-house.jpg',clip:'img/vibes/tea-loop.mp4',text:'Самовар, низкие столы, никуда не спешат.'},
  gym:{img:'img/vibes/gym.jpg',clip:'img/vibes/gym-loop.mp4',text:'Железо и зеркала.'},
  library:{img:'img/vibes/library.jpg',clip:'img/vibes/library-loop.mp4',text:'Тихо. Книги и конспекты.'},
  bath:{img:'img/vibes/bath.jpg',clip:'img/vibes/bath-loop.mp4',text:'Пар, дерево, никуда не спешат.'},
  hotel:{img:'img/vibes/hotel.jpg',clip:'img/vibes/hotel-loop.mp4',text:'Лобби. Кто-то только приехал.'},
  market:{img:'img/vibes/market-hall.jpg',text:'Прилавки, специи, все что-то выбирают.'},
  pharmacy:{img:'img/vibes/pharmacy.jpg',clip:'img/vibes/pharmacy-loop.mp4',text:'Полки ровные, свет яркий.'},
  streetfood:{img:'img/vibes/market-hall.jpg',clip:'img/vibes/streetfood-loop.mp4',text:'Гриль, дым, очередь.'},
  courtyard:{img:'img/weather/snow-street.jpg',clip:'img/vibes/courtyard-loop.mp4',text:'Двор. Снег на лавках, окна светятся.'},
  theatre:{img:'img/vibes/hotel.jpg',clip:'img/vibes/theatre-loop.mp4',text:'Фойе. Люстры, пальто, скоро начнётся.'},
  drive:{img:'img/weather/snow-street.jpg',clip:'img/rides/night-drive.mp4',text:'Ночь. Свет фар, город за стеклом.'},
  club:{img:'img/vibes/club.jpg',clip:'img/vibes/club-loop.mp4',text:'Бас, свет, никто не сидит.'},
  snow:{img:'img/weather/snow-street.jpg',clip:'img/weather/snow.mp4',text:'Снег. Город стал тише.'},
  kremlin:{img:'img/weather/kremlin-night.jpg',text:'Стены и башни. Вечер.'}
};
const BRAWL_CHANCE=0.08; // в пабах иногда
let vibeEl=null,vibeTimer=null;
function showVibe(kind,extra){
  const v=VIBES[kind];if(!v)return;
  if(!vibeEl){vibeEl=document.createElement('div');vibeEl.id='vibeShot';vibeEl.style.cssText='position:fixed;inset:0;z-index:40;background:#000 center/cover no-repeat;display:flex;align-items:flex-end;justify-content:center;padding:40px;box-sizing:border-box;cursor:pointer;';
    vibeEl.addEventListener('click',hideVibe);document.body.appendChild(vibeEl);}
  if(v.clip){vibeEl.style.backgroundImage='none';vibeEl.innerHTML=`<video src="${v.clip}" autoplay muted loop playsinline webkit-playsinline style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover"></video><div style="position:relative;background:rgba(0,0,0,.65);color:#fff;padding:12px 18px;border-radius:10px;font:15px system-ui;max-width:480px;text-align:center">${extra||v.text}<br><small style="opacity:.7">клик — дальше</small></div>`;}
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
      if(VIBES[k])showVibe(k);
      else if(k==='cafe')showVibe('cafe');
      else if(/bath|баня/.test(interior.name||''))showVibe('bath');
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
