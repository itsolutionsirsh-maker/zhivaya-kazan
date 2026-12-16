'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {NpcUsage}=require('../../server/node/npc-usage');

const start=Date.parse('2026-12-17T12:00:00Z');
const dayMs=86400000;
const openai={provider:'openai',model:'gpt-4o-mini',kind:'dialogue',ok:true};
function tempfile(t){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'npc-usage-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  return path.join(dir,'usage.json');
}

test('раздельные счётчики тарифицируемых ответов, сбоев, токенов и взвешенная задержка',()=>{
  const usage=NpcUsage({now:()=>start,models:['claude-sonnet-4-5']});
  assert.deepEqual(usage.today(),{day:'2026-12-17',rows:[],n:0,fails:0,tin:0,tout:0,cached:0,avgMs:0});
  assert.equal(usage.record({...openai,tin:80,tout:9,cached:30,ms:100.5}),true);
  usage.record({...openai,ok:false,reason:'incomplete',tin:40,tout:2,cached:20,ms:200});
  usage.record({provider:'anthropic',model:'claude-sonnet-4-5',kind:'ambient',ok:false,reason:'timeout',ms:30});
  usage.record({...openai,kind:'other'});
  const today=usage.today();
  assert.deepEqual(today.rows[0],{provider:'openai',model:'gpt-4o-mini',kind:'dialogue',n:1,fails:1,reasons:{incomplete:1},tin:120,tout:11,cached:50,avgMs:150});
  assert.equal(today.rows.length,3);assert.equal(today.rows[1].model,'claude-sonnet-4-5');
  assert.equal(today.n,2);assert.equal(today.fails,2);assert.equal(today.tin,120);assert.equal(today.tout,11);
  assert.equal(today.cached,50);assert.equal(today.avgMs,110);
  today.rows[0].reasons.incomplete=100;assert.equal(usage.today().rows[0].reasons.incomplete,1);
});

test('файл и ответ админки содержат только агрегаты из разрешённых полей',t=>{
  const file=tempfile(t),usage=NpcUsage({file,now:()=>start}),privateValue='private-player-9388';
  usage.record({...openai,provider:privateValue,kind:privateValue,model:'claude-'+privateValue,ok:false,reason:privateValue,messages:[{content:privateValue}],id:privateValue,ip:'192.0.2.155'});
  usage.record({...openai,model:'gpt-'+privateValue,tin:-3,tout:Infinity,cached:NaN,ms:-30});
  assert.equal(usage.record({ok:'yes',text:privateValue}),false);
  for(const text of [fs.readFileSync(file,'utf8'),JSON.stringify(usage.snapshot())]){
    assert.ok(!text.includes(privateValue));assert.ok(!text.includes('192.0.2.155'));
  }
  const rows=usage.today().rows;
  assert.deepEqual(rows[0],{provider:'other',model:'other',kind:'other',n:0,fails:1,reasons:{other:1},tin:0,tout:0,cached:0,avgMs:0});
  assert.equal(rows[1].model,'other');assert.equal(rows[1].tin+rows[1].tout+rows[1].cached,0);
});

test('смена московских суток, перезапуск, новая модель и очистка по календарю',t=>{
  const file=tempfile(t);let ms=Date.parse('2026-11-30T20:59:59.999Z');
  let usage=NpcUsage({file,now:()=>ms,models:['claude-first']});
  usage.record({provider:'anthropic',model:'claude-first',kind:'ambient',ok:true,tin:25,ms:40});
  ms++;assert.equal(usage.today().day,'2026-12-01');assert.equal(usage.today().n,0);
  usage=NpcUsage({file,now:()=>ms,models:['claude-second']});
  usage.record({...openai,tin:10,ms:60});
  const before=usage.snapshot().days;
  assert.deepEqual(before.map(d=>d.day),['2026-12-01','2026-11-30']);
  assert.equal(before[1].rows[0].model,'claude-first');assert.equal(before[1].tin,25);
  ms+=12*dayMs;assert.equal(usage.snapshot().days.length,2);
  ms+=dayMs;assert.deepEqual(usage.snapshot().days.map(d=>d.day),['2026-12-01']);
  assert.ok(!fs.readFileSync(file,'utf8').includes('2026-11-30'));
  ms+=dayMs;usage=NpcUsage({file,now:()=>ms});
  assert.deepEqual(usage.snapshot().days,[]);assert.equal(usage.today().n,0);
});

test('если запись временно невозможна, накопленные измерения сохраняются при следующем flush',t=>{
  const temp=tempfile(t),dir=path.join(path.dirname(temp),'later'),file=path.join(dir,'usage.json');
  const usage=NpcUsage({file,now:()=>start});
  assert.equal(usage.record({...openai,tin:10}),false);assert.equal(usage.today().tin,10);
  fs.mkdirSync(dir);assert.equal(usage.flush(),true);
  const restarted=NpcUsage({file,now:()=>start});assert.equal(restarted.today().n,1);
  assert.equal(restarted.today().tin,10);
});
