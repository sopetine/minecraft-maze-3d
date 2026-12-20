// Procedural Minecraft-style pixel textures, packed into a single atlas.
import * as THREE from 'three';
import { mulberry32, shade } from './util.js';

const TILE = 16;      // pixels per texture
const PAD = 2;        // gutter to stop mipmap bleed
const STRIDE = TILE + PAD * 2; // 20
const COLS = 8;

// Tile ids (order defines atlas slots)
export const T = {
  GRASS_TOP: 0, GRASS_SIDE: 1, DIRT: 2, STONE: 3, COBBLE: 4,
  OAK_PLANKS: 5, OAK_LOG: 6, LEAVES: 7, SAND: 8, SANDSTONE: 9,
  SNOW: 10, SNOW_SIDE: 11, ICE: 12, SPRUCE_PLANKS: 13, SPRUCE_LOG: 14,
  SPRUCE_LEAVES: 15, NETHERRACK: 16, NETHER_BRICK: 17, GLOWSTONE: 18,
  SOUL_SAND: 19, END_STONE: 20, PURPUR: 21, OBSIDIAN: 22, BEDROCK: 23,
  STONE_BRICKS: 24, CACTUS_SIDE: 25, CACTUS_TOP: 26, GRAVEL: 27, SNOW_BRICK: 28,
};
const COUNT = Object.keys(T).length;
const ROWS = Math.ceil(COUNT / COLS);
const W = COLS * STRIDE;
const H = ROWS * STRIDE;

const tileUVMemo = {};
export function tileUV(id) {
  if (tileUVMemo[id]) return tileUVMemo[id];
  const col = id % COLS, row = Math.floor(id / COLS);
  const u0 = (col * STRIDE + PAD) / W;
  const v0 = (row * STRIDE + PAD) / H; // top of tile
  const u1 = u0 + TILE / W;
  const v1 = v0 + TILE / H;            // bottom of tile
  return (tileUVMemo[id] = { u0, v0, u1, v1 });
}

// --- paint helpers (ctx translated to tile origin, 16x16 area) ---
function speckle(g, base, seed, amt = 0.14, density = 0.42) {
  const rnd = mulberry32(seed);
  g.fillStyle = base;
  g.fillRect(0, 0, TILE, TILE);
  const n = Math.floor(TILE * TILE * density);
  for (let i = 0; i < n; i++) {
    const x = Math.floor(rnd() * TILE), y = Math.floor(rnd() * TILE);
    g.fillStyle = shade(base, (rnd() < 0.5 ? amt : -amt) * (0.4 + rnd() * 0.6));
    g.fillRect(x, y, 1, 1);
  }
  // a few darker clusters
  for (let i = 0; i < 8; i++) {
    const x = Math.floor(rnd() * TILE), y = Math.floor(rnd() * TILE);
    g.fillStyle = shade(base, -amt * 1.6);
    g.fillRect(x, y, 1 + Math.floor(rnd() * 2), 1 + Math.floor(rnd() * 2));
  }
}

function grid(g, base, line, cell, off = 0, seed = 1) {
  speckle(g, base, seed, 0.06, 0.18);
  g.fillStyle = line;
  for (let y = off % cell; y < TILE; y += cell) g.fillRect(0, y, TILE, 1);
  for (let x = off % cell; x < TILE; x += cell) g.fillRect(x, 0, 1, TILE);
  // subtle per-cell highlight
  const rnd = mulberry32(seed + 77);
  for (let cy = 0; cy < TILE; cy += cell) for (let cx = 0; cx < TILE; cx += cell) {
    g.fillStyle = shade(base, rnd() < 0.5 ? 0.05 : -0.05);
    g.fillRect(cx + 1, cy + 1, cell - 2, cell - 2);
  }
}

function streaks(g, base, seed, vertical = true, amt = 0.15) {
  speckle(g, base, seed, 0.08, 0.2);
  const rnd = mulberry32(seed + 3);
  const n = vertical ? 5 : 5;
  for (let i = 0; i < n; i++) {
    const p = Math.floor(rnd() * TILE);
    g.fillStyle = shade(base, rnd() < 0.5 ? -amt : amt * 0.5);
    if (vertical) g.fillRect(p, 0, 1 + Math.floor(rnd() * 2), TILE);
    else g.fillRect(0, p, TILE, 1 + Math.floor(rnd() * 2));
  }
}

function grassSide(g) {
  speckle(g, '#8a6642', 7, 0.12, 0.4);
  const rnd = mulberry32(13);
  g.fillStyle = '#67a83f';
  g.fillRect(0, 0, TILE, 4);
  for (let i = 0; i < 18; i++) {
    const x = Math.floor(rnd() * TILE), y = Math.floor(rnd() * 4);
    g.fillStyle = shade('#67a83f', (rnd() < 0.5 ? 0.12 : -0.12));
    g.fillRect(x, y, 1, 1);
  }
  // ragged fringe
  for (let x = 0; x < TILE; x++) {
    if (rnd() < 0.35) { g.fillStyle = '#5c9436'; g.fillRect(x, 4, 1, 1); }
  }
}

function snowSide(g) {
  speckle(g, '#8a6642', 8, 0.12, 0.4);
  g.fillStyle = '#eef4fb';
  g.fillRect(0, 0, TILE, 4);
  const rnd = mulberry32(9);
  for (let x = 0; x < TILE; x++) {
    g.fillStyle = shade('#eef4fb', rnd() < 0.5 ? 0.05 : -0.05);
    g.fillRect(x, 0, 1, 4);
  }
  for (let x = 0; x < TILE; x++) if (rnd() < 0.3) { g.fillStyle = '#eef4fb'; g.fillRect(x, 4, 1, 1); }
}

