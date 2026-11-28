// Datos puros (sin DOM ni three): los usan el worker y el hilo principal.
export const T = 16, N = 4; // tamaño de tile y tiles por fila del atlas
// t = [arriba, abajo, lados]  s = [filtro, frecuencia] del sonido
export const BLOCKS = {
  1: { name: 'Hierba', t: [0, 2, 1], s: ['lowpass', 700] },
  2: { name: 'Tierra', t: [2, 2, 2], s: ['lowpass', 500] },
  3: { name: 'Piedra', t: [3, 3, 3], s: ['bandpass', 1800] },
  4: { name: 'Tronco', t: [5, 5, 4], s: ['bandpass', 700] },
  5: { name: 'Hojas', t: [6, 6, 6], s: ['highpass', 3500] },
  6: { name: 'Arena', t: [7, 7, 7], s: ['bandpass', 2600] },
  7: { name: 'Tablones', t: [8, 8, 8], s: ['bandpass', 900] },
  8: { name: 'Adoquín', t: [9, 9, 9], s: ['bandpass', 1500] },
  9: { name: 'Ladrillo', t: [10, 10, 10], s: ['bandpass', 1300] },
  10: { name: 'Nieve', t: [11, 11, 11], s: ['highpass', 1800] },
};
export const IDS = Object.keys(BLOCKS).map(Number);
// UV por tile en Uint16 normalizado (0..65535) con un pequeño margen anti-sangrado
export const UVT = [];
for (let i = 0; i < N * N; i++) {
  const cx = i % N, cy = Math.floor(i / N), e = 0.001, S = 65535;
  UVT.push([(cx / N + e) * S, (1 - (cy + 1) / N + e) * S, ((cx + 1) / N - e) * S, (1 - cy / N - e) * S].map(Math.round));
}
