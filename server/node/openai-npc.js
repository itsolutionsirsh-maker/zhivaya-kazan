'use strict';

const {dialogueMode}=require('./npc-dialogue.js');
const MODEL='gpt-6-luna';
const LEGACY='gpt-4o-mini';
const URL='https://api.openai.com/v1/chat/completions';
function dialogueFormat(mode){
  const properties={
    reply:{type:'string'},action:{type:'string',enum:['none','go','follow','stop','home']},place:{type:'string'}
  };
  if(mode?.passive){
    properties.action.enum=['none'];
    properties.place.enum=[''];
  }
  if(mode)properties[mode.field]={type:'string',enum:['none',...mode.values]};
  return {type:'json_schema',json_schema:{
    name:mode?.name||'resident_reply',strict:true,
    schema:{type:'object',additionalProperties:false,required:Object.keys(properties),properties}
  }};
}

async function complete(options){
  const {key,system,messages,json,maxTokens,kind,model=MODEL,signal,fetchImpl=fetch}=options;
  const dialogue=kind==='dialogue';
  const instruction=json&&!dialogue
    ?system+'\nЕсли запрошен JSON-массив, верни JSON-объект с одним полем "items", в котором лежит массив.'
    :system;
  const response=await fetchImpl(URL,{
    method:'POST',
    headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},
    signal:signal||AbortSignal.timeout(7000),
    redirect:'error',
    body:JSON.stringify({
      model,
      messages:[{role:'system',content:instruction},...messages],
      max_completion_tokens:maxTokens,
      ...(model===MODEL?{reasoning_effort:'none'}:{}),
      store:false,
      ...(dialogue?{response_format:dialogueFormat(dialogueMode(options))}:json?{response_format:{type:'json_object'}}:{})
    })
  });
  if(!response.ok){
    const error=new Error('OpenAI completion failed');
    error.status=response.status;
    throw error;
  }
  const value=await response.json();
  const choice=value.choices?.[0];
  const cached=value.usage?.prompt_tokens_details?.cached_tokens;
  return {
    model,
    text:typeof choice?.message?.content==='string'?choice.message.content.trim():'',
    refused:!!choice?.message?.refusal||choice?.finish_reason==='content_filter',
    incomplete:choice?.finish_reason==='length',
    usage:{
      input_tokens:value.usage?.prompt_tokens||0,
      output_tokens:value.usage?.completion_tokens||0,
      ...(cached?{cached_tokens:cached}:{})
    }
  };
}

// A project without access to the replacement model can keep playing during migration.
// Never retry a timeout, a throttled request or a response that might already be billed.
function client({preferred=MODEL,now=Date.now}={}){
  let fallbackUntil=0;
  function active(){return preferred===LEGACY||now()<fallbackUntil?LEGACY:MODEL;}
  async function run(options){
    const model=active(),signal=options.signal||AbortSignal.timeout(7000);
    try{return await complete({...options,model,signal});}
    catch(e){
      if(signal.aborted||model!==MODEL||![400,404].includes(e.status))throw e;
      const result=await complete({...options,model:LEGACY,signal});
      fallbackUntil=now()+3600000;
      return result;
    }
  }
  return {active,run};
}

module.exports={MODEL,LEGACY,complete,client};
