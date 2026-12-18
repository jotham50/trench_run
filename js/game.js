// RIFT RUNNER: a trench-run arcade shooter with solid, lit 3D geometry.
// World axes: forward is -Z, up is +Y. The rift is centred on x = 0, its rim at y = 0.
(() => {
'use strict';

// ---------------------------------------------------------------- constants
const W = 30;                 // rift width
const H = 36;                 // rift depth
const ZT = -1800;             // z where the rift begins (surface run before this)
const SHIELD_MAX = 8;
const TORPS_PER_RUN = 3;
const LASER_SPEED = 480;
const BOLT_SPEED = 95;
const MAX_LATERAL = 36;
const DEBUG = /[?&]debug/.test(location.search);

const V3 = THREE.Vector3;
const tmp = new V3(), tmp2 = new V3(), tmp3 = new V3();
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;

// ---------------------------------------------------------------- renderer
const container = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.3;
container.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x060a14);
scene.fog = new THREE.FogExp2(0x141a26, 0.0022);

const camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.1, 2600);
scene.add(camera);

// ---------------------------------------------------------------- lighting
const hemi = new THREE.HemisphereLight(0xb0c0e8, 0x6a5040, 1.5);
scene.add(hemi);

const sun = new THREE.DirectionalLight(0xfff0dc, 3.6);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
const sc = sun.shadow.camera;
sc.left = -80; sc.right = 80; sc.top = 110; sc.bottom = -110; sc.near = 1; sc.far = 400;
sun.shadow.bias = -0.0008;
sun.shadow.normalBias = 0.4;
scene.add(sun, sun.target);
const SUN_OFFSET = new V3(-70, 120, 30);

const headlight = new THREE.PointLight(0xcfe6ff, 900, 110, 2);
scene.add(headlight);

const fillLights = [];
for (let i = 0; i < 3; i++) {
  const l = new THREE.PointLight(0xffc890, 0, 70, 1.6);
  scene.add(l);
  fillLights.push(l);
}
function updateFillLights(z) {
  const inRift = z < ZT + 40 && z > G.trenchEnd;
  const base = Math.floor(z / 40) * 40;
  fillLights.forEach((l, i) => {
    const lz = base - i * 40 - 10;
    const side = (Math.round(lz / 40) % 2) ? 1 : -1;
    l.position.set(side * (W / 2 - 3), -H * 0.45, lz);
    l.intensity = inRift ? 800 : 0;
  });
}
const ventLight = new THREE.PointLight(0xff7a20, 0, 140, 2);
scene.add(ventLight);

// pooled flash lights for explosions (fixed count avoids shader recompiles)
const flashes = [];
for (let i = 0; i < 4; i++) {
  const l = new THREE.PointLight(0xffa040, 0, 80, 2);
  scene.add(l);
  flashes.push({ light: l, life: 0, max: 1, peak: 0 });
}
let flashIdx = 0;
function flash(pos, peak = 4000, dur = 0.5, color = 0xffa040) {
  const f = flashes[flashIdx++ % flashes.length];
  f.light.position.copy(pos);
  f.light.color.setHex(color);
  f.life = f.max = dur; f.peak = peak;
}

// ---------------------------------------------------------------- sky
const sky = new THREE.Group();
scene.add(sky);
{
  const n = 3500, pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    tmp.randomDirection().multiplyScalar(1500);
    pos.set([tmp.x, Math.abs(tmp.y) * 0.9 + 20, tmp.z], i * 3);
    const b = rand(0.4, 1), warm = Math.random();
    col.set([b, b * (0.85 + warm * 0.15), b * (0.8 + (1 - warm) * 0.2)], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  sky.add(new THREE.Points(g, new THREE.PointsMaterial({ size: 1.6, sizeAttenuation: false, vertexColors: true, fog: false })));

  const planet = new THREE.Mesh(
    new THREE.SphereGeometry(260, 48, 32),
    new THREE.MeshStandardMaterial({ map: Tex.planet(), roughness: 1, metalness: 0, fog: false })
  );
  planet.position.set(420, 260, -1300);
  planet.rotation.z = 0.35;
  sky.add(planet);
}

// ---------------------------------------------------------------- level materials
const wallTex = Tex.panels(11, 128, 44);
const floorTex = Tex.panels(23, 110, 36);
const surfTex = Tex.panels(37, 118, 46);
const wallMat = new THREE.MeshStandardMaterial({ map: wallTex.map, bumpMap: wallTex.bump, bumpScale: 1.2, roughness: 0.8, metalness: 0.35, color: 0xe4e8ef });
const floorMat = new THREE.MeshStandardMaterial({ map: floorTex.map, bumpMap: floorTex.bump, bumpScale: 1.2, roughness: 0.85, metalness: 0.3, color: 0xd2d5dc });
const surfMat = new THREE.MeshStandardMaterial({ map: surfTex.map, bumpMap: surfTex.bump, bumpScale: 1.2, roughness: 0.85, metalness: 0.3, color: 0xd6dae2 });
const greebleMat = new THREE.MeshStandardMaterial({ map: wallTex.map, bumpMap: wallTex.bump, bumpScale: 0.8, roughness: 0.7, metalness: 0.45 });
const hazardMat = new THREE.MeshStandardMaterial({ map: Tex.hazard(), roughness: 0.6, metalness: 0.4 });
const lampMat = new THREE.MeshBasicMaterial({ color: 0xffb050, toneMapped: false });
const laneMat = new THREE.MeshBasicMaterial({ color: 0x7fe8ff, toneMapped: false });
const redLampMat = new THREE.MeshBasicMaterial({ color: 0xff3020, toneMapped: false });

// Project UVs in world space so textures keep a constant scale on long boxes.
function worldUV(geo, scale) {
  const p = geo.attributes.position, n = geo.attributes.normal, uv = geo.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const nx = Math.abs(n.getX(i)), ny = Math.abs(n.getY(i)), nz = Math.abs(n.getZ(i));
    if (nx >= ny && nx >= nz) uv.setXY(i, z / scale, y / scale);
    else if (ny >= nz) uv.setXY(i, x / scale, z / scale);
    else uv.setXY(i, x / scale, y / scale);
  }
  uv.needsUpdate = true;
  return geo;
}

function solidBox(w, h, d, x, y, z, mat, scale = 24) {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(x, y, z);
  worldUV(g, scale);
  const m = new THREE.Mesh(g, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

// ---------------------------------------------------------------- game state
const G = {
  state: 'title',
  wave: 1,
  score: 0,
  best: (() => { try { return +(localStorage.getItem('riftRunnerBest') || 0); } catch (e) { return 0; } })(),
  shields: SHIELD_MAX,
  torps: TORPS_PER_RUN,
  speed: 70,
  ventZ: 0,
  trenchEnd: 0,
  startZ: 40,
  stateT: 0,
  invuln: 0,
  shake: 0,
  fireCooldown: 0,
  camMode: 'chase',
  ventAlive: true,
  locked: false,
  paused: false,
};

let level = null;          // THREE.Group with the static world
let targets = [];          // turrets, towers, drones, vent
let obstacles = [];        // AABBs the player must avoid
let droneSpawns = [];      // {z, count, kind}
let vent = null;
const lasers = [], bolts = [], torpedoes = [], debris = [];

// ---------------------------------------------------------------- player
const ship = Models.kestrel();
scene.add(ship);
const player = { pos: new V3(0, 20, G.startZ), vx: 0, vy: 0, roll: 0 };

const glowTex = Tex.glow();
const exhaustGlow = [];
for (const e of ship.userData.exhausts) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0x7fe8ff, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  s.position.copy(e);
  s.scale.setScalar(2.2);
  ship.add(s);
  exhaustGlow.push(s);
}

// ---------------------------------------------------------------- particles
const PMAX = 4000;
const pPos = new Float32Array(PMAX * 3), pCol = new Float32Array(PMAX * 3);
const pVel = new Float32Array(PMAX * 3), pLife = new Float32Array(PMAX), pMax = new Float32Array(PMAX), pBase = new Float32Array(PMAX * 3);
let pCursor = 0;
const pGeo = new THREE.BufferGeometry();
pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3));
const particles = new THREE.Points(pGeo, new THREE.PointsMaterial({
  size: 1.6, map: glowTex, vertexColors: true, transparent: true,
  blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
}));
particles.frustumCulled = false;
scene.add(particles);
for (let i = 0; i < PMAX; i++) pPos[i * 3 + 1] = -9999;

