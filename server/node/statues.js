'use strict';
const fs=require('node:fs'),crypto=require('node:crypto');
const PRICE=require('../../site/js/spend-catalog.js').STATUE.price,DAY=86400000;
function Statues({file,checkPoint,gateway,changed=()=>{},now=Date.now}){
  let rows=new Map(),storageError=false;
  if(file)try{
    rows=new Map(JSON.parse(fs.readFileSync(file,'utf8')).map(r=>[r.id,r]));
  }catch(e){if(e.code!=='ENOENT')storageError=true;}
  const issuing=new Map(),checking=new Map(),lastCheck=new Map();
  const displayed=new Map([...rows].filter(([,r])=>r.status==='paid'&&r.started+DAY>now()));
  function store(r){
    if(storageError)throw Error('unreadable statue orders');
    const next=new Map(rows);next.set(r.id,r);
    if(file){fs.writeFileSync(file+'.tmp',JSON.stringify([...next.values()]));fs.renameSync(file+'.tmp',file);}
    rows=next;if(r.status==='paid'&&r.started+DAY>now())displayed.set(r.id,r);else displayed.delete(r.id);return r;
  }
  function publicItem(r){return {id:r.id,x:r.x,y:r.y,name:r.name,color:r.color,pose:r.pose,until:r.started+DAY};}
  function snapshot(){const t=now(),items=[];
    for(const [id,r] of displayed){if(r.started+DAY<=t)displayed.delete(id);else items.push(publicItem(r));}
    return {now:t,items};
  }
  function result(r){return {ok:1,id:r.id,status:r.status,until:r.started?r.started+DAY:undefined,url:r.status==='pending'?r.url:undefined};}
  function forCallback(body){
    if(typeof body.payload==='string'&&body.payload.startsWith('statue-'))return body.payload;
    if(typeof body.id==='string')for(const r of rows.values())if(r.tx===body.id)return r.id;
    return null;
  }
  async function reconcile(id,tx){
    const row=rows.get(id);
    if(!row||!tx||row.tx&&row.tx!==tx)return;
    const live=await gateway.remote(tx);
    if(!live||live.payload&&live.payload!==id||!row.tx&&live.payload!==id)return;
    const r=rows.get(id);if(r.tx&&r.tx!==tx||r.status==='chargeback')return;
    if(live.status==='CONFIRMED'&&r.status!=='paid'&&live.paymentDetails?.currency==='RUB'&&+live.paymentDetails.amount===PRICE){
      store({...r,tx,status:'paid',started:now(),url:null});changed();
    }else if(live.status==='CHARGEBACKED'){
      store({...r,tx,status:'chargeback',url:null});changed();
    }else if(live.status==='CANCELED'&&r.status!=='paid'){
      store({...r,tx,status:'canceled',url:null});
    }
  }
  async function callback(headers,body,id){
    if(!gateway.authenticated(headers))return 401;
    const row=rows.get(id);if(!row)return 200;
    try{await reconcile(id,row.tx||body.id);return 200;}catch(e){return 503;}
  }
  async function checkout(account,body,urls,ip){
    if(!gateway.on()||storageError)return {err:'off'};
    const {x,y,request,email}=body,pose=body.pose==='wave'?'wave':'classic';
    if(!Number.isFinite(x)||!Number.isFinite(y)||!Number.isSafeInteger(x*2)||!Number.isSafeInteger(y*2))return {err:'bounds'};
    if(typeof request!=='string'||!/^[a-f0-9-]{36}$/i.test(request))return {err:'request'};
    if(typeof email!=='string'||email.length>80||!/^\S+@\S+\.\S+$/.test(email))return {err:'email'};
    const id='statue-'+crypto.createHash('sha256').update(account.k+'|'+request).digest('hex').slice(0,32);
    const prior=rows.get(id);
    if(prior&&(prior.x!==x||prior.y!==y||prior.pose!==pose))return {err:'point'};
    if(prior&&prior.status!=='creating')return result(prior);
    if(issuing.has(id))return issuing.get(id);
    const job=(async()=>{
      const issue=await checkPoint(x,y);if(issue)return {err:issue};
      const r=prior||store({id,k:account.k,name:account.name,color:account.color,pose,x,y,status:'creating',at:now()});
      const made=await gateway.invoice(account.k,{rub:PRICE,title:'Именная статуя в Казани на 24 часа'},id,urls,ip,email);
      if(made.err)return made;
      const latest=rows.get(id);
      if(latest.status!=='creating')return result(latest);
      return result(store({...r,tx:made.transactionId,url:made.url,status:'pending'}));
    })();
    issuing.set(id,job);
    try{return await job;}finally{issuing.delete(id);}
  }
  async function recover(){
    if(!gateway.on())return;
    const t=now();
    for(const r of [...rows.values()].filter(r=>r.status==='pending'&&r.tx&&t-(lastCheck.get(r.id)??-Infinity)>=(t-r.at<DAY?60000:3600000)).slice(0,6)){
      lastCheck.set(r.id,t);
      try{await status(r.k,r.id);}catch{} // the webhook and next reconciliation can still finish this order
    }
  }
  async function status(k,id){
    let r=rows.get(id);if(!r||r.k!==k)return {err:'unknown'};
    if(r.status==='pending'&&r.tx){
      if(!checking.has(id))checking.set(id,reconcile(id,r.tx).finally(()=>checking.delete(id)));
      await checking.get(id);r=rows.get(id);
    }
    return result(r);
  }
  return {checkout,status,snapshot,forCallback,callback,recover};
}
module.exports={Statues,PRICE,DAY};
