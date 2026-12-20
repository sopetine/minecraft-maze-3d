// Minecraft heroes (NPCs), coins, exit portal, and particle systems.
import * as THREE from 'three';
import { hexRgb } from './util.js';

// ---------- Character models ----------
const SKINS = [
  { hair: '#3a2a18', skin: '#c69a6d', shirt: '#2e7fb8', pants: '#4a3a2a', shoes: '#3a3a3a', eye: '#4a5aa8' }, // Steve
  { hair: '#d8762a', skin: '#e0ac7f', shirt: '#4fa84f', pants: '#7a5a3a', shoes: '#5a4a3a', eye: '#4a7a4a' }, // Alex
  { hair: '#5a4230', skin: '#d7a96a', shirt: '#8a6a4a', pants: '#6a523a', shoes: '#4a3a2a', eye: '#6a4a2a', villager: true }, // Villager
  { hair: '#1a1a22', skin: '#c69a6d', shirt: '#a83a3a', pants: '#3a3a4a', shoes: '#2a2a2a', eye: '#8a2a2a' }, // Warrior
];

function makeFaceTexture(skin) {
  const c = document.createElement('canvas');
  c.width = 8; c.height = 8;
  const g = c.getContext('2d');
  const px = (x, y, col) => { g.fillStyle = col; g.fillRect(x, y, 1, 1); };
  // background skin
  g.fillStyle = skin.skin; g.fillRect(0, 0, 8, 8);
  // hair fringe
  g.fillStyle = skin.hair; g.fillRect(0, 0, 8, 2);
  g.fillRect(0, 0, 1, 4); g.fillRect(7, 0, 1, 4);
  if (skin.villager) {
    // unibrow + big nose
    g.fillStyle = skin.hair; g.fillRect(2, 2, 4, 1);
    g.fillStyle = shade(skin.skin, -0.15); g.fillRect(3, 3, 2, 3);
  } else {
    // eyes
    g.fillStyle = '#ffffff'; g.fillRect(1, 3, 2, 1); g.fillRect(5, 3, 2, 1);
    g.fillStyle = skin.eye; g.fillRect(1, 3, 1, 1); g.fillRect(6, 3, 1, 1);
  }
  // mouth
  g.fillStyle = shade(skin.skin, -0.35); g.fillRect(3, 6, 2, 1);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function shade(hex, amt) {
  const [r, g, b] = hexRgb(hex);
  const a = amt < 0 ? -amt : amt;
  const f = (v) => amt < 0 ? Math.round(v * (1 - a)) : Math.round(v + (255 - v) * a);
  return `rgb(${f(r)},${f(g)},${f(b)})`;
}

function lambert(color) { return new THREE.MeshLambertMaterial({ color }); }

export function createCharacter(skinIndex) {
  const skin = SKINS[skinIndex % SKINS.length];
  const root = new THREE.Group();

  // Head with face on front (+Z)
  const headGeo = new THREE.BoxGeometry(0.5, 0.5, 0.5);
  const faceMat = new THREE.MeshLambertMaterial({ map: makeFaceTexture(skin) });
  const hairMat = lambert(skin.hair);
  const skinMat = lambert(skin.skin);
  // box material order: +X, -X, +Y, -Y, +Z, -Z
  const head = new THREE.Mesh(headGeo, [hairMat, hairMat, hairMat, skinMat, faceMat, hairMat]);
  head.position.y = 1.75;
  root.add(head);

  // Body
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.75, 0.25), lambert(skin.shirt));
  body.position.y = 1.125;
  root.add(body);

  // Arms (pivot at shoulder)
  const armGeo = new THREE.BoxGeometry(0.25, 0.72, 0.25);
  const armMat = lambert(skin.shirt);
  const mkArm = (side) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.375, 1.5, 0);
    const box = new THREE.Mesh(armGeo, armMat);
    box.position.y = -0.36;
    pivot.add(box);
    root.add(pivot);
    return pivot;
  };
  const armL = mkArm(-1), armR = mkArm(1);

  // Legs (pivot at hip)
  const legGeo = new THREE.BoxGeometry(0.25, 0.72, 0.25);
  const legMat = lambert(skin.pants);
  const mkLeg = (side) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.125, 0.75, 0);
    const box = new THREE.Mesh(legGeo, legMat);
    box.position.y = -0.36;
    pivot.add(box);
    root.add(pivot);
    return pivot;
  };
  const legL = mkLeg(-1), legR = mkLeg(1);

  root.userData.parts = { head, body, armL, armR, legL, legR };
  return root;
}

// ---------- Coin (money) ----------
function makeCoinTexture() {
  const s = 64;
  const c = document.createElement('canvas');
  c.width = s; c.height = s;
  const g = c.getContext('2d');
  // gold disc
  g.beginPath(); g.arc(32, 32, 30, 0, 7);
  g.fillStyle = '#f2b31c'; g.fill();
  // inner shine
  g.beginPath(); g.arc(27, 25, 22, 0, 7);
  g.fillStyle = '#ffd54a'; g.fill();
  // rim
  g.lineWidth = 5; g.strokeStyle = '#c98a12';
  g.beginPath(); g.arc(32, 32, 27, 0, 7); g.stroke();
  // dollar / money symbol
  g.fillStyle = '#9a6406';
  g.font = 'bold 34px "Arial Black", Arial, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('$', 32, 34);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createCoin() {
  const group = new THREE.Group();
  const coin = new THREE.Mesh(
    new THREE.CircleGeometry(0.46, 36),
    new THREE.MeshBasicMaterial({ map: makeCoinTexture(), toneMapped: false, side: THREE.DoubleSide })
  );
  const halo = new THREE.Mesh(
    new THREE.CircleGeometry(0.66, 36),
    new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffc93a').multiplyScalar(2.0), transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide })
  );
  halo.position.z = -0.03;
  group.add(halo);
  group.add(coin);
  group.userData.coin = coin;
  group.userData.coinMat = coin.material;
  return group;
}

