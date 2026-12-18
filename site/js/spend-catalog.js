// Один список платных обещаний: витрина пополнения, косметика, портрет, статуя и личная охрана.
// Мотосалон и автосалоны остаются источником своих цен — сюда они попадают как есть.
(function(root){
  'use strict';
  const COSMETICS=Object.freeze([
    Object.freeze({id:'namegold',name:'Золотое имя',price:300,desc:'Имя светится золотом'}),
    Object.freeze({id:'aura',name:'Аура',price:500,desc:'Мягкое свечение вокруг'}),
    Object.freeze({id:'carneon',name:'Неоновая машина',price:800,desc:'Машина с неоновой подсветкой'})
  ]);
  const IDS=Object.freeze(COSMETICS.map(item=>item.id));
  const PORTRAIT=Object.freeze({id:'portrait',name:'Фото вместо фигурки',price:1000});
  // Первые сутки — пробная цена firstPrice, продление и все следующие сутки — price.
  const STATUE=Object.freeze({id:'statue',name:'Именная статуя',price:500,firstPrice:100,per:'сутки'});
  const GUARD=Object.freeze({id:'guard',name:'Личная охрана',price:500,firstPrice:100,per:'сутки'});
  // Витрина «Стиль». Бесплатные награды сезона сюда не входят: их получают игрой.
  // Платную ветку сезона купить нельзя, поэтому её вещи продаются здесь.
  // От простой сумки (250) до модели машины (4 500): ниже мотика (от 4 800), со старта в 20 000 хватает на несколько.
  const STYLE=Object.freeze([
    Object.freeze({id:'bag-cloth',name:'Тканевая сумка',price:250}),
    Object.freeze({id:'bag-net',name:'Авоська',price:400}),
    Object.freeze({id:'bag-mitten',name:'Сумка-варежка',price:550}),
    Object.freeze({id:'bag-thermos',name:'Сумка для термоса',price:750}),
    Object.freeze({id:'bag-leather',name:'Кожаный портфель',price:1600}),
    Object.freeze({id:'cap-wool',name:'Вязаная шапка',price:320}),
    Object.freeze({id:'cap-flat',name:'Кепка плоская',price:400}),
    Object.freeze({id:'tubeteika',name:'Тюбетейка простая',price:650}),
    Object.freeze({id:'scarf-wool',name:'Шарф вязаный',price:600}),
    Object.freeze({id:'glasses-clear',name:'Прозрачная оправа',price:450}),
    Object.freeze({id:'glasses-half',name:'Очки для чтения',price:700}),
    Object.freeze({id:'glasses-ice',name:'Очки со снежной оправой',price:900}),
    Object.freeze({id:'name-pin',name:'Значок у имени',price:500}),
    Object.freeze({id:'frame-ice',name:'Рамка «Лёд на Казанке»',price:800}),
    Object.freeze({id:'frame-ink',name:'Чернильная рамка имени',price:1100}),
    Object.freeze({id:'frame-flake',name:'Рамка «Снежинка»',price:1400}),
    Object.freeze({id:'frame-garland',name:'Рамка «Гирлянда»',price:1700}),
    Object.freeze({id:'frame-gold',name:'Золотая рамка имени',price:2200}),
    Object.freeze({id:'coat-ink',name:'Пальто цвета чернил',price:2500}),
    Object.freeze({id:'furn-rug',name:'Домотканый половик',price:700}),
    Object.freeze({id:'furn-samovar',name:'Самовар небольшой',price:1400}),
    Object.freeze({id:'car-cream',name:'Машина цвета сливок',price:900}),
    Object.freeze({id:'car-brick',name:'Машина кирпичная',price:1000}),
    Object.freeze({id:'car-pine',name:'Машина цвета хвои',price:1100}),
    Object.freeze({id:'car-berry',name:'Машина цвета клюквы',price:1200}),
    Object.freeze({id:'car-river',name:'Машина цвета Казанки',price:1300}),
    Object.freeze({id:'car-night',name:'Машина ночная',price:1500}),
    Object.freeze({id:'car-frost',name:'Машина «Иней»',price:1600}),
    Object.freeze({id:'car-dawn',name:'Машина цвета зимнего утра',price:1800}),
    Object.freeze({id:'car-compact',name:'Маленькая городская',price:2800}),
    Object.freeze({id:'car-hatch',name:'Хэтчбек',price:3200}),
    Object.freeze({id:'car-sedan',name:'Седан',price:3600}),
    Object.freeze({id:'car-wagon',name:'Универсал',price:4000}),
    Object.freeze({id:'car-pickup',name:'Пикап',price:4500})
  ]);
  const STYLE_SLOT=Object.freeze({hat:'hat',scarf:'scarf',glasses:'glasses',bag:'bag',frame:'frame',top:'top','car-color':'car'});
  const idSet=new Set(IDS);
  const styleById=new Map(STYLE.map(item=>[item.id,item]));
  function group(n){return Math.round(n).toLocaleString('ru-RU');}
  function formatGame(n){return group(n)+' игровых ₽';}
  function formatReal(n){return group(n)+' настоящих ₽';}
  function pack(owned){
    if(!owned||typeof owned!=='object')return '';
    return IDS.filter(id=>owned[id]).join(',');
  }
  function unpack(raw){
    const out={};
    const parts=typeof raw==='string'?raw.split(','):[];
    for(const id of parts)if(idSet.has(id))out[id]=1;
    return out;
  }
  function listOf(source){
    if(Array.isArray(source))return source;
    if(source&&typeof source==='object')return Object.values(source).flat();
    return [];
  }
  function cheapest(source){
    let best=null;
    for(const item of listOf(source)){
      const price=+item?.price;
      const name=item&&(item.name||item.short||item.title);
      if(!name||!Number.isFinite(price)||price<=0)continue;
      if(!best||price<best.price)best={name:String(name),price};
    }
    return best;
  }
  function gameRow(id,name,price,note,game){
    const count=price>0?Math.floor(game/price):0;
    const tail=note?' · '+note:'';
    return {id,unit:'game',name,price,fit:count>=1,count,
      label:name+' · '+formatGame(price)+tail,
      mark:count>=1?(count>1&&count<10?'хватит ×'+count:'хватит'):'ещё '+formatGame(price-game)};
  }
  function live(){
    return {
      motos:typeof MOTO_MODELS!=='undefined'?MOTO_MODELS:null,
      cars:typeof DEAL_CARS!=='undefined'?DEAL_CARS:null,
      season:typeof citySeason!=='undefined'?citySeason:null,
      quests:typeof cityQuests!=='undefined'?cityQuests:null,
      achievements:typeof cityAchievements!=='undefined'?cityAchievements:null
    };
  }
  function takeItem(into,value){if(typeof value==='string'&&value)into.add(value);}
  // Бесплатная ветка сезона и вещи из заданий или значков. Платную ветку сезона купить нельзя — она не награда.
  function rewardIds(sources){
    const ids=new Set();
    sources=sources||live();
    const levels=sources.season&&sources.season.levels;
    if(Array.isArray(levels))for(const row of levels)if(row&&row.free)takeItem(ids,row.free.item);
    for(const list of [sources.quests,sources.achievements]){
      if(!Array.isArray(list))continue;
      for(const row of list){
        if(!row||typeof row!=='object')continue;
        takeItem(ids,row.item);
        if(row.reward)takeItem(ids,row.reward.item);
      }
    }
    return ids;
  }
  function styleRange(){
    let min=Infinity,max=0;
    for(const item of STYLE){if(item.price<min)min=item.price;if(item.price>max)max=item.price;}
    return {min,max};
  }
  function stylePrice(id){const row=styleById.get(id);return row?row.price:0;}
  // Покупка за игровые рубли. Деньги не меняет само: вызывающий списывает возвращённый баланс,
  // как косметика и мотосалон. Награда и неизвестный id не проходят.
  function stylePurchase(state,item,reward){
    state=state&&typeof state==='object'?state:{};
    const money=Number.isFinite(+state.money)?Math.round(+state.money):0;
    const inv=Array.isArray(state.inv)?state.inv.slice():[];
    const wear=state.wear&&typeof state.wear==='object'?Object.assign({},state.wear):{};
    if(!item||typeof item.id!=='string'||!item.id)return {err:'no_item',money,inv,wear};
    if(reward)return {err:'reward',money,inv,wear};
    const priced=styleById.get(item.id);
    if(!priced)return {err:'no_item',money,inv,wear};
    if(inv.includes(item.id))return {err:'owned',money,inv,wear};
    if(money<priced.price)return {err:'funds',need:priced.price,have:money,short:priced.price-money,money,inv,wear};
    const slot=STYLE_SLOT[item.kind];
    const nextWear=Object.assign({},wear);
    let worn=false;
    if(slot&&!nextWear[slot]){nextWear[slot]=item.id;worn=true;}
    return {ok:1,price:priced.price,worn,slot:slot||null,money:money-priced.price,inv:inv.concat(item.id),wear:nextWear};
  }
  // game — игровые рубли с выбранного пополнения, real — настоящие рубли этого счёта.
  // Цена суток для аккаунта: пробная, пока первые сутки не куплены.
  function dayPrice(item,intro){return intro&&item&&item.firstPrice>0?item.firstPrice:item.price;}
  // Подпись цены: «100 настоящих ₽ за первые сутки, продление 500 настоящих ₽» или «500 настоящих ₽ / сутки».
  function dayOffer(item,intro){
    if(intro&&item.firstPrice>0&&item.firstPrice<item.price)return formatReal(item.firstPrice)+' за первые сутки, продление '+formatReal(item.price);
    return formatReal(item.price)+' / '+item.per;
  }
  // intro — {statue:true|false, guard:true|false}: доступны ли аккаунту пробные сутки. Без него считаем по обычной цене.
  function afford(game,real,sources){
    const got=Number.isFinite(+game)?+game:0;
    const rub=Number.isFinite(+real)?+real:0;
    sources=sources||{};
    const span=styleRange();
    const styleCount=span.min>0?Math.floor(got/span.min):0;
    const rows=[{id:'style',unit:'game',name:'Вещь из витрины «Стиль»',price:span.min,fit:styleCount>=1,count:styleCount,
      label:'Вещь из витрины «Стиль» — от '+group(span.min)+' до '+group(span.max)+' игровых ₽',
      mark:styleCount>=1?(styleCount>1&&styleCount<10?'хватит ×'+styleCount:'хватит'):'ещё '+formatGame(span.min-got)}];
    rows.push(...COSMETICS.map(item=>gameRow(item.id,item.name,item.price,'',got)));
    rows.push(gameRow(PORTRAIT.id,PORTRAIT.name,PORTRAIT.price,'',got));
    const moto=cheapest(sources.motos);
    if(moto)rows.push(gameRow('moto','Мотик «'+moto.name+'»',moto.price,'самый доступный в мотосалоне',got));
    const car=cheapest(sources.cars);
    if(car)rows.push(gameRow('car','Машина «'+car.name+'»',car.price,'минимальная цена у дилеров',got));
    const intro=sources.intro&&typeof sources.intro==='object'?sources.intro:{};
    for(const item of [STATUE,GUARD]){
      const trial=intro[item.id]===true,price=dayPrice(item,trial);
      const days=price>0?Math.floor(rub/price):0;
      rows.push({id:item.id,unit:'real',name:item.name,price,fit:days>=1,count:days,
        label:item.name+' · '+(trial?dayOffer(item,true):formatReal(item.price)+'/'+item.per),
        mark:days>=1?(days>1?'хватит на '+days+' сут.':'хватит на 1 сутки'):'ещё '+formatReal(price-rub)});
    }
    return rows;
  }
  const api=Object.freeze({COSMETICS,IDS,PORTRAIT,STATUE,GUARD,STYLE,STYLE_SLOT,pack,unpack,cheapest,formatGame,formatReal,live,rewardIds,styleRange,stylePrice,stylePurchase,afford,dayPrice,dayOffer});
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  root.citySpend=api;
})(typeof globalThis!=='undefined'?globalThis:this);
