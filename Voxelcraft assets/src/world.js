// Hilo principal: guarda los datos de los chunks (para colisiones/raycast) y habla con el worker.
import { BufferGeometry, BufferAttribute, Mesh, Sphere, Vector3 } from 'three';
import { Store, ckey, CS, H } from './chunkcore.js';

const SP = new Map();
function spiral(R) {
  let s = SP.get(R);
  if (!s) {
    s = [];
    for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) if (dx * dx + dz * dz <= R * R + R) s.push([dx, dz]);
    s.sort((a, b) => a[0] ** 2 + a[1] ** 2 - b[0] ** 2 - b[1] ** 2);
    SP.set(R, s);
  }
  return s;
}
const BS = new Sphere(new Vector3(8, 32, 8), 41);

export class World {
  constructor(scene, mat, seed, edits) {
    this.scene = scene; this.mat = mat; this.seed = seed;
    this.chunks = new Map(); this.pending = new Set();
    this.edits = new Map(); this.byChunk = new Map();
    this.hs = new Store(seed); // solo para height() al hacer spawn
    for (const [k, id] of Object.entries(edits || {})) { const [x, y, z] = k.split(',').map(Number); this.addEdit(x, y, z, id); }
    this.w = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
    this.w.postMessage({ t: 'init', seed });
    this.w.onmessage = e => this.msg(e.data);
  }
  addEdit(x, y, z, id) {
    const ek = x + ',' + y + ',' + z, ck = ckey(x >> 4, z >> 4);
    this.edits.set(ek, id);
    let m = this.byChunk.get(ck); if (!m) this.byChunk.set(ck, m = new Map());
    m.set(ek, [x, y, z, id]);
  }
  msg(m) {
    const k = ckey(m.cx, m.cz);
    if (m.t === 'data') { this.chunks.set(k, { cx: m.cx, cz: m.cz, d: m.d, mesh: null, ready: false }); return; }
    this.pending.delete(k);
    const c = this.chunks.get(k);
    if (!c) return;
    this.setMesh(c, m); c.ready = true;
  }
  setMesh(c, m) {
    if (c.mesh) { this.scene.remove(c.mesh); c.mesh.geometry.dispose(); c.mesh = null; }
    if (!m.n) return;
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(m.pos, 3));
    g.setAttribute('uv', new BufferAttribute(m.uv, 2, true));
    g.setAttribute('color', new BufferAttribute(m.col, 3, true));
    g.setIndex(new BufferAttribute(m.idx, 1));
    g.boundingSphere = BS;
    const mesh = new Mesh(g, this.mat);
    mesh.position.set(c.cx * CS, 0, c.cz * CS);
    mesh.matrixAutoUpdate = false; mesh.updateMatrix();
    this.scene.add(mesh); c.mesh = mesh;
  }
  update(pcx, pcz, R) {
    let b = 4 - this.pending.size;
    if (b > 0) for (const [dx, dz] of spiral(R)) {
      const cx = pcx + dx, cz = pcz + dz, k = ckey(cx, cz);
      if (this.chunks.has(k) || this.pending.has(k)) continue;
      this.pending.add(k);
      const e = this.byChunk.get(k);
      this.w.postMessage({ t: 'gen', cx, cz, e: e ? [...e.values()] : [] });
      if (--b <= 0) break;
    }
    for (const [k, c] of this.chunks) if (Math.abs(c.cx - pcx) > R + 1 || Math.abs(c.cz - pcz) > R + 1) this.unload(k, c);
  }
  unload(k, c) {
    if (c.mesh) { this.scene.remove(c.mesh); c.mesh.geometry.dispose(); }
    this.chunks.delete(k); this.w.postMessage({ t: 'drop', cx: c.cx, cz: c.cz });
  }
  has(cx, cz) { return this.chunks.has(ckey(cx, cz)); }
  get(x, y, z) {
    if (y < 0) return 3;
    if (y >= H) return 0;
    const c = this.chunks.get(ckey(x >> 4, z >> 4));
    return c ? c.d[(y * CS + (z & 15)) * CS + (x & 15)] : 0;
  }
  solid(x, y, z) { // chunk sin cargar = sólido (así no te caes al vacío)
    if (y < 0) return true;
    if (y >= H) return false;
    const c = this.chunks.get(ckey(x >> 4, z >> 4));
    return c ? c.d[(y * CS + (z & 15)) * CS + (x & 15)] !== 0 : true;
  }
  set(x, y, z, id) {
    const c = this.chunks.get(ckey(x >> 4, z >> 4));
    if (!c || y < 0 || y >= H) return;
    c.d[(y * CS + (z & 15)) * CS + (x & 15)] = id;
    this.addEdit(x, y, z, id);
    this.w.postMessage({ t: 'set', x, y, z, id });
  }
  dispose() {
    this.w.terminate();
    for (const c of this.chunks.values()) if (c.mesh) { this.scene.remove(c.mesh); c.mesh.geometry.dispose(); }
    this.chunks.clear();
  }
}
