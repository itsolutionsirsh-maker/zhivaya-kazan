'use strict';

// Биты означают независимые события. Кнопки могут нажать повторно, пакеты приходят в любом порядке.
const STEPS = {start:1, route:2, choice:4, finish:8, engaged:16, meeting:32};

function create(db) {
  // NULL у всех прежних устройств (даже пришедших сегодня до обновления). Ноль — новый игрок без действий.
  if (!db.prepare('PRAGMA table_info(firsts)').all().some(c => c.name === 'launch_steps'))
    db.exec('ALTER TABLE firsts ADD COLUMN launch_steps INTEGER');
  const first = db.prepare('INSERT OR IGNORE INTO firsts(id,d,src,launch_steps) VALUES(?,?,?,?)');
  const known = db.prepare('SELECT 1 FROM firsts WHERE id=?');
  const mark = db.prepare('UPDATE firsts SET launch_steps=launch_steps|? WHERE id=? AND d=? AND (launch_steps & ?)=0');
  const counts = Object.entries(STEPS).map(([name,bit]) =>
    'SUM((f.launch_steps & '+bit+')<>0) AS "'+name+'"').join(', ');
  const stats = db.prepare(`
    SELECT f.src, COUNT(*) AS n, ${counts},
           SUM(f.d<=date($today,'-2 days')) AS eligible,
           SUM(f.d<=date($today,'-2 days') AND v.id IS NOT NULL) AS returned
      FROM firsts f LEFT JOIN visits v ON v.d=date(f.d,'+1 day') AND v.id=f.id
     WHERE f.d BETWEEN $from AND $today AND f.launch_steps IS NOT NULL
     GROUP BY f.src ORDER BY n DESC, f.src LIMIT 30`);

  // Быстрый старт может опередить приветствие WS. Ждём обычного visit, не создаём посещений
  // по событиям и не доверяем присланным с ними источнику и дате.
  const early = new Map();
  function pending(id, day) {
    const item = early.get(id);
    return item && item.day === day && item.until > Date.now() ? item : null;
  }
  function visit(id, day, src) {
    first.run(id,day,src,pending(id,day)?.bits || 0);
    early.delete(id);
  }
  function report(id, day, step) {
    if (typeof id !== 'string' || !/^[0-9a-f]{16}$/.test(id) ||
        typeof step !== 'string' || !Object.hasOwn(STEPS,step)) return false;
    const bit = STEPS[step];
    if (!mark.run(bit,id,day,bit).changes && !known.get(id)) {
      const item = pending(id,day);
      if (item) item.bits |= bit;
      else {
        if (early.size >= 512) early.delete(early.keys().next().value);
        early.set(id,{day, bits:bit, until:Date.now()+60000});
      }
    }
    return true;
  }
  return {visit,report,stats:(from,today)=>stats.all({$from:from,$today:today})};
}
module.exports = {create};
