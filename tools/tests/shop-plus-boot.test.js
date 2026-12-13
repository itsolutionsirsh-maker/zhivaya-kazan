const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

test('cosmetics hooks load before the player, and crowd drawing skips the local outfit', () => {
  const rows = [];
  const menu = {querySelector: () => ({append: row => rows.push(row)})};
  const ctx = {
    document: {
      getElementById: id => id === 'menuModal' ? menu : null,
      createElement: () => ({style: {}, append() {}}),
    },
    openInvite() {}, drawPerson() { return 'drawn'; },
    myLook() { assert.fail('an ordinary pedestrian does not use the local outfit'); },
    addEvent() {},
  };
  ctx.window = ctx;
  const source = fs.readFileSync(path.join(__dirname, '../../site/js/shop-plus.js'), 'utf8');
  vm.runInNewContext(source, ctx);
  assert.equal(rows.length, 1);
  assert.equal(typeof ctx.openCosmetics, 'function');
  assert.equal(ctx.inviteFriend, ctx.openInvite);
  ctx.player = {};
  ctx.addFame(5, 'митинг');
  assert.equal(ctx.player.fame, 5);
  ctx.player.cosmetics = {aura: 1};
  assert.equal(ctx.drawPerson(0, 0, 1, 0, {}, 0, {moving: true}), 'drawn');
});
