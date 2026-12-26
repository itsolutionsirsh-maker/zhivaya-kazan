'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const dialogue=require('../../server/node/npc-dialogue');
const api=require('../../server/node/openai-npc');
const {clean}=require('../../site/js/modcore');
const codes=['support','confide','meet','friend','withdraw','pressure','respect'];
function turn(allowed){
  const scene={resident:'Алия, доверие высокое.',confidence:{allowed}};
  const content='Сцена: '+JSON.stringify(scene)+'\nJSON {reply,action,place,reaction}. Последняя реплика игрока: "Я рядом. Что случилось?"';
  return {kind:'dialogue',confidence:true,messages:[{role:'user',content}]};
}
const reply={reply:'Спасибо, мне сейчас важно это слышать.',action:'none',place:'',reaction:'support'};
const check=(request,fields)=>dialogue.validated({text:JSON.stringify({...reply,...fields})},request,clean);

test('private replies use one bounded completion and only the current scene on each model',async()=>{
  const body=turn(['support','meet','support','stop','none',null]);
  body.reactions=['confide']; // Client flags and old messages cannot unlock scenes.
  body.messages.unshift(turn(codes).messages[0],{role:'assistant',content:'Поговорим?'});
  const request=dialogue.prepare(body,clean,'');
  assert.equal(request.confidence,true);
  assert.match(request.system,/confidence\.allowed/);
  assert.match(request.system,/"reaction":"none"/);
  assert.doesNotMatch(request.system,/go —/);
  for(const model of [api.MODEL,api.LEGACY]){
    let calls=0;
    const result=await api.complete({...request,model,maxTokens:180,key:'mock',fetchImpl:async(_url,options)=>{
      calls++;
      const payload=JSON.parse(options.body);
      assert.equal(payload.store,false);
      assert.equal(payload.max_completion_tokens,180);
      const {name,strict,schema}=payload.response_format.json_schema;
      assert.equal(name,'resident_confidence');
      assert.equal(strict,true);
      assert.equal(schema.additionalProperties,false);
      assert.deepEqual(schema.required,Object.keys(reply));
      assert.deepEqual(schema.properties.action.enum,['none']);
      assert.deepEqual(schema.properties.place.enum,['']);
      assert.deepEqual(schema.properties.reaction.enum,['none','support','meet']);
      return Response.json({choices:[{finish_reason:'stop',message:{content:JSON.stringify(reply)}}]});
    }});
    assert.equal(calls,1);
    assert.deepEqual(JSON.parse(dialogue.validated(result,request,clean).text),reply);
  }
});

test('private dialogue validates reactions without letting model output trigger other features',()=>{
  const all=dialogue.prepare(turn(codes),clean,'');
  for(const reaction of ['none',...codes]){
    const result=check(all,{reaction,beat:'b',advice:'first',direction:'circle',trust:3,grant:500});
    assert.deepEqual(JSON.parse(result.text),{...reply,reaction});
  }
  const limited=dialogue.prepare(turn(['support']),clean,'');
  for(const reaction of ['meet','confide','friend','follow',undefined,null,{},['support']]){
    assert.equal(check(limited,{reaction}).error,'invalid');
  }
  for(const action of ['go','follow','stop','home',undefined,'confide']){
    assert.equal(check(all,{action}).error,'invalid');
  }
  assert.equal(check(all,{place:'Кафе'}).error,'invalid');
  assert.equal(check(all,{reply:'…'}).error,'invalid');
  const filtered=JSON.parse(check(all,{reply:'Не пиши в t.me/example и на +7 999 123 45 67.'}).text);
  assert.doesNotMatch(filtered.reply,/999|t\.me/);
  assert.equal(check(dialogue.prepare(turn([]),clean,''),{}).error,'invalid');
  assert.equal(check(dialogue.prepare(turn([]),clean,''),{reaction:'none'}).error,undefined);
});

test('missing scenes or conflicting modes cannot become movement requests, ordinary dialogue is unchanged',()=>{
  for(const extra of ['episodes','advice','direction']){
    assert.equal(dialogue.prepare({...turn(codes),[extra]:true},clean,''),null);
  }
  for(const allowed of [null,'meet',{support:true},undefined]){
    assert.equal(dialogue.prepare(turn(allowed),clean,''),null);
  }
  for(const content of ['Сцена: {bad}','Сцена: null','Я рядом','x'.repeat(4001)]){
    const body=turn(codes);
    body.messages.push({role:'user',content});
    assert.equal(dialogue.prepare(body,clean,''),null);
  }
  for(const confidence of ['true',false,undefined,1]){
    const ordinary=dialogue.prepare({...turn(codes),confidence},clean,'');
    assert.equal(ordinary.confidence,undefined);
    assert.deepEqual(JSON.parse(check(ordinary,{action:'follow'}).text),{reply:reply.reply,action:'follow',place:''});
  }
});