function emit(pos, vel, life, r, g, b) {
  const i = pCursor; pCursor = (pCursor + 1) % PMAX;
  pPos.set([pos.x, pos.y, pos.z], i * 3);
  pVel.set([vel.x, vel.y, vel.z], i * 3);
  pBase.set([r, g, b], i * 3);
  pLife[i] = pMax[i] = life;
}

function updateParticles(dt) {
  for (let i = 0; i < PMAX; i++) {
    if (pLife[i] <= 0) continue;
    pLife[i] -= dt;
    const k = i * 3;
    if (pLife[i] <= 0) { pPos[k + 1] = -9999; pCol[k] = pCol[k + 1] = pCol[k + 2] = 0; continue; }
    const drag = 1 - 1.8 * dt;
    pVel[k] *= drag; pVel[k + 1] *= drag; pVel[k + 2] *= drag;
    pPos[k] += pVel[k] * dt; pPos[k + 1] += pVel[k + 1] * dt; pPos[k + 2] += pVel[k + 2] * dt;
    const t = pLife[i] / pMax[i];
    pCol[k] = pBase[k] * t; pCol[k + 1] = pBase[k + 1] * t * t; pCol[k + 2] = pBase[k + 2] * t * t * t;
  }
  pGeo.attributes.position.needsUpdate = true;
  pGeo.attributes.color.needsUpdate = true;
}

const debrisGeo = new THREE.BoxGeometry(1, 1, 1);
const debrisMat = new THREE.MeshStandardMaterial({ color: 0x3a3c42, roughness: 0.7, metalness: 0.5 });

function explode(pos, size = 1, opts = {}) {
  const n = Math.floor(70 * size);
  for (let i = 0; i < n; i++) {
    tmp.randomDirection().multiplyScalar(rand(4, 28) * size);
    if (opts.vel) tmp.add(opts.vel);
    const hot = Math.random();
    emit(pos, tmp, rand(0.4, 1.1) * (0.7 + size * 0.3), 1.4, 0.9 + hot * 0.5, 0.5 + hot * 0.6);
  }
  for (let i = 0; i < n * 0.4; i++) {   // smoke-ish dim embers
    tmp.randomDirection().multiplyScalar(rand(2, 10) * size);
    emit(pos, tmp, rand(1, 2), 0.5, 0.25, 0.15);
  }
  const chunks = Math.floor(6 * size);
  for (let i = 0; i < chunks && debris.length < 80; i++) {
    const m = new THREE.Mesh(debrisGeo, debrisMat);
    m.scale.set(rand(0.2, 0.9), rand(0.2, 0.9), rand(0.2, 0.9)).multiplyScalar(Math.min(size, 3));
    m.position.copy(pos);
    m.castShadow = true;
    scene.add(m);
    const v = new V3().randomDirection().multiplyScalar(rand(10, 30) * Math.sqrt(size));
    if (opts.vel) v.add(opts.vel);
    debris.push({ m, v, spin: new V3(rand(-8, 8), rand(-8, 8), rand(-8, 8)), life: rand(1.2, 2.2) });
  }
  flash(pos, 3000 * size, 0.35 + size * 0.15);
  Sfx.explode(Math.min(size, 3) * 0.5);
}

function sparks(pos, r = 1, g = 0.8, b = 0.4, n = 10) {
  for (let i = 0; i < n; i++) emit(pos, tmp.randomDirection().multiplyScalar(rand(5, 20)), rand(0.15, 0.4), r, g, b);
}

