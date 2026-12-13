const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// A single street long enough to run the real convoy and its sidewalk interaction.
function street() {
  const nodes = Array.from({length: 31}, (_, i) => [i * 20, 0]);
  const road = {hw: 3, c: 6};
  const context = vm.createContext({
    navigator: {}, matchMedia: () => ({matches: false}), setTimeout() {},
    player: {x: 300, y: 0}, weather: {}, scene: 'city',
    world: {carAdj: {}, pedAdj: {}, pois: [], stops: [], nodes, pedNodes: nodes.map((_, i) => i)},
    nearestNode: x => Math.max(0, Math.min(30, Math.round(x / 20))),
    nodeNear: () => 29,
    adjList: (_, i) => [i - 1, i + 1].filter(j => nodes[j]).map(j => [j]),
    pathToWaypoints: ids => ids.map(i => nodes[i]),
    nearestRoadSeg: (x, y) => ({
      px: x, py: 0, d: Math.abs(y), seg: {ax: 0, bx: 600, ay: 0, by: 0, L: 600, r: road},
    }),
    inBuilding: () => false, sidewalkPos: i => nodes[i], edgeRoad: () => road,
    safeSideOff: () => 5, pedCost: () => 1,
    requestPath: (_, adj, from, to, cost, cb) => cb([from, to]),
    addEvent() {}, setHint() {}, updateCityBits() {},
  });
  context.window = context;
  for (const name of ['util', 'agents', 'cortege']) {
    const src = fs.readFileSync(path.join(__dirname, '../../site/js', name + '.js'), 'utf8');
    vm.runInContext(src, context, {filename: name + '.js'});
  }
  return source => vm.runInContext(source, context);
}

test('a passing convoy moves a walking resident to the sidewalk without breaking subsequent frames', () => {
  const run = street();
  assert.equal(run("zkCortegeForce('mayor')"), true);
  run(`
    const vip = zkCortegeState(), node = nearestNode(vip.x);
    const w = new Walker('resident', node), planned = [node, 27];
    w.x = vip.x; w.y = 0; w.state = 'walk'; w.path = planned; w.spd = 3;
    let arrived = 0;
    w.arrive = function(){ arrived++; this.path=null; this.state='wait'; this.ttl=15; };
    walkers.push(w); updateCityBits(.05);
  `);
  assert.ok(run('Math.abs(w.y) > 3'), 'the convoy actually diverted this resident');
  assert.equal(run('w.path === planned'), true, 'the original scripted destination is retained');
  run('for(let i=0;i<90;i++) w.update(.05)');
  assert.equal(run('w.state'), 'walk');
  assert.ok(run('Number.isFinite(w.x) && w.t > 0'));
  run("for(let i=0;i<4000 && w.state==='walk';i++) w.update(.05)");
  assert.equal(run('arrived'), 1);
  assert.equal(run('w.node'), 27);
});

test('cancelling the route or replacing its arrival callback while yielding does not resurrect it', () => {
  const run = street();
  run(`
    const w = new Walker('resident', 0); let staleCalls=0;
    w.state='walk'; w.path=[0,5]; w.arrive=()=>staleCalls++;
    w.giveWay(20,4);
    w.path=null; w.state='sit'; delete w.arrive; w.update(4);
  `);
  assert.deepEqual([...run('[w.x,w.y,w.state,staleCalls]')], [20,4,'sit',0]);
  run("w.node=1;w.state='walk';w.path=[1,2];w.t=0;w.seg=0;w.update(20)");
  assert.deepEqual([...run('[w.node,w.state,staleCalls]')], [2,'idle',0]);
});

test('an otherwise interrupted walker replans from its actual position', () => {
  const run = street();
  run(`
    const w=new Walker('resident',0);
    w.state='walk'; w.path=null; w.x=200; w.goalStop={x:0,y:0};
    w.update(.05);
  `);
  assert.deepEqual([...run('[w.state,w.node,w.goalStop]')], ['idle',10,null]);
  run('w.update(1.1); w.update(.05)');
  assert.ok(run("w.state==='walk' && w.path[0]===10 && w.x>200"));
});
