'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const script=fs.readFileSync(path.join(__dirname,'../../site/js/pay.js'),'utf8');

// Run the actual checkout with a controllable account lookup. No network or browser navigation.
function checkout(){
  const ui={},pending=[],orders=[],timers=new Map();
  let now=0;
  function tick(ms){
    now+=ms;
    for(const [fn,at] of timers)if(at<=now){timers.delete(fn);fn();}
  }
  function element(){
    return {hidden:true,value:'',children:[],dataset:{},validity:{valid:true},
      setAttribute(){},removeAttribute(){},after(){},append(child){this.children.push(child);},
      focus(){doc.activeElement=this;},blur(){doc.activeElement=null;}};
  }
  const doc={readyState:'complete',addEventListener(){},querySelector:()=>null,
    createElement:element,getElementById:id=>ui[id]??=element()};
  doc.getElementById('shopSum').value='500';
  const g={document:doc,location:{search:'',assign(){}},URLSearchParams,addEventListener(){},
    setTimeout(fn,ms){timers.set(fn,now+ms);return fn;},clearTimeout(fn){timers.delete(fn);},
    sessionStorage:{getItem:()=>null,setItem(){},removeItem(){}},cityPlatform:{id:'web'},
    Net:{acct:true,pay:true,syncReady:true},acct:{token:'first'},player:{money:20000},
    acctCall(action,body){
      if(body.check)return new Promise((resolve,reject)=>pending.push({resolve,reject}));
      orders.push({action,...body});return {ok:1,id:'fixture',url:'https://checkout.invalid/'};
    }};
  g.window=g;vm.runInNewContext(script,g,{filename:'pay.js'});
  ui.balanceTopUp.onclick();
  async function answer(data){
    const request=pending.shift();
    if(data instanceof Error)request.reject(data);else request.resolve(data);
    await new Promise(resolve=>setImmediate(resolve));
  }
  return {ui,g,orders,answer,tick};
}

test('slow email lookup keeps amount selection available and saved email is reversible',async()=>{
  const {ui,orders,answer}=checkout();
  assert.equal(ui.shopMailRow.hidden,true);
  assert.equal(ui.shopGo.disabled,true);
  assert.equal(ui.shopTops.hidden,false);
  const preset=ui.shopTops.children.find(b=>+b.value===300);
  assert.ok(!preset.disabled);preset.onclick();
  assert.equal(+ui.shopSum.value,300);
  assert.equal(ui.shopGo.disabled,true);
  await answer({ok:1,hasEmail:true});
  assert.equal(ui.shopGo.disabled,false);
  assert.equal(ui.shopMailRow.hidden,true);
  assert.equal(ui.shopChangeMail.hidden,false);ui.shopChangeMail.onclick();
  assert.equal(ui.shopMailRow.hidden,false);ui.shopMail.value='alternate@example.org';
  assert.equal(ui.shopChangeMail.hidden,false);ui.shopChangeMail.onclick();
  assert.equal(ui.shopMailRow.hidden,true);
  await ui.shopGo.onclick();
  assert.deepEqual(orders,[{action:'pay',token:'first',top:300,email:''}]);
});

test('failed email lookup allows manual checkout',async()=>{
  const {ui,orders,answer}=checkout();
  await answer(new Error('offline'));
  assert.equal(ui.shopMailRow.hidden,false);
  assert.ok(!ui.shopMail.disabled);
  ui.shopMail.value='buyer@example.org';ui.shopMail.oninput({target:ui.shopMail});
  assert.equal(ui.shopGo.disabled,false);await ui.shopGo.onclick();
  assert.equal(orders[0].email,'buyer@example.org');
});

test('after 2.5 seconds manual entry wins over a late lookup until the player switches back',async()=>{
  const {ui,orders,answer,tick}=checkout();
  tick(2499);assert.equal(ui.shopMailRow.hidden,true);
  tick(1);assert.equal(ui.shopMailRow.hidden,false);
  ui.shopMail.focus();ui.shopMail.value='alternate@example.org';
  ui.shopMail.oninput({target:ui.shopMail});ui.shopMail.blur();
  await answer({ok:1,hasEmail:true});
  assert.equal(ui.shopMailRow.hidden,false);
  assert.equal(ui.shopMail.value,'alternate@example.org');
  assert.equal(ui.shopChangeMail.hidden,false);ui.shopChangeMail.onclick();
  assert.equal(ui.shopMailRow.hidden,true);
  await ui.shopGo.onclick();assert.equal(orders[0].email,'');
});

test('an earlier account response cannot enable payment on a new account',async()=>{
  const {g,ui,answer}=checkout();
  g.acct={token:'second'};g.paySync();
  await answer({ok:1,hasEmail:true});
  assert.equal(ui.shopGo.disabled,true);assert.equal(ui.shopMailRow.hidden,true);
  await answer({ok:1,hasEmail:false});
  assert.equal(ui.shopMailRow.hidden,false);assert.equal(ui.shopChangeMail.hidden,true);
});