// ---------- Exit portal ----------
export function createPortal(accent) {
  const group = new THREE.Group();
  const bright = new THREE.Color(accent);
  const dim = new THREE.Color('#4a4a55');

  // floor pad
  const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.06, 28), new THREE.MeshBasicMaterial({ color: dim.clone(), toneMapped: false, transparent: true, opacity: 0.9 }));
  pad.position.y = 1.03;
  group.add(pad);

  // rotating ring
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.08, 8, 28), new THREE.MeshBasicMaterial({ color: dim.clone(), toneMapped: false }));
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 1.12;
  group.add(ring);

  // floating crystal
  const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.3), new THREE.MeshBasicMaterial({ color: dim.clone(), toneMapped: false }));
  crystal.position.y = 2.6;
  group.add(crystal);

  // beacon beam
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.5, 0.7, 44, 20, 1, true),
    new THREE.MeshBasicMaterial({ color: bright.clone(), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })
  );
  beam.position.y = 1 + 22;
  group.add(beam);

  const mats = { pad: pad.material, ring: ring.material, crystal: crystal.material, beam: beam.material };
  const state = { unlocked: false, mats, bright, dim, crystal, ring, beam };

  group.userData.setUnlocked = (on) => {
    state.unlocked = on;
    const c = on ? bright : dim;
    mats.pad.color.copy(c);
    mats.ring.color.copy(c);
    mats.crystal.color.copy(c);
    if (on) { mats.pad.color.multiplyScalar(1.6); mats.ring.color.multiplyScalar(1.6); mats.crystal.color.multiplyScalar(2.2); }
    mats.beam.opacity = on ? 0.34 : 0;
  };

  group.userData.update = (dt, t) => {
    ring.rotation.z += dt * (state.unlocked ? 1.6 : 0.3);
    crystal.rotation.y += dt * 1.5;
    crystal.position.y = 2.6 + Math.sin(t * 2) * 0.15;
    beam.material.opacity = state.unlocked ? 0.28 + Math.sin(t * 3) * 0.08 : 0;
    const s = 1 + Math.sin(t * 3) * 0.04;
    beam.scale.setScalar(s);
  };

  return group;
}

// ---------- Particles ----------
export class ParticleSystem {
  constructor(scene, max, opts = {}) {
    this.max = max;
    this.opts = Object.assign({ size: 0.14, gravity: -4, drag: 0.5, additive: true }, opts);
    this.pos = new Float32Array(max * 3);
    this.col = new Float32Array(max * 3);
    this.base = new Float32Array(max * 3);
    this.vel = new Float32Array(max * 3);
    this.life = new Float32Array(max);
    this.maxLife = new Float32Array(max);
    this.alive = new Uint8Array(max);
    this.cursor = 0;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    const mat = new THREE.PointsMaterial({
      size: this.opts.size, vertexColors: true, transparent: true, depthWrite: false,
      blending: this.opts.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      sizeAttenuation: true, toneMapped: false,
    });
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    scene.add(this.points);
  }
  _rgb(hex, out, o) {
    const [r, g, b] = hexRgb(hex);
    out[o] = r / 255; out[o + 1] = g / 255; out[o + 2] = b / 255;
  }
  spawn(x, y, z, vx, vy, vz, life, color) {
    const i = this.cursor = (this.cursor + 1) % this.max;
    const o = i * 3;
    this.pos[o] = x; this.pos[o + 1] = y; this.pos[o + 2] = z;
    this.vel[o] = vx; this.vel[o + 1] = vy; this.vel[o + 2] = vz;
    this.life[i] = life; this.maxLife[i] = life;
    this._rgb(color, this.base, o);
    this._rgb(color, this.col, o);
    this.alive[i] = 1;
  }
  burst(x, y, z, count, color, speed = 2.5, life = 0.7) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const b = Math.random() * Math.PI - Math.PI / 2;
      const s = speed * (0.4 + Math.random() * 0.9);
      this.spawn(x, y, z, Math.cos(a) * Math.cos(b) * s, Math.sin(b) * s + 1.5, Math.sin(a) * Math.cos(b) * s, life * (0.6 + Math.random() * 0.7), color);
    }
  }
  update(dt) {
    const g = this.opts.gravity, drag = this.opts.drag;
    for (let i = 0; i < this.max; i++) {
      if (!this.alive[i]) continue;
      const o = i * 3;
      this.life[i] -= dt;
      if (this.life[i] <= 0) { this.alive[i] = 0; this.pos[o + 1] = -9999; continue; }
      this.vel[o] -= this.vel[o] * drag * dt;
      this.vel[o + 1] -= this.vel[o + 1] * drag * dt;
      this.vel[o + 2] -= this.vel[o + 2] * drag * dt;
      this.vel[o + 1] += g * dt;
      this.pos[o] += this.vel[o] * dt;
      this.pos[o + 1] += this.vel[o + 1] * dt;
      this.pos[o + 2] += this.vel[o + 2] * dt;
      const f = Math.max(this.life[i] / this.maxLife[i], 0);
      this.col[o] = this.base[o] * f;
      this.col[o + 1] = this.base[o + 1] * f;
      this.col[o + 2] = this.base[o + 2] * f;
    }
    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.geometry.attributes.color.needsUpdate = true;
  }
  clear() {
    for (let i = 0; i < this.max; i++) { if (this.alive[i]) { this.alive[i] = 0; this.pos[i * 3 + 1] = -9999; } }
    this.points.geometry.attributes.position.needsUpdate = true;
  }
}
