// Minecraft Maze — main orchestration, first-person controller, NPCs, HUD, UI.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { makeAtlas } from './textures.js';
import { generateMaze, roomNeighbors, roomCell } from './maze.js';
import { LEVELS, THEMES } from './levels.js';
import { buildWorld, buildSky, setAtlasTexture } from './world.js';
import { createCharacter, createCoin, createPortal, ParticleSystem } from './entities.js';
import { sfx } from './audio.js';

const HALF = 0.3, HEIGHT = 1.8, EYE = 1.62;
const WALK = 4.6, SPRINT = 7.4, JUMP = 6.4, GRAVITY = 20;

const canvas = document.getElementById('game');
const hud = document.getElementById('hud');
const minimapCanvas = document.getElementById('minimap');
const mctx = minimapCanvas.getContext('2d');

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.1, 900);
camera.rotation.order = 'YXZ';

// Post-processing
const composer = new EffectComposer(renderer);
composer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
composer.addPass(new RenderPass(scene, camera));
const bloomPass = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 1.0, 0.55, 0.6);
composer.addPass(bloomPass);
composer.addPass(new OutputPass());

// Atlas
const { texture: atlasTex } = makeAtlas();
setAtlasTexture(atlasTex);

// Lights (theme-tuned per level)
const hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 0.8);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffffff, 1.2);
scene.add(sun);
scene.add(new THREE.AmbientLight(0xffffff, 0.12));

// ----- Game state -----
const state = {
  mode: 'menu', // menu | playing | paused | complete | victory
  level: 0,
  coinsCollected: 0,
  coinsTotal: 0,
  levelTime: 0,
  totalTime: 0,
};

const input = { fwd: 0, strafe: 0, sprint: false, jump: false };
const keys = new Set();

let maze = null, theme = null, world = null, sky = null;
let OX = 0, OZ = 0;
let solid = new Set();
let coins = [], npcs = [], portal = null, portalUnlocked = false;
let burst = null, amb = null, swirl = null;

// Player
const player = { x: 0, y: 1, z: 0, vx: 0, vz: 0, vy: 0, yaw: 0, pitch: 0, onGround: true, bobPhase: 0, fov: 72 };

const clock = new THREE.Clock();
let orbitAngle = 0;

function cellCenterWorld(gx, gz) { return [gx + 0.5 - OX, gz + 0.5 - OZ]; }
function aabbBlocked(minX, minY, minZ, maxX, maxY, maxZ) {
  // convert world-space AABB into block coordinates, then test solid cells
  const x0 = Math.floor(minX + OX), x1 = Math.floor(maxX + OX - 1e-6);
  const y0 = Math.floor(minY), y1 = Math.floor(maxY - 1e-6);
  const z0 = Math.floor(minZ + OZ), z1 = Math.floor(maxZ + OZ - 1e-6);
  for (let bx = x0; bx <= x1; bx++) for (let by = y0; by <= y1; by++) for (let bz = z0; bz <= z1; bz++)
    if (solid.has(bx + ',' + by + ',' + bz)) return true;
  return false;
}

