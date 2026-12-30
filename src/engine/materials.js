/* Procedural textures and shared materials. Texture tiles are sized in feet so
   floors and counters read at true scale when UVs are in plan feet. */
import * as T from 'three';

  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function canvasTexture(size, tileFeet, draw) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    draw(c.getContext('2d'), size);
    const tex = new T.CanvasTexture(c);
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    tex.colorSpace = T.SRGBColorSpace;
    tex.anisotropy = 8;
    tex.repeat.set(1 / tileFeet, 1 / tileFeet);
    return tex;
  }

  function speckle(g, size, r, count, colors, minR, maxR) {
    for (let i = 0; i < count; i++) {
      g.fillStyle = colors[Math.floor(r() * colors.length)];
      const rad = minR + r() * (maxR - minR);
      g.beginPath();
      g.arc(r() * size, r() * size, rad, 0, Math.PI * 2);
      g.fill();
    }
  }

  // Luxury vinyl plank, 7.25in x 48in, the gray-brown streaked oak in the 3D tour. The boards
  // run north to south there, so the texture is turned a quarter.
  function woodTexture() {
    const tile = 8;
    const tex = canvasTexture(1024, tile, (g, s) => {
      const r = rng(7);
      const ppf = s / tile;
      const plankW = (7.25 / 12) * ppf;
      const rows = Math.round(s / plankW);
      const h = s / rows;
      // Neighboring planks differ only a little, as they do in a real floor; wider steps
      // read as a checkerboard from eye height.
      const tones = ['#917a68', '#9b8371', '#8a7463', '#a18a77', '#957e6c', '#86705f'];
      for (let row = 0; row < rows; row++) {
        let x = -r() * 4 * ppf;
        while (x < s) {
          const len = 4 * ppf;
          g.save();
          g.beginPath();
          g.rect(x, row * h, len, h);
          g.clip();
          g.fillStyle = tones[Math.floor(r() * tones.length)];
          g.fillRect(x, row * h, len, h);
          // long smoky streaks, then fine grain
          for (let k = 0; k < 46; k++) {
            const streak = k < 9;
            g.strokeStyle = r() > 0.45
              ? `rgba(58,44,34,${(streak ? 0.1 : 0.06) + r() * 0.13})`
              : `rgba(186,170,154,${(streak ? 0.08 : 0.05) + r() * 0.12})`;
            g.lineWidth = streak ? 3 + r() * 7 : 0.5 + r() * 1.3;
            const yy = row * h + r() * h, x0 = x + r() * len * 0.5 - len * 0.15, l = len * (0.35 + r() * 0.75);
            g.beginPath();
            g.moveTo(x0, yy);
            g.bezierCurveTo(x0 + l * 0.3, yy + (r() - 0.5) * 7, x0 + l * 0.7, yy + (r() - 0.5) * 7, x0 + l, yy);
            g.stroke();
          }
          g.restore();
          g.fillStyle = 'rgba(38,28,22,0.45)';
          g.fillRect(x, row * h, 1.4, h);
          x += len;
        }
        g.fillStyle = 'rgba(38,28,22,0.4)';
        g.fillRect(0, row * h, s, 1.2);
      }
    });
    tex.rotation = Math.PI / 2;
    return tex;
  }

  function carpetTexture() {
    return canvasTexture(512, 2, (g, s) => {
      const r = rng(11);
      g.fillStyle = '#c4b8ab';
      g.fillRect(0, 0, s, s);
      speckle(g, s, r, 26000, ['#ad9f92', '#d6cbbf', '#b8ab9e', '#cbbfb2', '#a09386'], 0.6, 1.7);
    });
  }

  // Black, gray and white granite with grains up to an inch across.
  function graniteTexture() {
    return canvasTexture(1024, 2.5, (g, s) => {
      const r = rng(23);
      g.fillStyle = '#8b8987';
      g.fillRect(0, 0, s, s);
      const grain = (count, colors, lo, hi) => {
        for (let i = 0; i < count; i++) {
          const rad = lo + r() * r() * (hi - lo), cx = r() * s, cy = r() * s, turn = r() * 6.3;
          g.fillStyle = colors[Math.floor(r() * colors.length)];
          // drawn on both sides of an edge it crosses, so the tile repeats without a seam
          [[0, 0], [s, 0], [-s, 0], [0, s], [0, -s]].forEach(([ox, oy]) => {
            const px = cx + ox, py = cy + oy;
            if (px < -hi || py < -hi || px > s + hi || py > s + hi) return;
            g.beginPath();
            for (let k = 0; k < 7; k++) {
              const a = turn + (k / 7) * Math.PI * 2, q = rad * (0.6 + ((k * 37 + i * 13) % 10) / 14);
              g.lineTo(px + Math.cos(a) * q * 1.3, py + Math.sin(a) * q * 0.8);
            }
            g.fill();
          });
        }
      };
      grain(3600, ['#b9b6b4', '#cfccc9', '#aba8a6', '#dcd9d6'], 6, 34);
      grain(3400, ['#2a2929', '#3c3a3a', '#1c1b1b', '#575452'], 2.5, 17);
      grain(5000, ['#e8e6e3', '#cfccc9', '#242323', '#6e6b69'], 0.7, 4);
    });
  }

  // Strips of pale aqua glass, 5/8in tall in random lengths, in white grout.
  function glassTileTexture(tones) {
    return canvasTexture(1024, 2, (g, s) => {
      const r = rng(41), rows = 40, h = s / rows;
      g.fillStyle = '#e4e9e5';
      g.fillRect(0, 0, s, s);
      for (let row = 0; row < rows; row++) {
        let x = -r() * 200;
        while (x < s) {
          const len = 90 + r() * 260;
          g.fillStyle = tones[Math.floor(r() * tones.length)];
          g.fillRect(x + 1.5, row * h + 1.5, len - 3, h - 3);
          g.fillStyle = 'rgba(255,255,255,0.28)';
          g.fillRect(x + 1.5, row * h + 1.5, len - 3, 4);
          x += len;
        }
      }
    });
  }

  // Beige 8in ceramic around the tubs.
  function wallTileTexture() {
    return canvasTexture(512, 2, (g, s) => {
      const r = rng(17), n = 3, c = s / n;
      g.fillStyle = '#efe9df';
      g.fillRect(0, 0, s, s);
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        const v = Math.floor(r() * 6);
        g.fillStyle = `rgb(${222 + v},${211 + v},${195 + v})`;
        g.fillRect(i * c + 2, j * c + 2, c - 4, c - 4);
      }
      speckle(g, s, r, 1600, ['rgba(255,250,240,0.35)', 'rgba(190,176,156,0.25)'], 1, 5);
    });
  }

  function concreteTexture() {
    return canvasTexture(512, 4, (g, s) => {
      const r = rng(5);
      g.fillStyle = '#a9aaa6';
      g.fillRect(0, 0, s, s);
      speckle(g, s, r, 14000, ['#9d9e9a', '#b4b5b1', '#a3a4a0'], 0.8, 2.4);
      g.strokeStyle = 'rgba(70,70,68,0.35)';
      g.lineWidth = 2;
      g.strokeRect(0, 0, s, s);
    });
  }

  function grassTexture() {
    return canvasTexture(512, 6, (g, s) => {
      const r = rng(3);
      g.fillStyle = '#6f8f52';
      g.fillRect(0, 0, s, s);
      speckle(g, s, r, 20000, ['#61804a', '#7c9b5c', '#68884d', '#86a466'], 0.7, 2.0);
    });
  }

  const std = (color, rough, metal, extra) =>
    new T.MeshStandardMaterial(Object.assign({ color, roughness: rough, metalness: metal || 0 }, extra || {}));

