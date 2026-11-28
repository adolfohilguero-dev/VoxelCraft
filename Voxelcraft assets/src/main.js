import {
  WebGLRenderer, Scene, Color, Fog, PerspectiveCamera, MeshBasicMaterial, LineSegments, EdgesGeometry, BoxGeometry,
  LineBasicMaterial, Points, PointsMaterial, BufferGeometry, BufferAttribute, ColorManagement, LinearSRGBColorSpace,
} from 'three';
import { World } from './world.js';
import { CS } from './chunkcore.js';
import { BLOCKS, IDS } from './blocks.js';
import { buildAtlas, makeTexture, AVG } from './atlas.js';
import { Sfx } from './audio.js';
import { Sky } from './sky.js';
import { $, setScreen, makeIcon, buildSettings } from './ui.js';

// ---------- ajustes ----------
const SKEY = 'voxelcraft-settings-v2', SAVE = 'voxelcraft-save-v2';
const PRESETS = [{ dist: 3, scale: .6, clouds: false }, { dist: 5, scale: .85, clouds: true }, { dist: 8, scale: 1, clouds: true }];
const S = { dist: 5, scale: .85, fov: 75, sens: 1, vol: .6, music: true, clouds: true, auto: true, dbg: false };
try { Object.assign(S, JSON.parse(localStorage.getItem(SKEY) || '{}')); } catch {}
const cap = { dist: S.dist, scale: S.scale }; // tope al que el auto-ajuste puede volver a subir
const saveSettings = () => { try { localStorage.setItem(SKEY, JSON.stringify(S)); } catch {} };

// ---------- render ----------
ColorManagement.enabled = false;
const renderer = new WebGLRenderer({ canvas: $('c'), antialias: false, alpha: false, stencil: false, powerPreference: 'high-performance' });
renderer.outputColorSpace = LinearSRGBColorSpace;
const scene = new Scene();
scene.background = new Color(0x8fcfff);
scene.fog = new Fog(0x8fcfff, 30, 70);
const camera = new PerspectiveCamera(S.fov, innerWidth / innerHeight, .1, 500);
camera.rotation.order = 'YXZ';

const atlas = buildAtlas();
{ // fondo de tierra para los menús, sacado del atlas
  const c = document.createElement('canvas'); c.width = c.height = 16;
  c.getContext('2d').drawImage(atlas, 32, 0, 16, 16, 0, 0, 16, 16);
  document.documentElement.style.setProperty('--dirt', `url(${c.toDataURL()})`);
}
const mat = new MeshBasicMaterial({ map: makeTexture(atlas), vertexColors: true });
const sky = new Sky(scene, camera);
const sfx = new Sfx(); sfx.vol = S.vol; sfx.musicOn = S.music;

function apply(k) {
  switch (k) {
    case 'scale': renderer.setPixelRatio(Math.min(devicePixelRatio, 1.25) * S.scale); renderer.setSize(innerWidth, innerHeight); break;
    case 'dist': scene.fog.near = S.dist * CS * .55; scene.fog.far = S.dist * CS - 4; break;
    case 'fov': camera.fov = S.fov; camera.updateProjectionMatrix(); break;
    case 'vol': sfx.setVol(S.vol); break;
    case 'music': sfx.setMusic(S.music); break;
    case 'clouds': sky.clouds.visible = S.clouds; break;
    case 'dbg': $('dbg').style.display = S.dbg ? 'block' : 'none'; break;
  }
}
['scale', 'dist', 'fov', 'vol', 'music', 'clouds', 'dbg'].forEach(apply);
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); apply('scale'); });
const syncUI = buildSettings(S, k => { apply(k); if (k === 'dist' || k === 'scale') { cap.dist = S.dist; cap.scale = S.scale; } saveSettings(); },
  i => { Object.assign(S, PRESETS[i]); cap.dist = S.dist; cap.scale = S.scale; ['dist', 'scale', 'clouds'].forEach(apply); saveSettings(); });

