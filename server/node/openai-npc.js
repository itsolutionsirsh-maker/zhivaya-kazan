'use strict';

const MODEL='gpt-4o-mini';
const URL='https://api.openai.com/v1/chat/completions';

async function complete({key,system,messages,json,maxTokens,fetchImpl=fetch}){
  const instruction=json
    ?system+'\nЕсли запрошен JSON-массив, верни JSON-объект с одним полем "items", в котором лежит массив.'
    :system;
  const response=await fetchImpl(URL,{
    method:'POST',
    headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},
    signal:AbortSignal.timeout(12000),
    redirect:'error',
    body:JSON.stringify({
      model:MODEL,
      messages:[{role:'system',content:instruction},...messages],
      max_completion_tokens:maxTokens,
      store:false,
      ...(json?{response_format:{type:'json_object'}}:{})
    })
  });
  if(!response.ok){
    const error=new Error('OpenAI completion failed');
    error.status=response.status;
    throw error;
  }
  const value=await response.json();
  const choice=value.choices?.[0];
  return {
    text:typeof choice?.message?.content==='string'?choice.message.content.trim():'',
    refused:!!choice?.message?.refusal||choice?.finish_reason==='content_filter',
    incomplete:choice?.finish_reason==='length',
    usage:{
      input_tokens:value.usage?.prompt_tokens||0,
      output_tokens:value.usage?.completion_tokens||0
    }
  };
}

module.exports={MODEL,complete};
