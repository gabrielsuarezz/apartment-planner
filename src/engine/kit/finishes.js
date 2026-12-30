/*
  Finishes for generic furniture. A short description becomes a shared material:

    fabric:#d8d2c4:linen     color, then weave: linen (default), boucle, velvet, knit,
                             or a print: cubes, ikat
    leather:#5a3b28          smooth with a slight sheen
    wood:walnut              a named tone (see WOOD), or wood:#8a5a3c for any color
    metal:black              black, brass, chrome, steel, white, gold, bronze, or a hex color
    stone:marble             marble, travertine, terrazzo, concrete, black
    paint:#2f4858            flat color; paint:#2f4858:gloss for lacquer
    ceramic:#f4f1ea          glazed
    wicker:#c9a66b           woven cane
    paper:#f4ead8            lamp shades; glows a little
    leaf:#3f6b3a             plant leaves
    glass, mirror

  Textures are light patterns tinted by the color, with coordinates in inches, so the same
  weave or grain looks the same size on every piece.
*/
import * as T from 'three';
import { canvasTex, seeded } from './parts.js';

export const WOOD = {
  oak: '#c2a47c',
  ash: '#dccba9',
  pine: '#d9bd8c',
  maple: '#e2c9a0',
  birch: '#e6d5b4',
  teak: '#a8713f',
  cherry: '#93502f',
  rosewood: '#5c2f22',
  walnut: '#7b5034',
  mahogany: '#6a3a26',
  espresso: '#3b2a22',
  black: '#262220',
  white: '#ece9e2',
  gray: '#8d8a84'
};

const METAL = {
  black: ['#1d1e20', 0.5, 0.55],
  brass: ['#b8935a', 0.3, 1],
  gold: ['#c9a45a', 0.25, 1],
  bronze: ['#6b4a2e', 0.4, 0.9],
  chrome: ['#dfe3e6', 0.14, 1],
  steel: ['#b9bdc0', 0.32, 0.8],
  white: ['#f1f0ec', 0.45, 0.2]
};

const STONE = {
  marble: ['#f1efea', 0.25],
  travertine: ['#d9cdb8', 0.55],
  terrazzo: ['#e4dfd6', 0.4],
  concrete: ['#a9aaa6', 0.85],
  black: ['#26272a', 0.3]
};