// ----- Build a level -----
function loadLevel(index) {
  const cfg = LEVELS[index];
  theme = THEMES[cfg.theme];
  maze = generateMaze(cfg.R, cfg.C, cfg.seed, cfg.braid);
  const { R, C } = maze;
  OX = (maze.W - 1) / 2;
  OZ = (maze.H - 1) / 2;

  // clear previous scene content
  scene.clear();
  scene.add(hemi); scene.add(sun); scene.add(camera);
  scene.add(new THREE.AmbientLight(0xffffff, 0.12));

  // theme lighting
  hemi.color.set(theme.hemiSky);
  hemi.groundColor.set(theme.hemiGround);
  hemi.intensity = theme.hemiInt;
  sun.color.set(theme.sun);
  sun.intensity = theme.sunInt;
  sun.position.set(...theme.sunPos);

  // fog
  scene.fog = new THREE.Fog(theme.fog, 6, theme.fogFar);
  scene.background = new THREE.Color(theme.skyHorizon);

  // pick coin rooms (exclude spawn/exit + neighbors)
  const exclude = new Set();
  const exRooms = [[0, 0], [R - 1, C - 1]];
  for (const [r, c] of exRooms) {
    exclude.add(r + ':' + c);
    for (const [nr, nc] of roomNeighbors(maze, r, c)) exclude.add(nr + ':' + nc);
  }
  const pool = [];
  for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) if (!exclude.has(r + ':' + c)) pool.push([r, c]);
  // deterministic shuffle
  const rnd = (() => { let s = cfg.seed ^ 0x9e3779b9; return () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; }; })();
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  const coinRooms = pool.slice(0, cfg.coins);

  // build world (decorations avoid coin/spawn/exit rooms)
  const avoid = new Set([...exclude]);
  for (const [r, c] of coinRooms) avoid.add(r + ':' + c);
  world = buildWorld(theme, maze, avoid);
  solid = world.solid;
  world.group.position.set(-OX, 0, -OZ); // center the block mesh to match world coords
  scene.add(world.group);

  // sky
  sky = buildSky(theme);
  scene.add(sky.group);

  // particles
  burst = new ParticleSystem(scene, 600, { size: 0.2, gravity: 2, drag: 1.2 });
  amb = new ParticleSystem(scene, 900, { size: 0.14, gravity: theme.particle === 'snow' ? -2.5 : 0.5, drag: 0.2 });
  swirl = new ParticleSystem(scene, 500, { size: 0.16, gravity: 0, drag: 0 });

  // coins
  coins = [];
  for (const [r, c] of coinRooms) {
    const g = createCoin();
    const [x, z] = cellCenterWorld(...roomCell(r, c));
    g.position.set(x, 1.7, z);
    Object.assign(g.userData, { r, c, x, z, spinPhase: Math.random() * 6 });
    scene.add(g);
    coins.push(g);
  }
  state.coinsCollected = 0;
  state.coinsTotal = coins.length;

  // portal at exit room (diagonal corner)
  const [ex, ez] = cellCenterWorld(...roomCell(R - 1, C - 1));
  portal = createPortal(theme.accent);
  portal.position.set(ex, 0, ez);
  portalUnlocked = false;
  scene.add(portal);

  // NPCs
  npcs = [];
  const npcRooms = new Set();
  const openRooms = pool.filter(([r, c]) => !avoid.has(r + ':' + c));
  for (let i = 0; i < cfg.npcs; i++) {
    if (!openRooms.length) break;
    const idx = Math.floor(rnd() * openRooms.length);
    const [r, c] = openRooms.splice(idx, 1)[0];
    npcRooms.add(r + ':' + c);
    const chr = createCharacter(i);
    const [x, z] = cellCenterWorld(...roomCell(r, c));
    chr.position.set(x, 1, z);
    scene.add(chr);
    npcs.push({
      group: chr, parts: chr.userData.parts,
      r, c, pr: r, pc: c, nr: r, nc: c, progress: 1,
      speed: 2.0 + Math.random() * 0.8, phase: Math.random() * 6,
    });
  }

  // player spawn at room (0,0), facing maze center
  const [sx, sz] = cellCenterWorld(...roomCell(0, 0));
  player.x = sx; player.y = 1; player.z = sz; player.vx = 0; player.vz = 0; player.vy = 0; player.onGround = true;
  player.yaw = Math.atan2(-sx, -sz); // face toward center
  player.pitch = 0;

  state.levelTime = 0;
  updateHUD();
}

