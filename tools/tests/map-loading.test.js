const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const readSite = file => fs.readFileSync(path.join(__dirname, '../../site', file), 'utf8');
const html = readSite('zhivaya-kazan.html');
const preload = html.match(/<script>([\s\S]*?)<\/script>/)[1];
const main = readSite('js/main.js');
const startup = main.slice(main.indexOf('async function boot()'));
const chunks = readSite('js/chunks.js');
const turn = () => new Promise(resolve => setImmediate(resolve));
const legacy = {meta: {bbox:[0,0,2000,2000]},nodes:[[0,0],[1,1]],roads:[{p:[0,1]}],routes:[],stops:[]};

function stalled(signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) reject(signal.reason);
    else signal?.addEventListener('abort', () => reject(signal.reason), {once: true});
  });
}

function game(fetchResponse) {
  const calls = [], applied = [], deadlines = new Map(), elements = new Map();
  let now = 1, nextId = 0, frames = 0, reloads = 0;
  function element(selector) {
    if (selector === '#loadRetry' && !html.includes('id="loadRetry"')) return null;
    if (!elements.has(selector)) {
      elements.set(selector, {hidden: selector === '#loadRetry', classList: Object.assign(new Set(), {remove: Set.prototype.delete}), focus() {}});
    }
    return elements.get(selector);
  }
  const world = {routes: [], buildings: [], roads: [], crossings: []};
  const ctx = vm.createContext({
    fetch: async (url, opts = {}) => {
      calls.push({url, signal: opts.signal});
      return fetchResponse(url, opts.signal);
    },
    AbortController, TextDecoder, render() {}, setTimeout(fn, delay) {
      const id = ++nextId;
      deadlines.set(id, {at: now + delay, fn});
      return id;
    },
    clearTimeout: id => deadlines.delete(id), performance: {now: () => now},
    $: element, document: {querySelector: element, getElementById: id => element('#' + id)},
    location: {reload: () => reloads++}, console: {error() {}, warn() {}},
    world, player: {x: 100, y: 100}, cam: {free: false}, gameStarted: false,
    localStorage: {getItem: () => null}, startPoint: () => [100, 100],
    buildWorld(data) { world.meta = data.meta; },
    addMapPart(data, key) { applied.push({data, key}); return {}; },
    initLandmarks() {}, spawnAll() {}, loadProfile: () => null, loadState() {},
    loadLater() {}, showProfile() {}, addEvent() {}, engineInit() {}, initCaps() {},
    Net: {acct: null}, requestAnimationFrame: () => frames++, frame() {},
  });
  ctx.window = ctx;
  vm.runInContext(chunks, ctx);
  function nextDeadline() {
    const next = [...deadlines].sort((a, b) => a[1].at - b[1].at)[0];
    assert.ok(next, 'boot stalled without a recovery timer');
    deadlines.delete(next[0]);
    now = next[1].at;
    next[1].fn();
  }
  return {
    calls, applied, deadlines, element, world, ctx,
    frames: () => frames, reloads: () => reloads,
    async boot() {
      vm.runInContext(main.slice(main.indexOf('function savedPoint('), main.indexOf('function loadState(')),ctx);
      vm.runInContext(preload, ctx);
      await this.finish(vm.runInContext(startup, ctx));
    },
    nextDeadline,
    async finish(attempt){
      let done=false;
      const result = attempt.then(() => { done = true; });
      await turn();
      for (let i = 0; !done && i < 30; i++) {
        nextDeadline();
        await turn();
      }
      assert.ok(done, 'boot must settle after bounded network attempts');
      await result;
    },
    advance(ms) { now += ms; },
  };
}

const json = data => ({ok: true, json: async () => data});
const stall = (where, signal) => where === 'headers'
  ? stalled(signal)
  : {ok: true, json: () => stalled(signal)};

for (const stage of ['headers', 'body']) {
  test('startup uses the legacy map when base ' + stage + ' stall', async () => {
    const g = game((url, signal) => url === 'kazan.json' ? json(legacy) : stall(stage, signal));
    await g.boot();
    assert.deepEqual(g.calls.map(c => c.url), ['map/base.json', 'kazan.json']);
    assert.ok(g.calls[0].signal.aborted);
    assert.equal(g.world.meta, legacy.meta);
    assert.equal(g.element('#loading').hidden, true);
    assert.equal(g.frames(), 1);
  });
}

test('both maps timing out exposes a working retry and stops the loading animation', async () => {
  let connected=false;
  const g = game((url, signal) => connected?json(legacy):stall(url === 'kazan.json' ? 'body' : 'headers', signal));
  await g.boot();
  assert.deepEqual(g.calls.map(c => c.url), ['map/base.json', 'kazan.json']);
  assert.ok(g.calls.every(c => c.signal.aborted));
  assert.match(g.element('#loadMsg').textContent, /не удалось/i);
  assert.equal(g.element('#loading').hidden, false);
  assert.ok(g.element('#loading').classList.has('load-error'));
  assert.equal(g.element('#loading .pr').hidden, true);
  const retry = g.element('#loadRetry');
  assert.equal(retry.hidden, false);
  assert.equal(g.frames(), 0);
  assert.equal(g.deadlines.size, 0);
  assert.ok(g.ctx.performance.now()<=14001);
  connected=true;
  const attempt=retry.onclick();
  retry.onclick();
  await g.finish(attempt);
  assert.equal(g.reloads(),0);
  assert.equal(g.frames(),1);
  assert.equal(g.calls.length,3);
  assert.equal(g.element('#loading').hidden,true);
  assert.equal(g.element('#loading').classList.has('load-error'),false);
  assert.equal(retry.hidden,true);
});