// ---------------------------------------------------------------- projectiles
const laserCore = new THREE.BoxGeometry(0.16, 0.16, 6);
const laserHalo = new THREE.BoxGeometry(0.55, 0.55, 6.6);
const laserCoreMat = new THREE.MeshBasicMaterial({ color: 0xe8fbff, toneMapped: false });
const laserHaloMat = new THREE.MeshBasicMaterial({ color: 0x40d8ff, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
function makeLaserMesh() {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(laserCore, laserCoreMat));
  g.add(new THREE.Mesh(laserHalo, laserHaloMat));
  return g;
}
const laserPool = [];

const boltGeo = new THREE.SphereGeometry(0.45, 10, 8);
const boltMat = new THREE.MeshBasicMaterial({ color: 0xfff0d0, toneMapped: false });
const boltGlowMat = new THREE.SpriteMaterial({ map: glowTex, color: 0xff5a1a, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
const boltPool = [];
function makeBoltMesh() {
  const m = new THREE.Mesh(boltGeo, boltMat);
  const s = new THREE.Sprite(boltGlowMat);
  s.scale.setScalar(4.5);
  m.add(s);
  return m;
}

const torpGlowMat = new THREE.SpriteMaterial({ map: glowTex, color: 0x9fd8ff, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });

// ---------------------------------------------------------------- level build
function disposeLevel() {
  if (level) {
    level.traverse(o => { if (o.geometry && o.geometry !== debrisGeo) o.geometry.dispose(); });
    scene.remove(level);
  }
  for (const t of targets) if (t.obj.parent && t.obj.parent !== level) t.obj.parent.remove(t.obj);
  for (const arr of [lasers, bolts, torpedoes]) { for (const p of arr) scene.remove(p.mesh); arr.length = 0; }
  for (const d of debris) scene.remove(d.m);
  debris.length = 0;
  targets = []; obstacles = []; droneSpawns = []; vent = null;
  chainQueue.length = 0; chainCount = 0; chainBonus = 0;
}

function buildLevel(wave) {
  disposeLevel();
  level = new THREE.Group();
  scene.add(level);

  const L = Math.min(4800 + 400 * (wave - 1), 8000);
  G.ventZ = ZT - L;
  G.trenchEnd = G.ventZ - 420;
  G.speed = Math.min(70 + 6 * (wave - 1), 110);
  G.ventAlive = true;

  const farZ = G.trenchEnd - 1800;
  const nearZ = 400;
  const EXT = 700;

  // surface before the rift (full width)
  level.add(solidBox(EXT * 2, 4, nearZ - ZT, 0, -2, (nearZ + ZT) / 2, surfMat, 32));
  // surface either side of the rift
  for (const s of [-1, 1]) {
    const w = EXT - W / 2;
    level.add(solidBox(w, 4, ZT - farZ, s * (W / 2 + w / 2), -2, (ZT + farZ) / 2, surfMat, 32));
  }
  // surface beyond the end of the rift
  level.add(solidBox(W, 4, G.trenchEnd - farZ, 0, -2, (G.trenchEnd + farZ) / 2, surfMat, 32));
  // rift walls and floor
  const tl = ZT - G.trenchEnd;
  const tz = (ZT + G.trenchEnd) / 2;
  for (const s of [-1, 1]) level.add(solidBox(3, H, tl, s * (W / 2 + 1.5), -H / 2, tz, wallMat, 20));
  level.add(solidBox(W + 6, 4, tl, 0, -H - 2, tz, floorMat, 20));
  // end cap
  level.add(solidBox(W, H, 4, 0, -H / 2, G.trenchEnd - 2, wallMat, 20));

  // ---- greebles (instanced boxes)
  const boxes = [];
  const add = (x, y, z, w, h, d, shade) => boxes.push([x, y, z, w, h, d, shade]);
  for (const s of [-1, 1]) {
    for (let z = ZT - 2; z > G.trenchEnd + 4;) {
      const len = rand(2, 11), dep = rand(0.4, 2.0), hgt = rand(1, 9);
      add(s * (W / 2 - dep / 2), rand(-H + hgt / 2, -hgt / 2), z - len / 2, dep, hgt, len, rand(0.6, 1.1));
      if (Math.random() < 0.5) {   // horizontal conduit runs
        const l2 = rand(10, 40);
        add(s * (W / 2 - 0.35), rand(-H + 2, -2), z - l2 / 2, 0.7, 0.7, l2, rand(0.5, 0.8));
      }
      z -= rand(1.5, 6);
    }
  }
  for (let z = ZT - 2; z > G.trenchEnd + 4; z -= rand(2, 6)) {
    if (Math.abs(z - G.ventZ) < 14) continue;
    const h = rand(0.3, 1.6), w = rand(1, 6), d = rand(1, 7);
    add(rand(-W / 2 + w / 2, W / 2 - w / 2), -H + h / 2, z, w, h, d, rand(0.6, 1));
  }
  // rim lips along the top edge of the rift
  for (const s of [-1, 1]) {
    for (let z = ZT; z > G.trenchEnd; z -= rand(4, 14)) {
      const l = rand(3, 12);
      add(s * (W / 2 + rand(2, 6)), rand(0.5, 2), z - l / 2, rand(2, 5), rand(1, 4), l, rand(0.6, 1));
    }
  }
  // surface structures
  for (let i = 0; i < 3200; i++) {
    const z = rand(farZ, nearZ);
    const x = rand(-EXT + 20, EXT - 20);
    const inRift = z < ZT && z > G.trenchEnd && Math.abs(x) < W / 2 + 8;
    const inLane = z >= ZT && z < ZT + 450 && Math.abs(x) < W / 2 + 6;
    if (inRift || inLane) continue;
    const far = Math.abs(x) > 90;
    const h = far ? rand(2, 30) : rand(0.5, 5);
    const w = rand(3, far ? 22 : 10), d = rand(3, far ? 22 : 10);
    add(x, h / 2, z, w, h, d, rand(0.55, 1.05));
  }
  const greebles = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), greebleMat, boxes.length);
  const mtx = new THREE.Matrix4(), col = new THREE.Color();
  boxes.forEach(([x, y, z, w, h, d, shade], i) => {
    mtx.makeScale(w, h, d).setPosition(x, y, z);
    greebles.setMatrixAt(i, mtx);
    greebles.setColorAt(i, col.setRGB(shade, shade, shade * 1.04));
  });
  greebles.castShadow = greebles.receiveShadow = true;
  level.add(greebles);

  // ---- lamps (emissive strips)
  const lamps = [], lane = [];
  for (const s of [-1, 1]) {
    for (let z = ZT - 6; z > G.trenchEnd; z -= 10) {
      lamps.push([s * (W / 2 - 0.1), -6, z, 0.3, 0.5, 3]);
      lamps.push([s * (W / 2 - 0.1), -H / 2, z - 4, 0.3, 0.5, 3]);
      lamps.push([s * (W / 2 - 0.1), -H + 5, z - 8, 0.3, 0.5, 3]);
    }
  }
  for (let z = ZT - 10; z > G.trenchEnd; z -= 24) lane.push([0, -H + 0.05, z, 0.6, 0.1, 3]);
  for (const s of [-1, 1]) for (let z = ZT + 440; z > ZT; z -= 18) lane.push([s * (W / 2 + 2), 0.1, z, 0.8, 0.2, 3]);
  for (const [list, mat] of [[lamps, lampMat], [lane, laneMat]]) {
    const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat, list.length);
    list.forEach(([x, y, z, w, h, d], i) => { mtx.makeScale(w, h, d).setPosition(x, y, z); im.setMatrixAt(i, mtx); });
    level.add(im);
  }

  // ---- surface defences
  const nTowers = 8 + 2 * wave, nTurrets = 10 + 3 * wave;
  for (let i = 0; i < nTowers; i++) {
    const z = rand(ZT + 480, -180), x = rand(-60, 60);
    const h = rand(14, 32);
    const obj = Models.tower(h);
    obj.position.set(x, 0, z);
    level.add(obj);
    addTarget('tower', obj, obj.userData.head, 3, 3.2, 500);
    obstacles.push({ min: new V3(x - 1.8, 0, z - 1.8), max: new V3(x + 1.8, h + 1, z + 1.8), dmg: 2 });
  }
  for (let i = 0; i < nTurrets; i++) {
    const z = rand(ZT + 100, -150), x = rand(-65, 65);
    if (z < ZT + 450 && Math.abs(x) < W / 2 + 6) continue;
    const obj = Models.turret();
    obj.position.set(x, 0, z);
    level.add(obj);
    addTarget('turret', obj, obj.userData.head, 2, 2.6, 200);
  }
  // rim turrets looking down into the rift
  for (let z = ZT - 120; z > G.ventZ + 60; z -= rand(140, 240) / (1 + 0.1 * wave)) {
    const s = Math.random() < 0.5 ? -1 : 1;
    const obj = Models.turret();
    obj.position.set(s * (W / 2 + 4), 0, z);
    level.add(obj);
    addTarget('turret', obj, obj.userData.head, 2, 2.6, 250);
  }

  // ---- rift events
  const events = ['wall', 'pair', 'pair', 'floor', 'battery', 'pods', 'pods', 'gunnest', 'low', 'high', 'mid', 'side', 'drones', 'drones'];
  let z = ZT - 160;
  const runEnd = G.ventZ + 420;
  let lastObstacle = 0;
  while (z > runEnd) {
    let e = events[Math.floor(Math.random() * events.length)];
    if (['low', 'high', 'mid', 'side'].includes(e) && lastObstacle < 1 && wave < 2 && Math.random() < 0.4) e = 'wall';
    placeEvent(e, z, wave);
    lastObstacle = ['low', 'high', 'mid', 'side'].includes(e) ? 0 : lastObstacle + 1;
    if (!['low', 'high', 'mid', 'side'].includes(e) && Math.random() < 0.5) placeEvent('pods', z - 25, wave);
    z -= rand(48, 78) / (1 + 0.08 * (wave - 1));
  }
  // the final approach: no barriers, but lots of guns
  for (let zz = runEnd; zz > G.ventZ + 50; zz -= rand(35, 55)) placeEvent(['pair', 'battery', 'pods', 'gunnest'][Math.floor(Math.random() * 4)], zz, wave);

  // ---- the vent
  const v = Models.vent();
  v.position.set(0, -H, G.ventZ);
  level.add(v);
  vent = addTarget('vent', v, v.userData.core, 1, 5.5, 0);
  vent.pos.set(0, -H + 0.6, G.ventZ);
  ventLight.position.set(0, -H + 6, G.ventZ);

  // ---- drone squads
  droneSpawns.push(
    { z: -80, count: 2 + Math.min(wave, 3) },
    { z: -500, count: 3 + Math.min(wave, 3) },
    { z: -950, count: 3 + Math.min(wave, 3) },
    { z: ZT + 380, count: 2 + Math.min(wave, 2) },
  );
  droneSpawns.sort((a, b) => b.z - a.z);

  level.updateMatrixWorld(true);
  for (const t of targets) if (t.kind !== 'drone' && t.kind !== 'vent') t.head.getWorldPosition(t.pos);
}

