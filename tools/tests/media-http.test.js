'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const fs=require('node:fs'), http=require('node:http'), os=require('node:os'), path=require('node:path'), vm=require('node:vm');

// Реальный HTTP-обработчик с крохотными файлами, без базы, WebSocket и внешней сети.
test('intro MP4 supports iOS range probes, seeking, HEAD and WebVTT',async t=>{
  const ROOT=fs.mkdtempSync(path.join(os.tmpdir(),'zk-film-'));
  const dir=path.join(ROOT,'img/video');
  fs.mkdirSync(dir,{recursive:true});
  fs.writeFileSync(path.join(dir,'intro-01.mp4'),'0123456789');
  fs.writeFileSync(path.join(dir,'empty.mp4'),'');
  fs.writeFileSync(path.join(dir,'intro-01.vtt'),'WEBVTT\n\n00:00.000 --> 00:01.000\nТы в Казани?\n');
  fs.writeFileSync(path.join(dir,'other.txt'),'unchanged');
  const src=fs.readFileSync(path.join(__dirname,'../../server/node/server.js'),'utf8');
  const server=vm.runInNewContext(src.slice(src.indexOf('// ---------- HTTP ----------'),src.indexOf('// ---------- WebSocket ----------'))+'\nserver',
    {http,fs,path,ROOT,MAP_DIR:null,URL,Buffer,now:Date.now,log:console.error});
  t.after(async()=>{
    await new Promise(resolve=>{server.close(resolve);server.closeAllConnections();});
    fs.rmSync(ROOT,{recursive:true,force:true});
  });
  await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve));
  const base='http://127.0.0.1:'+server.address().port+'/img/video/';
  const get=(headers={},method='GET',file='intro-01.mp4?v=1')=>fetch(base+file,{method,headers});
  const full=await get();
  assert.equal(full.status,200);
  assert.equal(full.headers.get('content-type'),'video/mp4');
  assert.equal(full.headers.get('accept-ranges'),'bytes');
  assert.equal(full.headers.get('content-length'),'10');
  assert.equal(await full.text(),'0123456789');
  const head=await get({range:'bytes=0-1'},'HEAD');
  assert.equal(head.status,200);
  assert.equal(head.headers.get('content-length'),'10');
  assert.equal(head.headers.get('accept-ranges'),'bytes');
  assert.equal(await head.text(),'');

  for(const [range,expected,body] of [['0-1','0-1','01'],['4-','4-9','456789'],['-3','7-9','789'],['8-25','8-9','89'],['-14','0-9','0123456789']]){
    const r=await get({range:'bytes='+range});
    assert.equal(r.status,206,range);
    assert.equal(r.headers.get('content-range'),'bytes '+expected+'/10');
    assert.equal(r.headers.get('content-length'),String(body.length));
    assert.equal(r.headers.get('content-type'),'video/mp4');
    assert.equal(await r.text(),body);
  }
  for(const range of ['10-','-0','7-2']){
    const r=await get({range:'bytes='+range});
    assert.equal(r.status,416,range);
    assert.equal(r.headers.get('content-range'),'bytes */10');
    assert.equal(await r.text(),'');
  }
  const empty=await get({range:'bytes=0-'},'GET','empty.mp4');
  assert.equal(empty.status,416);
  assert.equal(empty.headers.get('content-range'),'bytes */0');
  const etag=full.headers.get('etag');
  assert.equal((await get({'if-none-match':etag,range:'bytes=0-1'})).status,304);
  assert.equal(await (await get({'if-range':etag,range:'bytes=0-1'})).text(),'01');
  for(const headers of [{range:'bytes=0-1','if-range':'"older"'},{range:'bytes=0-1,5-6'},{range:'items=7-9'}]){
    const r=await get(headers);
    assert.equal(r.status,200);
    assert.equal(await r.text(),'0123456789');
  }
  const vtt=await get({},'GET','intro-01.vtt');
  assert.match(vtt.headers.get('content-type'),/^text\/vtt; charset=utf-8$/i);
  assert.match(await vtt.text(),/Ты в Казани\?/);
  const other=await get({range:'bytes=0-1'},'GET','other.txt');
  assert.equal(other.status,200);
  assert.equal(await other.text(),'unchanged');
});
