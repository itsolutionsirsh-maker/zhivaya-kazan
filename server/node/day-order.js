'use strict';
const crypto=require('node:crypto');

// Один пробный счёт на аккаунт в пределах одной услуги, даже из разных вкладок.
// Повторно открываем только заказ с теми же параметрами и адресом чека.
function dayOrders(){
  const issuing=new Map();
  return async function place({account,body,id,rows,now,priceFor,offer,first,regular,match,result,status,create}){
    const k=account.k,prior=rows.get(id);
    const emailTag=crypto.createHash('sha256').update(body.email.trim().toLowerCase()).digest('hex');
    const changed=()=>({err:'quote',...offer(k)});
    const matchesPrice=rub=>body.expectedRub===undefined||body.expectedRub===rub;
    if(prior&&!match(prior))return {err:'point'};
    if(prior&&prior.status!=='creating'&&prior.status!=='pending')return result(prior);
    const price=priceFor(k);
    if(!matchesPrice(price))return changed();
    const lock=issuing.get(k);
    if(lock){
      if(lock.id===id&&lock.emailTag===emailTag&&match(lock.body))return lock.promise;
      return {err:'issuing'};
    }
    const job=async()=>{
      const trial=price===first&&first<regular;
      const open=trial?[...rows.values()].filter(r=>r.k===k&&r.rub===first&&r.status==='pending'):
        prior?.status==='pending'?[prior]:[];
      for(const pending of open){
        // Пропущенный callback мог уже завершить покупку. Не предлагаем оплатить её ещё раз.
        const current=await status(k,pending.id);
        if(current.status==='paid')return current;
        if(current.status==='pending'){
          if(pending.rub!==price||!matchesPrice(pending.rub))return changed();
          if(!match(pending)||pending.emailTag!==emailTag||!pending.url||
            now()>=(pending.expiresAt??pending.at+12*60*1000))return {err:'trial_pending'};
          return current;
        }
        if(pending.id===id||current.status!=='canceled')return current;
      }
      if(priceFor(k)!==price||prior&&prior.rub!==price)return changed();
      return create(price,emailTag);
    };
    const promise=Promise.resolve().then(job);
    issuing.set(k,{id,body,emailTag,promise});
    try{return await promise;}finally{issuing.delete(k);}
  };
}
module.exports={dayOrders};