function placeEvent(e, z, wave) {
  const wallTurret = (side, y) => {
    const obj = Models.turret();
    obj.position.set(side * W / 2, y, z + rand(-6, 6));
    obj.rotation.z = side > 0 ? Math.PI / 2 : -Math.PI / 2;   // local +Y points into the rift
    level.add(obj);
    addTarget('turret', obj, obj.userData.head, 2, 2.6, 250);
  };
  switch (e) {
    case 'wall': wallTurret(Math.random() < 0.5 ? -1 : 1, rand(-H + 6, -5)); break;
    case 'pair': wallTurret(-1, rand(-H + 6, -5)); wallTurret(1, rand(-H + 6, -5)); break;
    case 'floor': {
      const obj = Models.turret();
      obj.position.set(rand(-W / 2 + 4, W / 2 - 4), -H, z);
      level.add(obj);
      addTarget('turret', obj, obj.userData.head, 2, 2.6, 250);
      break;
    }
    case 'low': barrier(-W / 2, W / 2, -H, -H + 15, z); break;
    case 'high': barrier(-W / 2, W / 2, -16, 0, z); break;
    case 'mid': barrier(-W / 2, W / 2, -23, -14, z); break;
    case 'side': {
      const s = Math.random() < 0.5 ? -1 : 1;
      const x0 = s > 0 ? W / 2 - W * 0.55 : -W / 2, x1 = s > 0 ? W / 2 : -W / 2 + W * 0.55;
      barrier(x0, x1, -H, 0, z, 6);
      break;
    }
    case 'battery': {   // a row of guns down one wall
      const s = Math.random() < 0.5 ? -1 : 1, y = rand(-H + 8, -8);
      for (let i = 0; i < 3; i++) {
        const obj = Models.turret();
        obj.position.set(s * W / 2, y + rand(-3, 3), z - i * 9);
        obj.rotation.z = s > 0 ? Math.PI / 2 : -Math.PI / 2;
        level.add(obj);
        addTarget('turret', obj, obj.userData.head, 2, 2.6, 250);
      }
      break;
    }
    case 'gunnest': {   // turrets on both walls and the floor at once
      wallTurret(-1, rand(-H + 6, -5)); wallTurret(1, rand(-H + 6, -5));
      const obj = Models.turret();
      obj.position.set(rand(-6, 6), -H, z - 4);
      level.add(obj);
      addTarget('turret', obj, obj.userData.head, 2, 2.6, 250);
      break;
    }
    case 'pods': {   // fuel cells bolted to the walls: blue ones blow up their neighbours, green ones repair shields
      const n = 2 + Math.floor(Math.random() * 4);
      const side = Math.random() < 0.5 ? -1 : 1;
      let zz = z;
      for (let i = 0; i < n; i++) {
        const s = Math.random() < 0.75 ? side : -side;   // mostly one wall, so blasts can chain
        const repair = Math.random() < 0.14;
        const obj = Models.pod(repair);
        obj.position.set(s * W / 2, rand(-H + 5, -5), zz);
        obj.rotation.z = s > 0 ? Math.PI / 2 : -Math.PI / 2;
        level.add(obj);
        const t = addTarget('pod', obj, obj.userData.core, 1, 1.9, repair ? 100 : 150);
        t.repair = repair;
        zz -= rand(5, 10);
      }
      if (Math.random() < 0.5) wallTurret(side, rand(-H + 6, -5));   // a gun guarding the cluster
      break;
    }
    case 'drones': droneSpawns.push({ z: z + 200, count: 1 + Math.min(Math.ceil(wave / 2), 3), rift: true }); break;
  }
}

function barrier(x0, x1, y0, y1, z, depth = 2.6) {
  const w = x1 - x0, h = y1 - y0;
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const m = solidBox(w, h, depth, cx, cy, z, hazardMat, 8);
  level.add(m);
  // red warning lamps on the leading face
  for (let x = x0 + 2; x < x1 - 1; x += 4) {
    const l = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.5, 0.3), redLampMat);
    l.position.set(x, y1 - 0.8 < 0 ? y1 - 0.8 : y0 + 0.8, z + depth / 2 + 0.1);
    level.add(l);
  }
  obstacles.push({ min: new V3(x0, y0, z - depth / 2), max: new V3(x1, y1, z + depth / 2), dmg: 2 });
}

function addTarget(kind, obj, head, hp, radius, score) {
  const t = { kind, obj, head, hp, radius, score, alive: true, pos: new V3(), cool: rand(0.5, 2.5), t: 0 };
  targets.push(t);
  return t;
}

function spawnDrones(count, rift) {
  for (let i = 0; i < count; i++) {
    const obj = Models.hornet();
    const inRift = rift || player.pos.z < ZT + 100;
    const x = inRift ? rand(-8, 8) : rand(-40, 40);
    const y = inRift ? rand(-H + 8, -8) : rand(12, 40);
    obj.position.set(x, y, player.pos.z - rand(280, 380) - i * 25);
    scene.add(obj);
    const t = addTarget('drone', obj, obj, 1, 2.8, 300);
    t.pos = obj.position;
    t.base = new V3(x, y, 0);
    t.k = Math.random() < 0.3 ? -0.15 : rand(0.6, 0.8);     // fraction of player speed (negative = head-on rush)
    t.ph = rand(0, Math.PI * 2);
    t.amp = inRift ? new V3(rand(4, 9), rand(4, 9), 0) : new V3(rand(10, 25), rand(5, 12), 0);
    t.cool = rand(1, 2);
    t.rift = inRift;
  }
}

