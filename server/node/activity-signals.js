'use strict';

// Локальные рубрики. Ни реплика, ни предыдущие ходы, ни сцена в отчёт не попадают.
const rules=[
  ['travel', / (?:такси |автобус|трамва|троллейбус|маршрут|транспорт|каршер|самокат|машин|велосипед|метро |доеха|добрат|дойт|проеха|пройти |попасть |подвез|поеха|поедем |остановк|ехать |барып җит|ничек бар|ничек кай|тукталыш)/],
  ['food', / (?:кафе|кофе|ресторан|столов|пекарн|бар |бары |баре |пицц|поес|поедим|перекус|поужин|позавтрак|обед|заказ|еда |меню |вкусн|чай |чак чак|эчпочмак|өчпочмак|кыстыбый|ашар|ашхан|тәмле|чәй |ризык)/],
  ['work', / (?:работ|подработ|смен[ауы]|заработ|зарплат|професс|ваканс|курьер|барист|нанят|денег |деньги |эш |эшк|эшлә|акча |хезмәт хак)/],
  ['story', / (?:истори|сюжет|задани|поручен|приключен|квест|расскажи случай|мисси|маҗара|вакыйгаң|хикәя|бирем)/],
  ['leisure', / (?:кино|клуб|танц|концерт|афиш|теат|музе|парк |парке |вечерин|сходить|погуля|прогул|отдохн|развлеч|куда пой|чем заня|кая бар|ял ит|биергә|барабызмы|йөри|тамаша)/],
  ['help', / (?:как игра|как в игре|помо[щг]|подскаж|управлени|кнопк|клавиш|меню игры|пополн|инструкц|обучени|настройк|сохранени|зависл|ярдәм|ничек уйн|өйрәт)/],
  ['social', / (?:познаком|знаком|друз|друж|общат|пообща|встрет|вместе |поговор|компани|зовут |кто ты |ты кто |откуда |тан[ыа]ш|дус |дусла|очраш|исемең |кем син |сөйләш)/],
  ['city', / (?:казан[ьиюе]|казанда|татарстан|город|район|улиц|кремл|бауман|набережн|новост|нового |погод|происход|случил|яңалык|шәһәр|һава торыш|урам)/],
  ['greeting', / (?:здравств|салют |привет|добр(?:ый|ое) (?:день|вечер|утро)|как дела |как ты |спасибо |пока |исән|сәлам|салам|нихәл|хәлләр|рәхмәт|hello |hi )/]
];
const topics=Object.freeze([...rules.map(([k])=>k),'other']);

function topic(body){
  if(body?.kind!=='dialogue'||!Array.isArray(body.messages))return null;
  const last=body.messages.at(-1);
  if(last?.role!=='user'||typeof last.content!=='string'||last.content.length>4000)return null;
  let value=last.content;
  if(value.startsWith('Сцена: ')){
    // Только последнее поле фактического запроса companion.js и resident-confidence.js.
    // Маркер внутри имени, новости или самой реплики не открывает ещё одну секцию.
    const line=value.slice(value.lastIndexOf('\n')+1);
    const m=/JSON \{reply,action,place(?:,[a-z]+)?\}\. Последняя реплика игрока: (".*")$/.exec(line);
    if(!m)return null;
    try{value=JSON.parse(m[1]);}catch{return null;}
  }
  if(typeof value!=='string'||!value.trim()||value.length>240)return null;
  const t=' '+value.normalize('NFKC').toLowerCase().replace(/ё/g,'е').replace(/[^\p{L}\p{N}]+/gu,' ')+' ';
  return rules.find(([,re])=>re.test(t))?.[0]||'other';
}

const WINDOW=10*60*1000, LIMIT=20000;
function create({lookup,identity,onPair,onMessage,now=Date.now}){
  // Только псевдонимы и время. Не сохраняем содержимое или отпечатки сообщений.
  const counted=new Set(),pending=new Map();
  let day;
  function signal(kind,p,q,key,t){
    const d=Math.floor((t+10800000)/86400000); // граница суток по Москве
    if(day!==d){counted.clear();day=d;}
    const id=kind+key;
    if(counted.has(id)||counted.size>=LIMIT)return;
    counted.add(id);
    onPair(p,q,kind);
  }
  function process(from,targets,channel){
    const p=lookup(from),a=p&&identity(p);
    if(!a)return;
    for(const to of targets){
      if(to===from)continue;
      const q=lookup(to),b=q&&identity(q);
      if(!b||a===b||p.acc?.k&&p.acc.k===q.acc?.k)continue;
      const key=JSON.stringify(a<b?[a,b]:[b,a]),t=now();
      if(channel==='meet')return signal('meeting',p,q,key,t);
      onMessage?.(p,q);
      // У группового стола считаем одну реплику на всех, без догадок об адресате.
      if(!channel)return;
      // В личке или вдвоём за тем же столом нужен ответ в обратную сторону.
      for(const [k,v] of pending){
        if(t-v.time<=WINDOW)break;
        pending.delete(k);
      }
      const id=key+channel,prev=pending.get(id);
      pending.delete(id);
      if(pending.size>=LIMIT)pending.delete(pending.keys().next().value);
      pending.set(id,{time:t,forward:a<b});
      if(prev&&prev.forward!==(a<b)&&t>=prev.time&&t-prev.time<=WINDOW)signal('conversation',p,q,key,t);
      return;
    }
  }
  // Не прерывать доставку чата/уведомлений при временной недоступности статистики.
  const track=(...args)=>{try{process(...args);}catch{}};
  return {
    accepted:(from,to)=>track(from,[to],'meet'),
    message(from,to,text){
      if(!to||typeof text!=='string'||!text.trim()||text.startsWith('Заходи в гости: '))return;
      track(from,[to],'dm');
    },
    table:(from,others,id,duo)=>track(from,others,duo?'table:'+id:null)
  };
}

module.exports={create,topic,topics};
