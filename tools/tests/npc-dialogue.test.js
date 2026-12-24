'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const service=require('../../server/node/npc-dialogue');
const {NpcUsage}=require('../../server/node/npc-usage');
const api=require('../../server/node/openai-npc');
const {clean}=require('../../site/js/modcore');
const read=name=>fs.readFileSync(path.join(__dirname,'../../site/js',name+'.js'),'utf8');
const ok=()=>Response.json({choices:[{message:{content:'{"reply":"Идём!","action":"go","place":"Сказка"}'},finish_reason:'stop'}],
  usage:{prompt_tokens:800,completion_tokens:36,prompt_tokens_details:{cached_tokens:512}}});
const turn={kind:'dialogue',messages:[{role:'user',content:'Какая твоя любимая улица?'}]};
test('bounded history keeps the last question and omits unrelated news, links and numbers',()=>{
  const messages=Array.from({length:15},(_,i)=>({role:i%2?'user':'assistant',content:'x'.repeat(1600)}));
  messages.push({role:'user',content:'Я +7 999 123 45 67, t.me/example. Ты помнишь мой рисунок?'});
  const ready=service.prepare({kind:'dialogue',messages},clean,'В Казани прошёл фестиваль');
  assert.equal(ready.messages[0].role,'user');
  assert.match(ready.messages.at(-1).content,/рисунок\?$/);
  assert.doesNotMatch(JSON.stringify(ready),/999|t\.me|фестиваль/);
  assert.ok(ready.messages.reduce((total,m)=>total+m.content.length,0)<=4200);
  assert.equal(service.prepare({messages:[{role:'assistant',content:'x'}]},clean,''),null);
  const local=service.prepare({messages:[{role:'user',content:'Что нового в городе?'}]},clean,'Фестиваль');
  assert.match(local.system,/Фестиваль/);
});
test('a dialogue has a strict response contract and one measured completion',async()=>{
  const request=service.prepare(turn,clean,'');
  const result=await api.client().run({...request,maxTokens:180,key:'mock',fetchImpl:async(_url,opts)=>{
    const b=JSON.parse(opts.body);
    assert.equal(b.response_format.type,'json_schema');assert.equal(b.response_format.json_schema.strict,true);
    assert.equal(b.store,false);assert.equal(b.max_completion_tokens,180);
    assert.equal(b.model,'gpt-6-luna');assert.equal(b.reasoning_effort,'none');return ok();
  }});
  assert.deepEqual(service.usageOf(result.usage),{tin:800,tout:36,cached:512});
  assert.equal(JSON.parse(service.validated(result,request,clean).text).place,'Сказка');
  assert.deepEqual(service.usageOf({input_tokens:15,output_tokens:4,cache_creation_input_tokens:10,cache_read_input_tokens:20}),{tin:45,tout:4,cached:20});
});
test('episodes are opt-in on dialogue turns only and keep the old shape for other clients',()=>{
  const basic=service.prepare(turn,clean,'');
  const story=service.prepare({...turn,episodes:true},clean,'');
  assert.equal(story.episodes,true);
  assert.match(story.system,/"beat":"none"/);
  assert.match(story.system,/episodes/);
  assert.deepEqual(story.messages,basic.messages);
  for(const episodes of [undefined,false,'true',1,{}]){
    assert.deepEqual(service.prepare({...turn,episodes},clean,''),basic);
  }
  for(const kind of ['ambient','other']){
    const normal={...turn,kind,json:true};
    assert.deepEqual(service.prepare({...normal,episodes:true},clean,''),service.prepare(normal,clean,''));
  }
  const raw={reply:'У меня есть такая история.',action:'none',place:''};
  const parse=(request,fields)=>JSON.parse(service.validated({text:JSON.stringify({...raw,...fields})},request,clean).text);
  for(const beat of ['a','b']){
    assert.deepEqual(parse(story,{beat,extra:'ignored'}),{...raw,beat});
    assert.deepEqual(parse(basic,{beat}),raw);
  }
  for(const beat of ['none','A','x',['a'],{},null,undefined])assert.deepEqual(parse(story,{beat}),raw);
  for(const action of ['go','follow','stop','home','invalid',null,undefined]){
    // A go without a destination becomes none, but must still not turn into an episode.
    assert.deepEqual(parse(story,{beat:'a',action}),parse(basic,{action}));
  }
  const go={...raw,action:'go',place:'Дом чая'};
  assert.deepEqual(parse(story,{...go,beat:'b'}),go);
});
test('missing model falls back once and retains the working model; no retry on timeout or throttling',async()=>{
  const client=api.client(),seen=[];
  const opts={...turn,system:'json',maxTokens:180,fetchImpl:async(_url,request)=>{
    const b=JSON.parse(request.body);seen.push(b.model);
    if(b.model===api.MODEL)return new Response('',{status:404});
    assert.equal(b.reasoning_effort,undefined);return ok();
  }};
  await client.run(opts);await client.run(opts);
  assert.deepEqual(seen,[api.MODEL,api.LEGACY,api.LEGACY]);
  for(const failure of [()=>new Response('',{status:429}),()=>{throw new DOMException('Deadline','TimeoutError');}]){
    let requests=0;
    await assert.rejects(api.client().run({...opts,fetchImpl:async()=>{requests++;return failure();}}));
    assert.equal(requests,1);
  }
});
test('invalid model output cannot manufacture an action and cannot show an ellipsis as an answer',()=>{
  const request=service.prepare(turn,clean,'');
  for(const text of ['{}','{"reply":"…"}','{"reply":42}','{"reply":"сломано"']){
    assert.equal(service.validated({text},request,clean).error,'invalid');
  }
  const cleanReply=JSON.parse(service.validated({text:'{"reply":"Привет!","place":"Банк","action":"purchase","hotelChoice":"stay"}'},request,clean).text);
  assert.deepEqual(cleanReply,{reply:'Привет!',place:'',action:'none'});
  assert.equal(service.validated({refused:true},request,clean).error,'refused');
  assert.equal(service.validated({incomplete:true},request,clean).error,'incomplete');
});
test('background lines cannot exhaust the conversation budget and the daily total survives restart',()=>{
  const usage=NpcUsage(),limit={perPlayerDay:5,perDay:10};
  const reserve=()=>service.quotas(limit,usage,()=>usage.today().day);
  const first=reserve();
  assert.equal(first('1','ip','ambient'),null);assert.equal(first('1','ip','ambient'),'ambient_limit');
  for(let i=0;i<4;i++)assert.equal(first('1','ip','dialogue'),null);
  assert.equal(first('1','ip','dialogue'),'quota');
  for(let i=0;i<10;i++)usage.record({kind:'dialogue',ok:i<9});
  assert.equal(reserve()('2','ip','dialogue'),'budget');
});
function play(){
  const nodes={'chatBath':{}};
  const c=vm.createContext({
    $:()=>({addEventListener(){}}),document:{getElementById:()=>null},setTimeout(){},Image:class{},
    world:{pois:[{n:'Сказка',x:15,y:7,t:'cafe'}],squares:[]},player:{x:1,y:0,name:'Гость'},
    chatNpc:null,interior:null,contextForNpc:()=> 'Алия, студентка архитектурного. За столиком.',
    dist:(x,y,u,v)=>Math.hypot(x-u,y-v),fmtMoney:n=>n+' ₽',guestHomeOk:()=>false,modClean:clean,
    w:{x:1,y:2,folk:'alia',role:'resident',p:{age:24,name:'Алия',female:true,memory:[]}}
  });
  c.window=c;
  for(const file of ['companion','hotels','baths'])vm.runInContext(read(file),c);
  c.document.getElementById=id=>nodes[id];c.chatNpc=c.w;
  return {c,nodes,run:code=>vm.runInContext(code,c),say(text){
    c.w.p.memory.push({role:'user',content:text});return c.scriptedThink(c.w,text);
  }};
}
test('a named resident can refuse or accept a specific invitation and receives the preceding exchange',async()=>{
  const {c,say}=play();
  c.w.p.memory.push({role:'user',content:'Я рисую открытки.'},{role:'assistant',content:'Что нарисуешь?'});
  assert.equal(say('Алия, пойдём в кафе?').sure,false);
  let calls=0;
  c.sampleFn={json:async(turns,opts)=>{
    assert.equal(opts.kind,'dialogue');assert.match(turns[0].content,/открытки/);
    assert.match(turns.at(-1).content,/Сказка/);
    return ++calls===1?{reply:'Сейчас не могу, у меня пара.',action:'none'}:{reply:'Идём!',action:'go',place:'Сказка'};
  }};
  assert.equal((await c.npcThink(c.w)).action,'none');
  assert.equal((await c.npcThink(c.w)).action,'go');
  assert.equal(calls,2);
});
test('a question or refusal never books a trip; unrelated topics leave the hotel script',()=>{
  const {c,say,run}=play();
  for(const t of ['Где банк?','Где озеро Кабан?','Как доехать в гостиницу?','Я не хочу в номер','Расскажи о банке']){
    assert.equal(c.bathMatchText(t),null);assert.equal(c.hotelAskText(t),null);
  }
  assert.equal(say('Пойдём в Корстон?').action,'none');
  assert.equal(say('Как туда добраться на такси?').action,'none');
  assert.equal(say('Почему ты любишь архитектуру?').sure,false);
  assert.equal(say('Передумал, не поедем в отель').hotelChoice,undefined);
  assert.equal(c.w.p.dateHotel,null);assert.equal(run('companion'),null);
  assert.equal(say('Поехали в Корстон').hotelChoice,'go');
});
test('bath entry and its fee require the explicit button, never a delayed side effect of chat',()=>{
  const {run,nodes,say}=play();run('BATHS[0].x=5;BATHS[0].y=5');
  assert.match(say('Где ближайшая баня?').reply,/2800/);
  assert.equal(nodes.chatBath.bathChoice,undefined);
  assert.match(say('Пойдём в баню?').reply,/В баню/);
  assert.equal(nodes.chatBath.bathChoice.price,2800);
  assert.equal(run('companion'),null);
});
test('only a personal conversation may start a story and the model cannot pick an unavailable branch',async()=>{
  const {c,say,run,nodes}=play();
  run('bathSync()');assert.equal(nodes.chatBath.hidden,true);
  c.residentLife={boundary:()=>'',offers:()=>({b:'Открытка'})};
  const prompt='Расскажешь, что у тебя случилось?';
  assert.equal(say(prompt).sure,false);
  let beat='a',calls=0;
  c.sampleFn={json:async(turns,opts)=>{
    if(++calls<=2){
      assert.equal(opts.episodes,true);
      assert.match(turns.at(-1).content,/Открытка/);
    }else assert.equal(opts.episodes,undefined);
    return {reply:'Есть одна история.',action:'none',place:'',beat};
  }};
  assert.equal((await c.npcThink(c.w)).beat,undefined);
  beat='b';assert.equal((await c.npcThink(c.w)).beat,'b');
  assert.equal((await c.npcThink(c.w,'Вслух')).beat,undefined);
  say('Алия, пойдём в кафе?');
  assert.equal((await c.npcThink(c.w)).beat,undefined);assert.equal(calls,4);
});
