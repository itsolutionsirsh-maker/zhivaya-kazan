const test=require('node:test');const assert=require('node:assert');const fs=require('fs');const path=require('path');
const src=f=>fs.readFileSync(path.join(__dirname,'..','..','site','js',f),'utf8');
test('vibe overlay stops its looping video when hidden',()=>{
  const m=src('venue-vibes.js').match(/function hideVibe\(\)\{[^\n]*/);assert.ok(m);
  assert.match(m[0],/\.pause\(\)/);assert.match(m[0],/removeAttribute\('src'\)/);
});
test('chase escape done runs once when called twice',()=>{
  const s=src('patrols.js');const body=s.slice(s.indexOf('function chaseEscape'),s.indexOf('function patrolAction'));
  const ev=[];const el={style:{},remove(){},pause(){},removeAttribute(){},load(){},play(){return Promise.resolve();}};
  const document={createElement:()=>el,body:{appendChild(){}}};const player={x:0,y:0,busy:false};
  const timers=[];const setTimeout=(f)=>{timers.push(f);return 1;};const clearTimeout=()=>{};
  const fn=new Function('document','player','addEvent','setHint','setTimeout','clearTimeout',body+';return chaseEscape;')(document,player,(t)=>ev.push(t),()=>{},setTimeout,clearTimeout);
  fn({});el.onended();timers.forEach(f=>f());
  assert.strictEqual(ev.filter(t=>t.startsWith('Убежали')).length,1);assert.strictEqual(player.busy,false);
});