// ----- Player movement -----
function movePlayer(dt) {
  const spd = input.sprint ? SPRINT : WALK;
  const sinY = Math.sin(player.yaw), cosY = Math.cos(player.yaw);
  // forward (into screen when yaw=0 -> -Z), right
  const fwdX = -sinY, fwdZ = -cosY;
  const rightX = cosY, rightZ = -sinY;
  let wx = fwdX * input.fwd + rightX * input.strafe;
  let wz = fwdZ * input.fwd + rightZ * input.strafe;
  const len = Math.hypot(wx, wz);
  if (len > 0) { wx /= len; wz /= len; }

  // acceleration toward wish velocity
  const accel = player.onGround ? 14 : 5;
  player.vx += (wx * spd - player.vx) * Math.min(1, accel * dt);
  player.vz += (wz * spd - player.vz) * Math.min(1, accel * dt);

  // horizontal collision (X then Z)
  let nx = player.x + player.vx * dt;
  if (aabbBlocked(nx - HALF, player.y, player.z - HALF, nx + HALF, player.y + HEIGHT, player.z + HALF)) {
    if (player.vx > 0) nx = Math.floor(nx + HALF) - HALF - 1e-4;
    else nx = Math.floor(nx - HALF) + 1 + HALF + 1e-4;
    player.vx = 0;
  }
  player.x = nx;

  let nz = player.z + player.vz * dt;
  if (aabbBlocked(player.x - HALF, player.y, nz - HALF, player.x + HALF, player.y + HEIGHT, nz + HALF)) {
    if (player.vz > 0) nz = Math.floor(nz + HALF) - HALF - 1e-4;
    else nz = Math.floor(nz - HALF) + 1 + HALF + 1e-4;
    player.vz = 0;
  }
  player.z = nz;

  // vertical (flat floor at y=1)
  if (input.jump && player.onGround) {
    player.vy = JUMP;
    player.onGround = false;
    sfx.jump();
  }
  if (!player.onGround) {
    player.y += player.vy * dt;
    player.vy -= GRAVITY * dt;
    if (player.y <= 1) { player.y = 1; player.vy = 0; player.onGround = true; }
  }

  // head bob
  const hSpeed = Math.hypot(player.vx, player.vz);
  player.bobPhase += hSpeed * dt * 2.2;
  const bobAmt = Math.min(1, hSpeed / 2);
  const bobY = Math.sin(player.bobPhase) * 0.045 * bobAmt;

  camera.position.set(player.x, player.y + EYE + bobY, player.z);
  camera.rotation.y = player.yaw;
  camera.rotation.x = player.pitch;

  // sprint FOV
  const targetFov = input.sprint && hSpeed > 2 ? 80 : 72;
  player.fov += (targetFov - player.fov) * Math.min(1, 8 * dt);
  if (Math.abs(camera.fov - player.fov) > 0.05) { camera.fov = player.fov; camera.updateProjectionMatrix(); }
}

// ----- NPC update -----
function updateNPCs(dt, t) {
  for (const npc of npcs) {
    npc.progress += npc.speed * dt / 2;
    if (npc.progress >= 1) {
      npc.pr = npc.r; npc.pc = npc.c;
      npc.r = npc.nr; npc.c = npc.nc;
      let nbs = roomNeighbors(maze, npc.r, npc.c).filter(([nr, nc]) => !world.decorRooms.has(nr + ':' + nc));
      if (nbs.length > 1) nbs = nbs.filter(([nr, nc]) => !(nr === npc.pr && nc === npc.pc));
      if (!nbs.length) nbs = roomNeighbors(maze, npc.r, npc.c).filter(([nr, nc]) => !world.decorRooms.has(nr + ':' + nc));
      if (!nbs.length) nbs = roomNeighbors(maze, npc.r, npc.c);
      const [nr, nc] = nbs[Math.floor(Math.random() * nbs.length)];
      npc.nr = nr; npc.nc = nc; npc.progress = 0;
    }
    const [ax, az] = cellCenterWorld(...roomCell(npc.r, npc.c));
    const [bx, bz] = cellCenterWorld(...roomCell(npc.nr, npc.nc));
    const x = ax + (bx - ax) * npc.progress;
    const z = az + (bz - az) * npc.progress;
    npc.group.position.set(x, 1, z);
    npc.group.rotation.y = Math.atan2(bx - ax, bz - az);
    npc.phase += dt * npc.speed * 3.6;
    const sw = Math.sin(npc.phase) * 0.65;
    npc.parts.armL.rotation.x = sw; npc.parts.armR.rotation.x = -sw;
    npc.parts.legL.rotation.x = -sw; npc.parts.legR.rotation.x = sw;
    npc.group.position.y = 1 + Math.abs(Math.sin(npc.phase)) * 0.035;
  }
}

