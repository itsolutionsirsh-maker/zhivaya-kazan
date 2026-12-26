'use strict';

const test=require('node:test');
const assert=require('node:assert/strict');
const {complete,MODEL}=require('../../server/node/openai-npc.js');

const key='sk-proj-test-key-for-this-unit-test';
const messages=[
  {role:'user',content:'Куда пойдём?'},
  {role:'assistant',content:'Давай в Дом чая.'},
  {role:'user',content:'Тогда веди.'}
];
const reply={reply:'Айда, покажу дорогу.',action:'go',place:'Дом чая'};
const request={key,system:'Отвечай от лица жителя Казани. Верни JSON.',messages,maxTokens:1200};
function respond(content,finish_reason='stop',refusal=null){
  return Response.json({choices:[{finish_reason,message:{content,refusal}}],
    usage:{prompt_tokens:110,completion_tokens:15}});
}

test('OpenAI preserves NPC context, response format and usage without storing requests',async()=>{
  const text=JSON.stringify(reply);
  const result=await complete({...request,json:true,fetchImpl:async(url,options)=>{
    assert.equal(url,'https://api.openai.com/v1/chat/completions');
    assert.equal(options.headers.Authorization,'Bearer '+key);
    assert.equal(options.redirect,'error');
    const body=JSON.parse(options.body);
    assert.equal(body.model,MODEL);
    assert.deepEqual(body.messages.slice(1),messages);
    assert.ok(body.messages[0].content.startsWith(request.system));
    assert.match(body.messages[0].content,/"items"/);
    assert.deepEqual(body.response_format,{type:'json_object'});
    assert.equal(body.max_completion_tokens,1200);
    assert.equal(body.store,false);
    return respond(text);
  }});
  assert.deepEqual(JSON.parse(result.text),reply);
  assert.deepEqual(result.usage,{input_tokens:110,output_tokens:15});
  assert.equal(result.refused,false);
  assert.equal(result.incomplete,false);
});

test('only opted-in dialogue adds the required beat enum, including on the legacy model',async()=>{
  const {LEGACY}=require('../../server/node/openai-npc.js');
  for(const model of [MODEL,LEGACY]){
    for(const episodes of [true,false,undefined,'true']){
      let calls=0;
      const story=episodes===true;
      const answer={reply:'Помню этот вечер.',action:'none',place:'',...(story?{beat:'b'}:{})};
      const result=await complete({...request,model,kind:'dialogue',episodes,json:true,fetchImpl:async(_url,opts)=>{
        calls++;
        const {response_format:format}=JSON.parse(opts.body);
        assert.equal(format.type,'json_schema');
        assert.equal(format.json_schema.strict,true);
        const {schema}=format.json_schema;
        assert.equal(schema.additionalProperties,false);
        assert.deepEqual(schema.required,Object.keys(answer));
        assert.deepEqual(Object.keys(schema.properties),Object.keys(answer));
        if(story)assert.deepEqual(schema.properties.beat,{type:'string',enum:['none','a','b']});
        return respond(JSON.stringify(answer));
      }});
      assert.equal(calls,1);
      assert.deepEqual(JSON.parse(result.text),answer);
    }
  }
});
test('plain text requests do not ask for JSON',async()=>{
  const result=await complete({...request,json:false,fetchImpl:async(_url,options)=>{
    const body=JSON.parse(options.body);
    assert.equal(body.response_format,undefined);
    assert.equal(body.messages[0].content,request.system);
    return respond('  Привет!  ');
  }});
  assert.equal(result.text,'Привет!');
});

test('OpenAI refusal and truncation can use the normal scripted fallback',async()=>{
  const refused=await complete({...request,fetchImpl:async()=>respond(null,'stop','Refusal')});
  assert.equal(refused.refused,true);
  assert.equal(refused.text,'');
  const filtered=await complete({...request,fetchImpl:async()=>respond(null,'content_filter')});
  assert.equal(filtered.refused,true);
  const truncated=await complete({...request,fetchImpl:async()=>respond('{"reply":','length')});
  assert.equal(truncated.incomplete,true);
});

test('HTTP errors preserve status without including credentials or provider error contents',async()=>{
  for(const status of [401,403,429,503]){
    await assert.rejects(complete({...request,fetchImpl:async()=>Response.json({error:key},{status})}),
      error=>error.status===status&&!error.message.includes(key));
  }
});
test('advice and followup direction use a single strict completion for each supported model',async()=>{
  const {LEGACY}=require('../../server/node/openai-npc.js');
  for(const model of [MODEL,LEGACY]){
    for(const [field,values] of [['advice',['first','second']],['direction',['personal','circle']]]){
      let calls=0;
      const answer={reply:'Понимаю тебя.',action:'none',place:'',[field]:values[0]};
      const result=await complete({...request,model,kind:'dialogue',[field]:true,json:true,fetchImpl:async(_url,options)=>{
        calls++;
        const body=JSON.parse(options.body);
        assert.equal(body.response_format.type,'json_schema');
        const {name,schema,strict}=body.response_format.json_schema;
        assert.equal(name,'resident_'+field);assert.equal(strict,true);
        assert.equal(schema.additionalProperties,false);
        assert.deepEqual(schema.required,Object.keys(answer));assert.deepEqual(Object.keys(schema.properties),Object.keys(answer));
        assert.deepEqual(schema.properties[field],{type:'string',enum:['none',...values]});
        return respond(JSON.stringify(answer));
      }});
      assert.equal(calls,1);assert.deepEqual(JSON.parse(result.text),answer);
    }
  }
});
