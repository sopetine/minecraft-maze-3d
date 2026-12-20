// Builds the voxel world: merged block mesh, theme decorations, wall lanterns, sky.
import * as THREE from 'three';
import { T, tileUV } from './textures.js';
import { roomNeighbors, roomCell } from './maze.js';
import { hash2 } from './util.js';

// Face table: normal + 4 corners [x,y,z, px, py] in (a,b,c,d) winding order.
const FACES = [
  { dx: 0, dy: 1, dz: 0, c: [[0, 1, 1, 0, 0], [1, 1, 1, 16, 0], [1, 1, 0, 16, 16], [0, 1, 0, 0, 16]] },   // +Y
  { dx: 0, dy: -1, dz: 0, c: [[0, 0, 0, 0, 0], [1, 0, 0, 16, 0], [1, 0, 1, 16, 16], [0, 0, 1, 0, 16]] },   // -Y
  { dx: 1, dy: 0, dz: 0, c: [[1, 0, 1, 0, 16], [1, 0, 0, 16, 16], [1, 1, 0, 16, 0], [1, 1, 1, 0, 0]] },    // +X
  { dx: -1, dy: 0, dz: 0, c: [[0, 0, 0, 0, 16], [0, 0, 1, 16, 16], [0, 1, 1, 16, 0], [0, 1, 0, 0, 0]] },   // -X
  { dx: 0, dy: 0, dz: 1, c: [[0, 0, 1, 0, 16], [1, 0, 1, 16, 16], [1, 1, 1, 16, 0], [0, 1, 1, 0, 0]] },    // +Z
  { dx: 0, dy: 0, dz: -1, c: [[1, 0, 0, 0, 16], [0, 0, 0, 16, 16], [0, 1, 0, 16, 0], [1, 1, 0, 0, 0]] },   // -Z
];