// ----- Coins / portal -----
function updateCoins(dt, t) {
  const eye = camera.position;
  for (const c of coins) {
    if (c.userData.collected) continue;
    c.userData.spin.rotation.y = c.userData.spinPhase + t * 4;
    c.position.y = 1.7 + Math.sin(t * 2 + c.userData.spinPhase) * 0.12;
    const dx = eye.x - c.userData.x, dy = eye.y - c.position.y, dz = eye.z - c.userData.z;
    if (dx * dx + dy * dy + dz * dz < 1.3 * 1.3) {
      c.userData.collected = true;
      c.visible = false;
      state.coinsCollected++;
      burst.burst(c.userData.x, c.position.y, c.userData.z, 26, '#ffd24a', 3.4, 0.8);
      burst.burst(c.userData.x, c.position.y, c.userData.z, 8, '#fff3b0', 2, 0.5);
      sfx.coin();
      if (state.coinsCollected >= state.coinsTotal) unlockPortal();
      updateHUD();
    }
  }
  if (portal) portal.userData.update(dt, t);
}

function unlockPortal() {
  if (portalUnlocked) return;
  portalUnlocked = true;
  portal.userData.setUnlocked(true);
  sfx.unlock();
  document.getElementById('hint').textContent = '★ Выход открыт! Найди портал! ★';
  document.getElementById('hint').classList.add('flash');
}

