'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const press=require('../../server/node/city-brief.js');
const map=require('../../site/js/city-brief.js');
const rw=require('../../server/node/realworld.js');
const now=Date.parse('2026-12-30T08:00:00+03:00'),hour=3600000;
const rss=(...items)=>'<rss><channel>'+items.join('')+'</channel></rss>';
const at=(title,id=123456,t=now,lead='')=>'<item><title><![CDATA['+title+']]></title>'+
  '<link>https://www.tatar-inform.ru/news/test-'+id+'</link><pubDate>'+new Date(t).toUTCString()+
  '</pubDate><yandex:full-text>'+lead+'</yandex:full-text></item>';
const crash='В Казани на улице Пушкина произошло массовое ДТП',concert='В Казани откроют фестиваль';
test('Новости Казани. Только свежие местные публикации со ссылкой. Заголовок СМИ не может объявить тревогу',()=>{
  const result=press.readFeed(rss(at(crash),at(crash),at(concert,222222,now-hour),
    at('В Татарстане произошло массовое ДТП',311111),at('Под Казанью перекрыли дорогу',311112),
    at('В Казани откроют выставку',311113).replace('www.tatar-inform.ru','example.org'),
    at('В Казани объявили ракетную опасность и закрыли метро',311114),
    at('В Казани вчера произошло ДТП',311115),at('В Казани произошло ДТП',311116,now-3*hour),
    at('В Казани открыли театр',311117,now+hour)),now);
  assert.deepEqual(result.map(r=>r.kind),['crash','culture']);
  assert.deepEqual(result[0].streets,['Пушкина']);
  assert.equal(result[0].until,now+3*hour);
  assert.throws(()=>press.readFeed('<html>недоступно</html>',now));
});
const w={meta:{lon0:49.1,lat0:55.79,mlat:111320,mlon:62500},bbox:[-5000,-5000,5000,5000],
  roads:[{n:'улица Пушкина',p:[0,1],c:2},{n:'улица Баумана',p:[1,2],c:7}],
  nodes:[[0,0],[10,20],[30,40]]};
test('На карте — вся улица, известный перекрёсток или ничего. Два несвязанных места не объединяются',()=>{
  const e=press.readFeed(rss(at('В Казани произошло массовое ДТП',123456,now,'На улице Пушкина остановились машины.')),now)[0];
  assert.deepEqual(map.resolve(e,w).roads,[w.roads[0]]);
  assert.equal(map.resolve({...e,streets:[]},w),null);
  assert.equal(map.resolve({...e,streets:['Пушкина','Неизвестная']},w),null);
  assert.equal(map.resolve({...e,pin:[1,2]},w),null);
  assert.equal(map.resolve({...e,pin:[55.79,49.1]},w).x,0);
  const cross=map.resolve({...e,streets:['Пушкина','Баумана']},w);
  assert.deepEqual([cross.x,cross.y],[10,20]);
  assert.equal(map.resolve({...e,streets:['Пушкина','Баумана']},{...w,roads:[w.roads[0],{...w.roads[1],p:[2]}]}),null);
  assert.equal(map.resolve({kind:'traffic',title:'У Казанского Кремля'},w),null);
});
test('Модерация сохраняется. Сеть не мешает запуску. Устаревшие новости и ДТП не уходят в реплики жителей',async()=>{
  let t=now,offline=false;
  const files={},fs={writeFileSync:(k,v)=>files[k]=v,readFileSync:k=>files[k],renameSync:(k,m)=>files[m]=files[k]};
  const start=()=>press.create({now:()=>t,fs,file:'test',fetchFn:async url=>{
    assert.equal(url,press.FEED);
    return {ok:!offline,text:async()=>rss(at(crash),at(concert,222222))};
  }});
  let service=start();await service.refresh();
  assert.equal(service.snapshot().rows.length,2);
  assert.equal(service.news(),'− '+concert);
  const id='123456',pin=[55.8,49.1];
  assert.equal(service.moderate({id,op:'pin',pin:[100,200]}).err,'point');
  assert.equal(service.moderate({id,op:'pin',pin}).ok,1);
  service=start();await service.refresh();
  assert.deepEqual(service.snapshot().rows[0].pin,pin);
  assert.equal(service.moderate({id,op:'hide'}).rows.length,1);
  assert.equal(service.moderate({id,op:'reset'}).rows[0].pin,undefined);
  offline=true;t+=21*60000;await service.refresh();
  assert.equal(service.snapshot().error,true);assert.equal(service.snapshot().stale,true);
  assert.equal(service.news(),'');
  t+=3*hour;assert.equal(service.snapshot().rows.length,1);
  assert.equal(service.moderate({op:'pin',id,pin}).err,'item');
});
function post(message,id,when=now,channel='mchs_tatarstan'){
  return '<li class="channel-posts__item test"><a href="https://max.ru/'+channel+'/'+id+
    '"><p class="channel-post__content test"><span>'+message+'</span></p><time datetime="'+new Date(when).toISOString()+'"></time></a></li>';
}
test('Канал МЧС. Ссылка и время совпадают, будущее и чужие каналы пропускаются, отбой приходит отдельным постом',async()=>{
  let t=now;
  const start='РАКЕТНАЯ ОПАСНОСТЬ в Татарстане с 08 час. 00 мин.',end='ОТМЕНА РАКЕТНОЙ ОПАСНОСТИ в Татарстане с 08 час. 01 мин.';
  const url=rw.SOURCE.channel+'/start';
  const service=rw.RealWorld({now:()=>t,fetch:async u=>({ok:true,text:async()=>u===url?
    '<meta property="og:description" content="'+start+' 30.12.2026"><time datetime="'+new Date(now).toISOString()+'"></time>':
    post(end,'untrusted',now,'not_mchs')+post(end,'finished',now+60000)+post(start+'…','start')})});
  await service.pullAlerts();
  const a=service.snapshot();assert.equal(a.alerts.length,1);assert.equal(a.alerts[0].url,url);
  assert.match(a.alerts[0].text,/30.12.2026/);assert.equal(a.checkedAt,now);
  t+=60000;await service.pullAlerts();
  assert.deepEqual(service.snapshot().alerts,[]);assert.equal(service.snapshot().ended.length,1);
  t+=hour;assert.deepEqual(service.snapshot().ended,[]);
});
test('Неопределённость, отрицание, памятки и смешанные сообщения не меняют режим',()=>{
  for(const msg of ['В Татарстане режим «Ракетная опасность» не снят.',
    'Ракетная опасность в Татарстане не объявлялась','Отмена ракетной опасности в Татарстане будет завтра',
    'Отбой режима «Ракетная опасность» в Татарстане?',
    'Ракетная опасность в Татарстане с 23 час. 00 мин. Памятка',
    'В Татарстане снят режим «Беспилотная опасность» и введен режим «Ракетная опасность»'])
    assert.equal(rw.classify(msg),null,msg);
});
