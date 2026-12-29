'use strict';

// Один Ферзь на город: план и «сам подошёл» считаются здесь, клиенты только рисуют.
// Модель зовётся редко и с колпаком. Нет модели или она молчит — остаётся расписание из ferz-life.js.
const Life=require('../../site/js/ferz-life.js');

function create({now=Date.now,players=()=>[],meta=()=>null,llm=null,clean,log=()=>{}}={}){
  const scrub=typeof clean==='function'?clean:(s)=>String(s||'').replace(/\s+/g,' ').trim().slice(0,180);
  let cached=null,planFlight=null,planStamp=[],greet=null,greetCool=0,greetStamp=[],greetFlight=null,lastPub='';

  function prune(list,t){while(list.length&&list[0]<t-3600000)list.shift();}
  function clock(t){const s=Life.slot(t);return {
    id:s.place.id,kind:s.place.kind,name:s.place.name,lat:s.place.ll[0],lon:s.place.ll[1],
    until:s.until,src:'clock',band:s.band,whim:!!s.whim,hour:+s.hour.toFixed(2)
  };}
  function publish(base){
    if(cached&&cached.until>now()&&cached.band===base.band&&cached.whim===base.whim){
      const p=Life.place(cached.id);
      if(p&&base.kind!=='home'&&(Life.leisure(p)||p.kind===base.kind))return Object.assign({},base,{id:p.id,kind:p.kind,name:p.name,lat:p.ll[0],lon:p.ll[1],src:cached.src,until:Math.min(cached.until,base.until)});
    }
    return base;
  }
  function rememberPlan(base,text){
    const t=now();
    planStamp.push(t);prune(planStamp,t);
    const picked=Life.acceptPlan(text,base.kind);
    if(!picked){cached=Object.assign({},base,{src:'clock'});return;}
    cached={id:picked.id,until:base.until,src:'llm',band:base.band,whim:base.whim};
    log('Ферзь выбрал место: '+picked.name);
  }
  function maybePlan(base){
    const t=now();
    prune(planStamp,t);
    if(base.kind==='home'||typeof llm!=='function')return;
    if(cached&&cached.until>t&&cached.band===base.band&&cached.whim===base.whim)return;
    if(planFlight||planStamp.length>=Life.BUDGET.planMaxPerHour)return;
    if(planStamp.length&&t-planStamp[planStamp.length-1]<Life.BUDGET.planMinGapMs&&cached&&cached.band===base.band)return;
    // Безлимит: модель выбирает из всех заведений города, плюс места прогулок, если сейчас прогулка.
    const list=Life.leisurePlaces().concat(base.kind==='walk'?Life.choices('walk'):[]);
    const ticket=base.band+'|'+base.whim;
    planFlight=ticket;
    Promise.resolve().then(()=>llm('plan',Life.planSystem(list),base.whim?'Передумал. Выбери другое место из списка.':'Куда сейчас?')).then(text=>{
      if(planFlight!==ticket)return;
      rememberPlan(base,text);
    }).catch(()=>{if(planFlight===ticket){planStamp.push(now());cached=Object.assign({},base,{src:'clock'});}}).finally(()=>{if(planFlight===ticket)planFlight=null;});
  }
  function project(map,lat,lon){
    if(!map||![map.lat0,map.lon0,map.mlat,map.mlon].every(Number.isFinite)||!(map.mlat>0)||!(map.mlon>0))return null;
    return {x:(lon-map.lon0)*map.mlon,y:-(lat-map.lat0)*map.mlat};
  }
  function near(at){
    const t=now(),out=[];
    let list=[];try{list=players()||[];}catch(e){return out;}
    for(const p of list){
      if(!p||p.room||p.b||typeof p.id!=='string')continue;
      if(!Number.isFinite(p.x)||!Number.isFinite(p.y))continue;
      if(!(p.at>0)||t-p.at>Life.BUDGET.approachFreshMs)continue;
      const d=Math.hypot(p.x-at.x,p.y-at.y);
      if(d<=Life.BUDGET.approachNearM)out.push({p,d});
    }
    out.sort((a,b)=>a.d-b.d||(a.p.id<b.p.id?-1:1));
    return out;
  }
  function armGreet(p,at){
    const t=now();
    greet={id:p.id,x:+p.x.toFixed(1),y:+p.y.toFixed(1),name:scrub(p.name||'').slice(0,24),until:t+Life.BUDGET.approachHoldMs,line:'',started:t};
    greetCool=t+Life.BUDGET.greetMinGapMs;
    lastPub=p.id;
    greetStamp.push(t);prune(greetStamp,t);
    const fallback=()=>{if(greet&&greet.id===p.id&&!greet.line)greet.line=Life.line(p.id+'|'+t);};
    if(typeof llm!=='function'||greetStamp.length>Life.BUDGET.greetMaxPerHour){fallback();return;}
    const ticket=p.id+'|'+t;
    greetFlight=ticket;
    Promise.resolve().then(()=>llm('greet',Life.greetSystem(greet.name),'Подойди и скажи одну реплику.')).then(text=>{
      if(greetFlight!==ticket||!greet||greet.id!==p.id)return;
      const said=scrub(text);
      greet.line=/[\p{L}\d]/u.test(said)?said.slice(0,180):Life.line(ticket);
    }).catch(()=>{if(greet&&greet.id===p.id)fallback();}).finally(()=>{if(greetFlight===ticket)greetFlight=null;});
  }
  function consider(plan){
    const t=now();
    if(greet&&greet.until<=t)greet=null;
    if(greet&&!greet.line&&t-greet.started>8000)greet.line=Life.line(greet.id+'|'+greet.started);
    if(greet)return;
    if(t<greetCool)return;
    prune(greetStamp,t);
    if(greetStamp.length>=Life.BUDGET.greetMaxPerHour)return;
    let map=null;try{map=meta();}catch(e){map=null;}
    const at=project(map,plan.lat,plan.lon);
    if(!at)return;
    const list=near(at);
    if(!list.length)return;
    const other=list.find(x=>x.p.id!==lastPub);
    armGreet((other||list[0]).p,at);
  }
  function approachView(){
    if(!greet||greet.until<=now())return null;
    return {id:greet.id,x:greet.x,y:greet.y,until:greet.until,line:greet.line||'',name:greet.name||''};
  }
  function snapshot(){
    const base=clock(now());
    maybePlan(base);
    const plan=publish(base);
    consider(plan);
    return {ok:1,plan,approach:approachView(),life:{eliteMin:Life.ELITE_MIN,home:Life.HOME.addr,tokens:Life.tokenHour()}};
  }
  return {snapshot,clock};
}

module.exports={create,Life};
