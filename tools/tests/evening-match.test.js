'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {dayAt,questions,decode,encode,venueFor}=require('../../site/js/evening-match');
test('Moscow midnight starts a new evening while the invitation keeps the original questions',()=>{
  const before=dayAt(Date.parse('2026-12-08T20:59:59Z')), after=dayAt(Date.parse('2026-12-08T21:00:00Z'));
  assert.equal(after,before+1);
  assert.notDeepEqual(questions(before),questions(after));
  assert.deepEqual(questions(decode(encode(before,'101')).day),questions(before));
  assert.equal(venueFor(before),venueFor(decode(encode(before,'010')).day));
});
test('all eight answer combinations survive a link round trip',()=>{
  for(let i=0;i<8;i++){
    const bits=i.toString(2).padStart(3,'0');
    assert.deepEqual(decode(encode(20795,bits)),{day:20795,mask:i});
  }
});
test('malformed invites cannot select a round or reveal an answer',()=>{
  for(const s of ['','ev1_00001_2','ev1_20795_8','ev2_20795_1','ev1_20795_1/abc',null])assert.equal(decode(s),null);
});
test('a reply contains both answers, including a zero original, for a different device',()=>{
  for(let original=0;original<8;original++)for(let answer=0;answer<8;answer++){
    const reply=encode(20795,answer.toString(2).padStart(3,'0'),original);
    assert.deepEqual(decode(reply),{day:20795,mask:answer,original});
  }
  assert.equal(decode('ev1_20795_3_8'),null);
});