const textures = {};
function texture(name) {
  if (textures[name]) return textures[name];
  const r = seeded(name.length * 7919 + 13);
  let t;
  if (name === 'linen') {
    t = canvasTex(256, 256, (g, w, h) => {
      g.fillStyle = '#e9e9e9';
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 9000; i++) {
        g.fillStyle = r() > 0.5 ? 'rgba(120,120,120,0.16)' : 'rgba(255,255,255,0.3)';
        if (r() > 0.5) g.fillRect(r() * w, r() * h, 1 + r() * 4, 1);
        else g.fillRect(r() * w, r() * h, 1, 1 + r() * 4);
      }
    });
    t.repeat.set(1 / 4, 1 / 4);
  } else if (name === 'boucle') {
    t = canvasTex(256, 256, (g, w, h) => {
      g.fillStyle = '#e4e4e4';
      g.fillRect(0, 0, w, h);
      const dots = ['rgba(255,255,255,0.9)', 'rgba(170,170,170,0.55)', 'rgba(215,215,215,0.8)'];
      for (let i = 0; i < 5200; i++) {
        g.fillStyle = dots[Math.floor(r() * dots.length)];
        g.beginPath();
        g.arc(r() * w, r() * h, 0.8 + r() * 2.2, 0, Math.PI * 2);
        g.fill();
      }
    });
    t.repeat.set(1 / 5, 1 / 5);
  } else if (name === 'knit') {
    t = canvasTex(256, 256, (g, w, h) => {
      g.fillStyle = '#e6e6e6';
      g.fillRect(0, 0, w, h);
      g.strokeStyle = 'rgba(110,110,110,0.35)';
      g.lineWidth = 2;
      for (let y = 0; y < h; y += 8) {
        for (let x = (y / 8) % 2 ? 0 : 4; x < w; x += 8) {
          g.beginPath();
          g.moveTo(x, y);
          g.lineTo(x + 4, y + 7);
          g.lineTo(x + 8, y);
          g.stroke();
        }
      }
    });
    t.repeat.set(1 / 3, 1 / 3);
  } else if (name === 'cubes') {
    // tumbling blocks: hexagons with three spokes each, in mixed colors on cream
    const side = 32, wide = side * Math.sqrt(3), inks = ['#2f7f86', '#a8324f', '#b8892c', '#5a6b8a', '#c2603a'];
    t = canvasTex(Math.round(wide * 5), side * 15, (g, w, h) => {
      const k = w / (wide * 5);
      g.fillStyle = '#f1e9d8';
      g.fillRect(0, 0, w, h);
      g.lineWidth = 6;
      g.lineJoin = 'round';
      for (let row = -1; row <= 10; row++) {
        for (let col = -1; col <= 5; col++) {
          const x = (col + (((row % 2) + 2) % 2 ? 0.5 : 0)) * wide * k, y = row * side * 1.5;
          const at = (a) => [x + Math.sin((a * Math.PI) / 3) * side * k, y - Math.cos((a * Math.PI) / 3) * side];
          g.strokeStyle = inks[(((col + 5) % 5) * 2 + ((row + 10) % 10) * 3) % 5];
          g.beginPath();
          [0, 1, 2, 3].forEach((a, n) => (n ? g.lineTo(...at(a)) : g.moveTo(...at(a))));
          [1, 3, 5].forEach((a) => { g.moveTo(x, y); g.lineTo(...at(a)); });
          g.stroke();
        }
      }
    });
    t.repeat.set(1 / 20, 1 / 34.6);
  } else if (name === 'ikat') {
    // broken, wavering stripes in cream, mustard, rust and charcoal
    const inks = ['#efe6d2', '#c99a3a', '#5d5f63', '#efe6d2', '#b5562c', '#8d8f8c', '#efe6d2', '#3f5f70'];
    t = canvasTex(256, 256, (g, w, h) => {
      g.fillStyle = '#efe6d2';
      g.fillRect(0, 0, w, h);
      inks.forEach((c, i) => {
        g.fillStyle = c;
        for (let y = 0; y < h; y += 4) {
          const wob = Math.sin((y / h) * Math.PI * 4 + i) * 7 + (r() - 0.5) * 9, len = 20 + r() * 12;
          if (r() > 0.12) g.fillRect(i * 32 + wob, y, len, 4);
        }
      });
    });
    t.repeat.set(1 / 11, 1 / 11);
  } else if (name === 'velvet') {
    t = canvasTex(128, 128, (g, w, h) => {
      g.fillStyle = '#ececec';
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 2600; i++) {
        g.fillStyle = r() > 0.5 ? 'rgba(150,150,150,0.1)' : 'rgba(255,255,255,0.14)';
        g.fillRect(r() * w, r() * h, 2, 2);
      }
    });
    t.repeat.set(1 / 6, 1 / 6);
  } else if (name === 'leather') {
    t = canvasTex(256, 256, (g, w, h) => {
      g.fillStyle = '#e8e8e8';
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 1400; i++) {
        g.strokeStyle = `rgba(90,90,90,${0.05 + r() * 0.1})`;
        g.lineWidth = 0.6 + r();
        const x = r() * w, y = r() * h;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + (r() - 0.5) * 14, y + (r() - 0.5) * 14);
        g.stroke();
      }
    });
    t.repeat.set(1 / 8, 1 / 8);
  } else if (name === 'grain') {
    // Long, faint streaks that wrap on every edge, so the tile never shows a seam.
    t = canvasTex(1024, 512, (g, w, h) => {
      g.fillStyle = '#e6e6e6';
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 170; i++) {
        const y0 = r() * h, amp = 1 + r() * 5, waves = 1 + Math.floor(r() * 3), phase = r() * 6.28;
        g.strokeStyle = r() > 0.45 ? `rgba(95,95,95,${0.04 + r() * 0.11})` : `rgba(255,255,255,${0.08 + r() * 0.16})`;
        g.lineWidth = 0.6 + r() * 2.6;
        for (const shift of [-h, 0, h]) {
          g.beginPath();
          for (let x = 0; x <= w; x += 32) {
            const y = y0 + shift + Math.sin((x / w) * Math.PI * 2 * waves + phase) * amp;
            if (x) g.lineTo(x, y); else g.moveTo(x, y);
          }
          g.stroke();
        }
      }
    });
    t.repeat.set(1 / 60, 1 / 30);
  } else if (name === 'marble') {
    t = canvasTex(512, 512, (g, w, h) => {
      g.fillStyle = '#f4f4f4';
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 26; i++) {
        g.strokeStyle = `rgba(120,120,125,${0.06 + r() * 0.2})`;
        g.lineWidth = 0.5 + r() * 2.5;
        let x = r() * w, y = r() * h;
        g.beginPath();
        g.moveTo(x, y);
        for (let k = 0; k < 14; k++) {
          x += 18 + r() * 40;
          y += (r() - 0.5) * 60;
          g.lineTo(x, y);
        }
        g.stroke();
      }
    });
    t.repeat.set(1 / 30, 1 / 30);
  } else if (name === 'terrazzo') {
    t = canvasTex(256, 256, (g, w, h) => {
      g.fillStyle = '#efefef';
      g.fillRect(0, 0, w, h);
      const chips = ['rgba(90,90,90,0.55)', 'rgba(160,150,140,0.6)', 'rgba(205,190,170,0.7)', 'rgba(60,70,80,0.45)'];
      for (let i = 0; i < 520; i++) {
        g.fillStyle = chips[Math.floor(r() * chips.length)];
        g.beginPath();
        g.ellipse(r() * w, r() * h, 1 + r() * 4, 1 + r() * 2.5, r() * Math.PI, 0, Math.PI * 2);
        g.fill();
      }
    });
    t.repeat.set(1 / 10, 1 / 10);
  } else if (name === 'speckle') {
    t = canvasTex(256, 256, (g, w, h) => {
      g.fillStyle = '#e9e9e9';
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 5000; i++) {
        g.fillStyle = r() > 0.5 ? 'rgba(120,120,120,0.2)' : 'rgba(255,255,255,0.3)';
        g.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2);
      }
    });
    t.repeat.set(1 / 12, 1 / 12);
  } else if (name === 'wicker') {
    t = canvasTex(128, 128, (g, w, h) => {
      g.fillStyle = '#dcdcdc';
      g.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 16) {
        for (let x = 0; x < w; x += 16) {
          const flip = ((x + y) / 16) % 2 === 0;
          g.fillStyle = flip ? 'rgba(255,255,255,0.55)' : 'rgba(110,110,110,0.3)';
          if (flip) g.fillRect(x + 1, y + 4, 14, 8);
          else g.fillRect(x + 4, y + 1, 8, 14);
        }
      }
    });
    t.repeat.set(1 / 2.5, 1 / 2.5);
  }
  textures[name] = t;
  return t;
}

