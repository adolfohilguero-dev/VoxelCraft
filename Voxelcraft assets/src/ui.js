import { T, N, BLOCKS } from './blocks.js';
export const $ = id => document.getElementById(id);
const SCREENS = ['loading', 'menu', 'pause', 'settings', 'inv'];
export function setScreen(n) {
  SCREENS.forEach(s => $(s).classList.toggle('hidden', s !== n));
  $('hud').classList.toggle('hidden', n === 'menu' || n === 'loading' || n === 'settings');
}
// icono de cubo isométrico dibujado con las texturas del atlas
export function makeIcon(atlas, id) {
  const c = document.createElement('canvas'); c.width = c.height = 48;
  const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
  const [top, , side] = BLOCKS[id].t, k = 20 / 16, h = 10 / 16;
  const face = (tile, m, shade) => {
    g.setTransform(...m);
    g.drawImage(atlas, (tile % N) * T, Math.floor(tile / N) * T, T, T, 0, 0, T, T);
    if (shade) { g.fillStyle = `rgba(0,0,0,${shade})`; g.fillRect(0, 0, T, T); }
  };
  face(top, [k, h, -k, h, 24, 4], 0);
  face(side, [k, h, 0, k, 4, 14], .28);
  face(side, [k, -h, 0, k, 24, 24], .5);
  return c;
}
const SPEC = [
  ['range', 'dist', 'Distancia de render', 2, 12, 1, v => v + ' chunks'],
  ['range', 'scale', 'Resolución', .4, 1, .05, v => Math.round(v * 100) + '%'],
  ['range', 'fov', 'Campo de visión', 60, 100, 1, v => v + '°'],
  ['range', 'sens', 'Sensibilidad', .3, 2.5, .1, v => (+v).toFixed(1)],
  ['range', 'vol', 'Volumen', 0, 1, .05, v => Math.round(v * 100) + '%'],
  ['bool', 'music', 'Música ambiental'],
  ['bool', 'clouds', 'Nubes'],
  ['bool', 'auto', 'Auto-ajuste de FPS'],
  ['bool', 'dbg', 'Mostrar FPS / debug (F3)'],
];
export function buildSettings(S, onChange, onPreset) {
  const box = $('sbody'); box.innerHTML = '';
  const rows = [];
  const pr = document.createElement('div'); pr.className = 'presets';
  ['Bajo (patata)', 'Medio', 'Alto'].forEach((n, i) => {
    const b = document.createElement('button'); b.textContent = n; b.className = 'sm';
    b.onclick = () => { onPreset(i); sync(); }; pr.appendChild(b);
  });
  box.appendChild(pr);
  SPEC.forEach(([type, k, label, min, max, step, fmt]) => {
    const r = document.createElement('label'); r.className = 'row';
    const s = document.createElement('span'), inp = document.createElement('input');
    if (type === 'range') { inp.type = 'range'; inp.min = min; inp.max = max; inp.step = step; inp.oninput = () => { S[k] = +inp.value; onChange(k); sync(); }; }
    else { inp.type = 'checkbox'; inp.onchange = () => { S[k] = inp.checked; onChange(k); sync(); }; }
    r.append(s, inp); box.appendChild(r); rows.push([k, type, s, inp, label, fmt]);
  });
  function sync() {
    for (const [k, type, s, inp, label, fmt] of rows) {
      if (type === 'range') { inp.value = S[k]; s.textContent = label + ': ' + fmt(S[k]); }
      else { inp.checked = S[k]; s.textContent = label; }
    }
  }
  sync(); return sync;
}
