// Solid models built from primitives: player ship, hunter drone, gun turret,
// surface tower, barriers and the thermal vent.
const Models = (() => {
  const std = (color, opts = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.45, ...opts });
  const glowMat = (color) => new THREE.MeshBasicMaterial({ color, toneMapped: false });

  const M = {
    hull: std(0xd8d4cc, { roughness: 0.45 }),
    hullDark: std(0x55585e),
    stripe: std(0xe07a1f, { roughness: 0.5 }),
    glass: std(0x10202c, { roughness: 0.1, metalness: 0.9 }),
    engine: glowMat(0x7fe8ff),
    enemy: std(0x2b2d33, { roughness: 0.4, metalness: 0.7 }),
    enemyPanel: std(0x4a4e57, { roughness: 0.6, metalness: 0.5 }),
    enemyEye: glowMat(0xff6a1a),
    turretBase: std(0x3a3c42, { roughness: 0.7 }),
    barrel: std(0x1d1e22, { roughness: 0.4, metalness: 0.8 }),
    red: glowMat(0xff3322),
    vent: glowMat(0xffaa33),
  };

  function mesh(geo, mat, x = 0, y = 0, z = 0) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  }

  // ---- Player: "Kestrel" interceptor. Nose points -Z. ----
  function kestrel() {
    const g = new THREE.Group();

    // fuselage: tapered body
    const body = new THREE.CylinderGeometry(0.35, 0.7, 4.6, 8);
    body.rotateX(-Math.PI / 2);
    g.add(mesh(body, M.hull, 0, 0, 0));
    const nose = new THREE.ConeGeometry(0.35, 1.6, 8);
    nose.rotateX(-Math.PI / 2);
    g.add(mesh(nose, M.hull, 0, 0, -3.1));
    // canopy
    const canopy = new THREE.SphereGeometry(0.45, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2);
    canopy.scale(1, 0.8, 2.2);
    g.add(mesh(canopy, M.glass, 0, 0.25, -1.0));

    // delta wing (extruded triangle-ish shape)
    const shape = new THREE.Shape();
    shape.moveTo(0, -1.2);
    shape.lineTo(3.6, 1.9);
    shape.lineTo(3.6, 2.4);
    shape.lineTo(0, 2.0);
    shape.lineTo(-3.6, 2.4);
    shape.lineTo(-3.6, 1.9);
    shape.closePath();
    const wingGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.14, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 1 });
    wingGeo.rotateX(Math.PI / 2);
    wingGeo.translate(0, 0.07, 0);
    g.add(mesh(wingGeo, M.hull, 0, -0.15, 0));

    // orange wing stripes
    for (const s of [-1, 1]) {
      const st = new THREE.BoxGeometry(1.6, 0.05, 0.25);
      const m = mesh(st, M.stripe, s * 1.9, 0.0, 1.25);
      m.rotation.y = s * -0.7;
      g.add(m);
    }

    // twin engine pods with glowing exhausts; also wingtip gun barrels
    for (const s of [-1, 1]) {
      const pod = new THREE.CylinderGeometry(0.38, 0.42, 2.4, 10);
      pod.rotateX(-Math.PI / 2);
      g.add(mesh(pod, M.hullDark, s * 1.1, -0.05, 1.3));
      const ex = new THREE.CircleGeometry(0.3, 12);
      const exm = new THREE.Mesh(ex, M.engine);
      exm.position.set(s * 1.1, -0.05, 2.52);
      g.add(exm);

      // canted tail fin
      const fin = new THREE.BoxGeometry(0.08, 1.0, 1.1);
      const fm = mesh(fin, M.hull, s * 0.45, 0.55, 1.6);
      fm.rotation.z = s * -0.35;
      g.add(fm);

      const gun = new THREE.CylinderGeometry(0.07, 0.07, 1.8, 6);
      gun.rotateX(-Math.PI / 2);
      g.add(mesh(gun, M.barrel, s * 3.5, -0.1, 1.2));
    }
    g.userData.guns = [new THREE.Vector3(-3.5, -0.1, 0.2), new THREE.Vector3(3.5, -0.1, 0.2)];
    g.userData.exhausts = [new THREE.Vector3(-1.1, -0.05, 2.7), new THREE.Vector3(1.1, -0.05, 2.7)];
    return g;
  }

  // ---- Enemy: "Hornet" hunter drone. Core with three swept blades. ----
  function hornet() {
    const g = new THREE.Group();
    const core = new THREE.IcosahedronGeometry(1.1, 0);
    g.add(mesh(core, M.enemy));
    const eye = new THREE.SphereGeometry(0.45, 10, 8);
    g.add(mesh(eye, M.enemyEye, 0, 0, 0.85));
    for (let i = 0; i < 3; i++) {
      const arm = new THREE.Group();
      const blade = new THREE.BoxGeometry(0.18, 2.6, 1.6);
      blade.translate(0, 2.0, -0.4);
      const bm = mesh(blade, M.enemyPanel);
      bm.rotation.x = -0.35; // swept back
      arm.add(bm);
      const tip = new THREE.BoxGeometry(0.22, 0.3, 0.3);
      arm.add(mesh(tip, M.enemyEye, 0, 3.2, -0.2));
      arm.rotation.z = (i / 3) * Math.PI * 2;
      g.add(arm);
    }
    return g;
  }

  // ---- Gun turret. Local +Y is "up" (away from mounting surface). ----
  // The head is a child that can lookAt() the player; barrels point along +Z.
  function turret() {
    const g = new THREE.Group();
    g.add(mesh(new THREE.CylinderGeometry(1.6, 2.0, 1.0, 8), M.turretBase, 0, 0.5, 0));
    g.add(mesh(new THREE.CylinderGeometry(2.2, 2.2, 0.25, 8), M.hullDark, 0, 0.12, 0));
    const head = new THREE.Group();
    head.position.set(0, 1.6, 0);
    head.add(mesh(new THREE.SphereGeometry(1.15, 14, 10), M.turretBase));
    head.add(mesh(new THREE.BoxGeometry(1.4, 0.35, 0.5), M.red, 0, 0.3, 0.95));
    for (const s of [-1, 1]) {
      const b = new THREE.CylinderGeometry(0.16, 0.2, 2.6, 8);
      b.rotateX(Math.PI / 2);
      head.add(mesh(b, M.barrel, s * 0.45, 0, 1.7));
    }
    g.add(head);
    g.userData.head = head;
    return g;
  }

  // Surface tower with a turret on top.
  function tower(height) {
    const g = new THREE.Group();
    const shaft = mesh(new THREE.BoxGeometry(3.4, height, 3.4), M.enemyPanel, 0, height / 2, 0);
    g.add(shaft);
    g.add(mesh(new THREE.BoxGeometry(4.4, 0.8, 4.4), M.hullDark, 0, height, 0));
    for (let y = 3; y < height - 1; y += 4) {
      g.add(mesh(new THREE.BoxGeometry(3.5, 0.25, 3.5), M.red, 0, y, 0));
    }
    const t = turret();
    t.position.y = height + 0.4;
    t.scale.setScalar(0.9);
    g.add(t);
    g.userData.head = t.userData.head;
    return g;
  }

  // The thermal vent: a recessed ring with a pulsing core, lies flat (faces +Y).
  function vent() {
    const g = new THREE.Group();
    const collar = mesh(new THREE.CylinderGeometry(6.5, 7.5, 1.2, 24, 1, true), M.turretBase, 0, 0.3, 0);
    collar.material = M.turretBase;
    g.add(collar);
    const ring = new THREE.TorusGeometry(5.2, 0.6, 10, 32);
    ring.rotateX(Math.PI / 2);
    g.add(mesh(ring, M.hullDark, 0, 0.9, 0));
    const coreMat = new THREE.MeshBasicMaterial({ color: 0xff8a2a, toneMapped: false });
    const core = new THREE.Mesh(new THREE.CircleGeometry(4.6, 32), coreMat);
    core.rotation.x = -Math.PI / 2;
    core.position.y = 0.15;
    g.add(core);
    // grate bars over the core
    for (let i = -3; i <= 3; i++) {
      g.add(mesh(new THREE.BoxGeometry(0.35, 0.35, Math.sqrt(Math.max(0, 22 - i * i * 1.4)) * 2), M.barrel, i * 1.3, 0.6, 0));
    }
    // warning lights around the rim
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * Math.PI * 2;
      g.add(mesh(new THREE.BoxGeometry(0.6, 0.4, 0.6), M.red, Math.cos(a) * 7.4, 0.9, Math.sin(a) * 7.4));
    }
    g.userData.core = core;
    return g;
  }

  // Fuel cell pod mounted on a surface (local +Y away from the mount). Shootable, explodes big.
  const podGlow = new THREE.MeshBasicMaterial({ color: 0x5fe0ff, toneMapped: false });
  const repairGlow = new THREE.MeshBasicMaterial({ color: 0x5dff8a, toneMapped: false });
  // repair = true gives the green shield-repair variant
  function pod(repair = false) {
    const g = new THREE.Group();
    g.add(mesh(new THREE.BoxGeometry(2.6, 0.5, 4.2), M.turretBase, 0, 0.25, 0));
    const core = mesh(new THREE.CapsuleGeometry(0.9, 2.2, 6, 12), repair ? repairGlow : podGlow, 0, 1.3, 0);
    core.rotation.x = Math.PI / 2;
    g.add(core);
    for (const z of [-1.4, 0, 1.4]) {
      const band = new THREE.TorusGeometry(1.0, 0.14, 6, 16);
      g.add(mesh(band, M.hullDark, 0, 1.3, z));
    }
    g.userData.core = core;
    return g;
  }

  return { kestrel, hornet, turret, tower, vent, pod, materials: M, mesh };
})();