// ----- Ambient particles -----
function updateAmbient(dt) {
  const type = theme.particle;
  if (!type || Math.random() > 0.5) { amb.update(dt); return; }
  const p = camera.position;
  const r = 12;
  const n = type === 'snow' ? 3 : 2;
  for (let i = 0; i < n; i++) {
    const x = p.x + (Math.random() - 0.5) * r * 2;
    const z = p.z + (Math.random() - 0.5) * r * 2;
    const y = p.y + (type === 'snow' ? 8 : (Math.random() - 0.5) * 8);
    if (type === 'snow') amb.spawn(x, y, z, (Math.random() - 0.5) * 0.6, -1.2 - Math.random(), (Math.random() - 0.5) * 0.6, 6, theme.particleColor);
    else if (type === 'embers') amb.spawn(x, y, z, (Math.random() - 0.5) * 0.4, 0.8 + Math.random(), (Math.random() - 0.5) * 0.4, 4, theme.particleColor);
    else amb.spawn(x, y, z, (Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 0.4, (Math.random() - 0.5) * 0.8, 5, theme.particleColor);
  }
  amb.update(dt);
}

// ----- Portal swirl particles -----
function updateSwirl(dt, t) {
  if (!portal || !portalUnlocked) { swirl.update(dt); return; }
  const p = portal.position;
  for (let i = 0; i < 3; i++) {
    const a = t * 1.6 + Math.random() * Math.PI * 2;
    const rad = 0.9;
    swirl.spawn(p.x + Math.cos(a) * rad, 1.2 + Math.random() * 3.2, p.z + Math.sin(a) * rad, -Math.sin(a) * 1.2, 1.4, Math.cos(a) * 1.2, 1.2, theme.accent);
  }
  swirl.update(dt);
}

// ----- Orbit camera (menu/complete/victory) -----
function updateOrbit(dt) {
  orbitAngle += dt * 0.14;
  if (camera.fov !== 72) { camera.fov = 72; camera.updateProjectionMatrix(); }
  const rad = Math.max(maze.W, maze.H) * 0.62 + 6;
  const h = Math.max(maze.W, maze.H) * 0.8 + 5;
  camera.position.set(Math.cos(orbitAngle) * rad, h, Math.sin(orbitAngle) * rad);
  camera.lookAt(0, 0.5, 0);
}

// ----- Minimap -----
function drawMinimap(t) {
  const { W, H } = maze;
  const size = 168;
  const s = Math.floor(Math.min(size / W, size / H));
  const dw = W * s, dh = H * s;
  mctx.clearRect(0, 0, minimapCanvas.width, minimapCanvas.height);
  mctx.fillStyle = 'rgba(10,12,20,0.72)';
  mctx.fillRect(0, 0, minimapCanvas.width, minimapCanvas.height);
  const ox = (minimapCanvas.width - dw) / 2, oy = (minimapCanvas.height - dh) / 2;
  const wallCol = 'rgba(90,96,112,0.9)';
  const floorCol = 'rgba(40,46,60,0.55)';
  for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) {
    if (maze.grid[z * W + x] === 1) mctx.fillStyle = wallCol;
    else mctx.fillStyle = floorCol;
    mctx.fillRect(ox + x * s, oy + z * s, s, s);
  }
  const px = (wx) => ox + (wx + OX - 0.5) * s;   // world -> minimap x
  const pz = (wz) => oy + (wz + OZ - 0.5) * s;   // world -> minimap y
  // coins
  mctx.fillStyle = '#ffd24a';
  for (const c of coins) {
    if (c.userData.collected) continue;
    mctx.fillRect(px(c.userData.x) - s / 2, pz(c.userData.z) - s / 2, s, s);
  }
  // exit
  const [ex, ez] = cellCenterWorld(...roomCell(maze.R - 1, maze.C - 1));
  const pulse = 0.5 + 0.5 * Math.sin(t * 5);
  mctx.fillStyle = portalUnlocked ? theme.accent : 'rgba(150,150,170,0.8)';
  mctx.beginPath();
  mctx.arc(px(ex), pz(ez), s * (1.4 + pulse), 0, 7);
  mctx.fill();
  // NPCs
  mctx.fillStyle = '#8fd8ff';
  for (const npc of npcs) {
    mctx.beginPath();
    mctx.arc(px(npc.group.position.x), pz(npc.group.position.z), s * 0.8, 0, 7);
    mctx.fill();
  }
  // player
  mctx.fillStyle = '#ffffff';
  mctx.beginPath();
  mctx.arc(px(player.x), pz(player.z), Math.max(2.5, s * 1.1), 0, 7);
  mctx.fill();
}

// ----- HUD -----
function fmt(t) {
  const m = Math.floor(t / 60), s = Math.floor(t % 60);
  return m + ':' + String(s).padStart(2, '0');
}
function updateHUD() {
  document.getElementById('coins').textContent = state.coinsCollected + ' / ' + state.coinsTotal;
  document.getElementById('level').textContent = 'Уровень ' + (state.level + 1) + ' — ' + theme.name;
  if (state.coinsCollected >= state.coinsTotal) {
    const el = document.getElementById('hint');
    el.textContent = '★ Выход открыт! Найди портал! ★';
    el.classList.add('flash');
  }
}

// ----- UI screens -----
const $ = (id) => document.getElementById(id);
function show(id) { $(id).classList.remove('hidden'); }
function hide(id) { $(id).classList.add('hidden'); }
function hideAll() { ['menu', 'pause', 'complete', 'victory'].forEach(hide); }

function setMode(mode) {
  state.mode = mode;
  hideAll();
  hud.classList.toggle('hidden', !(mode === 'playing' || mode === 'paused'));
  if (mode === 'menu') show('menu');
  else if (mode === 'paused') show('pause');
  else if (mode === 'complete') show('complete');
  else if (mode === 'victory') show('victory');
}

function enterPlay() {
  sfx.init();
  hideAll();
  hud.classList.remove('hidden');
  setMode('playing');
  try {
    const p = canvas.requestPointerLock();
    if (p && typeof p.catch === 'function') p.catch(() => {});
  } catch (e) { /* mobile / headless: no pointer lock */ }
}

function startGame() { enterPlay(); }