function meshCells(cells, tileFn, atlasTex) {
  const pos = [], nrm = [], uvs = [], idx = [];
  for (const k of cells) {
    const p = k.split(',');
    const x = +p[0], y = +p[1], z = +p[2];
    for (const f of FACES) {
      const nk = (x + f.dx) + ',' + (y + f.dy) + ',' + (z + f.dz);
      if (cells.has(nk)) continue;
      const { u0, v0, u1, v1 } = tileUV(tileFn(x, y, z));
      const base = pos.length / 3;
      for (const [cx, cy, cz, px, py] of f.c) {
        pos.push(x + cx, y + cy, z + cz);
        nrm.push(f.dx, f.dy, f.dz);
        uvs.push(u0 + (px / 16) * (u1 - u0), v0 + (py / 16) * (v1 - v0));
      }
      idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

// Decorations placed in dead-end rooms (2x2 area at (bx,bz)..(bx+1,bz+1)).
// Each builder returns cells as [x, y, z, tile].
const DECOR = {
  oak: (bx, bz) => [
    [bx, 1, bz, T.OAK_LOG], [bx, 2, bz, T.OAK_LOG], [bx, 3, bz, T.OAK_LOG],
    [bx, 4, bz, T.LEAVES], [bx + 1, 4, bz, T.LEAVES], [bx, 4, bz + 1, T.LEAVES], [bx + 1, 4, bz + 1, T.LEAVES],
    [bx, 5, bz, T.LEAVES], [bx + 1, 5, bz, T.LEAVES], [bx, 5, bz + 1, T.LEAVES], [bx + 1, 5, bz + 1, T.LEAVES],
    [bx, 6, bz, T.LEAVES],
  ],
  cactus: (bx, bz) => [
    [bx, 1, bz, T.CACTUS_SIDE], [bx, 2, bz, T.CACTUS_SIDE], [bx, 3, bz, T.CACTUS_TOP],
    [bx + 1, 1, bz + 1, T.CACTUS_SIDE], [bx + 1, 2, bz + 1, T.CACTUS_SIDE], [bx + 1, 3, bz + 1, T.CACTUS_TOP],
  ],
  spruce: (bx, bz) => [
    [bx, 1, bz, T.SPRUCE_LOG], [bx, 2, bz, T.SPRUCE_LOG], [bx, 3, bz, T.SPRUCE_LOG], [bx, 4, bz, T.SPRUCE_LOG],
    [bx, 5, bz, T.SPRUCE_LEAVES], [bx + 1, 5, bz, T.SPRUCE_LEAVES], [bx, 5, bz + 1, T.SPRUCE_LEAVES], [bx + 1, 5, bz + 1, T.SPRUCE_LEAVES],
    [bx, 6, bz, T.SPRUCE_LEAVES], [bx + 1, 6, bz, T.SPRUCE_LEAVES], [bx, 6, bz + 1, T.SPRUCE_LEAVES], [bx + 1, 6, bz + 1, T.SPRUCE_LEAVES],
    [bx, 7, bz, T.SPRUCE_LEAVES],
  ],
  nether: (bx, bz) => [
    [bx, 1, bz, T.NETHERRACK], [bx, 2, bz, T.NETHERRACK], [bx, 3, bz, T.GLOWSTONE],
    [bx + 1, 1, bz + 1, T.NETHERRACK], [bx + 1, 2, bz + 1, T.NETHERRACK], [bx + 1, 3, bz + 1, T.GLOWSTONE],
  ],
  chorus: (bx, bz) => [
    [bx, 1, bz, T.PURPUR], [bx, 2, bz, T.PURPUR], [bx, 3, bz, T.PURPUR],
    [bx + 1, 1, bz + 1, T.PURPUR], [bx + 1, 2, bz + 1, T.END_STONE],
  ],
};

export function buildWorld(theme, maze, avoidRooms) {
  const { grid, W, H } = maze;
  const solid = new Set();
  const decMap = new Map(); // "x,y,z" -> tile for decorations
  const decorRooms = new Set(); // "r:c"

  // Floor everywhere
  for (let x = 0; x < W; x++) for (let z = 0; z < H; z++) solid.add(x + ',0,' + z);
  // Walls: 3 high where grid == 1
  for (let x = 0; x < W; x++) for (let z = 0; z < H; z++) {
    if (grid[z * W + x] === 1) {
      solid.add(x + ',1,' + z);
      solid.add(x + ',2,' + z);
      solid.add(x + ',3,' + z);
    }
  }

  // Decorations in dead-end rooms (not used by coins/spawn/exit)
  const deadEnds = [];
  for (let r = 0; r < maze.R; r++) for (let c = 0; c < maze.C; c++) {
    if (roomNeighbors(maze, r, c).length === 1) deadEnds.push([r, c]);
  }
  let placed = 0;
  const decorBudget = Math.min(deadEnds.length, Math.floor(deadEnds.length * 0.6));
  const builder = DECOR[theme.decor] || DECOR.oak;
  for (const [r, c] of deadEnds) {
    if (placed >= decorBudget) break;
    const rk = r + ':' + c;
    if (avoidRooms.has(rk)) continue;
    const [bx, bz] = roomCell(r, c);
    // hash gate so it isn't every dead-end
    if (hash2(bx, bz) % 100 < 40) continue;
    for (const [x, y, z, tile] of builder(bx, bz)) {
      const k = x + ',' + y + ',' + z;
      decMap.set(k, tile);
      solid.add(k);
    }
    decorRooms.add(rk);
    placed++;
  }

  // Floor tile with occasional variation
  const floorTile = (x, z) => (hash2(x, z) % 100 < 14 ? theme.floorAlt : theme.floor);
  const tileFn = (x, y, z) => {
    const dk = x + ',' + y + ',' + z;
    if (decMap.has(dk)) return decMap.get(dk);
    if (y === 0) return floorTile(x, z);
    if (y === 3) return theme.cap;
    return theme.wall;
  };

  const geometry = meshCells(solid, tileFn, null);
  const material = new THREE.MeshLambertMaterial({ map: _atlasTex });
  const worldMesh = new THREE.Mesh(geometry, material);

  const group = new THREE.Group();
  group.add(worldMesh);
  group.add(buildLanterns(maze, solid, theme));

  return { solid, group, decorRooms, worldMesh };
}

// Wall lanterns (instanced glowing cubes) mounted against walls.
function buildLanterns(maze, solid, theme) {
  const { grid, W, H } = maze;
  const positions = [];
  for (let x = 1; x < W - 1; x++) for (let z = 1; z < H - 1; z++) {
    if (grid[z * W + x] === 1) continue;
    if (hash2(x, z) % 11 !== 0) continue;
    // find an adjacent wall to mount on
    const side = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (const [dx, dz] of side) {
      if (grid[(z + dz) * W + (x + dx)] === 1) {
        positions.push(x + 0.5 + dx * 0.38, 2.35, z + 0.5 + dz * 0.38);
        break;
      }
    }
  }
  const count = positions.length / 3;
  const geo = new THREE.BoxGeometry(0.28, 0.28, 0.28);
  const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(theme.accent), toneMapped: false });
  mat.color.multiplyScalar(2.2);
  const inst = new THREE.InstancedMesh(geo, mat, count);
  const m = new THREE.Matrix4();
  for (let i = 0; i < count; i++) {
    m.setPosition(positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]);
    inst.setMatrixAt(i, m);
  }
  inst.instanceMatrix.needsUpdate = true;
  inst.userData.lanternMat = mat;
  return inst;
}

