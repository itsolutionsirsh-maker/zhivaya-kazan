// node --test tools/tests/astar.test.js
// Поиск пути (world.js): обычный A* и он же по частям — на решётке с разной ценой улиц; без браузера.
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.resolve(__dirname,'../..');

// решётка W×H узлов с шагом 10 м; часть улиц «большие» (c=3, пешком дороже), часть — тропинки (c=10, дешевле)
function grid(W,H,seed=1){
  const ctx=vm.createContext({document:{querySelector:()=>({addEventListener(){}})},matchMedia:()=>({matches:false}),input:{W,H,seed}});
  for(const f of ['util.js','world.js'])vm.runInContext(fs.readFileSync(path.join(root,'site/js',f),'utf8'),ctx,{filename:f});
  const run=code=>vm.runInContext(code,ctx);
  run(`
    let s=input.seed;const rr=()=>(s=(s*16807)%2147483647)/2147483647;
    world={nodes:[],N:0,g:newGraph(),pedAdj:ADJ_PED,roads:[{c:3,i:0},{c:6,i:1},{c:10,i:2}]};
    for(let y=0;y<input.H;y++)for(let x=0;x<input.W;x++)world.nodes.push([x*10,y*10]);
    world.N=world.nodes.length;graphNodes(world.g,world.N);
    globalThis.id=(x,y)=>y*input.W+x;
    globalThis.link=(a,b,r)=>{const L=dist(...world.nodes[a],...world.nodes[b]);graphEdge(world.g,a,b,L,r,1);graphEdge(world.g,b,a,L,r,1);};
    for(let y=0;y<input.H;y++)for(let x=0;x<input.W;x++){
      if(x+1<input.W&&rr()>0.08)link(id(x,y),id(x+1,y),Math.floor(rr()*3));
      if(y+1<input.H&&rr()>0.08)link(id(x,y),id(x,y+1),Math.floor(rr()*3));}
    // Дейкстра без предела — эталон цены пути
    globalThis.dijkstra=(a,b)=>{const N=world.N,d=new Float64Array(N).fill(Infinity),done=new Uint8Array(N);d[a]=0;
      for(;;){let u=-1,best=Infinity;for(let i=0;i<N;i++)if(!done[i]&&d[i]<best){best=d[i];u=i;}if(u<0)return null;if(u===b)return d[b];done[u]=1;
        for(let e=world.g.eh[u];e>=0;e=world.g.en[e]){const v=world.g.et[e];const nd=d[u]+world.g.el[e]*pedCost(world.roads[world.g.er[e]]);if(nd<d[v])d[v]=nd;}}};
    globalThis.cost=p=>{let c=0;for(let i=1;i<p.length;i++){let best=Infinity;for(let e=world.g.eh[p[i-1]];e>=0;e=world.g.en[e])if(world.g.et[e]===p[i])best=Math.min(best,world.g.el[e]*pedCost(world.roads[world.g.er[e]]));c+=best;}return c;};
  `);
  return run;
}

test('A* находит путь почти по цене Дейкстры, по существующим рёбрам',()=>{
  const run=grid(40,40,7);
  const r=run(`(()=>{const out=[];for(const [a,b] of [[id(0,0),id(39,39)],[id(5,30),id(35,2)],[id(20,0),id(20,39)],[id(0,39),id(39,0)]]){
    const ref=dijkstra(a,b);const p=astar(world.pedAdj,a,b,pedCost);out.push({ref,got:p?cost(p):null,first:p&&p[0]===a,last:p&&p[p.length-1]===b});}return out;})()`);
  for(const o of r){
    if(o.ref===null){assert.equal(o.got,null);continue;}
    assert.ok(o.first&&o.last);
    assert.ok(o.got<=o.ref*1.12+1e-6,`путь ${o.got} против лучшего ${o.ref}`);
  }
});

test('по частям — тот же путь, что и сразу целиком',()=>{
  const run=grid(50,50,3);
  const r=run(`(()=>{const a=id(1,1),b=id(48,47);const whole=astar(world.pedAdj,a,b,pedCost,1e6);
    const job=new Search();job.begin(world.pedAdj,a,b,pedCost,1e6);let res,parts=0;do{res=job.run(50);parts++;}while(res===undefined);
    return {whole:whole.join(','),part:res&&res.join(','),parts};})()`);
  assert.ok(r.parts>5,'поиск должен был пройти в несколько частей');
  assert.equal(r.part,r.whole);
});