export function buildMaterials() {
      const wood = woodTexture();
      const carpet = carpetTexture();
      const granite = graniteTexture();
      const concrete = concreteTexture();
      const grass = grassTexture();
      const mats = {
        floor: {
          wood: std(0xffffff, 0.62, 0, { map: wood }),
          carpet: std(0xffffff, 0.98, 0, { map: carpet, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }),
          concrete: std(0xffffff, 0.92, 0, { map: concrete, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })
        },
        wall: std(0xf0e9df, 0.92),
        wallExt: std(0xe2dccf, 0.95),
        cap: std(0x34383a, 0.8),
        ceiling: std(0xf3f2ee, 0.95, 0, { side: T.FrontSide }),
        trim: std(0xfaf5ec, 0.6),
        door: std(0xf9f4ea, 0.5, 0, { vertexColors: true }),
        cabinet: std(0xf0efea, 0.55),
        cabinetGap: std(0xb9b6ae, 0.7),
        upper: std(0xb9b2a8, 0.42),
        glassTile: std(0xffffff, 0.12, 0.05, { map: glassTileTexture(['#ccd9d3', '#d3dfda', '#c4d3cc', '#d8e2dd', '#bfcfc8']) }),
        // the same glass away from the under-cabinet lights, where it looks its own sea green
        glassTileDeep: std(0xffffff, 0.1, 0.05, { map: glassTileTexture(['#8ba49b', '#94ada4', '#829b92', '#9bb2a9', '#7c958c']) }),
        wallTile: std(0xffffff, 0.3, 0, { map: wallTileTexture() }),
        sink: std(0x6d625c, 0.35, 0.6),
        fanBlade: std(0xdedbd5, 0.5),
        blind: std(0xf4f2ec, 0.7),
        frameDark: std(0x5b5a58, 0.35, 0.6),
        granite: std(0xffffff, 0.28, 0.05, { map: granite }),
        steel: std(0xb5afa7, 0.36, 0.72),
        stainless: std(0x96928d, 0.36, 0.72),
        pull: std(0xa3a19d, 0.32, 0.7),
        darkSteel: std(0x4a4d50, 0.35, 0.7),
        blackGlass: std(0x101214, 0.15, 0.3),
        porcelain: std(0xfbfbf8, 0.18),
        basin: std(0xe8ebea, 0.12),
        chrome: std(0xbab7b3, 0.2, 0.9),
        mirror: std(0xcfcfca, 0.1, 0.35),
        glass: new T.MeshStandardMaterial({ color: 0xbfdbe4, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.22, depthWrite: false }),
        frame: std(0xeeeeea, 0.45),
        rail: std(0x23272a, 0.5, 0.6),
        wire: std(0xe6e6e2, 0.45, 0.3),
        appliance: std(0xf7f7f5, 0.3),
        heater: std(0xd9d8d2, 0.5),
        grass: std(0xffffff, 1.0, 0, { map: grass }),
        slab: std(0xcfcac0, 0.95),
        trunk: std(0x8a7560, 0.95),
        frond: std(0x47703a, 0.85, 0, { side: T.DoubleSide }),
        clothes: [0x2f4858, 0xa8b5c0, 0x6b4f3a, 0xd9cfc1, 0x8c3b3b, 0x3d3d3d, 0xc6a46b].map((c) => std(c, 0.95)),
        measure: new T.MeshBasicMaterial({ color: 0xe0644a, depthTest: false, transparent: true }),
        light: new T.MeshBasicMaterial({ color: 0xfff6e5 })
      };
      const tune = (m) => { if (m && m.isMeshStandardMaterial) m.envMapIntensity = m.metalness > 0.5 ? 1.0 : 0.45; };
      Object.values(mats).forEach((m) => (Array.isArray(m) ? m.forEach(tune) : m.isMaterial ? tune(m) : Object.values(m).forEach(tune)));
      return mats;
}
