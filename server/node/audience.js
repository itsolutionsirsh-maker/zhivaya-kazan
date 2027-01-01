'use strict';
// Только для панели модератора. Отдельный учёт с момента обновления:
// сутки МСК, запуск после ввода, проверенный аккаунт либо гостевой браузер.
const crypto = require('node:crypto');
const Room = require('../../site/js/venue-room');
const STAGES = {
  welcome:'Начало игры', city:'На улице', route:'Маршрут', transport:'Транспорт',
  venue:'В заведении', story:'Сюжет', npc:'Разговор с жителем', chat:'Чат игроков',
  account:'Вход в аккаунт', payment:'Пополнение'
};
const STORIES = {
  plates:'Тарелочница', clofelin:'Клофелинщики', foreignyard:'Чужой двор',
  eveningmatch:'Совпадём в Казани?', neighbor:'Первая встреча с соседкой',
  entrance:'У подъезда', cafe:'Встреча в кафе', resident:'История жителя',
  wedding:'Который из них жених?', phone:'Алло, это Дом чая?', duet:'Сделай вид, что мы знакомы',
  bauman:'Прогулка по Баумана', yards:'Свой двор и район', statue:'Путь к своей статуе'
};
const TOPICS = {
  greeting:'Приветствия', social:'Знакомства и общение', food:'Еда и заведения',
  leisure:'Досуг и развлечения', travel:'Маршруты и транспорт', work:'Работа и заработок',
  city:'Казань и события', story:'Сюжеты', help:'Помощь в игре', other:'Другое'
};
const STEPS = {start:1,choice:2,finish:4};
const GAP = 120, MAX_PULSE = 15, KEEP = 90;
const dayAt = t=>new Date((t+10800)*1000).toISOString().slice(0,10);
const plus = (day,k)=>new Date(Date.parse(day)+k*86400000).toISOString().slice(0,10);
const source = s=>typeof s==='string' && s.length<=64 &&
  /^(?:ref|(?:tg|web)(?::[a-z0-9_-]+){0,2})$/i.test(s) &&
  !/(?:^|:)(?:\d|(?:ref|r|st)_)|[0-9a-f]{16}|\d{7,}/i.test(s) ? s : 'web';
const QA = /(?:^|[:_-])(?:qa|test|e2e|dev|playwright|autotest|perf|smoke)(?:$|[:_-])/i;
function venue(room,v) {
  if(!room||!Room.bounds(room)||!v||typeof v.name!=='string'||v.name.length>90)return '';
  const [,kind,x,y]=room.split(':');
  if(kind==='home'||v.kind!==kind||Room.key(kind,{x:x/10,y:y/10},v.name)!==room)return '';
  const name=v.name.trim().replace(/\s+/g,' ');
  if(!name||/[<>@\/\\\u0000-\u001f]|https?:|\d{6}/i.test(name))return '';
  return name;
}

