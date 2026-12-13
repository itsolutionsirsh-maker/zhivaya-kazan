'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const stories = require('../../site/js/cafe-stories-data.js');
const rules = require('../../site/js/cafe-stories-rules.js');
const VenueRoom = require('../../site/js/venue-room.js');
const {create} = require('../../server/node/social-tables.js');

function setup(name, kind = 'cafe') {
  const room = VenueRoom.key(kind, {x: 100, y: 200}, name);
  const seen = new Map(), muted = new Set(), denied = new Set();
  const server = create({
    send: (id, message) => seen.set(id, message),
    clean: text => text, canTalk: id => !muted.has(id),
    denied: (from, to) => denied.has(from + '/' + to),
  });
  const request = (id, data, overrides = {}) => server.request({id, name: id, room, account: id, ...overrides}, data);
  const table = id => seen.get(id).table;
  request('a', {k: 'open', mood: 'talk', name});
  const tableId = table('a').id;
  return {
    seen, muted, denied, server, table, request,
    join: id => request(id, {k: 'join', id: tableId}),
    action: (actor, id, action, value) => request(actor, {k: 'story', id, action, value}),
  };
}

for (const [id, story] of Object.entries(stories)) {
  test(id + ': solo investigation has reachable endings, distinct clues and finality', () => {
    assert.ok(story.endings.length >= 3);
    for (const ending of story.endings) {
      let state = rules.start(id);
      assert.equal(rules.step(state, 'end', ending.id), state);
      const clues = [...new Set([...ending.requires, ...story.clues.map(clue => clue.id)])];
      for (const clue of clues.slice(0, Math.max(2, ending.requires.length))) {
        const next = rules.step(state, 'clue', clue);
        assert.notEqual(next, state);
        assert.equal(rules.step(next, 'clue', clue), next);
        state = next;
      }
      const done = rules.step(state, 'end', ending.id);
      assert.equal(done.ending, ending.id);
      assert.equal(state.ending, null);
      assert.equal(rules.step(done, 'end', story.endings[0].id), done);
      assert.equal(rules.step(done, 'clue', clues.at(-1)), done);
    }
    for (const ending of story.endings.filter(item => item.requires.length)) {
      const missing = ending.requires[0];
      const state = story.clues.filter(clue => clue.id !== missing)
        .reduce((state, clue) => rules.step(state, 'clue', clue.id), rules.start(id));
      assert.equal(rules.step(state, 'end', ending.id), state);
    }
    assert.equal(rules.start('__proto__'), null);
    assert.equal(rules.start('unknown'), null);
  });

  test(id + ': seated players collect complementary evidence and receive one ending', () => {
    const game = setup(story.venue);
    game.join('b');
    game.action('a', id, 'start');
    const host = game.table('a'), guest = game.table('b');
    assert.equal(host.storyRole, 0);
    assert.equal(guest.storyRole, 1);
    assert.deepEqual(host.story, rules.start(id));
    const first = story.clues.find(clue => clue.role === 0).id;
    const second = story.clues.find(clue => clue.role === 1).id;
    game.action('a', id, 'clue', second);
    assert.deepEqual(game.table('b').story.clues, []);
    game.action('a', id, 'clue', first);
    game.action('b', id, 'start');
    game.action('a', id, 'clue', first);
    game.action('b', id, 'clue', second);
    assert.deepEqual(game.table('a').story.clues, [first, second]);
    game.request('observer', {k: 'list'});
    assert.equal(Object.hasOwn(game.seen.get('observer').tables[0], 'story'), false);
    game.action('observer', id, 'clue', first);
    assert.equal(game.seen.get('observer').e, 'near');
    const ending = story.endings.find(choice => !choice.requires.length);
    game.action('b', id, 'end', ending.id);
    game.action('a', id, 'start');
    assert.equal(game.table('a').story.ending, ending.id);
    assert.deepEqual(game.table('a').story, game.table('b').story);
  });
}

test('story venue, account, room, moderation and contact restrictions are enforced', () => {
  const id = 'wedding', story = stories[id];
  for (const [name, kind] of [['Другое кафе', 'cafe'], [story.venue, 'bar']]) {
    const wrong = setup(name, kind);
    wrong.action('a', id, 'start');
    assert.equal(wrong.seen.get('a').e, 'choice');
  }
  const game = setup(story.venue);
  game.join('b');
  game.request('a', {k: 'story', id, action: 'start'}, {account: null});
  assert.equal(game.seen.get('a').e, 'account');
  game.request('a', {k: 'story', id, action: 'start'}, {room: null});
  assert.equal(game.seen.get('a').e, 'near');
  game.muted.add('b');
  game.action('b', id, 'start');
  assert.equal(game.seen.get('b').e, 'unavailable');
  game.action('a', id, 'start');
  assert.equal(Object.hasOwn(game.table('b'), 'story'), false);
  assert.equal(game.table('a').storyRole, null);
  game.muted.delete('b');
  game.denied.add('b/a');
  game.server.refresh('a');
  assert.equal(Object.hasOwn(game.table('a'), 'story'), false);
  assert.equal(Object.hasOwn(game.table('b'), 'story'), false);
  game.action('b', id, 'clue', story.clues[0].id);
  assert.equal(game.seen.get('b').e, 'unavailable');
  game.request('b', {k: 'leave'});
  assert.deepEqual(game.table('a').story.clues, []);
  game.join('b');
  assert.equal(game.seen.get('b').e, 'unavailable');
});

test('changing seats preserves roles when possible, and one remaining player can finish', () => {
  const id = 'phone', story = stories[id], game = setup(story.venue);
  game.join('b'); game.join('c'); game.join('d');
  game.action('a', id, 'start');
  assert.deepEqual(['a','b','c','d'].map(player => game.table(player).storyRole), [0,1,0,1]);
  game.request('b', {k: 'leave'});
  game.server.moved('d', null);
  assert.equal(game.table('a').storyRole, 0);
  assert.equal(game.table('c').storyRole, 1);
  game.server.moved('a', null);
  assert.equal(game.table('c').storyRole, null);
  for (const clue of story.clues) game.action('c', id, 'clue', clue.id);
  game.action('c', id, 'end', story.endings[0].id);
  assert.equal(game.table('c').story.ending, story.endings[0].id);
});
