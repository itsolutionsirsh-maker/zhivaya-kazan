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
const legacy = {meta: {}};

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
      elements.set(selector, {hidden: selector === '#loadRetry', classList: new Set(), focus() {}});
    }
    return elements.get(selector);
  }
  const world = {routes: [], buildings: [], roads: [], crossings: []};
  const ctx = vm.createContext({
    fetch: async (url, opts = {}) => {
      calls.push({url, signal: opts.signal});
      return fetchResponse(url, opts.signal);
    },
    AbortController, setTimeout(fn, delay) {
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
      vm.runInContext(preload, ctx);
      let done = false;
      const result = vm.runInContext(startup, ctx).then(() => { done = true; });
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
  const g = game((url, signal) => stall(url === 'kazan.json' ? 'body' : 'headers', signal));
  await g.boot();
  assert.deepEqual(g.calls.map(c => c.url), ['map/base.json', 'kazan.json']);
  assert.ok(g.calls.every(c => c.signal.aborted));
  assert.match(g.element('#loadMsg').textContent, /не удалось/i);
  assert.equal(g.element('#loading').hidden, false);
  assert.ok(g.element('#loading').classList.has('load-error'));
  assert.equal(g.element('#loading .pr').hidden, true);
  const retry = g.element('#loadRetry');
  assert.equal(retry.hidden, false);
  retry.onclick();
  assert.equal(g.reloads(), 1);
  assert.equal(g.frames(), 0);
  assert.equal(g.deadlines.size, 0);
});

test('a stalled spawn tile releases its slot, then streaming retries after cooldown', async () => {
  const base = {meta: {chunk: 20000, chunks: {'0_0': 1}, v: 42}};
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