test('между частями обычный поиск (жители) не портит дальний',()=>{
  const run=grid(50,50,5);
  const r=run(`(()=>{const a=id(0,0),b=id(49,49);const whole=astar(world.pedAdj,a,b,pedCost,1e6).join(',');
    const job=new Search();job.begin(world.pedAdj,a,b,pedCost,1e6);let res;do{res=job.run(40);astar(world.pedAdj,id(10,40),id(40,10),pedCost);}while(res===undefined);
    return {whole,part:res&&res.join(',')};})()`);
  assert.equal(r.part,r.whole);
});

test('город подгрузил кусок посреди поиска: массивы дорастают, путь находится',()=>{
  const run=grid(30,30,9);
  const r=run(`(()=>{const a=id(0,0),b=id(29,29);const job=new Search();job.begin(world.pedAdj,a,b,pedCost,1e6);let res=job.run(30);
    // новый кусок: 5000 узлов цепочкой от угла (далеко от цели), граф вырос — как addMapPart
    const k=world.N;for(let i=0;i<5000;i++)world.nodes.push([-10-i,0]);world.N=world.nodes.length;graphNodes(world.g,world.N);
    link(a,k,2);for(let i=1;i<5000;i++)link(k+i-1,k+i,2);
    do{res=job.run(30);}while(res===undefined);return {ok:!!res,last:res&&res[res.length-1]===b,len:job.g.length>=world.N};})()`);
  assert.ok(r.ok&&r.last&&r.len);
});

test('предел шагов: null вместо бесконечного поиска; больший предел — находит',()=>{
  const run=grid(60,60,11);
  const r=run(`(()=>{const a=id(0,0),b=id(59,59);return {small:astar(world.pedAdj,a,b,pedCost,50),big:!!astar(world.pedAdj,a,b,pedCost,1e6)};})()`);
  assert.equal(r.small,null);assert.equal(r.big,true);
});

test('нет пути — null; старт и цель совпали — [старт]; нет узла — null',()=>{
  const run=grid(10,10,2);
  const r=run(`(()=>{const k=world.N;world.nodes.push([500,500]);world.N++;graphNodes(world.g,world.N);
    return {none:astar(world.pedAdj,id(0,0),k,pedCost),same:astar(world.pedAdj,3,3,pedCost),bad:astar(world.pedAdj,-1,3,pedCost)};})()`);
  assert.equal(r.none,null);assert.deepEqual([...r.same],[3]);assert.equal(r.bad,null);
});

// Проверяем ходьбу до самой цели, включая физику столкновений. Машины и опьянение выключены.
function walkingMap(map){
  const hint={},ctx=vm.createContext({
    map,performance,document:{querySelector:()=>hint},matchMedia:()=>({matches:false}),
    scene:'city',player:{x:0,y:0,phase:0},chatNpc:null,keys:{},WALK_SPEED:6,
    initLandmarks(){},wallBlocks:()=>false,unsafeStep:()=>false,drunkSway:(x,y)=>[x,y,1],
    walkInputX:()=>0,walkInputY:()=>0,setHint:s=>{hint.textContent=s;},navPause(){ctx.player.navPaused=true;}
  });
  const run=s=>vm.runInContext(s,ctx),read=f=>fs.readFileSync(path.join(root,'site/js',f+'.js'),'utf8');
  run(read('util'));run(read('world'));run('buildWorld(map)');
  const main=read('main');
  for(const [a,b] of [['function walkTo(','const joy='],['function updatePlayer(dt)','function checkPlayerHit(']]){
    const from=main.indexOf(a),to=main.indexOf(b,from);assert.ok(from>=0&&to>from);run(main.slice(from,to));
  }
  return run;
}

test('Право-Булачная: смещение тропы в сторону фасада не заводит пешехода в дом',()=>{
  // Узлы, полоса и контур из site/kazan.json. Раньше вторая точка смещалась внутрь на [-255.04,267.55].
  const run=walkingMap({meta:{bbox:[-5000,0,0,5000]},stops:[],routes:[],
    nodes:[[-2535,2711],[-2571,2689],[-3001,2024],[-2569,2763],[-3038,2048]],
    roads:[{c:10,p:[2,1,0]},{c:2,l:3,p:[3,4]}],
    buildings:[{t:'commercial',h:3,p:[-2516,2298,-2309,2443,-2507,2689,-2550,2696,-2684,2488]}]});
  assert.equal(run('!!inBuilding(-255.04,267.55)'),true);
  assert.equal(run("pathToWaypoints([0,1,2],world.pedAdj,'ped').every(p=>!inBuilding(...p))"),true);
});

