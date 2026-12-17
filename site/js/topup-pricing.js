// Один расчёт для витрины и сервера. В заказ записываем шкалу на дату выставления счёта.
(function(root){
  'use strict';
  const MIN=100,MAX=10000;
  const tariff=Object.freeze({
    rate:100,
    steps:Object.freeze([[100,0],[300,5],[500,10],[1000,15],[3000,20]].map(pair=>Object.freeze(pair)))
  });
  const presets=Object.freeze(tariff.steps.map(([rub])=>rub));
  // Остаток после частичного возврата может быть меньше минимума покупки.
  // Все сравнения до округления, расчёты в целых копейках и игровых рублях.
  function calculate(kopecks,plan){
    let percent=0;
    for(const [from,extra] of plan.steps){
      if(kopecks<from*100)break;
      percent=extra;
    }
    const base=Math.round(kopecks*plan.rate/100);
    const bonus=Math.round(kopecks*plan.rate*percent/10000);
    return {base,bonus,percent,game:base+bonus};
  }
  function quote(rub){
    if(!Number.isSafeInteger(rub)||rub<MIN||rub>MAX)return null;
    return calculate(rub*100,tariff);
  }
  const api=Object.freeze({MIN,MAX,tariff,presets,quote,calculate});
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  else root.cityTopup=api;
})(globalThis);
