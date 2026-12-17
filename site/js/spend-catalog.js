// Один список платных обещаний: витрина пополнения, косметика, портрет и статуя.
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
  const STATUE=Object.freeze({id:'statue',name:'Именная статуя',price:500,per:'сутки'});
  // Одежда витрины «Стиль». Награды сезона сюда не входят: их не продают.
  // Дешевле косметики (300–800) и гораздо дешевле мотика (от 4 800), со старта в 20 000 хватает.
  const STYLE=Object.freeze([
    Object.freeze({id:'bag-cloth',name:'Тканевая сумка',price:250}),
    Object.freeze({id:'cap-wool',name:'Вязаная шапка',price:320}),
    Object.freeze({id:'cap-flat',name:'Кепка плоская',price:380}),
    Object.freeze({id:'glasses-clear',name:'Прозрачная оправа',price:450})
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
  function harvest(into,list){
    if(!Array.isArray(list))return;
    for(const row of list){
      if(!row||typeof row!=='object')continue;
      takeItem(into,row.item);
      if(row.reward)takeItem(into,row.reward.item);
      if(row.free)takeItem(into,row.free.item);
      if(row.paid)takeItem(into,row.paid.item);
    }
  }
  // id вещей, которые выдаёт сезон, задание или значок. Их витрина показывает, но не продаёт.
  function rewardIds(sources){
    const ids=new Set();
    sources=sources||live();
    const season=sources.season;
    harvest(ids,season&&season.levels);
    harvest(ids,sources.quests);
    harvest(ids,sources.achievements);
    return ids;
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
  function afford(game,real,sources){
    const got=Number.isFinite(+game)?+game:0;
    const rub=Number.isFinite(+real)?+real:0;
    sources=sources||{};
    const rows=STYLE.map(item=>gameRow(item.id,item.name,item.price,'витрина «Стиль»',got));
    rows.push(...COSMETICS.map(item=>gameRow(item.id,item.name,item.price,'',got)));
    rows.push(gameRow(PORTRAIT.id,PORTRAIT.name,PORTRAIT.price,'',got));
    const moto=cheapest(sources.motos);
    if(moto)rows.push(gameRow('moto','Мотик «'+moto.name+'»',moto.price,'самый доступный в мотосалоне',got));
    const car=cheapest(sources.cars);
    if(car)rows.push(gameRow('car','Машина «'+car.name+'»',car.price,'минимальная цена у дилеров',got));
    const days=STATUE.price>0?Math.floor(rub/STATUE.price):0;
    rows.push({id:STATUE.id,unit:'real',name:STATUE.name,price:STATUE.price,fit:days>=1,count:days,
      label:STATUE.name+' · '+formatReal(STATUE.price)+'/'+STATUE.per,
      mark:days>=1?(days>1?'хватит на '+days+' сут.':'хватит на 1 сутки'):'ещё '+formatReal(STATUE.price-rub)});
    return rows;
  }
  const api=Object.freeze({COSMETICS,IDS,PORTRAIT,STATUE,STYLE,STYLE_SLOT,pack,unpack,cheapest,formatGame,formatReal,live,rewardIds,stylePrice,stylePurchase,afford});
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  root.citySpend=api;
})(typeof globalThis!=='undefined'?globalThis:this);
