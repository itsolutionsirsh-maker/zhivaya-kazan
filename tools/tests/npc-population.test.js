const test=require('node:test');const assert=require('node:assert');const fs=require('fs');const path=require('path');
const src=fs.readFileSync(path.join(__dirname,'../../site/js/agents.js'),'utf8');
test('NPC population trimmed: 140 desktop / 95 weak',()=>{assert.match(src,/weak\?\{walkers:95,cars:60/);assert.match(src,/:\{walkers:140,cars:85/);});
test('NPC spawn and recycle radii widened',()=>{assert.ok(src.includes('i<POP.walkers*0.6?220:420'));assert.ok(src.includes('if(dist(w.x,w.y,px,py)<450)continue;'));assert.ok(src.includes('nodeNear(world.pedNodes,[px,py],340)'));assert.ok(src.includes('if(dist(p[0],p[1],px,py)<80)continue;w.node=n'));});
test('roles still police<4 courier<14',()=>{assert.ok(src.includes("i<4?'police':i<14?'courier':'resident'"));});
