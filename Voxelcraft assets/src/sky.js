import { Color, Mesh, PlaneGeometry, MeshBasicMaterial, Points, BufferGeometry, Float32BufferAttribute, PointsMaterial, CanvasTexture, RepeatWrapping, NearestFilter, DoubleSide } from 'three';
import { hash2 } from './noise.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// ruido de valor periódico (para nubes que teselan sin costuras)
function vn(x, y, P) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const h = (a, b) => hash2(((a % P) + P) % P, ((b % P) + P) % P, 77);
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = h(xi, yi), b = h(xi + 1, yi), c = h(xi, yi + 1), d = h(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

export class Sky {
  constructor(scene, cam) {
    this.scene = scene; this.cam = cam;
    this.cDay = new Color(0x8fcfff); this.cNight = new Color(0x050810); this.cDusk = new Color(0xff8a50); this.col = new Color();
    const mk = (c, s) => { const m = new Mesh(new PlaneGeometry(s, s), new MeshBasicMaterial({ color: c, fog: false, depthWrite: false })); m.frustumCulled = false; scene.add(m); return m; };
    this.sun = mk(0xfff2b0, 60); this.moon = mk(0xdfe6f5, 34);
    const n = 220, p = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283, z = Math.random() * 2 - 1, r = Math.sqrt(1 - z * z);
      p.set([Math.cos(a) * r * 300, z * 300, Math.sin(a) * r * 300], i * 3);
    }
    const sg = new BufferGeometry(); sg.setAttribute('position', new Float32BufferAttribute(p, 3));
    this.stars = new Points(sg, new PointsMaterial({ color: 0xffffff, size: 2, sizeAttenuation: false, transparent: true, fog: false, depthWrite: false }));
    this.stars.frustumCulled = false; scene.add(this.stars);
    // nubes: 1 plano, 1 textura 64x64
    const cv = document.createElement('canvas'); cv.width = cv.height = 64;
    const g = cv.getContext('2d'), im = g.createImageData(64, 64);
    for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
      const v = vn(x / 8, y / 8, 8) * .65 + vn(x / 4, y / 4, 16) * .35, i = (y * 64 + x) * 4;
      im.data.set([255, 255, 255, v > .56 ? 235 : 0], i);
    }
    g.putImageData(im, 0, 0);
    this.tex = new CanvasTexture(cv); this.tex.wrapS = this.tex.wrapT = RepeatWrapping;
    this.tex.magFilter = this.tex.minFilter = NearestFilter; this.tex.repeat.set(2, 2);
    this.clouds = new Mesh(new PlaneGeometry(1536, 1536), new MeshBasicMaterial({ map: this.tex, transparent: true, fog: false, depthWrite: false, side: DoubleSide }));
    this.clouds.rotation.x = -Math.PI / 2; this.clouds.position.y = 96; this.clouds.frustumCulled = false;
    scene.add(this.clouds);
  }
  // t: fracción del día (0 amanecer, .25 mediodía, .5 atardecer, .75 medianoche). Devuelve el brillo del terreno.
  update(t, time) {
    const a = t * 6.2832, s = Math.sin(a), cp = this.cam.position;
    const day = clamp(s * 4 + .5, 0, 1), dusk = clamp(1 - Math.abs(s) * 6, 0, 1) * .5;
    this.col.copy(this.cNight).lerp(this.cDay, day).lerp(this.cDusk, dusk);
    this.scene.background.copy(this.col); this.scene.fog.color.copy(this.col);
    const place = (m, k) => { m.position.set(cp.x + Math.cos(a) * 250 * k, cp.y + Math.sin(a) * 250 * k, cp.z + 40); m.lookAt(cp); };
    place(this.sun, 1); place(this.moon, -1);
    this.sun.visible = s > -.08; this.moon.visible = s < .08;
    this.stars.position.copy(cp); this.stars.material.opacity = 1 - day; this.stars.visible = day < .98;
    const b = .22 + .78 * day;
    this.clouds.position.x = cp.x; this.clouds.position.z = cp.z;
    this.tex.offset.set(cp.x * 2 / 1536 + time * .004, -cp.z * 2 / 1536);
    this.clouds.material.color.setScalar(.35 + .65 * day);
    return b;
  }
}
