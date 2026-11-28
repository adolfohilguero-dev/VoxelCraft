# VoxelCraft 2

Juego voxel estilo Minecraft para navegador, pensado para PCs modestos.

## Por qué es ligero
- Generación y mallado de chunks en un **Web Worker** (cero tirones al moverte)
- Vértices comprimidos (13 B/vértice: posición Uint8, UV Uint16, color Uint8) e índices Uint16
- Culling de caras ocultas + oclusión ambiental horneada en el color de vértice (gratis en la GPU)
- 1 draw call por chunk, frustum culling, sin luces dinámicas ni sombras, sin antialiasing, sin mipmaps
- Texturas y sonidos **100% procedurales** (no hay archivos de assets)
- Resolución de render y distancia ajustables + **auto-ajuste de FPS**
- Guardado automático (localStorage): ediciones del mundo, posición y hora

## Local
    npm install
    npm run dev

## GitHub Pages
1. Sube el contenido al repo (rama `main`).
2. Settings → Pages → Source: **GitHub Actions**.
3. `.github/workflows/build.yml` compila y publica en cada push.

## Controles
WASD · Espacio · Shift (correr) · F (volar; Espacio/Ctrl) · E inventario · 1-9/rueda ranura · clic izq/der · F3 debug
