/* Look and light: physical sky and sun, time-of-day presets, sunbeams through the windows
   with drifting dust, and a post stack (ambient occlusion, bloom, filmic tone mapping). */
(function () {
  const T = THREE;

  // az: degrees clockwise from plan north (up on the floor plan); el: degrees above the horizon.
  // The building's real compass orientation isn't known, so the sun is aimed through the windows.
  const PRESETS = {
    morning: { el: 16, az: 24, sun: 0xffd6a8, sunI: 2.1, hemiSky: 0xd6e6f5, hemiGround: 0xb6a48a, hemi: 0.32, turbidity: 4, rayleigh: 1.7, mie: 0.006, mieG: 0.82, exposure: 0.95, beams: 0.75, lights: 0.18, bloom: 0.32, env: 0.9, fog: 0xd9e2e6 },
    midday: { el: 58, az: 12, sun: 0xfff4e4, sunI: 2.3, hemiSky: 0xdcebf7, hemiGround: 0xb9aa90, hemi: 0.4, turbidity: 2.6, rayleigh: 1.0, mie: 0.004, mieG: 0.8, exposure: 0.85, beams: 0.28, lights: 0.12, bloom: 0.22, env: 1.0, fog: 0xdbe6ee },
    sunset: { el: 10, az: 38, sun: 0xff9550, sunI: 2.6, hemiSky: 0xf0c7a6, hemiGround: 0x8f7766, hemi: 0.34, turbidity: 8, rayleigh: 2.9, mie: 0.012, mieG: 0.88, exposure: 1.05, beams: 1.0, lights: 0.45, bloom: 0.48, env: 0.95, fog: 0xe6c2a6 },
    night: { el: -14, az: 30, sun: 0x8fa3ff, sunI: 0.0, hemiSky: 0x2a3550, hemiGround: 0x15140f, hemi: 0.12, turbidity: 2, rayleigh: 0.6, mie: 0.003, mieG: 0.7, exposure: 1.15, beams: 0, lights: 1.6, bloom: 0.7, env: 0.25, fog: 0x0e131c }
  };

  const FinalShader = {
    uniforms: { tDiffuse: { value: null }, exposure: { value: 1 }, vignette: { value: 0.32 }, time: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: [
      'uniform sampler2D tDiffuse; uniform float exposure; uniform float vignette; uniform float time; varying vec2 vUv;',
      'vec3 fit(vec3 v) { vec3 a = v * (v + 0.0245786) - 0.000090537; vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081; return a / b; }',
      'vec3 aces(vec3 c) {',
      '  const mat3 i = mat3(vec3(0.59719, 0.07600, 0.02840), vec3(0.35458, 0.90834, 0.13383), vec3(0.04823, 0.01566, 0.83777));',
      '  const mat3 o = mat3(vec3(1.60475, -0.10208, -0.00327), vec3(-0.53108, 1.10813, -0.07276), vec3(-0.07367, -0.00605, 1.07602));',
      '  c *= exposure / 0.6; return clamp(o * fit(i * c), 0.0, 1.0);',
      '}',
      'vec3 srgb(vec3 c) { return mix(c * 12.92, pow(c, vec3(0.41666)) * 1.055 - 0.055, step(0.0031308, c)); }',
      'void main() {',
      '  vec3 c = srgb(aces(texture2D(tDiffuse, vUv).rgb));',
      '  vec2 d = vUv - 0.5; c *= 1.0 - vignette * dot(d, d) * 1.5;',
      '  float n = fract(sin(dot(vUv * 913.7 + time, vec2(12.9898, 78.233))) * 43758.5453);',
      '  gl_FragColor = vec4(c + (n - 0.5) * 0.01, 1.0);',
      '}'
    ].join('\n')
  };

  function insideOutline(poly, x, y) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [xi, yi] = poly[i], [xj, yj] = poly[j];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  }

  // Distance along a 2D ray to the first wall segment (minus its half thickness).
  function rayToWalls(ox, oy, dx, dy, segs) {
    let best = 40;
    segs.forEach((c) => {
      const ex = c.bx - c.ax, ey = c.by - c.ay;
      const den = dx * ey - dy * ex;
      if (Math.abs(den) < 1e-6) return;
      const t = ((c.ax - ox) * ey - (c.ay - oy) * ex) / den;
      const u = ((c.ax - ox) * dy - (c.ay - oy) * dx) / den;
      if (t > 0.6 && u >= -0.02 && u <= 1.02) best = Math.min(best, t - c.r);
    });
    return best;
  }

  window.initVisuals = function (o) {
    const { renderer, scene, plan, sun, hemi, fill, pointLights, M, store, invalidate, getApt, getMode, B } = o;
    const CX = (B.x0 + B.x1) / 2, CZ = (B.y0 + B.y1) / 2;
    const isGL2 = renderer.capabilities.isWebGL2;
    let preset = store.get('light', 'sunset');
    if (!PRESETS[preset]) preset = 'sunset';
    const coarse = window.matchMedia('(pointer: coarse)').matches;
    let hq = store.get('hq', !coarse && window.innerWidth > 900);
    const P = () => PRESETS[preset];

    /* ---------- sky + environment ---------- */
    const sky = new T.Sky();
    sky.scale.setScalar(400);
    sky.material.fog = false;
    scene.add(sky);
    scene.background = null;
    const envScene = new T.Scene();
    const envSky = new T.Sky();
    envSky.scale.setScalar(400);
    envScene.add(envSky);
    const pmrem = new T.PMREMGenerator(renderer);
    let envRT = null;
    const sunDir = new T.Vector3();

    function applySky(s, p) {
      const u = s.material.uniforms;
      u.turbidity.value = p.turbidity;
      u.rayleigh.value = p.rayleigh;
      u.mieCoefficient.value = p.mie;
      u.mieDirectionalG.value = p.mieG;
      u.sunPosition.value.copy(sunDir);
    }

    /* ---------- sunbeams ---------- */
    const beams = new T.Group();
    beams.name = 'sunbeams';
    scene.add(beams);
    const beamMat = new T.ShaderMaterial({
      uniforms: { color: { value: new T.Color() }, intensity: { value: 0 }, time: { value: 0 } },
      vertexShader: 'varying vec2 vUv; varying vec3 vW; void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: [
        'uniform vec3 color; uniform float intensity; uniform float time; varying vec2 vUv; varying vec3 vW;',
        'void main() {',
        '  float edge = smoothstep(0.0, 0.22, vUv.x) * smoothstep(1.0, 0.78, vUv.x);',
        '  float fall = pow(1.0 - vUv.y, 1.15) * smoothstep(0.0, 0.04, vUv.y);',
        '  float n = 0.72 + 0.28 * sin(vW.x * 1.9 + vW.z * 1.4 + time * 0.35) * sin(vW.y * 2.6 - vW.x * 0.7 - time * 0.27);',
        '  gl_FragColor = vec4(color * intensity * edge * fall * n * 0.55, 1.0);',
        '}'
      ].join('\n'),
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      side: T.DoubleSide
    });
    const moteMat = new T.ShaderMaterial({
      uniforms: { color: { value: new T.Color() }, intensity: { value: 0 }, time: { value: 0 }, scale: { value: 400 } },
      vertexShader: [
        'attribute float seed; uniform float time; uniform float scale; varying float vA;',
        'void main() {',
        '  vec3 p = position + vec3(sin(time * 0.21 + seed * 6.3), sin(time * 0.17 + seed * 3.7) * 0.7, cos(time * 0.19 + seed * 5.1)) * 0.22;',
        '  vec4 mv = modelViewMatrix * vec4(p, 1.0);',
        '  vA = 0.45 + 0.55 * sin(time * 1.3 + seed * 17.0);',
        '  gl_PointSize = scale * 0.014 / -mv.z;',
        '  gl_Position = projectionMatrix * mv;',
        '}'
      ].join('\n'),
      fragmentShader: 'uniform vec3 color; uniform float intensity; varying float vA; void main() { vec2 d = gl_PointCoord - 0.5; float a = smoothstep(0.5, 0.0, length(d)); gl_FragColor = vec4(color * intensity * a * vA * 0.9, 1.0); }',
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending
    });

    function buildBeams() {
      beams.children.slice().forEach((c) => { beams.remove(c); c.geometry.dispose(); });
      const p = P();
      const apt = getApt();
      if (!apt || p.beams <= 0 || sunDir.y <= 0.02) return;
      const d = sunDir.clone().negate();
      const hl = Math.hypot(d.x, d.z);
      const segs = apt.colliders.filter((c) => c.kind === 'seg');
      const pos = [], uv = [], idx = [];
      const mPos = [], mSeed = [];
      plan.walls.forEach((w) => {
        (w.openings || []).forEach((op) => {
          if (op.type !== 'window' && op.type !== 'slider') return;
          const ax = w.a[0], ay = w.a[1];
          const len = Math.hypot(w.b[0] - ax, w.b[1] - ay);
          const ux = (w.b[0] - ax) / len, uy = (w.b[1] - ay) / len;
          let s0, s1;
          if (op.span) [s0, s1] = op.span;
          else {
            const axis = Math.abs(ux) > Math.abs(uy) ? 0 : 1;
            const uu = axis ? uy : ux, a0 = axis ? ay : ax;
            s0 = (op.range[0] - a0) / uu; s1 = (op.range[1] - a0) / uu;
            if (s0 > s1) [s0, s1] = [s1, s0];
          }
          let nx = -uy, ny = ux;
          const mid = [ax + ux * (s0 + s1) / 2, ay + uy * (s0 + s1) / 2];
          if (!insideOutline(plan.outline, mid[0] + nx, mid[1] + ny)) { nx = -nx; ny = -ny; }
          if (d.x * nx + d.z * ny <= 0.05) return;
          const off = w.t / 2 + 0.02;
          const y0 = op.type === 'slider' ? 0.15 : op.sill + 0.08, y1 = (op.head || 6.83) - 0.1;
          const corner = (s, y) => new T.Vector3(ax + ux * s + nx * off, y, ay + uy * s + ny * off);
          const P4 = [corner(s0 + 0.12, y0), corner(s1 - 0.12, y0), corner(s1 - 0.12, y1), corner(s0 + 0.12, y1)];
          const reach = rayToWalls(mid[0] + nx * off, mid[1] + ny * off, d.x / hl, d.z / hl, segs);
          const tWall = Math.max(0.5, reach) / hl;
          const Q4 = P4.map((pt) => pt.clone().addScaledVector(d, Math.min(pt.y / -d.y, tWall)));
          for (let i = 0; i < 4; i++) {
            const j = (i + 1) % 4, base = pos.length / 3;
            [P4[i], P4[j], Q4[j], Q4[i]].forEach((v) => pos.push(v.x, v.y, v.z));
            uv.push(0, 0, 1, 0, 1, 1, 0, 1);
            idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
          }
          for (let k = 0; k < 70; k++) {
            const fu = Math.random(), fv = Math.random();
            const start = P4[0].clone().lerp(P4[1], fu).lerp(P4[3].clone().lerp(P4[2], fu), fv);
            const tMax = Math.min(start.y / -d.y, tWall);
            mPos.push(...start.addScaledVector(d, Math.random() * tMax * 0.85).toArray());
            mSeed.push(Math.random());
          }
        });
      });
      if (!pos.length) return;
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
      g.setIndex(idx);
      const mesh = new T.Mesh(g, beamMat);
      mesh.renderOrder = 5;
      mesh.frustumCulled = false;
      beams.add(mesh);
      const mg = new T.BufferGeometry();
      mg.setAttribute('position', new T.Float32BufferAttribute(mPos, 3));
      mg.setAttribute('seed', new T.Float32BufferAttribute(mSeed, 1));
      const motes = new T.Points(mg, moteMat);
      motes.frustumCulled = false;
      beams.add(motes);
    }

    /* ---------- post stack ---------- */
    let composer = null, ssao = null, bloom = null, final = null;
    const ok = !!(T.EffectComposer && T.SSAOPass && T.UnrealBloomPass && T.ShaderPass);
    function buildComposer(w, h, ratio) {
      if (!ok) return;
      const rt = new T.WebGLRenderTarget(w * ratio, h * ratio, { type: T.HalfFloatType });
      composer = new T.EffectComposer(renderer, rt);
      composer.setPixelRatio(ratio);
      ssao = new T.SSAOPass(scene, o.cameras.walkCam, w * ratio, h * ratio);
      ssao.beautyRenderTarget.dispose();
      ssao.beautyRenderTarget = new T.WebGLRenderTarget(w * ratio, h * ratio, { type: T.HalfFloatType, samples: isGL2 ? 4 : 0 });
      if (ssao.normalRenderTarget.depthTexture) ssao.normalRenderTarget.depthTexture.type = T.UnsignedIntType;
      ssao.ssaoMaterial.fragmentShader = ssao.ssaoMaterial.fragmentShader.replace('vec3( 1.0 - occlusion )', 'vec3( 1.0 - occlusion * 0.72 )');
      ssao.ssaoMaterial.needsUpdate = true;
      const origHide = ssao.overrideVisibility.bind(ssao);
      ssao.overrideVisibility = function () {
        origHide();
        scene.traverse((m) => {
          if (m === sky || m === beams || (m.isMesh && m.material && m.material.transparent)) m.visible = false;
        });
      };
      bloom = new T.UnrealBloomPass(new T.Vector2(w, h), 0.3, 0.55, 0.92);
      final = new T.ShaderPass(FinalShader);
      composer.addPass(ssao);
      composer.addPass(bloom);
      composer.addPass(final);
      composer.setSize(w, h);
    }

    function syncSSAO(cam) {
      ssao.camera = cam;
      const u = ssao.ssaoMaterial.uniforms;
      u.cameraNear.value = cam.near;
      u.cameraFar.value = cam.far;
      u.cameraProjectionMatrix.value.copy(cam.projectionMatrix);
      u.cameraInverseProjectionMatrix.value.copy(cam.projectionMatrixInverse);
      ssao.depthRenderMaterial.uniforms.cameraNear.value = cam.near;
      ssao.depthRenderMaterial.uniforms.cameraFar.value = cam.far;
      const walk = cam === o.cameras.walkCam;
      ssao.kernelRadius = walk ? 0.85 : 1.1;
      const range = cam.far - cam.near;
      ssao.minDistance = (walk ? 0.004 : 0.03) / range;
      ssao.maxDistance = (walk ? 1.6 : 2.4) / range;
    }

    /* ---------- presets ---------- */
    let envTick = 0;
    function scaleEnv() {
      const k = P().env;
      scene.traverse((m) => {
        if (!m.isMesh || !m.material) return;
        (Array.isArray(m.material) ? m.material : [m.material]).forEach((mat) => {
          if (!mat.isMeshStandardMaterial) return;
          if (mat.userData.baseEnv === undefined) mat.userData.baseEnv = mat.envMapIntensity;
          mat.envMapIntensity = mat.userData.baseEnv * k;
        });
      });
    }

    function placeNightLights() {
      if (getMode() === 'walk') return;
      const apt = getApt();
      if (!apt) return;
      const pick = ['living', 'kitchen', 'primary'].map((id) => plan.rooms.find((r) => r.id === id)).filter(Boolean);
      pick.forEach((r, i) => pointLights[i] && pointLights[i].position.set((r.rect[0] + r.rect[2]) / 2, plan.ceiling - 0.7, (r.rect[1] + r.rect[3]) / 2));
    }

    function applyLights() {
      const p = P(), m = getMode();
      const night = preset === 'night';
      hemi.color.setHex(p.hemiSky);
      hemi.groundColor.setHex(p.hemiGround);
      hemi.intensity = p.hemi * (m === 'walk' ? 1.25 : 1);
      fill.visible = m === 'walk';
      fill.intensity = night ? 0.06 : 0.3;
      fill.color.setHex(night ? 0x9fb0d8 : 0xfff2e2);
      pointLights.forEach((l) => {
        l.visible = m === 'walk' || night;
        l.intensity = p.lights * (m === 'walk' ? 1 : 0.8);
        l.distance = night ? 26 : 20;
        l.color.setHex(night ? 0xffd9a8 : 0xffeedd);
      });
      if (night) placeNightLights();
      if (M.light) M.light.color.setRGB(night ? 6 : 1, night ? 5.2 : 0.98, night ? 4 : 0.93);
      if (M.glass) { M.glass.opacity = night ? 0.35 : 0.22; }
    }

    function applyPreset(name) {
      if (PRESETS[name]) preset = name;
      store.set('light', preset);
      const p = P();
      const el = (p.el * Math.PI) / 180, az = (p.az * Math.PI) / 180;
      sunDir.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)).normalize();
      sun.visible = p.sunI > 0 && sunDir.y > 0;
      sun.intensity = p.sunI;
      sun.color.setHex(p.sun);
      sun.position.set(CX, 0, CZ).addScaledVector(sunDir, 90);
      sun.target.position.set(CX, 0, CZ);
      Object.assign(sun.shadow.camera, { left: -40, right: 40, top: 40, bottom: -40, near: 1, far: 200 });
      sun.shadow.camera.updateProjectionMatrix();
      sun.shadow.normalBias = p.el < 15 ? 0.09 : 0.04;
      sun.shadow.bias = p.el < 15 ? -0.0012 : -0.0005;
      applySky(sky, p);
      applySky(envSky, p);
      if (envRT) envRT.dispose();
      envRT = pmrem.fromScene(envScene, 0);
      scene.environment = envRT.texture;
      scene.fog = new T.Fog(p.fog, 170, 520);
      beamMat.uniforms.color.value.setHex(p.sun);
      moteMat.uniforms.color.value.setHex(p.sun);
      beamMat.uniforms.intensity.value = p.beams * (p.sunI / 2.2);
      moteMat.uniforms.intensity.value = p.beams * 0.9;
      renderer.toneMappingExposure = p.exposure * 1.05;
      if (final) final.uniforms.exposure.value = p.exposure;
      if (bloom) bloom.strength = p.bloom;
      applyLights();
      scaleEnv();
      buildBeams();
      invalidate();
      document.querySelectorAll('[data-time]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.time === preset)));
    }

    function setQuality(v) {
      hq = v;
      store.set('hq', v);
      const b = document.getElementById('hq-btn');
      if (b) b.setAttribute('aria-pressed', String(v));
    }

    document.querySelectorAll('[data-time]').forEach((b) => b.addEventListener('click', () => applyPreset(b.dataset.time)));
    const hqBtn = document.getElementById('hq-btn');
    if (hqBtn) hqBtn.addEventListener('click', () => setQuality(!hq));
    if (sun.shadow.mapSize.x < 4096 && !coarse) { sun.shadow.mapSize.set(4096, 4096); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }

    return {
      init(w, h, ratio) {
        buildComposer(w, h, ratio);
        setQuality(hq);
        applyPreset(preset);
      },
      setSize(w, h, ratio) {
        if (!composer) return;
        composer.setPixelRatio(ratio);
        composer.setSize(w, h);
      },
      onMode(m) {
        beams.visible = m === 'walk';
        applyLights();
      },
      onRebuild() { buildBeams(); scaleEnv(); },
      render(cam, dt, now) {
        const t = now / 1000;
        beamMat.uniforms.time.value = t;
        moteMat.uniforms.time.value = t;
        moteMat.uniforms.scale.value = renderer.domElement.height;
        if (++envTick % 90 === 0) scaleEnv();
        if (composer && hq && cam.isPerspectiveCamera) {
          syncSSAO(cam);
          final.uniforms.time.value = t % 100;
          composer.render(dt);
        } else {
          renderer.render(scene, cam);
        }
      },
      get preset() { return preset; },
      get passes() { return { composer, ssao, bloom, final }; },
      applyPreset,
      setQuality
    };
  };
})();
