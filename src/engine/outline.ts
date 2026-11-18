/* A soft outline around chosen objects, drawn over the finished frame so it shows in every
   view, with effects on or off, and through anything in front. The objects are drawn flat into
   a small mask (selected pieces in the red channel, the hovered one in green), and a pass
   limited to the screen area around them paints a rim wherever the mask ends. */
import * as T from 'three';

export interface OutlineSet {
  objects: T.Object3D[];
  color: T.ColorRepresentation;
  /** opacity of the rim, 0..1 */
  rim?: number;
  /** a faint wash over the object itself, 0..1 */
  fill?: number;
}

export type Outline = ReturnType<typeof createOutline>;

const VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }`;

const FRAG = /* glsl */ `
  uniform sampler2D mask;
  uniform vec2 texel;
  uniform vec4 colorA;
  uniform vec4 colorB;
  uniform vec3 look; // rim width in pixels, fill for A, fill for B
  varying vec2 vUv;

  void main() {
    vec2 c = texture2D(mask, vUv).rg;
    vec2 m = c;
    for (int i = 0; i < 12; i++) {
      float a = float(i) * 0.5235988;
      vec2 d = vec2(cos(a), sin(a)) * texel * look.x;
      m = max(m, texture2D(mask, vUv + d).rg);
      m = max(m, texture2D(mask, vUv + d * 0.5).rg);
    }
    vec2 rim = clamp(m - c, 0.0, 1.0);
    float a = max(rim.r * colorA.a, c.r * look.y);
    float b = max(rim.g * colorB.a, c.g * look.z) * (1.0 - rim.r) * (1.0 - c.r);
    float alpha = clamp(a + b, 0.0, 1.0);
    if (alpha < 0.004) discard;
    gl_FragColor = vec4((colorA.rgb * a + colorB.rgb * b) / max(a + b, 0.0001), alpha);
    #include <colorspace_fragment>
  }`;

const WIDTH = 2.5; // CSS pixels

export function createOutline(renderer: T.WebGLRenderer) {
  const target = new T.WebGLRenderTarget(1, 1, { samples: 4, depthBuffer: false });
  const flat = (color: number) => new T.MeshBasicMaterial({
    color, blending: T.AdditiveBlending, depthTest: false, depthWrite: false, toneMapped: false, fog: false, side: T.DoubleSide
  });
  const paint = [flat(0xff0000), flat(0x00ff00)];
  const uniforms = {
    mask: { value: target.texture },
    texel: { value: new T.Vector2(1, 1) },
    colorA: { value: new T.Vector4() },
    colorB: { value: new T.Vector4() },
    look: { value: new T.Vector3() }
  };
  const quad = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthTest: false, depthWrite: false })
  );
  quad.frustumCulled = false;
  const quadCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const clearColor = new T.Color();
  const tint = new T.Color();
  const scissor = new T.Vector4();
  const box = new T.Box3();
  const corner = new T.Vector3();
  const lent: [T.Mesh, T.Material | T.Material[]][] = [];
  let ratio = 1, cssW = 1, cssH = 1;

  // Draws objects into one channel of the mask by lending their meshes a flat material.
  function stamp(objects: T.Object3D[], mat: T.Material, camera: T.Camera): void {
    for (const o of objects) {
      lent.length = 0;
      o.traverse((c) => {
        const m = c as T.Mesh;
        if (m.isMesh) {
          lent.push([m, m.material]);
          m.material = mat;
        }
      });
      renderer.render(o, camera);
      for (const [m, original] of lent) m.material = original;
    }
  }

  // The screen rectangle (CSS pixels, origin bottom left) the objects cover, plus the rim.
  // Null when part of them is behind the camera, which means: use the whole screen.
  function screenRect(sets: OutlineSet[], camera: T.Camera): T.Vector4 | null {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const s of sets) {
      for (const o of s.objects) {
        box.setFromObject(o);
        if (box.isEmpty()) continue;
        for (let i = 0; i < 8; i++) {
          corner.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z);
          corner.applyMatrix4(camera.matrixWorldInverse);
          if ((camera as T.PerspectiveCamera).isPerspectiveCamera && corner.z > -0.01) return null;
          corner.applyMatrix4(camera.projectionMatrix);
          x0 = Math.min(x0, corner.x); x1 = Math.max(x1, corner.x);
          y0 = Math.min(y0, corner.y); y1 = Math.max(y1, corner.y);
        }
      }
    }
    if (!isFinite(x0)) return null;
    const pad = WIDTH + 3;
    const left = Math.max(0, Math.floor((x0 * 0.5 + 0.5) * cssW - pad));
    const bottom = Math.max(0, Math.floor((y0 * 0.5 + 0.5) * cssH - pad));
    const right = Math.min(cssW, Math.ceil((x1 * 0.5 + 0.5) * cssW + pad));
    const top = Math.min(cssH, Math.ceil((y1 * 0.5 + 0.5) * cssH + pad));
    if (right <= left || top <= bottom) return scissor.set(0, 0, 0, 0);
    return scissor.set(left, bottom, right - left, top - bottom);
  }

  return {
    setSize(w: number, h: number, pixelRatio: number): void {
      ratio = pixelRatio;
      cssW = Math.max(1, w);
      cssH = Math.max(1, h);
      const W = Math.max(1, Math.round(w * pixelRatio)), H = Math.max(1, Math.round(h * pixelRatio));
      target.setSize(W, H);
      uniforms.texel.value.set(1 / W, 1 / H);
    },
    /** Draws the rims over what is already on screen. Call right after the frame is rendered. */
    render(camera: T.Camera, selected: OutlineSet | null, hover: OutlineSet | null): void {
      const sets = [selected, hover].map((s) => (s && s.objects.some((o) => o.visible) ? s : null));
      const live = sets.filter((s): s is OutlineSet => !!s);
      if (!live.length) return;
      camera.updateMatrixWorld();
      const rect = screenRect(live, camera);
      if (rect && rect.z === 0) return;

      const prevTarget = renderer.getRenderTarget();
      const prevAuto = renderer.autoClear;
      const prevAlpha = renderer.getClearAlpha();
      const prevScissorTest = renderer.getScissorTest();
      renderer.getClearColor(clearColor);

      renderer.setRenderTarget(target);
      renderer.setClearColor(0x000000, 0);
      renderer.clear(true, false, false);
      renderer.autoClear = false;
      sets.forEach((s, i) => { if (s) stamp(s.objects, paint[i], camera); });

      const [a, b] = sets;
      tint.set(a ? a.color : 0xffffff);
      uniforms.colorA.value.set(tint.r, tint.g, tint.b, a ? a.rim ?? 1 : 0);
      tint.set(b ? b.color : 0xffffff);
      uniforms.colorB.value.set(tint.r, tint.g, tint.b, b ? b.rim ?? 1 : 0);
      uniforms.look.value.set(WIDTH * ratio, a?.fill ?? 0, b?.fill ?? 0);

      renderer.setRenderTarget(prevTarget);
      if (rect) {
        renderer.setScissor(rect.x, rect.y, rect.z, rect.w);
        renderer.setScissorTest(true);
      }
      renderer.render(quad, quadCam);

      renderer.setScissorTest(prevScissorTest);
      renderer.autoClear = prevAuto;
      renderer.setClearColor(clearColor, prevAlpha);
    },
    dispose(): void {
      target.dispose();
      paint.forEach((m) => m.dispose());
      quad.geometry.dispose();
      (quad.material as T.Material).dispose();
    }
  };
}
