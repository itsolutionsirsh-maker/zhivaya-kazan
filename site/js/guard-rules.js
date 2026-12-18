// Общие правила личной охраны: где стоят двое, мягкий периметр и когда человека не запирают.
// Сервер и страница считают одно и то же, чтобы чужой клиент не проходил сквозь охрану.
(function(root){
  'use strict';
  const RADIUS=2.8;
  const SLOTS=Object.freeze([
    Object.freeze({side:-0.95,back:1.05}),
    Object.freeze({side:0.95,back:1.2})
  ]);
  function riding(v){
    if(!v)return false;
    if(v.vehicle||v.bus)return true;
    if(v.v)return true;
    return !!(v.b&&!v.room);
  }
  function slots(x,y,hx,hy){
    const len=Math.hypot(hx,hy)||1,fx=hx/len,fy=hy/len,sx=-fy,sy=fx;
    return SLOTS.map(s=>({x:x-fx*s.back+sx*s.side,y:y-fy*s.back+sy*s.side}));
  }
  function stepFollow(g,target,dt){
    const dx=target.x-g.x,dy=target.y-g.y,d=Math.hypot(dx,dy);
    if(d<0.04)return {x:g.x,y:g.y,hx:g.hx||0,hy:g.hy||1,phase:g.phase||0,moving:false};
    const speed=d>6?8:d>1.6?3.6:2.15,step=Math.min(d,speed*Math.max(0,dt));
    return {x:g.x+dx/d*step,y:g.y+dy/d*step,hx:dx/d,hy:dy/d,phase:(g.phase||0)+dt*10,moving:step>0.02};
  }
  // from — где человек был, to — куда шагнул, guard — кого охраняют.
  // Уже стоящего внутри не выталкиваем: хозяин сам к нему подошёл. Ближе — нельзя.
  // door/exit: шаг через дверь не превращаем в стену. blocked: не заталкиваем в стену дома.
  function holdApproach(opt){
    opt=opt||{};
    const to=opt.to,guard=opt.guard,radius=opt.radius>0?opt.radius:RADIUS;
    if(!to||!guard)return {x:to?to.x:0,y:to?to.y:0,held:false};
    if(opt.admitted||opt.door)return {x:to.x,y:to.y,held:false};
    const from=opt.from||to;
    const d0=Math.hypot(from.x-guard.x,from.y-guard.y);
    const dx=to.x-guard.x,dy=to.y-guard.y,d1=Math.hypot(dx,dy);
    if(d1>=radius-1e-6||d1+1e-6>=d0)return {x:to.x,y:to.y,held:false};
    const keep=d0<radius?d0:radius,len=d1||1;
    const x=guard.x+dx/len*keep,y=guard.y+dy/len*keep;
    if(typeof opt.blocked==='function'&&opt.blocked(x,y)&&!opt.blocked(to.x,to.y))return {x:to.x,y:to.y,held:false};
    if(opt.exit&&to.y>from.y+1e-6&&y+0.02<to.y)return {x:to.x,y:to.y,held:false};
    return {x,y,held:Math.hypot(x-to.x,y-to.y)>0.001};
  }
  function holdAll(from,to,guards,opt){
    let cur={x:to.x,y:to.y},held=false;
    opt=opt||{};
    for(const guard of guards||[]){
      const next=holdApproach({from,to:cur,guard,radius:opt.radius,door:opt.door,exit:opt.exit,admitted:opt.admitted,blocked:opt.blocked});
      if(next.held)held=true;
      cur={x:next.x,y:next.y};
    }
    return {x:cur.x,y:cur.y,held};
  }
  const api=Object.freeze({RADIUS,SLOTS,riding,slots,stepFollow,holdApproach,holdAll});
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  root.cityGuardRules=api;
})(typeof globalThis!=='undefined'?globalThis:this);
