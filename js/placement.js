/* Furniture placement: select, drag, rotate, clearances to walls, saved layouts.
   Positions are plan feet (x east, y south); rotation is degrees, 0 = back toward north. */
(function () {
  const T = THREE;
  const SNAP = 1 / 12;
  const FLUSH = 0.25;

  window.initPlacement = function (api) {
    const { scene, plan, planId, store, fmt } = api;
    const catalog = {};
    (window.FURNITURE_CATALOG || []).forEach((c) => (catalog[c.id] = c));
    const group = new T.Group();
    scene.add(group);
    const uid = () => Math.random().toString(36).slice(2, 9);

    const defaults = (window.DEFAULT_LAYOUTS || {})[planId] || [];
    const seed = () => defaults.map((p) => Object.assign({ uid: uid() }, p));
    const saved = store.get('layout:' + planId, null);
    let layout;
    if (!saved) layout = seed();
    else {
      // Pieces added to the starting layout after an arrangement was saved still appear, once.
      const seeded = store.get('seeded:' + planId, null) ||
        defaults.filter((p) => saved.some((e) => e.item === p.item)).map((p) => p.id);
      layout = saved.concat(defaults.filter((p) => !seeded.includes(p.id)).map((p) => Object.assign({ uid: uid() }, p)));
    }
    store.set('seeded:' + planId, defaults.map((p) => p.id));
    layout = layout.filter((e) => catalog[e.item]);
    store.set('layout:' + planId, layout);
    const objs = new Map();
    let selected = null;
    let drag = null;

    const accent = new T.Color(0x0d6b67), warn = new T.Color(0xd4573d);
    const lineMat = new T.MeshBasicMaterial({ color: accent, depthTest: false, transparent: true, opacity: 0.95 });
    const outlineMat = new T.LineBasicMaterial({ color: accent, depthTest: false, transparent: true });
    const fillMat = new T.MeshBasicMaterial({ color: accent, depthTest: false, transparent: true, opacity: 0.08 });
    const sel = new T.Group();
    sel.visible = false;
    scene.add(sel);
    const guides = new T.Group();
    scene.add(guides);

    const labelLayer = document.getElementById('clear-labels');
    const labels = [0, 1, 2, 3].map(() => {
      const el = document.createElement('div');
      el.className = 'clear-label';
      el.hidden = true;
      labelLayer.appendChild(el);
      return { el, at: new T.Vector3() };
    });

    const listeners = [];
    function changed() { listeners.forEach((f) => f()); }
    function save() {
      store.set('layout:' + planId, layout.filter((e) => !e.ghost));
      changed();
    }

    // Resolves size options (TV sizes, chair sizes) and the adjustable height for one placed piece.
    function specFor(entry) {
      const s = catalog[entry.item];
      let out = s;
      if (s.sizes) {
        const size = s.sizes[entry.size] ? entry.size : s.defaultSize;
        out = Object.assign({}, s, s.sizes[size], { size });
      }
      if (s.defaultElev != null) {
        const elev = entry.elev != null ? entry.elev : s.defaultElev;
        out = Object.assign({}, out, { elev }, s.heightRange ? { h: elev } : {});
      }
      return out;
    }
    const sizeLabel = (s, k) => (s.sizes[k] && s.sizes[k].label) || `${k}"`;
    const mounted = (e) => catalog[e.item].mount === 'wall';

    function dims(entry) {
      const s = specFor(entry);
      const a = (entry.rot * Math.PI) / 180;
      const w = s.w / 12, d = s.d / 12;
      const bw = Math.abs(w * Math.cos(a)) + Math.abs(d * Math.sin(a));
      const bd = Math.abs(w * Math.sin(a)) + Math.abs(d * Math.cos(a));
      return { w, d, x0: entry.x - bw / 2, x1: entry.x + bw / 2, y0: entry.y - bd / 2, y1: entry.y + bd / 2 };
    }

    function place(entry) {
      const o = objs.get(entry.uid);
      o.position.set(entry.x, 0, entry.y);
      o.rotation.y = (entry.rot * Math.PI) / 180;
      api.invalidate();
    }

    function addObject(entry) {
      const o = FURNITURE.build(specFor(entry));
      o.userData.uid = entry.uid;
      group.add(o);
      objs.set(entry.uid, o);
      place(entry);
    }

    function removeObject(id) {
      const o = objs.get(id);
      if (!o) return;
      group.remove(o);
      o.traverse((c) => { if (c.geometry) c.geometry.dispose(); });
      objs.delete(id);
      api.invalidate();
    }

    layout.forEach(addObject);

    /* ---------- obstacles and clearances ---------- */
    function obstacles(self) {
      const list = [];
      api.wallColliders().forEach((c) => {
        if (c.kind === 'box') list.push(c);
        else if (Math.abs(c.ax - c.bx) < 1e-4 || Math.abs(c.ay - c.by) < 1e-4) {
          list.push({ x0: Math.min(c.ax, c.bx) - c.r, x1: Math.max(c.ax, c.bx) + c.r, y0: Math.min(c.ay, c.by) - c.r, y1: Math.max(c.ay, c.by) + c.r, wall: true });
        }
      });
      // Wall-mounted pieces hang above furniture, so they only collide with walls and fixtures.
      layout.forEach((e) => { if (e.uid !== self.uid && !e.ghost && !mounted(e) && !mounted(self)) list.push(dims(e)); });
      return list;
    }

    function clearances(entry) {
      const b = dims(entry);
      const cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2;
      const obs = obstacles(entry);
      const out = { e: Infinity, w: Infinity, n: Infinity, s: Infinity, overlap: false };
      const eps = 0.02;
      obs.forEach((r) => {
        if (r.x0 < b.x1 - eps && r.x1 > b.x0 + eps && r.y0 < b.y1 - eps && r.y1 > b.y0 + eps) out.overlap = true;
        if (cy > r.y0 && cy < r.y1) {
          if (r.x0 >= b.x1 - eps) out.e = Math.min(out.e, Math.max(0, r.x0 - b.x1));
          if (r.x1 <= b.x0 + eps) out.w = Math.min(out.w, Math.max(0, b.x0 - r.x1));
        }
        if (cx > r.x0 && cx < r.x1) {
          if (r.y0 >= b.y1 - eps) out.s = Math.min(out.s, Math.max(0, r.y0 - b.y1));
          if (r.y1 <= b.y0 + eps) out.n = Math.min(out.n, Math.max(0, b.y0 - r.y1));
        }
      });
      return { b, cx, cy, c: out };
    }

    function drawSelection() {
      sel.clear();
      guides.clear();
      labels.forEach((l) => (l.el.hidden = true));
      if (!selected) { sel.visible = false; renderCard(); return; }
      const entry = layout.find((e) => e.uid === selected);
      const { w, d } = dims(entry);
      const { b, cx, cy, c } = clearances(entry);
      const color = c.overlap ? warn : accent;
      outlineMat.color.copy(color);
      fillMat.color.copy(color);
      lineMat.color.copy(accent);
      const pts = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].map(([x, z]) => new T.Vector3(x, 0, z));
      const loop = new T.LineLoop(new T.BufferGeometry().setFromPoints(pts), outlineMat);
      loop.renderOrder = 998;
      const fill = new T.Mesh(new T.PlaneGeometry(w, d), fillMat);
      fill.rotation.x = -Math.PI / 2;
      fill.renderOrder = 997;
      sel.add(loop, fill);
      sel.position.set(entry.x, 0.05, entry.y);
      sel.rotation.y = (entry.rot * Math.PI) / 180;
      sel.visible = true;

      const seg = (x0, z0, x1, z1) => {
        const len = Math.hypot(x1 - x0, z1 - z0);
        if (len < 0.01) return;
        const m = new T.Mesh(new T.BoxGeometry(len, 0.02, 0.06), lineMat);
        m.position.set((x0 + x1) / 2, 0.14, (z0 + z1) / 2);
        m.rotation.y = -Math.atan2(z1 - z0, x1 - x0);
        m.renderOrder = 999;
        guides.add(m);
      };
      const runs = [
        ['e', b.x1, cy, b.x1 + c.e, cy],
        ['w', b.x0, cy, b.x0 - c.w, cy],
        ['s', cx, b.y1, cx, b.y1 + c.s],
        ['n', cx, b.y0, cx, b.y0 - c.n]
      ];
      runs.forEach(([k, x0, z0, x1, z1], i) => {
        const dist = c[k];
        if (!isFinite(dist) || dist < 1 / 24 || dist > 30) return;
        seg(x0, z0, x1, z1);
        const tick = (x, z) => (k === 'e' || k === 'w' ? seg(x, z - 0.25, x, z + 0.25) : seg(x - 0.25, z, x + 0.25, z));
        tick(x1, z1);
        labels[i].el.textContent = fmt(dist);
        labels[i].el.hidden = false;
        labels[i].at.set((x0 + x1) / 2, 0.15, (z0 + z1) / 2);
      });
      renderCard(c);
    }

    /* ---------- item card ---------- */
    const card = document.getElementById('item-card');
    function inches(v) { return `${+v.toFixed(2)}"`; }
    function renderCard(c) {
      if (!selected) { card.hidden = true; return; }
      const entry = layout.find((e) => e.uid === selected);
      const s = specFor(entry);
      card.hidden = false;
      card.querySelector('.ic-brand').textContent = [s.brand, s.category].filter(Boolean).join(' · ');
      card.querySelector('.ic-name').textContent = !s.sizes ? s.name
        : s.sizes[s.size].label ? `${s.name} · ${s.sizes[s.size].label}` : `${s.size}-inch ${s.name}`;
      const sizeEl = card.querySelector('.ic-size'), mountEl = card.querySelector('.ic-mount');
      if (s.mount === 'wall') {
        card.querySelector('.ic-dims').textContent = `${inches(s.w)} W × ${inches(s.h)} H × ${inches(s.d)} deep`;
        card.querySelector('.ic-ft').textContent = `${fmt(s.w / 12)} wide on the wall. Bottom edge ${inches(s.elev - s.h / 2)} and top edge ${inches(s.elev + s.h / 2)} off the floor.`;
      } else {
        card.querySelector('.ic-dims').textContent = `${inches(s.w)} W × ${inches(s.d)} D × ${inches(s.h)} H`;
        card.querySelector('.ic-ft').textContent = `${fmt(s.w / 12)} × ${fmt(s.d / 12)} footprint, ${Math.round(s.w * s.d / 144 * 10) / 10} sq ft`;
      }
      sizeEl.hidden = !s.sizes;
      if (s.sizes) {
        sizeEl.textContent = '';
        const label = document.createElement('span');
        label.className = 'ic-label';
        label.textContent = 'Size';
        sizeEl.appendChild(label);
        Object.keys(s.sizes).forEach((k) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.textContent = sizeLabel(s, k);
          b.setAttribute('aria-pressed', String(String(k) === String(s.size)));
          b.addEventListener('click', () => setSize(entry, isNaN(+k) ? k : +k));
          sizeEl.appendChild(b);
        });
        const all = document.createElement('button');
        all.type = 'button';
        all.className = 'link-btn';
        all.textContent = `Make every ${s.category} ${sizeLabel(s, s.size)}`;
        all.addEventListener('click', () => setSizeAll(entry.item, s.size, sizeLabel(s, s.size)));
        sizeEl.appendChild(all);
      }
      const view = card.querySelector('.ic-view');
      view.hidden = !(s.sizes && s.category === 'TV');
      if (!view.hidden) view.textContent = `Comfortable 4K viewing distance: about ${fmt(s.size / 12)} to ${fmt(s.size * 1.5 / 12)} from the screen.`;
      mountEl.hidden = !(s.mount === 'wall' || s.heightRange);
      if (s.heightRange) mountEl.querySelector('.ic-elev').textContent = `Desk height ${inches(s.elev)} (adjusts ${inches(s.heightRange[0])}–${inches(s.heightRange[1])})`;
      else if (s.mount === 'wall') mountEl.querySelector('.ic-elev').textContent = `Screen center ${inches(s.elev)} off the floor`;
      const estEl = card.querySelector('.ic-est');
      estEl.hidden = !s.estimate;
      if (s.estimate) estEl.textContent = s.estimate;
      const warnEl = card.querySelector('.ic-warn');
      warnEl.hidden = !(c && c.overlap);
      const det = card.querySelector('.ic-details');
      det.textContent = '';
      [['Material', s.material], ['Price', s.price], ['Designer', s.designer], ['Notes', s.notes]].forEach(([k, v]) => {
        if (!v) return;
        const dt = document.createElement('dt'); dt.textContent = k;
        const dd = document.createElement('dd'); dd.textContent = v;
        det.append(dt, dd);
      });
      (s.sources || []).forEach((u, i) => {
        const dt = document.createElement('dt'); dt.textContent = i ? '' : 'Sources';
        const dd = document.createElement('dd');
        const a = document.createElement('a');
        a.href = u; a.target = '_blank'; a.rel = 'noopener';
        a.textContent = u.replace(/^https?:\/\/(www\.)?/, '').split('/')[0];
        dd.appendChild(a);
        det.append(dt, dd);
      });
    }

    function rebuildEntry(e) {
      removeObject(e.uid);
      addObject(e);
    }

    function setSize(entry, size) {
      entry.size = size;
      rebuildEntry(entry);
      save(); drawSelection();
    }

    function setSizeAll(itemId, size, label) {
      let n = 0;
      layout.forEach((e) => { if (e.item === itemId) { e.size = size; rebuildEntry(e); n++; } });
      save(); drawSelection();
      api.toast(`Set ${n} ${n === 1 ? 'piece' : 'pieces'} to ${label}`);
    }

    function setElev(delta) {
      const e = current();
      if (!e) return;
      const s = specFor(e);
      if (s.heightRange) e.elev = Math.max(s.heightRange[0], Math.min(s.heightRange[1], s.elev + delta));
      else if (mounted(e)) e.elev = Math.max(s.h / 2 + 6, Math.min(plan.ceiling * 12 - s.h / 2 - 6, s.elev + delta));
      else return;
      rebuildEntry(e);
      save(); drawSelection();
    }

    /* ---------- actions ---------- */
    function select(id) { selected = id; drawSelection(); }
    function current() { return layout.find((e) => e.uid === selected); }

    function snapFlush(entry) {
      const { c } = clearances(entry);
      if (c.overlap) return;
      if (c.e < FLUSH) entry.x += c.e; else if (c.w < FLUSH) entry.x -= c.w;
      if (c.s < FLUSH) entry.y += c.s; else if (c.n < FLUSH) entry.y -= c.n;
    }

    function rotate(step) {
      const e = current();
      if (!e) return;
      e.rot = ((Math.round((e.rot + step) / 15) * 15 + 540) % 360) - 180;
      place(e); save(); drawSelection();
    }

    function nudge(dx, dy) {
      const e = current();
      if (!e) return;
      e.x += dx; e.y += dy;
      place(e); save(); drawSelection();
    }

    function remove() {
      const e = current();
      if (!e) return;
      removeObject(e.uid);
      layout = layout.filter((x) => x.uid !== e.uid);
      selected = null;
      if (placing && placing.uid === e.uid) { placing = null; save(); drawSelection(); return; }
      save(); drawSelection();
      api.toast(`Removed ${catalog[e.item].name}`);
    }

    function add(itemId, x, y, rot = 0) {
      const e = { uid: uid(), item: itemId, x, y, rot };
      layout.push(e);
      addObject(e);
      save();
      select(e.uid);
      api.toast(`Added ${catalog[itemId].name}`);
      return e;
    }

    function duplicate() {
      const e = current();
      if (!e) return;
      const copy = add(e.item, e.x + 1, e.y + 1, e.rot);
      if (e.size) copy.size = e.size;
      if (e.elev != null) copy.elev = e.elev;
      if (e.size || e.elev != null) { rebuildEntry(copy); save(); drawSelection(); }
    }

    function resetLayout() {
      placing = null;
      layout.forEach((e) => removeObject(e.uid));
      layout = seed();
      layout.forEach(addObject);
      selected = null;
      save(); drawSelection();
      api.toast('Furniture reset to the starting layout');
    }

    card.querySelector('[data-act="rotate"]').addEventListener('click', () => rotate(90));
    card.querySelector('[data-act="duplicate"]').addEventListener('click', duplicate);
    card.querySelector('[data-act="remove"]').addEventListener('click', remove);
    card.querySelector('[data-act="close"]').addEventListener('click', () => select(null));
    card.querySelector('[data-act="lower"]').addEventListener('click', () => setElev(-2));
    card.querySelector('[data-act="raise"]').addEventListener('click', () => setElev(2));

    /* ---------- placing a new piece from the catalog ---------- */
    // A placing piece is a "ghost" layout entry: see-through, never saved, ignored by other pieces.
    let placing = null;
    const pops = new Map();
    const okTint = new T.Color(0x0d6b67), badTint = new T.Color(0xb3321f);

    function ghostEntry() { return placing ? layout.find((e) => e.uid === placing.uid) : null; }

    function ghostify(o) {
      o.traverse((c) => {
        if (!c.isMesh) return;
        c.material = c.material.clone();
        c.material.transparent = true;
        c.material.opacity = 0.6;
        if (c.material.emissive) c.material.emissiveIntensity = 0.35;
        c.castShadow = false;
      });
    }

    function tintGhost(bad) {
      const e = ghostEntry();
      if (!e) return;
      objs.get(e.uid).traverse((c) => { if (c.isMesh && c.material.emissive) c.material.emissive.copy(bad ? badTint : okTint); });
    }

    function beginPlacing(itemId, sticky) {
      cancelPlacing();
      const s = catalog[itemId];
      const [x, y] = api.viewCenter();
      const e = { uid: uid(), item: itemId, x, y, rot: 0, ghost: true };
      if (s.sizes) e.size = s.defaultSize;
      layout.push(e);
      addObject(e);
      ghostify(objs.get(e.uid));
      placing = { uid: e.uid, sticky };
      select(e.uid);
      tintGhost(clearances(e).c.overlap);
      return e;
    }

    function movePlacing(ev) {
      const e = ghostEntry();
      if (!e) return;
      const p = api.floorPoint(ev);
      if (!p) return;
      e.x = Math.round(p.x / SNAP) * SNAP;
      e.y = Math.round(p.z / SNAP) * SNAP;
      if (!ev.altKey) snapFlush(e);
      place(e);
      drawSelection();
      tintGhost(clearances(e).c.overlap);
    }

    function commitPlacing() {
      const e = ghostEntry();
      if (!e) return false;
      delete e.ghost;
      placing = null;
      rebuildEntry(e);
      pops.set(e.uid, performance.now());
      save();
      select(e.uid);
      api.toast(clearances(e).c.overlap ? `Placed ${catalog[e.item].name}. It overlaps something; drag it to adjust.` : `Placed ${catalog[e.item].name}`);
      return true;
    }

    function cancelPlacing() {
      const e = ghostEntry();
      placing = null;
      if (!e) return;
      removeObject(e.uid);
      layout = layout.filter((x) => x.uid !== e.uid);
      if (selected === e.uid) selected = null;
      drawSelection();
      changed();
    }

    window.addEventListener('pointermove', (ev) => {
      if (placing && placing.sticky && ev.pointerType === 'mouse' && ev.target === api.canvas) movePlacing(ev);
    });

    window.addEventListener('keydown', (e) => {
      if (!selected || api.getMode() === 'walk') return;
      if (e.target.closest && e.target.closest('input, textarea, select')) return;
      const step = e.shiftKey ? 0.5 : SNAP;
      const k = e.key;
      if (k === 'r' || k === 'R') { rotate(e.shiftKey ? 15 : 90); if (placing) tintGhost(clearances(ghostEntry()).c.overlap); e.preventDefault(); }
      else if (k === 'Delete' || k === 'Backspace') { remove(); e.preventDefault(); }
      else if (k === 'Escape') { if (placing) cancelPlacing(); else select(null); }
      else if (k === 'Enter' && placing) { commitPlacing(); e.preventDefault(); }
      else if (k === 'ArrowLeft') { nudge(-step, 0); e.preventDefault(); }
      else if (k === 'ArrowRight') { nudge(step, 0); e.preventDefault(); }
      else if (k === 'ArrowUp') { nudge(0, -step); e.preventDefault(); }
      else if (k === 'ArrowDown') { nudge(0, step); e.preventDefault(); }
    });

    /* ---------- pointer hooks (called by the app) ---------- */
    function hitTest(e) {
      api.setRay(e);
      const hit = api.ray.intersectObjects(group.children, true)[0];
      if (!hit) return null;
      let o = hit.object;
      while (o && !o.userData.uid) o = o.parent;
      return o ? o.userData.uid : null;
    }

    return {
      pointerDown(e) {
        if (placing) {
          movePlacing(e);
          commitPlacing();
          return true;
        }
        const id = hitTest(e);
        if (!id) return false;
        const entry = layout.find((x) => x.uid === id);
        const p = api.floorPoint(e);
        if (!p) return false;
        select(id);
        drag = { entry, ox: p.x - entry.x, oy: p.z - entry.y, moved: false };
        return true;
      },
      pointerMove(e) {
        if (!drag) return false;
        const p = api.floorPoint(e);
        if (!p) return true;
        const e2 = drag.entry;
        e2.x = Math.round((p.x - drag.ox) / SNAP) * SNAP;
        e2.y = Math.round((p.z - drag.oy) / SNAP) * SNAP;
        if (!e.altKey) snapFlush(e2);
        drag.moved = true;
        place(e2);
        drawSelection();
        return true;
      },
      pointerUp() {
        if (!drag) return false;
        if (drag.moved) save();
        drag = null;
        return true;
      },
      deselect() { if (selected) select(null); },
      colliders() {
        return layout.filter((e) => !e.ghost).map((e) => {
          const b = dims(e);
          return { kind: 'box', x0: b.x0 + 0.05, y0: b.y0 + 0.05, x1: b.x1 - 0.05, y1: b.y1 - 0.05, furniture: true };
        });
      },
      onMode(m) { if (m === 'walk') { cancelPlacing(); select(null); } },
      update(cam, w, h) {
        if (pops.size) {
          const now = performance.now();
          pops.forEach((t0, id) => {
            const o = objs.get(id);
            const k = (now - t0) / 380;
            if (!o || k >= 1) { if (o) o.scale.setScalar(1); pops.delete(id); }
            else o.scale.setScalar(1 + 0.07 * Math.sin(k * Math.PI) * (1 - k * 0.5));
            api.invalidate();
          });
        }
        if (!selected) return;
        labels.forEach((l) => {
          if (l.el.hidden) return;
          const v = l.at.clone().project(cam);
          l.el.style.transform = `translate(-50%, -50%) translate(${(v.x * 0.5 + 0.5) * w}px, ${(-v.y * 0.5 + 0.5) * h}px)`;
        });
      },
      get layout() { return layout; },
      beginPlacing,
      movePlacing,
      commitPlacing,
      cancelPlacing,
      isPlacing: () => !!placing,
      countOf: (itemId) => layout.filter((e) => e.item === itemId && !e.ghost).length,
      onChange: (f) => listeners.push(f),
      specForItem: (itemId) => specFor({ item: itemId }),
      resetLayout,
      add,
      select,
      catalog
    };
  };
})();
