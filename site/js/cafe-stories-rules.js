(function(root) {
  'use strict';
  const inNode = typeof module === 'object' && module.exports;
  const stories = inNode ? require('./cafe-stories-data.js') : root.CafeStoryData;

  function start(id) {
    if (typeof id !== 'string' || !Object.hasOwn(stories, id)) return null;
    return {id, clues: [], ending: null};
  }

  function step(state, action, value, role = null) {
    if (!state || typeof state.id !== 'string' || !Object.hasOwn(stories, state.id) || !Array.isArray(state.clues) || state.ending !== null) return state;
    const story = stories[state.id];
    if (action === 'clue') {
      const clue = story.clues.find(entry => entry.id === value);
      if (!clue || state.clues.includes(value) || (role !== null && role !== clue.role)) return state;
      return {...state, clues: [...state.clues, value]};
    }
    if (action === 'end' && state.clues.length >= 2) {
      const ending = story.endings.find(entry => entry.id === value);
      if (ending && ending.requires.every(clue => state.clues.includes(clue))) {
        return {...state, ending: value};
      }
    }
    return state;
  }

  const rules = {start, step};
  if (inNode) module.exports = rules;
  else root.CafeStoryRules = rules;
})(typeof globalThis !== 'undefined' ? globalThis : this);
