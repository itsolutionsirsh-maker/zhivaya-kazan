// ===== Договорились — делаем: житель идёт с игроком =====
let companion=null;   // {w, mode:'follow'|'go', dest:{x,y,n,poi}, arrived}

// места рядом, о которых житель может говорить (реальные названия)
function placesNear(x,y,R,max){const out=[];for(const p of world.pois){if(!p.n)continue;const d=dist(p.x,p.y,x,y);if(d<R)out.push([d,p]);}
  out.sort((a,b)=>a[0]-b[0]);const seen=new Set();const res=[];for(const [d,p] of out){if(seen.has(p.n))continue;seen.add(p.n);res.push(p);if(res.length>=max)break;}return res;}
const POI_RU={cafe:'кафе',bar:'бар',shop:'магазин',bank:'банк',office:'офис',theatre:'театр',museum:'музей',hotel:'гостиница',pharmacy:'аптека',hospital:'больница',university:'вуз',library:'библиотека',worship:'храм',police:'полиция',market:'рынок',school:'школа',sight:'достопримечательность',atm:'банкомат',fuel:'заправка'};
function placesText(x,y){return placesNear(x,y,700,12).map(p=>`${p.n} (${POI_RU[p.t]||p.t}, ${Math.round(dist(p.x,p.y,x,y))} м)`).join('; ');}
function norm(s){return String(s||'').toLowerCase().replace(/ё/g,'е').replace(/[«»"'.,!?]/g,'').trim();}
function resolvePlace(name,x,y){const n=norm(name);if(!n)return null;let best=null,bs=0;
  for(const p of placesNear(x,y,1500,400)){const pn=norm(p.n);let s=0;if(pn===n)s=3;else if(pn.includes(n)||n.includes(pn))s=2;else{const a=new Set(pn.split(/\s+/)),b=n.split(/\s+/);const hit=b.filter(w=>w.length>2&&a.has(w)).length;if(hit)s=1+hit*0.1;}
    if(s>0){s-=dist(p.x,p.y,x,y)/5000;if(s>bs){bs=s;best=p;}}}
  if(!best){for(const s of world.squares){if(norm(s.n).includes(n)||n.includes(norm(s.n)))return {x:s.x,y:s.y,n:s.n};}
    if(world.kremlin&&/кремл/.test(n))return {x:world.kremlin.x,y:world.kremlin.y,n:'Казанский Кремль'};return null;}
  return {x:best.x,y:best.y,n:best.n,poi:best};}

function startCompanion(w,mode,place,quiet){if(w.isInterior){const cw=w.companionOf;if(cw)w=cw;else return;}
  if(companion&&companion.w!==w)stopCompanion(true);
  const f=typeof folkOf==='function'?folkOf(w):null;if(f){folkCancelRoute(f);f.away=true;f.retry=null;f.w=w;w.folk=f.id;w.temp=false;}
  let dest=null;if(mode==='go'&&place){dest=resolvePlace(place,w.x,w.y);if(!dest)mode='follow';}
  if(mode==='go'&&!player.bus&&!player.vehicle){
    cancelTrip(true);player.route=null;player.talkTarget=null;player.waitingStop=null;
    player.crossWait=false;player.replans=0;player.stuckT=0;
  }
  companion={w,mode,dest,arrived:false,t:0};player.escort=mode==='go'&&!!dest;w.companion=true;w.state='companion';w.path=null;w.goalPoi=null;w.goalStop=null;w.waitStop=null;w.cwps=null;w.repath=0;
  if(!quiet)addEvent(dest?`${w.p.name} идёт с вами в ${qName(dest.n)}`:`${w.p.name} идёт с вами`,'say');updateCompBox();}
function stopCompanion(silent){if(!companion)return;player.escort=false;player.waypoints=null;const w=companion.w;w.companion=false;if(w.inside&&interior&&interior.ret){w.x=interior.ret.x;w.y=interior.ret.y;}w.inside=false;if(w.state==='companion'){w.state='idle';w.ttl=rnd(2,6);w.node=nearestNode(w.x,w.y,world.pedAdj,120);if(w.node<0)w.node=pick(world.pedNodes);}
  if(interior){interior.npcs=interior.npcs.filter(n=>n.companionOf!==w);}
  if(!silent)addEvent(`${w.p.name} пошёл по своим делам`,'say');companion=null;const f=typeof folkOf==='function'?folkOf(w):null;if(f){f.away=true;f.retry=null;folkGo(f,folkWant(f));}updateCompBox();}
function updateCompBox(){const b=$('#compBox');if(!companion){b.hidden=true;return;}const c=companion;b.hidden=false;const going=c.mode==='go'&&c.dest&&!c.arrived&&!c.dest.host;$('#compFollow').hidden=!going;$('#compFollow').textContent=player.escort?'Идти самому':(c.w.p.female?'Идти за ней':'Идти за ним');$('#compBye').textContent=going||(c.homeVisit&&!c.arrived)?'Передумать':'Отпустить';
  const left=c.dest&&!c.arrived?Math.round(dist((c.w.inside?player.x:c.w.x),(c.w.inside?player.y:c.w.y),c.dest.x,c.dest.y)):0;
  if(going&&(c.blocked||c.waiting)){
    $('#compLbl').textContent=c.w.p.name+' ждёт вас · '+(c.blocked?'нужен другой подход':qName(c.dest.n));return;
  }
  $('#compLbl').textContent=c.dest&&!c.arrived&&c.dest.host?`🏠 ${c.w.p.name} с вами домой · ${left} м`:c.dest&&!c.arrived?`🤝 ${c.w.p.name} ${c.dest.guest?'ведёт вас к себе в гости':'ведёт вас в '+qName(c.dest.n)} · ${Math.round(dist(c.w.x,c.w.y,c.dest.x,c.dest.y))} м`:c.dest&&c.dest.guest?`🏠 ${c.w.p.name} у своего подъезда`:`🤝 ${c.w.p.name} с вами`;}
$('#compTalk').addEventListener('click',()=>{if(!companion||player.busy)return;if(scene==='interior'){const n=compNpcInside();if(n)openChat(n);return;}openChat(companion.w);});
$('#compBye').addEventListener('click',()=>{if(!companion)return;const c=companion,w=c.w;if(c.mode==='go'&&c.dest&&!c.arrived){const t=pick(['Ну ладно, в другой раз!','Эх, жаль. Ну, бывай!','Хорошо, передумали так передумали.']);w.say={t,ttl:5};nearLine(w.p.name,t,false);w.p.memory.push({role:'user',content:'Слушай, я передумал, давай в другой раз.'},{role:'assistant',content:t});}stopCompanion();});
$('#compFollow').addEventListener('click',()=>{player.escort=!player.escort;player.waypoints=null;companion.trail=null;companion.blocked=false;companion.repairs=0;companion.route=null;companion.plan=null;companion.joinPlan=null;updateCompBox();});
// На последних метрах до двери на карте часто нет узлов тротуара.
// Поиск обхода разбит по кадрам и ограничен окрестностями препятствия.
function companionClear(x,y,tx,ty){
  if(!clearLine(x,y,tx,ty))return false;
  return companionPassage(x,y,tx,ty);
}
// На повороте диагональ может срезать выступ дома между пробами clearLine.
// Для размеченного тротуара или перехода дополнительно не запрещаем проезжую часть.
function companionPassage(x,y,tx,ty){
  if(wallBlocks(x,y,tx,ty)||inBuilding(tx,ty)||inWater(tx,ty))return false;
  const length=dist(x,y,tx,ty);
  for(let walk=.25;walk<length;walk+=.25){
    const t=walk/length;
    const px=x+(tx-x)*t,py=y+(ty-y)*t;
    if(inBuilding(px,py)||inWater(px,py))return false;
  }
  return true;
}
function* companionDetour(x,y,tx,ty){
  if(dist(x,y,tx,ty)>90||inBuilding(tx,ty))return null;
  const open=[{x,y,i:0,j:0,cost:0,score:0}],seen=new Set(['0,0']);
  let deadline=performance.now()+2;
  for(let count=0;open.length&&count<550;count++){
    if(performance.now()>=deadline){yield;deadline=performance.now()+2;}
    let best=0;
    for(let i=1;i<open.length;i++)if(open[i].score<open[best].score)best=i;
    const at=open.splice(best,1)[0];
    if(dist(at.x,at.y,tx,ty)<8&&companionClear(at.x,at.y,tx,ty)){
      const path=[[tx,ty]];
      for(let n=at;n.parent;n=n.parent)path.push([n.x,n.y]);
      return path.reverse();
    }
    for(let di=-1;di<=1;di++)for(let dj=-1;dj<=1;dj++){
      if(!di&&!dj)continue;
      const i=at.i+di,j=at.j+dj,key=i+','+j;
      if(seen.has(key))continue;
      const nx=x+i*5,ny=y+j*5;
      if(!companionClear(at.x,at.y,nx,ny))continue;
      seen.add(key);
      const cost=at.cost+5*Math.hypot(di,dj);
      open.push({x:nx,y:ny,i,j,cost,score:cost+1.35*dist(nx,ny,tx,ty),parent:at});
    }
  }
  return null;
}
function* companionPath(x,y,tx,ty){
  if(inBuilding(tx,ty))return null;
  const distance=dist(x,y,tx,ty);
  if(distance<120&&companionClear(x,y,tx,ty))return [[tx,ty]];
  if(distance<=70){
    const local=yield* companionDetour(x,y,tx,ty);
    if(local)return local;
  }
  const start=nearestNode(x,y,world.pedAdj,120),end=nearestNode(tx,ty,world.pedAdj,150);
  let nodes=null;
  if(start>=0&&end>=0&&start!==end){
    const search=new Search();
    search.begin(world.pedAdj,start,end,pedCost);
    do{nodes=search.run(512);if(nodes===undefined)yield;}while(nodes===undefined);
  }
  if(!nodes){if(distance>70)return yield* companionDetour(x,y,tx,ty);return null;}
  const points=pathToWaypoints(nodes,world.pedAdj,'ped').filter(q=>!inBuilding(q[0],q[1]));
  points.push([tx,ty]);
  const route=[];
  let deadline=performance.now()+2;
  for(const [nx,ny] of points){
    if(performance.now()>=deadline){yield;deadline=performance.now()+2;}
    if(companionPassage(x,y,nx,ny))route.push([nx,ny]);
    else{
      const detour=yield* companionDetour(x,y,nx,ny);
      if(!detour)return null;
      route.push(...detour);
    }
    x=nx;y=ny;
  }
  return route;
}
function pauseCompanionPath(c){
  if(!c.blocked)setHint('Проход закрыт. Подойдите к спутнику по тротуару и выберите «Идти за '+(c.w.p.female?'ней':'ним')+'».');
  c.blocked=true;c.route=null;c.trail=null;player.escort=false;updateCompBox();
}
// Игрок повторяет пройденные спутником повороты и ждёт на переходах.
function escortStep(dt){
  const c=companion;
  if(!c||c.mode!=='go'||c.arrived||c.w.inside){player.escort=false;updateCompBox();return false;}
  if(player.busy||chatNpc)return true;
  const w=c.w;
  if(!c.trail){
    if(dist(player.x,player.y,w.x,w.y)<3&&companionPassage(player.x,player.y,w.x,w.y))c.trail=[[w.x,w.y]];
    else{
      c.joinPlan??=companionPath(player.x,player.y,w.x,w.y);
      const result=c.joinPlan.next();
      if(!result.done)return true;
      c.joinPlan=null;c.trail=result.value;
      if(!c.trail){pauseCompanionPath(c);return true;}
    }
  }
  if(!c.atDoor&&dist(player.x,player.y,w.x,w.y)<1.25&&c.trail.length<=2)return true;
  const next=c.trail[0];
  if(!next)return true;
  if(dist(player.x,player.y,...next)<.12)c.trail.shift();
  else if(!stepTo(player,next,WALK_SPEED*1.1,dt))pauseCompanionPath(c);
  return true;
}
function guideCompanion(c,dt,pd){
  const w=c.w,d=c.dest;
  if(d.poi&&(c.doorVersion===undefined||c.doorVersion!==world.bseq&&dist(w.x,w.y,d.poi.x,d.poi.y)<120)){
    c.doorVersion=world.bseq;
    const door=window.cityNearbyPlaces?.approach({...d.poi,door:true,venue:d.poi});
    if(door&&(d.x!==door.x||d.y!==door.y)){d.x=door.x;d.y=door.y;c.route=null;c.plan=null;}
  }
  c.atDoor=dist(w.x,w.y,d.x,d.y)<.22;
  if(c.atDoor&&dist(player.x,player.y,d.x,d.y)<.95&&(!d.poi||poiDist(d.poi,player.x,player.y)<11)&&companionPassage(player.x,player.y,d.x,d.y)){
    c.arrived=true;player.escort=false;c.trail=null;
    if(d.guest&&typeof guestEnter==='function')guestEnter();
    else if(c.autoIn)enterHangout();
    else addEvent(`Вы с ${w.p.name} пришли: ${qName(d.n)}`,'say');
    return;
  }
  c.waiting=pd>6||c.atDoor;
  if(c.blocked||c.waiting||c.joinPlan)return;
  if(!c.route){
    c.plan??=companionPath(w.x,w.y,d.x,d.y);
    const result=c.plan.next();
    if(!result.done)return;
    c.plan=null;c.route=result.value;c.ri=0;
  }
  if(!c.route){pauseCompanionPath(c);return;}
  while(c.ri<c.route.length&&dist(w.x,w.y,...c.route[c.ri])<.12)c.ri++;
  const next=c.route[c.ri];
  if(!next)return;
  const oldX=w.x,oldY=w.y;
  if(!stepTo(w,next,WALK_SPEED*.9,dt)){
    if(!c.repairs){c.repairs=1;c.route=null;return;}
    pauseCompanionPath(c);return;
  }
  if(w.x===oldX&&w.y===oldY)return;
  if(player.escort&&c.trail){
    const last=c.trail[c.trail.length-1];
    if(!last||dist(...last,w.x,w.y)>.75||dist(w.x,w.y,...next)<.22)c.trail.push([w.x,w.y]);
  }else c.trail=null;
}

function updateCompanion(dt){if(!companion)return;const c=companion,w=c.w;c.t+=dt;
  if(w.state==='hurt'||w.bus){stopCompanion(true);return;}
  if(player.state==='hurt'||chatNpc||player.busy||player.talkTarget===w)return;
  if(player.vehicle&&c.homeVisit&&typeof isLightVehicle==='function'&&isLightVehicle(player.vehicle.kind)){w.inside=false;w.x=player.x-player.hx*1.15+(-player.hy)*0.55;w.y=player.y-player.hy*1.15+player.hx*0.55;w.hx=player.hx;w.hy=player.hy;
    if(c.toldRide!==player.vehicle.kind){c.toldRide=player.vehicle.kind;addEvent(`${w.p.name} едет с вами на ${player.vehicle.spec.word}`,'say');}updateCompBox();return;}
  if(player.inside||player.bus||(player.vehicle&&player.vehicle.kind!=='scooter'&&player.vehicle.kind!=='bike')){if(c.homeVisit&&!w.inside&&(player.bus||player.vehicle))addEvent(`${w.p.name} едет с вами`,'say');w.inside=true;c.route=null;c.trail=null;c.plan=null;c.joinPlan=null;updateCompBox();return;}
  if(w.inside){if(c.staysInRoom&&!player.inside){updateCompBox();return;}w.inside=false;const sp=[player.x-player.hx*1.5,player.y-player.hy*1.5];w.x=sp[0];w.y=sp[1];w.cwps=null;}
  // игрок уехал далеко (машина, автобус, самокат) — житель «догоняет»
  if((c.mode!=='go'||c.arrived)&&dist(w.x,w.y,player.x,player.y)>70){const n=nearestNode(player.x,player.y,world.pedAdj,120);if(n>=0){const sp=sidewalkPos(n);w.x=sp[0];w.y=sp[1];w.node=n;w.cwps=null;c.route=null;}}
  const look=()=>{const dx=player.x-w.x,dy=player.y-w.y,L=Math.hypot(dx,dy)||1;w.hx=dx/L;w.hy=dy/L;};
  let T,stop=1.8;const pd=dist(w.x,w.y,player.x,player.y);
  if(c.mode==='go'&&c.dest&&!c.arrived){
    guideCompanion(c,dt,pd);updateCompBox();return;}
  else{T=[player.x-player.hx*1.6,player.y-player.hy*1.6];if(pd<2.6)T=null;}
  if(!T||dist(w.x,w.y,T[0],T[1])<stop){look();updateCompBox();return;}
  const spd=pd>6?WALK_SPEED*1.15:WALK_SPEED*0.9;   // идёт следом и догоняет
  if(dist(w.x,w.y,T[0],T[1])<30&&clearLine(w.x,w.y,T[0],T[1])){w.cwps=null;stepTo(w,T,spd,dt);}
  else{w.repath-=dt;if(w.repath<=0){w.repath=6;const s=nearestNode(w.x,w.y,world.pedAdj,120),g=nearestNode(T[0],T[1],world.pedAdj,120);const path=astar(world.pedAdj,s,g,pedCost);w.cwps=path?pathToWaypoints(path,world.pedAdj,'ped'):null;if(w.cwps){w.cwps.push(T);let bi=0,bd=1e9;for(let i=0;i<Math.min(6,w.cwps.length);i++){const d=dist(w.x,w.y,w.cwps[i][0],w.cwps[i][1]);if(d<bd){bd=d;bi=i;}}w.wi=bd<8?bi+1:bi;}else w.wi=0;}
    if(w.cwps&&w.wi<w.cwps.length){const q=w.cwps[w.wi];if(dist(w.x,w.y,q[0],q[1])<0.8)w.wi++;else stepTo(w,q,spd,dt);}else stepTo(w,T,spd,dt);}
  updateCompBox();}
function enterHangout(){const c=companion;if(!c||!c.dest||c.knock)return;c.knock=true;c.autoIn=false;player.escort=false;player.waypoints=null;
  const poi=c.dest.poi||{};let kind=poi.t==='pub'?'bar':(poi.t||'cafe');
  if(!/^(cafe|bar|shop|bank|office|theatre|museum|hotel|pharmacy|hospital|university|library|worship|police|market|school|prosecutor)$/.test(kind))kind='cafe';
  const key=poiKey(poi),closed=closedAction(poi,key);
  if(closed){closed.run();return;}
  const src={kind,name:c.dest.n,key,x:player.x,y:player.y,venueAt:poi,together:true,st:poi.st||''};
  venueDoor('Зайти вместе',src).run();
}
function stepTo(w,target,speed,dt){
  const dx=target[0]-w.x,dy=target[1]-w.y,d=Math.hypot(dx,dy);
  if(d<.01)return true;
  const step=Math.min(d,speed*dt),hx=dx/d,hy=dy/d,nx=w.x+hx*step,ny=w.y+hy*step;
  if(blockedStep(w.x,w.y,nx,ny)||inWater(nx,ny))return false;
  w.hx=hx;w.hy=hy;
  if(unsafeStep(w.x,w.y,nx+hx*1.2,ny+hy*1.2))return true;
  w.x=nx;w.y=ny;w.phase+=dt*(w===player?12:8);
  if(w===player)player.stepping=true;
  return true;
}
// при входе в помещение спутник заходит следом и садится рядом
function companionEnter(it){if(!companion)return;const w=companion.w;if(it.npcs.some(n=>n.companionOf===w))return;
  let x=it.w/2+1,y=it.h-1.6;const free=it.furn.find(f=>f.spot==='table'&&!f.taken&&!f.comp);if(free){x=free.x+1.05;y=free.y;}
  const npc={p:w.p,x,y,hx:-1,hy:0,seated:!!free,phase:0,role:w.role,isInterior:true,state:'idle',memory:w.p.memory,companionOf:w,tableF:free||null};it.npcs.push(npc);if(free)free.comp=npc;
  const eat=free&&MENU[it.kind];addEvent(`${w.p.name} заходит с вами${eat?' и занимает столик — подходите, закажем':''}`,'say');
  if(eat){const t=pick(['Я тут столик заняла, иди сюда!','Садись, я место заняла.','Вот свободный столик, давай сюда!']);npc.say={t:w.p.female?t:t.replace('заняла','занял'),ttl:6};}}
function companionContext(w){const ww=w.companionOf||w;if(!companion||companion.w!==ww)return '';const c=companion;
  if(w.isInterior&&interior){
    const table=w.tableF;
    let place='Вы вместе в «'+interior.name+'».';
    if(interior.kind==='home'){
      place='Вы в квартире собеседника.';
      if(w.seated&&interior.furn?.some(f=>f.t==='sofa'&&dist(w.x,w.y,f.x,f.y)<1.6))place+=' Вы сидите на диване.';
      if(w.p.homeWhy==='repair')place+=' Собеседник просил помочь с ремонтом.';
    }else if(interior.kind==='hotelroom')place='Вы в номере гостиницы «'+interior.name+'».';
    if(table?.ordered)place+=' За вашим столиком уже заказали: '+table.ordered+'.';
    else if(table&&w.seated)place+=' Ты за столиком, заказа ещё нет.';
    return ' '+place;
  }
  return c.dest&&!c.arrived?` Ты сейчас идёшь вместе с собеседником в ${qName(c.dest.n)}.`:' Ты сейчас гуляешь вместе с собеседником.';}
function drawCompanionMark(toS,z){if(!companion||companion.w.inside||player.inside)return;const w=companion.w;const [sx,sy]=toS(w.x,w.y);
  ctx.save();ctx.strokeStyle='rgba(43,176,98,.9)';ctx.lineWidth=2;ctx.setLineDash([3,3]);ctx.beginPath();ctx.arc(sx,sy,Math.max(1.3*z,9),0,TAU);ctx.stroke();ctx.setLineDash([]);
  ctx.font='600 11px "IBM Plex Sans",system-ui';ctx.textAlign='center';ctx.fillStyle='rgba(20,30,26,.85)';const t='🤝 '+w.p.name;const tw=ctx.measureText(t).width+12;rrect(ctx,sx-tw/2,sy+Math.max(1.3*z,9)+4,tw,17,6);ctx.fill();ctx.fillStyle='#fff';ctx.fillText(t,sx,sy+Math.max(1.3*z,9)+13);
  const c=companion;if(c.dest&&!c.arrived){const [dx,dy]=toS(c.dest.x,c.dest.y);if(dx>0&&dx<W&&dy>0&&dy<H){ctx.fillStyle='rgba(43,176,98,.95)';ctx.beginPath();ctx.arc(dx,dy,7,0,TAU);ctx.fill();ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(dx,dy,3,0,TAU);ctx.fill();}
    else{const ax=dx-W/2,ay=dy-H/2,an=Math.atan2(ay,ax);ctx.translate(clamp(W/2+Math.cos(an)*(W/2-40),30,W-30),clamp(H/2+Math.sin(an)*(H/2-100),110,H-110));ctx.rotate(an);ctx.fillStyle='rgba(43,176,98,.95)';ctx.beginPath();ctx.moveTo(14,0);ctx.lineTo(-6,-8);ctx.lineTo(-6,8);ctx.closePath();ctx.fill();}}
  ctx.restore();}
// один вызов: реплика жителя + что он решил сделать
async function npcThink(w,extra,signal){
  // Keep the most recent exchanges and the last question in full. Older prose cannot bury it.
  const text=npcLastUser(w),mem=w.p.memory.slice(-9);
  if(!text||signal?.aborted)throw new Error('No active turn');
  const current=npcMovement(w,text);
  const target=current?.place;
  const asData=(value,n)=>String(value||'').replace(/\s+/g,' ').slice(0,n).trim();
  const scene={
    resident:asData(contextForNpc(w),1150),together:asData(companionContext(w),250),
    invitation:target?{action:'go',place:target.n}:current?.action||'none',
    home:typeof guestHomeOk==='function'&&guestHomeOk(w)&&w.p.age>=18,
    channel:extra?'вслух, до 12 слов':'разговор'
  };
  // One decision per reply. A pending question takes precedence over a new story.
  let mode='';
  if(!extra&&!current){
    const life=globalThis.residentLife;
    const advice=life?.advice?.(w,text);
    const episodes=!advice&&life?.offers?.(w,text);
    const direction=!advice&&!episodes&&life?.direction?.(w,text);
    if(advice)mode='advice';
    else if(episodes)mode='episodes';
    else if(direction)mode='direction';
    if(mode)scene[mode]=advice||episodes||direction;
  }
  if(!target&&/рядом|где |куда|мест[аоу]|посовет|пойти|покаж|кафе|гуля|ресторан|кофе|бар |музе|театр|поесть|отдохн/i.test(text)){
    const pos=w.isInterior&&interior?.ret?interior.ret:w;
    const kinds=npcPlaceKind(npcWords(text));
    const near=placesNear(pos.x,pos.y,950,32).filter(p=>w.p.age>=18||!['bar','pub','nightclub','club'].includes(p.t));
    if(kinds)near.sort((a,b)=>Number(kinds.includes(b.t))-Number(kinds.includes(a.t)));
    scene.near=near.slice(0,6).map(p=>[p.n.slice(0,60),POI_RU[p.t]||p.t,Math.round(dist(p.x,p.y,pos.x,pos.y))]);
  }
  const turns=mem.slice(0,-1).map(m=>({role:m.role,content:asData(m.content,220)})).filter(m=>m.content);
  if(turns[0]?.role==='assistant')scene.lastOpening=turns.shift().content;
  const field=mode==='episodes'?'beat':mode;
  turns.push({role:'user',content:'Сцена: '+JSON.stringify(scene)+'\n'+
    (extra?asData(extra,130)+'\n':'')+
    (current?.action==='go'||current?.action==='follow'?'Реши по характеру, принять ли приглашение. При согласии используй точные action и place приглашения, при отказе none. ':'Не начинай новую прогулку. ')+
    'JSON {reply,action,place'+(field?','+field:'')+'}. Последняя реплика игрока: '+JSON.stringify(text.slice(0,240))});
  const result=await sampleFn.json(turns,{kind:'dialogue',cache:false,modelTier:'quick',signal,...(mode?{[mode]:true}:{})});
  if(signal?.aborted||!result||typeof result.reply!=='string')throw new Error('No reply');
  const reply=(typeof modClean==='function'?modClean(result.reply):result.reply).replace(/\s+/g,' ').trim();
  if(!/[\p{L}\d]/u.test(reply)||reply.length>380)throw new Error('Bad reply');
  const action=['follow','go','stop'].includes(result.action)||result.action==='home'&&scene.home?result.action:'none';
  const place=action==='go'&&typeof result.place==='string'?result.place.slice(0,80):'';
  const safe=npcTurnAction(w,text,{reply,action,place});
  if(result.action==='none'&&safe.action==='none'){
    if((result.beat==='a'||result.beat==='b')&&scene.episodes?.[result.beat])safe.beat=result.beat;
    if((result.advice==='first'||result.advice==='second')&&scene.advice?.[result.advice])safe.advice=result.advice;
    if((result.direction==='personal'||result.direction==='circle')&&scene.direction?.[result.direction])safe.direction=result.direction;
  }
  // A stale or invented destination is not a second choice for the player.
  if(action==='go'&&safe.action!=='go')return npcSays('Давай сначала уточним, куда именно ты хочешь пойти.');
  return safe;
}
function npcWords(value){
  return String(value||'').toLowerCase().replace(/ё/g,'е').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
}
function npcSays(reply,sure=true){return {reply,action:'none',place:'',sure};}
function npcDeclines(text){
  const t=npcWords(text);
  return /^(нет|неа|не сейчас|в другой раз|не хочу|не надо)( |$)/.test(t)||
    /(?:^| )(?:я передумал[аи]?|передумал[аи]? идти|никуда не|не (?:пойду|пойдем|поеду|поедем|пошли|идем|надо идти|сегодня|хочу (?:идти|ехать|в|к|на)|иди за мной)|оставь меня|отстань|не трогай меня)(?: |$)/.test(t)||
    /^(?:стоп|стой|остановись|остановимся|хватит|отмена|передумал[аи]?)(?: |$)/.test(t);
}
function npcFarewell(t){
  return /^(?:ну |ладно |все )?(?:пока(?: пока)?|до (?:свидания|завтра|встречи|скорого)|мне пора|бывай|прощай)(?:$| (?:увидимся|до завтра|спасибо|мне пора|до встречи)$)/.test(t);
}
function npcLastUser(w){
  const memory=w?.p?.memory||[];
  for(let i=memory.length-1;i>=0;i--)if(memory[i].role==='user')return memory[i].content;
  return '';
}
function npcPreviousOffer(w,text){
  const memory=w?.p?.memory||[];
  let i=memory.length-1;
  if(memory[i]?.role==='user'&&npcWords(memory[i].content)===npcWords(text))i--;
  if(memory[i]?.role!=='assistant')return '';
  const line=npcWords(memory[i].content);
  if(typeof GUEST!=='undefined'&&typeof guestFolk==='function'){
    const f=guestFolk(w);
    if(f&&GUEST.invited===f.id&&line===npcWords(guestData(f.id)?.invite?.line))return 'Заходи ко мне в гости';
  }
  if(npcDeclines(line)||!/(?:^| )(?:хочешь (?:покажу|провожу|сходим|зайдем|пройдемся)|могу проводить|может сходим|айда|пойдем|пошли|заходи ко мне|приглашаю|присоединишься)(?: |$)/.test(line))return '';
  return memory[i].content;
}
function npcNearby(w){
  const base=w.isInterior&&interior?.ret?interior.ret:w;
  const x=base.x??player.x,y=base.y??player.y;
  const places=placesNear(x,y,1500,400);
  for(const s of world.squares||[])if(s.n&&dist(x,y,s.x,s.y)<1500)places.push(s);
  if(world.kremlin&&dist(x,y,world.kremlin.x,world.kremlin.y)<1500)places.push({...world.kremlin,n:'Казанский Кремль'});
  return places;
}
const NPC_VENUES=[
  [/^(бар|бары|бара|баре|бару|паб|пабе|пиво|пива|пиву|пивка|пивом|коктейль|клуб|клубе)$/,['bar','pub','nightclub','club']],
  [/^(кафе|кофейню|кофе|чай|чая|чаю|завтрак|обед|ужин|поесть|перекусить|ресторан|ресторане)$/,['cafe','restaurant','market']],
  [/^аптек[ауеи]?$/,['pharmacy']],[/^музе[йеяю]$/,['museum']],[/^библиотек[ауеи]?$/,['library']],
  [/^(вуз|кфу|универ|университет)$/,['university']],[/^театр[аеу]?$/,['theatre']],
  [/^(магазин[аеу]?|продуктами)$/,['shop']],[/^(рынок|рынке|базар)$/,['market']],
  [/^(больниц[ауе]|поликлиник[ауе])$/,['hospital']],[/^банк[аеу]?$/,['bank']]
];
function npcPlaceKind(t){return NPC_VENUES.find(([match])=>t.split(' ').some(word=>match.test(word)))?.[1];}
function npcVenue(w,text){
  const t=npcWords(text),near=npcNearby(w),tokens=' '+t+' ';
  let named=null,best=0;
  // Match a whole name, including common inflected endings ("Сказка" → "Сказку").
  for(const p of near){
    const name=npcWords(p.n),forms=[name];
    if(name.length>3&&/[ая]$/.test(name))forms.push(name.slice(0,-1)+(name.endsWith('я')?'ю':'у'),name.slice(0,-1)+'е');
    if(name.length<=best||(!name.includes(' ')&&npcPlaceKind(name)))continue;
    if(forms.some(f=>tokens.includes(' '+f+' '))){best=name.length;named=p;}
  }
  if(named)return named;
  const quote=String(text).match(/[«"]([^»"]+)[»"]/);
  const target=quote?npcWords(quote[1]):t.match(/(?:^| )(?:в|на|до) (.+)$/)?.[1];
  if(target){
    const name=target.replace(/^(?:бар|кафе|ресторан|музей|клуб|магазин) /,'').replace(/ (?:вместе|с тобой|рядом)$/,'');
    if(name.length>=4){
      const suffix=near.find(p=>npcWords(p.n).endsWith(' '+name));
      if(suffix)return suffix;
    }
    if(quote||(!npcPlaceKind(name)&&!['ближайшее кафе','гости'].includes(name)))return null;
  }
  const kinds=npcPlaceKind(t);
  return kinds?near.find(p=>kinds.includes(p.t))||null:null;
}
function npcTripRequest(text){
  const t=npcWords(text);
  if(npcDeclines(t)||/(?:^| )(?:если|потом|завтра|не|когда нибудь|без меня|зачем|почему)(?: |$)/.test(t))return false;
  return /^(?:(?:ну|слушай|а|тогда|может|вместе|да|давай|давайте) )*(?:пойдем(?:те)?|идем|пошли|поедем|поехали|погнали|выезжаем|сходим|зайдем|заходи|приглашаю|забирайся|айда|снимем|заселимся|попаримся)(?: |$)/.test(t)||/^давай(?:те)? (?:в|ко мне|на) /.test(t);
}
function npcMovement(w,text){
  const name=npcWords(w.p?.name),words=npcWords(text);
  const t=name&&words.startsWith(name+' ')?words.slice(name.length+1):words;
  if(npcFarewell(t))return {action:'stop'};
  if(npcDeclines(t)){
    const travel=/останов|отстань|передумал|не трогай|оставь меня|пойд|поед|идти|иди за мной|никуда|^(стоп|стой|отмена)(?: |$)/.test(t);
    return {action:travel||npcPreviousOffer(w,text)?'stop':'decline'};
  }
  // Questions about someone's plans or a place are not invitations to travel.
  if(/^(?:а |скажи |подскажи )?(?:где|куда|когда|почему|зачем|кто|как|что|сколько|знаешь|покажи|расскажи)(?: |$)/.test(t))return null;
  if(/^(?:да |ну )?(?:да|ага|угу|ок|окей|хорошо|ладно|давай|го|конечно|с удовольствием|хочу|зайду|пошли|пойдем)$/.test(t)){
    const offer=npcPreviousOffer(w,text);
    if(!offer)return null;
    const words=npcWords(offer);
    if(/(?:ко мне|у меня дома|к себе в гости)/.test(words))return {action:'home'};
    const place=npcVenue(w,offer);
    return place?{action:'go',place,acceptedOffer:true}:null;
  }
  const invite=/^(?:(?:ну|слушай|а|тогда|может|давай|давайте|вместе|да|пожалуйста) )*(?:пойдем(?:те)?|пошли(?:те)?|идем(?:те)?|погнали|поехали|сходим|зайдем|заглянем|выпьем|поужинаем|пообедаем|прогуляемся|пройдемся|погуляем|проводи(?:те)?|проведешь|проведите|приглашаю|заходи(?:те)?|приходи(?:те)?|иди|следуй|айда|го|(?:ты )?(?:пойдешь со мной|хочешь (?:пойти|сходить|зайти|прогуляться)))(?= |$)/.test(t)||
    /^(?:давай(?:те)? |может )?(?:по (?:пиву|пивку)|выпьем кофе)(?: |$)/.test(t)||
    /^(?:давай|давайте) (?:в|на|ко|к|за|по) /.test(t);
  if(!invite||/(?:^| )(?:если|потом|завтра|когда нибудь|не будем|без меня|почему|и что|и как)(?: |$)/.test(t))return null;
  if(/(?:^| )(?:ко мне(?: домой| в гости)?|домой ко мне|домой|ко мне на чай)(?: |$)/.test(t)&&!/(?:к тебе|у тебя)/.test(t))return {action:'follow',host:true};
  if(/(?:^| )(?:к тебе(?: в гости| домой)?|к себе домой)(?: |$)/.test(t))return {action:'home'};
  const place=npcVenue(w,text);
  if(place)return {action:'go',place,alcohol:/(?:^| )(?:пив[оау]|пивку|пивка|вин[оа]|водк[ау]|алкоголь)(?: |$)/.test(t)};
  if(npcPlaceKind(t)||/(?:^| )(?:в|на|до) /.test(t))return {action:'unknown'};
  if(/(?:со мной|за мной|прогуляемся|пройдемся|погуляем|вместе|по городу)/.test(t))return {action:'follow'};
  return null;
}
function npcBound(w,intent){
  const block=globalThis.residentLife?.boundary(w);
  if(block&&intent.action!=='stop')return block;
  const privateVisit=intent.host||intent.action==='home';
  const nightlife=intent.alcohol||['bar','pub','club','nightclub','stripclub'].includes(intent.place?.t);
  if((privateVisit||nightlife)&&!(Number(w.p?.age)>=18))return privateVisit?'Давай лучше увидимся в городе.':'Давай лучше в кафе, без алкоголя.';
  if(/^(?:police|guard|staff)$/.test(w.role||'')&&intent.action!=='stop')return 'Я сейчас на работе. Дорогу могу подсказать отсюда.';
  if(intent.action==='home'&&(typeof guestHomeOk!=='function'||!guestHomeOk(w)))return 'Сегодня гостей не жду. Давай побудем здесь.';
  if(intent.place&&w.isInterior&&interior&&npcWords(interior.name)===npcWords(intent.place.n))return 'Мы уже в «'+interior.name+'».';
  return '';
}
function npcTurnAction(w,text,r){
  if(!r)return r;
  const t=npcWords(text);
  if((!r.action||r.action==='none')&&!npcDeclines(t)&&!npcFarewell(t))return r;
  const intent=npcMovement(w,text);
  if(intent?.action==='stop')return {...r,reply:npcFarewell(t)?'До встречи!':'Хорошо, никуда не идём.',action:'stop',place:''};
  if(!r.action||r.action==='none')return r;
  const deny=()=>{
    const promisesTrip=/(?:^| )(?:я иду|иду с тобой|я поведу|пойдем|пошли|выходим|покажу дорогу)(?: |$)/.test(npcWords(r.reply));
    const clarify=intent?.place?'Ты про «'+intent.place.n+'»?':'Я слушаю.';
    return {...r,reply:promisesTrip?clarify:r.reply,action:'none',place:''};
  };
  if(!intent||intent.action==='unknown'||intent.action==='decline')return deny();
  if(r.action==='stop')return deny();
  const refusal=npcBound(w,intent);
  if(refusal)return {...r,reply:refusal,action:'none',place:''};
  if(npcDeclines(r.reply)||/(?:^| )(?:я занята?|не могу|не получится)(?: |$)/.test(npcWords(r.reply)))return deny();
  if(intent.action!==r.action)return deny();
  // Never substitute a different destination, even if it is also on the map.
  if(intent.action==='go'&&npcWords(intent.place.n)!==npcWords(r.place))return deny();
  return {...r,place:intent.place?.n||''};
}
function scriptedThink(w,text){
  const t=npcWords(text),p=w.p||{};
  if(!t)return null;
  const intent=npcMovement(w,text);
  if(intent){
    if(intent.action==='decline')return npcSays('Хорошо.',t.split(' ').length<=4);
    if(intent.action==='stop')return {...npcSays(npcFarewell(t)?'До встречи!':'Хорошо, никуда не идём.'),action:'stop'};
    if(intent.action==='unknown')return npcSays('Не вижу этого места поблизости. Как оно называется на карте?');
    const refusal=npcBound(w,intent);if(refusal)return npcSays(refusal);
    // Именной житель может принять или отклонить приглашение. Подтверждённый маршрут повторно не обсуждаем.
    const choose=!!(w.folk||p.folk)&&!w.isInterior&&!w.companion&&!intent.host&&
      !intent.acceptedOffer&&!/^(?:покажи|проводи|веди)(?: |$)/.test(t);
    if(intent.action==='go')return {...npcSays('Знаю место — «'+intent.place.n+'». Пойдём, покажу дорогу!',!choose),action:'go',place:intent.place.n};
    if(intent.action==='home')return {...npcSays('Заходи ко мне на чай. Пойдём, покажу подъезд.'),action:'home'};
    return {...npcSays(intent.host?'Давай, зайду к тебе.':'Давай, я с тобой.',!choose),action:'follow'};
  }
  if(w.isInterior&&interior&&/^(?:а )?(?:где мы|мы где|мы в кафе|мы дома)$/.test(t))return npcSays('Мы в «'+interior.name+'».');
  if(w.tableF&&/^(?:а )?что (?:мы |у нас )?(?:уже )?(?:заказали|в заказе)$/.test(t))return npcSays(w.tableF.ordered?'У нас '+w.tableF.ordered+'.':'Мы пока ничего не заказали.');
  if(/^(?:а |подскажи |скажи |покажи )?(?:где|куда)(?: |$)|^покажи (?:дорогу|путь)(?: |$)/.test(t)&&
     t.split(' ').length<=12&&!/(?:^| )(?:почему|зачем|помнишь|думаешь|расскажи|ты|вы|тебя|твой|любишь|впервые|и как|и что)(?: |$)/.test(t)){
    const own=companion&&(companion.w===w||companion.w===w.companionOf);
    if(own&&companion.dest&&!companion.arrived&&/куда (?:мы |сейчас )?идем/.test(t))return npcSays('Мы идём в '+qName(companion.dest.n)+'.');
    const place=npcVenue(w,text);
    if(place)return npcSays('Рядом '+qName(place.n)+'. Хочешь, покажу дорогу?');
    if(/^(?:а )?куда (?:мы )?идем$/.test(t))return npcSays('Мы пока никуда не собирались. Куда хочешь?');
    if(npcPlaceKind(t))return npcSays('Такого места рядом я не вижу.');
  }
  if(/^(?:привет|приветствую|здравствуйте|здравствуй|здорово|салам|исенме|хай|добрый (?:день|вечер)|доброе утро)$/.test(t)){
    const met=p.memory?.some(m=>m.role==='assistant')||typeof folkOf==='function'&&folkOf(w)?.met>1;
    if(!met)return npcSays('Привет! Я '+p.name+'.');
    const name=typeof player!=='undefined'&&player.name&&player.name!=='Гость'?', '+player.name:'';
    const again='Привет'+name+'! '+(p.female?'Рада':'Рад')+' снова тебя видеть.';
    return npcSays(p.memory?.filter(m=>m.role==='assistant').at(-1)?.content===again?'Я здесь, слушаю!':again);
  }
  if(/^(?:как (?:дела|ты|жизнь|настроение)|как у тебя дела)$/.test(t))return npcSays('Настроение '+(p.mood||'нормальное')+'. А у тебя?');
  if(/^(?:как тебя зовут|как зовут|кто ты|ты кто|кем (?:ты )?работаешь|чем (?:ты )?занимаешься)$/.test(t))return npcSays('Я '+p.name+(p.job?', '+p.job:'')+'.');
  if(/^(?:спасибо|большое спасибо|благодарю|рахмат|рәхмәт)$/.test(t))return npcSays('Пожалуйста.');
  if(/^(?:какая (?:сегодня |сейчас )?погода|как погода)$/.test(t)&&typeof weatherText==='function')return npcSays('Сейчас '+weatherText()+'.');
  if(/^(?:да|ок|хорошо|ладно|конечно|ага|угу)$/.test(t))return npcSays('Хорошо.');
  return npcSays('Я слушаю. Расскажешь подробнее?',false);
}
function playerAskedHome(w){const t=npcWords(npcLastUser(w));return /ко мне|домой/.test(t)&&!!npcMovement(w,t)?.host;}
function homeReason(w){const t=npcWords(npcLastUser(w));if(/раковин|кран|сифон|ремонт/.test(t))return 'repair';if(/чай|кофе/.test(t))return 'tea';return 'visit';}
function homeDeal(w,reply,act){return playerAskedHome(w)&&!npcBound(w,{action:'follow',host:true})&&!npcDeclines(reply)&&
  (act?.action==='follow'||/(?:^| )(?:зайду|согласна|согласен|приду)(?: |$)/.test(npcWords(reply)));}
function syncChatGo(){const b=$('#chatGo');if(!b)return;const w=typeof chatNpc!=='undefined'?chatNpc:null;const on=!!(w&&w.p&&w.p.homeOffer&&!(player.inside&&interior&&(interior.kind==='home'||interior.kind==='hotelroom')));b.hidden=!on;if(on)b.textContent=player.home?'Поехать домой':'Указать дом';}
function noteHomeOffer(w,reply,act){if(!w?.p)return;if(!homeDeal(w,reply,act)){if(w.p.homeOffer){w.p.homeOffer=false;syncChatGo();}return;}if(companion&&companion.homeVisit)return;w.p.homeOffer=true;w.p.homeWhy=homeReason(w);syncChatGo();
  appendMsg('sys',player.home?'Договорились. Кнопка «Поехать домой» — потом пешком, самокат, такси или автобус.':'Договорились, но дома ещё нет. Нажми «Указать дом» и ткни жилой дом на карте — иначе ехать некуда. Потом сразу выберем дорогу.');}
function pressGoHome(){const w=typeof chatNpc!=='undefined'?chatNpc:null;if(!w?.p?.homeOffer)return;
  const who=companionWalker(w);
  if(!who){setHint('Сначала выйдите на улицу вместе');return;}
  if(!player.home){pendingHomeWho=who;if(typeof closeChat==='function')closeChat();pickingHome=true;if(typeof canvas!=='undefined')canvas.style.cursor='crosshair';setHint('Нажми на жилой дом — он станет твоим, и сразу поедете');addEvent(`${who.p.name} ждёт: укажи, где твой дом`,'say');return;}
  w.p.homeOffer=false;syncChatGo();walkHomeTogether(who);}
let pendingHomeWho=null;
function pendingHomeGo(){const who=pendingHomeWho;if(!who||!player.home)return;pendingHomeWho=null;if(who.p)who.p.homeOffer=false;setTimeout(()=>{if(player.home)walkHomeTogether(who);},350);}
function paintHomeTogether(it){if(!it||!companion)return;const bg=shotImg.homeSofa||shotImg.home;const who=companion.w;const cnv=document.createElement('canvas');cnv.width=1280;cnv.height=720;const g=cnv.getContext('2d');
  if(bg&&bg.complete&&bg.width){const s=Math.max(1280/bg.width,720/bg.height),dw=bg.width*s,dh=bg.height*s;g.drawImage(bg,(1280-dw)/2,(720-dh)/2,dw,dh);}
  else{g.fillStyle='#241c16';g.fillRect(0,0,1280,720);if(bg&&!bg._wait){bg._wait=1;bg.addEventListener('load',()=>paintHomeTogether(it),{once:true});}}
  g.fillStyle='rgba(12,10,8,.18)';g.fillRect(0,0,1280,720);
  const faces=[{name:player.name||'Вы',img:player.avatarImg},{name:who.p.name,img:typeof npcFaceImg==='function'?npcFaceImg(who.p):null}];
  faces.forEach((m,i)=>{const x=i?860:420,y=268,r=92;g.save();g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.clip();
    if(m.img&&m.img.width)g.drawImage(m.img,x-r,y-r-6,r*2,r*2);else{g.fillStyle=i?'#3a4a68':'#2c6a4e';g.fillRect(x-r,y-r,r*2,r*2);g.fillStyle='#fff';g.font='700 64px sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillText((m.name||'?')[0],x,y);}
    g.restore();g.strokeStyle='#fff';g.lineWidth=5;g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.stroke();g.font='600 28px "IBM Plex Sans",sans-serif';g.fillStyle='#fff';g.textAlign='center';g.shadowColor='rgba(0,0,0,.75)';g.shadowBlur=8;g.fillText(m.name,x,y+r+36);g.shadowBlur=0;});
  it.photoImg=cnv;if(typeof placeChatLook==='function')placeChatLook();}
(function(){const im=new Image();im.onload=()=>{shotImg.homeSofa=im;};im.src='img/inside/room-sofa.jpg';})();
const chatGoBtn=$('#chatGo');if(chatGoBtn)chatGoBtn.addEventListener('click',pressGoHome);
function agreedRide(dest){if(!dest)return;const far=dist(player.x,player.y,dest.x,dest.y);
  if(far<80){if(!(companion&&companion.mode==='go'&&player.escort)&&typeof startWalkNav==='function')startWalkNav(dest);setHint('Идёте сами. На месте зайдёте, и откроется разговор');return;}
  if(companion){companion.mode='follow';player.escort=false;}
  if(typeof callTaxi==='function'&&callTaxi(dest)){setHint('Такси само подъедет. Сядете и доедете, на месте откроется разговор');return;}
  if(typeof startWalkNav==='function')startWalkNav(dest);}
function walkHomeTogether(who){if(!who||who.isInterior||!player.home)return null;startCompanion(who,'follow',null,true);const c=companion;if(!c||c.w!==who)return null;
  const b=player.home;let x=b.cx,y=b.cy;if(typeof inBuilding==='function'&&inBuilding(x,y)&&typeof toSidewalk==='function'){const q=toSidewalk(x,y);if(q){x=q[0];y=q[1];}}
  const street=typeof nearestRoadName==='function'?(nearestRoadName(b.cx,b.cy)||''):'';
  c.mode='follow';c.dest={x,y,n:street?('Дом · '+street):'Домой',host:true};c.homeVisit=true;c.route=null;c.arrived=false;c.toldRide=null;player.escort=false;
  if(typeof closeChat==='function'&&typeof chatNpc!=='undefined'&&chatNpc)closeChat();
  addEvent(`🏠 ${who.p.name} едет с вами домой${street?' · '+street:''}. Маршрут уже построен`,'say');
  if(typeof agreedRide==='function')agreedRide(c.dest);updateCompBox();
  return `${who.p.name} едет с вами домой`;}
function maybeEnterHomeTogether(){const c=companion;if(!c||!c.homeVisit||!player.home||player.inside||player.vehicle||player.bus)return false;
  const b=player.home,reach=Math.max(28,(b.bb&&b.bb[2]-b.bb[0])/2+12||0,(b.bb&&b.bb[3]-b.bb[1])/2+12||0);
  if(dist(player.x,player.y,b.cx,b.cy)>reach)return false;c.homeVisit=false;c.arrived=true;
  enterInterior({kind:'home',name:typeof housingHomeName==='function'?housingHomeName():'Ваша квартира',key:typeof housingHomeKey==='function'?housingHomeKey():'home',x:player.x,y:player.y,together:true});
  if(c.w.p)c.w.p.homeOffer=false;if(typeof paintHomeTogether==='function')paintHomeTogether(interior);if(typeof syncChatGo==='function')syncChatGo();return true;}
function companionWalker(w){
  if(!w.isInterior)return w;
  if(!interior?.ret||!interior.npcs?.includes(w))return null;
  if(w.companionOf)return w.companionOf;
  const f=typeof folkOf==='function'?folkOf(w):null;
  let walker;
  if(f){
    if(f.driving)return null;
    folkCancelRoute(f);walker=f.w||folkSpawn(f,interior.ret);
    if(!walker)return null;
    walker.x=interior.ret.x;walker.y=interior.ret.y;walker.folk=f.id;walker.temp=false;f.away=true;
  }else{
    const n=nearestNode(interior.ret.x,interior.ret.y,world.pedAdj,120);
    if(n<0)return null;
    walker=new Walker(w.role==='staff'?'resident':(w.role||'resident'),n);
    walker.p=w.p;walker.temp=true;walkers.push(walker);
  }
  walker.inside=true;w.companionOf=walker;
  return walker;
}
function applyNpcAction(w,r){if(!w?.p||!r)return null;
  // Buttons and routing code also call this with a plain command, without a dialogue reply.
  if(typeof r.reply==='string'||npcLastUser(w))r=npcTurnAction(w,npcLastUser(w),r);
  if(!r||r.action==='none')return null;
  const real=w.companionOf||w;
  if(w.isInterior&&(!interior||!interior.ret||(interior.npcs&&!interior.npcs.includes(w))))return null;
  const homeAsk=playerAskedHome(w)&&(r.action==='follow'||r.action==='home'||r.action==='go');
  if(homeAsk&&!player.home){setHint('Своего дома ещё нет. Выберите его: меню → «Работа и жильё» или анкета района');return `${w.p.name} ждёт, пока вы выберете дом`;}
  if(!homeAsk&&r.action==='home'&&typeof guestGo==='function')return guestGo(w);
  if(homeAsk&&player.home&&r.action==='home')r.action='follow';
  if(r.action==='follow'||r.action==='go'){
    const walker=companionWalker(w);
    if(!walker)return null;
    if(homeAsk)return walkHomeTogether(walker);
    if(r.action==='go'&&companion?.w===real&&!companion.arrived&&companion.dest&&norm(r.place)===norm(companion.dest.n))return null;
    startCompanion(walker,r.action,r.place);
    const c=companion;if(c&&c.dest&&c.dest.poi&&/^(bar|cafe|pub|shop|bank|office|theatre|museum|hotel|pharmacy|hospital|university|library|worship|police|market|school|prosecutor)$/.test(c.dest.poi.t||'')){c.autoIn=true;player.escort=true;if(typeof followPlayer==='function')followPlayer();if(chatNpc)return `Договорились идти в ${qName(c.dest.n)}. Закройте разговор, когда будете готовы идти вместе.`;setHint('Идёте вдвоём. У двери зайдёте сами');}
    return c?(c.dest?`${w.p.name} идёт с вами в ${qName(c.dest.n)}`:`${w.p.name} идёт с вами`):null;}
  if(r.action==='stop'&&companion&&companion.w===real){stopCompanion(true);return `${w.p.name} больше не идёт с вами`;}
  return null;}
