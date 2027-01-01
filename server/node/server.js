// «Живая Казань» — сервер для VPS.
// Раздаёт игру (deploy/kazan), держит онлайн по WebSocket (/ws), общий и личный чат,
// аккаунты «имя + PIN» с сохранением прогресса (SQLite), прокси к ИИ с лимитами и ключами на сервере.
// Совместим с api.php: тот же /api.php?a=ping|sync|llm — старый клиент работает и здесь.
//
// Масштаб: каждому игроку уходят только соседи — сетка 50 м, радиус 350 м, не больше VIEW_K ближайших;
// имя/одежда/аватар — один раз при появлении, дальше только координаты тех, кто сдвинулся;
// остальная толпа — счётчиками по клеткам 10 м (клиент рисует её точками). Поэтому трафик растёт
// с числом соседей, а не с числом игроков на сервере.
'use strict';
const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto'),os=require('os');
const {WebSocketServer}=require('ws');
const VenueRoom=require('../../site/js/venue-room.js');
const SocialTables=require('./social-tables.js');
const Audience=require('./audience.js');
const Signals=require('./activity-signals.js');
const Contacts=require('./contacts.js');
const WalletLib=require('./wallet.js');
const TerritoryLib=require('./territories.js');
const CourtyardLib=require('./courtyard.js');
const RealWorldLib=require('./realworld.js');
const courtGames=require('./court-game').CourtGames();
const SharedEventsLib=require('./shared-events.js');
const RolesLib=require('./roles.js');
const TaxiLib=require('./taxi.js');
const PlategaLib=require('./platega.js');
const BenchesLib=require('./benches.js');
const OpenAiNpc=require('./openai-npc.js');
const NpcDialogue=require('./npc-dialogue.js');
const {NpcUsage}=require('./npc-usage.js');
const FerzAi=require('./ferz-ai.js');
const Referrals=require('./referrals.js');

const ENV=process.env;
const PORT=+ENV.PORT||8080;
const ROOT=path.resolve(ENV.GAME_DIR||path.join(__dirname,'../../deploy/kazan'));
const DATA=path.resolve(ENV.DATA_DIR||path.join(__dirname,'data'));
const MAP_D=path.resolve(ENV.MAP_DIR||path.join(DATA,'..','map'));let MAP_DIR=null,mapChk=0;
// как идёт сборка карты всей Казани (tools/citymap.sh качает плитки в raw/city): сколько плиток готово, каких нет, собрана ли карта.
// Если скачано почти всё (не хватает 1–2 плиток), а новых файлов нет больше 45 минут — Overpass упёрся в самые плотные кварталы.
// Тогда сервер сам собирает карту из того, что есть (дыры — пара кварталов без домов, дороги там всё равно будут из соседних плиток);
// докачка продолжается, и citymap.sh потом пересоберёт целиком.
// Какие плитки нужны — из raw/city_plan.json (fetch_city.py берёт границу города из OSM и дополняет сетку окраинами), без него — прежние 12×14.
// Докачали окраины после сборки — тоже собирает сам, когда новых файлов нет 45 минут: ночью по Москве, не чаще раза в 6 часов, не во время докачки.
// Сборка и докачка — с самым низким приоритетом (nice 19), чтобы игра на том же ядре не тормозила.
const MAPB={running:false,last:null,err:null};
const pad2=n=>(n<0?'-':'')+String(Math.abs(n)).padStart(n<0?1:2,'0');
function mapStatus(){const root=path.join(__dirname,'..','..','raw');const dir=path.join(root,'city');let files=[];try{files=fs.readdirSync(dir);}catch(e){}
  let plan=null;try{plan=JSON.parse(fs.readFileSync(path.join(root,'city_plan.json'),'utf8'));}catch(e){}
  const need=plan&&Array.isArray(plan.cells)?plan.cells.map(c=>pad2(c[0])+'_'+pad2(c[1])):[];if(!need.length)for(let y=0;y<12;y++)for(let x=0;x<14;x++)need.push(pad2(y)+'_'+pad2(x));
  const tiles=new Set(),quarters={};let last=0;for(const f of files){const m=/^(-?\d+_-?\d+)(?:_([a-d]))?\.json$/.exec(f);if(!m)continue;if(m[2]){(quarters[m[1]]=quarters[m[1]]||new Set()).add(m[2]);}else tiles.add(m[1]);
    try{last=Math.max(last,fs.statSync(path.join(dir,f)).mtimeMs);}catch(e){}}
  for(const k in quarters)if(quarters[k].size===4)tiles.add(k);let built=null;try{built=fs.statSync(path.join(MAP_D,'base.json')).mtime;}catch(e){}
  const missing=[];for(const k of need)if(!tiles.has(k))missing.push(k+(quarters[k]?':'+[...quarters[k]].join(''):''));
  const have=need.length-missing.length,idle=last?(Date.now()-last)/60000:0;
  const stale=built&&last>built.getTime()&&(!MAPB.last||Date.now()-MAPB.last>6*3600e3);
  // сборка тяжёлая (1 ядро, 1 ГБ): первая — сразу, пересборка с докачанными окраинами — только ночью по Москве (3–7 ч), когда игроков мало
  const night=(new Date(Date.now()+3*3600e3).getUTCHours()+24)%24;
  if(!MAPB.running&&!MAPF.running&&(!built&&!MAPB.last||stale&&night>=3&&night<7)&&missing.length<=2&&idle>45)mapBuild();
  // окраины до границы города сервер докачивает сам, без консоли: плана плиток ещё нет или плиток не хватает, а докачка стоит полчаса
  if(files.length&&!MAPB.running&&(!plan||missing.length&&idle>30))mapFetch();   // только там, где карту всего города уже качали (не на машине разработчика)
  const fs0=mapFetchState();
  return {ok:1,tiles:have,of:need.length,missing,added:plan&&plan.added?plan.added.length:0,boundary:plan?plan.boundary:null,bbox:plan?plan.bbox:null,
    idleMin:Math.round(idle),lastFile:last?new Date(last).toISOString():null,built,building:MAPB.running,buildErr:MAPB.err,
    fetching:MAPF.running,fetchTries:fs0.n||0,fetchLast:fs0.t?new Date(fs0.t).toISOString():null,fetchCode:MAPF.code===undefined?null:MAPF.code};}
// докачка: tools/fetch_city.py --all (граница из OSM, недостающие плитки, маршруты и площади окраин) — не чаще раза в 2 часа и не больше 6 раз
// (счёт в data/mapfetch.json, переживает перезапуски); ход — в raw/city_fetch.log. Карту потом собирает mapBuild, когда всё скачано.
const MAPF={running:false};
function mapFetchState(){try{return JSON.parse(fs.readFileSync(path.join(DATA,'mapfetch.json'),'utf8'))||{};}catch(e){return {};}}
function mapFetch(){const st=mapFetchState();if(MAPF.running||(st.n||0)>=6||Date.now()-(st.t||0)<2*3600e3)return;
  st.n=(st.n||0)+1;st.t=Date.now();try{fs.writeFileSync(path.join(DATA,'mapfetch.json'),JSON.stringify(st));}catch(e){return;}
  const root=path.join(__dirname,'..','..');let out='ignore';try{fs.mkdirSync(path.join(root,'raw'),{recursive:true});out=fs.openSync(path.join(root,'raw','city_fetch.log'),'a');}catch(e){}
  MAPF.running=true;MAPF.code=undefined;log('карта: докачиваю окраины до границы города, попытка '+st.n);
  let cp;try{cp=require('child_process').spawn('nice',['-n','19','python3','tools/fetch_city.py','--all'],{cwd:root,stdio:['ignore',out,out]});}catch(e){MAPF.running=false;MAPF.code=e.message;return;}
  if(typeof out==='number')fs.close(out,()=>{});
  cp.on('error',e=>{MAPF.running=false;MAPF.code=e.message;});
  cp.on('close',code=>{MAPF.running=false;MAPF.code=code;log('карта: докачка закончилась, код',code);try{mapStatus();}catch(e){}});}
setTimeout(()=>{try{mapStatus();}catch(e){}},2*60*1000);
function mapBuild(){MAPB.running=true;MAPB.last=Date.now();const root=path.join(__dirname,'..','..');const tmp=MAP_D+'.srv';
  log('карта: собираю из скачанного (не хватает пары плиток)');
  const cp=require('child_process').spawn('nice',['-n','19','python3','tools/build_city.py',tmp],{cwd:root,stdio:['ignore','ignore','pipe']});let err='';cp.stderr.on('data',d=>{err=(err+d).slice(-600);});
  cp.on('close',code=>{MAPB.running=false;if(code!==0){MAPB.err=err||('код '+code);log('карта: сборка не вышла',MAPB.err);return;}
    try{if(fs.existsSync(MAP_D)){fs.rmSync(MAP_D+'.old',{recursive:true,force:true});fs.renameSync(MAP_D,MAP_D+'.old');}fs.renameSync(tmp,MAP_D);fs.rmSync(MAP_D+'.old',{recursive:true,force:true});mapChk=0;log('карта: готово',MAP_D);}catch(e){MAPB.err=e.message;}});}
setInterval(()=>{try{mapStatus();}catch(e){}},10*60*1000);
function mapDir(){const t=Date.now();if(t-mapChk>30000){mapChk=t;try{MAP_DIR=fs.statSync(path.join(MAP_D,'base.json')).isFile()?MAP_D:null;}catch(e){MAP_DIR=null;}}return MAP_DIR;}
// ключи, введённые на странице /setup (не в /etc/zhivaya-kazan.env) — файл только для службы игры
const SECRETS=path.join(DATA,'secrets.json');
const OPENAI_ENV_SET=!!ENV.OPENAI_API_KEY;
const PLATEGA_ENV_SET=!!(ENV.PLATEGA_MERCHANT_ID||ENV.PLATEGA_SECRET);
{let sec={};try{sec=JSON.parse(fs.readFileSync(SECRETS,'utf8'))||{};}catch(e){}
  for(const k of ['TG_BOT_TOKEN','ADMIN_TG_ID','LLM_API_KEY','OPENAI_API_KEY','MOD_TOKEN','PLATEGA_MERCHANT_ID','PLATEGA_SECRET'])if(!ENV[k]&&typeof sec[k]==='string'&&sec[k])ENV[k]=sec[k];
  // ключ модератора не задан в настройках — создаём свой и храним рядом с ключами
  if(!ENV.MOD_TOKEN||ENV.MOD_TOKEN.length<16){ENV.MOD_TOKEN=crypto.randomBytes(24).toString('hex');sec.MOD_TOKEN=ENV.MOD_TOKEN;
    try{fs.mkdirSync(DATA,{recursive:true});fs.writeFileSync(SECRETS+'.tmp',JSON.stringify(sec),{mode:0o600});fs.renameSync(SECRETS+'.tmp',SECRETS);}catch(e){}}}
// OpenAI отвечает за реплики при заданном ключе OpenAI. Claude остаётся для городской сводки
// и для диалогов на серверах, где пока настроен только Claude.
let AnthropicSDK=null;try{AnthropicSDK=require('@anthropic-ai/sdk');AnthropicSDK=AnthropicSDK.default||AnthropicSDK;}catch(e){}
const LLM={key:ENV.LLM_API_KEY||'',openaiKey:ENV.OPENAI_API_KEY||'',model:/^claude-/.test(ENV.LLM_MODEL||'')?ENV.LLM_MODEL:'claude-haiku-5-5',
  maxTokens:Math.max(600,+ENV.LLM_MAX_TOKENS||1200),   // с запасом на обдумывание; сама реплика — 1–2 фразы (так просит подсказка)
  perPlayerDay:+ENV.LLM_PER_PLAYER_DAY||60,perDay:+ENV.LLM_DAILY_LIMIT||20000};
let llmCli=null;function claudeClient(){if(!llmCli&&AnthropicSDK&&LLM.key)llmCli=new AnthropicSDK({apiKey:LLM.key,timeout:30000,maxRetries:1});return llmCli;}
const npcProvider=LLM.openaiKey?'openai':LLM.key&&AnthropicSDK?'anthropic':null;
const npcOpenAI=OpenAiNpc.client({preferred:ENV.OPENAI_NPC_MODEL});
const activeNpcModel=()=>npcProvider==='openai'?npcOpenAI.active():LLM.model;
const npcUsage=NpcUsage({file:path.join(DATA,'npc-usage.json'),models:[OpenAiNpc.MODEL,LLM.model]});
const VIEW_R=+ENV.VIEW_RADIUS||350, VIEW_K=+ENV.VIEW_K||80, VIEW_K_CROWD=+ENV.VIEW_K_CROWD||50, NEAR_R=120, CELL=50;
fs.mkdirSync(DATA,{recursive:true});

const clean=(s,n)=>typeof s==='string'?s.replace(/[\x00-\x1F\x7F]/g,' ').trim().slice(0,n):'';
// фильтр мата, ссылок и телефонов — тот же файл, что в игре
const Mod=(()=>{try{return require(path.join(__dirname,'../../site/js/modcore.js'));}catch(e){return {clean:s=>s,name:(n,f)=>n||f,bad:()=>false};}})();
const idstr=s=>typeof s==='string'?s.toLowerCase().replace(/[^a-f0-9]/g,'').slice(0,32):'';
const now=()=>Date.now()/1000;
const log=(...a)=>console.log(new Date().toISOString(),...a);
const day=()=>new Date().toISOString().slice(0,10);
const mskDay=(off=0)=>new Date(Date.now()+3*3600e3+off*86400e3).toISOString().slice(0,10);   // сутки по Москве — для цифр
const mskHour=()=>new Date(Date.now()+3*3600e3).getUTCHours();

// ---------- ограничение частоты ----------
const buckets=new Map();
function allow(key,limit,windowSec){const t=now();let b=buckets.get(key);if(!b){b=[];buckets.set(key,b);}while(b.length&&t-b[0]>windowSec)b.shift();if(b.length>=limit)return false;b.push(t);return true;}
setInterval(()=>{const t=now();for(const [k,b] of buckets){if(!b.length||t-b[b.length-1]>600)buckets.delete(k);}},60000).unref();