// ---------------------------------------------------------------- input
const input = { mx: window.innerWidth / 2, my: window.innerHeight / 2, keys: {}, fire: false, aim: 'mouse', mouseIdle: 0, torpQueued: false };
window.addEventListener('pointermove', e => { input.mx = e.clientX; input.my = e.clientY; input.aim = 'mouse'; input.mouseIdle = 0; });
renderer.domElement.addEventListener('pointerdown', e => {
  input.mx = e.clientX; input.my = e.clientY;
  if (e.button === 2) input.torpQueued = true;
  else if (e.pointerType === 'touch' && !e.isPrimary) input.torpQueued = true;
  else input.fire = true;
});
window.addEventListener('pointerup', e => { if (e.button !== 2) input.fire = false; });
window.addEventListener('contextmenu', e => e.preventDefault());
window.addEventListener('keydown', e => {
  input.keys[e.code] = true;
  if (e.code === 'Space') { input.fire = true; e.preventDefault(); }
  if (e.code === 'KeyE' || e.code === 'KeyF' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') input.torpQueued = true;
  if (e.code === 'KeyC') G.camMode = G.camMode === 'chase' ? 'cockpit' : 'chase';
  if (e.code === 'KeyM') Sfx.toggleMute();
  if (e.code === 'KeyP' || e.code === 'Escape') togglePause();
  if (/^(Arrow|Key[WASD])/.test(e.code)) { input.aim = 'ship'; e.preventDefault(); }
  if (e.code === 'Enter' && (G.state === 'title' || G.state === 'over')) startGame();
});
window.addEventListener('keyup', e => {
  input.keys[e.code] = false;
  if (e.code === 'Space') input.fire = false;
});
window.addEventListener('blur', () => { if (isActive()) togglePause(true); input.keys = {}; input.fire = false; });

function steerInput() {
  const k = input.keys;
  let kx = (k.ArrowRight || k.KeyD ? 1 : 0) - (k.ArrowLeft || k.KeyA ? 1 : 0);
  let ky = (k.ArrowUp || k.KeyW ? 1 : 0) - (k.ArrowDown || k.KeyS ? 1 : 0);
  let mx = 0, my = 0;
  if (input.aim === 'mouse') {
    const r = Math.min(window.innerWidth, window.innerHeight) * 0.36;
    mx = (input.mx - window.innerWidth / 2) / r;
    my = -(input.my - window.innerHeight / 2) / r;
    const dz = 0.07;
    const shape = v => Math.sign(v) * clamp((Math.abs(v) - dz) / (1 - dz), 0, 1);
    mx = shape(mx); my = shape(my);
  }
  return { x: clamp(mx + kx, -1, 1), y: clamp(my + ky, -1, 1) };
}

// ---------------------------------------------------------------- HUD
const $ = id => document.getElementById(id);
const hud = {
  root: $('hud'), score: $('score'), hi: $('hiscore'), wave: $('wave'), torps: $('torps'), shield: $('shield'),
  phase: $('phase'), fill: $('progress-fill'), dist: $('distance'), msg: $('message'), sub: $('submessage'),
  cross: $('crosshair'), dmg: $('damage-flash'), white: $('white-flash'), overlay: $('overlay'),
};
let msgTimer = 0;
const cache = {};
function setText(el, key, v) { if (cache[key] !== v) { cache[key] = v; el.textContent = v; } }
function setHTML(el, key, v) { if (cache[key] !== v) { cache[key] = v; el.innerHTML = v; } }
function message(text, sub = '', dur = 2.5) { hud.msg.textContent = text; hud.sub.textContent = sub; msgTimer = dur; }
function pips(n, max) { let s = ''; for (let i = 0; i < max; i++) s += `<div class="pip${i < n ? ' on' : ''}"></div>`; return s; }

function updateHUD(dt) {
  setText(hud.score, 'score', String(G.score));
  setText(hud.hi, 'hi', String(Math.max(G.best, G.score)));
  setText(hud.wave, 'wave', String(G.wave));
  setHTML(hud.torps, 'torps', pips(G.torps, TORPS_PER_RUN));
  setHTML(hud.shield, 'shield', pips(Math.max(0, G.shields), SHIELD_MAX));
  hud.shield.classList.toggle('low', G.shields <= 2);
  const z = player.pos.z;
  const phase = !G.ventAlive ? 'GET CLEAR' : z > ZT + 450 ? 'SURFACE' : z > ZT ? 'DIVE INTO THE RIFT' : z > G.ventZ + 500 ? 'IN THE RIFT' : 'VENT AHEAD';
  setText(hud.phase, 'phase', phase);
  const prog = clamp((G.startZ - z) / (G.startZ - G.ventZ), 0, 1);
  hud.fill.style.width = (prog * 100).toFixed(1) + '%';
  setText(hud.dist, 'dist', G.ventAlive ? `VENT ${Math.max(0, Math.round(z - G.ventZ))} m` : '');
  if (msgTimer > 0) { msgTimer -= dt; if (msgTimer <= 0) { hud.msg.textContent = ''; hud.sub.textContent = ''; } }
  hud.dmg.style.opacity = Math.max(0, +hud.dmg.style.opacity - dt * 2.5 || 0);
}

// ---------------------------------------------------------------- flow
function isActive() { return ['playing', 'escape', 'missed'].includes(G.state); }

function startGame() {
  Sfx.init();
  G.wave = 1; G.score = 0; G.shields = SHIELD_MAX;
  startWave();
  hud.overlay.classList.add('hidden');
  hud.root.classList.remove('hidden');
  document.body.classList.add('playing');
}

function startWave() {
  buildLevel(G.wave);
  resetPlayer(G.startZ, 20);
  G.state = 'playing';
  G.torps = TORPS_PER_RUN;
  hud.white.style.opacity = 0;
  message(`WAVE ${G.wave}`, 'Clear the surface guns, then dive into the rift', 3);
}

function resetPlayer(z, y) {
  player.pos.set(0, y, z);
  player.vx = player.vy = 0;
  ship.visible = G.camMode === 'chase';
  G.invuln = 2;
}

function retryRift() {
  // missed the vent: rebuild the rift and loop back round for another pass
  const w = G.wave;
  buildLevel(w);
  // drop the surface squads, we start near the dive
  droneSpawns = droneSpawns.filter(d => d.z < ZT + 300);
  // remove surface defences already passed
  for (const t of targets) if (t.pos.z > ZT + 400 && t.kind !== 'vent') { t.alive = false; t.obj.visible = false; }
  resetPlayer(ZT + 380, 14);
  G.torps = TORPS_PER_RUN;
  G.state = 'playing';
  message('ANOTHER PASS', 'Lock the vent and launch', 2.5);
}

function gameOver() {
  G.state = 'over';
  if (G.score > G.best) { G.best = G.score; try { localStorage.setItem('riftRunnerBest', G.best); } catch (e) { /* storage unavailable */ } }
  $('overlay-tag').textContent = `MISSION FAILED - SCORE ${G.score}`;
  $('overlay-brief').textContent = `You reached wave ${G.wave}. Best: ${G.best}.`;
  $('start-btn').textContent = 'RELAUNCH';
  hud.overlay.classList.remove('hidden');
  document.body.classList.remove('playing');
  Sfx.engine(0, false);
}

function togglePause(force) {
  if (!isActive() && !G.paused) return;
  G.paused = force === true ? true : !G.paused;
  if (G.paused) message('PAUSED', 'Press P to resume', 1e9);
  else message('', '', 0.01);
}

$('start-btn').addEventListener('click', e => { e.stopPropagation(); startGame(); });

// ---------------------------------------------------------------- combat helpers
function damagePlayer(n, at) {
  if (G.invuln > 0 || G.state !== 'playing') return;
  G.shields -= n;
  G.invuln = 0.9;
  G.shake = Math.min(1.5, G.shake + 0.6 * n);
  hud.dmg.style.opacity = 1;
  Sfx.damage();
  sparks(at || player.pos, 0.6, 0.8, 1, 20);
  if (G.shields <= 0) {
    explode(player.pos, 2.5, { vel: new V3(0, 0, -G.speed * 0.6) });
    ship.visible = false;
    G.state = 'dead'; G.stateT = 0;
    message('SHIP LOST', '', 3);
    Sfx.engine(0, false);
  } else if (G.shields <= 2) Sfx.alarm();
}

// ---- chain reactions: a fuel pod blast sets off pods, turrets and drones nearby
const CHAIN_RADIUS = 18;
const chainQueue = [];
let chainCount = 0, chainBonus = 0;
function queueChain(src) {
  for (const t of targets) {
    if (!t.alive || t.queued || t === src) continue;
    if (t.kind !== 'pod' && t.kind !== 'turret' && t.kind !== 'drone') continue;
    const d = t.pos.distanceTo(src.pos);
    if (d > CHAIN_RADIUS) continue;
    t.queued = true;
    chainQueue.push({ t, delay: 0.1 + d * 0.012 });
  }
}
function updateChains(dt) {
  for (let i = chainQueue.length - 1; i >= 0; i--) {
    const c = chainQueue[i];
    c.delay -= dt;
    if (c.delay > 0) continue;
    chainQueue.splice(i, 1);
    if (!c.t.alive) continue;
    chainCount++;
    const bonus = 50 * chainCount;
    chainBonus += bonus;
    G.score += bonus;
    killTarget(c.t);
    G.shake = Math.min(1.2, G.shake + 0.12);
  }
  if (!chainQueue.length && chainCount) {
    if (chainCount >= 2) message('', `CHAIN x${chainCount}  +${chainBonus}`, 1.6);
    chainCount = 0; chainBonus = 0;
  }
}

function killTarget(t) {
  t.alive = false;
  t.obj.visible = false;
  G.score += t.score;
  if (t.kind === 'drone') { explode(t.pos, 1.3); scene.remove(t.obj); }
  else if (t.kind === 'tower') explode(t.pos, 2);
  else if (t.kind === 'pod' && t.repair) {
    explode(t.pos, 1);
    flash(t.pos, 6000, 0.6, 0x60ff90);
    for (let i = 0; i < 40; i++) emit(t.pos, tmp.randomDirection().multiplyScalar(rand(8, 24)), rand(0.4, 0.9), 0.4, 1.5, 0.6);
    if (G.shields < SHIELD_MAX && G.state === 'playing') { G.shields++; message('', '+1 SHIELD', 1.2); Sfx.lock(); }
    else message('', 'SHIELDS FULL', 1);
  }
  else if (t.kind === 'pod') {
    explode(t.pos, 2.2);
    flash(t.pos, 9000, 0.6, 0x60e0ff);
    for (let i = 0; i < 40; i++) emit(t.pos, tmp.randomDirection().multiplyScalar(rand(10, 30)), rand(0.4, 0.9), 0.4, 1.1, 1.5);
    queueChain(t);
  }
  else explode(t.pos, 1.4);
}

// closest distance from point c to segment ab
function segDist(a, b, c) {
  tmp3.subVectors(b, a);
  const l2 = tmp3.lengthSq();
  let t = l2 > 0 ? tmp2.subVectors(c, a).dot(tmp3) / l2 : 0;
  t = clamp(t, 0, 1);
  return tmp2.copy(a).addScaledVector(tmp3, t).distanceTo(c);
}

function inAABB(p, o, pad = 0) {
  return p.x > o.min.x - pad && p.x < o.max.x + pad && p.y > o.min.y - pad && p.y < o.max.y + pad && p.z > o.min.z - pad && p.z < o.max.z + pad;
}

// Is p inside solid world geometry (ground, walls, floor)?
function inWorld(p) {
  if (p.y >= 0) return false;
  const riftHere = p.z < ZT && p.z > G.trenchEnd;
  if (!riftHere) return true;
  return Math.abs(p.x) > W / 2 || p.y < -H;
}

// Ray from camera through crosshair: what is under it?
const ray = new THREE.Ray();
const ndc = new THREE.Vector2();
const aimPoint = new V3();
let aimTarget = null;
function updateAim() {
  let sx, sy;
  if (input.aim === 'mouse') { sx = input.mx; sy = input.my; }
  else {
    tmp.copy(player.pos).add(new V3(0, 0, -140)).project(camera);
    sx = (tmp.x + 1) / 2 * window.innerWidth; sy = (1 - tmp.y) / 2 * window.innerHeight;
  }
  hud.cross.style.left = sx + 'px';
  hud.cross.style.top = sy + 'px';
  ndc.set(sx / window.innerWidth * 2 - 1, -(sy / window.innerHeight) * 2 + 1);
  ray.origin.setFromMatrixPosition(camera.matrixWorld);
  ray.direction.set(ndc.x, ndc.y, 0.5).unproject(camera).sub(ray.origin).normalize();

  aimTarget = null;
  let best = 420;
  for (const t of targets) {
    if (!t.alive || t.pos.z > player.pos.z - 5) continue;
    const assist = t.kind === 'vent' ? 7.5 : t.radius * 1.5;
    const along = tmp.subVectors(t.pos, ray.origin).dot(ray.direction);
    if (along < 0 || along > best) continue;
    if (ray.distanceSqToPoint(t.pos) < assist * assist) { best = along; aimTarget = t; }
  }
  if (aimTarget) aimPoint.copy(aimTarget.pos);
  else ray.at(300, aimPoint);

  const lock = !!(aimTarget && aimTarget.kind === 'vent' && G.torps > 0 && player.pos.z - G.ventZ < 420);
  if (lock && !G.locked) Sfx.lock();
  G.locked = lock;
  hud.cross.classList.toggle('lock', lock);
  hud.cross.classList.toggle('target', !!aimTarget && !lock);
}

let gunSide = 0;
function fireLaser() {
  const gun = ship.userData.guns[gunSide++ % 2];
  const origin = ship.localToWorld(tmp.copy(gun)).clone();
  const dir = aimPoint.clone().sub(origin).normalize();
  const mesh = laserPool.pop() || makeLaserMesh();
  mesh.position.copy(origin);
  mesh.lookAt(origin.clone().add(dir));
  scene.add(mesh);
  const vel = dir.multiplyScalar(LASER_SPEED).add(new V3(0, 0, -G.speed));
  lasers.push({ mesh, vel, prev: origin.clone(), life: 1.1 });
  Sfx.laser();
}

function fireTorpedo() {
  if (G.torps <= 0) return;
  G.torps--;
  const origin = ship.localToWorld(new V3(0, -0.6, -2));
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.4, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }));
  const s = new THREE.Sprite(torpGlowMat); s.scale.setScalar(5); mesh.add(s);
  mesh.position.copy(origin);
  scene.add(mesh);
  const dir = aimPoint.clone().sub(origin).normalize();
  torpedoes.push({
    mesh, vel: dir.multiplyScalar(170).add(new V3(0, 0, -G.speed)),
    homing: G.locked ? vent : null, life: 3.5, prev: origin.clone(),
  });
  Sfx.torpedo();
  if (!G.locked) message('', 'NO LOCK', 1);
}