test('a stalled spawn tile releases its slot, then streaming retries after cooldown', async () => {
  const base = {...legacy,meta: {...legacy.meta,chunk: 20000, chunks: {'0_0': 1}, v: 42}};
  const tile = {buildings: []};
  let attempts = 0;
  const g = game((url, signal) => {
    if (url === 'map/base.json') return json(base);
    assert.equal(url, 'map/c_0_0.json?v=42');
    return ++attempts === 1 ? stall('body', signal) : json(tile);
  });
  await g.boot();
  assert.equal(g.frames(), 1);
  assert.equal(g.element('#loading').hidden, true);
  assert.equal(attempts, 1);
  assert.ok(g.ctx.performance.now()<7000);
  g.nextDeadline();await turn();
  assert.ok(g.calls[1].signal.aborted);
  const state = vm.runInContext('CHUNKS', g.ctx);
  assert.equal(state.busy, 0);
  assert.equal(state.wait.size, 0);
  assert.equal(state.state.has('0_0'), false);
  assert.ok(state.fail.has('0_0'));
  g.ctx.chunkTick(1);
  assert.equal(attempts, 1);
  g.advance(15001);
  const timersBefore = g.deadlines.size;
  g.ctx.chunkTick(1);
  await turn();
  assert.equal(attempts, 2);
  assert.deepEqual(g.applied, [{data: tile, key: '0_0'}]);
  assert.equal(state.state.get('0_0'), 'ready');
  assert.equal(state.busy, 0);
  assert.equal(state.wait.size, 0);
  assert.equal(state.fail.size, 0);
  assert.equal(g.deadlines.size, timersBefore, 'a successful tile clears its timeout');
});

test('a transient error or an incomplete JSON document retries the primary map before fallback', async()=>{
  for(const first of [{ok:false,status:503},json({meta:{}})]){
    let attempt=0;
    const g=game(()=>++attempt===1?first:json(legacy));
    await g.boot();
    assert.deepEqual(g.calls.map(c=>c.url),['map/base.json','map/base.json']);
    assert.equal(g.frames(),1);
  }
});
test('a slow body receiving data every 5 s can finish after the old 20 s cutoff',async()=>{
  const text=JSON.stringify(legacy);
  let i=0;
  const g=game((url,signal)=>({ok:true,body:{getReader:()=>({
    read:()=>new Promise(resolve=>g.ctx.setTimeout(()=>{
      if(signal.aborted)return;
      if(i>=text.length)return resolve({done:true});
      const value=Buffer.from(text.slice(i,i+25));i+=25;resolve({done:false,value});
    },5000))
  })}}));
  await g.boot();
  assert.ok(g.ctx.performance.now()>20000);
  assert.equal(g.calls.length,1);
  assert.equal(g.frames(),1);
});
test('bad save coordinates never enter the chunk grid or stall the first frame',async()=>{
  const g=game(()=>json({...legacy,meta:{...legacy.meta,chunk:20000,chunks:{}}}));
  g.ctx.localStorage.getItem=()=>JSON.stringify({x:1e28,y:1e28,home:{x:'12',y:null}});
  await g.boot();
  assert.equal(g.frames(),1);
  for(const x of [1e28,NaN,null,'12',Infinity]){
    assert.equal(g.ctx.savedPoint({x,y:1}),false);
    assert.equal(g.ctx.chunkKeysNear(x,1,1200).length,0);
  }
});
test('if the first render fails, no frame loop is running and a clean restart is available',async()=>{
  const g=game(()=>json(legacy));
  g.ctx.render=()=>{throw Error('first frame');};
  await g.boot();
  assert.equal(g.frames(),0);
  const retry=g.element('#loadRetry');
  assert.equal(retry.hidden,false);
  retry.onclick();retry.onclick();
  assert.equal(g.reloads(),1);
});
test('production uses the server visit counter, preview keeps its own heartbeat',()=>{
  const code=readSite('js/visits.js');
  for(const prefix of ['', '/hds-test-42-dev']){
    const calls=[],timers=[];
    const c={location:{pathname:prefix+'/',search:''},URLSearchParams,Uint8Array,
      crypto:{getRandomValues:b=>b.fill(1)},localStorage:{getItem(){},setItem(){}},
      sessionStorage:{getItem(){},setItem(){}},$:()=>null,
      document:{getElementById(){},addEventListener(){}},addEventListener(){},
      fetch:async u=>{calls.push(u);return {ok:true};},setInterval:fn=>timers.push(fn)};
    c.window=c;vm.runInNewContext(code,c);
    for(const fn of timers)fn();
    assert.deepEqual(calls,prefix?Array(2).fill(prefix+'/api/city-visits'):[]);
  }
});