// ---------- хранилище аккаунтов: SQLite (Node 22+), иначе JSON ----------
const store=(()=>{let sqlite=null;try{process.removeAllListeners('warning');sqlite=require('node:sqlite');}catch(e){}
  if(sqlite){const db=new sqlite.DatabaseSync(path.join(DATA,'game.db'));db.exec('PRAGMA journal_mode=WAL;PRAGMA synchronous=NORMAL;PRAGMA busy_timeout=3000;');
    db.exec('CREATE TABLE IF NOT EXISTS accounts(k TEXT PRIMARY KEY,name TEXT,salt TEXT,pin TEXT,tok TEXT,state TEXT,profile TEXT,created REAL,updated REAL,fails INTEGER DEFAULT 0,lock_until REAL DEFAULT 0);CREATE INDEX IF NOT EXISTS acc_tok ON accounts(tok);CREATE TABLE IF NOT EXISTS tokens(tok TEXT PRIMARY KEY,k TEXT,t REAL);CREATE TABLE IF NOT EXISTS tgmap(id TEXT PRIMARY KEY,k TEXT);');
    // журнал заходов для цифр: только случайный номер устройства и день, без имён и адресов
    db.exec('CREATE TABLE IF NOT EXISTS visits(d TEXT,id TEXT,PRIMARY KEY(d,id)) WITHOUT ROWID;CREATE TABLE IF NOT EXISTS firsts(id TEXT PRIMARY KEY,d TEXT,src TEXT) WITHOUT ROWID;CREATE INDEX IF NOT EXISTS firsts_d ON firsts(d);');
    const startFlow=require('./start-funnel.js').create(db);
    // воронка историй новичка (story.js): какой шаг прошёл игрок — только номер устройства (хэш) и день
    db.exec('CREATE TABLE IF NOT EXISTS funnel(s TEXT,st TEXT,id TEXT,d TEXT,PRIMARY KEY(s,st,id)) WITHOUT ROWID;CREATE INDEX IF NOT EXISTS funnel_d ON funnel(d);');
    for(const c of ['tg TEXT','city TEXT','refBy TEXT','invites TEXT','refCode TEXT','playSec REAL','playAt REAL','refPaid INTEGER','refFriend INTEGER','refNotes TEXT'])try{db.exec('ALTER TABLE accounts ADD COLUMN '+c);}catch(e){}
    try{db.exec('CREATE INDEX IF NOT EXISTS acc_ref ON accounts(refCode)');}catch(e){}
    const q={get:db.prepare('SELECT * FROM accounts WHERE k=?'),byTok:db.prepare('SELECT * FROM accounts WHERE tok=?'),ins:db.prepare('INSERT INTO accounts(k,name,salt,pin,tok,created,updated) VALUES(?,?,?,?,?,?,0)'),
      tok:db.prepare('UPDATE accounts SET tok=?,fails=0 WHERE k=?'),fail:db.prepare('UPDATE accounts SET fails=?,lock_until=? WHERE k=?'),save:db.prepare('UPDATE accounts SET state=?,profile=?,city=?,updated=? WHERE k=?'),count:db.prepare('SELECT COUNT(*) n FROM accounts'),
      tokIns:db.prepare('INSERT OR REPLACE INTO tokens(tok,k,t) VALUES(?,?,?)'),tokGet:db.prepare('SELECT k FROM tokens WHERE tok=?'),tokOld:db.prepare('DELETE FROM tokens WHERE k=? AND tok NOT IN (SELECT tok FROM tokens WHERE k=? ORDER BY t DESC LIMIT 8)'),
      tgGet:db.prepare('SELECT k FROM tgmap WHERE id=?'),tgSet:db.prepare('INSERT OR REPLACE INTO tgmap(id,k) VALUES(?,?)'),setTg:db.prepare('UPDATE accounts SET tg=? WHERE k=?'),setRef:db.prepare('UPDATE accounts SET refBy=? WHERE k=?'),setPin:db.prepare('UPDATE accounts SET salt=?,pin=? WHERE k=?'),
      imp:db.prepare('INSERT OR REPLACE INTO accounts(k,name,salt,pin,tok,state,profile,city,created,updated,fails,lock_until,tg,refBy,invites) VALUES(?,?,?,?,\'\',?,?,?,?,?,0,0,?,?,?)'),setInv:db.prepare('UPDATE accounts SET invites=? WHERE k=?'),insTg:db.prepare('INSERT INTO accounts(k,name,salt,pin,tok,created,updated,tg) VALUES(?,?,\'\',\'\',\'\',?,0,?)'),
      setRefCode:db.prepare('UPDATE accounts SET refCode=? WHERE k=?'),byRef:db.prepare('SELECT k FROM accounts WHERE refCode=?'),
      setPlay:db.prepare('UPDATE accounts SET playSec=?,playAt=? WHERE k=?'),setRefPaid:db.prepare('UPDATE accounts SET refPaid=1 WHERE k=?'),setRefFriend:db.prepare('UPDATE accounts SET refFriend=1 WHERE k=?'),setNotes:db.prepare('UPDATE accounts SET refNotes=? WHERE k=?'),
      rmAcc:db.prepare('DELETE FROM accounts WHERE k=?'),rmTok:db.prepare('DELETE FROM tokens WHERE k=?'),rmTg:db.prepare('DELETE FROM tgmap WHERE k=?'),
      vis:db.prepare('INSERT OR IGNORE INTO visits(d,id) VALUES(?,?)'),
      dau:db.prepare('SELECT d,COUNT(*) n FROM visits WHERE d>=? GROUP BY d'),nu:db.prepare('SELECT d,COUNT(*) n FROM firsts WHERE d>=? GROUP BY d'),
      ret:db.prepare("SELECT f.d,COUNT(*) n FROM firsts f JOIN visits v ON v.id=f.id AND v.d=date(f.d,'+'||?||' day') WHERE f.d>=? GROUP BY f.d"),
      src:db.prepare('SELECT src,COUNT(*) n FROM firsts WHERE d>=? GROUP BY src ORDER BY n DESC LIMIT 12'),everyone:db.prepare('SELECT COUNT(*) n FROM firsts'),
      fun:db.prepare('INSERT OR IGNORE INTO funnel(s,st,id,d) VALUES(?,?,?,?)'),funStat:db.prepare('SELECT s,st,COUNT(*) n FROM funnel WHERE d>=? GROUP BY s,st')};
    const row=r=>r&&Object.assign({},r,{state:r.state?JSON.parse(r.state):null,profile:r.profile?JSON.parse(r.profile):null,city:r.city?JSON.parse(r.city):null,invites:r.invites?JSON.parse(r.invites):[],refNotes:r.refNotes?JSON.parse(r.refNotes):[]});
    return {kind:'sqlite',db,get:k=>row(q.get.get(k)),byTok:t=>{const m=q.tokGet.get(t);return m?row(q.get.get(m.k)):row(q.byTok.get(t));},
      addTok:(k,t)=>{q.tokIns.run(t,k,now());q.tokOld.run(k,k);},tgGet:id=>{const m=q.tgGet.get(id);return m?m.k:null;},tgSet:(id,k)=>{q.tgSet.run(id,k);q.setTg.run(id,k);},setRef:(k,r)=>q.setRef.run(r,k),setInvites:(k,l)=>q.setInv.run(JSON.stringify(l||[]),k),setPin:(k,salt,pin)=>q.setPin.run(salt,pin,k),
      setRefCode:(k,c)=>q.setRefCode.run(c,k),byRef:c=>{const m=q.byRef.get(c);return m?m.k:null;},setPlay:(k,sec,at)=>q.setPlay.run(sec,at,k),setRefPaid:k=>q.setRefPaid.run(k),setRefFriend:k=>q.setRefFriend.run(k),setRefNotes:(k,l)=>q.setNotes.run(JSON.stringify(l||[]),k),
      importAcc:a=>q.imp.run(a.k,a.name,a.salt||'',a.pin||'',JSON.stringify(a.state??null),JSON.stringify(a.profile??null),JSON.stringify(a.city??null),a.created||now(),a.updated||0,a.tg||null,a.refBy||null,JSON.stringify(a.invites||[])),
      importTok:(h,k,t)=>q.tokIns.run(h,k,t||now()),createTg:(k,name,id)=>q.insTg.run(k,name,now(),id),create:(k,name,salt,pin,tok)=>q.ins.run(k,name,salt,pin,tok,now()),setTok:(k,t)=>q.tok.run(t,k),
      remove:k=>{q.rmAcc.run(k);q.rmTok.run(k);q.rmTg.run(k);},setFail:(k,f,l)=>q.fail.run(f,l,k),save:(k,s,p,c)=>q.save.run(JSON.stringify(s),JSON.stringify(p),JSON.stringify(c??null),now(),k),count:()=>q.count.get().n,
      startFlow,visit:(id,d,src)=>{q.vis.run(d,id);startFlow.visit(id,d,src||'');},funnel:(s,st,id,d)=>q.fun.run(s,st,id,d),funnelStats:from=>q.funStat.all(from),
      stats:from=>{const m=rows=>Object.fromEntries(rows.map(r=>[r.d,r.n]));return {dau:m(q.dau.all(from)),nu:m(q.nu.all(from)),r1:m(q.ret.all(1,from)),r7:m(q.ret.all(7,from)),src:q.src.all(from),everyone:q.everyone.get().n};},
      backup:file=>db.exec("VACUUM INTO '"+file.replace(/'/g,"''")+"'")};}
  const F=path.join(DATA,'accounts.json');let acc={};try{acc=JSON.parse(fs.readFileSync(F,'utf8'));}catch(e){}let dirty=false;
  const flush=()=>{if(!dirty)return;dirty=false;fs.writeFileSync(F+'.tmp',JSON.stringify(acc));fs.renameSync(F+'.tmp',F);};setInterval(flush,3000).unref();
  return {kind:'json',get:k=>acc[k]||null,byTok:t=>Object.values(acc).find(a=>a.tok===t||(a.toks||[]).includes(t))||null,
    addTok:(k,t)=>{const a=acc[k];a.toks=[t].concat(a.toks||[]).slice(0,8);dirty=true;},tgGet:id=>{const a=Object.values(acc).find(x=>x.tg===id&&x.k!=='tg:'+id)||acc['tg:'+id];return a?a.k:null;},tgSet:(id,k)=>{acc[k].tg=id;dirty=true;},setRef:(k,r)=>{acc[k].refBy=r;dirty=true;},setInvites:(k,l)=>{acc[k].invites=l||[];dirty=true;},setPin:(k,salt,pin)=>{acc[k].salt=salt;acc[k].pin=pin;dirty=true;},
    setRefCode:(k,c)=>{acc[k].refCode=c;dirty=true;},byRef:c=>{const a=Object.values(acc).find(x=>x.refCode===c);return a?a.k:null;},setPlay:(k,sec,at)=>{acc[k].playSec=sec;acc[k].playAt=at;dirty=true;},setRefPaid:k=>{acc[k].refPaid=1;dirty=true;},setRefFriend:k=>{acc[k].refFriend=1;dirty=true;},setRefNotes:(k,l)=>{acc[k].refNotes=l||[];dirty=true;},
    importAcc:a=>{acc[a.k]=Object.assign({tok:'',fails:0,lock_until:0},a);dirty=true;},importTok:(h,k)=>{const a=acc[k];if(a){a.toks=[h].concat(a.toks||[]).slice(0,8);dirty=true;}},
    createTg:(k,name,id)=>{acc[k]={k,name,salt:'',pin:'',tok:'',tg:id,state:null,profile:null,city:null,created:now(),updated:0,fails:0,lock_until:0};dirty=true;},create:(k,name,salt,pin,tok)=>{acc[k]={k,name,salt,pin,tok,state:null,profile:null,created:now(),updated:0,fails:0,lock_until:0};dirty=true;},
    remove:k=>{delete acc[k];dirty=true;},setTok:(k,t)=>{acc[k].tok=t;acc[k].fails=0;dirty=true;},setFail:(k,f,l)=>{acc[k].fails=f;acc[k].lock_until=l;dirty=true;},save:(k,s,p,c)=>{acc[k].state=s;acc[k].profile=p;acc[k].city=c??null;acc[k].updated=now();dirty=true;},count:()=>Object.keys(acc).length,
    visit:()=>{},funnel:()=>{},funnelStats:()=>[],stats:()=>null,backup:file=>fs.copyFileSync(F,file),flush};})();
// Отдельно от старого журнала подключений. Отказ аналитики не блокирует запуск города.
let audience;
try{audience=Audience.create({db:store.db,testAccounts:ENV.ANALYTICS_TEST_ACCOUNTS,log});}
catch(e){log('Статистика игроков недоступна:',e.code);audience=Audience.create();}
audience.prune();
setInterval(()=>audience.prune(),3600_000).unref();
// ---------- кошелёк: деньги аккаунта на сервере (wallet.js) ----------
// Изменения денег приходят вместе с сохранением (saveFor) и проводятся только с принятым сохранением, в одной транзакции.
const wallet=WalletLib.Wallet(store.kind==='sqlite'?WalletLib.sqliteBackend(store.db):WalletLib.jsonBackend(path.join(DATA,'wallet.json'),fs));
try{const n=wallet.ensureStart();if(n)log('на карте у игроков меньше 20 000 — доложили до стартовых:',n);}catch(e){log('стартовые 20 000:',e.message);}
setTimeout(()=>{try{wallet.prune();}catch(e){}},60000).unref();setInterval(()=>{try{wallet.prune();}catch(e){}},12*3600e3).unref();
const territories=TerritoryLib.Territories(store.kind==='sqlite'?TerritoryLib.sqliteBackend(store.db):TerritoryLib.jsonBackend(path.join(DATA,'territories.json'),fs),{onStory:(key,stage)=>store.funnel('foreignyard',stage,sha('yard:'+key).slice(0,16),mskDay())});
const courtyard=CourtyardLib.create({db:store.db,fs,file:path.join(DATA,'courtyard.json'),auth:token=>accByToken(token),
  presence:cid=>players.get(pubOf(cid)),blocked:p=>modBlocked(p),meta:getTerritoryMeta,allow,modToken:()=>ENV.MOD_TOKEN,log,
  name:(a,p)=>Mod.name(clean(p.meta&&p.meta.n||a.name,24),'Сосед')});
// Resolve the same projection served to the client. A missing map disables territory actions.
let territoryMeta=null,territoryMapFile='';
function getTerritoryMeta(){const file=mapDir()?path.join(MAP_DIR,'base.json'):path.join(ROOT,'kazan.json');
  if(file!==territoryMapFile||!territoryMeta){try{territoryMeta=JSON.parse(fs.readFileSync(file,'utf8')).meta;territoryMapFile=file;}catch(e){return null;}}return territoryMeta;}
// настоящая Казань: погода MET Norway и тревоги ГУ МЧС по РТ (server/node/realworld.js); RW_OFF=1 — выключить (проверки без сети)
const realworld=RealWorldLib.RealWorld({fs,file:path.join(DATA,'realworld.json'),log,off:ENV.RW_OFF==='1',weatherUrl:ENV.RW_WEATHER_URL,alertUrl:ENV.RW_ALERT_URL,alertEvery:+ENV.RW_ALERT_EVERY_MS||0});
const bulletin=require('./city-brief.js').create({fs,file:path.join(DATA,'press-pins.json'),log,
  notify(){const snapshot={t:'city',...realworld.snapshot(),bulletin:bulletin.snapshot()};
    for(const p of players.values())wsSend(p,snapshot);}});
// общие события рядом: ДТП с участием игрока видят все, у кого оно в радиусе (server/node/shared-events.js)
const sev=SharedEventsLib.SharedEvents();
function sevBroadcast(){const list=sev.snapshot();for(const p of players.values())wsSend(p,{t:'sev',list});}
// роли между игроками (server/node/roles.js): бариста — заказ, цена, оплата через кошелёк; счётчики — DATA_DIR/roles.json
const roles=RolesLib.Roles({wallet,fs,file:path.join(DATA,'roles.json'),limits:/^\d+$/.test(ENV.ROLE_AGE_MS||'')?{age:+ENV.ROLE_AGE_MS}:undefined});   // ROLE_AGE_MS — только для проверок (по умолчанию сутки)
const taxi=TaxiLib.Taxi({wallet,fs,file:path.join(DATA,'taxi.json'),limits:/^\d+$/.test(ENV.ROLE_AGE_MS||'')?{age:+ENV.ROLE_AGE_MS}:undefined});   // такси между игроками
let shopItems=[],wearCatalog={h:new Set(),s:new Set(),g:new Set(),b:new Set(),f:new Set()};
try{const shopText=fs.readFileSync(path.join(__dirname,'../../site/js/shop.js'),'utf8');shopItems=PlategaLib.readShop(shopText);const wear=PlategaLib.readWear(shopText);
  wearCatalog={h:new Set(wear.h),s:new Set(wear.s),g:new Set(wear.g),b:new Set(wear.b),f:new Set(wear.f)};}catch(e){log('витрина магазина не прочиталась');}
const platega=PlategaLib.Platega({merchantId:ENV.PLATEGA_MERCHANT_ID,secret:ENV.PLATEGA_SECRET,shop:shopItems,fs,file:path.join(DATA,'platega.json')});
// Разовая проверка настроек при запуске. Не создаёт счетов и не задерживает игру.
// В /health попадает только результат проверки доступа, без данных магазина и сумм.
let payVerified=null;
if(platega.on())PlategaLib.verifyMerchant(ENV.PLATEGA_MERCHANT_ID,ENV.PLATEGA_SECRET)
  .then(result=>{payVerified=result==='ok'?true:result==='auth'?false:null;});

const bundledStatueMap=path.join(ROOT,'map');
const checkStatuePoint=require('./statue-map').statueMap(()=>mapDir()||(fs.existsSync(path.join(bundledStatueMap,'base.json'))?bundledStatueMap:null),path.join(ROOT,'kazan.json'));
const {Statues,PRICE:STATUE_PRICE}=require('./statues');
const statues=Statues({file:path.join(DATA,'statues.json'),checkPoint:checkStatuePoint,gateway:platega,
  changed(){const packet={t:'statues',...statues.snapshot()};for(const p of players.values())wsSend(p,packet);}
});
setInterval(()=>statues.recover().catch(e=>log('статуи: сверка оплаты',e.message)),30000).unref();
const {Guards}=require('./guards');
const guards=Guards({file:path.join(DATA,'guards.json'),gateway:platega,changed:k=>refreshGuardPlayers(k)});
setInterval(()=>guards.recover().catch(e=>log('охрана: сверка оплаты',e.message)),30000).unref();
async function statueFor(req,body,ip){
  if(req.method!=='POST')return {ok:1,...statues.snapshot()};
  // Цена статуи для этого аккаунта: пробные сутки или обычные. Без входа показываем пробную цену.
  if(body.action==='offer'){
    if(!allow('statue-offer:'+ip,60,60))return {err:'rate'};
    const who=body.token?accByToken(body.token):null;
    if(who)return {ok:1,...statues.offer(who.k)};
    const o=statues.offer(null);return {ok:1,...o,intro:true,price:o.firstPrice};
  }
  if(body.action==='preview'){
    if(!allow('statue-preview:'+ip,120,60))return {err:'rate'};
    if(!Number.isFinite(body.x)||!Number.isFinite(body.y))return {err:'bounds'};
    const who=body.token?accByToken(body.token):null,o=statues.offer(who?who.k:null);
    return {err:await checkStatuePoint(body.x,body.y),...o,intro:who?o.intro:true,price:who?o.price:o.firstPrice};
  }
  const a=accByToken(body.token);if(!a)return {err:'auth'};
  if(!allow('statue:'+a.k,30,60))return {err:'rate'};
  if(body.action==='status')return statues.status(a.k,body.id);
  if(body.action!=='buy')return {err:'action'};
  const profile=a.profile||{},owner={k:a.k,name:Mod.name(clean(profile.name||a.name,24),'Житель'),
    color:/^#[0-9a-f]{6}$/i.test(profile.clothes||'')?profile.clothes:'#26765F'};
  const origin=String(ENV.PUBLIC_URL||'https://kazan.lifegorod.com').replace(/\/$/,'');
  return statues.checkout(owner,body,{ok:origin+'/?statue=back',fail:origin+'/?statue=fail'},ip);
}
const benches=BenchesLib.Benches({fs,file:path.join(DATA,'benches.json'),bad:t=>Mod.bad(t)});
// Возврат только на настроенный сайт. В адресе нет токена аккаунта.
function payOrigin(){return String(ENV.PUBLIC_URL||'https://kazan.lifegorod.com').replace(/\/+$/,'');}
async function payFor(req,body){const a=accByToken(body.token);if(!a)return {err:'auth'};
  if(body.check){
    if(!allow('paycheck:'+a.k,30,60))return {err:'rate_limited'};
    if(body.id!=null&&(typeof body.id!=='string'||!/^[\w-]{1,80}$/.test(body.id)))return {err:'id'};
    const id=body.id||undefined;
    const moves=await platega.pull(a.k,id);
    if(accByToken(body.token)?.k!==a.k)return {err:'auth'};
    const got=takeTops(a.k,moves);
    return {ok:1,order:id?platega.status(a.k,id):null,hasEmail:platega.hasEmail(a.k,a.created),bal:platega.balance(a.k),items:platega.owned(a.k),tops:platega.tops(),rate:PlategaLib.RATE,card:wallet.info(a.k).bal,got};
  }
  if(!allow('pay:'+a.k,8,600))return {err:'rate_limited'};
  if(body.top){if(!Number.isSafeInteger(body.top)&&!(typeof body.top==='string'&&/^\d{3,5}$/.test(body.top)))return {err:'no_top'};const origin=payOrigin();try{return await platega.create(a.k,'top-'+String(body.top),{ok:origin+'/?pay=back',fail:origin+'/?pay=fail'},ipOf(req),body.email,a.created,body.expectedGame);}catch(e){log('platega: счёт не создался');return {err:'platega'};}}
  const r=platega.spend(a.k,String(body.item||'').slice(0,40));if(r&&r.ok)grantPaid(a.k);return r;}
function playMoney(k,game,id,why,sign){const op=PlategaLib.opId(sign<0?'cb':'pay',id);if(!op)return {err:'id'};
  if(wallet.info(k).bal==null)wallet.commit(k,{});
  return wallet.grant(k,(sign<0?-1:1)*game,op,why,'pay');}
function takeTops(k,rows){
  const got=[];
  for(const row of rows||[]){
    // Сумма в рублях для истории. В кошелёк идёт зафиксированная сервером сумма с бонусом.
    const g=playMoney(k,row.game,row.id,(row.back?'Возврат ':'Пополнение ')+row.rub+' ₽',row.back?-1:1);
    // Сначала зафиксировать операцию в кошельке. После сбоя grant повторит тот же номер без двойного зачисления.
    if(!g?.ok||wallet.flush()===false)throw new Error('wallet: failed to persist top-up');
    platega.ack(k,row);
    if(!g.dup)got.push({rub:row.rub,game:g.amt,bal:g.bal});
  }
  return got;
}
function grantPaid(k){const a=store.get(k);if(!a)return;const prev=a.state&&typeof a.state==='object'?a.state:{};const next=platega.apply(k,prev);if(next!==prev)store.save(k,next,a.profile,a.city);}
function rolePl(p){return p?{id:p.id,name:p.meta&&typeof p.meta.n==='string'?p.meta.n:'Игрок',room:p.room||null,acc:p.acc||null}:null;}
function barSend(list){for(const e of list||[]){const p=players.get(e.to);if(p)wsSend(p,e.m);}}
const taxiSend=barSend;   // то же: [{to, m}]
// для такси: ещё где стоит (по последним координатам), на чём едет (meta.v) и виден ли он (b — в автобусе или в доме)
function taxiPl(p){const r=rolePl(p);if(!r)return null;r.x=p.x;r.y=p.y;r.v=p.meta&&typeof p.meta.v==='string'?p.meta.v:null;r.hid=!!p.b&&!p.room;return r;}
setInterval(()=>barSend(roles.tick()),5000).unref();   // заказ без ответа минуту — отмена
setInterval(()=>taxiSend(taxi.tick()),5000).unref();   // такси: шаг без ответа минуту, поездка дольше получаса — отмена
// WebSocket знает аккаунт игрока: деньги между игроками — только с аккаунтом (created в базе — секунды)
function bindAcc(p,tok){const a=accByToken(tok);const before=!!p.acc?.portrait;p.acc=a?{k:a.k,portrait:wallet.ownsMapPortrait(a.k),created:(+a.created||0)*1000}:null;if(before!==!!p.acc?.portrait)p.metaV++;return !!p.acc;}
const hashPin=(pin,salt)=>crypto.scryptSync(pin,salt,32).toString('hex');
const sha=s=>crypto.createHash('sha256').update(s).digest('hex');
// секреты сравниваем за равное время и только одинаковой длины в байтах (иначе timingSafeEqual бросает исключение)
const safeEq=(a,b)=>{const x=Buffer.from(String(a)),y=Buffer.from(String(b));return x.length===y.length&&crypto.timingSafeEqual(x,y);};
function login(name,pin,ip,ref){name=clean(name,24);pin=String(pin||'');if(name.length<2||name.includes(':'))return {err:'name'};   // «tg:…» — ключи аккаунтов Телеги
  if(!/^\d{4,8}$/.test(pin))return {err:'pin'};
  if(!allow('login:'+ip,10,60))return {err:'rate_limited'};const k=name.toLowerCase();let a=store.get(k);let created=false;const token=crypto.randomBytes(24).toString('hex');
  if(!a){if(!allow('create:'+ip,5,3600))return {err:'rate_limited'};const salt=crypto.randomBytes(16).toString('hex');store.create(k,name,salt,hashPin(pin,salt),sha(token));store.addTok(k,sha(token));
    const invitedBy=attachRef(k,ref,name);const made=store.get(k);return {ok:1,token,name,created:true,state:null,profile:null,invitedBy,ref:refCodeOf(made)};}
  if(a.lock_until&&a.lock_until>now())return {err:'locked'};
  if(!pinOk(a,pin)){const f=(a.fails||0)+1;store.setFail(k,f>=8?0:f,f>=8?now()+900:0);return {err:'wrong_pin'};}
  store.addTok(k,sha(token));return {ok:1,token,name:a.name,created,state:a.state,profile:a.profile,city:a.city,updated:a.updated,ref:refCodeOf(store.get(k)),bonus:takeRefNotes(k)};}
// PIN: свой scrypt; у самых старых аккаунтов — bcrypt (после первого входа переводим на scrypt)
function pinOk(a,pin){if(a.salt==='bcrypt'){let bc=null;try{bc=require('bcryptjs');}catch(e){return false;}const ok=bc.compareSync(pin,String(a.pin).replace(/^\$2y\$/,'$2b$'));if(ok){const salt=crypto.randomBytes(16).toString('hex');store.setPin(a.k,salt,hashPin(pin,salt));}return ok;}
  try{return crypto.timingSafeEqual(Buffer.from(hashPin(pin,a.salt),'hex'),Buffer.from(a.pin,'hex'));}catch(e){return false;}}
function accByToken(token){return typeof token==='string'&&token.length>=20?store.byTok(sha(token)):null;}
// base — версия (updated), которую устройство видело последней. Сервер новее (сохраняло другое устройство или «Начать заново») —
// отказ conflict с серверной копией: устройство берёт её, а не затирает. Без base (старый клиент) — как раньше, последний пишет.
// wal = {who, ops} — изменения денег этого устройства (wallet.js): проводятся только вместе с принятым сохранением
function saveFor(token,state,profile,city,base,wal){const a=accByToken(token);if(!a)return {err:'auth'};
  if(typeof base==='number'&&isFinite(base)&&(a.updated||0)>base+0.001)return accOut(a,{ok:0,err:'conflict'});
  if(state&&typeof state==='object')state=platega.apply(a.k,state);
  const s=JSON.stringify(state||null),p=JSON.stringify(profile||null),c=JSON.stringify(city||null);if(s.length>150000||p.length>12000||c.length>60000)return {err:'too_big'};
  if(!allow('save:'+a.k,30,60))return {err:'rate_limited'};let w=null;
  try{w=wallet.commit(a.k,{prior:a.state,incoming:state,wal:wal&&typeof wal==='object'?wal:null},()=>store.save(a.k,state||a.state,profile||a.profile,city||a.city));}catch(e){log('сохранение не записалось:',e.message);return {err:'busy'};}
  if(w.portraitBought)for(const peer of players.values()){
    if(peer.acc&&peer.acc.k===a.k){peer.acc.portrait=true;peer.metaV++;}
  }
  if(w.init&&w.init.req>w.init.amt)log('кошелёк: перенос урезан',w.init.req,'→',w.init.amt,'у',a.k);
  {const cut=w.res.reduce((s,x)=>s+(x.cut||0),0)+(w.init?w.init.firstReq-w.init.first:0);if(cut>0)log('кошелёк: сверх потолка не засчитано',cut,'у',a.k);}
  const b=store.get(a.k);refTick(a.k);const card=wallet.info(a.k);if(w&&card&&card.bal!=null)w.bal=card.bal;return {ok:1,updated:b?b.updated:now(),wallet:w,ref:b?refCodeOf(b):undefined,bonus:takeRefNotes(a.k)};}
function accOut(a,extra){return Object.assign({ok:1,name:a.name,tg:!!a.tg,state:a.state,profile:a.profile,city:a.city||null,updated:a.updated,ref:refCodeOf(a)},extra||{});}
function refCodeOf(a){if(!a)return '';if(a.refCode&&/^[a-f0-9]{10}$/.test(a.refCode))return a.refCode;
  let code=sha('zkref:'+a.k).slice(0,10);const other=store.byRef(code);if(other&&other!==a.k)code=sha('zkref2:'+a.k).slice(0,10);
  store.setRefCode(a.k,code);a.refCode=code;return code;}
function attachRef(newK,ref,name){const r=Referrals.attach(store,newK,ref,name);return r&&r.ok?r.name:null;}
function notesOf(a){const n=a&&a.refNotes;if(Array.isArray(n))return n;if(typeof n==='string'&&n){try{const p=JSON.parse(n);return Array.isArray(p)?p:[];}catch(e){return [];}}return [];}
function takeRefNotes(k){const a=store.get(k);const n=notesOf(a).filter(x=>x&&x.amt>0).slice(-20);if(n.length)store.setRefNotes(k,[]);return n;}
function refTick(k){Referrals.tick(store,wallet,k,now);}
// мини-приложение Телеги: initData подписан ботом, проверяем HMAC-SHA256 (ключ — HMAC «WebAppData» от токена бота)
const TG_TOKEN=ENV.TG_BOT_TOKEN||'';
function tgVerify(initData){if(typeof initData!=='string'||initData.length>4096||!TG_TOKEN)return null;let sp;try{sp=new URLSearchParams(initData);}catch(e){return null;}
  const hash=sp.get('hash');if(!hash)return null;const pairs=[];for(const [k,v] of sp)if(k!=='hash')pairs.push([k,v]);
  const secret=crypto.createHmac('sha256','WebAppData').update(TG_TOKEN).digest();
  const ok=[pairs,pairs.filter(([k])=>k!=='signature')].some(set=>{const dcs=set.slice().sort((x,y)=>x[0]<y[0]?-1:x[0]>y[0]?1:0).map(([k,v])=>k+'='+v).join('\n');const h=crypto.createHmac('sha256',secret).update(dcs).digest('hex');return safeEq(h,hash.toLowerCase());});
  if(!ok)return null;if(now()-(+sp.get('auth_date')||0)>86400)return null;let u=null;try{u=JSON.parse(sp.get('user')||'');}catch(e){}if(!u||!u.id)return null;
  return {id:String(Math.trunc(+u.id)),name:clean(((u.first_name||'')+' '+(u.last_name||'')).trim(),24)||'Игрок',start:clean(sp.get('start_param')||'',64)};}
function tgLogin(initData,ip,ref){if(!TG_TOKEN)return {err:'no_tg'};if(!allow('tg:'+ip,30,60))return {err:'rate_limited'};const u=tgVerify(initData);if(!u)return {err:'tg_bad'};if(!u.start&&typeof ref==='string')u.start=clean(ref,64);return tgAccount(u);}
// аккаунт игрока Телеги (u = {id, name, start}): тот же и в мини-приложении, и на сайте после входа через бота
function tgAccount(u){
  let k=store.tgGet(u.id)||('tg:'+u.id);let a=store.get(k);let created=false,invitedBy=null;
  // под ключом tg:<id> лежит аккаунт, созданный не Телегой (имя «tg:…» до запрета) — владельцу Телеги его не отдаём
  if(a&&!store.tgGet(u.id)&&String(a.tg||'')!==u.id){log('Телега: ключ',k,'занят не Телегой — беру tgid:'+u.id);k='tgid:'+u.id;a=store.get(k);}
  if(!a){store.createTg(k,u.name,u.id);created=true;invitedBy=attachRef(k,u.start,u.name);a=store.get(k);}
  const invites=a.invites||[];if(invites.length&&!created)store.setInvites(k,[]);   // кто пришёл по ссылке этого игрока, пока он не заходил
  const token=crypto.randomBytes(24).toString('hex');store.addTok(k,sha(token));return accOut(a,{token,created,tgName:u.name,start:u.start,invitedBy,invites});}
// бот: на /start отвечаем прямо в ответе на вебхук — серверу не нужно самому ходить в api.telegram.org
const PUBLIC_URL=ENV.PUBLIC_URL?ENV.PUBLIC_URL.replace(/\/*$/,'/'):'';
const tgSecret=()=>sha('wh:'+TG_TOKEN).slice(0,40);
function tgWebhook(req,body){const got=String(req.headers['x-telegram-bot-api-secret-token']||''),want=tgSecret();
  if(!TG_TOKEN||!safeEq(got,want))return [403,{err:'forbidden'}];
  const cq=body&&body.callback_query;if(cq)return tgPayCallback(cq);
  const msg=body&&body.message;const text=msg&&typeof msg.text==='string'?msg.text:'';
  const lm=msg&&msg.chat&&/^\/start\s+login_([A-Za-z0-9_-]{8,40})\s*$/.exec(text);
  if(lm){const e=tgwGet(lm[1]);if(!e||e.st!=='wait'||msg.chat.type!=='private')return [200,{method:'sendMessage',chat_id:msg.chat.id,text:'Ссылка для входа устарела. Нажмите «Войти через Телеграм» в игре ещё раз.'}];
    const hm=new Date((e.t+3*3600)*1000).toISOString().slice(11,16);
    return [200,{method:'sendMessage',chat_id:msg.chat.id,text:'Вход в «Живую Казань» на сайте\nУстройство: '+uaShort(e.ua)+', '+hm+' по Москве\n\nЕсли это вы — нажмите «Да, войти»: на сайте откроется ваша игра из Телеги. Если вы сейчас не входили на сайт сами (например, ссылку вам кто-то прислал) — нажмите «Нет», иначе этот человек получит вашу игру.',
      reply_markup:{inline_keyboard:[[{text:'✅ Да, войти',callback_data:'login:'+lm[1]},{text:'Нет',callback_data:'nologin:'+lm[1]}]]}}];}
  // /key — ключ модератора, только админу (ADMIN_TG_ID) и только в личке с ботом
  if(msg&&msg.chat&&/^\/key\b/.test(text)){const admin=String(ENV.ADMIN_TG_ID||'');const isAdmin=admin&&msg.chat.type==='private'&&String(msg.from&&msg.from.id)===admin;
    return [200,{method:'sendMessage',chat_id:msg.chat.id,text:isAdmin?'Ключ модератора для '+(PUBLIC_URL||'')+'mod.html:\n'+String(ENV.MOD_TOKEN||'')+'\n\nНикому не пересылайте. Это сообщение можно удалить.':'Эта команда только для владельца игры.'}];}
  // /support и /delete — сообщение команде (админу в Телегу); ответ — тут же, в чате с ботом (privacy.html)
  const sm=msg&&msg.chat&&msg.chat.type==='private'&&/^\/(support|delete)(?:@\w+)?(?:\s+([\s\S]*))?$/.exec(text);
  if(sm){const chat=msg.chat.id;if(!allow('sup:'+chat,5,3600))return [200,{method:'sendMessage',chat_id:chat,text:'Слишком много сообщений подряд. Попробуйте через час.'}];
    const f=msg.from||{},who=clean([f.first_name,f.last_name].filter(Boolean).join(' '),60)||'без имени',acc=store.tgGet(String(f.id||''));
    const body=clean(sm[2]||'',800);sendAdmin((sm[1]==='delete'?'🗑 Просьба удалить аккаунт':'📨 Обращение')+` от ${who}${f.username?' @'+clean(f.username,40):''} (Telegram ${f.id}${acc?', аккаунт '+acc:''}):\n${body||'—'}\n\nОтветить: /reply ${chat} текст`+(sm[1]==='delete'?`\nУдалить: /mod.html → «Кошелёк игрока» → ${acc||'имя для входа'} → «Удалить аккаунт»`:''));
    return [200,{method:'sendMessage',chat_id:chat,text:sm[1]==='delete'?'Просьбу передали. Удалим аккаунт, прогресс и кошелёк в течение 30 дней и напишем сюда, когда готово. Если входили по имени и PIN, пришлите имя для входа: /delete имя':'Сообщение передали команде игры. Ответим здесь, в этом чате.'}];}
  // ответ игроку от админа: /reply <chat id> <текст> — только из лички админа с ботом
  const rm=msg&&msg.chat&&/^\/reply\s+(-?\d{3,15})\s+([\s\S]+)$/.exec(text);
  if(rm){const admin=String(ENV.ADMIN_TG_ID||'');if(!admin||msg.chat.type!=='private'||String(msg.from&&msg.from.id)!==admin)return [200,{ok:1}];
    return [200,{method:'sendMessage',chat_id:+rm[1],text:'Ответ команды «Живой Казани»:\n'+clean(rm[2],1500)}];}
  if(msg&&msg.chat&&msg.chat.type==='private'&&/^\/pay\b/.test(text))return payMenu(msg.from,msg.chat.id);
  if(!msg||!msg.chat||msg.chat.id==null||!/^\/(start|play|help)\b/.test(text))return [200,{ok:1}];
  const url=PUBLIC_URL||('https://'+String(req.headers.host||'').replace(/[^a-z0-9.:-]/gi,'')+'/');const name=clean((msg.from&&msg.from.first_name)||'',40);
  return [200,{method:'sendMessage',chat_id:msg.chat.id,
    text:(name?name+', добро':'Добро')+' пожаловать в «Живую Казань»!\n\nНастоящий центр Казани: Баумана, Кремль, метро, кафе. Жители живут своей жизнью, вы — своей: работа, квартира, банк, знакомства. Все игроки — в одном городе.\n\nЖмите «Играть» 👇',
    reply_markup:{inline_keyboard:[[{text:'▶️ Играть',web_app:{url}}],[{text:'💳 Кошелёк',callback_data:'paymenu'}]]}}];}
// Бот показывает только баланс, в том числе по кнопкам из старых сообщений.
function tgBalance(from){
  const id=String(from&&from.id||''),k=id?store.tgGet(id):null;
  const bal=k?wallet.info(k).bal:null;
  return bal==null?'Чтобы увидеть баланс, войдите в игру через Telegram.':'На карте '+bal.toLocaleString('ru-RU')+' игровых ₽.';
}
function payMenu(from,chat){return [200,{method:'sendMessage',chat_id:chat,text:tgBalance(from)}];}
function tgPayCallback(cq){
  const data=String(cq.data||'');
  if(data!=='paymenu'&&!/^top:/.test(data))return [200,tgWebConfirm(cq)];
  return [200,{method:'answerCallbackQuery',callback_query_id:cq.id,text:tgBalance(cq.from),show_alert:true}];
}
// при запуске: вебхук на этот сервер и кнопка меню бота на эту игру; не вышло — повтор через 10 минут
async function tgSetup(){if(!TG_TOKEN||!PUBLIC_URL)return;
  const call=(m,p)=>fetch(`https://api.telegram.org/bot${TG_TOKEN}/${m}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(p),signal:AbortSignal.timeout(10000)}).then(r=>r.json());
  try{const w=await call('setWebhook',{url:PUBLIC_URL+'api.php?a=tgwebhook',secret_token:tgSecret(),allowed_updates:['message','callback_query'],drop_pending_updates:true});
    if(w&&w.ok){await call('setChatMenuButton',{menu_button:{type:'web_app',text:'Играть',web_app:{url:PUBLIC_URL}}}).catch(()=>null);log('Телега: вебхук и кнопка меню →',PUBLIC_URL);return;}
    log('Телега: вебхук не поставился:',w&&w.description);}catch(e){log('Телега: нет связи с api.telegram.org:',e.message);}
  setTimeout(tgSetup,600000).unref();}
// Вход на сайте через Телеграм: сайт получает одноразовый код и свой секрет; игрок открывает t.me/<бот>?start=login_<код>,
// бот показывает, с какого устройства вход, и спрашивает «Да, войти»; после этого сайт по секрету получает аккаунт Телеги.
// Код живёт 5 минут и срабатывает один раз; подтверждение кнопкой — чтобы чужая ссылка не открыла кому-то ваш аккаунт.
const TGW=new Map(),TGW_POLL=new Map(),TGW_TTL=300;
function tgwGet(code){const e=TGW.get(code);if(!e)return null;if(now()-e.t>TGW_TTL){TGW.delete(code);TGW_POLL.delete(e.poll);return null;}return e;}
function tgWebStart(req,ip){if(!TG_TOKEN)return {err:'no_tg'};if(!allow('tgweb:'+ip,10,600)||TGW.size>5000)return {err:'rate_limited'};
  const code=crypto.randomBytes(12).toString('base64url'),poll=crypto.randomBytes(18).toString('base64url');
  TGW.set(code,{poll,t:now(),st:'wait',ua:clean(String(req.headers['user-agent']||''),300),tg:null,name:''});TGW_POLL.set(poll,code);
  return {ok:1,poll,ttl:TGW_TTL,link:'https://t.me/'+SETUP_BOT+'?start=login_'+code};}
function tgWebPoll(poll,ip,ref){if(!allow('tgwp:'+ip,150,60))return {err:'rate_limited'};const code=typeof poll==='string'?TGW_POLL.get(poll):null;const e=code?tgwGet(code):null;
  if(!e)return {err:'expired'};if(e.st==='wait')return {wait:1};TGW.delete(code);TGW_POLL.delete(poll);if(e.st!=='ok')return {err:'denied'};
  return Object.assign(tgAccount({id:e.tg,name:e.name||'Игрок',start:typeof ref==='string'?clean(ref,64):''}),{tgId:e.tg});}
function uaShort(ua){const b=/YaBrowser/.test(ua)?'Яндекс Браузер':/Edg\//.test(ua)?'Edge':/OPR\//.test(ua)?'Opera':/Firefox\//.test(ua)?'Firefox':/Chrome\//.test(ua)?'Chrome':/Safari\//.test(ua)?'Safari':'браузер';
  const o=/iPhone|iPad/.test(ua)?'iPhone/iPad':/Android/.test(ua)?'Android':/Windows/.test(ua)?'Windows':/Mac OS X/.test(ua)?'Mac':/Linux/.test(ua)?'Linux':'';return b+(o?', '+o:'');}
setInterval(()=>{for(const code of TGW.keys())tgwGet(code);},60000).unref();
function tgWebConfirm(cq){const m=/^(no)?login:([A-Za-z0-9_-]{8,40})$/.exec(String(cq.data||''));const e=m?tgwGet(m[2]):null;const from=cq.from||{};
  const answer=t=>({method:'answerCallbackQuery',callback_query_id:String(cq.id||''),text:t,show_alert:true});
  if(!e||e.st!=='wait'||!from.id)return answer('Ссылка устарела или уже использована. Нажмите «Войти через Телеграм» в игре ещё раз.');
  if(m[1]){e.st='no';tgEditDone(cq,'Вход на сайте отменён.');return answer('Вход отменён');}
  e.st='ok';e.tg=String(Math.trunc(+from.id));e.name=clean(((from.first_name||'')+' '+(from.last_name||'')).trim(),24);
  tgEditDone(cq,'✅ Вы вошли на сайте. Вернитесь в браузер — игра откроется сама.');return answer('Готово! Вернитесь в браузер — игра откроется сама');}
// убрать кнопки у сообщения о входе (если у сервера есть выход в api.telegram.org; нет — кнопки просто останутся)
function tgEditDone(cq,text){const msg=cq.message;if(!msg||!msg.chat)return;fetch(`https://api.telegram.org/bot${TG_TOKEN}/editMessageText`,{method:'POST',headers:{'Content-Type':'application/json'},
  body:JSON.stringify({chat_id:msg.chat.id,message_id:msg.message_id,text}),signal:AbortSignal.timeout(8000)}).catch(()=>{});}
function tgLink(token,name,pin,ip){const cur=accByToken(token);if(!cur||!cur.tg)return {err:'auth'};name=clean(name,24);const k=name.toLowerCase();const a=store.get(k);if(!a)return {err:'no_account'};
  const r=login(name,pin,ip);if(r.err)return r;store.tgSet(cur.tg,k);return Object.assign(r,{linked:true});}
function resetFor(token){const a=accByToken(token);if(!a)return {err:'auth'};try{wallet.reset(a.k,()=>{territories.reset(a.k);store.save(a.k,null,a.profile,null);});}catch(e){log('сброс не записался:',e.message);return {err:'busy'};}barSend(roles.reset(a.k));taxiSend(taxi.reset(a.k));/* заказы у баристы и поездки этого аккаунта — отмена */const b=store.get(a.k);return {ok:1,updated:b?b.updated:now()};}
// удалить аккаунт по просьбе игрока (privacy.html, бот /delete): вход, прогресс, кошелёк, районы; заказы у баристы — отмена
function deleteAccount(k){const a=store.get(k);if(!a)return {err:'no_account'};barSend(roles.reset(k));taxiSend(taxi.reset(k));
  try{platega.forgetEmail(k);wallet.erase(k);territories.reset(k);courtyard.forget(k);guards.drop(k);store.remove(k);}catch(e){log('удаление аккаунта не прошло:',e.message);return {err:'busy'};}
  audience.forget(k);
  for(const p of players.values())if(p.acc&&p.acc.k===k)p.acc=null;return {ok:1,deleted:k};}

// ---------- игроки онлайн ----------
// p = {sid,id,x,y,hx,hy,b,meta,metaV,ws,t,cell,view:Map(sid→{v,x,y}),http}
const players=new Map();let nextSid=1;const bySid=new Map();
const signals=Signals.create({lookup:id=>players.get(id),identity:audience.identity,
  onMessage:audience.message,onPair:audience.pair});
function activityPulse(p,a){
  if(!a||!p.priv||!allow('activity:'+p.id,120,60))return;
  if(!p.activityStarted){
    if(!allow('activity-new:'+p.ip,160,3600))return;
    p.activityStarted=true;
  }
  audience.beat(p,a);
}
function activityEvent(body,ip,kind,code){
  const priv=idstr(body.id),p=priv&&players.get(pubOf(priv));
  if(p&&p.priv===priv&&p.ip===ip)audience.event(p,kind,code);
}
// Separate membership prevents street crowds from evicting room guests from the nearby limit.
const venueMembers=new Map();
const contacts=Contacts.create({
  file:path.join(DATA,'contacts.json'),lookup:id=>players.get(id),
  recent(p,id){const m=msgs.findLast(m=>m.from===id&&(m.to===p.id||m.to===null));return m?{id,acc:{k:m.author.account},meta:{n:m.n}}:null;},
  canAsk:p=>!modBlocked(p)&&!modMuted(p),
  notify(p,data){if(data.k==='accepted')signals.accepted(p.id,data.peer);
    if(p.ws)wsSend(p,data);else{p.contactEvents??=[];p.contactEvents.push(data);if(p.contactEvents.length>48)p.contactEvents.shift();}}
});
function contactSignIn(p){try{contacts.signIn(p);}catch(e){log('контакты:',e.message);}}
function contactIdentity(id){const p=players.get(id);return p?Contacts.identity(p):{id};}
function hiddenPeers(a,b){return contacts.hasBlocks()&&contacts.blocked(contactIdentity(a),contactIdentity(b));}
function contactRequest(p,d){
  if(!d||typeof d!=='object')return;
  const rateKey='contact:'+p.id+':'+(d.k==='ask'?'ask':'manage');
  if(!allow(rateKey,d.k==='ask'?8:36,30)){contactsNotice(p,'rate');return;}
  if(d.k==='ask'){
    const target=players.get(String(d.to||''));
    if(target&&guards.screen(guardWho(target),guardWho(p))!=='open'){
      return guardGate(p,target,d.kind==='meet'?'meet':'hello',()=>{try{contacts.request(p,d);}catch(e){log('контакты:',e.message);contactsNotice(p,'busy');}});
    }
  }
  try{contacts.request(p,d);if(d.k==='block'||d.k==='unblock'||(d.k==='answer'&&d.choice==='block'))socialTables.refresh(p.id);}
  catch(e){log('контакты:',e.message);contactsNotice(p,'busy');}
}
function contactsNotice(p,code){const msg={t:'contact',k:'status',code};if(p.ws)wsSend(p,msg);else (p.contactEvents??=[]).push(msg);}
function guardWho(p){return {id:p.id,account:p.acc?.k||null,name:(p.meta&&p.meta.n)||'Игрок'};}
function guardRiding(p){return !!(p.meta&&p.meta.v)||(!!p.b&&!p.room);}
function guardTell(p,extra){
  if(!p)return;
  const msg=Object.assign({t:'guard'},extra);
  if(p.ws&&p.ws.readyState===1)wsSend(p,msg);
  else{p.guardEvents??=[];p.guardEvents.push(msg);if(p.guardEvents.length>24)p.guardEvents.shift();}
}
function refreshGuardPlayers(k){
  for(const p of players.values())if(p.acc&&p.acc.k===k){p.guardShown=guards.active(k);p.metaV++;guardTell(p,Object.assign({k:'mine'},guards.view(k)));}
}
const guardJobs=new Map();
function guardSweep(){const t=Date.now();for(const [id,job] of guardJobs)if(job.exp<=t)guardJobs.delete(id);guards.purge();}
function guardGate(from,target,kind,run){
  const decision=guards.consider(guardWho(target),guardWho(from),kind);
  if(decision.ok)return run();
  if(decision.note){guardTell(from,{k:'note',text:decision.note});return;}
  guardJobs.set(decision.ask.id,{run,exp:Date.now()+90000});
  guardTell(target,{k:'ask',id:decision.ask.id,exp:decision.ask.exp,name:decision.ask.name,kind,peer:from.id});
  guardTell(from,{k:'note',text:'Охрана уточняет, можно ли обратиться.'});
}
function guardAnswer(p,d){
  const decision=guards.answer(p.acc?.k||null,p.id,d&&d.id,d&&d.choice==='in'?'in':'no');
  if(!decision||decision.err)return;
  const job=guardJobs.get(d.id);guardJobs.delete(d.id);
  const from=decision.from&&players.get(decision.from.id);
  if(decision.admit){if(from)guardTell(from,{k:'pass',peer:p.id,until:decision.until});if(job)try{job.run();}catch(e){log('охрана: действие',e.message);}}
  else if(from)guardTell(from,{k:'note',text:decision.note||'Охрана не пропустила'});
}
function guardMode(p,mode){
  if(!p.acc)return;
  const r=guards.setMode(p.acc.k,mode==='shut'?'shut':'ask');
  if(r&&r.ok)refreshGuardPlayers(p.acc.k);
}
function guardIncoming(p,d){if(!d||typeof d!=='object')return;if(d.k==='mode')return guardMode(p,d.mode);if(d.k==='answer')return guardAnswer(p,d);}
function guardSocial(me,d){
  let ids=[];
  if(d.k==='contact'&&d.to)ids=[String(d.to)];
  else if(d.k==='join')ids=socialTables.idsIn(me.room).filter(id=>id!==me.id);
  else return false;
  for(const id of ids){
    const target=players.get(id);
    if(!target||guards.screen(guardWho(target),guardWho(me))==='open')continue;
    const payload=Object.assign({},d);
    guardGate(me,target,d.k==='join'?'table':'wave',()=>socialTables.request({id:me.id,account:me.acc?.k,room:me.room,name:me.meta.n,x:me.x,y:me.y},payload));
    return true;
  }
  return false;
}
function guardClamp(p,prev){
  if(typeof guards==='undefined'||guardRiding(p)||guards.active(p.acc?.k))return;
  const bubbles=[];
  const add=o=>{
    if(!o||o===p||guardRiding(o)||!guards.active(o.acc?.k)||guards.admitted(guardWho(o),guardWho(p)))return;
    bubbles.push(p.room?{x:o.ix||0,y:o.iy||0}:{x:o.x,y:o.y});
  };
  if(p.room){const members=venueMembers.get(p.room);if(members)for(const o of members)add(o);}
  else around(p.x,p.y,8,add);
  if(!bubbles.length)return;
  const from=p.room?{x:prev.ix,y:prev.iy}:{x:prev.x,y:prev.y};
  const to=p.room?{x:p.ix,y:p.iy}:{x:p.x,y:p.y};
  const held=guards.holdAll(from,to,bubbles,{exit:!!(p.room&&to.y>=6.5)});
  if(!held.held)return;
  if(p.room){p.ix=held.x;p.iy=held.y;}else{p.x=held.x;p.y=held.y;}
}
async function guardFor(body,ip){
  const a=accByToken(body.token);if(!a)return {err:'auth'};
  if(body.action==='mine')return Object.assign({ok:1},guards.view(a.k));
  if(body.action==='status')return guards.status(a.k,body.id);
  if(body.action==='mode'){const r=guards.setMode(a.k,body.mode);if(r&&r.ok)refreshGuardPlayers(a.k);return r&&r.ok?Object.assign({ok:1},guards.view(a.k)):r;}
  if(body.action!=='buy')return {err:'action'};
  if(!allow('guard:'+a.k,30,60))return {err:'rate'};
  const origin=payOrigin();
  return guards.checkout({k:a.k},{request:body.request,email:body.email,expectedRub:body.expectedRub},{ok:origin+'/?guard=back',fail:origin+'/?guard=fail'},ip);
}
const socialTables=SocialTables.create({
  signals,
  hidden:hiddenPeers,
  denied:(a,b)=>contacts.denied(contactIdentity(a),contactIdentity(b)),
  send(id,data){const p=players.get(id);if(p)wsSend(p,data);},
  clean(value,limit){return Mod.clean(clean(value,limit));},
  canTalk(id){const p=players.get(id);return !!p&&!modBlocked(p)&&!modMuted(p);}
});
function venueLeave(p){if(!p.room)return;socialTables.moved(p.id,null);const members=venueMembers.get(p.room);if(members){members.delete(p);if(!members.size)venueMembers.delete(p.room);}p.room=null;}
function venueMove(p,d){const v=VenueRoom.read(d),id=v?v.room:null,was=p.room;
  if(id&&id!==was){const members=venueMembers.get(id),n=members?members.size:0,cap=VenueRoom.capacity(id);
    if(cap&&n>=cap){venueLeave(p);p.room=null;p.ix=p.iy=p.ihx=p.ihy=0;const t=now();if(p.fullRoom!==id||t-(p.fullAt||0)>2){p.fullRoom=id;p.fullAt=t;wsSend(p,{t:'full',room:id,cap});}if(was){barSend(roles.moved(rolePl(p)));taxiSend(taxi.moved(taxiPl(p)));}return;}}
  if(p.room!==id){venueLeave(p);p.meta.sy=null;p.metaS='';p.sayAt=0;p.metaV++;p.dense=false;p.fullRoom=null;
    if(id){let members=venueMembers.get(id);if(!members){members=new Set();venueMembers.set(id,members);}members.add(p);}}
  p.room=id;p.ix=v?v.ix:0;p.iy=v?v.iy:0;p.ihx=v?v.ihx:0;p.ihy=v?v.ihy:0;
  if(was!==id){barSend(roles.moved(rolePl(p)));taxiSend(taxi.moved(taxiPl(p)));}   // вышел из кафе — его заказы отменяются, смена у стойки кончается; зашёл в помещение — поездка тоже
}
function venueNear(p){const near=[];if(!p||p.room)return near;
  for(const [id,members] of venueMembers){const m=/^v1:[a-z]+:(-?\d+):(-?\d+):/.exec(id);if(!m)continue;const x=+m[1]/10,y=+m[2]/10,d=Math.hypot(x-p.x,y-p.y);if(d>90)continue;near.push([d,id,members.size]);}
  near.sort((a,b)=>a[0]-b[0]);return near.slice(0,8).map(x=>[x[1],x[2]]);}
function visibleMeta(p){const meta=Object.assign({},p.meta,{av:p.photo?.rev||null,mp:p.meta.mp===true&&(p.ws?!!p.acc?.portrait:!!p.httpPortrait),sy:p.meta.sy&&now()-(p.sayAt||0)<6?p.meta.sy:null,rl:roles.onShift(rolePl(p))?'barista':null});return typeof guards==='undefined'?meta:guards.stamp(meta,p.acc&&p.acc.k);}
function venueStamp(p){return p.room?[p.room,p.ix,p.iy,p.ihx,p.ihy,socialTables.seated(p.id)].join('|'):'';}
function positionPacket(p){const packet=[p.sid,Math.round(p.x*10),Math.round(p.y*10),Math.round(p.hx*100),Math.round(p.hy*100),p.b,p.room||null,Math.round((p.ix||0)*100),Math.round((p.iy||0)*100),Math.round((p.ihx||0)*100),Math.round((p.ihy||0)*100)];if(socialTables.seated(p.id))packet.push(1);return packet;}
// две сетки: крупная (50 м) — быстро понять, сколько людей вокруг; мелкая (10 м) — найти ближайших в толпе и посчитать её по клеткам
const CF=10;const coarse=new Map(),fine=new Map();const gkey=(cx,cy)=>(cx+5000)*20000+(cy+5000);
function gridMove(p){const ck=gkey(Math.floor(p.x/CELL),Math.floor(p.y/CELL)),fk=gkey(Math.floor(p.x/CF),Math.floor(p.y/CF));if(p.cell===ck&&p.fcell===fk)return;gridDel(p);
  p.cell=ck;p.fcell=fk;let c=coarse.get(ck);if(!c){c={set:new Set(),fine:new Map()};coarse.set(ck,c);}c.set.add(p);c.fine.set(fk,(c.fine.get(fk)||0)+1);
  let f=fine.get(fk);if(!f){f=new Set();fine.set(fk,f);}f.add(p);}
function gridDel(p){if(p.cell==null)return;const c=coarse.get(p.cell);if(c){c.set.delete(p);const n=(c.fine.get(p.fcell)||1)-1;if(n>0)c.fine.set(p.fcell,n);else c.fine.delete(p.fcell);if(!c.set.size)coarse.delete(p.cell);}
  const f=fine.get(p.fcell);if(f){f.delete(p);if(!f.size)fine.delete(p.fcell);}p.cell=null;p.fcell=null;}
function around(x,y,R,cb){const c0=Math.floor((x-R)/CELL),c1=Math.floor((x+R)/CELL),r0=Math.floor((y-R)/CELL),r1=Math.floor((y+R)/CELL);for(let cx=c0;cx<=c1;cx++)for(let cy=r0;cy<=r1;cy++){const c=coarse.get(gkey(cx,cy));if(c)for(const p of c.set)cb(p);}}
// ближайшие соседи: в редком месте — все в радиусе; в толпе — по кольцам мелкой сетки, пока не наберётся K
function nearest(p,R,K,out){out.length=0;
  if(p.room){const members=venueMembers.get(p.room);if(!members)return 0;
    for(const o of members)if(o!==p&&!hiddenPeers(p.id,o.id))out.push([Math.hypot(o.ix-p.ix,o.iy-p.iy),o]);
    const total=out.length;if(total>K){out.sort((a,b)=>a[0]-b[0]);out.length=K;}return total;}
  const c0=Math.floor((p.x-R)/CELL),c1=Math.floor((p.x+R)/CELL),r0=Math.floor((p.y-R)/CELL),r1=Math.floor((p.y+R)/CELL);let total=0;
  for(let cx=c0;cx<=c1;cx++)for(let cy=r0;cy<=r1;cy++){const c=coarse.get(gkey(cx,cy));if(c)total+=c.set.size;}
  const add=o=>{if(o===p||hiddenPeers(p.id,o.id))return;const d=Math.hypot(o.x-p.x,o.y-p.y);if(d<=R)out.push([d,o]);};
  if(total<=K*2){around(p.x,p.y,R,add);}
  else{const fx=Math.floor(p.x/CF),fy=Math.floor(p.y/CF),maxR=Math.ceil(R/CF);
    for(let r=0;r<=maxR;r++){for(let dx=-r;dx<=r;dx++){const st=(Math.abs(dx)===r)?1:2*r;for(let dy=-r;dy<=r;dy+=st){const f=fine.get(gkey(fx+dx,fy+dy));if(f)for(const o of f)add(o);}}if(out.length>=K)break;}}
  if(out.length>K){out.sort((a,b)=>a[0]-b[0]);out.length=K;}return total;}
// толпа: сколько людей в каждой клетке 10 м в радиусе R (клиент сам вычтет тех, кого видит)
function crowdCells(p,R){const res=[];const c0=Math.floor((p.x-R)/CELL),c1=Math.floor((p.x+R)/CELL),r0=Math.floor((p.y-R)/CELL),r1=Math.floor((p.y+R)/CELL);
  for(let cx=c0;cx<=c1;cx++)for(let cy=r0;cy<=r1;cy++){const c=coarse.get(gkey(cx,cy));if(!c)continue;for(const [fk,n] of c.fine){res.push([Math.floor(fk/20000)-5000,fk%20000-5000,n]);if(res.length>=800)return res;}}return res;}
const META_KEYS=['n','r','c','v','vc','sy','g','a','w','mp','cs','fk'];
const COSMETIC_IDS=['namegold','aura','carneon'];
const FAME_IDS=['new','yard','street','bauman','regular','talk','square','legend'];
function portraitData(value,max){
  return typeof value==='string'&&value.length<=max&&/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value)?value:null;
}
function setPresence(p,d){if(!d||typeof d!=='object')return;
  if(typeof d.x==='number'&&typeof d.y==='number'&&isFinite(d.x)&&isFinite(d.y)){const prev={x:p.x,y:p.y,ix:p.ix||0,iy:p.iy||0};p.x=Math.max(-45000,Math.min(45000,d.x));p.y=Math.max(-45000,Math.min(45000,d.y));p.positionAt=now();p.hx=+d.hx||0;p.hy=+d.hy||0;p.b=d.b?1:0;venueMove(p,d);guardClamp(p,prev);if(p.room)gridDel(p);else gridMove(p);}
  const oldThumb=p.meta.a;
  const m={};let has=false;for(const k of META_KEYS)if(k in d){m[k]=d[k];has=true;}
  if(has){if(typeof m.n==='string')m.n=Mod.name(clean(m.n,24),'Игрок');
    if('sy' in m){const sy=m.sy;if(!sy||typeof sy!=='object'||typeof sy.t!=='string'||!Number.isSafeInteger(sy.i)||modBlocked(p)||modMuted(p)||(p.b&&!p.room)||(sy.room||null)!==(p.room||null))m.sy=null;
      else{m.sy={t:Mod.clean(clean(sy.t,140)),i:sy.i,room:p.room||null};
        if(!p.meta.sy||p.meta.sy.i!==sy.i){if(allow('say:'+p.id,6,10))p.sayAt=now();else m.sy=null;}}}
    if('w' in m){const w=m.w,o={};const cat=typeof wearCatalog==='object'&&wearCatalog?wearCatalog:null;if(w&&typeof w==='object'&&cat)for(const k of ['h','s','g','b','f']){const id=w[k];if(typeof id==='string'&&cat[k]&&cat[k].has(id))o[k]=id;}m.w=o;}   // надетые вещи — только известные id своего слота
    if('cs' in m){const got=new Set(typeof m.cs==='string'?m.cs.split(','):[]);m.cs=COSMETIC_IDS.filter(id=>got.has(id)).join(',');}
    if('fk' in m)m.fk=typeof m.fk==='string'&&FAME_IDS.includes(m.fk)?m.fk:'new';   // ступень известности — только известный короткий код
    if(m.g&&typeof m.g==='object'&&typeof m.g.t==='string')m.g=Object.assign({},m.g,{t:Mod.clean(clean(m.g.t,60))});if('a' in m)m.a=portraitData(m.a,2600);const s=JSON.stringify(m);if(s.length<=4000&&s!==p.metaS){const v0=p.meta&&p.meta.v;p.meta=Object.assign(p.meta||{},m);p.metaS=s;p.metaV++;if('v' in m&&m.v!==v0)taxiSend(taxi.moved(taxiPl(p)));}}
  if('av' in d){
    const rev=typeof d.av==='string'&&/^[a-f0-9]{16}$/.test(d.av)?d.av:null;
    const photo=rev&&p.meta.a&&portraitData(d.photo,8000);
    const previous=p.photo;
    if(photo)p.photo={rev,photo};
    else if(!p.meta.a||rev!==previous?.rev||'photo' in d)p.photo=null;
    if(previous?.rev!==p.photo?.rev)p.metaV++;
  }else if(p.meta.a!==oldThumb&&p.photo){p.photo=null;p.metaV++;}
  p.t=now();}
function addPlayer(id,ws){let p=players.get(id);if(p){if(p.ws&&ws&&p.ws!==ws)try{p.ws.close(4000,'replaced');}catch(e){}p.ws=ws||p.ws;return p;}
  p={sid:nextSid++,id,x:0,y:0,hx:0,hy:1,b:0,room:null,ix:0,iy:0,ihx:0,ihy:0,meta:{n:'Игрок'},metaS:'',metaV:1,ws,t:now(),cell:null,view:new Map(),crowdT:0};players.set(id,p);bySid.set(p.sid,p);return p;}
function delPlayer(p){audience.end(p);contacts.disconnect(p);socialTables.leave(p.id,false);players.delete(p.id);bySid.delete(p.sid);venueLeave(p);gridDel(p);barSend(roles.gone(p.id));taxiSend(taxi.gone(p.id));}
setInterval(()=>{const t=now();for(const p of players.values())if(!p.ws&&t-p.t>15)delPlayer(p);},5000).unref();
// Кто сейчас в городе и уже не «новенький»: имя и ступень, как их прислал клиент (код проверен выше).
function fameBoard(){const rows=[];for(const p of players.values()){const id=p.meta&&FAME_IDS.includes(p.meta.fk)?p.meta.fk:'';if(!id||id==='new')continue;rows.push({name:String(p.meta.n||'Игрок').slice(0,24),rank:id,n:FAME_IDS.indexOf(id)});}rows.sort((a,b)=>b.n-a.n||a.name.localeCompare(b.name,'ru'));return rows.slice(0,8).map(r=>({name:r.name,rank:r.rank}));}

// ---------- чат ----------
const msgs=[];let seq=0;let cityRate=[];
function addMsg(from,n,to,t,x,y){seq++;const m={i:seq,from,author:contactIdentity(from),n,to:to||null,t,ts:Math.floor(now()),x,y};msgs.push(m);if(msgs.length>400)msgs.shift();return m;}
function cityLimited(){const t=now();cityRate=cityRate.filter(x=>t-x<1);if(cityRate.length>=8)return true;cityRate.push(t);return false;}
// при большом онлайне «Город» слышат в радиусе 1,5 км (район), иначе — все
function readable(m,p){if(m.from===p.id)return true;const me=Contacts.identity(p);return m.to? !contacts.denied(m.author,me):!contacts.blocked(m.author,me);}
function deliver(m){const big=players.size>1000;const out={t:'msg',m:{i:m.i,from:m.from,n:m.n,to:m.to,t:m.t,ts:m.ts}};const s=JSON.stringify(out);
  if(m.to){for(const id of [m.to,m.from]){const p=players.get(id);if(p&&p.ws&&p.ws.readyState===1)p.ws.send(s);}return;}
  for(const p of players.values()){if(!p.ws||p.ws.readyState!==1||!readable(m,p))continue;if(big&&p.id!==m.from&&Math.hypot(p.x-m.x,p.y-m.y)>1500)continue;p.ws.send(s);}}
function postMsg(p,toRaw,textRaw){if(!allow('msg:'+p.id,6,10))return 'rate';if(modBlocked(p))return 'banned';const text=Mod.clean(clean(textRaw,240));if(!text)return null;const to=toRaw?idstr(toRaw):null;
  if(to&&contacts.denied(Contacts.identity(p),contactIdentity(to)))return 'contact';
  if(!to&&modMuted(p))return 'muted';if(text===p.lastMsg&&now()-(p.lastMsgT||0)<20)return 'dup';p.lastMsg=text;p.lastMsgT=now();
  if(!to&&players.size>300&&!allow('city:'+p.id,1,3))return 'rate';if(!to&&cityLimited())return 'busy';deliver(addMsg(p.id,(p.meta&&p.meta.n)||'Игрок',to,text,p.x,p.y));
  if(to)signals.message(p.id,to,text);
  return null;}

function apiPeerPhoto(body){
  const priv=idstr(body.id);
  const viewer=priv.length>=8&&players.get(pubOf(priv));
  const target=players.get(idstr(body.to));
  if(!viewer||!target||viewer===target||hiddenPeers(viewer.id,target.id)||
      modBlocked(viewer)||modBlocked(target)||!allow('peer_photo:'+viewer.id,24,30))return {photo:null};
  const nearby=viewer.room?viewer.room===target.room:
    !target.room&&Math.hypot(viewer.x-target.x,viewer.y-target.y)<=VIEW_R;
  const inChat=!nearby&&msgs.some(m=>m.from===target.id&&readable(m,viewer)&&
    (m.to===viewer.id||(!m.to&&(players.size<=1000||Math.hypot(viewer.x-m.x,viewer.y-m.y)<=1500))));
  if(!nearby&&!inChat)return {photo:null};
  return {photo:target.photo?.photo||target.meta.a||null};
}

// ---------- модерация: жалобы, временное отключение чата, баны ----------
// Жалобы пишутся в DATA/reports.jsonl. Три жалобы от разных игроков за час — общий чат нарушителю отключается на час.
// Модератор (Иршат) — через a=mod с ключом MOD_TOKEN из /etc/zhivaya-kazan.env: список жалоб, бан и снятие бана.
const MODF=path.join(DATA,'mod.json');let modState={bans:{},ipbans:{}};try{modState=Object.assign(modState,JSON.parse(fs.readFileSync(MODF,'utf8')));}catch(e){}
const mutes=new Map(),repRecent=new Map();
function modSave(){try{fs.writeFileSync(MODF+'.tmp',JSON.stringify(modState));fs.renameSync(MODF+'.tmp',MODF);}catch(e){}}
function modBlocked(p){const t=now();const b=modState.bans[p.id]||(p.priv&&modState.bans[p.priv]);if(b&&(!b.until||b.until>t))return true;const ib=p.ip&&modState.ipbans[p.ip];return !!(ib&&(!ib.until||ib.until>t));}
function modMuted(p){const u=mutes.get(p.id);if(u&&u>now())return true;if(u)mutes.delete(p.id);return false;}
function modReport(body,ip){const from=idstr(body.id),target=idstr(body.target);if(target.length<8||from===target)return {err:'bad_target'};if(!allow('rep:'+ip,10,3600))return {err:'rate_limited'};
  const tp=players.get(target);const rec={t:Math.floor(now()),from,ip,target,targetIp:tp&&tp.ip||null,name:clean(body.name,24),kind:clean(body.kind,10)||'chat',text:clean(body.text,240)};
  try{fs.appendFileSync(path.join(DATA,'reports.jsonl'),JSON.stringify(rec)+'\n');}catch(e){}
  const t=now();const list=(repRecent.get(target)||[]).filter(r=>t-r.t<3600);if(!list.some(r=>r.from===from||r.ip===ip))list.push({from,ip,t});repRecent.set(target,list);
  if(list.length>=3&&!modMuted({id:target})){mutes.set(target,t+3600);log('Модерация: общий чат отключён на час для',target,rec.name);}
  return {ok:1};}
function modAdmin(req,body){const key=String(ENV.MOD_TOKEN||'');const got=String(req.headers['x-mod-token']||body.token||'');
  if(key.length<16||!safeEq(got,key))return {err:'forbidden'};
  const t=now();const target=idstr(body.target||'');const act=String(body.do||'list');
  if(act==='stats')return statsOut(Math.min(60,Math.max(7,+body.days||14)));
  if(act==='audience')return audience.stats(body.days);
  if(act==='bulletin')return bulletin.moderate(body);
  if(act==='city')return body.mode?realworld.moderate(body):Object.assign({ok:1},realworld.status(),realworld.snapshot());
  if(act==='sev'){if(body.clear){const n=sev.clear(typeof body.id==='string'?body.id.slice(0,24):'');if(n)sevBroadcast();return {ok:1,cleared:n};}return {ok:1,list:sev.snapshot()};}
  if(act==='ban'&&target.length>=8){const h=Math.max(0,+body.hours||0);const until=h?t+h*3600:0;const pl=players.get(target);modState.bans[target]={until,why:clean(body.why,120),t:Math.floor(t)};
    if(pl&&pl.ip&&body.ip!==false)modState.ipbans[pl.ip]={until,id:target};modSave();return {ok:1,banned:target,until};}
  if(act==='unban'&&target.length>=8){delete modState.bans[target];for(const [ip,b] of Object.entries(modState.ipbans))if(b.id===target)delete modState.ipbans[ip];mutes.delete(target);modSave();return {ok:1};}
  if(act==='mute'&&target.length>=8){mutes.set(target,t+Math.max(1,+body.minutes||60)*60);return {ok:1};}
  // удалить аккаунт навсегда: сначала без confirm — ответ с ключом аккаунта, потом confirm равен ключу (защита от промаха)
  if(act==='delete'){const k=modAccKey(body.name);if(!k||!store.get(k))return {err:'no_account'};if(body.confirm!==k)return {err:'confirm',k,name:store.get(k).name};
    const r=deleteAccount(k);if(r.ok)log('аккаунт удалён модератором:',k);return r;}
  // кошелёк игрока: баланс и журнал; grant — начислить или списать с причиной (id из формы: двойной клик не начислит дважды)
  if(act==='wallet'||act==='grant'){const k=modAccKey(body.name);if(!k)return {err:'no_account'};
    if(act==='grant'){const why=clean(body.why,80);if(!why)return {err:'why'};const r=wallet.grant(k,body.amt,typeof body.id==='string'?body.id:undefined,why,'mod');if(r.err)return r;if(!r.dup)log('кошелёк: модератор',r.amt,'у',k,why);}
    const acc=store.get(k);return Object.assign(wallet.info(k,40),{k,name:acc.name,tg:acc.tg||null});}
  let reports=[];try{reports=fs.readFileSync(path.join(DATA,'reports.jsonl'),'utf8').trim().split('\n').slice(-100).map(l=>{try{return JSON.parse(l);}catch(e){return null;}}).filter(Boolean).reverse();}catch(e){}
  const online=[...players.values()].map(p=>({id:p.id,n:(p.meta&&p.meta.n)||'Игрок'}));
  return {ok:1,reports,bans:modState.bans,ipbans:Object.keys(modState.ipbans).length,mutes:[...mutes].filter(([,u])=>u>t).map(([id,u])=>({id,until:Math.floor(u)})),online};}

// аккаунт для модератора: имя входа по PIN, номер Телеги или ключ (tg:…)
function modAccKey(name){const s=clean(String(name||''),40);if(!s)return null;const c=[s.toLowerCase(),s];if(/^\d{3,15}$/.test(s)){const m=store.tgGet(s);if(m)c.unshift(m);c.push('tg:'+s);}
  for(const k of c)if(store.get(k))return k;return null;}
// ---------- цифры: кто зашёл сегодня (раз в сутки на устройство), пик онлайна ----------
const seen={d:'',set:new Set()};const peak={d:'',n:0};
// Номер игрока из его браузера (zk.cid) — секрет: по нему сервер узнаёт игрока. Другим (в мире, чате, личных) виден только
// публичный номер — хэш от секрета, обратно не восстановить; раньше секрет рассылался соседям, и по нему можно было читать чужие личные.
const pubOf=priv=>sha('pid:'+priv).slice(0,16);
function visit(id,src,ip){const d=mskDay();if(seen.d!==d){seen.d=d;seen.set.clear();}if(seen.set.has(id))return;if(ip&&!allow('visit:'+ip,30,3600))return;seen.set.add(id);   // поток новых номеров с одного адреса не раздувает базу
  try{store.visit(id,d,clean(src,24).replace(/[^\w:.\-]/g,'')||'web');}catch(e){log('журнал заходов:',e.message);}}
function notePeak(){const d=mskDay();if(peak.d!==d){peak.d=d;peak.n=0;}if(players.size>peak.n)peak.n=players.size;}
// как долго у игроков грузится игра (без имён и IP): последние 500 заходов в памяти; на mod.html — медиана и «у 9 из 10»
// ms — сколько прошло от открытия страницы: scripts (скрипты загружены), base (карта улиц пришла), build (построена), chunks (дома вокруг), shown (игра на экране)
const BOOT=[],BOOT_K=['scripts','base','build','chunks','shown'];
// шаг истории новичка (story.js): история, шаг и секрет устройства — храним только хэш от секрета
const STORY_IDS=new Set(['plates','clofelin','eveningmatch']);
function storyReport(body,ip){
  if(body.s==='startflow'){
    if(!allow('startflow:'+ip,160,600))return {ok:1};
    try{if(store.startFlow&&!store.startFlow.report(body.id,mskDay(),body.st))return {err:'bad'};}catch(e){log('шаг старта:',e.message);}
    activityEvent(body,ip,'step',body.st);
    return {ok:1};
  }
  if(!allow('story:'+ip,40,600))return {ok:1};const s=String(body.s||''),st=String(body.st||''),id=idstr(body.id);
  if(!STORY_IDS.has(s)||!/^[a-z]{2,12}$/.test(st)||id.length<8)return {err:'bad'};try{store.funnel(s,st,sha('fun:'+id).slice(0,16),mskDay());}catch(e){}
  activityEvent(body,ip,'story',s);return {ok:1};}
function bootReport(body,ip){if(!allow('boot:'+ip,6,600))return {ok:1};const ms=body&&body.ms;if(!ms||typeof ms!=='object')return {err:'bad'};
  const o={t:now(),tg:!!body.tg,conn:clean(String(body.conn||''),8)};for(const k of BOOT_K)o[k]=Math.max(0,Math.min(600000,Math.round(+ms[k]||0)));
  BOOT.push(o);if(BOOT.length>500)BOOT.shift();return {ok:1};}
function bootStats(){const day=BOOT.filter(o=>now()-o.t<86400);const q=(a,p)=>{if(!a.length)return null;const s=a.slice().sort((x,y)=>x-y);return s[Math.min(s.length-1,Math.floor(p*s.length))];};
  const out={n:day.length,tg:day.filter(o=>o.tg).length,slow:day.filter(o=>/2g|3g/.test(o.conn)).length};for(const k of BOOT_K){const a=day.map(o=>o[k]).filter(v=>v>0);out[k]=[q(a,0.5),q(a,0.9)];}return out;}
function statsOut(days){const from=mskDay(-(days-1));const st=store.stats(from);if(!st)return {err:'no_sqlite'};const rows=[];
  for(let i=0;i<days;i++){const d=mskDay(-i);const nu=st.nu[d]||0;rows.push({d,dau:st.dau[d]||0,nu,r1:st.r1[d]||0,r7:st.r7[d]||0,r1ready:i>=1,r7ready:i>=7});}
  let wsum=null;try{wsum=wallet.summary();}catch(e){}let fun=[];try{fun=store.funnelStats(from);}catch(e){}
  let startFlow=[];try{startFlow=store.startFlow.stats(from,rows[0].d);}catch(e){log('отчёт по старту:',e.message);}
  return {ok:1,rows,startFlow,src:st.src,everyone:st.everyone,online:players.size,peakToday:peak.n,wallet:wsum,funnel:fun,boot:bootStats(),
    llm:{on:!!npcProvider,model:activeNpcModel(),today:npcUsage.today(),days:npcUsage.snapshot().days,
      limits:{perPlayer:LLM.perPlayerDay,perDay:LLM.perDay},news:npcNews()}};}

// ---------- совместимость с api.php (опрос раз в 0,8 с — для старых клиентов и малого онлайна) ----------
function apiSync(body,ip){const priv=idstr(body.id);if(priv.length<8)return {err:'bad_id'};const id=pubOf(priv);const p=addPlayer(id,null);p.priv=priv;p.http=true;p.ip=ip;
  if(!p.ws){const owner=accByToken(body.token);
    const changed=(p.acc?.k||null)!==(owner?.k||null);
    if(changed){contacts.disconnect(p);p.contactEvents=[];}
    p.acc=owner?{k:owner.k}:null;if(changed){audience.auth(p);contactSignIn(p);p.contactEvents.push({t:'contact',k:'reset'});}
    const enabled=body.p?.mp===true&&!!owner&&wallet.ownsMapPortrait(owner.k);if(!!p.httpPortrait!==enabled)p.metaV++;p.httpPortrait=enabled;}
  setPresence(p,body.p);visit(priv,body.src,ip);notePeak();
  if(!p.ws)activityPulse(p,body.analytics);
  if(!p.ws)for(const d of (Array.isArray(body.contacts)?body.contacts:[]).slice(0,8))contactRequest(p,d);
  if(!p.ws)for(const d of (Array.isArray(body.guard)?body.guard:[]).slice(0,4))guardIncoming(p,d);
  for(const m of (Array.isArray(body.out)?body.out:[]).slice(0,6)){
    const to=m&&m.to?idstr(m.to):'';
    const target=to&&players.get(to);
    const deliver=()=>{if(postMsg(p,m&&m.to,m&&m.t)==='contact')contactsNotice(p,'unavailable');};
    if(target&&guards.screen(guardWho(target),guardWho(p))!=='open')guardGate(p,target,'dm',deliver);
    else deliver();
  }
  const since=parseInt(body.since,10)||0;let mine=msgs.filter(m=>m.i>since&&readable(m,p)&&(m.to===null||m.to===id||m.from===id)).map(m=>({i:m.i,from:m.from,n:m.n,to:m.to,t:m.t,ts:m.ts}));if(since===0)mine=mine.slice(-30);
  const nearby=[];nearest(p,VIEW_R,VIEW_K,nearby);const list=nearby.map(([,o])=>({id:o.id,p:Object.assign(visibleMeta(o),{x:o.x,y:o.y,hx:o.hx,hy:o.hy,b:o.b,room:o.room,ix:o.ix,iy:o.iy,ihx:o.ihx,ihy:o.ihy})}));
  const out={players:list,msgs:mine,seq,online:players.size,pid:id,av:p.photo?.rev||null};
  if(!p.ws&&p.contactEvents?.length)out.contacts=p.contactEvents.splice(0);
  if(p.acc)out.guard=Object.assign({k:'mine'},guards.view(p.acc.k));
  if(!p.ws&&p.guardEvents?.length)out.guards=p.guardEvents.splice(0);
  if(!p.room)out.rooms=venueNear(p);
  if(p.fullRoom&&now()-(p.fullAt||0)<3)out.full={room:p.fullRoom,cap:VenueRoom.capacity(p.fullRoom)};
  return out;}

// Territory state is separate from client saves; position still uses the game's client movement protocol.
function apiTerritory(body,ip){
  const a=accByToken(body.token);if(!a)return {ok:0,err:'auth'};
  if(!allow('territory:'+a.k,40,60))return {ok:0,err:'rate_limited'};
  const cid=idstr(body.id),p=cid.length>=8?players.get(pubOf(cid)):null;
  const pose=p&&p.priv===cid&&p.ip===ip&&!modBlocked(p)?{x:p.x,y:p.y,t:p.positionAt*1000,b:p.b,room:p.room,vehicle:p.meta.v}:null;
  try{return territories.call(a.k,body,pose,getTerritoryMeta());}catch(e){log('районы: запись не удалась',e.message);return {ok:0,err:'busy'};}
}

function apiCourt(body,ip){
  const a=accByToken(body.token);if(!a)return {ok:0,err:'auth'};
  if(!allow('court:'+a.k,180,60))return {ok:0,err:'rate_limited'};
  const cid=idstr(body.id),p=cid.length>=8?players.get(pubOf(cid)):null;
  const pose=p&&p.priv===cid&&p.ip===ip&&!modBlocked(p)?{x:p.x,y:p.y,t:p.positionAt*1000,b:p.b,room:p.room,vehicle:p.meta.v}:null;
  return courtGames.call(a.k,a.name||p?.meta.n,body,pose,getTerritoryMeta());
}

// ---------- ИИ: лимит на игрока в день и общий лимит в день ----------
const llmQuota=NpcDialogue.quotas(LLM,npcUsage,mskDay);
// Ферзь один на город. План и приветствие — редкие вызовы той же модели, что и у жителей.
// Нет ключа или модель молчит — клиент едет по расписанию из site/js/ferz-life.js.
async function ferzLlm(kind,system,user){
  if(!npcProvider)return '';
  const started=Date.now();
  try{
    const result=await completeNpc({system,messages:[{role:'user',content:user}],kind:'other',json:kind==='plan'},AbortSignal.timeout(7000));
    const bad=result.refused||result.incomplete||!result.text;
    npcUsage.record({provider:npcProvider,model:result.model||activeNpcModel(),kind:'other',ok:!bad,reason:result.refused?'refused':result.incomplete?'incomplete':'other',ms:Date.now()-started,...NpcDialogue.usageOf(result.usage)});
    return bad?'':result.text;
  }catch(e){
    try{npcUsage.record({provider:npcProvider,model:activeNpcModel(),kind:'other',ok:false,reason:'upstream',ms:Date.now()-started,tin:0,tout:0,cached:0});}catch(_){}
    return '';
  }
}
const ferzAi=FerzAi.create({
  players:()=>[...players.values()].map(p=>({id:p.id,x:p.x,y:p.y,room:p.room||null,b:p.b?1:0,at:p.positionAt?p.positionAt*1000:0,name:p.meta&&p.meta.n||''})),
  meta:()=>getTerritoryMeta(),
  llm:npcProvider?ferzLlm:null,
  clean:s=>Mod.clean(typeof s==='string'?s:''),
  log
});
// ---------- новости Казани для жителей: раз в 12 часов короткая сводка через поиск Claude; только город, без политики ----------
const NEWS={text:'',t:0,src:[],busy:false,err:null,retryAt:0,file:path.join(DATA,'news.json')};
const legacyNewsEnabled=ENV.RW_OFF!=='1'&&npcProvider==='anthropic';
if(legacyNewsEnabled)try{
  const j=JSON.parse(fs.readFileSync(NEWS.file,'utf8'));
  if(typeof j?.text==='string'&&Number.isFinite(j.t)&&j.t>0&&j.t<=Date.now()){
    NEWS.text=j.text;NEWS.t=j.t;NEWS.src=Array.isArray(j.src)?j.src:[];
  }
}catch(e){}
function npcNews(){
  const text=bulletin.news();
  if(text)return {text,t:bulletin.snapshot().checked,src:[require('./city-brief.js').FEED]};
  const age=Date.now()-NEWS.t;
  if(legacyNewsEnabled&&NEWS.t>0&&age>=0&&age<3*86400e3)return {text:NEWS.text,t:NEWS.t,src:NEWS.src,err:NEWS.err};
  return {text:'',t:0,src:[],err:NEWS.err};
}
const NEWS_BAD=/(президент|губернатор|раис|министр|депутат|выбор|партия|госдум|правительств|чиновник|мэр|санкци|войн|военн|арми|мобилиз|сво\b|фронт|теракт|убий|погиб|жертв|насил|суд\b|приговор|арест|митинг|протест|религи|мечет|церк|наци)/i;
function newsLines(text){return String(text||'').split('\n').map(l=>l.trim()).filter(l=>/^[-–•]\s*/.test(l)).map(l=>clean(l.replace(/^[-–•]\s*/,''),160)).filter(l=>l.length>8&&!NEWS_BAD.test(l)).map(l=>Mod.clean(l)).slice(0,8);}
async function newsRefresh(force){
  const now=Date.now();
  if(!legacyNewsEnabled||NEWS.busy)return;
  if(!force&&(NEWS.retryAt?now<NEWS.retryAt:NEWS.t>0&&NEWS.t<=now&&now-NEWS.t<12*3600e3))return;
  const cli=claudeClient();if(!cli)return;NEWS.busy=true;
  const ask=`Сегодня ${mskDay(0)} по Москве. Найди в интернете 5–7 свежих новостей городской жизни Казани за последние 2–3 дня: погода, транспорт и дороги (ремонт, перекрытия, новые маршруты), праздники и культура (концерты, выставки, ярмарки, ёлки), спорт («Рубин», «Ак Барс», УНИКС и другие), открытия парков, кафе и мест.
Не бери: политику, выборы, власть и чиновников, войну и армию, преступления и происшествия с пострадавшими, религию, слухи.
Каждую новость — одной короткой строкой, как сказал бы житель соседу («На Баумана поставили ёлку», «"Рубин" в субботу играет дома»), без имён частных людей и без ссылок в тексте. Только то, что есть на найденных страницах. Ответ — только строки, каждая с новой строки и с «- » в начале; если свежего нет — одна строка «- Новостей нет».`;
  try{const msgs=[{role:'user',content:ask}];let r=null,acc=[];
    for(let i=0;i<3;i++){r=await cli.messages.create({model:LLM.model,max_tokens:4000,output_config:{effort:'medium'},tools:[{type:'web_search_20250305',name:'web_search',max_uses:6}],messages:msgs});
      acc=acc.concat(r.content||[]);if(r.stop_reason!=='pause_turn')break;msgs.splice(1,1,{role:'assistant',content:acc});}   // поиск прервался на середине — продолжаем тот же ответ
    const text=(r.content||[]).filter(b=>b.type==='text').map(b=>b.text).join('');const lines=newsLines(text);
    const src=[];for(const b of acc)if(b.type==='text'&&Array.isArray(b.citations))for(const c of b.citations)if(c&&c.url&&!src.includes(c.url)&&src.length<12)src.push(String(c.url).slice(0,300));
    if(r.stop_reason==='refusal'||!lines.length||/новостей нет/i.test(lines.join(' '))&&lines.length===1){NEWS.err=r.stop_reason==='refusal'?'refused':'empty';}
    else{
      const next={text:lines.map(l=>'- '+l).join('\n'),t:Date.now(),src};
      fs.writeFileSync(NEWS.file+'.tmp',JSON.stringify(next));fs.renameSync(NEWS.file+'.tmp',NEWS.file);
      Object.assign(NEWS,next,{err:null});log('новости для жителей: '+lines.length+' строк');
    }}
  catch(e){NEWS.err=e&&e.status?'api_'+e.status:'error';log('новости для жителей: не вышло',NEWS.err);}
  // Повтор через час. Дата публикации меняется только после успешного обновления.
  finally{NEWS.retryAt=NEWS.err?Date.now()+3600e3:0;NEWS.busy=false;}}
if(legacyNewsEnabled){
  const legacy=()=>{if(!bulletin.news())newsRefresh();};
  setTimeout(legacy,60*1000);setInterval(legacy,30*60*1000);
}
async function completeNpc(request,signal){
  if(npcProvider==='openai'){
    const cap=request.kind==='dialogue'?180:request.kind==='ambient'?280:400;
    return npcOpenAI.run({...request,key:LLM.openaiKey,maxTokens:Math.min(cap,LLM.maxTokens),signal});
  }
  const {system,messages}=request;
  const result=await claudeClient().messages.create({model:LLM.model,max_tokens:LLM.maxTokens,system,messages,output_config:{effort:'low'}},{signal,maxRetries:0});
  return {
    text:(result.content||[]).filter(b=>b.type==='text').map(b=>b.text).join('').trim(),
    refused:result.stop_reason==='refusal',incomplete:result.stop_reason==='max_tokens',
    usage:result.usage,model:LLM.model
  };
}
async function apiLlm(body,ip,res){
  if(!npcProvider)return {err:'no_llm'};
  if(!allow('llm:'+ip,30,60))return {err:'rate_limited'};
  const local=bulletin.answer(body);
  if(local){activityEvent(body,ip,'topic',Signals.topic(body));
    return {text:JSON.stringify({reply:local,action:'none',place:''}),model:'city-brief',usage:{tin:0,tout:0,cached:0}};}
  const news=npcNews().text;
  const request=NpcDialogue.prepare(body,Mod.clean,news);
  if(!request)return {err:'empty'};
  const kind=request.kind,q=llmQuota(idstr(body.id)||ip,ip,kind);
  if(q)return {err:q};
  if(kind==='dialogue')activityEvent(body,ip,'topic',Signals.topic(body));
  const started=Date.now(),controller=new AbortController();
  const closed=()=>controller.abort();
  const timer=setTimeout(()=>controller.abort(new DOMException('Deadline','TimeoutError')),kind==='ambient'?4700:6800);
  res.once('close',closed);
  let result,reason='upstream';
  try{
    result=await completeNpc(request,controller.signal);
    const parsed=NpcDialogue.validated(result,request,Mod.clean);
    reason=parsed.error;
    if(reason)return {err:reason==='refused'?'refused':'upstream_error'};
    // Only the usage of this particular reply is public. Aggregate stats require moderator access.
    return {text:parsed.text,model:result.model,usage:NpcDialogue.usageOf(result.usage)};
  }catch(e){
    const code=Number.isInteger(e?.status)?e.status:undefined;
    reason=controller.signal.aborted?(controller.signal.reason?.name==='TimeoutError'?'timeout':'aborted'):
      code===401||code===403?'auth':code===429?'rate_limit':code?'upstream':'network';
    if(reason==='auth'&&!LLM.badKeyLogged){
      LLM.badKeyLogged=true;
      log('ИИ: провайдер '+npcProvider+' не принял ключ ('+code+') — проверьте настройки');
    }
    return {err:reason==='rate_limit'?'rate_limited':reason==='timeout'?'timeout':'upstream_error',code};
  }finally{
    clearTimeout(timer);res.removeListener('close',closed);
    const recorded=npcUsage.record({provider:npcProvider,model:result?.model||activeNpcModel(),kind,
      ok:!reason,reason,ms:Date.now()-started,...NpcDialogue.usageOf(result?.usage)});
    if(!recorded&&!LLM.storageWarning)log('ИИ: статистику пока не удалось записать на диск');
    LLM.storageWarning=!recorded;
  }
}

// ---------- /setup — токен бота, id админа и ключи провайдеров ----------
// После первой настройки сохранение требует ключ модератора. Новый токен бота проверяется через getMe.
const SETUP_BOT=(ENV.SETUP_BOT||'zhivaya_kazan_bot').toLowerCase().replace(/^@/,'');
// вставленное из Телеги/заметок: пробелы, переносы, невидимые символы, кавычки, «длинные» тире и двоеточия, похожие кириллические буквы, приставка bot
const LOOK={'А':'A','В':'B','Е':'E','К':'K','М':'M','Н':'H','О':'O','Р':'P','С':'C','Т':'T','Х':'X','а':'a','е':'e','о':'o','р':'p','с':'c','у':'y','х':'x'};
function cleanKey(v){return String(v||'').normalize('NFKC').replace(/[\s\u00A0\u200B-\u200F\u2060\uFEFF]+/g,'').replace(/^["'`«»“”„]+|["'`«»“”„]+$/g,'').replace(/[\u2010-\u2015\u2212]/g,'-').replace(/[\uFF1A\uFE55]/g,':').replace(/[А-яЁё]/g,c=>LOOK[c]||c);}
function modKeyOk(got){const key=String(ENV.MOD_TOKEN||'');got=cleanKey(got);return key.length>=16&&safeEq(got,key);}
async function setupSave(body,ip){if(!allow('setup:'+ip,10,600))return {err:'rate_limited'};const onlyOpenAI=body.openai&&!body.token&&!body.admin&&!body.llm&&!body.merchant&&!body.platega;if(TG_TOKEN&&!modKeyOk(body.mod)&&!onlyOpenAI)return {err:'already'};
  let token=cleanKey(body.token).replace(/^(?:https?:\/\/api\.telegram\.org\/)?bot(?=\d)/i,''),admin=cleanKey(body.admin),llm=cleanKey(body.llm);
  const openai=typeof body.openai==='string'?body.openai.trim():'';
  if(openai&&OPENAI_ENV_SET)return {err:'openai_env'};
  if(openai&&!/^sk-(?!ant-)[A-Za-z0-9_-]{20,300}$/.test(openai))return {err:'openai_format'};
  const again=!!TG_TOKEN,newToken=!!token;
  if(!newToken&&again)token=TG_TOKEN;
  if(!token)return {err:'token_empty'};if(/^sk-ant/i.test(token))return {err:'token_is_llm'};if(/^[a-f0-9]{40,64}$/i.test(token))return {err:'token_is_mod'};if(!/^\d{5,12}:/.test(token)||token.length>120)return {err:'token_format'};   // точнее проверит сама Телега
  if(admin&&!/^\d{3,15}$/.test(admin))return {err:'admin_format'};if(llm.length>300)return {err:'llm_format'};
  if(newToken){
    const [tid,...rest]=token.split(':');
    let me=null;try{me=await fetch(`https://api.telegram.org/bot${tid}:${encodeURIComponent(rest.join(':'))}/getMe`,{signal:AbortSignal.timeout(10000)}).then(r=>r.json());}catch(e){return {err:'tg_unreachable'};}
    if(!me||!me.ok)return {err:'token_wrong'};
    const uname=String(me.result&&me.result.username||'').toLowerCase();if(uname!==SETUP_BOT)return {err:'other_bot',bot:uname};
  }
  const merchant=cleanKey(body.merchant),psec=String(body.platega||'').trim();
  if((merchant&&!psec)||(!merchant&&psec))return {err:'platega_pair'};
  if(merchant&&!/^[0-9a-f-]{16,40}$/i.test(merchant))return {err:'platega_id'};
  if(psec&&!/^[\x21-\x7e]{8,300}$/.test(psec))return {err:'platega_secret'};
  if(merchant){
    if(PLATEGA_ENV_SET)return {err:'platega_env'};
    const check=await PlategaLib.verifyMerchant(merchant,psec);
    if(check!=='ok')return {err:check==='auth'?'platega_auth':'platega_unavailable'};
  }
  if(openai){
    try{
      const probe=await OpenAiNpc.client({preferred:ENV.OPENAI_NPC_MODEL}).run({key:openai,system:'Reply with the single word OK.',messages:[{role:'user',content:'Connection test'}],maxTokens:12});
      if(!probe.text||probe.refused||probe.incomplete)return {err:'openai_unavailable'};
    }catch(e){
      if(e.status===401||e.status===403)return {err:'openai_auth'};
      if(e.status===429)return {err:'openai_quota'};
      return {err:'openai_unavailable'};
    }
  }
  let sec={};try{sec=JSON.parse(fs.readFileSync(SECRETS,'utf8'));}catch(e){if(e.code!=='ENOENT')return {err:'settings_read'};}
  if(!sec||typeof sec!=='object'||Array.isArray(sec))return {err:'settings_read'};
  sec.TG_BOT_TOKEN=token;if(admin)sec.ADMIN_TG_ID=admin;if(llm)sec.LLM_API_KEY=llm;
  if(openai)sec.OPENAI_API_KEY=openai;
  if(merchant){sec.PLATEGA_MERCHANT_ID=merchant;sec.PLATEGA_SECRET=psec;}
  fs.writeFileSync(SECRETS+'.tmp',JSON.stringify(sec),{mode:0o600});fs.renameSync(SECRETS+'.tmp',SECRETS);
  log('настройка: бот @'+SETUP_BOT+(admin?', админ задан':'')+(llm?', ключ Claude задан':'')+(openai?', OpenAI проверен':'')+(merchant?', Platega задан':''));
  setTimeout(()=>process.exit(0),1500);   // systemd запустит заново уже с ключами
  return {ok:1,bot:SETUP_BOT,openai:!!openai,platega:!!merchant,mod:again?'':ENV.MOD_TOKEN||''};}
const SETUP_HTML=`<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Настройка · Живая Казань</title>
<style>body{margin:0;background:#10161A;color:#E8EEF0;font:16px/1.45 system-ui,sans-serif}main{max-width:560px;margin:0 auto;padding:20px}h1{font-size:22px}label{display:block;margin:16px 0 6px;font-weight:600}small{color:#8FA3AE;display:block;margin-top:4px}input{width:100%;box-sizing:border-box;background:#18222A;color:#E8EEF0;border:1px solid #2A3842;border-radius:10px;padding:12px;font:inherit}button{margin-top:20px;width:100%;padding:14px;border:0;border-radius:10px;background:#2F9E6B;color:#fff;font:600 17px system-ui;cursor:pointer}#st{margin-top:16px;white-space:pre-wrap}.ok{color:#7ee2a8}.bad{color:#ff9aa5}</style></head><body><main>
<h1>Настройка сервера «Живой Казани»</h1><p>Заполните поля, которые хотите обновить. После проверки сервер перезапустится.</p>
<div id="mw" hidden><label for="m">Ключ модератора</label><input id="m" type="password" autocomplete="off"><small>Сервер уже настроен. Чтобы сменить ключи (например, после нового токена у @BotFather), нужен ключ модератора — его показали при первой настройке.</small></div>
<label for="t">Токен бота от @BotFather</label><input id="t" autocomplete="off" placeholder="1234567890:AAH…"><small>@BotFather → /mybots → @zhivaya_kazan_bot → API Token → нажать на строку, чтобы скопировать. Если сервер уже настроен и токен не меняется — можно оставить пустым.</small>
<label for="a">Ваш id в Телеге (число)</label><input id="a" inputmode="numeric" placeholder="123456789"><small>Напишите боту @userinfobot — он ответит числом. Сюда будут приходить сводка по утрам и тревоги.</small>
<label for="o">Ключ OpenAI для диалогов жителей</label><input id="o" type="password" maxlength="303" autocomplete="off" placeholder="sk-proj-…"><small>Ключ из проекта OpenAI. Сервер сделает один короткий запрос для проверки. Пусто — оставить как есть.</small>
<label for="l">Ключ Claude (по желанию)</label><input id="l" type="password" autocomplete="off" placeholder="sk-ant-…"><small>Claude собирает городские новости и отвечает за жителей, пока ключ OpenAI не задан.</small>
<label for="pm">Platega: MerchantId</label><input id="pm" autocomplete="off" placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"><small>Из кабинета Platega. Пусто — не менять. В кабинете укажите callback: https://kazan.lifegorod.com/api.php?a=platega</small>
<label for="ps">Platega: секрет API</label><input id="ps" type="password" autocomplete="off" placeholder="секрет"><small>Заполните оба поля. Перед сохранением сервер проверит доступ без списания денег.</small>
<button id="go">Сохранить</button><div id="st"></div></main><script>
const E={openai_format:'Вставьте ключ из проекта OpenAI',openai_env:'Ключ OpenAI задан на сервере. Обновите OPENAI_API_KEY в настройках службы.',openai_auth:'OpenAI не принял ключ. Проверьте ключ и разрешения проекта.',openai_quota:'OpenAI отклонил запрос из-за лимита. Проверьте баланс и лимиты проекта.',openai_unavailable:'Сервис OpenAI не ответил. Проверьте доступ проекта к модели и повторите.',token_empty:'Вставьте токен бота от @BotFather',token_is_llm:'В поле токена бота вставлен ключ Claude (sk-ant-…). Его — в поле «Ключ Claude для жителей», а токен бота — от @BotFather (или оставьте пустым, если не меняли)',token_is_mod:'В поле токена бота вставлен ключ модератора. Его — в верхнее поле «Ключ модератора»',token_format:'Это не похоже на токен бота: в начале должны быть цифры и двоеточие, вида 1234567890:AAH…',token_wrong:'Телега не приняла этот токен — скопируйте его заново у @BotFather',other_bot:'Это токен другого бота',admin_format:'id — только цифры',tg_unreachable:'Сервер не достучался до Телеги, попробуйте ещё раз через минуту',already:'Уже настроено — нужен верный ключ модератора',rate_limited:'Слишком много попыток, подождите 10 минут',platega_pair:'Для Platega нужны и MerchantId, и секрет',platega_id:'MerchantId должен быть как в кабинете Platega',platega_secret:'Проверьте длину секрета Platega и отсутствие пробелов.',platega_auth:'Platega отклонила данные. Проверьте MerchantId и секрет API. Настройки не изменены.',platega_unavailable:'Не удалось проверить доступ к Platega. Повторите позже. Настройки не изменены.',platega_env:'Platega настроена через переменные службы. Обновите их на сервере.',settings_read:'Не удалось прочитать текущие настройки. Изменения не сохранены.'};
const openaiField=document.getElementById('o');
if(location.hash==='#change'||window.__configured)mw.hidden=false;
go.onclick=async()=>{st.className='';st.textContent='Проверяю…';go.disabled=true;let j;try{j=await fetch('/api.php?a=setup',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:t.value,admin:a.value,llm:l.value,openai:openaiField.value,mod:m.value,merchant:pm.value,platega:ps.value})}).then(r=>r.json());}catch(e){j={err:'net'};}
 go.disabled=false;if(!j.ok){st.className='bad';st.textContent=(E[j.err]||('Ошибка: '+j.err))+(j.bot?' (@'+j.bot+')':'');return;}t.value='';l.value='';openaiField.value='';m.value='';ps.value='';
 st.className='ok';st.textContent='Готово! Бот @'+j.bot+' подключён.'+(j.platega?' Platega подтвердила доступ.':'')+(j.openai?' Сервис OpenAI ответил на проверочный запрос.':'')+'\\n\\nСервер перезапускается. Откройте игру через несколько секунд.'+(j.mod?'\\n\\nКлюч модератора для страницы /mod.html (сохраните): '+j.mod:'');};
</script></body></html>`;

// ---------- HTTP ----------
const MIME={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.ico':'image/x-icon','.webp':'image/webp','.txt':'text/plain; charset=utf-8','.woff2':'font/woff2','.mp4':'video/mp4','.vtt':'text/vtt; charset=utf-8'};
function send(res,code,obj){const b=JSON.stringify(obj);res.writeHead(code,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(b);}
function readBody(req,max){return new Promise((ok,bad)=>{let n=0;const ch=[];req.on('data',c=>{n+=c.length;if(n>max){bad(new Error('too_big'));req.destroy();}else ch.push(c);});req.on('end',()=>{try{const v=ch.length?JSON.parse(Buffer.concat(ch).toString('utf8')):{};ok(v&&typeof v==='object'&&!Array.isArray(v)?v:{});}catch(e){ok({});}});req.on('error',bad);});}
function ipOf(req){const peer=String(req.socket&&req.socket.remoteAddress||'x');const xf=req.headers['x-forwarded-for'];
  // X-Forwarded-For верим только от Caddy с этой же машины и берём последний адрес — его дописал сам Caddy; первый мог подставить кто угодно
  if(xf&&/^(127\.|::1$|::ffff:127\.)/.test(peer)){const l=String(xf).split(',');return l[l.length-1].trim()||peer;}return peer;}
const stats={bytesOut:0,msgsOut:0,tickMs:0,since:now()};
// нагрузка машины для /health: средняя загрузка процессора (1, 5, 15 мин), память (доступно — с учётом кэша), диск под базой, сама игра
function sysStats(){const o={load:os.loadavg().map(v=>+v.toFixed(2)),cpus:os.cpus().length};
  try{const mi=fs.readFileSync('/proc/meminfo','utf8');const g=k=>{const m=mi.match(new RegExp('^'+k+':\\s+(\\d+)','m'));return m?Math.round(+m[1]/1024):null;};
    o.memMB={total:g('MemTotal'),avail:g('MemAvailable'),swap:g('SwapTotal'),swapFree:g('SwapFree')};}
  catch(e){o.memMB={total:Math.round(os.totalmem()/1048576),avail:Math.round(os.freemem()/1048576)};}
  const mu=process.memoryUsage(),cu=process.cpuUsage();o.gameMB={rss:Math.round(mu.rss/1048576),heap:Math.round(mu.heapUsed/1048576)};
  o.gameCpuPct=+((cu.user+cu.system)/1e6/Math.max(1,process.uptime())*100).toFixed(1);   // в среднем с запуска, от одного ядра
  try{const st=fs.statfsSync(DATA);o.diskMB={free:Math.round(st.bavail*st.bsize/1048576),total:Math.round(st.blocks*st.bsize/1048576)};}catch(e){}
  return o;}
const server=http.createServer((req,res)=>{handleReq(req,res).catch(e=>{log('ошибка запроса',req.method,String(req.url).slice(0,80),e&&e.stack||e);
  try{if(!res.headersSent){res.writeHead(500,{'Content-Type':'application/json; charset=utf-8'});res.end('{"err":"server"}');}else res.destroy();}catch(_){}});});
async function handleReq(req,res){
  const u=new URL(req.url,'http://x');const ip=ipOf(req);
  // В уже открытых вкладках ещё работает старый ping. Повторно визит не считаем:
  // он уже записан в visit() при установке соединения или HTTP-синхронизации.
  if(u.pathname==='/api/city-visits'&&req.method==='POST'){
    req.resume();res.writeHead(204,{'Cache-Control':'no-store'});return res.end();
  }
  if(u.pathname==='/api.php'||u.pathname==='/api'){
    let body={};if(req.method==='POST'){try{body=await readBody(req,600000);}catch(e){return send(res,413,{err:'too_big'});}}
    const a=u.searchParams.get('a')||body.a||'';
    if(a==='ping')return send(res,200,{ok:1,llm:!!npcProvider,llmProvider:npcProvider,ws:true,acct:true,wallet:true,territories:true,yardStory:1,yardReunion:1,courtGame:1,roles:1,taxi:1,socialTables:1,contacts:1,peerPhotos:1,tg:!!TG_TOKEN,pay:platega.on(),online:players.size,now:Date.now()});
  if(a==='pulse'){
    const spots=new Map();
    for(const p of players.values()){
      // Только агрегаты: не публикуем ключи комнат и позиции отдельных игроков.
      const nm=p.room?'В заведениях':'На улицах';
      const cur=spots.get(nm)||{name:nm,count:0};
      cur.count++;spots.set(nm,cur);
    }
    const hotspots=[...spots.values()].sort((x,y)=>y.count-x.count).slice(0,4);
    const evCount=typeof sev!=='undefined'&&sev&&typeof sev.snapshot==='function'?(sev.snapshot()||[]).length:0;
    const todayCount=(seen&&seen.d===mskDay())?seen.set.size:0;
    return send(res,200,{ok:1,online:players.size,hotspots,events:evCount,today:todayCount});
  }
    if(a==='peer_photo')return req.method==='POST'?send(res,200,apiPeerPhoto(body)):send(res,405,{err:'method'});
    if(a==='mapstatus')return send(res,200,mapStatus());
    if(a==='court')return send(res,req.method==='POST'?200:405,req.method==='POST'?apiCourt(body,ip):{err:'method'});
    if(a==='courtyard'){const [status,result]=courtyard.handle(req,body,ip);return send(res,status,result);}
    if(a==='territory')return send(res,req.method==='POST'?200:405,req.method==='POST'?apiTerritory(body,ip):{err:'method'});
    if(a==='bench'){if(body.list)return send(res,200,{ok:1,notes:benches.list(body.list)});const who=accByToken(body.token);if(!who)return send(res,200,{err:'auth'});return send(res,200,benches.put(who.k,who.name,body.id,body.text));}
    if(a==='city')return send(res,200,Object.assign({},realworld.snapshot(),{sev:sev.snapshot(),bulletin:bulletin.snapshot()}));
    if(a==='ferz'){if(!allow('ferz:'+ip,40,60))return send(res,200,{err:'rate'});return send(res,200,ferzAi.snapshot());}
    if(a==='ratings')return send(res,200,{ok:1,coffeeWeek:roles.top(),taxiWeek:taxi.top(),fame:fameBoard()});   // «Бариста недели», «Таксист недели» и известность тех, кто сейчас в городе
    if(a==='sync')return send(res,200,apiSync(body,ip));
    if(a==='report')return send(res,200,modReport(body,ip));
    if(a==='mod')return send(res,200,modAdmin(req,body));
    if(a==='setup')return send(res,200,await setupSave(body,ip));
    if(a==='llm'){const answer=await apiLlm(body,ip,res);if(!res.destroyed)send(res,200,answer);return;}
    if(a==='login')return send(res,200,login(body.name,body.pin,ip,body.ref));
    if(a==='save')return send(res,200,saveFor(body.token,body.state,body.profile,body.city,body.base,body.wallet));
    if(a==='load'){const acc=accByToken(body.token);if(!acc)return send(res,200,{err:'auth'});const inv=acc.invites||[];if(inv.length)store.setInvites(acc.k,[]);return send(res,200,accOut(acc,{invites:inv,bonus:takeRefNotes(acc.k)}));}
    if(a==='tgwebhook'){const pair=await tgWebhook(req,body);return send(res,pair[0],pair[1]);}
    if(a==='reset')return send(res,200,resetFor(body.token));
    if(a==='tglogin')return send(res,200,tgLogin(body.initData,ip,body.ref));
    if(a==='tglink')return send(res,200,tgLink(body.token,body.name,body.pin,ip));
    if(a==='tgweb')return send(res,200,tgWebStart(req,ip));
    if(a==='boot')return send(res,200,bootReport(body,ip));
    if(a==='story')return send(res,200,storyReport(body,ip));
    if(a==='tgwebpoll')return send(res,200,tgWebPoll(body.poll,ip,body.ref));
    if(a==='statues')return send(res,200,await statueFor(req,body,ip));
    if(a==='guards')return send(res,200,await guardFor(body,ip));
    if(a==='pay')return send(res,200,await payFor(req,body));
if(a==='setgpt'){const openai=String(body.openai||'').trim();if(!/^sk-(?!ant-)[A-Za-z0-9_-]{20,300}$/.test(openai))return send(res,400,{err:'format'});try{const probe=await OpenAiNpc.client({preferred:ENV.OPENAI_NPC_MODEL}).run({key:openai,system:'Reply OK',messages:[{role:'user',content:'test'}],maxTokens:8});if(!probe||!probe.text)return send(res,400,{err:'bad_key'});const sec=JSON.parse(fs.readFileSync(SECRETS,'utf8')||'{}');sec.OPENAI_API_KEY=openai;fs.writeFileSync(SECRETS,JSON.stringify(sec,null,2));setTimeout(()=>process.exit(0),500);return send(res,200,{ok:1});}catch(e){return send(res,400,{err:'check_failed'});}}
if(a==='platega'){const statueId=statues.forCallback(body);if(statueId){const code=await statues.callback(req.headers,body,statueId);return send(res,code,{ok:code===200});}const guardId=guards.forCallback(body);if(guardId){const code=await guards.callback(req.headers,body,guardId);return send(res,code,{ok:code===200});}const r=await platega.callback(req.headers,body);if(r.k){takeTops(r.k,r.moves);grantPaid(r.k);}return send(res,r.code||200,r.err&&r.code!==200?{err:r.err}:{ok:1});}
    return send(res,404,{err:'unknown_action'});}
  if(u.pathname==='/gpt'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});return res.end(`<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Ключ GPT</title>
<style>body{margin:0;background:#10161A;color:#E8EEF0;font:16px/1.45 system-ui}main{max-width:480px;margin:40px auto;padding:20px}input,button{width:100%;box-sizing:border-box;padding:12px;border-radius:10px;font:inherit}input{background:#18222A;color:#E8EEF0;border:1px solid #2A3842}button{margin-top:12px;background:#2F9E6B;color:#fff;border:0;font-weight:600;cursor:pointer}#st{margin-top:12px}</style></head><body><main>
<h1>Ключ OpenAI</h1><p>Вставь ключ (sk-…). Остальное не нужно.</p>
<input id="k" type="password" placeholder="sk-proj-…" autocomplete="off">
<button id="go">Сохранить</button><div id="st"></div>
<script>document.getElementById('go').onclick=async()=>{const k=document.getElementById('k').value.trim();const st=document.getElementById('st');if(!k.startsWith('sk-')){st.textContent='Ключ должен начинаться с sk-';return;}st.textContent='Проверяю…';try{const r=await fetch('api.php?a=setgpt',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({openai:k})});const j=await r.json();st.textContent=j.ok?'Готово. Жители будут отвечать через GPT.':(j.err||'Ошибка');}catch(e){st.textContent='Нет связи';}};</script></main></body></html>`);}
if(u.pathname==='/setup'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Robots-Tag':'noindex'});return res.end(TG_TOKEN?SETUP_HTML.replace('<script>','<script>window.__configured=true;'):SETUP_HTML);}
  if(u.pathname==='/health'){const dt=Math.max(1,now()-stats.since);return send(res,200,{ok:1,online:players.size,accounts:store.count(),store:store.kind,outKBs:Math.round(stats.bytesOut/dt/1024),msgsPerS:Math.round(stats.msgsOut/dt),tickMs:+stats.tickMs.toFixed(2),peakOnline:stats.peak||0,llmToday:npcUsage.today().n,uptime:Math.round(process.uptime()),payVerified,sys:sysStats(),city:(()=>{const st=realworld.status();return {weather:st.weatherAt,alertSource:st.alertSourceOk,alertErrors:st.alertErrors,alerts:realworld.snapshot().alerts.length,incidents:sev.count()};})(),roles:{baristas:roles.onDuty(),orders:roles.count(),rides:taxi.count()}});}
  let rel;try{rel=decodeURIComponent(u.pathname);}catch(e){return send(res,400,{err:'bad_path'});}if(rel.endsWith('/'))rel+='index.html';if(rel==='/privacy'||rel==='/rules')rel='/privacy.html';if(rel==='/terms')rel='/terms.html';if(rel==='/prices')rel='/prices.html';if(rel==='/pay')rel='/pay.html';
  if(rel==='/favicon.ico')rel='/img/favicon.ico';
  // карта всей Казани кусками собирается на сервере (tools/citymap.sh) в MAP_DIR и отдаётся по /map/…
  let root=ROOT;if(rel.startsWith('/map/')&&mapDir()){root=MAP_DIR;rel=rel.slice(4);}
  const file=path.join(root,path.normalize(rel).replace(/^([/\\])+/,''));
  if(!file.startsWith(root+path.sep))return send(res,403,{err:'forbidden'});
  const ext=path.extname(file).toLowerCase();if(ext==='.php'||file.includes(path.sep+'data'+path.sep))return send(res,404,{err:'not_found'});
  fs.stat(file,(err,st)=>{if(err||!st.isFile()){res.writeHead(404,{'Content-Type':'text/plain; charset=utf-8'});return res.end('Не найдено');}
    // страница и base.json — каждый раз «не изменилось?» (тогда 304, без тела); с ?v= (скрипты сборки, кварталы карты) — навсегда
    const cache=ext==='.html'||root===MAP_DIR&&/base\.json$/.test(file)?'no-cache':(u.searchParams.has('v')||root===MAP_DIR?'public, max-age=31536000, immutable':(ext==='.json'?'public, max-age=3600':'public, max-age=300'));
    const core=st.size.toString(36)+'-'+Math.floor(st.mtimeMs).toString(36);
    const zip=STATIC_ZIP.test(ext)&&st.size>1024&&/\bgzip\b/.test(req.headers['accept-encoding']||'');
    const h={'Content-Type':MIME[ext]||'application/octet-stream','Cache-Control':cache,'ETag':'W/"'+core+'"','Last-Modified':st.mtime.toUTCString(),'Vary':'Accept-Encoding','X-Content-Type-Options':'nosniff'};
    // У MP4 одно представление без gzip. Для If-Range нужен сильный ETag.
    if(ext==='.mp4'){h['Accept-Ranges']='bytes';h.ETag='"'+core+'"';}
    // ETag сравниваем по сути (размер и время файла): Caddy при своём сжатии дописывает к нему суффикс
    const inm=req.headers['if-none-match'],ims=Date.parse(req.headers['if-modified-since']||'');
    if(inm?inm.includes(core):ims>=Math.floor(st.mtimeMs/1000)*1000){res.writeHead(304,h);return res.end();}
    if(ext==='.mp4'&&req.method==='GET'&&req.headers.range){
      const validator=req.headers['if-range'];
      const range=(!validator||validator===h.ETag||validator===h['Last-Modified'])&&videoRange(req.headers.range,st.size);
      if(range){
        const {start,end}=range;
        if(start>end){
          h['Content-Range']='bytes */'+st.size;h['Content-Length']=0;
          res.writeHead(416,h);return res.end();
        }
        h['Content-Range']='bytes '+start+'-'+end+'/'+st.size;h['Content-Length']=end-start+1;
        res.writeHead(206,h);return pipeFile(file,res,range);
      }
    }
    const plain=()=>{h['Content-Length']=st.size;res.writeHead(200,h);if(req.method==='HEAD')return res.end();pipeFile(file,res);};
    if(!zip)return plain();
    // сжатое заранее: file.gz рядом, делается один раз в фоне — дальше сервер и Caddy не жмут файл на каждый запрос
    const gzf=file+'.gz';fs.stat(gzf,(e2,gs)=>{if(e2||gs.mtimeMs<st.mtimeMs){gzLater(file,gzf);return plain();}
      h['Content-Encoding']='gzip';h['Content-Length']=gs.size;h['ETag']='W/"'+core+'-gz"';res.writeHead(200,h);if(req.method==='HEAD')return res.end();pipeFile(gzf,res);});});}
// Safari сначала запрашивает bytes=0-1. Незнакомые единицы и несколько диапазонов игнорируем (200).
function videoRange(header,size){
  const m=/^bytes=(\d*)-(\d*)$/i.exec(header);
  if(!m||(!m[1]&&!m[2]))return null;
  const start=m[1]?Number(m[1]):Math.max(0,size-Number(m[2]));
  const end=m[1]&&m[2]?Math.min(size-1,Number(m[2])):size-1;
  return {start,end};
}
// файл в ответ: ошибка чтения или оборванная загрузка — закрыть и файл, и ответ (иначе дескриптор и память висят)
function pipeFile(f,res,range){const s=fs.createReadStream(f,range);s.on('error',()=>res.destroy());res.on('close',()=>s.destroy());s.pipe(res);}
const STATIC_ZIP=/^\.(json|js|html|css|svg|txt)$/;const GZ_BUSY=new Set(),GZ_FAIL=new Map();
function gzLater(file,gzf){if(GZ_BUSY.has(file)||GZ_BUSY.size>=2||(GZ_FAIL.get(file)||0)>Date.now()-3600e3)return;GZ_BUSY.add(file);const tmp=gzf+'.'+process.pid+'.tmp';
  const done=e=>{GZ_BUSY.delete(file);if(e){GZ_FAIL.set(file,Date.now());fs.unlink(tmp,()=>{});}else fs.rename(tmp,gzf,e3=>{if(e3){GZ_FAIL.set(file,Date.now());fs.unlink(tmp,()=>{});}});};
  const out=fs.createWriteStream(tmp);out.on('error',done);out.on('finish',()=>done());fs.createReadStream(file).on('error',done).pipe(require('zlib').createGzip({level:9})).on('error',done).pipe(out);}

// ---------- WebSocket ----------
const wss=new WebSocketServer({server,path:'/ws',maxPayload:16*1024,perMessageDeflate:false});
function wsSend(p,obj){const ws=p.ws;if(!ws||ws.readyState!==1||ws.bufferedAmount>256*1024)return;const s=JSON.stringify(obj);stats.bytesOut+=s.length;stats.msgsOut++;ws.send(s);}
// тревога МЧС, отбой или новая погода — сразу всем, кто в игре (остальные узнают при опросе a=city раз в 2 минуты)
let rwAlertKey='',rwDownTold=false;
realworld.onChange=snap=>{for(const p of players.values())wsSend(p,Object.assign({t:'city'},snap));
  // админу в Телегу: в игре включилась или снялась тревога — чтобы проверить и при ошибке снять в /mod.html
  const key=snap.alerts.map(a=>a.kind+':'+a.at).join('|');if(key!==rwAlertKey){const was=rwAlertKey;rwAlertKey=key;
    if(key)sendAdmin('⚠️ В игре плашка тревоги: '+snap.alerts.map(a=>a.title+' — «'+a.text+'» ('+a.src+')').join('; ')+'. Если ошибка — /mod.html, «Снять тревогу».');
    else if(was)sendAdmin('✅ Плашка тревоги в игре снята'+(snap.ended.length?': отбой от МЧС.':' (отбоя в канале не было — истекло время или снял модератор).'));}};
// источник тревог молчит полчаса — сказать админу один раз (могла поменяться вёрстка канала)
setInterval(()=>{const st=realworld.status();if(st.alertErrors>=20&&!rwDownTold){rwDownTold=true;sendAdmin('⚠️ Источник тревог МЧС (канал ГУ МЧС по РТ) не отвечает или не разбирается уже ~30 минут. Тревоги в игре сейчас не придут сами; включить вручную — /mod.html.');}
  if(st.alertErrors===0)rwDownTold=false;},5*60e3).unref();
wss.on('connection',(ws,req)=>{const ip=ipOf(req);let me=null;ws.isAlive=true;ws.on('pong',()=>{ws.isAlive=true;});
  if(!allow('wsconn:'+ip,ENV.WS_CONN_PER_MIN?+ENV.WS_CONN_PER_MIN:20,60)){ws.close(1008,'rate');return;}
  ws.on('message',raw=>{let d;try{d=JSON.parse(raw);}catch(e){return;}if(!d||typeof d!=='object')return;
    if(d.t==='hello'){const priv=idstr(d.id);if(priv.length<8)return ws.close(1008,'bad_id');const id=pubOf(priv);
      if(me&&me.id!==id)return ws.close(1008,'one_player');   // одно соединение — один игрок (иначе плодились «призраки», которых никто не убирал)
      me=addPlayer(id,ws);me.priv=priv;me.ip=ip;me.view.clear();bindAcc(me,d.tok);contactSignIn(me);setPresence(me,d.p);visit(priv,d.src,ip);notePeak();
      audience.auth(me);activityPulse(me,d.analytics);
      wsSend(me,{t:'statues',...statues.snapshot()});
      me.guardShown=!!(me.acc&&guards.active(me.acc.k));
      guardTell(me,Object.assign({k:'mine'},guards.view(me.acc&&me.acc.k)));
      {const sl=sev.snapshot();if(sl.length)wsSend(me,{t:'sev',list:sl});}
      wsSend(me,{t:'hist',msgs:msgs.filter(m=>readable(m,me)&&(m.to===id||m.from===id||(m.to===null&&(players.size<=1000||Math.hypot(me.x-m.x,me.y-m.y)<1500)))).slice(-30).map(m=>({i:m.i,from:m.from,n:m.n,to:m.to,t:m.t})),seq,you:me.sid,pid:id});return;}
    if(!me||me.ws!==ws)return;
    if(d.t==='contact'){contactRequest(me,d);return;}
    if(d.t==='guard'){guardIncoming(me,d);return;}
    if(d.t==='p'){setPresence(me,d);if(d.analytics)activityPulse(me,d.analytics);return;}
    if(d.t==='m'){setPresence(me,d.m);return;}         // имя, одежда, фраза, аватар — только когда изменились
    if(d.t==='social'){
      // Обновление списка не должно расходовать лимит ответов или чата.
      const list=d.k==='list',duet=d.k==='duet';
      const bucket=list?'social-list:':duet?'social-duet:':'social:';
      if(modBlocked(me))return;
      if(!allow(bucket+me.id,list?30:12,10)){
        if(duet)wsSend(me,{t:'social',k:'error',e:'duetBusy'});
        return;
      }
      if(!guardSocial(me,d)){
        socialTables.request({id:me.id,account:me.acc?.k,room:me.room,name:me.meta.n,x:me.x,y:me.y},d);
      }
      return;
    }
    if(d.t==='msg'){
      const to=d.to?idstr(d.to):'';
      const target=to&&players.get(to);
      const deliver=()=>{const e=postMsg(me,d.to,d.text);if(e)wsSend(me,{t:'err',e});};
      if(target&&guards.screen(guardWho(target),guardWho(me))!=='open')guardGate(me,target,'dm',deliver);
      else deliver();
      return;
    }
    // такси между игроками (server/node/taxi.js): предложить, куда, цена, сесть, высадить, выйти
    if(d.t==='taxi'){if(modBlocked(me)||!allow('taxi:'+me.id,30,10))return;const pl=taxiPl(me),id=typeof d.id==='string'?d.id.slice(0,64):'';
      const other=side=>{const r=taxi.peek(id);return r?taxiPl(players.get(r[side])):null;};
      if(d.k==='offer'){if(contacts.denied(Contacts.identity(me),contactIdentity(d.to)))return contactsNotice(me,'unavailable');const raw=players.get(String(d.to||''));const go=()=>{const to=taxiPl(raw);taxiSend(taxi.offer(pl,to&&to.hid?null:to));};if(raw&&guards.screen(guardWho(raw),guardWho(me))!=='open')return guardGate(me,raw,'taxi',go);return go();}
      else if(d.k==='dest'){const q=d.to&&typeof d.to==='object'?d.to:null;let nm=q?clean(String(q.name||''),60):'';if(Mod.bad(nm))nm='';taxiSend(taxi.dest(pl,id,q?{x:+q.x,y:+q.y,name:nm}:null));}
      else if(d.k==='price')taxiSend(taxi.price(pl,id,Number.isInteger(d.price)?d.price:-1));
      else if(d.k==='board')taxiSend(taxi.board(pl,other('d'),id,!!d.yes));
      else if(d.k==='drop')taxiSend(taxi.finish('driver',pl,other('p'),id));
      else if(d.k==='leave')taxiSend(taxi.finish('passenger',pl,other('d'),id));
      return;}
    // своё ДТП: сервер проверяет, что игрок у места, и раздаёт всем (с одного адреса — не больше SEV_PER_IP, по умолчанию 6, за 10 минут)
    // вошёл в аккаунт или вышел — теперь сервер знает, чьи это деньги
    if(d.t==='auth'){if(!allow('auth:'+ip,20,60))return;const was=me.acc&&me.acc.k;const ok=typeof d.tok==='string'&&bindAcc(me,d.tok);if(!ok)me.acc=null;
      audience.auth(me);
      if((was||null)!==(me.acc?.k||null)){contacts.disconnect(me);contactSignIn(me);wsSend(me,{t:'contact',k:'reset'});me.guardShown=!!(me.acc&&guards.active(me.acc.k));me.metaV++;guardTell(me,Object.assign({k:'mine'},guards.view(me.acc&&me.acc.k)));}
      if(was&&was!==(me.acc&&me.acc.k)){barSend(roles.gone(me.id));taxiSend(taxi.gone(me.id));socialTables.leave(me.id);me.metaV++;}wsSend(me,{t:'auth',ok});return;}
    // бариста: встать за стойку, заказ гостя, цена, оплата (server/node/roles.js)
    if(d.t==='bar'){if(modBlocked(me)||!allow('bar:'+me.id,30,10))return;const pl=rolePl(me),int=v=>Number.isInteger(v)?v:-1,id=typeof d.id==='string'?d.id.slice(0,64):'';
      if(d.k==='duty'){const was=roles.onShift(pl);barSend(roles.duty(pl,!!d.on));if(was!==roles.onShift(pl))me.metaV++;}
      else if(d.k==='order'){if(contacts.denied(Contacts.identity(me),contactIdentity(d.to)))return contactsNotice(me,'unavailable');const raw=players.get(String(d.to||''));const go=()=>barSend(roles.order(pl,rolePl(raw),int(d.item)));if(raw&&guards.screen(guardWho(raw),guardWho(me))!=='open')return guardGate(me,raw,'bar',go);return go();}
      else if(d.k==='price')barSend(roles.price(pl,id,int(d.price)));
      else if(d.k==='pay'){const o=roles.peek(id);barSend(roles.pay(pl,o?rolePl(players.get(o.b)):null,id,!!d.yes));}
      return;}
    if(d.t==='sev'){if(modBlocked(me)||!allow('sev:'+me.ip,+ENV.SEV_PER_IP||6,600))return;const r=sev.report(me,d);if(r.ok)sevBroadcast();return;}});   // слитая тоже: у всех продлится срок
  ws.on('close',()=>{if(me&&me.ws===ws){me.ws=null;delPlayer(me);}});});

// рассылка мира: каждые 200 мс; ближние (до 120 м) — каждый раз, дальние — через раз; только сдвинувшиеся
let tick=0;const cand=[];
setInterval(()=>{const t0=process.hrtime.bigint();tick++;
  for(const p of players.values()){if(!p.ws||p.ws.readyState!==1)continue;
    // в плотной толпе — меньше соседей и вдвое реже (2,5 раза в секунду): иначе площадь на тысячи человек съест процессор
    if(p.dense&&(tick+p.sid)%2)continue;
    const total=nearest(p,VIEW_R,p.dense?VIEW_K_CROWD:VIEW_K,cand);p.dense=!p.room&&total>VIEW_K*3;const shown=new Set();const pos=[],meta=[],gone=[];
    for(const [d,o] of cand){shown.add(o.sid);const v=p.view.get(o.sid);
      if(!v||v.v!==o.metaV)meta.push([o.sid,o.id,visibleMeta(o)]);
      const stamp=venueStamp(o),far=!p.room&&d>NEAR_R;if(!v||Math.abs(v.x-o.x)>0.05||Math.abs(v.y-o.y)>0.05||v.hx!==o.hx||v.hy!==o.hy||v.b!==o.b||v.venue!==stamp){if(!v||!far||tick%2===0){pos.push(positionPacket(o));p.view.set(o.sid,{v:o.metaV,x:o.x,y:o.y,hx:o.hx,hy:o.hy,b:o.b,venue:stamp});continue;}}
      if(!v||v.v!==o.metaV)p.view.set(o.sid,Object.assign(v||{x:NaN,y:NaN,b:-1},{v:o.metaV}));}
    for(const sid of p.view.keys())if(!shown.has(sid)){gone.push(sid);p.view.delete(sid);}
    const msg={t:'w'};let any=false;if(pos.length){msg.p=pos;any=true;}if(meta.length){msg.m=meta;any=true;}if(gone.length){msg.g=gone;any=true;}
    if(tick%10===p.sid%10){msg.n=players.size;any=true;if(!p.room){msg.r=venueNear(p);if(!p.room&&total>VIEW_K)msg.c=crowdCells(p,200);}else if(p.hadCrowd){msg.c=[];}p.hadCrowd=!p.room&&total>VIEW_K;}
    if(any)wsSend(p,msg);}
  stats.tickMs=stats.tickMs*0.9+Number(process.hrtime.bigint()-t0)/1e6*0.1;if(players.size>(stats.peak||0))stats.peak=players.size;},200).unref();
setInterval(socialTables.purge,15000).unref();
setInterval(()=>{guardSweep();for(const p of players.values()){const on=!!(p.acc&&guards.active(p.acc.k));if(!!p.guardShown!==on){p.guardShown=on;p.metaV++;guardTell(p,Object.assign({k:'mine'},guards.view(p.acc&&p.acc.k)));}}},5000).unref();
setInterval(contacts.purge,15000).unref();
setInterval(()=>{for(const ws of wss.clients){if(!ws.isAlive){ws.terminate();continue;}ws.isAlive=false;try{ws.ping();}catch(e){}}},30000).unref();
setInterval(()=>{stats.bytesOut=0;stats.msgsOut=0;stats.since=now();},60000).unref();

// ---------- раз в сутки: копия базы (в 4 утра по Москве, хранится 7 дней) и сводка админу в Телегу (в 9 утра) ----------
const ADMIN_TG=/^\d{3,15}$/.test(ENV.ADMIN_TG_ID||'')?ENV.ADMIN_TG_ID:'';
const BK=path.join(DATA,'backup'),DAILYF=path.join(DATA,'daily.json');const daily={backup:'',summary:''};try{daily.summary=JSON.parse(fs.readFileSync(DAILYF,'utf8')).summary||'';}catch(e){}
try{for(const f of fs.readdirSync(BK))if(/^game-(\d{4}-\d\d-\d\d)\.db$/.test(f))daily.backup=f.slice(5,15)>daily.backup?f.slice(5,15):daily.backup;}catch(e){}
function tgApi(m,p){return fetch(`https://api.telegram.org/bot${TG_TOKEN}/${m}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(p),signal:AbortSignal.timeout(15000)}).then(r=>r.json());}
async function sendAdmin(text){if(!TG_TOKEN||!ADMIN_TG)return;try{await tgApi('sendMessage',{chat_id:ADMIN_TG,text,disable_web_page_preview:true});}catch(e){log('сводка в Телегу:',e.message);}}
async function sendAdminFile(file,caption){if(!TG_TOKEN||!ADMIN_TG)return;
  try{const zlib=require('zlib');const gz=zlib.gzipSync(fs.readFileSync(file));if(gz.length>45e6)return log('копия больше 45 МБ — в Телегу не шлю');
    const fd=new FormData();fd.append('chat_id',ADMIN_TG);fd.append('caption',caption);fd.append('document',new Blob([gz]),path.basename(file)+'.gz');
    const r=await fetch(`https://api.telegram.org/bot${TG_TOKEN}/sendDocument`,{method:'POST',body:fd,signal:AbortSignal.timeout(120000)}).then(r=>r.json());if(!r.ok)log('копия в Телегу:',r.description);}catch(e){log('копия в Телегу:',e.message);}}
function doBackup(){const d=mskDay();fs.mkdirSync(BK,{recursive:true});const file=path.join(BK,'game-'+d+'.db');
  try{if(fs.existsSync(file))fs.unlinkSync(file);store.backup(file);for(const x of ['mod.json','reports.jsonl','wallet.json','territories.json'])if(fs.existsSync(path.join(DATA,x)))fs.copyFileSync(path.join(DATA,x),path.join(BK,x.replace('.',`-${d}.`)));
    const old=fs.readdirSync(BK).filter(f=>{const m=/(\d{4}-\d\d-\d\d)/.exec(f);return m&&m[1]<mskDay(-7);});for(const f of old)fs.unlinkSync(path.join(BK,f));
    daily.backup=d;log('копия базы:',file,Math.round(fs.statSync(file).size/1024)+' КБ');if(ENV.BACKUP_TO_TG==='1')sendAdminFile(file,'Копия базы «Живой Казани» за '+d);}
  catch(e){log('копия базы не вышла:',e.message);sendAdmin('⚠️ Копия базы не сделалась: '+e.message);}}
function summary(){const st=statsOut(9);if(!st.ok)return;const y=st.rows[1],w=st.rows[8];const pc=(a,b)=>b?Math.round(a/b*100)+'%':'—';
  const a=audience.stats(1,-1);
  const report=a.ok&&a.today>=a.since?
    `Активные за день · аккаунтов ${a.accounts}, гостей ${a.guests}\n`+
    `Сеансов ${a.sessions} · в среднем ${a.avgSec} с · играли 3+ мин ${a.engaged}\n`+
    `Знакомств ${a.meetings} · диалогов ${a.conversations} · исключено проверок ${a.excluded}\n\n`:'';
  sendAdmin(`Живая Казань · ${y.d}\n${report}Все подключения, включая тесты\n`+
    `Браузеров за день ${y.dau} (новых ${y.nu})\n`+
    `Вернулись на 2-й день (пришедшие ${st.rows[2].d}): ${pc(st.rows[2].r1,st.rows[2].nu)}\n`+
    `Вернулись через неделю (пришедшие ${w.d}): ${pc(w.r7,w.nu)}\n`+
    `Пик онлайна сегодня ${st.peakToday}, сейчас ${st.online}\n`+
    `Браузеров за всё время ${st.everyone} · ответов ИИ за ${y.d} — ${st.llm.days.find(d=>d.day===y.d)?.n||0}`);
}
function dailyTick(){const d=mskDay(),h=mskHour();if(h>=4&&daily.backup!==d)doBackup();if(h>=9&&daily.summary!==d){daily.summary=d;try{fs.writeFileSync(DAILYF,JSON.stringify({summary:d}));}catch(e){}summary();}}
setInterval(dailyTick,300000).unref();setTimeout(dailyTick,60000).unref();

realworld.start();
if(ENV.RW_OFF!=='1')bulletin.start();
server.listen(PORT,()=>{log(`Живая Казань: http://localhost:${PORT} · игра из ${ROOT} · аккаунты: ${store.kind} · ИИ: ${!npcProvider?'выключен (настройки ИИ на /setup)':activeNpcModel()+' (лимит '+LLM.perPlayerDay+'/игрок/день, '+LLM.perDay+'/день)'} · Телега: ${TG_TOKEN?'да':'нет'}`);tgSetup();});
// остановка: JSON-хранилища (если без SQLite) дописать на диск — подтверждённые игрокам деньги не теряются
for(const sig of ['SIGINT','SIGTERM'])process.on(sig,()=>{audience.flush();try{npcUsage.flush();}catch(e){}try{wallet.flush();}catch(e){}try{if(store.flush)store.flush();}catch(e){}process.exit(0);});
// последняя страховка: ошибка, которую не поймали выше, — в журнал, а не падение всего сервера (с ним вылетают все игроки)
process.on('unhandledRejection',e=>log('необработанная ошибка (сервер работает дальше):',e&&e.stack||e));
process.on('uncaughtException',e=>log('необработанное исключение (сервер работает дальше):',e&&e.stack||e));
