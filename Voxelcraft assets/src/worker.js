import { Store, ckey } from './chunkcore.js';
let store, timer = 0;
const dirty = new Map();
const mark = (cx, cz) => { if (store.has(cx, cz)) dirty.set(ckey(cx, cz), [cx, cz]); };
function flush() {
  timer = 0;
  for (const [cx, cz] of dirty.values()) {
    const m = store.mesh(cx, cz);
    if (!m) continue;
    postMessage({ t: 'mesh', cx, cz, ...m }, m.n ? [m.pos.buffer, m.uv.buffer, m.col.buffer, m.idx.buffer] : []);
  }
  dirty.clear();
}
onmessage = e => {
  const m = e.data;
  if (m.t === 'init') store = new Store(m.seed);
  else if (m.t === 'gen') {
    const d = store.gen(m.cx, m.cz, m.e);
    postMessage({ t: 'data', cx: m.cx, cz: m.cz, d: d.slice() });
    mark(m.cx, m.cz); mark(m.cx + 1, m.cz); mark(m.cx - 1, m.cz); mark(m.cx, m.cz + 1); mark(m.cx, m.cz - 1);
    if (!timer) timer = setTimeout(flush, 5); // agrupa remallados
  } else if (m.t === 'set') {
    for (const [cx, cz] of store.set(m.x, m.y, m.z, m.id)) mark(cx, cz);
    flush();
  } else if (m.t === 'drop') store.chunks.delete(ckey(m.cx, m.cz));
};
