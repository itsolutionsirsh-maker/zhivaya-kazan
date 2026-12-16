'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const script=fs.readFileSync(path.join(__dirname,'../../site/mod.html'),'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];

function moderator(){
  const nodes=new Map();
  function node(tag){
    return {tag,value:'',children:[],textContent:'',append(...parts){this.children.push(...parts);},
      replaceChildren(){this.children=[];},addEventListener(){},set innerHTML(_){assert.fail('dynamic markup');}};
  }
  const document={createElement:node,querySelector(id){if(!nodes.has(id))nodes.set(id,node(id));return nodes.get(id);}};
  const page=vm.createContext({document,localStorage:{getItem:()=>''}});
  vm.runInContext(script,page);
  const read=n=>typeof n==='string'?n:[n.textContent,...n.children.map(read)].join(' ');
  const show=data=>{page.renderNpcStats(data);return read(nodes.get('#llm'));};
  return {show,panel:()=>nodes.get('#llm')};
}
const usage=(model,kind)=>({provider:'openai',model,kind,n:2,fails:1,reasons:{timeout:1},
  tin:1000000,tout:250000,cached:500000,avgMs:225});
function day(date,rows){return {day:date,rows,n:rows.length*2,fails:rows.length,tin:rows.length*1000000,
  tout:rows.length*250000,cached:rows.length*500000,avgMs:225};}

test('стоимость обоих тарифов учитывает кэш один раз, история сохраняет режимы и причины ошибок',()=>{
  const m=moderator(),a=usage('gpt-4o-mini','dialogue'),b=usage('gpt-6-luna','ambient');
  const today=day('2026-12-17',[a,b]),previous=day('2026-12-16',[a]);
  const text=m.show({on:true,model:b.model,today,days:[today,previous],limits:{perPlayer:60,perDay:20000}});
  for(const s of ['0,2625','0,18','Оценка 0,4425 $','Диалоги','Фоновые реплики','225 мс','истекло время ожидания — 2','16.12.2026','14 дней','на игрока — 60'])assert.ok(text.includes(s),s);
  assert.equal(m.panel().hidden,false);
});

test('неизвестный тариф и старая схема обходятся без цены; текст новостей выводится как текст',()=>{
  const m=moderator(),label='<b>Новости с Баумана</b>',row={...usage('claude-haiku-5-5','ambient'),provider:'anthropic'};
  const unknown=day('2026-12-17',[row]),old={n:3,tin:200,tout:15};
  const news={text:label,t:Date.parse('2026-12-17T12:00:00Z'),err:'empty',src:['https://example.test/news']};
  for(const today of [unknown,old]){
    const text=m.show({on:false,model:row.model,today,news});
    assert.ok(text.includes('Выключен'));assert.ok(text.includes(label));assert.ok(text.includes(news.src[0]));
    assert.ok(!text.includes('$'));assert.ok(!text.includes('undefined'));assert.ok(!text.includes('NaN'));
  }
  const mixed=m.show({on:true,today:day('2026-12-17',[usage('gpt-4o-mini','dialogue'),row])});
  assert.ok(mixed.includes('0,2625'));assert.ok(!mixed.includes('Оценка 0,2625 $'));
  m.show(null);assert.equal(m.panel().hidden,true);assert.equal(m.panel().children.length,0);
});