function nextLevel() {
  state.totalTime += state.levelTime;
  if (state.level + 1 < LEVELS.length) {
    state.level++;
    loadLevel(state.level);
    enterPlay();
  } else {
    document.getElementById('victory-time').textContent = fmt(state.totalTime + state.levelTime);
    setMode('victory');
  }
}

// ----- Input -----
document.addEventListener('keydown', (e) => {
  keys.add(e.code);
  if (e.code === 'KeyM') { toggleMute(); return; }
  if (state.mode !== 'playing') return;
  if (e.code === 'KeyW' || e.code === 'ArrowUp') input.fwd = 1;
  if (e.code === 'KeyS' || e.code === 'ArrowDown') input.fwd = -1;
  if (e.code === 'KeyA' || e.code === 'ArrowLeft') input.strafe = -1;
  if (e.code === 'KeyD' || e.code === 'ArrowRight') input.strafe = 1;
  if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') input.sprint = true;
  if (e.code === 'Space') { input.jump = true; e.preventDefault(); }
});
document.addEventListener('keyup', (e) => {
  keys.delete(e.code);
  if (e.code === 'KeyW' || e.code === 'ArrowUp') input.fwd = 0;
  if (e.code === 'KeyS' || e.code === 'ArrowDown') input.fwd = 0;
  if (e.code === 'KeyA' || e.code === 'ArrowLeft') input.strafe = 0;
  if (e.code === 'KeyD' || e.code === 'ArrowRight') input.strafe = 0;
  if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') input.sprint = false;
  if (e.code === 'Space') input.jump = false;
});

document.addEventListener('mousemove', (e) => {
  if (document.pointerLockElement === canvas && state.mode === 'playing') {
    const sens = 0.0023;
    player.yaw -= e.movementX * sens;
    player.pitch -= e.movementY * sens;
    player.pitch = Math.max(-1.5, Math.min(1.5, player.pitch));
  }
});

let pointerLocked = false;
document.addEventListener('pointerlockchange', () => {
  if (document.pointerLockElement === canvas) {
    pointerLocked = true;
    if (state.mode === 'menu' || state.mode === 'complete' || state.mode === 'paused') setMode('playing');
  } else {
    if (pointerLocked && state.mode === 'playing') setMode('paused');
    pointerLocked = false;
  }
});

// buttons
$('play-btn').addEventListener('click', startGame);
$('resume-btn').addEventListener('click', startGame);
$('next-btn').addEventListener('click', nextLevel);
$('replay-btn').addEventListener('click', () => { state.level = 0; state.totalTime = 0; loadLevel(0); startGame(); });
$('mute-btn').addEventListener('click', toggleMute);

let muted = false;
function toggleMute() {
  muted = !muted;
  sfx.setMuted(muted);
  $('mute-btn').textContent = muted ? '🔇' : '🔊';
}

// Touch controls (simple)
let touchMove = { x: 0, z: 0 }, touchLook = null;
const joy = $('joystick'), joyKnob = $('joystick-knob');
const lookArea = $('look-area');
let joyId = null, lookId = null;

