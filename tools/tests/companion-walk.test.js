const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.join(__dirname,'../../site');
const source=name=>fs.readFileSync(path.join(root,'js',name+'.js'),'utf8');
function section(name,start,end){
  const s=source(name),a=s.indexOf(start),b=s.indexOf(end,a);
  assert.ok(a>=0&&b>a);return s.slice(a,b);
}
// The actual pedestrian graph and buildings around the catalogue pin for Штофъ.
function block(){
  const raw=require('../../site/kazan.json'),inside=([x,y])=>Math.abs(x/10+167)<160&&Math.abs(y/10-31)<160;
  const nodes=[],indices=new Map();
  function index(i){if(!indices.has(i)){indices.set(i,nodes.length);nodes.push(raw.nodes[i]);}return indices.get(i);}
  const roads=raw.roads.filter(r=>r.p.some(i=>inside(raw.nodes[i]))).map(r=>({...r,p:r.p.map(index)}));
  const buildings=raw.buildings.filter(b=>b.p.some((x,i)=>i%2===0&&inside([x,b.p[i+1]])));
  return {meta:raw.meta,nodes,roads,buildings,pois:[],routes:[],stops:[]};
}
const map=block();
function city(){
  const elements=new Map(),outputs=[],visits=[];
  function el(id){if(!elements.has(id))elements.set(id,{addEventListener(e,fn){this[e]=fn;}});return elements.get(id);}
  const ctx=vm.createContext({
    document:{querySelector:el,getElementById:el},matchMedia:()=>({matches:false}),Image:class{},
    performance, map,player:{x:0,y:0,hx:1,hy:0,phase:0,state:'ok',energy:100},scene:'city',interior:null,chatNpc:null,
    keys:{},SIT:{speedMul:1},cam:{},weather:{},WALK_SPEED:5,RUN_SPEED:7,KIND_RU:{bar:'бар'},
    ENTERABLE:/^bar$/,addEvent:m=>outputs.push(m),setHint:m=>outputs.push(m),
    initLandmarks(){},closedAction:()=>null,venueDoor:(_,src)=>({run:()=>visits.push(src)}),
    unsafeStep:()=>false,wallBlocks:()=>false,routeTick(){},followPlayer(){},updateTripBox(){},
    walkInputX:()=>0,walkInputY:()=>0,drunkSway:(x,y)=>[x,y,1]
  });
  const run=s=>vm.runInContext(s,ctx);ctx.window=ctx;
  run(source('util'));run(source('world'));run(source('companion'));run(source('nearby-places'));
  for(const [f,a,b] of [
    ['main','function poiBuilding','function kindFromBuilding'],
    ['main','let _water=null','// срезать крюк'],
    ['main','function updatePlayer(dt)','function checkPlayerHit'],
    ['transport','function cancelTrip(silent)','function updateTransport'],
    ['render','const cafeEntryCache','// Четыре общих'],
  ])run(section(f,a,b));
  run("const JOURNEY={resume:{n:'Виртуоз'},rental:null};let taxiCall=null;buildWorld(map);world.squares=[];");
  run(`const coords=world.meta,poi={x:(49.111324-coords.lon0)*coords.mlon,y:-(55.792725-coords.lat0)*coords.mlat,t:'bar',n:'Штофъ'};
    world.pois.push(poi);
    function poisAround(){return world.pois;}
    const w={x:0,y:0,hx:1,hy:0,phase:0,state:'idle',p:{name:'Алия',female:true,age:26,memory:[]}};
    function tick(){updatePlayer(.05);updateCompanion(.05);}
  `);
  return {run,ctx,el,outputs,visits};
}
test('Алия waits through a conversation, walks around the buildings at Штофъ and reaches its outside door with the player',()=>{
  const {run,visits,outputs}=city();
  run(`player.x=-147;player.y=-20;w.x=player.x+1;w.y=player.y;
    player.route={};player.waypoints=[[320,100]];player.navDest={n:'Виртуоз'};player.navPaused=true;
    chatNpc=w;player.busy=true;
    const note=applyNpcAction(w,{action:'go',place:'Штофъ'});
  `);
  assert.equal(run('chatNpc===w'),true);
  assert.match(run('note'),/Закройте разговор/);
  assert.equal(run('!!(player.route||player.waypoints||JOURNEY.resume||player.navDest)'),false);
  run('for(let i=0;i<80;i++)tick()');
  assert.deepEqual([...run('[player.x,player.y,w.x,w.y]')],[-147,-20,-146,-20]);
  assert.equal(run('!!inBuilding(poi.x,poi.y)'),true,'the map pin lies inside a building');
  assert.equal(run('!!inBuilding(player.x,player.y)||!!inBuilding(w.x,w.y)'),false);
  run('chatNpc=null;player.busy=false;');
  assert.equal(run('const entrance=cityNearbyPlaces.approach({...poi,venue:poi});clearLine(player.x,player.y,entrance.x,entrance.y)'),false,'a straight line to the door cuts through the block');
  let maxGap=0;
  for(let i=0;i<2500&&!visits.length;i++){
    const [gap,crossed,jump]=run(`(()=>{const px=player.x,py=player.y,wx=w.x,wy=w.y;tick();
      return [dist(player.x,player.y,w.x,w.y),!!inBuilding(w.x,w.y)||!!inBuilding(player.x,player.y),
        Math.max(dist(px,py,player.x,player.y),dist(wx,wy,w.x,w.y))];})()`);
    assert.equal(crossed,false);assert.ok(jump<.29);maxGap=Math.max(maxGap,gap);
  }
  assert.equal(visits.length,1,JSON.stringify([run('[companion.dest,w.x,w.y,player.x,player.y]'),outputs]));
  assert.equal(visits[0].name,'Штофъ');assert.equal(visits[0].together,true);
  assert.ok(maxGap<6.3);
  assert.ok(run('poiDist(poi,player.x,player.y)<11'));
  assert.ok(run('!inBuilding(companion.dest.x,companion.dest.y)'));
});

