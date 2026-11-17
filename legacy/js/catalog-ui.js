/* The Furnish tray: browse the catalog by category, then drag a piece into the room
   or click it and click the floor. Thumbnails are rendered once, offscreen, at true proportions. */
(function () {
  const T = THREE;
  const GROUPS = [
    ['all', 'All'],
    ['beds', 'Beds'],
    ['seating', 'Seating'],
    ['tables', 'Tables & desks'],
    ['tv', 'TVs'],
    ['other', 'Other']
  ];
  const BY_CATEGORY = { Bed: 'beds', Sofa: 'seating', 'Accent chair': 'seating', 'Desk chair': 'seating', 'Coffee table': 'tables', Desk: 'tables', TV: 'tv' };
  const groupOf = (s) => s.group || BY_CATEGORY[s.category] || 'other';
  const inches = (v) => `${Math.round(v)}"`;
  const priceOf = (s) => { const m = (s.price || '').match(/\$[\d,]+(?:\.\d{2})?/); return m ? m[0] : ''; };

  function renderThumbs(items, placement, done) {
    let r;
    try {
      r = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    } catch (e) { return; }
    const W = 300, H = 210;
    r.setPixelRatio(1);
    r.setSize(W, H);
    r.outputEncoding = T.sRGBEncoding;
    r.toneMapping = T.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.1;
    const scene = new T.Scene();
    const pm = new T.PMREMGenerator(r);
    scene.environment = pm.fromScene(new T.RoomEnvironment(), 0.04).texture;
    scene.add(new T.HemisphereLight(0xffffff, 0xb9b2a6, 0.45));
    const key = new T.DirectionalLight(0xfff4e6, 0.9);
    key.position.set(3, 6, 5);
    scene.add(key);
    const cam = new T.PerspectiveCamera(28, W / H, 0.05, 200);
    const shadowTex = (() => {
      const c = document.createElement('canvas');
      c.width = c.height = 128;
      const g = c.getContext('2d');
      const grd = g.createRadialGradient(64, 64, 4, 64, 64, 64);
      grd.addColorStop(0, 'rgba(20,24,22,0.38)');
      grd.addColorStop(1, 'rgba(20,24,22,0)');
      g.fillStyle = grd;
      g.fillRect(0, 0, 128, 128);
      return new T.CanvasTexture(c);
    })();
    const shadow = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2;
    scene.add(shadow);
    const dir = new T.Vector3(0.78, 0.62, 1).normalize();
    const queue = items.slice();

    function next() {
      const s = queue.shift();
      if (!s) {
        pm.dispose();
        r.dispose();
        if (r.forceContextLoss) r.forceContextLoss();
        return;
      }
      const obj = FURNITURE.build(placement.specForItem(s.id));
      scene.add(obj);
      const box = new T.Box3().setFromObject(obj);
      const c = box.getCenter(new T.Vector3()), size = box.getSize(new T.Vector3());
      shadow.visible = s.mount !== 'wall';
      shadow.scale.set(size.x * 1.5, size.z * 1.5 + 0.3, 1);
      shadow.position.set(c.x, 0.005, c.z);
      const radius = size.length() / 2;
      const dist = radius / Math.sin((cam.fov * Math.PI) / 360) * 0.98;
      cam.position.copy(c).addScaledVector(dir, dist);
      cam.lookAt(c);
      r.render(scene, cam);
      done(s.id, r.domElement.toDataURL('image/png'));
      scene.remove(obj);
      obj.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
      setTimeout(next, 30);
    }
    setTimeout(next, 400);
  }

  window.initCatalogUI = function (api) {
    const { placement, store, toast } = api;
    const catalog = placement.catalog;
    const items = Object.values(catalog);
    const tray = document.getElementById('catalog');
    const tabs = tray.querySelector('.ct-tabs');
    const list = tray.querySelector('.ct-items');
    const search = document.getElementById('catalog-search');
    const btn = document.getElementById('furnish-btn');
    const empty = tray.querySelector('.ct-empty');
    let group = store.get('catalog:group', 'all');
    const tiles = new Map();

    const present = new Set(items.map(groupOf));
    GROUPS.filter(([id]) => id === 'all' || present.has(id)).forEach(([id, label]) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.group = id;
      b.textContent = label;
      b.addEventListener('click', () => { group = id; store.set('catalog:group', id); filter(); });
      tabs.appendChild(b);
    });
    if (!present.has(group)) group = 'all';

    items.forEach((s) => {
      const li = document.createElement('li');
      const tile = document.createElement('button');
      tile.type = 'button';
      tile.className = 'ct-item';
      tile.setAttribute('aria-label', `${s.name}${s.brand ? ', ' + s.brand : ''}. Drag into the room or press to place.`);
      tile.innerHTML = '<span class="ct-thumb"><img alt="" draggable="false"><span class="ct-count" hidden></span><span class="ct-badge" hidden>Est. size</span><span class="ct-price" hidden></span></span><span class="ct-name"></span><span class="ct-meta"></span>';
      tile.querySelector('.ct-name').textContent = s.name;
      tile.querySelector('.ct-meta').textContent = s.sizes
        ? Object.keys(s.sizes).map((k) => (s.sizes[k].label || k + '"')).join(' · ')
        : `${s.brand ? s.brand + ' · ' : ''}${inches(s.w)} × ${inches(s.d)}`;
      const price = priceOf(s);
      if (price) { const p = tile.querySelector('.ct-price'); p.textContent = price; p.hidden = false; }
      tile.querySelector('.ct-badge').hidden = !s.estimate;
      li.appendChild(tile);
      list.appendChild(li);
      tiles.set(s.id, { li, tile, s });
      wireTile(tile, s.id);
    });

    function overCanvas(ev) { return document.elementFromPoint(ev.clientX, ev.clientY) === api.canvas; }

    function wireTile(tile, id) {
      tile.addEventListener('pointerdown', (ev) => {
        if (ev.button !== 0) return;
        const st = { x: ev.clientX, y: ev.clientY, type: ev.pointerType, dragging: false };
        const move = (m) => {
          if (!st.dragging) {
            if (st.type !== 'mouse' || Math.hypot(m.clientX - st.x, m.clientY - st.y) < 6) return;
            st.dragging = true;
            tray.classList.add('dragging');
            placement.beginPlacing(id, false);
          }
          if (overCanvas(m)) placement.movePlacing(m);
        };
        const up = (u) => {
          window.removeEventListener('pointermove', move);
          window.removeEventListener('pointerup', up);
          window.removeEventListener('pointercancel', up);
          if (st.dragging) {
            tray.classList.remove('dragging');
            if (u.type !== 'pointercancel' && overCanvas(u)) { placement.movePlacing(u); placement.commitPlacing(); }
            else placement.cancelPlacing();
          } else if (u.type !== 'pointercancel' && Math.hypot(u.clientX - st.x, u.clientY - st.y) < 8) {
            placement.beginPlacing(id, true);
            toast(st.type === 'mouse' ? 'Click the floor to place it. R rotates, Esc cancels.' : 'Tap the floor to place it.');
          }
        };
        window.addEventListener('pointermove', move);
        window.addEventListener('pointerup', up);
        window.addEventListener('pointercancel', up);
      });
      tile.addEventListener('click', (ev) => {
        if (ev.detail !== 0) return;
        placement.beginPlacing(id, true);
        toast('Arrow keys move it, R rotates, Enter places, Esc cancels.');
      });
    }

    function filter() {
      const q = search.value.trim().toLowerCase();
      let shown = 0;
      tiles.forEach(({ li, s }) => {
        const hay = [s.name, s.brand, s.category, s.material].join(' ').toLowerCase();
        const vis = (group === 'all' || groupOf(s) === group) && (!q || hay.includes(q));
        li.hidden = !vis;
        if (vis) shown++;
      });
      empty.hidden = shown > 0;
      tabs.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.group === group)));
    }
    search.addEventListener('input', filter);

    function counts() {
      tiles.forEach(({ tile, s }) => {
        const n = placement.countOf(s.id);
        const el = tile.querySelector('.ct-count');
        el.hidden = n === 0;
        el.textContent = n;
        el.title = `${n} in your home`;
      });
    }
    placement.onChange(counts);

    function setOpen(open) {
      tray.hidden = !open;
      document.body.dataset.tray = open ? 'open' : 'closed';
      btn.setAttribute('aria-pressed', String(open));
      store.set('catalog:open', open);
      if (!open) placement.cancelPlacing();
      sizeVar();
    }
    function sizeVar() {
      document.body.style.setProperty('--tray-h', (tray.hidden ? 0 : tray.offsetHeight) + 'px');
    }
    if (window.ResizeObserver) new ResizeObserver(sizeVar).observe(tray);
    btn.addEventListener('click', () => setOpen(tray.hidden));
    tray.querySelector('.ct-close').addEventListener('click', () => setOpen(false));
    document.getElementById('reset-furniture').addEventListener('click', () => placement.resetLayout());
    window.addEventListener('keydown', (e) => {
      if (e.target.closest && e.target.closest('input, textarea, select')) return;
      if ((e.key === 'b' || e.key === 'B') && !e.ctrlKey && !e.metaKey && api.getMode() !== 'walk') setOpen(tray.hidden);
    });
    window.addEventListener('contextmenu', (e) => { if (placement.isPlacing()) { e.preventDefault(); placement.cancelPlacing(); } });

    filter();
    counts();
    setOpen(store.get('catalog:open', window.innerWidth > 720));
    renderThumbs(items, placement, (id, url) => {
      const t = tiles.get(id);
      if (!t) return;
      const img = t.tile.querySelector('img');
      img.src = url;
      t.tile.classList.add('has-thumb');
    });
  };
})();