function fireBolt(origin, speed = BOLT_SPEED) {
  // lead the target
  const target = tmp.copy(player.pos);
  const pv = new V3(player.vx, player.vy, -G.speed);
  for (let i = 0; i < 2; i++) {
    const t = target.distanceTo(origin) / (speed + G.speed * 0.5);
    target.copy(player.pos).addScaledVector(pv, t * 0.8);
  }
  target.x += rand(-1.5, 1.5); target.y += rand(-1.5, 1.5);
  const vel = target.sub(origin).normalize().multiplyScalar(speed);
  const mesh = boltPool.pop() || makeBoltMesh();
  mesh.position.copy(origin);
  scene.add(mesh);
  bolts.push({ mesh, vel, life: 5, prev: origin.clone() });
  Sfx.enemyShot();
}

// ---------------------------------------------------------------- update
function bounds(z) {
  // x narrows into the rift, then y follows it down
  const tx = smooth(ZT + 330, ZT + 80, z);
  const tyTop = smooth(ZT + 300, ZT - 10, z);
  const tyDown = smooth(ZT + 10, ZT - 110, z);
  const xHalf = lerp(68, W / 2 - 2.8, tx);
  let yMax = lerp(46, 4, tyTop);
  yMax = lerp(yMax, -3, tyDown);
  let yMin = lerp(7, 3, tyTop);
  yMin = lerp(yMin, -H + 3, smooth(ZT, ZT - 60, z));
  if (z < G.trenchEnd + 30) yMin = Math.max(yMin, 6);
  return { xHalf, yMin, yMax };
}