// ---------- hotbar / inventario ----------
const hot = [1, 2, 3, 4, 5, 6, 7, 8, 9];
let slot = 0, tipT = 0;
const slotEls = hot.map((id, i) => {
  const d = document.createElement('div'); d.className = 'slot';
  d.append(Object.assign(document.createElement('i'), { textContent: i + 1 }), makeIcon(atlas, id));
  $('hotbar').appendChild(d); return d;
});
function selectSlot(i, tip = true) {
  slot = (i + 9) % 9;
  slotEls.forEach((e, k) => e.classList.toggle('sel', k === slot));
  if (tip) { const t = $('tip'); t.textContent = BLOCKS[hot[slot]].name; t.classList.add('on'); clearTimeout(tipT); tipT = setTimeout(() => t.classList.remove('on'), 1400); }
}
selectSlot(0, false);
IDS.forEach(id => {
  const d = document.createElement('div'); d.title = BLOCKS[id].name; d.appendChild(makeIcon(atlas, id));
  d.onclick = () => { hot[slot] = id; slotEls[slot].lastChild.replaceWith(makeIcon(atlas, id)); sfx.click(); };
  $('grid').appendChild(d);
});

// ---------- estado ----------
let state = 'menu', world = null, tod = .2, time = 0, fly = false, onGround = false, stepDist = 0, yaw = 0, pitch = 0;
const pos = { x: 8.5, y: 40, z: 8.5 }, vel = { x: 0, y: 0, z: 0 };
const keys = {};
let target = null, held = -1, cd = 0, saveT = 0;
const hasSave = () => { try { return !!localStorage.getItem(SAVE); } catch { return false; } };
const SPLASH = ['¡Ahora sin tirones!', '100% procedural', 'Apto para PC patata', 'Hecho con voxels', 'Sin descargas de assets', '¡Pica piedra!'];
function menu() {
  state = 'menu'; setScreen('menu');
  $('bPlay').textContent = hasSave() ? 'Continuar' : 'Jugar';
  $('splash').textContent = SPLASH[Math.random() * SPLASH.length | 0];
}
menu();

function save() {
  if (!world) return;
  try { localStorage.setItem(SAVE, JSON.stringify({ seed: world.seed, edits: Object.fromEntries(world.edits), p: [pos.x, pos.y, pos.z], yaw, pitch, tod })); } catch {}
}
function lock() { try { const p = $('c').requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch {} }

function startGame(fresh) {
  sfx.init(); lock();
  let sv = null;
  if (fresh) try { localStorage.removeItem(SAVE); } catch {}
  else try { sv = JSON.parse(localStorage.getItem(SAVE)); } catch {}
  world = new World(scene, mat, sv ? sv.seed : (Math.random() * 1e6) | 0, sv && sv.edits);
  if (sv) { [pos.x, pos.y, pos.z] = sv.p; yaw = sv.yaw; pitch = sv.pitch; tod = sv.tod; }
  else { pos.x = pos.z = 8.5; pos.y = world.hs.height(8, 8) + 3; yaw = pitch = 0; tod = .2; }
  vel.x = vel.y = vel.z = 0; fly = false;
  state = 'loading'; setScreen('loading');
}
function exitToMenu() { save(); world.dispose(); world = null; document.exitPointerLock(); menu(); }
function resume() { state = 'play'; setScreen(null); lock(); }
let settingsFrom = 'menu';
function openSettings(from) { settingsFrom = from; setScreen('settings'); syncUI(); }

$('bPlay').onclick = () => startGame(false);
$('bNew').onclick = () => startGame(true);
$('bSet').onclick = () => { sfx.init(); openSettings('menu'); };
$('bSet2').onclick = () => openSettings('pause');
$('bBack').onclick = () => { saveSettings(); setScreen(settingsFrom); };
$('bResume').onclick = resume;
$('bExit').onclick = exitToMenu;
document.querySelectorAll('button').forEach(b => b.addEventListener('click', () => sfx.click()));

document.addEventListener('pointerlockchange', () => {
  if (document.pointerLockElement) { if (state === 'pause' || state === 'play') { state = 'play'; setScreen(null); } }
  else if (state === 'play') { state = 'pause'; setScreen('pause'); save(); }
});
document.addEventListener('pointerlockerror', () => { if (state === 'play') { state = 'pause'; setScreen('pause'); } });
addEventListener('pagehide', save);
document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });

