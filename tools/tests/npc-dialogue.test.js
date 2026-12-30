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
function newsFixture(provider,age){
  const src=fs.readFileSync(path.join(__dirname,'../../server/node/server.js'),'utf8');
  const state={time:Date.UTC(2026,11,30,12),calls:0,feed:'',reply:''};
  const cache={text:'Старый фестиваль',t:state.time-age,src:['old']};
  const context={
    path,DATA:'mock',Date:{now:()=>state.time},ENV:{},npcProvider:provider,
    fs:{readFileSync:()=>JSON.stringify(cache),writeFileSync(){},renameSync(){}},
    bulletin:{news:()=>state.feed,snapshot:()=>({checked:state.time})},
    require:()=>({FEED:'press'}),mskDay:()=>'',clean,Mod:{clean},LLM:{},
    setTimeout(){},setInterval(){},log(){},
    claudeClient:()=>({messages:{create:async()=>{
      state.calls++;
      if(state.reply===null)throw Error('offline');
      return {content:[{type:'text',text:state.reply}]};
    }}})
  };
  const code=src.slice(src.indexOf('const NEWS='),src.indexOf('async function completeNpc('));
  return {...vm.runInNewContext(code+'\n({NEWS,npcNews,newsRefresh})',context),state,cache};
}
test('failed news refreshes never extend a stale cache and retry after an hour',async()=>{
  const {state,cache,NEWS,npcNews,newsRefresh}=newsFixture('anthropic',4*86400e3);
  for(const failure of [null,'- Новостей нет']){
    state.reply=failure;
    await newsRefresh();
    assert.equal(NEWS.t,cache.t);assert.equal(npcNews().text,'');
    const calls=state.calls;
    state.time+=3600e3-1;await newsRefresh();assert.equal(state.calls,calls);
    state.time++;
  }
  assert.equal(state.calls,2);
  state.reply='- Открыли каток в центре Казани';
  await newsRefresh();assert.equal(state.calls,3);
  assert.equal(npcNews().t,state.time);assert.equal(npcNews().text,state.reply);
  state.time+=11*3600e3;await newsRefresh();assert.equal(state.calls,3);
  state.time+=3600e3;await newsRefresh();assert.equal(state.calls,4);
});
test('OpenAI only uses the city feed and future cache entries cannot defer refresh',async()=>{
  const ai=newsFixture('openai',60000);
  await ai.newsRefresh(true);assert.equal(ai.state.calls,0);
  assert.equal(ai.npcNews().text,'');
  ai.state.feed='Открытие нового сквера';assert.equal(ai.npcNews().text,ai.state.feed);
  ai.state.feed='';assert.equal(ai.npcNews().text,'');
  const future=newsFixture('anthropic',-86400e3);
  assert.equal(future.npcNews().text,'');
  await future.newsRefresh();assert.equal(future.state.calls,1);
  const recent=newsFixture('anthropic',60000);
  assert.equal(recent.npcNews().text,recent.cache.text);
  recent.state.time-=120000;assert.equal(recent.npcNews().text,'');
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
test('advice and direction are explicit mutually exclusive hints on personal non-action turns',()=>{
  const basic=service.prepare(turn,clean,'');
  const raw={reply:'У стены Кремля, верно?',action:'none',place:''};
  const parse=(request,fields)=>JSON.parse(service.validated({text:JSON.stringify({...raw,...fields})},request,clean).text);
  for(const [field,choices] of [['advice',['first','second']],['direction',['personal','circle']]]){
    const ready=service.prepare({...turn,[field]:true},clean,'');
    assert.equal(ready[field],true);
    assert.ok(ready.system.includes('"'+field+'":"none"'));assert.doesNotMatch(ready.system,/beat/);
    for(const choice of choices){
      const mixed={beat:'a',direction:'personal',advice:'first',[field]:choice};
      assert.deepEqual(parse(ready,mixed),{...raw,[field]:choice});
      assert.deepEqual(parse(basic,mixed),raw);
      for(const action of ['go','follow','home','stop','invalid',null,undefined]){
        assert.deepEqual(parse(ready,{...mixed,action}),parse(basic,{action}));
      }
    }
    for(const value of ['none','a',1,{},[choices[0]],null,undefined])assert.deepEqual(parse(ready,{[field]:value}),raw);
    for(const value of ['true',false,1,{}])assert.deepEqual(service.prepare({...turn,[field]:value},clean,''),basic);
    for(const kind of ['ambient','other']){
      const base={...turn,kind,json:true};
      assert.deepEqual(service.prepare({...base,[field]:true},clean,''),service.prepare(base,clean,''));
    }
    for(const conflict of ['episodes','direction','advice'].filter(k=>k!==field)){
      assert.deepEqual(service.prepare({...turn,[field]:true,[conflict]:true},clean,''),basic);
    }
  }
});
test('a player’s own wording produces one HTTP request and only a suggestion for the pending question',async()=>{
  const {c,say}=play();
  const prompt='Я бы поспрашивал прохожих возле кремлёвской стены.';
  const advice={ask:'Где искать адресата?',first:'Проводите поезд на вокзале',second:'Спросите у стены Кремля'};
  c.residentLife={advice:(w,t)=>{assert.equal(w,c.w);assert.equal(t,prompt);return advice;},
    offers:()=>assert.fail('no second story'),direction:()=>assert.fail('no new thread')};
  assert.equal(say(prompt).sure,false);
  const requests=[];
  Object.assign(c,{AbortController,clearTimeout,setInterval(){},addEventListener(){},localStorage:{getItem:key=>key==='zk.cid'?'0123456789abcdef':null},
    fetch:async(url,options)=>{
      assert.equal(url,'api.php');
      const body=JSON.parse(options.body);requests.push(body);
      const ready=service.prepare(body,clean,'');
      const answer={reply:'Поспрашивать у кремлёвской стены, правильно?',action:'none',place:'',advice:'second',direction:'circle',beat:'b'};
      return Response.json(service.validated({text:JSON.stringify(answer)},ready,clean));
    }});
  c.document.addEventListener=()=>{};
  vm.runInContext(read('net'),c);
  c.sampleFn=c.makeHttpSample();
  const result=await c.npcThink(c.w);
  assert.equal(result.advice,'second');assert.equal(result.action,'none');
  assert.equal(result.direction,undefined);assert.equal(result.beat,undefined);
  assert.equal(requests.length,1);
  const [body]=requests;assert.equal(body.advice,true);assert.equal(body.episodes,undefined);assert.equal(body.direction,undefined);
  const content=body.messages.at(-1).content;
  assert.deepEqual(JSON.parse(content.split('\n')[0].slice('Сцена: '.length)).advice,advice);
  assert.match(content,/JSON \{reply,action,place,advice\}/);assert.ok(content.endsWith(JSON.stringify(prompt)));
  for(const options of [{advice:true,episodes:true},{advice:'true'},{direction:1},{direction:true,advice:true}]){
    await c.sampleFn.json('Обычный разговор',{kind:'dialogue',...options});
    const b=requests.at(-1);assert.equal(b.advice,undefined);assert.equal(b.direction,undefined);assert.equal(b.episodes,undefined);
  }
  await c.sampleFn.json('До встречи',{kind:'dialogue',direction:true});
  assert.equal(requests.at(-1).direction,true);
});
test('direction is constrained to available themes and cannot accompany movement, public talk or another story',async()=>{
  const {c,say}=play();
  const themes={personal:'Ещё раз посидеть вдвоём'};
  let chosen='circle',action='none',calls=0;
  c.residentLife={boundary:()=>'',direction:()=>themes};
  say('Мне нравится проводить время с тобой');
  c.sampleFn={json:async(turns,opts)=>{
    calls++;
    if(calls<=4){
      assert.equal(opts.direction,true);assert.match(turns.at(-1).content,/JSON \{reply,action,place,direction\}/);
      assert.match(turns.at(-1).content,/посидеть вдвоём/);
    }else assert.equal(opts.direction,undefined);
    return {reply:'Мне тоже приятно здесь сидеть.',action,place:'',advice:'second',direction:chosen,beat:'b'};
  }};
  assert.equal((await c.npcThink(c.w)).direction,undefined);
  chosen='personal';assert.equal((await c.npcThink(c.w)).direction,'personal');
  themes.circle='Компания друзей';chosen='circle';assert.equal((await c.npcThink(c.w)).direction,'circle');
  action='follow';assert.equal((await c.npcThink(c.w)).direction,undefined);
  action='none';
  assert.equal((await c.npcThink(c.w,'Вслух')).direction,undefined);
  c.residentLife.offers=()=>({b:'Открытка'});
  const story=await c.npcThink(c.w);assert.equal(story.beat,'b');assert.equal(story.direction,undefined);
  c.residentLife.offers=()=>null;
  say('Алия, пойдём в кафе?');
  assert.equal((await c.npcThink(c.w)).direction,undefined);
  assert.equal(calls,7);
});