lookArea.addEventListener('touchstart', (e) => {
  lookId = e.changedTouches[0].identifier;
  touchLook = { x: e.changedTouches[0].clientX, y: e.changedTouches[0].clientY };
  if (state.mode === 'menu' || state.mode === 'complete' || state.mode === 'victory') startGame();
}, { passive: true });
lookArea.addEventListener('touchmove', (e) => {
  for (const t of e.changedTouches) if (t.identifier === lookId) {
    if (touchLook) {
      player.yaw -= (t.clientX - touchLook.x) * 0.004;
      player.pitch -= (t.clientY - touchLook.y) * 0.004;
      player.pitch = Math.max(-1.5, Math.min(1.5, player.pitch));
    }
    touchLook = { x: t.clientX, y: t.clientY };
  }
}, { passive: true });
lookArea.addEventListener('touchend', (e) => {
  for (const t of e.changedTouches) if (t.identifier === lookId) { lookId = null; touchLook = null; }
});
joy.addEventListener('touchstart', (e) => {
  joyId = e.changedTouches[0].identifier;
}, { passive: true });
joy.addEventListener('touchmove', (e) => {
  for (const t of e.changedTouches) if (t.identifier === joyId) {
    const rect = joy.getBoundingClientRect();
    const cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
    let dx = t.clientX - cx, dy = t.clientY - cy;
    const max = rect.width / 2;
    const len = Math.hypot(dx, dy);
    if (len > max) { dx *= max / len; dy *= max / len; }
    joyKnob.style.transform = `translate(${dx}px,${dy}px)`;
    touchMove.z = -dy / max; // up = forward
    touchMove.x = dx / max;
  }
}, { passive: true });
joy.addEventListener('touchend', (e) => {
  for (const t of e.changedTouches) if (t.identifier === joyId) {
    joyId = null; touchMove = { x: 0, z: 0 };
    joyKnob.style.transform = 'translate(0,0)';
  }
});

// ----- Resize -----
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
});

// ----- Error surface -----
window.addEventListener('error', (e) => {
  const el = $('error');
  el.classList.remove('hidden');
  const st = e.error && e.error.stack ? e.error.stack.split('\n').slice(0, 4).join(' | ') : '';
  $('error-text').textContent = 'Ошибка: ' + (e.message || e.type) + ' ' + st;
});
window.addEventListener('unhandledrejection', (e) => {
  const el = $('error');
  el.classList.remove('hidden');
  $('error-text').textContent = 'Ошибка: ' + (e.reason && e.reason.message ? e.reason.message : e.reason);
});

// ----- Main loop -----
let frameCount = 0;
const maxFrames = new URLSearchParams(location.search).get('frames');
function animate() {
  if (maxFrames !== null && frameCount >= +maxFrames) {
    document.body.setAttribute('data-rendered', '1');
    document.body.setAttribute('data-px', player.x.toFixed(2));
    document.body.setAttribute('data-py', player.y.toFixed(2));
    document.body.setAttribute('data-pz', player.z.toFixed(2));
    return;
  }
  frameCount++;
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;

  if (state.mode === 'playing') {
    if (joyId !== null) { input.strafe = touchMove.x; input.fwd = touchMove.z; }
    movePlayer(dt);
    updateNPCs(dt, t);
    updateCoins(dt, t);
    state.levelTime += dt;
    // portal touch -> complete
    if (portal && portalUnlocked) {
      const [ex, ez] = [portal.position.x, portal.position.z];
      const dx = player.x - ex, dz = player.z - ez;
      if (dx * dx + dz * dz < 1.4 * 1.4) {
        sfx.complete();
        state.totalTime += state.levelTime;
        document.getElementById('complete-stats').textContent =
          `Монеты ${state.coinsCollected}/${state.coinsTotal} · Время ${fmt(state.levelTime)}`;
        if (state.level + 1 >= LEVELS.length) $('next-btn').textContent = 'Забрать трофей 🏆';
        else $('next-btn').textContent = 'Следующий уровень →';
        document.exitPointerLock();
        setMode('complete');
      }
    }
  } else {
    // menu / complete / victory / paused orbit
    updateOrbit(dt);
    updateNPCs(dt, t);
    portal.userData.update(dt, t);
  }

  updateAmbient(dt);
  updateSwirl(dt, t);
  burst.update(dt);

  // clouds drift
  if (sky && sky.clouds) sky.clouds.position.x += dt * 0.6;

  // timer text
  if (state.mode === 'playing') {
    document.getElementById('time').textContent = fmt(state.levelTime);
  }

  drawMinimap(t);
  composer.render();
}

// ----- Boot -----
const startLevel = parseInt(new URLSearchParams(location.search).get('level') || '0', 10) || 0;
loadLevel(Math.min(startLevel, LEVELS.length - 1));
if (location.search.includes('play')) enterPlay();
else setMode('menu');
document.body.setAttribute('data-ready', '1');
if (!location.search.includes('static')) animate();
