// Generación + mallado de chunks. Código puro: corre dentro de un Web Worker.
import { makeNoise, hash2 } from './noise.js';
import { BLOCKS, UVT } from './blocks.js';

export const CS = 16, H = 64;
export const ckey = (cx, cz) => (cx + 32768) * 65536 + (cz + 32768);
const AOT = [.5, .7, .85, 1];
const UVC = [[0, 0], [1, 0], [1, 1], [0, 1]];
// caras con orden CCW visto desde fuera; vs = offsets tangentes por vértice (para oclusión ambiental)
const FACES = [
  { d: [1, 0, 0], b: .8, k: 2, v: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]] },
  { d: [-1, 0, 0], b: .8, k: 2, v: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]] },
  { d: [0, 1, 0], b: 1, k: 0, v: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]] },
  { d: [0, -1, 0], b: .5, k: 1, v: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]] },
  { d: [0, 0, 1], b: .65, k: 2, v: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]] },
  { d: [0, 0, -1], b: .65, k: 2, v: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]] },
].map(f => {
  const ax = f.d.findIndex(x => x), t = [0, 1, 2].filter(i => i !== ax);
  f.vs = f.v.map(p => { const a = [0, 0, 0], b = [0, 0, 0]; a[t[0]] = p[t[0]] ? 1 : -1; b[t[1]] = p[t[1]] ? 1 : -1; return [a, b]; });
  return f;
});

export class Store {
  constructor(seed) {
    this.seed = seed; this.chunks = new Map();
    this.n1 = makeNoise(seed); this.n2 = makeNoise(seed + 7);
  }
  height(x, z) {
    const f = this.n1(x / 48, z / 48) * .6 + this.n1(x / 16, z / 16) * .3 + this.n2(x / 6, z / 6) * .1;
    return Math.floor(14 + f * 34);
  }
  has(cx, cz) { return this.chunks.has(ckey(cx, cz)); }
  gen(cx, cz, edits) {
    const d = new Uint8Array(CS * H * CS), ox = cx * CS, oz = cz * CS;
    const I = (x, y, z) => (y * CS + z) * CS + x;
    let maxY = 0;
    for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
      const h = Math.min(this.height(ox + x, oz + z), H - 12);
      const top = h < 20 ? 6 : h >= 38 ? 10 : h >= 33 ? 3 : 1;
      const sub = top === 6 ? 6 : top === 1 ? 2 : 3;
      for (let y = 0; y <= h; y++) d[I(x, y, z)] = y === h ? top : y >= h - 3 ? sub : 3;
      maxY = Math.max(maxY, h);
      if (top === 1 && x >= 2 && x <= 13 && z >= 2 && z <= 13 && hash2(ox + x, oz + z, this.seed) < 0.012) {
        const top2 = h + 4 + (hash2(x, z, 9) > .5 ? 1 : 0);
        for (let y = h + 1; y <= top2; y++) d[I(x, y, z)] = 4;
        for (let dy = -1; dy <= 1; dy++) {
          const r = dy === 1 ? 1 : 2;
          for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
            if (Math.abs(dx) === r && Math.abs(dz) === r && dy < 1 && hash2(dx + x, dz + z, 3) < .4) continue;
            const i = I(x + dx, top2 + dy, z + dz);
            if (!d[i]) d[i] = 5;
          }
        }
        maxY = Math.max(maxY, top2 + 1);
      }
    }
    for (const [x, y, z, id] of edits || []) {
      const lx = x - ox, lz = z - oz;
      if (lx >= 0 && lx < CS && lz >= 0 && lz < CS && y >= 0 && y < H) { d[I(lx, y, lz)] = id; if (id && y > maxY) maxY = y; }
    }
    this.chunks.set(ckey(cx, cz), { d, maxY });
    return d;
  }
  // edita un bloque y devuelve los chunks que hay que remallar
  set(x, y, z, id) {
    const cx = x >> 4, cz = z >> 4, c = this.chunks.get(ckey(cx, cz));
    if (!c || y < 0 || y >= H) return [];
    const lx = x & 15, lz = z & 15;
    c.d[(y * CS + lz) * CS + lx] = id;
    if (id && y > c.maxY) c.maxY = y;
    const out = [[cx, cz]];
    if (lx === 0) out.push([cx - 1, cz]);
    if (lx === 15) out.push([cx + 1, cz]);
    if (lz === 0) out.push([cx, cz - 1]);
    if (lz === 15) out.push([cx, cz + 1]);
    return out;
  }
  mesh(cx, cz) {
    const c = this.chunks.get(ckey(cx, cz));
    if (!c) return null;
    const nb = [];
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const n = this.chunks.get(ckey(cx + dx, cz + dz)); nb.push(n ? n.d : null); }
    // m = valor si el chunk vecino no existe (1 = sólido para culling, 0 = aire para AO)
    const g = (x, y, z, m) => {
      if (y < 0) return 3;
      if (y >= H) return 0;
      const d = nb[(z < 0 ? 0 : z > 15 ? 2 : 1) * 3 + (x < 0 ? 0 : x > 15 ? 2 : 1)];
      return d ? d[(y * CS + (z & 15)) * CS + (x & 15)] : m;
    };
    const P = [], U = [], C = [], Ix = [];
    let n = 0;
    const top = Math.min(c.maxY, H - 1);
    for (let y = 0; y <= top; y++) for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
      const id = c.d[(y * CS + z) * CS + x];
      if (!id) continue;
      const tiles = BLOCKS[id].t;
      for (const f of FACES) {
        const nx = x + f.d[0], ny = y + f.d[1], nz = z + f.d[2];
        if (g(nx, ny, nz, 1)) continue;
        const uv = UVT[tiles[f.k]], ao = [0, 0, 0, 0];
        for (let i = 0; i < 4; i++) {
          const [a, b] = f.vs[i];
          const s1 = g(nx + a[0], ny + a[1], nz + a[2], 0) ? 1 : 0;
          const s2 = g(nx + b[0], ny + b[1], nz + b[2], 0) ? 1 : 0;
          const cr = g(nx + a[0] + b[0], ny + a[1] + b[1], nz + a[2] + b[2], 0) ? 1 : 0;
          ao[i] = s1 && s2 ? 0 : 3 - s1 - s2 - cr;
          const p = f.v[i];
          P.push(x + p[0], y + p[1], z + p[2]);
          U.push(UVC[i][0] ? uv[2] : uv[0], UVC[i][1] ? uv[3] : uv[1]);
          const sh = Math.round(255 * f.b * AOT[ao[i]]);
          C.push(sh, sh, sh);
        }
        if (ao[0] + ao[2] >= ao[1] + ao[3]) Ix.push(n, n + 1, n + 2, n, n + 2, n + 3);
        else Ix.push(n + 1, n + 2, n + 3, n + 1, n + 3, n);
        n += 4;
      }
    }
    if (!n) return { n: 0 };
    return { n: Ix.length, pos: new Uint8Array(P), uv: new Uint16Array(U), col: new Uint8Array(C), idx: n > 65535 ? new Uint32Array(Ix) : new Uint16Array(Ix) };
  }
}
