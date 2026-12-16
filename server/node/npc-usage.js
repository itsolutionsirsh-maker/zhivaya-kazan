'use strict';
const fs=require('node:fs');

const DAY=86400000;
const kinds=new Set(['dialogue','ambient','other']);
const reasons=new Set(['timeout','refused','incomplete','invalid','auth','rate_limit','upstream','network','aborted','other']);
const moscowDay=ms=>new Date(ms+3*3600000).toISOString().slice(0,10);
const count=value=>Number.isSafeInteger(value)&&value>=0?value:0;
const duration=value=>Number.isFinite(value)&&value>=0&&value<=Number.MAX_SAFE_INTEGER;
const modelName=name=>typeof name==='string'&&name.length<=80&&/^(?:gpt|claude)-[a-z0-9]+(?:[.-][a-z0-9]+)*$/.test(name);

function NpcUsage({file,now=Date.now,models=[]}={}){
  const allowed=new Set(['gpt-4o-mini','claude-haiku-5-5',...models.filter(modelName)]);
  const days=new Map();
  let dirty=false;

  function trim(ms){
    const first=moscowDay(ms-13*DAY),last=moscowDay(ms);
    for(const day of days.keys())if(day<first||day>last){days.delete(day);dirty=true;}
    return last;
  }
  function bucket(day,source,stored=false){
    const provider=source.provider==='anthropic'||source.provider==='openai'?source.provider:'other';
    const prefix=provider==='openai'?'gpt-':provider==='anthropic'?'claude-':null;
    // В работе допустимы только модели из серверной конфигурации. История сохраняет имя при смене модели.
    const model=prefix&&modelName(source.model)&&source.model.startsWith(prefix)&&(stored||allowed.has(source.model))?source.model:'other';
    const kind=kinds.has(source.kind)?source.kind:'other';
    if(!days.has(day))days.set(day,[]);
    const rows=days.get(day);
    let row=rows.find(r=>r.provider===provider&&r.model===model&&r.kind===kind);
    if(!row){
      row={provider,model,kind,n:0,reasons:{},tin:0,tout:0,cached:0,ms:0,timed:0};
      rows.push(row);
    }
    return row;
  }
  function flush(){
    if(!file||!dirty)return true;
    try{
      fs.writeFileSync(file+'.tmp',JSON.stringify(Object.fromEntries(days)),{mode:0o600});
      fs.renameSync(file+'.tmp',file);
      dirty=false;return true;
    }catch{return false;}
  }
  if(file){
    try{
      const saved=JSON.parse(fs.readFileSync(file,'utf8'));
      for(const [day,rows] of Object.entries(saved)){
        if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||!Array.isArray(rows))continue;
        for(const entry of rows){
          if(!entry||typeof entry!=='object')continue;
          const row=bucket(day,entry,true);
          for(const k of ['n','tin','tout','cached','timed'])row[k]+=count(entry[k]);
          if(duration(entry.ms))row.ms+=entry.ms;
          for(const reason of reasons){
            const n=count(entry.reasons?.[reason]);if(n)row.reasons[reason]=(row.reasons[reason]||0)+n;
          }
        }
      }
      trim(now());flush();
    }catch{/* При первом запуске истории ещё нет. */}
  }
  function record(event){
    if(typeof event?.ok!=='boolean')return false;
    const row=bucket(trim(now()),event);
    if(event.ok)row.n++;
    else{
      const reason=reasons.has(event.reason)?event.reason:'other';
      row.reasons[reason]=(row.reasons[reason]||0)+1;
    }
    const input=count(event.tin);
    row.tin+=input;row.tout+=count(event.tout);row.cached+=Math.min(input,count(event.cached));
    if(duration(event.ms)){row.ms+=event.ms;row.timed++;}
    dirty=true;return flush();
  }
  function summary(day){
    const totals={day,rows:[],n:0,fails:0,tin:0,tout:0,cached:0,avgMs:0};
    let ms=0,timed=0;
    for(const row of days.get(day)||[]){
      const {provider,model,kind,n,tin,tout,cached}=row;
      const fails=Object.values(row.reasons).reduce((a,b)=>a+b,0);
      totals.rows.push({provider,model,kind,n,fails,reasons:{...row.reasons},tin,tout,cached,avgMs:row.timed?Math.round(row.ms/row.timed):0});
      totals.n+=n;totals.fails+=fails;totals.tin+=tin;totals.tout+=tout;totals.cached+=cached;
      ms+=row.ms;timed+=row.timed;
    }
    totals.avgMs=timed?Math.round(ms/timed):0;
    return totals;
  }
  function today(){const day=trim(now());flush();return summary(day);}
  function snapshot(){trim(now());flush();return {days:[...days.keys()].sort().reverse().map(summary)};}
  return {record,snapshot,today,flush};
}

module.exports={NpcUsage};
