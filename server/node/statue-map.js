'use strict';
const fs=require('node:fs/promises');
const path=require('node:path');
const widths=[14,12,11,9,7.5,6,6,5,4]; // same carriageways and lane widths as site/js/world.js
const CELL=128, FOOTPRINT=1.2;
function roadIndex(base){
  const grid=new Map(),bbox=base.meta.bbox.map(v=>v/10);
  function add(data,chunk){
    const node=i=>chunk&&i<0?base.nodes[-i-1]:data.nodes[i];
    for(const road of data.roads){
      const width=widths[road.c];if(!width)continue; // pedestrian streets and paths are available
      const radius=(road.l?Math.min(width*1.4,road.l*3.1+1):width)/2+FOOTPRINT;
      for(let i=1;i<road.p.length;i++){
        const a=node(road.p[i-1]),b=node(road.p[i]);
        const x=a[0]/10,y=a[1]/10,u=b[0]/10,v=b[1]/10,seg=[x,y,u-x,v-y,radius];
        for(let cy=Math.floor((Math.min(y,v)-radius)/CELL);cy<=Math.floor((Math.max(y,v)+radius)/CELL);cy++)
          for(let cx=Math.floor((Math.min(x,u)-radius)/CELL);cx<=Math.floor((Math.max(x,u)+radius)/CELL);cx++){
            const key=cx+','+cy;if(!grid.has(key))grid.set(key,[]);grid.get(key).push(seg);
          }
      }
    }
  }
  function check(x,y){
    if(!Number.isFinite(x)||!Number.isFinite(y)||x<bbox[0]||y<bbox[1]||x>bbox[2]||y>bbox[3])return 'bounds';
    for(const [a,b,dx,dy,r] of grid.get(Math.floor(x/CELL)+','+Math.floor(y/CELL))||[]){
      const len=dx*dx+dy*dy,t=len?Math.max(0,Math.min(1,((x-a)*dx+(y-b)*dy)/len)):0;
      if((x-a-t*dx)**2+(y-b-t*dy)**2<=r*r)return 'road';
    }
    return null;
  }
  add(base,false);return {add,check};
}
function statueMap(mapDir,fallback){
  let cached;
  const read=async f=>JSON.parse(await fs.readFile(f,'utf8'));
  async function build(dir,file){
    const base=await read(file),index=roadIndex(base);
    // A long road can cross the chosen chunk even if its midpoint belongs to a different file.
    if(dir)for(const key of Object.keys(base.meta.chunks)){
      if(!/^-?\d+_-?\d+$/.test(key))throw Error('map chunk');
      index.add(await read(path.join(dir,'c_'+key+'.json')),true);
    }
    return index.check;
  }
  return async(x,y)=>{
    const dir=mapDir(),file=dir?path.join(dir,'base.json'):fallback;
    const stat=await fs.stat(file),key=file+'|'+stat.mtimeMs;
    if(!cached||cached.key!==key)cached={key,ready:build(dir,file)};
    const job=cached;
    try{return (await job.ready)(x,y);}catch(e){if(cached===job)cached=null;throw e;}
  };
}
module.exports={statueMap,roadIndex};
