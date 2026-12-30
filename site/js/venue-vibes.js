// Тематические кадры заведений, событий, подработок, локаций и погоды Казани.
// Все видео загружаются строго по требованию — на старте игры ничего лишнего не качается.
const VIBES={
  cafe:{img:'img/video/loc-cafe.webp',clip:'img/video/loc-cafe.mp4',text:'Казанская кофейня · аромат свежего кофе и разговоры.'},
  bar:{img:'img/video/loc-bar.webp',clip:'img/video/loc-bar.mp4',text:'Вечерний бар в центре · тёплый свет и живые разговоры.'},
  restaurant:{img:'img/video/loc-tea.webp',clip:'img/video/loc-tea.mp4',text:'Татарская кухня · на столе горячий чай и эчпочмак.'},
  tea:{img:'img/video/loc-tea.webp',clip:'img/video/loc-tea.mp4',text:'Чайхана на Баумана · самовар, эчпочмак и чак-чак.'},
  gym:{img:'img/video/job-basketball.webp',clip:'img/video/job-basketball.mp4',text:'Уличный баскетбол и спортплощадка · ритм, бросок, азарт.'},
  library:{img:'img/vibes/library.jpg',clip:'img/vibes/library-loop.mp4',text:'Тихо. Книги и конспекты.'},
  bath:{img:'img/video/job-banya.webp',clip:'img/video/job-banya.mp4',text:'Казанская баня и спа · горячий пар, веник и полный отдых.'},
  banya:{img:'img/video/job-banya.webp',clip:'img/video/job-banya.mp4',text:'Казанская баня и спа · горячий пар, веник и полный отдых.'},
  hotel:{img:'img/video/ev-penthouse.webp',clip:'img/video/ev-penthouse.mp4',text:'Пентхаус над Казанью · деловая встреча и большие ставки.'},
  market:{img:'img/video/job-streetfood.webp',clip:'img/video/job-streetfood.mp4',text:'Ночной стритфуд · аромат гриля, специи и тёплый свет.'},
  pharmacy:{img:'img/vibes/pharmacy.jpg',clip:'img/vibes/pharmacy-loop.mp4',text:'Полки ровные, свет яркий.'},
  streetfood:{img:'img/video/job-streetfood.webp',clip:'img/video/job-streetfood.mp4',text:'Ночной стритфуд Казани · гриль, дым, очередь за горячим.'},
  courtyard:{img:'img/video/loc-yard.webp',clip:'img/video/loc-yard.mp4',text:'Свой двор в Казани · встреча друзей и соседей.'},
  theatre:{img:'img/video/ev-concert.webp',clip:'img/video/ev-concert.mp4',text:'Татарский театр и опера · живой оркестр и полный зал.'},
  drive:{img:'img/video/job-taxi.webp',clip:'img/video/job-taxi.mp4',text:'Ночное такси по Казани · свет фар, мокрый асфальт и огни центра.'},
  club:{img:'img/video/loc-club.webp',clip:'img/video/loc-club.mp4',text:'Ночной клуб Казани · бас, свет, танцпол живёт.'},
  snow:{img:'img/video/atm-winter.webp',clip:'img/video/atm-winter.mp4',text:'Зимняя Казань · мягкий снег над белыми стенами Кремля.'},
  kremlin:{img:'img/video/loc-kremlin.webp',clip:'img/video/loc-kremlin.mp4',text:'Казанский Кремль · флаг Татарстана над белыми стенами.'},
  kaban:{img:'img/video/loc-kaban.webp',clip:'img/video/loc-kaban.mp4',text:'Озеро Кабан · вечерние огни и поющие фонтаны.'},
  embankment:{img:'img/video/loc-embankment.webp',clip:'img/video/loc-embankment.mp4',text:'Кремлёвская набережная · закат над Казанкой.'},
  bauman:{img:'img/video/loc-bauman.webp',clip:'img/video/loc-bauman.mp4',text:'Улица Баумана · огни, музыка и сердце Казани.'},
  // Вторая волна (стартовые маршруты и локации)
  baumanpov:{img:'img/video/loc-bauman-pov.webp',clip:'img/video/loc-bauman-pov.mp4',text:'Баумана от первого лица · витрины, музыка и прохожие.'},
  embankfriends:{img:'img/video/loc-embankment-friends.webp',clip:'img/video/loc-embankment-friends.mp4',text:'Кремлёвская набережная · встреча друзей под гирляндами.'},
  yardevening:{img:'img/video/loc-yard-evening.webp',clip:'img/video/loc-yard-evening.mp4',text:'Вечерний двор · гитара, чай и соседи под гирляндами.'},
  oldtatartea:{img:'img/video/loc-oldtatar-tea.webp',clip:'img/video/loc-oldtatar-tea.mp4',text:'Старо-Татарская слобода · резные ставни, чай и эчпочмак.'},
  metro:{img:'img/video/loc-metro.webp',clip:'img/video/loc-metro.mp4',text:'Казанское метро · огни тоннеля и ритм подземки.'},
  akbars:{img:'img/video/loc-akbars.webp',clip:'img/video/loc-akbars.mp4',text:'Ак Барс Арена · рев трибун и ночной матч.'},
  rink:{img:'img/video/loc-rink.webp',clip:'img/video/loc-rink.mp4',text:'Зимний каток на Чёрном озере · гирлянды, музыка и лёд.'},
  bloggers:{img:'img/video/loc-bloggers.webp',clip:'img/video/loc-bloggers.mp4',text:'Набережная у Кул-Шарифа · спор блогеров под объективами.'},
  // Полная коллекция: события и сюжет (11)
  statue:{img:'img/video/ev-statue.webp',clip:'img/video/ev-statue.mp4',text:'Церемония открытия статуи · алый бархат слетает на площади.'},
  cortege:{img:'img/video/ev-cortege.webp',clip:'img/video/ev-cortege.mp4',text:'Кортеж на мосту Миллениум · мигалки и ночной проспект.'},
  bodyguards:{img:'img/video/ev-bodyguards.webp',clip:'img/video/ev-bodyguards.mp4',text:'Личная охрана на месте · двое в тёмных костюмах держат периметр.'},
  chase:{img:'img/video/ev-chase.webp',clip:'img/video/ev-chase.mp4',text:'Ночная погоня у набережной · сирены, патруль и крутые повороты.'},
  drift:{img:'img/video/ev-drift.webp',clip:'img/video/ev-drift.mp4',text:'Ночной дрифт у Миллениума · дым от шин и огни моста.'},
  fireworks:{img:'img/video/ev-fireworks.webp',clip:'img/video/ev-fireworks.mp4',text:'Салют над Кремлём · праздник и огни Сабантуя в небе.'},
  rescue:{img:'img/video/ev-rescue.webp',clip:'img/video/ev-rescue.mp4',text:'Экстренные службы Казани · сирена и свободный коридор.'},
  arenawin:{img:'img/video/ev-arena-win.webp',clip:'img/video/ev-arena-win.mp4',text:'Победа на арене · салют и ликующие трибуны.'},
  penthouse:{img:'img/video/ev-penthouse.webp',clip:'img/video/ev-penthouse.mp4',text:'Сделка в пентхаусе · панорама ночной Казани и рукопожатие.'},
  rooftop:{img:'img/video/ev-rooftop.webp',clip:'img/video/ev-rooftop.mp4',text:'Вечеринка на крыше · неон, музыка и вид на весь центр.'},
  concert:{img:'img/video/ev-concert.webp',clip:'img/video/ev-concert.mp4',text:'Татарский концерт и опера · музыка, свет рампы и овации.'},
  // Подработки и городские активности (6)
  taxi:{img:'img/video/job-taxi.webp',clip:'img/video/job-taxi.mp4',text:'Ночное такси · заказ принят, огни Казани бегут по стеклу.'},
  barista:{img:'img/video/job-barista.webp',clip:'img/video/job-barista.mp4',text:'Утренний бариста · эспрессо, пар и первые гости кофейни.'},
  courier:{img:'img/video/job-courier.webp',clip:'img/video/job-courier.mp4',text:'Курьер в спешке · горячий заказ летит через центр.'},
  basketball:{img:'img/video/job-basketball.webp',clip:'img/video/job-basketball.mp4',text:'Уличный баскетбол · мяч, кольцо и дружеский матч во дворе.'},
  // Локации и прогулки (7)
  chasha:{img:'img/video/loc-chasha.webp',clip:'img/video/loc-chasha.mp4',text:'Смотровая площадка Чаши · панорама Казанки и Кремля.'},
  gorky:{img:'img/video/loc-gorky.webp',clip:'img/video/loc-gorky.mp4',text:'Парк Горького · утренняя пробежка, зелень и свежий воздух.'},
  blacklake:{img:'img/video/loc-blacklake.webp',clip:'img/video/loc-blacklake.mp4',text:'Парк Чёрное озеро · летняя арка, вода и тихие аллеи.'},
  innopolis:{img:'img/video/loc-innopolis.webp',clip:'img/video/loc-innopolis.mp4',text:'Иннополис · город технологий, беспилотники и стекло.'},
  kabanboats:{img:'img/video/loc-kaban-boats.webp',clip:'img/video/loc-kaban-boats.mp4',text:'Лодки на озере Кабан · золотой закат и тихая вода.'},
  yacht:{img:'img/video/loc-yacht.webp',clip:'img/video/loc-yacht.mp4',text:'Яхта на Казанке · закатный ветер и панорама города с воды.'},
  cruise:{img:'img/video/loc-cruise.webp',clip:'img/video/loc-cruise.mp4',text:'Ночной круиз по реке · отражения огней и музыка на палубе.'},
  // Атмосфера, погода и время суток (6)
  storm:{img:'img/video/atm-storm.webp',clip:'img/video/atm-storm.mp4',text:'Гроза и радуга над Кул-Шарифом · свежий воздух после ливня.'},
  autumn:{img:'img/video/atm-autumn.webp',clip:'img/video/atm-autumn.mp4',text:'Золотая осень в Казани · листва у стен Кремля.'},
  winter:{img:'img/video/atm-winter.webp',clip:'img/video/atm-winter.mp4',text:'Зимняя магия Казани · иней, огни и тихий снег.'},
  sunrise:{img:'img/video/atm-sunrise.webp',clip:'img/video/atm-sunrise.mp4',text:'Рассвет над Казанью · утренний туман и первые лучи.'},
  rain:{img:'img/video/atm-rain.webp',clip:'img/video/atm-rain.mp4',text:'Неоновый дождь · отражения витрин на мокром асфальте.'},
  fogdawn:{img:'img/video/atm-fog-dawn.webp',clip:'img/video/atm-fog-dawn.mp4',text:'Туманный рассвет на реке · спокойное утро над Казанкой.'}
};