const painters = {
  [T.GRASS_TOP]: (g) => speckle(g, '#67a83f', 1, 0.16, 0.5),
  [T.GRASS_SIDE]: grassSide,
  [T.DIRT]: (g) => speckle(g, '#8a6642', 2, 0.14, 0.45),
  [T.STONE]: (g) => speckle(g, '#8d8d8d', 3, 0.1, 0.42),
  [T.COBBLE]: (g) => grid(g, '#7d7d7d', '#5f5f5f', 4, 0, 4),
  [T.OAK_PLANKS]: (g) => {
    speckle(g, '#b0864c', 5, 0.08, 0.25);
    g.fillStyle = '#8a6a3c';
    for (let y = 3; y < TILE; y += 4) g.fillRect(0, y, TILE, 1);
    g.fillRect(5, 0, 1, TILE); g.fillRect(11, 0, 1, TILE);
  },
  [T.OAK_LOG]: (g) => streaks(g, '#6f5230', 6, true, 0.14),
  [T.LEAVES]: (g) => speckle(g, '#3f7a2e', 9, 0.22, 0.6),
  [T.SAND]: (g) => speckle(g, '#e6d9a5', 10, 0.08, 0.4),
  [T.SANDSTONE]: (g) => {
    speckle(g, '#dccb96', 11, 0.07, 0.3);
    g.fillStyle = '#c3b27e';
    for (let y = 4; y < TILE; y += 5) g.fillRect(0, y, TILE, 1);
  },
  [T.SNOW]: (g) => speckle(g, '#f0f6fc', 12, 0.07, 0.3),
  [T.SNOW_SIDE]: snowSide,
  [T.ICE]: (g) => streaks(g, '#a9d4e4', 14, false, 0.1),
  [T.SPRUCE_PLANKS]: (g) => {
    speckle(g, '#7a5634', 15, 0.08, 0.25);
    g.fillStyle = '#5d4027';
    for (let y = 3; y < TILE; y += 4) g.fillRect(0, y, TILE, 1);
    g.fillRect(7, 0, 1, TILE);
  },
  [T.SPRUCE_LOG]: (g) => streaks(g, '#4a3621', 16, true, 0.16),
  [T.SPRUCE_LEAVES]: (g) => speckle(g, '#2f5d2a', 17, 0.22, 0.6),
  [T.NETHERRACK]: (g) => speckle(g, '#8a3a32', 18, 0.16, 0.5),
  [T.NETHER_BRICK]: (g) => grid(g, '#5a2a28', '#2f1214', 4, 2, 19),
  [T.GLOWSTONE]: (g) => {
    speckle(g, '#c9a24a', 20, 0.12, 0.3);
    const rnd = mulberry32(21);
    for (let i = 0; i < 10; i++) {
      g.fillStyle = '#f6e6a8';
      g.fillRect(Math.floor(rnd() * TILE), Math.floor(rnd() * TILE), 2, 2);
    }
  },
  [T.SOUL_SAND]: (g) => speckle(g, '#6a5346', 22, 0.1, 0.4),
  [T.END_STONE]: (g) => speckle(g, '#e2e8b2', 23, 0.08, 0.35),
  [T.PURPUR]: (g) => grid(g, '#b07ba6', '#8a5c82', 4, 1, 24),
  [T.OBSIDIAN]: (g) => {
    speckle(g, '#241a2e', 25, 0.1, 0.5);
    const rnd = mulberry32(26);
    for (let i = 0; i < 6; i++) {
      g.fillStyle = '#6a4a9a';
      g.fillRect(Math.floor(rnd() * TILE), Math.floor(rnd() * TILE), 1, 1);
    }
  },
  [T.BEDROCK]: (g) => speckle(g, '#4a4a4a', 27, 0.18, 0.6),
  [T.STONE_BRICKS]: (g) => grid(g, '#8d8d8d', '#6a6a6a', 4, 2, 28),
  [T.CACTUS_SIDE]: (g) => {
    speckle(g, '#4f8a2e', 29, 0.08, 0.2);
    g.fillStyle = '#3c6d22';
    for (let x = 2; x < TILE; x += 4) g.fillRect(x, 0, 1, TILE);
    g.fillStyle = '#cfe6b0';
    for (let x = 3; x < TILE; x += 4) g.fillRect(x, 0, 1, TILE);
  },
  [T.CACTUS_TOP]: (g) => speckle(g, '#5f9a38', 30, 0.1, 0.25),
  [T.GRAVEL]: (g) => speckle(g, '#8d8880', 31, 0.14, 0.5),
  [T.SNOW_BRICK]: (g) => grid(g, '#e6edf5', '#c2ccda', 4, 0, 32),
};

export function makeAtlas() {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d');
  for (let id = 0; id < COUNT; id++) {
    const col = id % COLS, row = Math.floor(id / COLS);
    g.save();
    g.translate(col * STRIDE + PAD, row * STRIDE + PAD);
    // gutter fill (extend edge color outward to avoid bleed)
    const painter = painters[id];
    if (painter) painter(g);
    g.restore();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.flipY = false;
  return { canvas, texture, width: W, height: H };
}