function blockedWalk(alternative){
  const roads=[{c:10,p:[0,1]}];
  if(alternative)roads.push({c:10,p:[0,2,3,1]});
  return walkingMap({meta:{bbox:[-1000,-1000,2000,2000]},stops:[],routes:[],roads,
    nodes:[[0,0],[800,0],[0,200],[800,200]],buildings:[{p:[120,-90,300,-90,300,90,120,90]}]});
}
test('Пеший обход строится по частям, не проходит через стену и не меняет путь других жителей',()=>{
  const run=blockedWalk(true);
  assert.equal(run('walkTo(80,0,true)'),true);
  const r=run(`(()=>{let retries=0,steps=0,maxY=0;
    while((player.route||player.waypoints)&&steps++<1500){
      const x=player.x,y=player.y;updatePlayer(1/30);
      if(inBuilding(player.x,player.y)||dist(x,y,player.x,player.y)>0.201)throw Error('Стена или скачок');
      if(player.route)retries++;maxY=Math.max(maxY,player.y);
    }
    return {retries,steps,maxY,away:dist(player.x,player.y,80,0)};
  })()`);
  assert.ok(r.steps<1500&&r.retries===1&&r.away<0.6&&r.maxY>19);
  assert.equal(run('astar(world.pedAdj,0,1,pedCost).join()'),'0,1');
  assert.equal(run('walkTo(0,0,true)&&!player.route&&!player.waypoints.avoid'),true);
});
test('Отменённый обход не возобновляется, без альтернативы поиск заканчивается за три попытки',()=>{
  const run=blockedWalk(false);
  assert.equal(run('walkTo(80,0,true);for(let n=0;n<200&&!player.route;n++)updatePlayer(1/30);!!player.route'),true);
  assert.equal(run('player.waypoints=null;routeTick();!player.route&&!player.waypoints'),true);
  const r=run(`(()=>{walkTo(80,0,true);let retries=0;
    for(let n=0;n<1500&&(player.waypoints||player.route);n++){updatePlayer(1/30);if(player.route)retries++;}
    return {retries,stopped:!player.waypoints&&!player.route&&player.navPaused&&player.x<12};
  })()`);
  assert.equal(r.retries,3);assert.equal(r.stopped,true);
});

// Три дома рядом с первой точкой в Ягодной слободе не имеют пешеходного
// узла в радиусе 250 м. Это не повод отказываться от всего района.
test('Заселение пропускает дом без пути, занятый тротуар и воду, не меняет игрока при полном отказе',async()=>{
  const src=fs.readFileSync(path.join(root,'site/js/main.js'),'utf8');
  const buildings=[75,95,150,159,165,190,910].map(cx=>({cx,cy:0,t:'apartments',h:4})).reverse();
  const player={x:5,y:6,home:null},cam={},seen=[];
  let saves=0;
  const g={player,cam,window:{cityHomeSpots:[],cityDistricts:[{id:'yard',name:'Ягодная слобода',parent:'k',center:[0,0]}]},
    world:{bbox:[-1000,-1000,1000,1000],buildings,meta:{}},cine:false,scene:'city',
    llToXY:ll=>ll,dist:(x,y,a,b)=>Math.hypot(x-a,y-b),
    nearestNode(x,y,adj,r){assert.equal(r,250);seen.push(x);return x<159?-1:x;},
    sidewalkPos:n=>[n,1],inBuilding:x=>x===159,inWater:x=>x===165,
    populationJump(){},spawnRentals(){},saveState(){saves++;}};
  vm.runInNewContext(src.slice(src.indexOf('const HOME_T'),src.indexOf('var pickingHome')),g);
  assert.equal((await g.settleInDistrict('yard')).id,'yard');
  assert.deepEqual(seen,[75,95,150,159,165,190]);
  assert.equal(player.home.cx,190);assert.deepEqual([player.x,player.y,cam.x,cam.y],[190,1,190,1]);
  g.inWater=()=>true;seen.length=0;
  assert.equal(await g.settleInDistrict('yard'),null);assert.equal(seen.includes(910),false);
  assert.equal(saves,1);assert.equal(player.home.cx,190);
});