function create({db, clock=()=>Math.floor(Date.now()/1000), testAccounts='', log=()=>{}}={}) {
  const disabled={stats:()=>({err:'no_sqlite'}),identity:()=>null,beat(){},end(){},auth(){},
    event(){},pair(){},message(){},prune(){},forget(){},flush(){}};
  if(!db)return disabled;
  const excluded=new Set(testAccounts.split(',').map(s=>s.trim().toLowerCase()).filter(Boolean));
  db.exec(`
    CREATE TABLE IF NOT EXISTS audience_meta(id INTEGER PRIMARY KEY, salt BLOB, since TEXT);
    CREATE TABLE IF NOT EXISTS audience_runs(
      run INTEGER PRIMARY KEY, slot TEXT NOT NULL, who TEXT NOT NULL, day TEXT NOT NULL,
      src TEXT NOT NULL, begin INTEGER NOT NULL, last INTEGER NOT NULL, sec INTEGER NOT NULL,
      stage TEXT NOT NULL, steps INTEGER NOT NULL, venue TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS audience_day ON audience_runs(day,who);
    CREATE INDEX IF NOT EXISTS audience_who ON audience_runs(who,day,begin);
    CREATE INDEX IF NOT EXISTS audience_slot ON audience_runs(slot,last);
    CREATE TABLE IF NOT EXISTS audience_counts(
      run INTEGER, kind TEXT, label TEXT, n INTEGER, PRIMARY KEY(run,kind,label)) WITHOUT ROWID;
    CREATE TABLE IF NOT EXISTS audience_pairs(
      day TEXT, kind TEXT, pair TEXT, PRIMARY KEY(day,kind,pair)) WITHOUT ROWID;
    CREATE TABLE IF NOT EXISTS audience_qa(
      day TEXT, slot TEXT, PRIMARY KEY(day,slot)) WITHOUT ROWID;
  `);
  db.prepare('INSERT OR IGNORE INTO audience_meta VALUES(1,randomblob(32),?)').run(dayAt(clock()));
  const {salt,since}=db.prepare('SELECT * FROM audience_meta WHERE id=1').get();
  const digest=value=>crypto.createHmac('sha256',salt).update(value).digest('hex').slice(0,32);
  const account=k=>'a'+digest('account:'+k);
  const guest=p=>'g'+digest('browser:'+p.id);
  const active=new Map();
  const sql=s=>db.prepare(s);
  const recent=sql('SELECT * FROM audience_runs WHERE slot=? AND day=? AND last>=? ORDER BY last DESC,run DESC LIMIT 1');
  const insert=sql('INSERT INTO audience_runs(slot,who,day,src,begin,last,sec,stage,steps,venue) VALUES(?,?,?,?,?,?,0,?,0,?)');
  const update=sql('UPDATE audience_runs SET last=?,sec=?,stage=?,steps=?,venue=?,who=? WHERE run=?');
  const count=sql('INSERT INTO audience_counts VALUES(?,?,?,1) ON CONFLICT(run,kind,label) DO UPDATE SET n=n+1');
  const once=sql('INSERT OR IGNORE INTO audience_counts VALUES(?,?,?,1)');
  const test=sql('INSERT OR IGNORE INTO audience_qa VALUES(?,?)');
  const pairSeen=sql('INSERT OR IGNORE INTO audience_pairs VALUES(?,?,?)');
  const removeCounts=sql('DELETE FROM audience_counts WHERE run IN (SELECT run FROM audience_runs WHERE who=?)');
  const removeRuns=sql('DELETE FROM audience_runs WHERE who=?');
  const isQA=p=>p.acc?.k&&excluded.has(p.acc.k.toLowerCase());
  function save(r){
    update.run(r.last,r.sec,r.stage,r.steps,r.venue,r.who,r.run);
    r.saved=r.last;
  }
  function end(p){
    const r=active.get(p);
    active.delete(p);
    if(r?.run)save(r);
  }
  function auth(p){
    const r=active.get(p);
    if(!r?.run)return;
    if(isQA(p)){
      test.run(r.day,r.slot);
      db.prepare('DELETE FROM audience_counts WHERE run=?').run(r.run);
      db.prepare('DELETE FROM audience_runs WHERE run=?').run(r.run);
      active.delete(p);
      return;
    }
    const next=p.acc?.k?account(p.acc.k):guest(p);
    r.owner=p.acc?.k||null;
    if(r.who===next)return;
    // Только текущий гостевой сеанс. Не присваиваем историю другого аккаунта
    // на общем устройстве, сохраняем источник и шаги до авторизации.
    if(r.who[0]==='g'&&next[0]==='a'){r.who=next;save(r);}
    else end(p);
  }
  function current(p){
    const r=active.get(p);
    if(!r?.run||!r.on||clock()-r.last>MAX_PULSE||r.day!==dayAt(clock()))return null;
    return r;
  }
  function beat(p,a){
    if(!p||!a||typeof a.sid!=='string'||!/^[a-f0-9]{16}$/.test(a.sid))return;
    const t=clock(), day=dayAt(t);
    let r=active.get(p);
    // Случайный номер вкладки не является идентификатором игрока.
    if(r&&(r.sid!==a.sid||r.day!==day||t-r.last>GAP)){end(p);r=null;}
    if(a.test===true||isQA(p)||(typeof a.src==='string'&&a.src.length<=64&&QA.test(a.src))){
      if(r?.test)return;
      if(r&&isQA(p))auth(p);
      else if(r)end(p);
      const slot=digest('slot:'+p.id+':'+a.sid);
      test.run(day,slot);
      active.set(p,{test:true,slot,day,last:t,sid:a.sid});
      return;
    }
    if(r?.test)return;
    if(r&&r.owner!==(p.acc?.k||null)){auth(p);r=active.get(p);}
    if(a.active!==true){
      if(r?.on){r.on=false;save(r);}
      return;
    }
    const stage=typeof a.stage==='string'&&Object.hasOwn(STAGES,a.stage)?a.stage:'city';
    if(!r){
      const slot=digest('slot:'+p.id+':'+a.sid);
      const who=p.acc?.k?account(p.acc.k):guest(p);
      r=recent.get(slot,day,t-GAP);
      if(r&&r.who!==who&&!(r.who[0]==='g'&&who[0]==='a'))r=null;
      if(!r){
        const run=insert.run(slot,who,day,source(a.src),t,t,stage,'').lastInsertRowid;
        r={run,slot,day,last:t,sec:0,stage,steps:0,venue:''};
      }
      Object.assign(r,{who,sid:a.sid,saved:0,on:false});
      active.set(p,r);
    }
    r.owner=p.acc?.k||null;
    const elapsed=t-r.last;
    if(r.on&&elapsed>0&&elapsed<=MAX_PULSE)r.sec+=elapsed;
    r.on=true;r.last=t;
    const before=r.steps;
    if(Array.isArray(a.steps))for(const s of a.steps.slice(0,8))
      if(typeof s==='string'&&Object.hasOwn(STEPS,s))r.steps|=STEPS[s];
    const name=venue(p.room,a.venue);
    if(name&&r.venue!==name)count.run(r.run,'venue',name);
    if(typeof a.story==='string'&&a.story&&a.story!==r.story&&Object.hasOwn(STORIES,a.story))
      once.run(r.run,'story',STORIES[a.story]);
    const dirty=before!==r.steps||name!==r.venue||r.stage!==stage||r.last-r.saved>=15;
    r.story=typeof a.story==='string'&&Object.hasOwn(STORIES,a.story)?a.story:'';
    r.venue=name;r.stage=stage;
    if(dirty)save(r);
  }
  function event(p,kind,code){
    const r=current(p);
    if(!r||typeof code!=='string')return;
    if(kind==='topic'&&Object.hasOwn(TOPICS,code))count.run(r.run,'topic',TOPICS[code]);
    if(kind==='story'&&Object.hasOwn(STORIES,code))once.run(r.run,'story',STORIES[code]);
    if(kind==='step'&&Object.hasOwn(STEPS,code)){r.steps|=STEPS[code];save(r);}
  }
  function pair(p,q,kind){
    const a=current(p),b=current(q);
    if(!a||!b||a.who===b.who||!['meeting','conversation'].includes(kind))return;
    pairSeen.run(a.day,kind,digest([a.day,a.who,b.who].sort().join('|')));
    if(kind==='meeting')for(const r of [a,b]){r.steps|=8;save(r);}
  }
  function message(p,q){
    const a=current(p),b=current(q);
    if(a&&b&&a.who!==b.who)count.run(a.run,'message','');
  }
  function flush(){for(const r of active.values())if(r.run&&r.last!==r.saved)save(r);}
  function forget(k){
    const id=account(k);
    for(const [p,r] of active)if(r.who===id)active.delete(p);
    removeCounts.run(id);removeRuns.run(id);
  }
  function prune(){
    const before=plus(dayAt(clock()),1-KEEP);
    db.prepare('DELETE FROM audience_counts WHERE run IN (SELECT run FROM audience_runs WHERE day<?)').run(before);
    for(const table of ['audience_runs','audience_qa','audience_pairs'])
      db.prepare('DELETE FROM '+table+' WHERE day<?').run(before);
  }
  // Одна строка на игрока за день, даже если у аккаунта несколько устройств.
  const daily=sql(`SELECT who,day,COUNT(*) AS n,SUM(sec) AS sec,MAX(sec) AS longest,
    MAX(steps&1) AS started,MAX(steps&2) AS choice,MAX(steps&4) AS finish,MAX(steps&8) AS meeting
    FROM audience_runs WHERE day BETWEEN ? AND ? GROUP BY day,who`);
  const first=sql(`SELECT day,src FROM audience_runs WHERE who=? ORDER BY day,begin,run LIMIT 1`);
  const tops=sql(`SELECT label,SUM(n) n,COUNT(DISTINCT who) people FROM audience_counts
    JOIN audience_runs USING(run) WHERE day BETWEEN ? AND ? AND kind=?
    GROUP BY label ORDER BY n DESC,label LIMIT 20`);
  const exits=sql(`SELECT stage,COUNT(*) n,COUNT(DISTINCT who) people FROM audience_runs
    WHERE day BETWEEN ? AND ? AND (last<? OR day<?) GROUP BY stage ORDER BY n DESC,stage`);
  const pairs=sql('SELECT kind,COUNT(*) n FROM audience_pairs WHERE day BETWEEN ? AND ? GROUP BY kind');
  const excludedCount=sql('SELECT COUNT(*) n FROM audience_qa WHERE day BETWEEN ? AND ?');
  const cohort=()=>({accounts:0,guests:0,d1:{n:0,base:0},d7:{n:0,base:0}});
  function stats(input=30,offset=0){
    const days=[1,7,30].includes(input)?input:30;
    const t=clock(),today=dayAt(t+offset*86400),from=plus(today,1-days);
    flush();
    const result={ok:1,days,from,today,since,...cohort(),sessions:0,activeSec:0,engaged:0,
      meetings:0,conversations:0,messages:0,excluded:excludedCount.get(from,today).n};
    const activity=new Map(),sources=new Map(),byDay=new Map();
    for(let i=0;i<days;i++){
      const day=plus(from,i);
      byDay.set(day,{day,accounts:0,guests:0,sessions:0,activeSec:0});
    }
    for(const row of daily.iterate(from,today)){
      const d=byDay.get(row.day);
      const type=row.who[0]==='a'?'accounts':'guests';
      d[type]++; d.sessions+=row.n; d.activeSec+=row.sec;
      result.sessions+=row.n;result.activeSec+=row.sec;
      let person=activity.get(row.who);
      if(!person){
        result[type]++;
        person={type,days:new Set(),engaged:false,first:first.get(row.who)};
        activity.set(row.who,person);
      }
      person.days.add(row.day);
      if(row.longest>=180&&!person.engaged){person.engaged=true;result.engaged++;}
      if(row.day!==person.first.day)continue;
      const src=person.first.src;
      if(!sources.has(src))sources.set(src,{src,n:0,...cohort(),start:0,choice:0,finish:0,engaged:0,meeting:0});
      const s=sources.get(src);
      s.n++;s[type]++;
      if(row.started)s.start++;
      if(row.choice)s.choice++;
      if(row.finish)s.finish++;
      if(row.longest>=180)s.engaged++;
      if(row.meeting)s.meeting++;
    }
    for(const person of activity.values()){
      const {day,src}=person.first;
      if(day<from)continue;
      for(const k of [1,7]){
        const target=plus(day,k);
        if(target>=dayAt(t))continue;
        for(const dest of [result,sources.get(src)]){
          const rate=dest['d'+k];
          rate.base++;
          if(person.days.has(target))rate.n++;
        }
      }
    }
    result.online=new Set([...active.keys()].map(p=>current(p)?.who).filter(Boolean)).size;
    result.avgSec=result.sessions?Math.round(result.activeSec/result.sessions):0;
    result.daily=[...byDay.values()].reverse();
    result.sources=[...sources.values()].sort((a,b)=>b.n-a.n||a.src.localeCompare(b.src));
    for(const r of pairs.all(from,today))result[r.kind+'s']=r.n;
    result.venues=tops.all(from,today,'venue');
    result.stories=tops.all(from,today,'story');
    result.topics=tops.all(from,today,'topic');
    result.messages=tops.get(from,today,'message')?.n||0;
    result.exits=exits.all(from,today,t-GAP,dayAt(t)).map(({stage,...row})=>({...row,label:STAGES[stage]}));
    return result;
  }
  // Сбой статистики не должен прерывать игру и её сетевые обработчики.
  let warned=-Infinity;
  const api={stats,beat,end,auth,event,pair,message,prune,forget,flush,identity:p=>current(p)?.who||null};
  for(const [name,fn] of Object.entries(api))api[name]=(...args)=>{
    try{return fn(...args);}catch(e){
      if(clock()-warned>60){warned=clock();log('Статистика игроков:',name,e.code||'error');}
      return name==='stats'?{err:'unavailable'}:null;
    }
  };
  return api;
}
module.exports={create};
