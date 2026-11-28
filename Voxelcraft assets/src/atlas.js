import { CanvasTexture, NearestFilter } from 'three';
import { T, N } from './blocks.js';

export const AVG = []; // color medio por tile (para partículas)
export function buildAtlas() {
  const c = document.createElement('canvas');
  c.width = c.height = T * N;
  const g = c.getContext('2d');
  let s = 1234;
  const r = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
  const col = (b, v) => { const k = (r() - .5) * v; return [b[0] + k, b[1] + k, b[2] + k]; };
  const D = [121, 85, 58], G = [84, 150, 52], gray = v => [v, v, v];
  const fns = [
    () => col(G, 34),
    (x, y) => (y < 4 ? col(G, 34) : col(D, 26)),
    () => col(D, 26),
    () => col(gray(125), 30),
    x => col(x % 4 === 0 ? [80, 60, 34] : [102, 78, 46], 14),
    (x, y) => col(Math.floor(Math.hypot(x - 7.5, y - 7.5)) % 2 ? [168, 134, 80] : [140, 108, 62], 14),
    () => col([48, 120, 40], 60),
    () => col([219, 207, 142], 14),
    (x, y) => col(y % 4 === 0 ? [120, 90, 50] : [158, 124, 72], 14),
    (x, y) => { const e = x % 5 === 0 || y % 5 === 0; return col(gray(e ? 80 : 100 + ((x / 5 | 0) * 37 + (y / 5 | 0) * 53) % 40), 16); },
    (x, y) => { const row = y >> 2, m = y % 4 === 0 || (x + (row % 2 ? 4 : 0)) % 8 === 0; return col(m ? [190, 185, 175] : [150, 60, 45], 18); },
    () => col([240, 245, 250], 10),
  ];
  fns.forEach((fn, i) => {
    const ox = (i % N) * T, oy = Math.floor(i / N) * T;
    let sr = 0, sg = 0, sb = 0;
    for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
      const [R, G2, B] = fn(x, y);
      sr += R; sg += G2; sb += B;
      g.fillStyle = `rgb(${R | 0},${G2 | 0},${B | 0})`;
      g.fillRect(ox + x, oy + y, 1, 1);
    }
    AVG[i] = [sr / 256 / 255, sg / 256 / 255, sb / 256 / 255];
  });
  return c;
}
export function makeTexture(canvas) {
  const tex = new CanvasTexture(canvas);
  tex.magFilter = tex.minFilter = NearestFilter;
  tex.generateMipmaps = false;
  return tex;
}