test('manual walking, pausing to chat mid-route and resuming on the opposite side of the block',()=>{
  const {run,ctx,el,visits}=city();
  run(`player.x=-225;player.y=58;w.x=-224;w.y=58;applyNpcAction(w,{action:'go',place:'Штофъ'});`);
  assert.equal(run('player.escort'),true);
  ctx.walkInputX=()=>1;
  run('tick()');
  assert.equal(run('player.escort'),false);
  assert.ok(run('player.x>-225'),'manual input moves the player');
  ctx.walkInputX=()=>0;
  run('for(let i=0;i<500;i++)tick()');
  assert.ok(run('dist(w.x,w.y,player.x,player.y)<6.3'));
  const stopped=Array.from(run('[player.x,player.y,w.x,w.y]'));
  run('for(let i=0;i<100;i++)tick()');
  assert.deepEqual(Array.from(run('[player.x,player.y,w.x,w.y]')),stopped);
  assert.equal(visits.length,0);
  el('#compFollow').click();
  run('for(let i=0;i<160;i++)tick(); chatNpc=w;player.busy=true;');
  const mid=Array.from(run('[player.x,player.y,w.x,w.y]'));
  run('for(let i=0;i<100;i++)tick()');
  assert.deepEqual(Array.from(run('[player.x,player.y,w.x,w.y]')),mid);
  run('chatNpc=null;player.busy=false;for(let i=0;i<4500&&!companion.arrived;i++)tick()');
  assert.equal(visits.length,1);
});
test('a blocked entrance produces one message and leaves the player in control',()=>{
  const {run,ctx,outputs,visits}=city();
  run(`player.x=-147;player.y=-20;w.x=-146;w.y=-20;
    cityNearbyPlaces.approach=d=>d;applyNpcAction(w,{action:'go',place:'Штофъ'});
    for(let i=0;i<800;i++)tick();
  `);
  assert.equal(visits.length,0);
  assert.equal(run('player.escort'),false);
  assert.equal(outputs.filter(t=>t.includes('Проход закрыт')).length,1);
  ctx.walkInputX=()=>1;run('tick()');
  assert.ok(run('player.x>-147'));
});
test('asking about a bar suggests a place, and an invitation can start a walk',()=>{
  const {run}=city();
  assert.equal(run("scriptedThink(w,'Где бар?').action"),'none');
  assert.match(run("scriptedThink(w,'Где бар?').reply"),/Штофъ/);
  assert.equal(run("scriptedThink(w,'Ты любишь бары?').action"),'none');
  assert.equal(run("scriptedThink(w,'Пойдём в бар?').action"),'go');
  run("startCompanion(w,'go','Штофъ');w.p.memory=[{role:'user',content:'Пойдём в бар?'}];");
  assert.equal(run("scriptedThink(w,'Куда идём?').action"),'none');
});
