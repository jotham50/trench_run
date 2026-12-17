// Procedurally generated textures (canvas), so no image files are needed.
const Tex = (() => {
  function rng(seed) {
    let s = seed >>> 0;
    return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  }

  function canvas(size) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    return [c, c.getContext('2d')];
  }

  // Hull panelling: plates of slightly different tone, seams, rivets, vents.
  // Returns {map, bump} sharing the same layout.
  function panels(seed, base, variance, size = 512) {
    const r = rng(seed);
    const [c, g] = canvas(size);
    const [bc, bg] = canvas(size);
    g.fillStyle = `rgb(${base},${base},${base + 4})`;
    g.fillRect(0, 0, size, size);
    bg.fillStyle = '#808080';
    bg.fillRect(0, 0, size, size);

    // recursive subdivision into plates
    const plates = [];
    (function split(x, y, w, h, depth) {
      if (depth > 4 || (w < 70 && h < 70) || (depth > 1 && r() < 0.18)) { plates.push([x, y, w, h]); return; }
      if (w > h ? r() < 0.8 : r() < 0.2) {
        const s = Math.round(w * (0.3 + r() * 0.4));
        split(x, y, s, h, depth + 1); split(x + s, y, w - s, h, depth + 1);
      } else {
        const s = Math.round(h * (0.3 + r() * 0.4));
        split(x, y, w, s, depth + 1); split(x, y + s, w, h - s, depth + 1);
      }
    })(0, 0, size, size, 0);

    for (const [x, y, w, h] of plates) {
      const v = base + (r() - 0.5) * variance;
      g.fillStyle = `rgb(${v | 0},${v | 0},${(v + 5) | 0})`;
      g.fillRect(x + 1, y + 1, w - 2, h - 2);
      const height = 110 + r() * 60 | 0;
      bg.fillStyle = `rgb(${height},${height},${height})`;
      bg.fillRect(x + 2, y + 2, w - 4, h - 4);

      // seams
      g.strokeStyle = 'rgba(0,0,0,0.6)'; g.lineWidth = 2;
      g.strokeRect(x + 1, y + 1, w - 2, h - 2);
      bg.strokeStyle = '#202020'; bg.lineWidth = 3;
      bg.strokeRect(x + 1, y + 1, w - 2, h - 2);

      // rivets along edges
      if (r() < 0.5) {
        g.fillStyle = 'rgba(0,0,0,0.45)';
        bg.fillStyle = '#e0e0e0';
        for (let i = 8; i < w - 6; i += 14) {
          g.fillRect(x + i, y + 5, 2, 2); g.fillRect(x + i, y + h - 7, 2, 2);
          bg.fillRect(x + i, y + 5, 2, 2); bg.fillRect(x + i, y + h - 7, 2, 2);
        }
      }
      // vent grilles
      if (w > 60 && h > 40 && r() < 0.3) {
        const gx = x + 10, gy = y + 10, gw = Math.min(w - 20, 80), gh = Math.min(h - 20, 40);
        g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(gx, gy, gw, gh);
        bg.fillStyle = '#303030'; bg.fillRect(gx, gy, gw, gh);
        g.fillStyle = 'rgba(255,255,255,0.08)';
        bg.fillStyle = '#909090';
        for (let i = gy + 3; i < gy + gh - 2; i += 6) { g.fillRect(gx + 2, i, gw - 4, 2); bg.fillRect(gx + 2, i, gw - 4, 2); }
      }
      // pipes / conduits
      if (r() < 0.12) {
        const horiz = w > h;
        g.fillStyle = 'rgba(255,255,255,0.10)';
        bg.fillStyle = '#d0d0d0';
        if (horiz) { g.fillRect(x, y + h / 2 - 4, w, 8); bg.fillRect(x, y + h / 2 - 4, w, 8); }
        else { g.fillRect(x + w / 2 - 4, y, 8, h); bg.fillRect(x + w / 2 - 4, y, 8, h); }
      }
      // grime
      if (r() < 0.25) {
        const grd = g.createLinearGradient(x, y, x, y + h);
        grd.addColorStop(0, 'rgba(0,0,0,0)'); grd.addColorStop(1, 'rgba(0,0,0,0.25)');
        g.fillStyle = grd; g.fillRect(x, y, w, h);
      }
    }
    // fine noise
    const img = g.getImageData(0, 0, size, size), d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const n = (r() - 0.5) * 10;
      d[i] += n; d[i + 1] += n; d[i + 2] += n;
    }
    g.putImageData(img, 0, 0);

    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    const bump = new THREE.CanvasTexture(bc);
    for (const t of [map, bump]) {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = 8;
    }
    return { map, bump };
  }

  function hazard() {
    const [c, g] = canvas(256);
    g.fillStyle = '#1a1a1a'; g.fillRect(0, 0, 256, 256);
    g.fillStyle = '#d9a514';
    for (let i = -256; i < 512; i += 64) {
      g.beginPath();
      g.moveTo(i, 0); g.lineTo(i + 32, 0); g.lineTo(i + 32 + 256, 256); g.lineTo(i + 256, 256);
      g.closePath(); g.fill();
    }
    g.fillStyle = 'rgba(0,0,0,0.3)';
    for (let i = 0; i < 300; i++) g.fillRect(Math.random() * 256, Math.random() * 256, 3, 3);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  }

  function glow(inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)') {
    const [c, g] = canvas(64);
    const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grd.addColorStop(0, inner); grd.addColorStop(0.25, inner.replace(/[\d.]+\)$/, '0.6)'));
    grd.addColorStop(1, outer);
    g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  }

  // A banded gas giant for the sky.
  function planet() {
    const [c, g] = canvas(512);
    const r = rng(7);
    for (let y = 0; y < 512; y++) {
      const band = Math.sin(y * 0.05 + Math.sin(y * 0.013) * 3) * 0.5 + 0.5;
      const rr = 120 + band * 70 + r() * 6, gg = 70 + band * 40 + r() * 6, bb = 50 + band * 25;
      g.fillStyle = `rgb(${rr | 0},${gg | 0},${bb | 0})`;
      g.fillRect(0, y, 512, 1);
    }
    g.fillStyle = 'rgba(255,220,180,0.25)';
    g.beginPath(); g.ellipse(330, 300, 40, 18, 0, 0, Math.PI * 2); g.fill();
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  return { panels, hazard, glow, planet };
})();