// Каталог 30 сцен Казани для раздела «Городское кино» (загружается строго по клику).
const CITY_CLIPS=[
  // События (11)
  {key:'statue',cat:'events',title:'Открытие статуи'},
  {key:'cortege',cat:'events',title:'Кортеж на Миллениуме'},
  {key:'bodyguards',cat:'events',title:'Личная охрана'},
  {key:'chase',cat:'events',title:'Ночная погоня'},
  {key:'drift',cat:'events',title:'Ночной дрифт'},
  {key:'fireworks',cat:'events',title:'Салют и Сабантуй'},
  {key:'rescue',cat:'events',title:'Спасатели на выезде'},
  {key:'arenawin',cat:'events',title:'Победа на арене'},
  {key:'penthouse',cat:'events',title:'Сделка в пентхаусе'},
  {key:'rooftop',cat:'events',title:'Вечеринка на крыше'},
  {key:'concert',cat:'events',title:'Татарский концерт и опера'},
  // Подработки (6)
  {key:'taxi',cat:'jobs',title:'Ночное такси'},
  {key:'barista',cat:'jobs',title:'Утренний бариста'},
  {key:'courier',cat:'jobs',title:'Курьер в спешке'},
  {key:'basketball',cat:'jobs',title:'Уличный баскетбол'},
  {key:'banya',cat:'jobs',title:'Казанская баня и спа'},
  {key:'streetfood',cat:'jobs',title:'Ночной стритфуд'},
  // Локации (7)
  {key:'chasha',cat:'locations',title:'Смотровая Чаши'},
  {key:'gorky',cat:'locations',title:'Парк Горького'},
  {key:'blacklake',cat:'locations',title:'Парк Чёрное озеро'},
  {key:'innopolis',cat:'locations',title:'Иннополис'},
  {key:'kabanboats',cat:'locations',title:'Лодки на Кабане'},
  {key:'yacht',cat:'locations',title:'Яхта на Казанке'},
  {key:'cruise',cat:'locations',title:'Ночной круиз по реке'},
  // Атмосфера (6)
  {key:'storm',cat:'atmosphere',title:'Гроза и радуга'},
  {key:'autumn',cat:'atmosphere',title:'Золотая осень'},
  {key:'winter',cat:'atmosphere',title:'Зимняя магия'},
  {key:'sunrise',cat:'atmosphere',title:'Рассвет над Кремлём'},
  {key:'rain',cat:'atmosphere',title:'Неоновый дождь'},
  {key:'fogdawn',cat:'atmosphere',title:'Туманный рассвет'}
];
window.VIBES=VIBES;
window.CITY_CLIPS=CITY_CLIPS;