const cache = new Map();
const hex = (v, fallback) => (/^#[0-9a-f]{3,8}$/i.test(v || '') ? v : fallback);

function make(desc) {
  const [kind, a, b] = desc.split(':');
  const std = (o) => new T.MeshStandardMaterial(Object.assign({ envMapIntensity: 0.45 }, o));
  switch (kind) {
    case 'fabric': {
      const weave = ['linen', 'boucle', 'velvet', 'knit', 'cubes', 'ikat'].includes(b) ? b : 'linen';
      const map = texture(weave);
      const bump = weave === 'boucle' ? 0.04 : weave === 'knit' ? 0.03 : 0.012;
      return std({ color: hex(a, '#d8d2c4'), map, bumpMap: map, bumpScale: bump, roughness: weave === 'velvet' ? 0.8 : 0.95, side: weave === 'boucle' ? T.DoubleSide : T.FrontSide });
    }
    case 'leather': {
      const map = texture('leather');
      return std({ color: hex(a, '#5a3b28'), map, bumpMap: map, bumpScale: 0.01, roughness: 0.5, metalness: 0.02 });
    }
    case 'wood': {
      const color = WOOD[a] || hex(a, WOOD.oak);
      const painted = a === 'white' || a === 'black';
      return std({ color, map: texture('grain'), roughness: painted ? 0.55 : 0.48 });
    }
    case 'metal': {
      const [color, roughness, metalness] = METAL[a] || [hex(a, '#1d1e20'), 0.4, 0.8];
      const m = std({ color, roughness, metalness });
      m.envMapIntensity = metalness > 0.5 ? 1.0 : 0.45;
      return m;
    }
    case 'stone': {
      const [color, roughness] = STONE[a] || [hex(a, '#f1efea'), 0.3];
      const map = texture(a === 'terrazzo' ? 'terrazzo' : a === 'concrete' || a === 'travertine' ? 'speckle' : 'marble');
      return std({ color, map, roughness });
    }
    case 'paint':
      return std({ color: hex(a, '#f0efea'), roughness: b === 'gloss' ? 0.2 : 0.6 });
    case 'ceramic':
      return std({ color: hex(a, '#f4f1ea'), roughness: 0.22 });
    case 'wicker': {
      const map = texture('wicker');
      return std({ color: hex(a, '#c9a66b'), map, bumpMap: map, bumpScale: 0.03, roughness: 0.85 });
    }
    case 'paper': {
      const color = hex(a, '#f4ead8');
      return std({ color, roughness: 0.9, emissive: color, emissiveIntensity: 0.35, side: T.DoubleSide });
    }
    case 'leaf':
      return std({ color: hex(a, '#3f6b3a'), roughness: 0.7, side: T.DoubleSide });
    case 'glass':
      return new T.MeshStandardMaterial({ color: hex(a, '#cfe3ea'), roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.3, depthWrite: false, envMapIntensity: 1 });
    case 'mirror':
      return new T.MeshStandardMaterial({ color: '#e6eef1', roughness: 0.03, metalness: 1, envMapIntensity: 1.6 });
    case 'screen':
      return new T.MeshStandardMaterial({ color: '#060709', roughness: 0.06, metalness: 0.1, envMapIntensity: 1, emissive: '#0b0e12' });
    default:
      return std({ color: hex(desc, '#b9b2a6'), roughness: 0.8 });
  }
}

/** The shared material for a finish description. Do not dispose or modify what this returns. */
export function finish(desc) {
  const key = desc || 'paint:#b9b2a6';
  let m = cache.get(key);
  if (!m) {
    m = make(key);
    cache.set(key, m);
  }
  return m;
}

/** Looks up a named part in a spec's finishes, with a fallback description. */
export function part(spec, name, fallback) {
  return finish((spec.finish && spec.finish[name]) || fallback);
}

/** The color of a finish description, for swatches and pickers. */
export function finishColor(desc) {
  const [kind, a] = (desc || '').split(':');
  if (kind === 'wood') return WOOD[a] || hex(a, WOOD.oak);
  if (kind === 'metal') return (METAL[a] || [hex(a, '#1d1e20')])[0];
  if (kind === 'stone') return (STONE[a] || [hex(a, '#f1efea')])[0];
  return hex(a, '#b9b2a6');
}