// ---------- entrada ----------
addEventListener('mousemove', e => {
  if (state !== 'play' || !document.pointerLockElement) return;
  yaw -= e.movementX * .0022 * S.sens; pitch = Math.max(-1.55, Math.min(1.55, pitch - e.movementY * .0022 * S.sens));
});
addEventListener('keydown', e => {
  keys[e.code] = true;
  if (e.code === 'F3') { e.preventDefault(); S.dbg = !S.dbg; apply('dbg'); saveSettings(); }
  if (state === 'inv' && (e.code === 'KeyE' || e.code === 'Escape')) { e.code === 'KeyE' ? resume() : (state = 'pause', setScreen('pause')); return; }
  if (state === 'settings') return;
  if (state !== 'play') return;
  if (e.code === 'KeyF') fly = !fly;
  if (e.code === 'KeyE') { state = 'inv'; setScreen('inv'); document.exitPointerLock(); }
  if (e.code.startsWith('Digit')) { const n = +e.code.slice(5) - 1; if (n >= 0 && n < 9) selectSlot(n); }
});
addEventListener('keyup', e => (keys[e.code] = false));
addEventListener('wheel', e => { if (state === 'play') selectSlot(slot + Math.sign(e.deltaY)); });
addEventListener('contextmenu', e => e.preventDefault());
addEventListener('mousedown', e => { if (state === 'play') { held = e.button; cd = 0; } });
addEventListener('mouseup', () => (held = -1));
addEventListener('blur', () => { held = -1; for (const k in keys) keys[k] = false; });

// ---------- raycast DDA ----------
function raycast(o, d, max) {
  const p = [Math.floor(o[0]), Math.floor(o[1]), Math.floor(o[2])];
  const step = d.map(v => (v > 0 ? 1 : -1)), tD = d.map(v => Math.abs(1 / v));
  const tM = d.map((v, i) => (v > 0 ? (p[i] + 1 - o[i]) / v : v < 0 ? (o[i] - p[i]) / -v : Infinity));
  let t = 0, n = [0, 0, 0];
  while (t <= max) {
    const id = world.get(p[0], p[1], p[2]);
    if (id) return { p: [...p], n, id };
    const a = tM[0] < tM[1] ? (tM[0] < tM[2] ? 0 : 2) : (tM[1] < tM[2] ? 1 : 2);
    t = tM[a]; p[a] += step[a]; tM[a] += tD[a]; n = [0, 0, 0]; n[a] = -step[a];
  }
  return null;
}
const hl = new LineSegments(new EdgesGeometry(new BoxGeometry(1.004, 1.004, 1.004)), new LineBasicMaterial({ color: 0x000000 }));
hl.visible = false; hl.frustumCulled = false; scene.add(hl);

