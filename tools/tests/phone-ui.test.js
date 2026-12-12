const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const context=vm.createContext({});
vm.runInContext(fs.readFileSync(path.join(__dirname,'../../site/js/ui.js'),'utf8'),context);
const metrics=(...args)=>JSON.parse(JSON.stringify(context.uiViewportMetrics(...args)));
test('Telegram stable height anchors the HUD while the visual viewport fits the keyboard',()=>{
  assert.deepEqual(metrics(844,{height:520,offsetTop:12,scale:1},{viewportStableHeight:800},true),{stable:800,visible:520,top:12,keyboard:true});
});
test('ordinary browser and rotation use the current viewport',()=>{
  assert.deepEqual(metrics(390,{height:390,offsetTop:0,scale:1},null,false),{stable:390,visible:390,top:0,keyboard:false});
});
test('missing or invalid SDK height falls back to the browser',()=>{
  for(const value of [undefined,0,NaN,-1])assert.equal(metrics(640,null,{viewportStableHeight:value},false).stable,640);
});
test('a reduced viewport without text input is not treated as a keyboard',()=>{
  assert.equal(metrics(640,{height:400,scale:1},{viewportStableHeight:640},false).keyboard,false);
});
test('pinch zoom is not keyboard movement',()=>{
  assert.deepEqual(metrics(844,{height:422,offsetTop:20,scale:2},null,true),{stable:844,visible:844,top:0,keyboard:false});
});
test('only a deliberate downward drag closes a sheet',()=>{
  assert.equal(context.uiSwipeCloses(10,100),true);
  for(const [x,y] of [[0,30],[0,-100],[80,100],[40,72]])assert.equal(context.uiSwipeCloses(x,y),false);
});
test('stale input recovers, but open overlays and active scenes keep control',()=>{
  let overlay=false;
  const state={scene:'city',player:{busy:true,x:10,y:15},cine:null,METRO:{ride:null},SIT:{active:[]},
    document:{querySelector:()=>overlay?{}:null}};
  const main=fs.readFileSync(path.join(__dirname,'../../site/js/main.js'),'utf8');
  vm.runInNewContext(main.slice(main.indexOf('let idleBusySince'),main.indexOf('function frameBody')),state);
  const step=state.recoverIdleInput;
  for(const kind of ['overlay','metro','firstAid','cinematic']){
    state.player.busy=true;
    overlay=kind==='overlay';
    state.METRO.ride=kind==='metro'?{phase:'go'}:null;
    state.SIT.active=kind==='firstAid'?[{aiding:true}]:[];
    state.cine=kind==='cinematic'?{}:null;
    step(1000);step(3000);assert.equal(state.player.busy,true,kind);
  }
  state.cine=null;
  step(4000);step(5599);assert.equal(state.player.busy,true);
  step(5600);assert.equal(state.player.busy,false);
});
test('a new walk after idling and a long wait at a crossing keep their route',()=>{
  const player={busy:false,x:10,y:15},state={player,scene:'city'};
  const main=fs.readFileSync(path.join(__dirname,'../../site/js/main.js'),'utf8');
  vm.runInNewContext(main.slice(main.indexOf('let idleBusySince'),main.indexOf('function frameBody')),state);
  const step=state.recoverIdleInput,route=[[15,15]];
  step(0);player.waypoints=route;step(10000);assert.equal(player.waypoints,route);
  player.crossWait=true;step(22000);assert.equal(player.waypoints,route);
  player.crossWait=false;step(22100);player.x++;step(28000);assert.equal(player.waypoints,route);
  step(36001);assert.equal(player.waypoints,null);
});
test('rebuilding the feed does not restart the event lifetime',()=>{
  assert.equal(context.uiFeedRemaining(1000,1000),5500);
  assert.equal(context.uiFeedRemaining(1000,6000),500);
  assert.equal(context.uiFeedRemaining(1000,6500),0);
  assert.equal(context.uiFeedRemaining(1000,9000),0);
});