const BRAWL_CHANCE=0.08;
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
window.showVibe=showVibe;
window.hideVibe=hideVibe;

// При входе в заведение — показываем тематическое видео локации/активности.
if(typeof enterInterior==='function'&&!enterInterior._vibe){
  const _enter=enterInterior;
  const wrapped=function(info){
    const r=_enter.apply(this,arguments);
    setTimeout(()=>{
      const cur=(typeof interior!=='undefined'&&interior)||info;if(!cur)return;
      // За столиком уже ждёт знакомый. Ролик не должен перекрывать путь и приглашение.
      if(cur.npcs?.some(n=>n.residentMeet))return;
      const k=(cur.kind||cur.type)||'';
      const nm=(cur.name||'').toLowerCase();
      const night=typeof isNightNow==='function'&&isNightNow();
      const hr=typeof clock!=='undefined'&&clock&&Number.isFinite(clock.minutes)?((clock.minutes/60)%24):12;
      if(k==='bar'&&maybeBrawl(cur))return;
      if(/слобод|старо-татар|иске татар/.test(nm))showVibe('oldtatartea');
      else if(/чайхан|татар|чак-чак|түбәтәй|тюбетей/.test(nm))showVibe('tea');
      else if(/чаша|центр семьи|загс/.test(nm))showVibe('chasha');
      else if(/горьк/.test(nm))showVibe('gorky');
      else if(/каток/.test(nm))showVibe('rink');
      else if(/ч[её]рн.*озер/.test(nm))showVibe('blacklake');
      else if(/иннополис|ит-парк|it-парк|технопарк/.test(nm))showVibe('innopolis');
      else if(/лодк|причал/.test(nm))showVibe('kabanboats');
      else if(/кабан/.test(nm))showVibe(night?'kaban':'kabanboats');
      else if(/яхт|пристан|казанк/.test(nm))showVibe('yacht');
      else if(/круиз|теплоход|речн/.test(nm))showVibe('cruise');
      else if(/кремл/.test(nm))showVibe('kremlin');
      else if(/набереж/.test(nm))showVibe(night?'cruise':'embankment');
      else if(k==='metro'||/метро|станци/.test(nm))showVibe('metro');
      else if(/ак барс|арена|стадион/.test(nm))showVibe((typeof matchCurrent==='function'&&matchCurrent())?'arenawin':'akbars');
      else if(/баскет|спортплощадк/.test(nm)||k==='gym')showVibe('basketball');
      else if(/салют|сабантуй|праздник/.test(nm))showVibe('fireworks');
      else if(/крыш|rooftop|vip/.test(nm))showVibe('rooftop');
      else if(/пентхаус|офис|бизнес|сделк|банк/.test(nm)||k==='bank')showVibe('penthouse');
      else if(k==='theatre'||/театр|опер|концерт|филармон/.test(nm))showVibe('concert');
      else if(k==='bath'||k==='spa'||/bath|баня|спа|spa|хамам/.test(nm))showVibe('banya');
      else if(k==='streetfood'||/стритфуд|шаурм|уличн|фудкорт|рынок|market/.test(nm))showVibe('streetfood');
      else if(k==='club'&&night)showVibe(Math.random()<0.45?'rooftop':'club');
      else if(k==='cafe'&&hr>=6&&hr<11)showVibe('barista');
      else if(k==='courtyard'&&night)showVibe('yardevening');
      else if(VIBES[k])showVibe(k);
      else if(k==='cafe')showVibe('cafe');
    },400);
    return r;
  };
  wrapped._vibe=1;enterInterior=wrapped;window.enterInterior=wrapped;
}

