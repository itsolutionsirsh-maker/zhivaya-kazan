'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');

const ctx=vm.createContext({window:{}});
for(const name of ['resident-notes','resident-secrets']){
  const file=path.resolve(__dirname,'../../site/js',name+'.js');
  vm.runInContext(fs.readFileSync(file,'utf8'),ctx,{filename:file});
}
const {residentNotes:notes,residentSecrets:stories}=ctx.window;

test('У каждого знакомого две отдельные просьбы с короткими репликами для телефона',()=>{
  assert.deepEqual(Object.keys(stories).sort(),[...notes.ids].sort());
  const seen=new Set();
  for(const id of notes.ids){
    assert.equal(stories[id].length,2,id);
    for(const e of stories[id]){
      for(const field of ['title','ask','detail','meet','friend','finish']){
        const value=e[field],label=id+' '+field;
        assert.equal(typeof value,'string',label);
        assert.ok(value.trim()===value&&value.length>3&&value.length<=(field==='title'?32:150),label);
        assert.ok(!seen.has(value),label);
        seen.add(value);
      }
      assert.match(e.detail,/\?/,id);
    }
  }
});

test('За советом житель обращается к своему знакомому, включая две разные пары с Алией',()=>{
  for(const id of notes.ids){
    const name=notes.get(notes.get(id).friend).name;
    const stem=name.replace(/[аья]$/,'');
    for(const e of stories[id])assert.ok(e.friend.includes(stem),id+' → '+name+' / '+e.title);
  }
  assert.match(stories.caliya[0].ask,/^Ты сейчас где\? Мне нужна помощь\. Только Тимуру пока ничего не говори\./);
});
