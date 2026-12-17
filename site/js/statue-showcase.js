// Показательные статуи: только клиент. Это не заказы и не оплата.
// Точки проверены по карте: внутри Казани, не на проезжей части, не в воде и не в здании.
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  root.statueShowcase=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  const PRICE=typeof citySpend==='object'&&citySpend&&citySpend.STATUE?citySpend.STATUE.price:require('./spend-catalog.js').STATUE.price;
  const OFFER='Можно поставить себе такую же статую за '+PRICE.toLocaleString('ru-RU')+' настоящих ₽ в сутки со своим изображением — её будут видеть все игроки.';
  const PLACES=[
    {id:'demo-timur',demo:true,name:'Тимур Сафин',where:'улица Баумана',img:'img/statues/timur-safin.jpg',x:-162.5,y:64.5},
    {id:'demo-alina',demo:true,name:'Алина Каримова',where:'у Казанского Кремля',img:'img/statues/alina-karimova.jpg',x:-464,y:-400},
    {id:'demo-ruslan',demo:true,name:'Руслан Галеев',where:'у озера Кабан',img:'img/statues/ruslan-galeev.jpg',x:480,y:1108},
    {id:'demo-dinara',demo:true,name:'Динара Миннуллина',where:'Чёрное озеро',img:'img/statues/dinara-minnullina.jpg',x:90.5,y:-291.5}
  ];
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
  function placeAt(x,y,z){
    const m=metrics(z);let best=null,bd=m.radius;
    for(const p of PLACES){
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
  function tip(place){return place?place.name+'\n'+OFFER:'';}
  function portraitKind(statue,viewer,preview){
    if(statue&&statue.demo)return 'demo';
    if(!(viewer&&viewer.photo))return null;
    if(preview)return 'own';
    if(statue&&statue.name===viewer.name&&statue.color&&statue.color===viewer.color)return 'own';
    return null;
  }
  return {PLACES,PRICE,OFFER,metrics,glow,placeAt,paidHit,decide,tip,portraitKind};
});
