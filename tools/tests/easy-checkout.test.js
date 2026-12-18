'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const script=fs.readFileSync(path.join(__dirname,'../../site/js/pay.js'),'utf8');

test('Касса оставляет нижнюю строку с оплатой вне прокрутки, обёртки создаёт ui.js',()=>{
  const html=fs.readFileSync(path.join(__dirname,'../../site/zhivaya-kazan.html'),'utf8');
  const dialog=html.slice(html.indexOf('id="shopModal"'),html.indexOf('<div class="modal" id="questModal"'));
  assert.doesNotMatch(dialog,/class="ui-sheet-(body|foot)"/);
  assert.match(dialog,/<div class="row"><button [^>]*id="shopGo"[^>]*>[^<]*<\/button><button [^>]*id="shopClose"[^>]*>[^<]*<\/button><\/div>\s*<\/div>\s*<\/div>\s*$/);
  assert.ok(dialog.indexOf('id="shopMail"')<dialog.indexOf('id="shopAfford"'));
});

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
      setAttribute(){},removeAttribute(){},after(){},append(...nodes){this.children.push(...nodes);},
      replaceChildren(...nodes){this.children=nodes;},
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
      orders.push({action,...body});return {ok:1,id:'fixture',game:body.expectedGame,url:'https://checkout.invalid/'};
    }};
  g.window=g;g.cityTopup=require('../../site/js/topup-pricing.js');
  g.citySpend=require('../../site/js/spend-catalog.js');
  vm.runInNewContext(script,g,{filename:'pay.js'});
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
  assert.deepEqual(orders,[{action:'pay',token:'first',top:300,email:'',expectedGame:31500}]);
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

test('the checkout displays the whole payment bonus for typed amounts and presets',async()=>{
  const {ui,answer}=checkout();
  await answer({ok:1,hasEmail:true});
  const compact=s=>String(s).replace(/\s/g,'');
  const amounts=ui.shopTops.children.map(b=>+b.value);
  assert.deepEqual(amounts,[100,300,500,1000,3000]);
  for(const [rub,total,bonus] of [[100,10000,0],[300,31500,1500],[499,52395,2495],[500,55000,5000],
    [750,82500,7500],[1000,115000,15000],[3000,360000,60000],[10000,1200000,200000]]){
    const btn=ui.shopTops.children.find(b=>+b.value===rub);
    if(btn)btn.onclick();
    else {ui.shopSum.value=String(rub);ui.shopSum.oninput();}
    assert.ok(compact(ui.shopTotal.textContent).includes('+'+total+'игровых'));
    if(bonus)assert.ok(compact(ui.shopBreakdown.textContent).includes(rub*100+'+'+bonus+'бонусом'));
    assert.equal(compact(ui.shopGo.textContent),'Оплатить'+rub+'настоящих₽');
    if(rub===500){
      const labels=ui.shopAffordList.children.map(li=>li.children[0].textContent);
      assert.equal(ui.shopAfford.hidden,false);
      assert.ok(labels.some(t=>t.startsWith('Золотое имя')));
      assert.ok(labels.some(t=>t.startsWith('Фото вместо фигурки')));
      assert.ok(labels.every(t=>!/Именная статуя|Личная охрана|настоящих ₽/.test(t)));
      assert.equal(ui.shopServices.hidden,false);
      assert.match(ui.shopStatue.textContent,/Именная статуя/);
      assert.match(ui.shopGuard.textContent,/Личная охрана/);
      assert.doesNotMatch(ui.shopGuard.textContent,/хватит/);
    }
  }
  for(const raw of ['99','10001','0','','0.01','300.50','1e3']){
    ui.shopSum.value=raw;ui.shopSum.oninput();
    assert.equal(ui.shopGo.disabled,true);
    assert.equal(ui.shopBreakdown.textContent,'');
  }
});

test('a stale quote or missing calculation never redirects a player to checkout',async()=>{
  const {g,ui,answer}=checkout();
  await answer({ok:1,hasEmail:true});
  let redirects=0;g.location.assign=()=>redirects++;
  for(const reply of [{ok:1,game:50000},{ok:1},{err:'quote'}]){
    g.acctCall=async()=>({...reply,id:'wrong',url:'https://checkout.invalid/'});
    await ui.shopGo.onclick();
    assert.equal(redirects,0);
    assert.equal(ui.shopAfter.dataset.kind,'err');
  }
});

test('an earlier account response cannot enable payment on a new account',async()=>{
  const {g,ui,answer}=checkout();
  g.acct={token:'second'};g.paySync();
  await answer({ok:1,hasEmail:true});
  assert.equal(ui.shopGo.disabled,true);assert.equal(ui.shopMailRow.hidden,true);
  await answer({ok:1,hasEmail:false});
  assert.equal(ui.shopMailRow.hidden,false);assert.equal(ui.shopChangeMail.hidden,true);
});
