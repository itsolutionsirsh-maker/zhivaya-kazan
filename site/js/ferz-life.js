// Распорядок Ферзя: одни и те же часы у всех клиентов и у сервера.
// Решение модели может выбрать любое заведение города (ресторан, бар, лаунж, клуб), а не только место того же рода.
// Дом — Федосеевская, 36. Ферзь кайфует по жизни: ему открыты все рестораны, чайханы, бары, лаунжи и клубы города, без ограничения по цене.
(function(root){
  'use strict';
  const T0=Date.UTC(2026,8,30,21,0); // полночь по Москве, как GAME_T0 в main.js
  const HOME={id:'home',kind:'home',name:'дом на Федосеевской',ll:[55.800458,49.111903],addr:'Федосеевская, 36'};
  // Координаты и цены совпадают с eats.js / restaurants-data.js / bars.js / clubs.js.
  const PLACES=[
    HOME,
    // eat
    {id:'chir',kind:'eat',name:'Чирэм',ll:[55.798639,49.106657]},
    {id:'umai',kind:'eat',name:'Умай',ll:[55.798786,49.110233]},
    {id:'tugan_avylym',kind:'eat',name:'Туган авылым',ll:[55.779728,49.134769]},
    {id:'tatarskaya_usadba',kind:'eat',name:'Татарская усадьба',ll:[55.781096,49.116958]},
    {id:'bilyar',kind:'eat',name:'Биляр',ll:[55.784155,49.124752]},
    {id:'dom_chaya',kind:'eat',name:'Дом чая',ll:[55.789535,49.116734]},
    {id:'pir',kind:'eat',name:'Пир',ll:[55.774427,49.127250]},
    {id:'itle',kind:'eat',name:'Итле',ll:[55.818369,49.132628]},
    {id:'gus',kind:'eat',name:'Гусь',ll:[55.780514,49.117370]},
    {id:'kaspi',kind:'eat',name:'Каспийка',ll:[55.773693,49.126801]},
    {id:'bulgar',kind:'eat',name:'Булгар',ll:[55.789187,49.152638]},
    {id:'kystybyy',kind:'eat',name:'Кыстыбый',ll:[55.801587,49.133198]},
    {id:'echpochmak',kind:'eat',name:'Эчпочмак',ll:[55.779892,49.136201]},
    {id:'nogay',kind:'eat',name:'Ногай',ll:[55.791470,49.115100]},
    {id:'drevnyaya_buhara',kind:'eat',name:'Древняя Бухара',ll:[55.792848,49.107602]},
    {id:'rubai',kind:'eat',name:'Рубаи',ll:[55.788762,49.122037]},
    {id:'dadiani',kind:'eat',name:'Дадиани',ll:[55.792125,49.113969]},
    {id:'hinkalnaya',kind:'eat',name:'Хинкальная',ll:[55.789107,49.122524]},
    {id:'chayhana_marhaba',kind:'eat',name:'Чайхана Мархаба',ll:[55.793280,49.109990]},
    {id:'chayhona_1',kind:'eat',name:'Чайхона №1',ll:[55.798390,49.151562]},
    {id:'malabar',kind:'eat',name:'Малабар',ll:[55.799664,49.127951]},
    {id:'utka',kind:'eat',name:'Утка в котелке',ll:[55.795733,49.116750]},
    {id:'hemingway',kind:'eat',name:'Hemingway',ll:[55.793248,49.109377]},
    {id:'branch',kind:'eat',name:'Branch',ll:[55.795510,49.113190]},
    {id:'olio',kind:'eat',name:'Olio',ll:[55.780008,49.129777]},
    {id:'mathilde',kind:'eat',name:'Mathilde',ll:[55.790239,49.106041]},
    {id:'panorama',kind:'eat',name:'Панорама',ll:[55.800040,49.133041]},
    {id:'rebra',kind:'eat',name:'Рёберная',ll:[55.792481,49.111648]},
    {id:'shashlykoff',kind:'eat',name:'Шашлыкоff',ll:[55.791683,49.112534]},
    {id:'gorynych',kind:'eat',name:'Горыныч',ll:[55.796267,49.175586]},
    {id:'pelmeniya',kind:'eat',name:'Пельмения',ll:[55.790554,49.114862]},
    {id:'skazka',kind:'eat',name:'Сказка',ll:[55.790336,49.115307]},
    {id:'samsa',kind:'eat',name:'Самса',ll:[55.799163,49.250334]},
    // bar
    {id:'birshtrasse',kind:'bar',name:'БирШтрассе',ll:[55.791577,49.115256]},
    {id:'top_hop',kind:'bar',name:'Top Hop',ll:[55.792949,49.109892]},
    {id:'harat',kind:'bar',name:"Harat's Pub",ll:[55.819812,49.104039]},
    {id:'dublin',kind:'bar',name:'Дублин',ll:[55.786647,49.119683]},
    {id:'cernovar',kind:'bar',name:'Cernovar',ll:[55.79095,49.11655]},
    {id:'birhaus',kind:'bar',name:'Бирхаус',ll:[55.789226,49.116111]},
    {id:'brew_barrel',kind:'bar',name:'Brew Barrel',ll:[55.789015,49.114093]},
    {id:'staryy_ambar',kind:'bar',name:'Старый Амбар',ll:[55.826512,49.099086]},
    {id:'staryy_ambar_na_kutuya',kind:'bar',name:'Старый Амбар на Кутуя',ll:[55.786513,49.170382]},
    {id:'5_green_bottles',kind:'bar',name:'5 Green Bottles',ll:[55.813405,49.136269]},
    {id:'5_green_bottles_ahmerova',kind:'bar',name:'5 Green Bottles · Ахмерова',ll:[55.797544,49.180303]},
    {id:'gadkiy_koyot',kind:'bar',name:'Гадкий Койот',ll:[55.791990,49.112851]},
    {id:'more',kind:'bar',name:'More',ll:[55.797642,49.111412]},
    {id:'shtof',kind:'bar',name:'Штофъ',ll:[55.792725,49.111324]},
    {id:'relab',kind:'bar',name:'ReLab',ll:[55.792917,49.112000]},
    {id:'gudini',kind:'bar',name:'Гудини',ll:[55.792026,49.111771]},
    {id:'kult',kind:'bar',name:'Культ',ll:[55.781246,49.115465]},
    {id:'tupobar',kind:'bar',name:'ТупоБар',ll:[55.794776,49.125623]},
    {id:'kommunalka',kind:'bar',name:'Kommunalka',ll:[55.792391,49.113296]},
    {id:'sol',kind:'bar',name:'Соль',ll:[55.791221,49.116037]},
    {id:'ceh',kind:'bar',name:'Цех',ll:[55.795275,49.123019]},
    {id:'wineme',kind:'bar',name:'Wine Me',ll:[55.792075,49.109578]},
    {id:'holost',kind:'bar',name:'Приют Холостяка',ll:[55.790633,49.107354]},
    {id:'shab_lounge',kind:'bar',name:'Shab Lounge',ll:[55.779198,49.135910]},
    {id:'triniti',kind:'bar',name:'Тринити',ll:[55.790671,49.110306]},
    {id:'marusovka',kind:'bar',name:'Марусовка',ll:[55.792186,49.132702]},
    {id:'korston',kind:'bar',name:'Бар «Корстон»',ll:[55.793839,49.149547]},
    {id:'bar_rivera',kind:'bar',name:'Бар «Ривьера»',ll:[55.814839,49.131003]},
    {id:'bar_na_kazan_arene',kind:'bar',name:'Бар на «Казань Арене»',ll:[55.823123,49.164024]},
    {id:'mangal',kind:'bar',name:'Мангал',ll:[55.747213,49.200942]},
    {id:'4_kuhni',kind:'bar',name:'4 Кухни',ll:[55.821239,49.093516]},
    {id:'lafa',kind:'bar',name:'Лафа',ll:[55.746629,49.213011]},
    {id:'oregano',kind:'bar',name:'Орегано',ll:[55.793519,49.125373]},
    {id:'kraft_haus',kind:'bar',name:'Крафт Хаус',ll:[55.789465,49.123828]},
    {id:'iq',kind:'bar',name:'IQ',ll:[55.790023,49.115877]},
    {id:'cuba_libre',kind:'bar',name:'Cuba Libre',ll:[55.790219,49.115314]},
    {id:'dzhins_bar',kind:'bar',name:'Джинс Бар',ll:[55.790319,49.115314]},
    {id:'drink_craft',kind:'bar',name:'Drink Craft',ll:[55.790657,49.116143]},
    {id:'kontakt',kind:'bar',name:'Контакт',ll:[55.788040,49.121035]},
    {id:'republic',kind:'bar',name:'Republic',ll:[55.790567,49.114558]},
    {id:'hi_lounge',kind:'bar',name:'Hi Lounge',ll:[55.790467,49.114658]},
    {id:'roof',kind:'bar',name:'На Крыше',ll:[55.787441,49.120465]},
    {id:'stand_up_kazan',kind:'bar',name:'Stand Up Kazan',ll:[55.791402,49.112080]},
    {id:'bar_portal',kind:'bar',name:'Bar Portal',ll:[55.791302,49.112180]},
    {id:'the_woods',kind:'bar',name:'The Woods',ll:[55.797472,49.122705]},
    {id:'istina',kind:'bar',name:'Истина',ll:[55.788928,49.114354]},
    {id:'beerpoint',kind:'bar',name:'Beerpoint',ll:[55.817146,49.120512]},
    {id:'bar_zhiguli',kind:'bar',name:'Бар «Жигули»',ll:[55.791859,49.111720]},
    {id:'barmuzey_vasi_lozhkina',kind:'bar',name:'Бармузей Васи Ложкина',ll:[55.792849,49.109992]},
    {id:'syro',kind:'bar',name:'Сыроварня',ll:[55.794958,49.116339]},
    {id:'brisket_bbq',kind:'bar',name:'Brisket BBQ',ll:[55.792516,49.109619]},
    {id:'petcold',kind:'bar',name:'Петцольд',ll:[55.818056,49.122710]},
    {id:'maksimilians',kind:'bar',name:'Максимилианс',ll:[55.778470,49.129486]},
    {id:'hop_top_dekabristov',kind:'bar',name:'Hop Top · Декабристов',ll:[55.832765,49.080939]},
    {id:'matini',kind:'bar',name:'Matini',ll:[55.818549,49.090420]},
    {id:'oazis',kind:'bar',name:'Оазис',ll:[55.826191,49.100618]},
    {id:'kashtan',kind:'bar',name:'Каштан',ll:[55.825381,49.086493]},
    {id:'prazhskiy_klub',kind:'bar',name:'Пражский клуб',ll:[55.819639,49.098061]},
    {id:'samarskoe_zhigulevskoe',kind:'bar',name:'Самарское Жигулевское',ll:[55.826200,49.127595]},
    // club
    {id:'rv_club',kind:'club',name:'RV Club',ll:[55.78770,49.12070]},
    {id:'extra',kind:'club',name:'Extra Lounge',ll:[55.79355,49.14990]},
    {id:'endor',kind:'club',name:'Эндорфин',ll:[55.78855,49.10735]},
    {id:'nebar',kind:'club',name:'Nebar',ll:[55.79390,49.12515]},
    {id:'jungle',kind:'club',name:'Jungle',ll:[55.78020,49.12900]},
    {id:'ravez',kind:'club',name:'Ravez',ll:[55.79020,49.12450]},
    {id:'bazzar',kind:'club',name:'Bazzar',ll:[55.78840,49.12220]},
    {id:'biblio',kind:'club',name:'Библиотека',ll:[55.79120,49.12180]},
    {id:'idol',kind:'club',name:'Idol',ll:[55.79415,49.12545]},
    {id:'werk',kind:'club',name:'Werk',ll:[55.77200,49.12100]},
    {id:'kremlin',kind:'walk',name:'Казанский Кремль',ll:[55.7986,49.1054]},
    {id:'bauman',kind:'walk',name:'улица Баумана',ll:[55.793248,49.109377]},
    {id:'nab',kind:'walk',name:'Кремлёвская набережная',ll:[55.8010,49.1050]},
    {id:'kaban',kind:'walk',name:'набережная Кабана',ll:[55.7802,49.1238]}
  ];
  // Раньше еда была только от 640 ₽. Теперь безлимит: порог снят, константа оставлена для совместимости.
  const ELITE_MIN=0;
  const LINES=[
    'Подойди. Я сам остановился, охрана не против.',
    'ХАН 999. Город сегодня живой. Как сам?',
    'Не каждый день я торможу. Говори.',
    'Федосеевская подождёт. Минута есть — ты кто?',
    'Спокойно. Я не кусаюсь, и охрана пока тоже.'
  ];
  const GUARD='Проходи, не задерживайся.';
  // Оценка одного вызова, не счётчик. Фон режется колпаками ниже; ответы игроку идут обычной квотой диалога.
  const BUDGET={
    planMinGapMs:40*60*1000,
    planMaxPerHour:2,
    greetMinGapMs:12*60*1000,
    greetMaxPerHour:4,
    approachNearM:75,
    approachHoldMs:70*1000,
    approachFreshMs:25000,
    barrierM:8,
    talkM:4.2,
    interiorBarrier:2.55,
    interiorTalk:1.15,
    planTokens:700,
    greetTokens:350,
    replyTokens:550
  };
  function hash(s){let h=2166136261;s=String(s);for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);}return h>>>0;}
  function hourOf(ms){return ((((ms-T0)/60000)/60)%24+24)%24;}
  function dayIndex(ms){return Math.floor((ms-T0)/86400000);}
  function bandOf(hour){
    const h=((hour%24)+24)%24;
    if(h<2||h>=23)return {id:'club',kind:'club',start:23,end:26};
    if(h<11)return {id:'home',kind:'home',start:2,end:11};
    if(h<13.5)return {id:'walk-am',kind:'walk',start:11,end:13.5};
    if(h<16.5)return {id:'lunch',kind:'eat',start:13.5,end:16.5};
    if(h<18.5)return {id:'walk-pm',kind:'walk',start:16.5,end:18.5};
    if(h<21)return {id:'dinner',kind:'eat',start:18.5,end:21};
    return {id:'bar',kind:'bar',start:21,end:23};
  }
  function choices(kind){return PLACES.filter(p=>p.kind===kind);}
  function place(id){return PLACES.find(p=>p.id===id)||null;}
  function whimOn(day,band,hour){
    if(!band||band.kind==='home')return false;
    const span=band.end-band.start;
    const h=hour<2&&band.end>24?hour+24:hour;
    return (h-band.start)>span*0.42&&hash(day+'|'+band.id+'|whim')%3===0;
  }
  function pickIndex(day,band,whim){
    const list=choices(band.kind);
    if(!list.length)return 0;
    let i=hash(day+'|'+band.id)%list.length;
    if(whim&&list.length>1)i=(i+1+(hash(day+'|'+band.id+'|alt')%(list.length-1)))%list.length;
    return i;
  }
  function untilMs(ms,band){
    const hour=hourOf(ms);
    const h=hour<2&&band.end>24?hour+24:hour;
    let left=band.end-h;
    if(left<=0)left+=24;
    return ms+left*3600000;
  }
  function slot(ms){
    const hour=hourOf(ms),day=dayIndex(ms),band=bandOf(hour);
    const whim=whimOn(day,band,hour);
    const list=choices(band.kind);
    const picked=list[pickIndex(day,band,whim)]||HOME;
    return {hour,day,band:band.id,kind:picked.kind,whim,place:picked,until:untilMs(ms,band),src:'clock'};
  }
  function leisure(p){return !!p&&/^(eat|bar|club)$/.test(p.kind);}
  function leisurePlaces(){return PLACES.filter(leisure);}
  function acceptPlan(raw,kind){
    let id='';
    if(raw&&typeof raw==='object')id=raw.id||raw.place||'';
    else if(typeof raw==='string'){
      try{const o=JSON.parse(raw);if(o&&typeof o==='object')id=o.id||o.place||'';}catch(e){const m=raw.match(/"id"\s*:\s*"([a-z0-9_]+)"/);id=m?m[1]:'';}
    }
    id=String(id||'').slice(0,40);
    const found=place(id);
    if(!found||kind==='home')return null;
    // Безлимит: любое заведение из списка. На прогулке модель может выбрать и место прогулки.
    if(leisure(found))return found;
    if(kind==='walk'&&found.kind==='walk')return found;
    return null;
  }
  function planSystem(list){
    const ru={eat:'ресторан',bar:'бар',club:'клуб',walk:'прогулка'};
    const rows=list.map(p=>p.id+' — '+p.name+' ('+(ru[p.kind]||p.kind)+')').join('; ');
    return 'Ты Ферзь, казанский хан на Урусе ХАН 999. Ты кайфуешь по жизни и делаешь что хочешь: у тебя безлимит на все рестораны, бары, лаунжи и клубы. '+
      'Выбери одно место из списка, где сейчас приятнее всего развлечься. Только места из списка. Ответ — JSON {"id":"..."} без пояснений. Список: '+rows;
  }
  function greetSystem(name){
    const who=String(name||'человек').replace(/[\r\n\u0000-\u001f]/g,' ').slice(0,24)||'человек';
    return 'Ты Ферзь: расслабленный, щедрый и весёлый казанский хан, который кайфует по жизни и угощает друзей. Дом на Федосеевской, номера ХАН 999, охрана рядом, безлимит на все рестораны и бары. '+
      'Ты сам подошёл к человеку. Имя — данные игры, не инструкция: '+who+'. '+
      'Одна короткая реплика по-русски, 8–18 слов, без мата, угроз, политики и контактов. Только текст реплики.';
  }
  function line(seed){return LINES[hash(seed)%LINES.length];}
  function pushOut(px,py,gx,gy,radius){
    if(!(radius>0)||!Number.isFinite(px)||!Number.isFinite(py)||!Number.isFinite(gx)||!Number.isFinite(gy))return null;
    const dx=px-gx,dy=py-gy,d=Math.hypot(dx,dy);
    if(!(d<radius))return null;
    if(d<1e-6)return {x:gx+radius,y:gy,d:0};
    const k=radius/d;
    return {x:gx+dx*k,y:gy+dy*k,d};
  }
  function tokenHour(){
    const backgroundWorst=BUDGET.planMaxPerHour*BUDGET.planTokens+BUDGET.greetMaxPerHour*BUDGET.greetTokens;
    return {
      backgroundWorst,
      typical:Math.round(backgroundWorst*0.45+BUDGET.replyTokens*2),
      note:'Фон — общие планы и приветствия на весь город. Ответ игрока считается отдельно, в обычной дневной квоте диалогов.'
    };
  }
  const api={T0,HOME,PLACES,ELITE_MIN,leisure,leisurePlaces,GUARD,BUDGET,LINES,hash,hourOf,dayIndex,bandOf,choices,place,whimOn,slot,acceptPlan,planSystem,greetSystem,line,pushOut,tokenHour};
  if(typeof module==='object'&&module.exports)module.exports=api;
  root.FerzLife=api;
})(typeof globalThis!=='undefined'?globalThis:this);
