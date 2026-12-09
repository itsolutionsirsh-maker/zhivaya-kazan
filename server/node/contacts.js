'use strict';
const fs = require('node:fs');
const {randomUUID} = require('node:crypto');

const HOUR = 60 * 60 * 1000;
const INVITE_TTL = 90_000;
function identity(p) {
  return {id:p.id, account:p.acc?.k || null};
}
function primary(p) { return p.account ? 'a:' + p.account : 'g:' + p.id; }
function same(a, b) {
  return a.account && b.account ? a.account === b.account : a.id === b.id;
}
function nearby(a, b) {
  if (!a.positionAt || !b.positionAt || a.room !== b.room || (!a.room && (a.b || b.b))) return false;
  return a.room ? Math.hypot(a.ix-b.ix,a.iy-b.iy) <= 5 : Math.hypot(a.x-b.x,a.y-b.y) <= 15;
}

function create({file, now=Date.now, lookup, recent=()=>null, notify, canAsk}) {
  let records = new Map(), index = new Map(), owners = new Set(), hasBlocks = false;
  const pending = new Map();
  const active = r => r.block || r.until > now() || r.first + HOUR > now();
  function install(rows) {
    const next = new Map(), byPair = new Map(), ownerKeys = new Set();
    for (const r of rows) {
      if (!active(r)) continue;
      next.set(r.id,r);
      for (const a of new Set([primary(r.owner),'g:'+r.owner.id])) {
        ownerKeys.add(a);
        for (const b of new Set([primary(r.other),'g:'+r.other.id])) {
          const key = JSON.stringify([a,b]);
          const matches = byPair.get(key) || [];
          matches.push(r);
          byPair.set(key,matches);
        }
      }
    }
    records = next; index = byPair; owners = ownerKeys; hasBlocks = rows.some(r=>r.block);
  }
  if (fs.existsSync(file)) install(JSON.parse(fs.readFileSync(file,'utf8')));
  function save(remove, add) {
    const rows = [...records.values()].filter(r => active(r) && !remove.includes(r.id));
    if (add) rows.push(add);
    persist(rows);
  }
  function persist(rows) {
    fs.writeFileSync(file+'.tmp',JSON.stringify(rows),{mode:0o600});
    fs.renameSync(file+'.tmp',file);
    install(rows);
  }
  function matches(owner, other) {
    if (!index.size || (!owners.has(primary(owner)) && !owners.has('g:'+owner.id))) return [];
    const result = new Set();
    for (const a of new Set([primary(owner),'g:'+owner.id])) {
      for (const b of new Set([primary(other),'g:'+other.id])) {
        for (const r of index.get(JSON.stringify([a,b])) || []) {
          if (same(r.owner,owner) && same(r.other,other) && active(r)) result.add(r);
        }
      }
    }
    return [...result];
  }
  const blocked = (a,b) => matches(a,b).some(r=>r.block) || matches(b,a).some(r=>r.block);
  const denied = (from,to) => blocked(from,to) || matches(to,from).some(r=>r.until>now());
  function signIn(p) {
    const me=identity(p);
    if (!me.account) return;
    let changed=false;
    const rows=[...records.values()].map(r=>{
      const owner=!r.owner.account && r.owner.id===me.id ? me : r.owner;
      const other=!r.other.account && r.other.id===me.id ? me : r.other;
      if (owner===r.owner && other===r.other) return r;
      changed=true;return {...r,owner,other};
    });
    if(changed) persist(rows);
  }
  function list(owner) {
    return [...records.values()].filter(r=>r.block && primary(r.owner)===primary(owner))
      .map(r=>({id:r.id,name:r.name}));
  }
  function send(p, data) { notify(p,{t:'contact',...data}); }
  function removeInvite(q) {
    pending.delete(q.id);
    const target = lookup(q.to.id);
    if (target && primary(identity(target))===primary(q.to)) send(target,{k:'remove',id:q.id});
  }
  function purge() {
    for (const q of pending.values()) if (q.expires <= now()) removeInvite(q);
  }
  function block(owner,other,name) {
    const rows = matches(owner,other);
    save(rows.map(r=>r.id),{id:randomUUID(),owner,other,name,block:true});
    for (const q of pending.values()) {
      if ((same(q.to,owner)&&same(q.from,other)) || (same(q.to,other)&&same(q.from,owner))) removeInvite(q);
    }
  }
  function request(p,d) {
    purge();
    const me=identity(p), status=code=>send(p,{k:'status',code});
    if (d.k==='list') return send(p,{k:'list',rows:list(me)});
    if (d.k==='unblock') {
      const row=records.get(d.id);
      if (row?.block && primary(me)===primary(row.owner)) save([row.id],null);
      return send(p,{k:'list',rows:list(me)});
    }
    if (d.k==='answer') {
      const q=pending.get(d.id);
      if (!q || q.to.id!==p.id || primary(q.to)!==primary(me)) return status('expired');
      if (!['accept','decline','block'].includes(d.choice)) return;
      const sender=lookup(q.from.id);
      const online=sender && primary(identity(sender))===primary(q.from);
      if (d.choice==='block') {
        block(me,q.from,q.name);
        return status('blocked');
      }
      if (denied(q.from,me)) { removeInvite(q); return status('expired'); }
      const rows=matches(me,q.from), ids=rows.map(r=>r.id);
      if (d.choice==='decline') {
        const second=rows.some(r=>r.first+HOUR>now());
        save(ids,{id:randomUUID(),owner:me,other:q.from,first:now(),until:second?now()+HOUR:0});
        removeInvite(q); status(second?'paused':'declined');
        if (online) send(sender,{k:'status',code:'closed'});
      } else {
        if (!online || !nearby(p,sender)) { removeInvite(q); return status('expired'); }
        if (ids.length) save(ids,null);
        removeInvite(q);
        send(sender,{k:'accepted',peer:p.id,name:p.meta.n});
        send(p,{k:'accepted',peer:sender.id,name:q.name});
      }
      return;
    }
    const other=lookup(d.to) || (d.k==='block' && recent(p,d.to));
    if (!other || same(me,identity(other))) return status('unavailable');
    const them=identity(other);
    if (d.k==='block') { block(me,them,other.meta.n); return status('blocked'); }
    if (d.k!=='ask' || !['hello','meet'].includes(d.kind)) return;
    if (denied(me,them) || !canAsk(p) || !canAsk(other)) return status('unavailable');
    if (!nearby(p,other)) return status('far');
    const incoming=[...pending.values()].filter(q=>same(q.to,them));
    if (incoming.some(q=>same(q.from,me))) return status('pending');
    if (incoming.length>=4 || [...pending.values()].filter(q=>same(q.from,me)).length>=4) return status('unavailable');
    const q={id:randomUUID(),from:me,to:them,name:p.meta.n,expires:now()+INVITE_TTL};
    pending.set(q.id,q);
    send(other,{k:'invite',id:q.id,peer:p.id,name:q.name,kind:d.kind,ttl:INVITE_TTL});
    status('sent');
  }
  function disconnect(p) {
    for (const q of pending.values()) if (q.from.id===p.id || q.to.id===p.id) removeInvite(q);
  }
  return {blocked,denied,request,disconnect,purge,signIn,hasBlocks:()=>hasBlocks};
}
module.exports={create,identity,HOUR};
