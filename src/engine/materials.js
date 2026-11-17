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

  // Luxury vinyl plank, 7.25in x 48in, warm walnut like the leasing render.
  function woodTexture() {
    const tile = 8;
    return canvasTexture(1024, tile, (g, s) => {
      const r = rng(7);
      const ppf = s / tile;
      const plankW = (7.25 / 12) * ppf;
      const rows = Math.round(s / plankW);
      const h = s / rows;
      // Neighboring planks differ only a little, as they do in a real floor; wider steps
      // read as a checkerboard from eye height.
      const tones = ['#5a3a26', '#62402b', '#553625', '#66442e', '#5e3d29', '#58392a'];
      for (let row = 0; row < rows; row++) {
        let x = -r() * 4 * ppf;
        while (x < s) {
          const len = 4 * ppf;
          const base = tones[Math.floor(r() * tones.length)];
          g.fillStyle = base;
          g.fillRect(x, row * h, len, h);
          for (let k = 0; k < 14; k++) {
            g.strokeStyle = `rgba(${r() > 0.5 ? '30,18,10' : '140,100,70'},${0.08 + r() * 0.12})`;
            g.lineWidth = 0.6 + r() * 1.6;
            const yy = row * h + r() * h;
            g.beginPath();
            g.moveTo(x, yy);
            g.bezierCurveTo(x + len * 0.3, yy + (r() - 0.5) * 6, x + len * 0.7, yy + (r() - 0.5) * 6, x + len, yy);
            g.stroke();
          }
          g.fillStyle = 'rgba(20,12,6,0.4)';
          g.fillRect(x, row * h, 1.5, h);
          x += len;
        }
        g.fillStyle = 'rgba(20,12,6,0.38)';
        g.fillRect(0, row * h, s, 1.2);
      }
    });
  }

  function carpetTexture() {
    return canvasTexture(512, 2, (g, s) => {
      const r = rng(11);
      g.fillStyle = '#a29380';
      g.fillRect(0, 0, s, s);
      speckle(g, s, r, 26000, ['#8f8170', '#b3a592', '#9a8b78', '#ab9c88'], 0.6, 1.6);
    });
  }

  function graniteTexture() {
    return canvasTexture(512, 2, (g, s) => {
      const r = rng(23);
      g.fillStyle = '#6f6f6c';
      g.fillRect(0, 0, s, s);
      speckle(g, s, r, 9000, ['#2b2b2a', '#4a4947', '#9b9a96', '#c9c7c2', '#5b5a57', '#e4e2dc'], 0.7, 3.2);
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
        wall: std(0xeceae4, 0.92),
        wallExt: std(0xe2dccf, 0.95),
        cap: std(0x34383a, 0.8),
        ceiling: std(0xf3f2ee, 0.95, 0, { side: T.FrontSide }),
        trim: std(0xf6f5f1, 0.55),
        door: std(0xf4f2ec, 0.5),
        cabinet: std(0xf0efea, 0.55),
        cabinetGap: std(0xb9b6ae, 0.7),
        granite: std(0xffffff, 0.28, 0.05, { map: granite }),
        steel: std(0xc3c6c8, 0.32, 0.75),
        darkSteel: std(0x4a4d50, 0.35, 0.7),
        blackGlass: std(0x101214, 0.15, 0.3),
        porcelain: std(0xfbfbf8, 0.18),
        basin: std(0xe8ebea, 0.12),
        chrome: std(0xdfe3e6, 0.15, 1.0),
        mirror: std(0xc9d6dc, 0.04, 1.0),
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
