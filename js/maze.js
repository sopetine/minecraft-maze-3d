// Maze generation: recursive backtracker + "braiding" (extra loops) so there
// are MANY routes through the maze (good for coin collecting), not just one path.
import { mulberry32 } from './util.js';

// Rooms are addressed by (r, c). Block grid is 2*C+1 by 2*R+1 with
// rooms at odd coordinates and wall segments at even coordinates.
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

  // Build block grid
  const W = 2 * C + 1, H = 2 * R + 1;
  const grid = new Uint8Array(W * H).fill(1); // 1 = wall
  for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) grid[(2 * r + 1) * W + (2 * c + 1)] = 0;
  for (let r = 0; r < R; r++) for (let c = 0; c < C - 1; c++)
    if (passages.has(edgeKey(r, c, r, c + 1))) grid[(2 * r + 1) * W + (2 * c + 2)] = 0;
  for (let r = 0; r < R - 1; r++) for (let c = 0; c < C; c++)
    if (passages.has(edgeKey(r, c, r + 1, c))) grid[(2 * r + 2) * W + (2 * c + 1)] = 0;

  return { R, C, passages, grid, W, H, seed };
}

// Room (r,c) -> block cell [x, z] (open floor)
export function roomCell(r, c) { return [2 * c + 1, 2 * r + 1]; }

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