// Погода и смена времени суток — атмосферные кадры Казани (без перебивания первых 3 минут новичка).
let lastWeather=null,lastDawnDay=-1,lastSeasonShown=null;
setInterval(()=>{
  if(typeof weather==='undefined'||typeof showVibe!=='function')return;
  if(typeof window.zkGraceActive==='function'&&window.zkGraceActive())return;
  const wk=weather.kind;
  if(weather.thunder&&lastWeather!=='thunder'){showVibe('storm');lastWeather='thunder';return;}
  if(wk==='clear'&&lastWeather==='rain'&&Math.random()<0.45){showVibe('storm');lastWeather=wk;return;}
  if(wk==='snow'&&lastWeather!=='snow'&&Math.random()<0.45){showVibe('winter');lastWeather=wk;return;}
  if(wk==='rain'&&lastWeather!=='rain'&&Math.random()<0.45){showVibe('rain');lastWeather=wk;return;}
  if(wk==='fog'&&lastWeather!=='fog'&&Math.random()<0.45){showVibe('fogdawn');lastWeather=wk;return;}
  lastWeather=wk;
  if(typeof clock!=='undefined'&&clock&&Number.isFinite(clock.minutes)){
    const hr=(clock.minutes/60)%24,day=Math.floor(clock.minutes/1440);
    if(hr>=5&&hr<6.5&&lastDawnDay!==day&&Math.random()<0.35){
      lastDawnDay=day;showVibe(wk==='fog'?'fogdawn':'sunrise');return;
    }
  }
  if(typeof citySeason==='function'){
    const s=citySeason();
    if(s==='autumn'&&lastSeasonShown!=='autumn'&&Math.random()<0.15){lastSeasonShown='autumn';showVibe('autumn');}
  }
},10000);

// Случайные атмосферные моменты Казани во время прогулки.
const MOMENTS=[
  {key:'fireworks'},{key:'sunrise'},{key:'autumn'},{key:'chasha'},{key:'gorky'},
  {key:'blacklake'},{key:'kabanboats'},{key:'yacht'},{key:'innopolis'},{key:'storm'}
];
const NIGHT_MOMENTS=[
  {key:'drift'},{key:'cruise'},{key:'rain'},{key:'rooftop'},{key:'fireworks'},{key:'cortege'}
];
function maybeMoment(){
  if(typeof player==='undefined'||player.inside||player.busy||player.vehicle||Math.random()>0.012)return;
  if(typeof window.zkGraceActive==='function'&&window.zkGraceActive())return;
  const pool=(typeof isNightNow==='function'&&isNightNow())?NIGHT_MOMENTS:MOMENTS;
  const m=pool[Math.floor(Math.random()*pool.length)];
  if(m&&VIBES[m.key]&&typeof showVibe==='function')showVibe(m.key);
}
setInterval(maybeMoment,15000);