function updatePlayer(dt) {
  const steer = steerInput();
  const auto = G.state === 'escape';
  let tx = steer.x * MAX_LATERAL, ty = steer.y * MAX_LATERAL;
  if (auto) { tx = -player.pos.x * 2; ty = 32; }
  const resp = Math.min(1, dt * 6);
  player.vx += (tx - player.vx) * resp;
  player.vy += (ty - player.vy) * resp;
  player.pos.x += player.vx * dt;
  player.pos.y += player.vy * dt;
  player.pos.z -= G.speed * dt;

  const b = bounds(player.pos.z);
  if (auto) { b.yMax = 60; b.xHalf = W / 2 - 3; }
  if (player.pos.x > b.xHalf) { player.pos.x = b.xHalf; player.vx = Math.min(player.vx, 0); }
  if (player.pos.x < -b.xHalf) { player.pos.x = -b.xHalf; player.vx = Math.max(player.vx, 0); }
  if (player.pos.y > b.yMax) { player.pos.y = Math.max(b.yMax, player.pos.y - 40 * dt); player.vy = Math.min(player.vy, 0); }
  if (player.pos.y < b.yMin) { player.pos.y = Math.min(b.yMin, player.pos.y + 40 * dt); player.vy = Math.max(player.vy, 0); }

  // visual attitude
  const targetRoll = -player.vx / MAX_LATERAL * 0.7;
  player.roll += (targetRoll - player.roll) * Math.min(1, dt * 8);
  ship.position.copy(player.pos);
  ship.rotation.set(player.vy / MAX_LATERAL * 0.3, -player.vx / MAX_LATERAL * 0.15, player.roll, 'YXZ');
  ship.visible = G.camMode === 'chase' && G.state !== 'dead' && G.state !== 'over' && (G.invuln <= 0 || Math.floor(G.invuln * 14) % 2 === 0);

  // engine glow flicker + exhaust trail
  const f = 2.0 + Math.random() * 0.6;
  for (const s of exhaustGlow) s.scale.setScalar(f);
  if (Math.random() < 0.7) {
    for (const e of ship.userData.exhausts) {
      ship.localToWorld(tmp.copy(e));
      emit(tmp, tmp2.set(rand(-1, 1), rand(-1, 1), G.speed * 0.6), 0.25, 0.3, 0.8, 1.2);
    }
  }

  // collisions with barriers / towers
  for (const o of obstacles) {
    if (o.max.z < player.pos.z - 4 || o.min.z > player.pos.z + 4) continue;
    if (inAABB(player.pos, o, 1.0)) {
      damagePlayer(o.dmg, player.pos);
      if (G.state !== 'playing') return;
      // push to the nearest free side
      const dyUp = o.max.y + 1.6 - player.pos.y, dyDn = player.pos.y - (o.min.y - 1.6);
      const dxR = o.max.x + 1.6 - player.pos.x, dxL = player.pos.x - (o.min.x - 1.6);
      const opts = [[dyUp, 0, 1], [dyDn, 0, -1], [dxR, 1, 0], [dxL, -1, 0]];
      const bb = bounds(player.pos.z);
      opts.sort((a, c) => a[0] - c[0]);
      for (const [d, sx, sy] of opts) {
        const nx = player.pos.x + sx * d, ny = player.pos.y + sy * d;
        if (Math.abs(nx) <= bb.xHalf + 0.01 && ny >= bb.yMin - 0.01 && ny <= bb.yMax + 0.01) { player.pos.x = nx; player.pos.y = ny; break; }
      }
      player.vx *= -0.3; player.vy *= -0.3;
    }
  }

  // headlight and shadow camera follow the ship
  headlight.position.copy(player.pos).add(tmp.set(0, 1.5, -14));
  sun.position.copy(player.pos).add(SUN_OFFSET);
  sun.target.position.copy(player.pos).add(tmp.set(0, 0, -60));
  sky.position.copy(camera.position);
  updateFillLights(player.pos.z);
}

const camPos = new V3(0, 24, 60), camLook = new V3();
function updateCamera(dt) {
  if (G.camMode === 'chase' || G.state === 'dead') {
    const want = tmp.copy(player.pos).add(tmp2.set(player.vx * -0.05, 3.6, 15));
    if (player.pos.z < ZT - 30 && player.pos.z > G.trenchEnd && player.pos.y < 0) {
      want.x = clamp(want.x, -W / 2 + 1.5, W / 2 - 1.5);
      want.y = clamp(want.y, -H + 1.5, 4);
    }
    if (G.state === 'dead') want.set(camPos.x, camPos.y + 4 * dt, camPos.z - G.speed * 0.3 * dt);
    camPos.lerp(want, Math.min(1, dt * 7));
    camPos.z = G.state === 'dead' ? camPos.z : want.z;
    camera.position.copy(camPos);
    camLook.copy(player.pos).add(tmp.set(player.vx * 0.15, 1.2 + player.vy * 0.1, -34));
    camera.up.set(Math.sin(player.roll * 0.35), Math.cos(player.roll * 0.35), 0);
    camera.lookAt(camLook);
  } else {
    camera.position.copy(player.pos).add(tmp.set(0, 0.35, -1.2));
    camera.up.set(Math.sin(player.roll), Math.cos(player.roll), 0);
    camera.lookAt(tmp2.copy(camera.position).add(tmp.set(player.vx * 0.3, player.vy * 0.3, -40)));
  }
  if (G.shake > 0) {
    camera.position.add(tmp.set(rand(-1, 1), rand(-1, 1), 0).multiplyScalar(G.shake * 0.5));
    G.shake = Math.max(0, G.shake - dt * 2.5);
  }
  camera.updateMatrixWorld();
}

function updateTargets(dt) {
  const pz = player.pos.z;
  const fireMul = 1 + 0.12 * (G.wave - 1);
  for (const t of targets) {
    if (!t.alive) continue;
    const ahead = pz - t.pos.z;
    if (t.kind === 'drone') { updateDrone(t, dt, ahead, fireMul); continue; }
    if (t.kind === 'vent') continue;
    if (t.kind === 'pod') { if (ahead < -40) t.obj.visible = false; continue; }
    if (ahead < -40) { t.obj.visible = false; continue; }   // passed
    if (ahead > 420) continue;
    t.head.lookAt(player.pos);
    t.cool -= dt;
    if (t.cool <= 0 && ahead > 35 && ahead < 330 && (G.state === 'playing')) {
      t.cool = rand(1.6, 2.8) / fireMul;
      const origin = t.head.getWorldPosition(tmp3.set(0, 0, 0)).clone();
      origin.add(tmp.subVectors(player.pos, origin).normalize().multiplyScalar(3));
      fireBolt(origin);
    }
  }

  // vent: pulse, light up as we approach
  if (vent) {
    const d = pz - G.ventZ;
    const pulse = 0.6 + 0.4 * Math.sin(performance.now() * 0.008);
    vent.head.material.color.setRGB(1, 0.45 + 0.25 * pulse, 0.12);
    ventLight.intensity = G.ventAlive ? (d < 600 ? 5000 * pulse : 0) : 0;
  }

  // drone squads
  while (droneSpawns.length && pz < droneSpawns[0].z) {
    const s = droneSpawns.shift();
    if (G.state === 'playing') spawnDrones(s.count, s.rift);
  }
}

function updateDrone(t, dt, ahead, fireMul) {
  t.t += dt;
  const p = t.obj.position;
  p.z -= G.speed * t.k * dt;
  p.x = t.base.x + Math.sin(t.t * 1.3 + t.ph) * t.amp.x;
  p.y = t.base.y + Math.sin(t.t * 1.7 + t.ph * 2) * t.amp.y;
  if (t.rift || (p.z < ZT - 20 && p.z > G.trenchEnd)) {
    p.x = clamp(p.x, -W / 2 + 4, W / 2 - 4);
    p.y = clamp(p.y, -H + 4, -4);
  } else p.y = Math.max(p.y, 10);
  t.obj.lookAt(player.pos);
  t.obj.rotateZ(t.t * 2);
  if (ahead < -30) { t.alive = false; scene.remove(t.obj); return; }
  t.cool -= dt;
  if (t.cool <= 0 && ahead > 25 && ahead < 260 && G.state === 'playing') {
    t.cool = rand(1.4, 2.4) / fireMul;
    fireBolt(p.clone().add(tmp.subVectors(player.pos, p).normalize().multiplyScalar(2.5)), BOLT_SPEED * 1.1);
  }
  if (p.distanceTo(player.pos) < t.radius + 1.4) { killTarget(t); damagePlayer(2, p); }
}