// ---------- partículas ----------
const NP = 48, pp = new Float32Array(NP * 3).fill(-1000), pc = new Float32Array(NP * 3), pv = new Float32Array(NP * 3), pl = new Float32Array(NP);
const pg = new BufferGeometry();
pg.setAttribute('position', new BufferAttribute(pp, 3)); pg.setAttribute('color', new BufferAttribute(pc, 3));
const parts = new Points(pg, new PointsMaterial({ size: .13, vertexColors: true }));
parts.frustumCulled = false; scene.add(parts);
let pi = 0, pAlive = 0;
function burst(x, y, z, id) {
  const a = AVG[BLOCKS[id].t[2]];
  for (let i = 0; i < 10; i++) {
    const k = pi++ % NP, j = k * 3, sh = .7 + Math.random() * .5;
    pp[j] = x + .5 + (Math.random() - .5) * .8; pp[j + 1] = y + .5 + (Math.random() - .5) * .8; pp[j + 2] = z + .5 + (Math.random() - .5) * .8;
    pv[j] = (Math.random() - .5) * 4; pv[j + 1] = Math.random() * 4 + 1; pv[j + 2] = (Math.random() - .5) * 4;
    pc[j] = a[0] * sh; pc[j + 1] = a[1] * sh; pc[j + 2] = a[2] * sh; pl[k] = .6 + Math.random() * .4;
  }
  pAlive = 1; pg.attributes.color.needsUpdate = true;
}
function stepParts(dt) {
  if (!pAlive) return;
  let any = 0;
  for (let k = 0; k < NP; k++) {
    if (pl[k] <= 0) continue;
    pl[k] -= dt; const j = k * 3;
    if (pl[k] <= 0) { pp[j + 1] = -1000; continue; }
    any = 1; pv[j + 1] -= 18 * dt; pp[j] += pv[j] * dt; pp[j + 1] += pv[j + 1] * dt; pp[j + 2] += pv[j + 2] * dt;
  }
  pAlive = any; pg.attributes.position.needsUpdate = true;
}

// ---------- jugador ----------
const hits = (px, py, pz) => {
  for (let x = Math.floor(px - .3); x <= Math.floor(px + .3); x++)
    for (let y = Math.floor(py); y <= Math.floor(py + 1.8); y++)
      for (let z = Math.floor(pz - .3); z <= Math.floor(pz + .3); z++) if (world.solid(x, y, z)) return true;
  return false;
};
function act(btn) {
  if (!target) return;
  const [x, y, z] = target.p;
  if (btn === 0) { world.set(x, y, z, 0); sfx.dig(BLOCKS[target.id].s); burst(x, y, z, target.id); }
  else if (btn === 2) {
    const px = x + target.n[0], py = y + target.n[1], pz = z + target.n[2];
    if (world.get(px, py, pz)) return;
    const id = hot[slot];
    world.set(px, py, pz, id);
    if (hits(pos.x, pos.y, pos.z)) world.set(px, py, pz, 0); else sfx.place(BLOCKS[id].s);
  }
}

// ---------- auto-ajuste de calidad ----------
let aAcc = 0, aFr = 0, aGood = 0;
function autoQuality(dt) {
  if (!S.auto) return;
  aAcc += dt; aFr++;
  if (aAcc < 2) return;
  const fps = aFr / aAcc; aAcc = aFr = 0;
  if (fps < 30) {
    aGood = 0;
    if (S.scale > .55) { S.scale = +(S.scale - .1).toFixed(2); apply('scale'); }
    else if (S.dist > 3) { S.dist--; apply('dist'); }
    else return;
    syncUI();
  } else if (fps > 56 && ++aGood >= 4) {
    aGood = 0;
    if (S.dist < cap.dist) { S.dist++; apply('dist'); syncUI(); }
    else if (S.scale < cap.scale) { S.scale = +Math.min(cap.scale, S.scale + .1).toFixed(2); apply('scale'); syncUI(); }
  }
}

