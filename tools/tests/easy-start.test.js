'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const main = fs.readFileSync(path.join(__dirname, '../../site/js/main.js'), 'utf8');
const part = (from, to) => main.slice(main.indexOf(from), main.indexOf(to, main.indexOf(from)));

function start() {
  const fields = new Map(), storage = new Map(), timers = new Set();
  function $(id) {
    if (!fields.has(id)) fields.set(id, {
      value: '', hidden: true, addEventListener(type, fn) { this[type] = fn; },
      setAttribute(k, v) { this[k] = v; }, removeAttribute(k) { delete this[k]; },
      append(el) { el.parentElement = this; }
    });
    return fields.get(id);
  }
  const row = $('#howtoRow');
  row.append($('#howtoClose'));
  const home = {cx: 120, cy: 80};
  const game = {
    $, document: {querySelectorAll: () => [], querySelector: () => null},
    matchMedia: () => ({matches: false}), localStorage: {
      getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value)
    },
    player: {home, x: 100, y: 90}, flags: {}, Net: {}, acct: null, world: {}, ownCar: null,
    placeOwnCar() { game.ownCar = {parked: true, x: home.cx, y: home.cy}; },
    playerPhotos: {refresh() {}}, updatePortraitControls() {}, updateProfilePhoto() {},
    fillDistricts() {}, modClean: s => s, acctSave() {}, pushPresence() {}, addEvent() {}, setHint() {},
    setTimeout(fn) { timers.add(fn); return fn; }, clearTimeout(fn) { timers.delete(fn); }, cam: {},
    SIT: {}, clock: {}, JOURNEY: {settled: []}, journeyDump() {}
  };
  game.window = game;
  vm.runInNewContext([
    part('var pickingHome=', 'function boardBus('),
    part('function loadProfile()', 'function updatePortraitControls('),
    part('function showProfile()', 'function loadState()')
  ].join('\n'), game);
  game.showProfile();
  assert.equal($('#pName').value, '');
  assert.equal($('#profileModal').hidden, false);
  $('#startBtn').click();
  return {game, $, home, storage, row, timers};
}

test('one guest click keeps the assigned home and leaves the map ready for walking', () => {
  const {game, $, home, storage} = start();
  assert.ok(game.loadProfile().name);
  assert.equal($('#profileModal').hidden, true);
  assert.equal($('#howtoModal').hidden, true);
  assert.equal(game.player.busy, false);
  assert.equal(game.pickingHome, false);
  assert.ok(storage.get('zk.howto'));
  const saved = JSON.parse(storage.get('zk.state'));
  assert.deepEqual(saved.home, {x: home.cx, y: home.cy});
  assert.equal(saved.homePinned, true);
  assert.ok(saved.own);
});

test('dismissing the walking tip preserves controls and restores the separate help dialog', () => {
  for (const by of ['close', 'map', 'joy', 'timer', 'help']) {
    const {game, $, row, timers} = start();
    const close = $('#howtoClose'), tip = $('#walkTip');
    assert.equal(tip.hidden, false);
    assert.equal(close.parentElement, tip);
    assert.equal(timers.size, 1);
    if (by === 'close') close.click();
    else if (by === 'timer') [...timers][0]();
    else if (by === 'help') game.showHowto();
    else $('#' + by).pointerdown();
    assert.equal(tip.hidden, true);
    assert.equal(timers.size, 0);
    assert.equal(close.parentElement, row);
    assert.equal($('#howtoModal').hidden, by !== 'help');
    if (by === 'help') close.click();
    assert.equal(game.player.busy, false);
    assert.equal(game.pickingHome, false);
  }
});
