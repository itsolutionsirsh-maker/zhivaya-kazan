'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function load() {
  const c = vm.createContext({document:{readyState:'complete'},player:{},defSit(){},defWatch(){}});
  c.window = c;
  for (const name of ['people','folk2','folk-color','resident-notes']) {
    const file = path.resolve(__dirname,'../../site/js',name+'.js');
    vm.runInContext(fs.readFileSync(file,'utf8'),c,{filename:file});
  }
  return {notes:c.residentNotes,db:[...c.cityFolk,...c.cityFolk2,...c.cityFolkColor]};
}
const {notes,db} = load();

test('Личные приглашения связывают 8 пар существующих взрослых жителей',()=>{
  const seen = new Set();
  for (const id of notes.ids) {
    const profile = notes.get(id);
    const resident = db.find(f=>f.id===id);
    assert.ok(resident?.age>=18,id);
    assert.equal(profile.name,resident.name);
    assert.notEqual(profile.friend,id);
    assert.equal(notes.get(profile.friend).friend,id);
    const hello = notes.line(id,'invite');
    assert.ok(!seen.has(hello),id);
    seen.add(hello);
    for (const kind of ['invite','meet','intro','friend','followup','hurt','apology']) {
      const phrase = notes.line(id,kind);
      assert.ok(phrase.length>10 && phrase.length<=150,id+' '+kind);
    }
  }
  assert.equal(seen.size,16);
  assert.notEqual(notes.get('aliya').friend,notes.get('caliya').friend);
  assert.equal(notes.get('caliya').friend,'ctimur');
});

test('От беседы остаётся только распознанная тема, личный текст не уходит в записку',()=>{
  const topic = notes.topic('caliya','Серого голубя зову Компас. Пиши на +79000000000');
  assert.equal(topic,'birds');
  for (const word of ['голуби','пернатые','птицам','воробья','птичка']) {
    assert.equal(notes.topic('caliya',word),topic,word);
  }
  const msg = notes.line('caliya','invite',{topic,days:1,place:'Кафе «Сказка»'});
  assert.match(msg,/голуб/);
  assert.match(msg,/в кафе «Сказка»/);
  assert.doesNotMatch(msg,/Компас|7900|Пиши|кафе «Кафе/);
  assert.equal(notes.topic('caliya','Какой красивый голубой дом!'),'');
  assert.equal(notes.topic('ctimur','Какой кистью ты это нарисовал?'),'art');
  assert.equal(notes.topic('alsu','В Барселоне сегодня тепло'),'');
  assert.equal(notes.topic('lenar','Сыграешь на гитаре?'),'music');
  assert.equal(notes.topic('aliya-other','Как дети в садике?'),'');
  assert.equal(notes.topic('aliya','Как дети в садике?'),'school');
  assert.equal(notes.topic('marat','У нас на выезде большие пробки.'),'roads');
});

test('Личные записки учитывают дату и не пропускают произвольные поля из сохранения',()=>{
  for (const id of notes.ids) {
    assert.ok(notes.validTopic(id,''));
    assert.equal(notes.validTopic(id,'constructor'),false);
    for (const key of notes.get(id).topics) {
      assert.ok(notes.validTopic(id,key));
      const invite = days=>notes.line(id,'invite',{topic:key,place:'Сказка',days});
      assert.match(invite(1),/вчера/i);
      assert.doesNotMatch(invite(5),/вчера/i);
      for (const msg of [invite(1),invite(5)]) {
        assert.match(msg,/Сказка/);
        assert.doesNotMatch(msg,/undefined|[%{}]/);
        assert.ok(msg.length<=150,id+' '+key+' '+msg);
      }
    }
  }
  assert.equal(notes.get('__proto__'),null);
  assert.equal(notes.line('constructor','invite'),'');
  assert.equal(notes.line('caliya','__proto__'),'');
  assert.equal(notes.validTopic('caliya','football'),false);
  assert.equal(notes.validTopic('unknown',''),false);
  assert.equal(notes.line('caliya','invite',{topic:'PRIVATE'}),notes.line('caliya','invite'));
});

test('Вторая встреча развивает знакомство и не повторяет первую историю',()=>{
  for (const id of notes.ids) {
    const options = {days:1,place:'Сказка',topic:notes.get(id).topics[0]};
    for (const kind of ['invite','meet','followup','intro','friend']) {
      const msg = notes.line(id,kind,{...options,again:true});
      assert.notEqual(msg,notes.line(id,kind,options));
      assert.ok(msg.length>10 && msg.length<=150,id+' '+kind);
      if(kind==='invite')assert.match(msg,/Сказка/);
    }
  }
});