// ---------- bucle ----------
let last = performance.now(), fps = 60;
function step(dt) {
  const pcx = Math.floor(pos.x / CS), pcz = Math.floor(pos.z / CS);
  if (state === 'loading') {
    world.update(pcx, pcz, 2);
    let need = 0, got = 0;
    for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) if (dx * dx + dz * dz <= 4) {
      need++; const c = world.chunks.get((pcx + dx + 32768) * 65536 + (pcz + dz + 32768)); if (c && c.ready) got++;
    }
    $('bari').style.width = (got / need * 100) + '%';
    if (got === need) { if (pos.y < 0) pos.y = world.hs.height(Math.floor(pos.x), Math.floor(pos.z)) + 3; if (document.pointerLockElement) { state = 'play'; setScreen(null); } else { state = 'pause'; setScreen('pause'); } }
    return;
  }
  if (state !== 'play') return;
  world.update(pcx, pcz, S.dist);
  tod = (tod + dt / 480) % 1; time += dt;
  if (!document.pointerLockElement) return;

  const f = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0), s = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
  const sp = (keys.ShiftLeft ? 7 : 4.5) * (fly ? 3 : 1), sin = Math.sin(yaw), cos = Math.cos(yaw);
  const dx = -sin * f + cos * s, dz = -cos * f - sin * s, l = Math.hypot(dx, dz) || 1;
  vel.x = dx / l * sp; vel.z = dz / l * sp;
  if (fly) vel.y = ((keys.Space ? 1 : 0) - (keys.ControlLeft ? 1 : 0)) * 8;
  else {
    vel.y = Math.max(vel.y - 28 * dt, -50);
    if (keys.Space && onGround) { vel.y = 8.5; onGround = false; sfx.jump(); }
  }
  const ox = pos.x, oz = pos.z, oy = pos.y;
  pos.x += vel.x * dt; if (hits(pos.x, pos.y, pos.z)) pos.x = ox;
  pos.z += vel.z * dt; if (hits(pos.x, pos.y, pos.z)) pos.z = oz;
  pos.y += vel.y * dt; onGround = false;
  if (hits(pos.x, pos.y, pos.z)) { if (vel.y < 0) onGround = true; pos.y = oy; vel.y = 0; }
  if (pos.y < -30) { pos.y = world.hs.height(Math.floor(pos.x), Math.floor(pos.z)) + 3; vel.y = 0; }
  if (onGround && (f || s)) {
    stepDist += Math.hypot(pos.x - ox, pos.z - oz);
    if (stepDist > 2.2) { stepDist = 0; const b = BLOCKS[world.get(Math.floor(pos.x), Math.floor(pos.y - .1), Math.floor(pos.z))]; if (b) sfx.step(b.s); }
  }
  cd -= dt;
  if (held >= 0 && cd <= 0 && target) { act(held); cd = .22; }
  saveT += dt; if (saveT > 15) { saveT = 0; save(); }
}
function frame(t) {
  requestAnimationFrame(frame);
  const dt = Math.min((t - last) / 1000, .1); last = t;
  if (!world) return;
  fps += (1 / Math.max(dt, .001) - fps) * .05;
  step(dt); stepParts(dt);
  if (state === 'play') autoQuality(dt);
  camera.position.set(pos.x, pos.y + 1.62, pos.z); camera.rotation.set(pitch, yaw, 0);
  mat.color.setScalar(sky.update(tod, time));
  if (state === 'play') {
    const cp = Math.cos(pitch);
    target = raycast([camera.position.x, camera.position.y, camera.position.z], [-Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp], 6);
    hl.visible = !!target; if (target) hl.position.set(target.p[0] + .5, target.p[1] + .5, target.p[2] + .5);
  } else hl.visible = false;
  if (S.dbg) {
    const i = renderer.info.render;
    $('dbg').textContent = `FPS ${fps | 0}  (${S.scale * 100 | 0}% res, ${S.dist} chunks)\nXYZ ${pos.x.toFixed(1)} ${pos.y.toFixed(1)} ${pos.z.toFixed(1)}\nChunks ${world.chunks.size}  Draw ${i.calls}  Tris ${i.triangles}\nHora ${(tod * 24 + 6 | 0) % 24}h${fly ? '  VUELO' : ''}`;
  }
  renderer.render(scene, camera);
}
requestAnimationFrame(frame);