function updateProjectiles(dt) {
  // player lasers
  for (let i = lasers.length - 1; i >= 0; i--) {
    const l = lasers[i];
    l.prev.copy(l.mesh.position);
    l.mesh.position.addScaledVector(l.vel, dt);
    l.life -= dt;
    let dead = l.life <= 0;
    const a = l.prev, b = l.mesh.position;
    if (!dead) {
      for (const t of targets) {
        if (!t.alive || Math.abs(t.pos.z - b.z) > 30) continue;
        if (segDist(a, b, t.pos) < t.radius) {
          dead = true;
          if (t.kind === 'vent') { sparks(b, 1, 0.6, 0.2, 14); message('', 'VENT IS SHIELDED - USE A TORPEDO', 1.2); Sfx.hit(); break; }
          t.hp--;
          sparks(b, 1, 0.9, 0.5, 12); Sfx.hit();
          if (t.hp <= 0) killTarget(t);
          break;
        }
      }
    }
    if (!dead) {
      for (let j = bolts.length - 1; j >= 0; j--) {
        const bo = bolts[j];
        if (segDist(a, b, bo.mesh.position) < 1.4) {
          dead = true;
          explode(bo.mesh.position, 0.35);
          G.score += 50;
          scene.remove(bo.mesh); boltPool.push(bo.mesh); bolts.splice(j, 1);
          break;
        }
      }
    }
    if (!dead) {
      // step along the segment for walls and barriers
      for (let s = 0.25; s <= 1.0001 && !dead; s += 0.25) {
        tmp.lerpVectors(a, b, s);
        if (inWorld(tmp)) dead = true;
        else for (const o of obstacles) if (inAABB(tmp, o)) { dead = true; break; }
        if (dead) { sparks(tmp, 0.5, 0.9, 1, 8); b.copy(tmp); }
      }
    }
    if (dead) { scene.remove(l.mesh); laserPool.push(l.mesh); lasers.splice(i, 1); }
  }

  // enemy bolts
  for (let i = bolts.length - 1; i >= 0; i--) {
    const bo = bolts[i];
    bo.prev.copy(bo.mesh.position);
    bo.mesh.position.addScaledVector(bo.vel, dt);
    bo.life -= dt;
    const p = bo.mesh.position;
    let dead = bo.life <= 0 || p.z > player.pos.z + 40;
    if (!dead && segDist(bo.prev, p, player.pos) < 1.7 && G.state === 'playing') {
      dead = true; damagePlayer(1, p);
    }
    if (!dead && inWorld(p)) { dead = true; sparks(p, 1, 0.5, 0.2, 6); }
    if (dead) { scene.remove(bo.mesh); boltPool.push(bo.mesh); bolts.splice(i, 1); }
  }

  // torpedoes
  for (let i = torpedoes.length - 1; i >= 0; i--) {
    const tp = torpedoes[i];
    tp.prev.copy(tp.mesh.position);
    if (tp.homing && tp.homing.alive) {
      const want = tmp.subVectors(tp.homing.pos, tp.mesh.position).normalize().multiplyScalar(tp.vel.length() + 60 * dt);
      tp.vel.lerp(want, Math.min(1, dt * 5));
    }
    tp.mesh.position.addScaledVector(tp.vel, dt);
    tp.life -= dt;
    emit(tp.mesh.position, tmp.set(rand(-2, 2), rand(-2, 2), rand(-2, 2)), 0.5, 0.6, 0.85, 1.2);
    const p = tp.mesh.position;
    let dead = tp.life <= 0;
    if (!dead && vent && vent.alive && segDist(tp.prev, p, vent.pos) < vent.radius + 0.5) {
      dead = true; ventHit();
    }
    if (!dead) {
      for (const t of targets) {
        if (!t.alive || t.kind === 'vent') continue;
        if (segDist(tp.prev, p, t.pos) < t.radius) { killTarget(t); dead = true; break; }
      }
    }
    if (!dead && inWorld(p)) { dead = true; explode(p, 1); }
    if (dead) { scene.remove(tp.mesh); tp.mesh.geometry.dispose(); torpedoes.splice(i, 1); }
  }

  // debris
  for (let i = debris.length - 1; i >= 0; i--) {
    const d = debris[i];
    d.v.y -= 20 * dt;
    d.m.position.addScaledVector(d.v, dt);
    d.m.rotation.x += d.spin.x * dt; d.m.rotation.y += d.spin.y * dt;
    d.life -= dt;
    if (inWorld(d.m.position)) { d.v.y = Math.abs(d.v.y) * 0.3; d.v.x *= 0.5; d.v.z *= 0.5; }
    if (d.life <= 0) { scene.remove(d.m); debris.splice(i, 1); }
  }

  // flash lights
  for (const f of flashes) {
    if (f.life > 0) { f.life -= dt; f.light.intensity = f.peak * Math.max(0, f.life / f.max); }
    else f.light.intensity = 0;
  }
}

function ventHit() {
  vent.alive = false;
  G.ventAlive = false;
  explode(vent.pos, 4);
  G.score += 5000 * G.wave;
  G.state = 'escape'; G.stateT = 0;
  message('DIRECT HIT!', 'Pull up and get clear!', 3);
}

function updateState(dt) {
  G.stateT += dt;
  if (G.invuln > 0) G.invuln -= dt;

  if (G.state === 'playing') {
    G.fireCooldown -= dt;
    if (input.fire && G.fireCooldown <= 0) { fireLaser(); G.fireCooldown = 0.11; }
    if (input.torpQueued) fireTorpedo();
    if (G.ventAlive && player.pos.z < G.ventZ - 25) {
      G.state = 'missed'; G.stateT = 0;
      message('VENT MISSED', 'Coming round for another pass', 3);
    }
  }
  input.torpQueued = false;

  if (G.state === 'escape') {
    // chain reaction along the rift
    if (Math.random() < dt * 14 && G.stateT < 3) {
      const z = G.ventZ + rand(-80, 300);
      explode(new V3(rand(-W / 2, W / 2), rand(-H, 0), z), rand(1.5, 3.5));
      G.shake = Math.min(1.2, G.shake + 0.15);
    }
    if (G.stateT > 3 && G.stateT - dt <= 3) {
      Sfx.bigBoom();
      const bonus = Math.max(0, G.shields) * 300;
      G.score += bonus;
      message('BASTION DESTROYED', `Shield bonus ${bonus}`, 4);
    }
    if (G.stateT > 3) hud.white.style.opacity = clamp(1 - (G.stateT - 3) / 2.5, 0, 1).toFixed(3);
    if (G.stateT > 2.6 && G.stateT < 3) hud.white.style.opacity = ((G.stateT - 2.6) / 0.4).toFixed(3);
    if (G.stateT > 7.5) {
      G.wave++;
      G.shields = SHIELD_MAX;
      startWave();
    }
  }

  if (G.state === 'missed' && G.stateT > 2.8) retryRift();
  if (G.state === 'dead' && G.stateT > 3) gameOver();
}

// ---------------------------------------------------------------- main loop
const clock = new THREE.Clock();
let titleT = 0;

function frame() {
  requestAnimationFrame(frame);
  const dt = Math.min(clock.getDelta(), 0.05);

  if (G.state === 'title' || G.state === 'over') {
    // attract mode: drift down the rift
    titleT += dt;
    const z = ZT - 100 - ((titleT * 40) % 1400);
    camera.position.set(Math.sin(titleT * 0.3) * 6, -H / 2 + Math.sin(titleT * 0.5) * 6, z);
    camera.up.set(Math.sin(titleT * 0.2) * 0.2, 1, 0);
    camera.lookAt(0, -H / 2, z - 60);
    camera.updateMatrixWorld();
    player.pos.set(0, -H / 2, z - 30);
    ship.visible = false;
    headlight.position.copy(camera.position).add(tmp.set(0, 0, -15));
    sun.position.copy(camera.position).add(SUN_OFFSET);
    sun.target.position.copy(camera.position).add(tmp.set(0, 0, -60));
    sky.position.copy(camera.position);
    ventLight.intensity = 0;
    updateParticles(dt);
    updateProjectiles(dt);
    renderer.render(scene, camera);
    return;
  }

  if (G.paused) { renderer.render(scene, camera); return; }

  if (G.state !== 'dead') updatePlayer(dt);
  updateCamera(dt);
  updateAim();
  updateTargets(dt);
  updateProjectiles(dt);
  updateChains(dt);
  updateParticles(dt);
  updateState(dt);
  updateHUD(dt);
  Sfx.engine(G.speed, G.state !== 'dead' && G.state !== 'over');
  renderer.render(scene, camera);
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// initial world for the attract screen
buildLevel(1);
hud.hi.textContent = G.best;
frame();

if (DEBUG) {
  window.__game = { G, player, targets: () => targets, killTarget, startGame, buildLevel, input, camera, renderer, scene };
}
})();