// Shared atlas texture (built once). Kept as a lazily-created global.
let _atlasTex = null;
export function setAtlasTexture(tex) { _atlasTex = tex; }

// ---- Sky ----
export function buildSky(theme) {
  const group = new THREE.Group();
  const skyGeo = new THREE.SphereGeometry(400, 24, 16);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      topColor: { value: new THREE.Color(theme.skyTop) },
      bottomColor: { value: new THREE.Color(theme.skyHorizon) },
      offset: { value: 10 },
      exponent: { value: 0.6 },
    },
    vertexShader: `
      varying vec3 vWorldPosition;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPosition = wp.xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 topColor; uniform vec3 bottomColor; uniform float offset; uniform float exponent;
      varying vec3 vWorldPosition;
      void main() {
        float h = normalize(vWorldPosition + vec3(0.0, offset, 0.0)).y;
        gl_FragColor = vec4(mix(bottomColor, topColor, max(pow(max(h, 0.0), exponent), 0.0)), 1.0);
      }`,
  });
  const sky = new THREE.Mesh(skyGeo, skyMat);
  group.add(sky);

  // Sun / glow orb
  const sun = new THREE.Mesh(
    new THREE.SphereGeometry(9, 16, 16),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(theme.sun).multiplyScalar(3.0), toneMapped: false, fog: false })
  );
  const d = new THREE.Vector3(...theme.sunPos).normalize().multiplyScalar(340);
  sun.position.copy(d);
  group.add(sun);

  // Stars for dark themes
  if (theme.night) {
    const n = theme.particle === 'spores' ? 900 : 500;
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const v = new THREE.Vector3().randomDirection().multiplyScalar(340 + Math.random() * 40);
      arr[i * 3] = v.x; arr[i * 3 + 1] = Math.abs(v.y) * 0.9 + 10; arr[i * 3 + 2] = v.z;
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    const sm = new THREE.PointsMaterial({ color: '#cfe0ff', size: 1.4, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.9, toneMapped: false });
    group.add(new THREE.Points(sg, sm));
  }

  // Clouds for day themes
  const clouds = new THREE.Group();
  if (!theme.night) {
    const cloudMat = new THREE.MeshLambertMaterial({ color: '#ffffff', transparent: true, opacity: 0.92, fog: false, emissive: '#ffffff', emissiveIntensity: 0.15 });
    const rnd = (s) => { let a = s; return () => { a = (a * 16807) % 2147483647; return a / 2147483647; }; };
    const r = rnd(12345);
    for (let i = 0; i < 10; i++) {
      const c = new THREE.Group();
      const w = 6 + r() * 10;
      const n = 3 + Math.floor(r() * 3);
      for (let j = 0; j < n; j++) {
        const b = new THREE.Mesh(new THREE.BoxGeometry(w * (0.5 + r() * 0.5), 1.2 + r(), w * (0.4 + r() * 0.4)), cloudMat);
        b.position.set((j - n / 2) * w * 0.5, r() * 0.8, (r() - 0.5) * 4);
        c.add(b);
      }
      c.position.set((r() - 0.5) * 520, 70 + r() * 40, (r() - 0.5) * 520);
      clouds.add(c);
    }
  }
  group.add(clouds);

  return { group, clouds, sun };
}
