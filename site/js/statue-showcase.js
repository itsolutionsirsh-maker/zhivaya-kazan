// Показательные статуи: только клиент. Это не заказы и не оплата.
// Точки проверены по карте: внутри Казани, не на проезжей части, не в воде и не в здании.
// Каждый день в 00:00 по Москве статуи детерминированно меняются местами.
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  root.statueShowcase=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  const catalog=typeof citySpend==='object'&&citySpend&&citySpend.STATUE?citySpend:(typeof require==='function'?require('./spend-catalog.js'):null);
  const STATUE=catalog?catalog.STATUE:{price:500,firstPrice:100,per:'сутки'};
  const PRICE=STATUE.price;
  // Пока сервер не сказал иначе, показываем пробную цену первых суток: она доступна всем, кто ещё не покупал.
  let intro=true;
  function offerText(trial){
    const cost=catalog&&catalog.dayOffer?catalog.dayOffer(STATUE,trial):(trial?'100 настоящих ₽ за первые сутки, продление 500 настоящих ₽':'500 настоящих ₽ / сутки');
    return 'Можно поставить себе такую же статую: '+cost+', со своим изображением — её будут видеть все игроки.';
  }
  function setIntro(v){intro=v!==false;}
  const OFFER=offerText(true);
  const CHARACTERS=[
    {id:'demo-timur',demo:true,name:'Тимур Сафин',img:'img/statues/timur-safin.jpg'},
    {id:'demo-alina',demo:true,name:'Алина Каримова',img:'img/statues/alina-karimova.jpg'},
    {id:'demo-ruslan',demo:true,name:'Руслан Галеев',img:'img/statues/ruslan-galeev.jpg'},
    {id:'demo-dinara',demo:true,name:'Динара Миннуллина',img:'img/statues/dinara-minnullina.jpg'}
  ];
  const SPOTS=[
    {where:'улица Баумана',x:-162.5,y:64.5},
    {where:'у Казанского Кремля',x:-464,y:-400},
    {where:'у озера Кабан',x:480,y:1108},
    {where:'Чёрное озеро',x:90.5,y:-291.5}
  ];
  const mskFmt=typeof Intl!=='undefined'&&Intl.DateTimeFormat
    ?new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Moscow',year:'numeric',month:'2-digit',day:'2-digit'})
    :null;
  function moscowDayKey(now){
    const ts=Number.isFinite(+now)?+now:Date.now();
    if(mskFmt)try{
      const s=mskFmt.format(new Date(ts));
      if(/^\d{4}-\d{2}-\d{2}$/.test(s))return s;
    }catch{}
    const d=new Date(ts+3*3600000);
    return d.getUTCFullYear()+'-'+String(d.getUTCMonth()+1).padStart(2,'0')+'-'+String(d.getUTCDate()).padStart(2,'0');
  }
  function moscowDayIndex(now){
    const key=moscowDayKey(now);
    return Math.floor(Date.parse(key+'T00:00:00Z')/86400000);
  }
  function placesFor(now){
    const n=SPOTS.length;
    const shift=((moscowDayIndex(now)%n)+n)%n;
    return CHARACTERS.map((c,i)=>{
      const spot=SPOTS[(i+shift)%n];
      return {id:c.id,demo:true,name:c.name,where:spot.where,img:c.img,x:spot.x,y:spot.y};
    });
  }
  let cachedDay='',cachedPlaces=null;
  function currentPlaces(now){
    if(now!==undefined&&now!==null)return placesFor(now);
    const day=moscowDayKey(Date.now());
    if(day!==cachedDay||!cachedPlaces){cachedDay=day;cachedPlaces=placesFor(Date.now());}
    return cachedPlaces;
  }
  function metrics(z){
    const zoom=Number.isFinite(z)&&z>0?z:5.5;
    const scale=Math.min(1.5,Math.max(0.62,zoom*0.2));
    const medallion=22*scale;
    const lift=(46*scale)/zoom;
    const radius=Math.max(2.8,(medallion+14)/zoom);
    return {zoom,scale,medallion,lift,radius};
  }
  // Дневной ореол уже заметный, ночной — сильнее: статуя рисуется поверх затемнения города.
  function glow(night,seconds){
    const n=Math.max(0,Math.min(1,+night||0));
    const pulse=0.5+0.5*Math.sin((+seconds||0)*2.1);
    return {night:n,pulse,pool:0.34+(1-n)*0.18+n*0.04+pulse*0.05,bloom:0.36+n*0.52+pulse*0.08};
  }
  function placeAt(x,y,z,now){
    const m=metrics(z);let best=null,bd=m.radius;
    for(const p of currentPlaces(now)){
      const top=p.y-m.lift,cy=Math.max(top,Math.min(p.y,y));
      const d=Math.hypot(p.x-x,cy-y);
      if(d<bd){bd=d;best=p;}
    }
    return best;
  }
  function paidHit(items,x,y,z,now){
    const zoom=Number.isFinite(z)&&z>0?z:5.5,r=Math.max(1.6,12/zoom),lift=Math.min(2.4,10/zoom);
    return (items||[]).find(i=>i&&i.until>now&&Math.hypot(i.x-x,i.y-y-lift)<r)||null;
  }
  function decide(state,x,y){
    if(state&&state.selecting)return {action:'preview'};
    const paid=paidHit(state&&state.items,x,y,state&&state.z,state&&state.now);
    if(paid)return {action:'paid',item:paid};
    const demo=placeAt(x,y,state&&state.z);
    if(demo)return {action:'showcase',item:demo};
    return {action:'pass'};
  }
  function tip(place){return place?place.name+'\n'+offerText(intro):'';}
  function portraitKind(statue,viewer,preview){
    if(statue&&statue.demo)return 'demo';
    if(!(viewer&&viewer.photo))return null;
    if(preview)return 'own';
    if(statue&&statue.name===viewer.name&&statue.color&&statue.color===viewer.color)return 'own';
    return null;
  }
  return {
    get PLACES(){return currentPlaces();},
    CHARACTERS,SPOTS,moscowDayKey,moscowDayIndex,placesFor,
    PRICE,OFFER,offerText,setIntro,get intro(){return intro;},
    metrics,glow,placeAt,paidHit,decide,tip,portraitKind
  };
});
