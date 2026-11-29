/* Sadia's long-term memory: structured facts (with importance) and a short diary. All stored on this phone. */
const Mem = (() => {
  let items = ST.get('mem', null);
  if (!items) { items = (ST.get('facts', []) || []).map(t => ({ id: uid(), t, c: 'fact', w: 2, ts: Date.now() })); ST.set('mem', items); }
  const save = () => { items = items.slice(-200); ST.set('mem', items); };
  const norm = s => String(s).toLowerCase().replace(/\s+/g, ' ').trim();
  const sim = (a, b) => {
    a = norm(a); b = norm(b); if (a === b || a.includes(b) || b.includes(a)) return true;
    const A = new Set(a.split(' ')), B = new Set(b.split(' ')); let k = 0; A.forEach(w => { if (B.has(w)) k++; });
    return k / Math.max(A.size, B.size) > 0.7;
  };
  const api = {
    list: () => items.slice(),
    add(t, c, w) {
      t = String(t || '').trim(); if (!t) return false;
      const ex = items.find(x => sim(x.t, t));
      if (ex) { if (t.length >= ex.t.length) ex.t = t; ex.w = Math.max(ex.w, Math.min(3, Math.max(1, +w || 2))); ex.ts = Date.now(); save(); return false; }
      items.push({ id: uid(), t, c: c || 'fact', w: Math.min(3, Math.max(1, +w || 2)), ts: Date.now() }); save(); return true;
    },
    find(q) { q = norm(q); if (!q) return []; const words = q.split(' ').filter(w => w.length > 2); return items.filter(x => { const n = norm(x.t); return n.includes(q) || words.some(w => n.includes(w)); }); },
    forget(q) { const ids = new Set(api.find(q).map(x => x.id)); items = items.filter(x => !ids.has(x.id)); save(); return ids.size; },
    remove(id) { items = items.filter(x => x.id !== id); save(); },
    clear() { items = []; save(); },
    brief(max) {
      const now = Date.now(), sc = x => x.w * 10 + Math.max(0, 10 - (now - x.ts) / 864e5);
      let out = [], len = 0;
      for (const x of items.slice().sort((a, b) => sc(b) - sc(a))) { const line = (x.c && x.c !== 'fact' ? '(' + x.c + ') ' : '') + x.t; if (len + line.length > (max || 1400)) break; out.push(line); len += line.length + 2; }
      return out.join('; ');
    }
  };
  return api;
})();
const Diary = {
  list: () => ST.get('diary', []),
  add(t) { const l = ST.get('diary', []); l.push({ d: new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Dhaka' }), t: String(t).slice(0, 200) }); ST.set('diary', l.slice(-40)); },
  brief() { return this.list().slice(-5).map(x => x.d + ': ' + x.t).join(' | '); },
  clear() { ST.set('diary', []); }
};
const Routines = {
  all: () => ST.get('routines', {}),
  save(name, steps) { const r = Routines.all(); r[name] = steps; ST.set('routines', r); },
  find(name) { const r = Routines.all(), n = String(name || '').trim(); const k = Object.keys(r).find(x => x === n || x.includes(n) || n.includes(x)); return k ? [k, r[k]] : null; },
  names: () => Object.keys(Routines.all())
};
