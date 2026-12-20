// Maze generation: recursive backtracker + "braiding" (extra loops) so there
// are MANY routes through the maze (good for coin collecting), not just one path.
import { mulberry32 } from './util.js';

// Rooms are addressed by (r, c). Corridors are 2 blocks wide with 1-block walls,
// so the block grid is (3*C+1) by (3*R+1). Each room is a 2x2 open area.
export const STEP = 3;   // distance between adjacent room centers (blocks)
const CORRIDOR = 2;      // corridor width in blocks

function edgeKey(r, c, nr, nc) {
  const a = r * 10000 + c;
  const b = nr * 10000 + nc;
  return a < b ? `${a}:${b}` : `${b}:${a}`;
}

export function generateMaze(R, C, seed, braid = 0.18) {
  const rnd = mulberry32(seed);
  const passages = new Set();
  const visited = new Uint8Array(R * C);
  const key = (r, c) => r * C + c;

  const dirs = [[0, 1], [0, -1], [1, 0], [-1, 0]]; // (dr, dc)

  visited[key(0, 0)] = 1;
  const stack = [[0, 0]];

  while (stack.length) {
    const [r, c] = stack[stack.length - 1];
    const nbs = [];
    for (const [dr, dc] of dirs) {
      const nr = r + dr, nc = c + dc;
      if (nr >= 0 && nr < R && nc >= 0 && nc < C && !visited[key(nr, nc)]) nbs.push([nr, nc]);
    }
    if (!nbs.length) { stack.pop(); continue; }
    const [nr, nc] = nbs[Math.floor(rnd() * nbs.length)];
    visited[key(nr, nc)] = 1;
    passages.add(edgeKey(r, c, nr, nc));
    stack.push([nr, nc]);
  }

  // Braid: open extra walls to create loops / multiple routes.
  let opened = 0;
  const target = Math.floor(R * C * braid);
  let guard = R * C * 12;
  while (opened < target && guard-- > 0) {
    const r = Math.floor(rnd() * R);
    const c = Math.floor(rnd() * C);
    const [dr, dc] = dirs[Math.floor(rnd() * 4)];
    const nr = r + dr, nc = c + dc;
    if (nr < 0 || nr >= R || nc < 0 || nc >= C) continue;
    if (passages.has(edgeKey(r, c, nr, nc))) continue;
    passages.add(edgeKey(r, c, nr, nc));
    opened++;
  }

  // Build block grid (2-wide corridors)
  const W = CORRIDOR * C + (C + 1), H = CORRIDOR * R + (R + 1); // 3C+1, 3R+1
  const grid = new Uint8Array(W * H).fill(1); // 1 = wall
  for (let r = 0; r < R; r++) for (let c = 0; c < C; c++)
    for (let dz = 0; dz < CORRIDOR; dz++) for (let dx = 0; dx < CORRIDOR; dx++)
      grid[(STEP * r + 1 + dz) * W + (STEP * c + 1 + dx)] = 0;
  for (let r = 0; r < R; r++) for (let c = 0; c < C - 1; c++)
    if (passages.has(edgeKey(r, c, r, c + 1)))
      for (let dz = 0; dz < CORRIDOR; dz++) grid[(STEP * r + 1 + dz) * W + (STEP * c + 3)] = 0;
  for (let r = 0; r < R - 1; r++) for (let c = 0; c < C; c++)
    if (passages.has(edgeKey(r, c, r + 1, c)))
      for (let dx = 0; dx < CORRIDOR; dx++) grid[(STEP * r + 3) * W + (STEP * c + 1 + dx)] = 0;

  return { R, C, passages, grid, W, H, seed };
}

// Room (r,c) -> block cell [x, z] (top-left corner of its 2x2 open area)
export function roomCell(r, c) { return [STEP * c + 1, STEP * r + 1]; }

// Adjacent open rooms of room (r,c)
export function roomNeighbors(maze, r, c) {
  const out = [];
  const dirs = [[0, 1], [0, -1], [1, 0], [-1, 0]];
  for (const [dr, dc] of dirs) {
    const nr = r + dr, nc = c + dc;
    if (nr < 0 || nr >= maze.R || nc < 0 || nc >= maze.C) continue;
    if (maze.passages.has(edgeKey(r, c, nr, nc))) out.push([nr, nc]);
  }
  return out;
}

export { edgeKey };
