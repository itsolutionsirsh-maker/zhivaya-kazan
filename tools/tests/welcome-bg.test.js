const test=require('node:test');
const assert=require('node:assert');
const fs=require('fs');
const path=require('path');
const W=require('../../site/js/welcome-bg.js');
const html=fs.readFileSync(path.join(__dirname,'../../site/zhivaya-kazan.html'),'utf8');
const at=(utcH)=>new Date(Date.UTC(2026,11,24,utcH,30));

test('выбор ролика дня/вечера по МСК для desktop и mobile',()=>{
  const cases={3:'day',2:'night',6:'day',15:'day',16:'night',20:'night',0:'night'};
  for(const [h,k] of Object.entries(cases)){
    const d=W.pickWelcomeVideo(at(+h),false);
    assert.equal(d.kind,k,'desktop UTC '+h);
    assert.equal(d.src,'img/video/welcome-'+k+'.mp4');
    assert.equal(d.poster,'img/video/welcome-'+k+'.webp');
    const m=W.pickWelcomeVideo(at(+h),true);
    assert.equal(m.kind,k,'mobile UTC '+h);
    assert.equal(m.src,'img/video/welcome-'+k+'-mobile.mp4');
    assert.equal(m.poster,'img/video/welcome-'+k+'-mobile.webp');
  }
  assert.equal(W.mskHour(at(15)),18);
  assert.equal(W.mskHour(at(16)),19);
});

test('разметка видеофона и все медиафайлы на месте',()=>{
  const i=html.indexOf('id="profileModal"');
  const j=html.indexOf('id="welcomeBgVideo"');
  assert.ok(i>0&&j>i&&j<html.indexOf('id="profileTitle"'));
  const tag=html.slice(j-60,html.indexOf('>',j));
  for(const a of ['autoplay','muted','loop','playsinline','preload="metadata"'])assert.ok(tag.includes(a),a);
  assert.ok(/<script src="js\/welcome-bg\.js/.test(html));
  for(const f of [
    'welcome-day.mp4','welcome-day.webp','welcome-day-mobile.mp4','welcome-day-mobile.webp',
    'welcome-night.mp4','welcome-night.webp','welcome-night-mobile.mp4','welcome-night-mobile.webp'
  ]){
    assert.ok((fs.existsSync(path.join(__dirname,'../../site/img/video',f))?fs.statSync(path.join(__dirname,'../../site/img/video',f)).size:fs.statSync(path.join(__dirname,'../../site/img/video',f+'.b64')).size)>1000,f);
  }
});

test('видео останавливается при закрытии экрана входа и уважает prefers-reduced-motion',()=>{
  const src=fs.readFileSync(path.join(__dirname,'../../site/js/welcome-bg.js'),'utf8');
  assert.match(src,/prefers-reduced-motion: reduce/);
  assert.match(src,/modal\.hidden/);
  assert.match(src,/v\.pause\(\)/);
  assert.match(src,/wrap\.hidden=true/);
});
