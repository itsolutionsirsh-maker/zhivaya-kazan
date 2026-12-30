'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {create} = require('../../server/node/start-funnel.js');
let sqlite;
try { sqlite = require('node:sqlite'); } catch {}
const dbTest = sqlite ? test : test.skip;
const A='a'.repeat(16), B='b'.repeat(16), C='c'.repeat(16), D='d'.repeat(16);
const fri='2026-10-30', sat='2026-10-31', sun='2026-11-01', mon='2026-11-02';

function setup(t){
  const db = new sqlite.DatabaseSync(':memory:');
  t.after(()=>db.close());
  db.exec('CREATE TABLE visits(d TEXT,id TEXT,PRIMARY KEY(d,id)) WITHOUT ROWID; CREATE TABLE firsts(id TEXT PRIMARY KEY,d TEXT,src TEXT) WITHOUT ROWID;');
  return db;
}

dbTest('Start flow · прежние строки сохраняются и не входят в отчёт, даже в день обновления',t=>{
  const db=setup(t);
  db.prepare('INSERT INTO firsts VALUES (?,?,?)').run(A,sun,'web:vk');
  const f=create(db);
  f.report(A,sun,'start');
  f.visit(A,sun,'tg');
  f.visit(B,sun,'web:vk');
  f.visit(B,sun,'tg');
  f.report(B,sun,'route');
  const restart=create(db);
  assert.deepEqual(db.prepare('SELECT id,d,src FROM firsts ORDER BY id').all().map(r=>({...r})),
    [{id:A,d:sun,src:'web:vk'},{id:B,d:sun,src:'web:vk'}]);
  assert.deepEqual({...restart.stats(fri,sun)[0]},
    {src:'web:vk',n:1,start:0,route:1,choice:0,finish:0,engaged:0,meeting:0,eligible:0,returned:0});
});

dbTest('Start flow · гонка с подключением, внеочередные шаги и повторы не искажают счётчики',t=>{
  const f=create(setup(t));
  for(const step of ['route','start','route'])assert.equal(f.report(A,sun,step),true);
  assert.deepEqual(f.stats(fri,sun),[]);
  f.visit(A,sun,'tg:promo');
  f.visit(B,sun,'tg:promo');
  for(const step of ['finish','choice','finish','engaged','meeting','meeting','start'])f.report(A,sun,step);
  f.report(B,sun,'start');
  f.report(B,mon,'finish');
  assert.deepEqual({...f.stats(fri,mon)[0]},
    {src:'tg:promo',n:2,start:2,route:1,choice:1,finish:1,engaged:1,meeting:1,eligible:0,returned:0});
  for(const value of ['__proto__','constructor','other','Start',['start'],null])
    assert.equal(f.report(B,sun,value),false);
  assert.equal(f.report('bad',sun,'start'),false);
  f.report(C,sat,'start');
  f.visit(C,sun,'web');
  assert.equal(f.stats(fri,mon).find(r=>r.src==='web').start,0);
});

dbTest('Start flow · D1 считают после конца следующего дня, отдельно по первому источнику',t=>{
  const db=setup(t), f=create(db);
  const back=(id,d)=>db.prepare('INSERT INTO visits(d,id) VALUES(?,?)').run(d,id);
  f.visit(A,fri,'web:one'); back(A,sat);
  f.visit(B,sat,'web:one'); back(B,mon);
  f.visit(C,sun,'web:one'); back(C,mon);
  f.visit(D,sat,'web:two'); back(D,sun);
  const d1=(from,today)=>f.stats(from,today).map(r=>[r.src,r.n,r.eligible,r.returned]);
  assert.deepEqual(d1(fri,sun),[['web:one',3,1,1],['web:two',1,0,0]]);
  assert.deepEqual(d1(fri,mon),[['web:one',3,2,1],['web:two',1,1,1]]);
  assert.deepEqual(d1(sat,mon),[['web:one',2,1,0],['web:two',1,1,1]]);
});

test('Модератор видит знаменатель D1, до завершения дня вместо 0% показано многоточие',()=>{
  const source=fs.readFileSync(path.join(__dirname,'../../site/mod.html'),'utf8');
  const script=source.split('<script>')[1].split('</script>')[0];
  new vm.Script(script);
  const el=(tag,cls,text)=>({text,children:[],append(...cells){this.children.push(...cells);},replaceChildren(){this.children=[];}});
  const table=el('table'),ctx={el,$:()=>table};
  vm.runInNewContext(script.slice(script.indexOf('function renderStartFlow('),script.indexOf('async function loadStats(')),ctx);
  ctx.renderStartFlow([]);
  assert.equal(table.children.length,1);
  const row={src:'web:a',n:4,start:2,route:1,choice:0,finish:0,engaged:0,meeting:0,eligible:0,returned:0};
  ctx.renderStartFlow([row,{...row,src:'tg:b',eligible:2,returned:1}]);
  assert.equal(table.children.length,3);
  assert.equal(table.children[1].children[2].text,'2 · 50%');
  assert.equal(table.children[1].children.at(-1).text,'…');
  assert.equal(table.children[2].children.at(-1).text,'1/2 · 50%');
});
