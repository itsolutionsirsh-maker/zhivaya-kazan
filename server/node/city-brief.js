'use strict';
// Ссылки на региональную прессу. Никаких вызовов модели, платежей и публикаций тревог.
const {canDiscuss,topic,headline}=require('../../site/js/city-brief.js');
const FEED='https://www.tatar-inform.ru/rss';
const H=3600000, ttl={crash:3*H,traffic:8*H,city:24*H,culture:24*H,sport:18*H};
const allow=/^https:\/\/www\.tatar-inform\.ru\/news\/[a-z0-9-]+-(\d{5,10})$/;
const exclude=/ракетн|беспилот|бпла|воздушн.{0,6}тревог|отбо[йя]|угроз|эвакуаци[яию]|мчс|атак[аиу]|диверс|теракт|экстремис|боевы|минобороны|сирен|гибел|убий|погиб|смертел|скончал|жертв|насили|розыск|судебн|изнасил|президент|выборы|депутат|госдум|сенатор|мобилизац|реклам|скидк|розыгрыш|промокод|губернат|митинг|министр|правительств|военн|рейтинг|ковид|мошен|стрельб|взрыв|политик|криминал|суд приговор|штраф|ипотек|кредит|казино|букмекер|пари на|налог|санкци|премьер-министр/i;
function value(block,tag){
  const a='<'+tag+'>',b='</'+tag+'>',i=block.indexOf(a),j=block.indexOf(b,i+a.length);
  if(i<0||j<0)return '';
  return block.slice(i+a.length,j).trim().replace(/^<!\[CDATA\[([\s\S]*)\]\]>$/,'$1')
    .replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/<[^>]{0,450}>/g,' ')
    .replace(/&nbsp;|&#160;/g,' ').replace(/&quot;/g,'"').replace(/&laquo;/g,'«').replace(/&raquo;/g,'»')
    .replace(/&amp;/g,'&').replace(/[\u0000-\u001f\u200b-\u200f\u202a-\u202e]/g,' ').replace(/\s+/g,' ').trim();
}
function category(title){
  if(/ДТП|(?:автобус|трамвай|водитель|автомобиль|машина|грузовик).{0,32}(?:врезал|сбил|въехал[аи]? в (?:забор|столб|дерево|ограждение|толпу|машин|авто))|столкнулись|столкновение|массов.{0,6}авари|авари[июя].{0,18}(машин|автомоб|участием)|опрокинул(ся|ась)/i.test(title))return 'crash';
  if(/перекр[оы]|огранич.{0,26}движени|пробк|ремонт.{0,18}(улиц|дорог|мост)/i.test(title))return 'traffic';
  if(/спектакл|праздник|концерт|фестивал|выставк|музе[йея]|елк[ауие]|ёлк[ауие]|фильм|театр|ярмарк|каток|сабантуй|гулян|маслениц|культурн|кинопоказ/i.test(title))return 'culture';
  if(/футбол|хокке|матч|марафон|стадион|соревнован|забег|лыжн|чемпионат/i.test(title))return 'sport';
  if(/трамва|троллейбус|транспорт|маршрут|метро|поезд|электричк|автобус|дорог[иае]|пар[кч][аеиу]? |сквер|благоустрой|набережн|реконструкц|реставрац|откроют|открыли/i.test(title))return 'city';
}
// Передаём клиенту лишь топонимы. Координаты улиц берутся из той же карты, что и игра.
function locations(text){
  const result=[];
  const re=/(?:^|[\s,(])(?:ул(?:иц(?:е|ы|у|а)?)?\.?|проспект(?:е|а)?|пр-?т\.?|переул(?:ок|ке|ка)|шоссе|набережно[йя]|площад[ьи])\s+([А-ЯЁ0-9][а-яёА-ЯЁ0-9-]+(?:\s+(?:[А-ЯЁ0-9][а-яёА-ЯЁ0-9-]+|лет)){0,2})/gu;
  for(const m of text.matchAll(re)){
    const part=m[1].trim();
    if(!result.includes(part))result.push(part);
    if(result.length>=2)break;
  }
  return result;
}
function readFeed(xml,now){
  if(typeof xml!=='string'||xml.length>2500000||!xml.includes('</channel>'))throw Error('rss');
  const items=[],seen=new Set();let valid=0;
  for(const part of xml.split('<item>',180).slice(1)){
    const block=part.split('</item>',1)[0],url=value(block,'link'),id=allow.exec(url)?.[1];
    const title=value(block,'title'),at=Date.parse(value(block,'pubDate'));
    if(!id||!Number.isFinite(at)||!title||at>now||title.length>180||/[<>]/.test(title))continue;
    valid++;
    if(!/(?:^|[^а-яё])казан(?:и|ь|ью|ск(?:ий|ая|ие|ое|ом|ую|ого|ой|их))(?=$|[^а-яё])/i.test(title)||exclude.test(title))continue;
    const kind=category(title);
    if(!kind||now-at>=ttl[kind]||seen.has(id)||seen.has(title))continue;
    if(['traffic','crash'].includes(kind)&&!/(?:^|[^а-яё])(?:в |по |территории )Казани(?:$|[^а-яё])/i.test(title))continue;
    if(kind==='crash'&&/прошл|год назад|вчера|статистик|с начала|причин|суд |вспомнил|за год|число ДТП|за неделю|установили личность|розыск|приговор|последстви|годовщин|недел[юи] назад|накануне/i.test(title))continue;
    const lead=(kind==='crash'||kind==='traffic')?value(block,'yandex:full-text').slice(0,380):'';
    const streets=locations(title);
    seen.add(id);seen.add(title);
    items.push({id,kind,title,at,until:at+ttl[kind],url,streets:streets.length?streets:locations(lead)});
  }
  if(!valid)throw Error('items');
  return items.sort((a,b)=>b.at-a.at).slice(0,24);
}
function create({now=Date.now,fetchFn=globalThis.fetch,fs,file,log=()=>{},notify=()=>{}}={}){
  let items=[],checked=0,busy=false,error=false,timer,edits={};
  try{const j=JSON.parse(fs.readFileSync(file,'utf8'));if(j&&typeof j==='object')edits=j;}catch(_){}
  function snapshot(){
    const t=now(),rows=[];
    for(const item of items){
      if(item.until<=t||item.at>t||edits[item.id]?.hide)continue;
      const pin=edits[item.id]?.pin;
      rows.push(pin?{...item,pin}:item);
    }
    return {checked,stale:!checked||t-checked>20*60000,error,rows:rows.slice(0,12)};
  }
  function moderate(b){
    if(!b.op)return {ok:1,...snapshot(),items:items.filter(i=>i.until>now()).map(i=>({...i,...edits[i.id]}))};
    const item=items.find(i=>i.id===b.id&&i.until>now());
    if(!item||!['pin','hide','reset'].includes(b.op))return {err:'item'};
    const pin=b.pin;
    if(b.op==='pin'&&(!Array.isArray(pin)||pin.length!==2||!pin.every(Number.isFinite)||
       pin[0]<55.63||pin[0]>55.97||pin[1]<48.80||pin[1]>49.43))return {err:'point'};
    const next=Object.fromEntries(Object.entries(edits).filter(([,e])=>e.until>now()));
    if(b.op==='reset')delete next[item.id];
    else next[item.id]={until:item.until,...(b.op==='hide'?{hide:true}:{pin})};
    if(fs&&file)try{fs.writeFileSync(file+'.tmp',JSON.stringify(next));fs.renameSync(file+'.tmp',file);}catch(_){return {err:'save'};}
    edits=next;notify();return moderate({});
  }
  async function refresh(){
    if(busy)return;
    busy=true;
    try{
      const r=await fetchFn(FEED,{redirect:'error',headers:{'User-Agent':'ZhivayaKazan/1.0 (+https://kazan.lifegorod.com)',Accept:'application/rss+xml, application/xml'},signal:AbortSignal.timeout(12000)});
      if(!r.ok||Number(r.headers?.get('content-length'))>2500000)throw Error('HTTP '+r.status);
      const next=readFeed(await r.text(),now());
      const changed=error||!checked||next.length!==items.length||next.some((n,i)=>items[i]?.id!==n.id||items[i].title!==n.title);
      items=next;checked=now();error=false;
      if(changed)notify();
    }catch(e){if(!error)log('новости города',e.message);error=true;}
    finally{busy=false;}
  }
  function news(){
    const s=snapshot();
    if(s.stale)return '';
    return s.rows.filter(canDiscuss)
      .slice(0,4).map(i=>'− '+i.title).join('\n');
  }
  // Старые клиенты могут запросить сюжет одновременно с городской сводкой.
  // Возвращаем проверенный ответ без beat, движения или расхода квоты.
  function answer(body){
    if(body.kind!=='dialogue'||body.confidence||!Array.isArray(body.messages))return '';
    const last=body.messages.at(-1);
    if(last?.role!=='user'||typeof last.content!=='string'||last.content.length>4000)return '';
    const match=/Последняя реплика игрока: ("[^\n]*")$/.exec(last.content);
    if(!match||!last.content.startsWith('Сцена: '))return '';
    let question;
    try{question=JSON.parse(match[1]);}catch{return '';}
    const kind=topic(null,question);
    if(!kind||kind==='clubs')return '';
    const s=snapshot();
    return headline(kind,s.stale?[]:s.rows,now());
  }
  return {refresh,snapshot,news,answer,moderate,start(){if(timer)return;refresh();timer=setInterval(refresh,300000);timer.unref?.();},stop(){clearInterval(timer);timer=null;}};
}
module.exports={FEED,readFeed,create,locations};
