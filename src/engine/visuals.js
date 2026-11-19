/* Look and light: physical sky and sun, time-of-day presets, sunbeams through the windows
   with drifting dust, and the effects stack (ambient occlusion, bloom, filmic tone mapping). */
import * as T from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { BloomEffect, EffectComposer, EffectPass, RenderPass, ToneMappingEffect, ToneMappingMode, VignetteEffect } from 'postprocessing';
import { N8AOPostPass } from 'n8ao';
import { openingSpan, nightLightRooms } from '../model/plan';

  // three's lights use physical units. The presets below are written in the simpler scale
  // they were tuned in, and these factors convert them.
  // Measured against screenshots of the previous renderer rather than derived.
  const tune = {
    lux: Math.PI,   // sun, sky and fill light
    candela: 10,    // ceiling lights (they fall off linearly with distance, see engine.ts)
    env: 1.85,      // strength of the light the sky casts on everything
    fxExposure: 1   // exposure trim when the effects stack is on
  };

  // The stock sky shader outputs raw brightness, where the sun disc is tens of thousands of
  // times brighter than the sky around it. The time-of-day presets are tuned for a sky whose
  // brightness is compressed by a film curve (as three's sky did before r152), so that curve
  // is applied here.
  function compressSky(s) {
    s.material.fragmentShader = s.material.fragmentShader
      .replace('uniform float showSunDisc;', 'uniform float showSunDisc;\n\t\tvarying float vSunfade;')
      .replace('gl_FragColor = vec4( texColor, 1.0 );', [
        'vec3 film = ( ( texColor * ( 0.15 * texColor + 0.05 ) + 0.004 ) / ( texColor * ( 0.15 * texColor + 0.50 ) + 0.06 ) ) - 0.0666666667;',
        'film = max( film * 1.0748724675633854, vec3( 0.0 ) );',
        'gl_FragColor = vec4( pow( film, vec3( 1.0 / ( 1.2 + ( 1.2 * vSunfade ) ) ) ), 1.0 );'
      ].join('\n\t\t\t'));
    s.material.needsUpdate = true;
  }

  // az: degrees clockwise from plan north (up on the floor plan); el: degrees above the horizon.
  // A plan can override az per preset with `sunAz`; otherwise these defaults apply.
  const PRESETS = {
    morning: { el: 16, az: 24, sun: 0xffd6a8, sunI: 2.1, hemiSky: 0xd6e6f5, hemiGround: 0xb6a48a, hemi: 0.32, turbidity: 4, rayleigh: 1.7, mie: 0.006, mieG: 0.82, exposure: 0.95, beams: 0.75, lights: 0.18, bloom: 0.32, env: 0.9, fog: 0xd9e2e6, clouds: 0.28 },
    midday: { el: 58, az: 12, sun: 0xfff4e4, sunI: 2.3, hemiSky: 0xdcebf7, hemiGround: 0xb9aa90, hemi: 0.4, turbidity: 2.6, rayleigh: 1.0, mie: 0.004, mieG: 0.8, exposure: 0.85, beams: 0.28, lights: 0.12, bloom: 0.22, env: 1.0, fog: 0xdbe6ee, clouds: 0.34 },
    sunset: { el: 10, az: 38, sun: 0xff9550, sunI: 2.6, hemiSky: 0xf0c7a6, hemiGround: 0x8f7766, hemi: 0.34, turbidity: 8, rayleigh: 2.9, mie: 0.012, mieG: 0.88, exposure: 1.05, beams: 1.0, lights: 0.45, bloom: 0.48, env: 0.95, fog: 0xe6c2a6, clouds: 0.4 },
    night: { el: -14, az: 30, sun: 0x8fa3ff, sunI: 0.0, hemiSky: 0x2a3550, hemiGround: 0x15140f, hemi: 0.12, turbidity: 2, rayleigh: 0.6, mie: 0.003, mieG: 0.7, exposure: 1.15, beams: 0, lights: 1.6, bloom: 0.7, env: 0.25, fog: 0x0e131c, clouds: 0 }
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

  export function initVisuals(o) {
    const { renderer, scene, sun, hemi, fill, pointLights, M, invalidate, getApt, getMode } = o;
    let plan = o.plan, B = o.B;
    let CX = (B.x0 + B.x1) / 2, CZ = (B.y0 + B.y1) / 2;
    let preset = PRESETS[o.light] ? o.light : 'sunset';
    const coarse = window.matchMedia('(pointer: coarse)').matches;
    let hq = !!o.hq;
    const P = () => PRESETS[preset];

    /* ---------- sky + environment ---------- */
    const sky = new Sky();
    sky.scale.setScalar(400);
    sky.material.fog = false;
    scene.add(sky);
    scene.background = null;
    const envScene = new T.Scene();
    const envSky = new Sky();
    envSky.scale.setScalar(400);
    envScene.add(envSky);
    compressSky(sky);
    compressSky(envSky);
    const pmrem = new T.PMREMGenerator(renderer);
    let envRT = null;
    const sunDir = new T.Vector3();

    function applySky(s, p, clouds) {
      const u = s.material.uniforms;
      u.turbidity.value = p.turbidity;
      u.rayleigh.value = p.rayleigh;
      u.mieCoefficient.value = p.mie;
      u.mieDirectionalG.value = p.mieG;
      u.sunPosition.value.copy(sunDir);
      if (u.cloudCoverage) u.cloudCoverage.value = clouds;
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
        // Antialiasing can sample just outside 0..1, so everything is clamped before pow().
        '  float u = clamp(vUv.x, 0.0, 1.0), v = clamp(vUv.y, 0.0, 1.0);',
        '  float edge = smoothstep(0.0, 0.22, u) * (1.0 - smoothstep(0.78, 1.0, u));',
        '  float fall = pow(1.0 - v, 1.15) * smoothstep(0.0, 0.04, v);',
        '  float n = 0.72 + 0.28 * sin(vW.x * 1.9 + vW.z * 1.4 + time * 0.35) * sin(vW.y * 2.6 - vW.x * 0.7 - time * 0.27);',
        '  gl_FragColor = vec4(max(color * intensity * edge * fall * n * 0.55, vec3(0.0)), 1.0);',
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
      fragmentShader: 'uniform vec3 color; uniform float intensity; varying float vA; void main() { vec2 d = gl_PointCoord - 0.5; float a = 1.0 - smoothstep(0.0, 0.5, length(d)); gl_FragColor = vec4(max(color * intensity * a * vA * 0.9, vec3(0.0)), 1.0); }',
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
          const [s0, s1] = openingSpan(w, op);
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

    /* ---------- effects stack ---------- */
    let composer = null, renderPass = null, ao = null, bloom = null, tone = null, effects = null, composerCam = null;
    function buildComposer(w, h) {
      try {
        composer = new EffectComposer(renderer, {
          frameBufferType: T.HalfFloatType,
          multisampling: Math.min(4, renderer.capabilities.maxSamples || 0)
        });
        const cam = o.cameras.persp;
        renderPass = new RenderPass(scene, cam);
        ao = new N8AOPostPass(scene, cam, w, h);
        ao.configuration.color = new T.Color(0, 0, 0);
        ao.configuration.distanceFalloff = 1.0;
        ao.configuration.gammaCorrection = false;
        ao.setQualityMode('Medium');
        // Left on, the effect finds the window glass and then, every frame, walks the scene
        // four times and draws it twice more just for see-through things. Glass writes no depth,
        // so the shading behind it is already right without that.
        ao.configuration.transparencyAware = false;
        bloom = new BloomEffect({ intensity: 0.3, luminanceThreshold: 0.92, luminanceSmoothing: 0.12, mipmapBlur: true, radius: 0.55 });
        // The neutral curve keeps material colors true, which matters when judging furniture.
        tone = new ToneMappingEffect({ mode: ToneMappingMode.NEUTRAL });
        const vignette = new VignetteEffect({ offset: 0.15, darkness: 0.3 });
        effects = new EffectPass(cam, bloom, tone, vignette);
        composer.addPass(renderPass);
        composer.addPass(ao);
        composer.addPass(effects);
        composer.setSize(w, h);
        composerCam = cam;
        tuneAO(cam);
      } catch (e) {
        // The plain renderer still draws everything; only the extra polish is lost.
        console.warn('Effects are off:', e);
        composer = null;
      }
    }

    // Occlusion reaches about a foot and a half indoors, a little further in the dollhouse view.
    function tuneAO(cam) {
      const walk = cam === o.cameras.walkCam;
      ao.configuration.aoRadius = walk ? 1.4 : 2.2;
      ao.configuration.intensity = walk ? 2.0 : 2.4;
    }

    /* ---------- presets ---------- */
    let envTick = 0;
    // Each material keeps the reflection strength it was authored with, scaled by the time of day.
    function scaleEnv() {
      const k = P().env * tune.env;
      const tex = envRT ? envRT.texture : null;
      scene.environmentIntensity = 0.45 * k;
      scene.traverse((m) => {
        if (!m.isMesh || !m.material) return;
        (Array.isArray(m.material) ? m.material : [m.material]).forEach((mat) => {
          if (!mat.isMeshStandardMaterial) return;
          if (mat.userData.baseEnv === undefined) mat.userData.baseEnv = mat.envMapIntensity;
          mat.envMap = tex;
          mat.envMapIntensity = mat.userData.baseEnv * k;
        });
      });
    }

    function placeNightLights() {
      if (getMode() === 'walk') return;
      const apt = getApt();
      if (!apt) return;
      const pick = nightLightRooms(plan, pointLights.length);
      pick.forEach((r, i) => pointLights[i] && pointLights[i].position.set((r.rect[0] + r.rect[2]) / 2, plan.ceiling - 0.7, (r.rect[1] + r.rect[3]) / 2));
    }

    function applyLights() {
      const p = P(), m = getMode();
      const night = preset === 'night';
      hemi.color.setHex(p.hemiSky);
      hemi.groundColor.setHex(p.hemiGround);
      hemi.intensity = p.hemi * (m === 'walk' ? 1.25 : 1) * tune.lux;
      fill.visible = m === 'walk';
      fill.intensity = (night ? 0.06 : 0.3) * tune.lux;
      fill.color.setHex(night ? 0x9fb0d8 : 0xfff2e2);
      pointLights.forEach((l) => {
        l.visible = m === 'walk' || night;
        l.intensity = p.lights * (m === 'walk' ? 1 : 0.8) * tune.candela;
        l.distance = night ? 26 : 20;
        l.color.setHex(night ? 0xffd9a8 : 0xffeedd);
      });
      if (night) placeNightLights();
      if (M.light) M.light.color.setRGB(night ? 6 : 1, night ? 5.2 : 0.98, night ? 4 : 0.93);
      if (M.glass) { M.glass.opacity = night ? 0.35 : 0.22; }
    }

    function applyPreset(name) {
      if (PRESETS[name]) preset = name;
      const p = P();
      const azDeg = plan.sunAz && plan.sunAz[preset] != null ? plan.sunAz[preset] : p.az;
      const el = (p.el * Math.PI) / 180, az = (azDeg * Math.PI) / 180;
      sunDir.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)).normalize();
      sun.visible = p.sunI > 0 && sunDir.y > 0;
      sun.intensity = p.sunI * tune.lux;
      sun.color.setHex(p.sun);
      sun.position.set(CX, 0, CZ).addScaledVector(sunDir, 90);
      sun.target.position.set(CX, 0, CZ);
      // The shadow box covers the whole plan with room to spare.
      const ext = Math.max(40, Math.max(B.x1 - B.x0, B.y1 - B.y0) / 2 + 20);
      Object.assign(sun.shadow.camera, { left: -ext, right: ext, top: ext, bottom: -ext, near: 1, far: 200 });
      sun.shadow.camera.updateProjectionMatrix();
      sun.shadow.normalBias = p.el < 15 ? 0.09 : 0.04;
      sun.shadow.bias = p.el < 15 ? -0.0012 : -0.0005;
      applySky(sky, p, p.clouds);
      applySky(envSky, p, 0);
      if (envRT) envRT.dispose();
      envRT = pmrem.fromScene(envScene, 0);
      scene.environment = envRT.texture;
      scene.fog = new T.Fog(p.fog, 170, 520);
      beamMat.uniforms.color.value.setHex(p.sun);
      moteMat.uniforms.color.value.setHex(p.sun);
      beamMat.uniforms.intensity.value = p.beams * (p.sunI / 2.2);
      moteMat.uniforms.intensity.value = p.beams * 0.9;
      if (bloom) bloom.intensity = p.bloom;
      applyLights();
      scaleEnv();
      buildBeams();
      invalidate();
    }

    function setQuality(v) { hq = !!v; }

    if (sun.shadow.mapSize.x < 4096 && !coarse) { sun.shadow.mapSize.set(4096, 4096); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }

    return {
      init(w, h) {
        buildComposer(w, h);
        setQuality(hq);
        applyPreset(preset);
      },
      setSize(w, h) {
        if (composer) composer.setSize(w, h);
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
        if (sky.material.uniforms.time) sky.material.uniforms.time.value = t;
        if (++envTick % 90 === 0) scaleEnv();
        if (composer && hq && cam.isPerspectiveCamera) {
          if (composerCam !== cam) {
            composerCam = cam;
            composer.setMainCamera(cam);
            ao.camera = cam;
            tuneAO(cam);
          }
          renderer.toneMappingExposure = P().exposure * tune.fxExposure;
          composer.render(dt);
        } else {
          renderer.toneMappingExposure = P().exposure * 1.05;
          renderer.render(scene, cam);
        }
      },
      get preset() { return preset; },
      // Exposed for tuning the look from the console or a test.
      tune,
      presets: PRESETS,
      get passes() { return { composer, ao, bloom, tone, effects, modes: ToneMappingMode }; },
      // Point the lighting at a newly mounted plan; the caller follows with applyPreset().
      setPlan(nextPlan, nextB) {
        plan = nextPlan;
        B = nextB;
        CX = (B.x0 + B.x1) / 2;
        CZ = (B.y0 + B.y1) / 2;
      },
      applyPreset,
      setQuality
    };
  }
