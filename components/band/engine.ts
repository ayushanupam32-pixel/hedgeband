/**
 * The band, in 3D. One renderer and one canvas for the whole page: the canvas moves to whichever scene is on screen.
 *
 * While something moves, each frame is lit by a few lights at once. When it stops, the same scene is drawn again from
 * many light positions and averaged, so a still scene settles into soft studio shadows. Then drawing stops.
 */
import {
  AdditiveBlending, BoxGeometry, BufferAttribute, CanvasTexture, Color, CubeCamera, DirectionalLight, DoubleSide, BackSide, ExtrudeGeometry, Group, HalfFloatType,
  InstancedMesh, LinearMipmapLinearFilter, Material, Matrix4, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, NeutralToneMapping, NoBlending, NoToneMapping, OrthographicCamera,
  PCFShadowMap, PMREMGenerator, Path, PerspectiveCamera, PlaneGeometry, Quaternion, RepeatWrapping, Scene, ShaderMaterial, ShadowMaterial, Shape, SphereGeometry, Vector3,
  WebGLCubeRenderTarget, WebGLRenderTarget, WebGLRenderer, type BufferGeometry, type Texture,
} from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { bandAt, type BandSeries } from "../../lib/band.ts";
import { frames, TALL, type View } from "./frames.ts";

export interface SceneData extends BandSeries {
  /** Fee of each day's trade in dollars per contract, and of the closing sale */
  fees: { classic: number[]; agent: number[]; lastClassic: number; lastAgent: number };
}
export interface Point { x: number; y: number }
/** What the page needs to place its labels, after every drawn frame. */
export interface FrameInfo { day: number; classicTop: Point; agentTop: Point; classicName: Point; agentName: Point; tall: boolean }
interface Host { el: HTMLElement; view: View; progress: number; onFrame?: (f: FrameInfo) => void; onLive: (live: boolean) => void }

const COLOR = { blue: 0x1e43bb, slate: 0x74839c, steel: 0xe3e9f0, rail: 0xe3e7ed, ink: 0x0f172a, tick: 0x5f6f87 };
const LENGTH = 12; // length of rail for 100 shares
const BALL = 0.44;
const TOP = 0.42; // height of the rail
const PER_DOLLAR = 0.05; // thickness of a plate for each dollar of fee
/** Where the plates land. Seen from the side, the near pile stands further out, so neither hides the other. */
const PILE = { wide: [LENGTH / 2 + 2.45, LENGTH / 2 + 3.05], tall: [LENGTH / 2 + 2.15, LENGTH / 2 + 2.15] };
const SETS_OFF = LENGTH / 2 + 0.45;
const LANE = 1.8;
const at = (share: number) => (share - 0.5) * LENGTH;
const clamp = (v: number, a = 0, b = 1) => Math.min(Math.max(v, a), b);
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const ease = (k: number) => k * k * (3 - 2 * k);
/** How far along a day's plate is: 0 before it moves, 1 once it lies on the pile. */
const landed = (t: number, day: number) => clamp((t - day + 0.75) / 0.75);
const hop = (k: number) => Math.sin(k * Math.PI) * 0.16;
const halton = (i: number, b: number) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };

/* ------------------------------------------------------------------ studio */

function studio(renderer: WebGLRenderer): Texture {
  const s = new Scene();
  const card = (w: number, h: number, x: number, y: number, z: number, power: number, tint: number, feather: number) => {
    const m = new Mesh(new PlaneGeometry(w, h), new ShaderMaterial({
      transparent: true, side: DoubleSide, depthWrite: false,
      uniforms: { c: { value: new Color(tint).multiplyScalar(power) }, f: { value: feather } },
      vertexShader: "varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
      fragmentShader: "varying vec2 u;uniform vec3 c;uniform float f;void main(){vec2 d=min(u,1.-u)*2.;gl_FragColor=vec4(c,smoothstep(0.,f,d.x)*smoothstep(0.,f,d.y));}",
    }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m);
  };
  s.add(new Mesh(new SphereGeometry(40, 48, 24), new ShaderMaterial({
    side: BackSide,
    vertexShader: "varying vec3 p;void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
    fragmentShader: "varying vec3 p;void main(){float h=p.y,s=smoothstep(-.9,.9,p.x*.8-p.z*.45);vec3 lo=mix(vec3(.56,.6,.66),vec3(1.06,1.08,1.1),s),mid=mix(vec3(.22,.25,.31),vec3(.45,.49,.56),s),hi=vec3(.59,.63,.69);vec3 c=mix(lo,mid,smoothstep(0.,.5,h));gl_FragColor=vec4(mix(c,hi,smoothstep(.45,.98,h)),1.);}",
  })));
  card(20, 10, 0, 13, 3, 5.5, 0xffffff, 0.5);
  card(4.5, 15, -15, 6, 6, 6, 0xf4f8ff, 0.6);
  card(3, 13, 15, 6, -5, 4.2, 0xffffff, 0.6);
  card(20, 3.6, 0, 5.5, -16, 2.6, 0xffffff, 0.7);
  const p = new PMREMGenerator(renderer);
  const t = p.fromScene(s, 0.012).texture;
  s.traverse((o) => { if (o instanceof Mesh) { o.geometry.dispose(); (o.material as Material).dispose(); } });
  p.dispose();
  return t;
}

/** Fine surface grain for the anodized parts, or long strokes for brushed steel. It only changes how rough the metal is. */
function grain(brushed: boolean): CanvasTexture {
  const n = 256, c = document.createElement("canvas");
  c.width = c.height = n;
  const g = c.getContext("2d")!, im = g.createImageData(n, n);
  let seed = 7;
  const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const stroke = Array.from({ length: n }, next);
  for (let i = 0; i < n * n; i++) {
    const v = brushed ? 0.62 + 0.34 * stroke[i % n] + 0.04 * next() : 0.82 + 0.18 * next();
    im.data.fill(v * 255, i * 4, i * 4 + 3);
    im.data[i * 4 + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  const t = new CanvasTexture(c);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.repeat.set(brushed ? 1.5 : 3, brushed ? 0.2 : 3);
  t.anisotropy = 8;
  return t;
}

/**
 * Steel brushed in rings around the axis the ball rolls on, so rolling would not change it. Brushing spreads a reflection
 * across the strokes, so the mirror is read at a few points along that line. Bright spots are held below white.
 */
function brushedBall(envMap: Texture): MeshBasicMaterial {
  const m = new MeshBasicMaterial({ color: COLOR.steel, envMap });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vOnBall, vAt;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvOnBall = position;\nvAt = (modelMatrix * vec4(position, 1.)).xyz;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vOnBall, vAt;").replace("#include <envmap_fragment>", /* glsl */ `
      vec3 ballN = normalize(vOnBall), ballR = reflect(normalize(vAt - cameraPosition), ballN);
      vec3 across = normalize(vec3(0., 0., 1.) - ballN * ballN.z + vec3(1e-4, 0., 0.));
      vec3 steel = vec3(0.);
      for (int i = -3; i <= 3; i++) steel += textureCube(envMap, normalize(ballR + across * float(i) * SPREAD), 1.5).rgb * (1. - abs(float(i)) * .2);
      steel /= 4.6;
      float ring = ballN.z * 150., tone = mix(fract(sin(floor(ring) * 12.9898) * 43758.5453), fract(sin(floor(ring + 1.) * 12.9898) * 43758.5453), smoothstep(0., 1., fract(ring)));
      steel *= 1. + (tone - .5) * .07 * (1. - smoothstep(.25, 1., fwidth(ring)));
      float bright = max(steel.r, max(steel.g, steel.b));
      steel *= bright > .7 ? (.7 + (bright - .7) / (1. + (bright - .7) * 2.2)) / bright : 1.;
      outgoingLight *= steel;`.replace("SPREAD", "0.07"));
  };
  return m;
}

/* ------------------------------------------------------------------ shapes */

/** A stadium ring one unit long. A morph target stretches the straight part, so its length can change every frame. */
function bandGeometry(fine: boolean): BufferGeometry {
  const be = 0.045, ri = BALL + 0.025, ro = ri + 0.19, h = 0.42, a = -0.5, b = 0.5, half = Math.PI / 2;
  const s = new Shape(), q = new Path();
  s.absarc(b, 0, ro - be, -half, half, false); s.absarc(a, 0, ro - be, half, 3 * half, false); s.closePath();
  q.absarc(b, 0, ri + be, -half, half, false); q.absarc(a, 0, ri + be, half, 3 * half, false); q.closePath();
  s.holes.push(q);
  const g = new ExtrudeGeometry(s, { depth: h - 2 * be, bevelEnabled: true, bevelThickness: be, bevelSize: be, bevelSegments: fine ? 7 : 4, curveSegments: fine ? 64 : 36 });
  g.rotateX(-half); g.translate(0, TOP + be + 0.006, 0);
  const p = g.attributes.position, stretch = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) stretch[i * 3] = Math.sign(p.getX(i)) * 0.5;
  g.morphAttributes.position = [new BufferAttribute(stretch, 3)];
  g.morphTargetsRelative = true;
  return g;
}

function railGeometry(fine: boolean): BufferGeometry {
  const w = 0.98, e = 0.07, low = 0.004, d = 0.1, rr = BALL + 0.012, half = Math.acos((rr - d) / rr), gx = rr * Math.sin(half), cy = TOP + rr - d, P = Math.PI;
  const s = new Shape();
  s.moveTo(-w + low, 0); s.lineTo(w - low, 0); s.absarc(w - low, low, low, -P / 2, 0, false); s.lineTo(w, TOP - e); s.absarc(w - e, TOP - e, e, 0, P / 2, false); s.lineTo(gx, TOP);
  s.absarc(0, cy, rr, -P / 2 + half, -P / 2 - half, true); s.lineTo(-w + e, TOP); s.absarc(-w + e, TOP - e, e, P / 2, P, false); s.lineTo(-w, low); s.absarc(-w + low, low, low, P, P * 1.5, false);
  const L = LENGTH + 1.9;
  const g = new ExtrudeGeometry(s, { depth: L, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelOffset: -0.03, bevelSegments: fine ? 4 : 2, curveSegments: fine ? 18 : 10 });
  g.translate(0, 0, -L / 2); g.rotateY(P / 2); g.translate(0, -0.022, 0);
  return g;
}

/** A shadow on nothing: the page shows through. Averages the lights, where the stock material multiplies them. */
function shadowFloor(): ShadowMaterial {
  const m = new ShadowMaterial({ color: 0x1b2a47, opacity: 0.62 });
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace("#include <shadowmask_pars_fragment>", /* glsl */ `
      float getShadowMask() {
        float sum = 0.0, weight = 0.0;
        #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
        DirectionalLightShadow l;
        #pragma unroll_loop_start
        for ( int i = 0; i < NUM_DIR_LIGHT_SHADOWS; i ++ ) {
          l = directionalLightShadows[ i ];
          sum += directionalLights[ i ].color.g * getShadow( directionalShadowMap[ i ], l.shadowMapSize, l.shadowIntensity, l.shadowBias, l.shadowRadius, vDirectionalShadowCoord[ i ] );
          weight += directionalLights[ i ].color.g;
        }
        #pragma unroll_loop_end
        #endif
        return weight > 0.0 ? sum / weight : 1.0;
      }`);
  };
  return m;
}

/* ------------------------------------------------------------------ engine */

interface Lane { pile: number; group: Group; band: Mesh; ball: Mesh; mirror: { camera: CubeCamera; target: WebGLCubeRenderTarget }; mirrored: boolean; plates: InstancedMesh; fees: { day: number; base: number; thick: number; x: number; z: number; turn: number }[] }

export class BandEngine {
  readonly canvas = document.createElement("canvas");
  /** Measured by the page's own tests. */
  readonly stats = { frames: 0, refined: false, passes: 0, calls: 0, triangles: 0, frameMs: 0, ratio: 1 };
  private renderer: WebGLRenderer;
  private scene = new Scene();
  private camera = new PerspectiveCamera(24, 1, 1, 120);
  private lanes: [Lane, Lane];
  private lights: { light: DirectionalLight; key: boolean; i: number }[] = [];
  private floor: Mesh;
  private sample: WebGLRenderTarget;
  private sum: WebGLRenderTarget;
  private quad: { scene: Scene; camera: OrthographicCamera; mesh: Mesh; add: ShaderMaterial; show: ShaderMaterial };
  private hosts = new Map<HTMLElement, Host>();
  private active: Host | null = null;
  private shown = -1;
  private pass = 0;
  private raf = 0;
  private last = 0;
  private slow = 0;
  private size = { w: 0, h: 0, tall: false };
  private lost = false;
  private warm = false;
  private ratio: number;
  private tick = 0;
  private resize = new ResizeObserver(() => this.measure());

  constructor(private data: SceneData, private small: boolean, private passes = small ? 24 : 40) {
    const r = (this.renderer = new WebGLRenderer({ canvas: this.canvas, alpha: true, antialias: false, powerPreference: "high-performance", failIfMajorPerformanceCaveat: true }));
    r.shadowMap.enabled = true;
    r.shadowMap.type = PCFShadowMap;
    r.shadowMap.autoUpdate = false;
    r.info.autoReset = false;
    this.ratio = Math.min(devicePixelRatio, small ? 2 : 1.75);
    this.canvas.setAttribute("aria-hidden", "true");
    this.canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block";

    const env = studio(r), fine = grain(false), strokes = grain(true);
    this.scene.environment = env;
    this.scene.environmentIntensity = 1.05;
    // Anodized: coloured metal under a thin clear skin, which carries the white highlights.
    // Cobalt gets a stronger coat, so its edges catch silver. A smoother one (under 0.16) leaves white specks on the rim.
    const anodized = (color: number, roughness: number) => new MeshPhysicalMaterial({ color, metalness: 1, roughness, roughnessMap: fine, clearcoat: color === COLOR.blue ? 0.7 : 0.5, clearcoatRoughness: 0.16 });
    const blue = anodized(COLOR.blue, 0.3), slate = anodized(COLOR.slate, 0.35);
    const rail = new MeshPhysicalMaterial({ color: COLOR.rail, metalness: 1, roughness: 0.52, roughnessMap: strokes, anisotropy: 0.5, anisotropyRotation: Math.PI / 2 });

    const bandG = bandGeometry(!small), railG = railGeometry(!small), ballG = new SphereGeometry(BALL, small ? 48 : 80, small ? 32 : 56);
    const plateG = new RoundedBoxGeometry(1.05, 1, 1.05, 2, 0.02), ticks = this.ticks();
    const lane = (m: Material, z: number, fees: number[], closing: number): Lane => {
      const group = new Group();
      group.position.z = z;
      const body = new Mesh(railG, rail), ring = new Mesh(bandG, m);
      const target = new WebGLCubeRenderTarget(small ? 128 : 384, { generateMipmaps: true, minFilter: LinearMipmapLinearFilter, type: HalfFloatType });
      const camera = new CubeCamera(0.05, 60, target);
      const ball = new Mesh(ballG, brushedBall(target.texture));
      const list: Lane["fees"] = [];
      let base = -0.02, seed = 11;
      const wobble = () => (seed = (seed * 48271) % 2147483647) / 2147483647 - 0.5;
      [...fees, closing].forEach((f, day) => {
        if (f < 1e-3) return;
        const thick = Math.max(f * PER_DOLLAR, 0.006);
        list.push({ day, base, thick, x: wobble() * 0.035, z: wobble() * 0.035, turn: wobble() * 0.07 });
        base += thick;
      });
      const plates = new InstancedMesh(plateG, m, list.length);
      plates.frustumCulled = ring.frustumCulled = false;
      for (const o of [body, ring, ball, plates]) { o.castShadow = o.receiveShadow = true; o.layers.enable(0); }
      for (const o of [body, ring]) o.layers.enable(1);
      const marks = ticks.clone();
      marks.layers.enable(0);
      group.add(body, ring, ball, plates, marks);
      this.scene.add(group);
      return { pile: 0, group, band: ring, ball, mirror: { camera, target }, mirrored: false, plates, fees: list };
    };
    const f = data.fees;
    this.lanes = [lane(slate, -LANE, f.classic, f.lastClassic), lane(blue, LANE, f.agent, f.lastAgent)];
    for (const l of this.lanes) { l.mirror.camera.layers.set(1); for (const c of l.mirror.camera.children) c.layers.set(1); this.scene.add(l.mirror.camera); }

    this.floor = new Mesh(new PlaneGeometry(160, 160), shadowFloor());
    this.floor.rotation.x = -Math.PI / 2;
    this.floor.receiveShadow = true;
    // The ball needs a floor to reflect. Only the mirror cameras see this one.
    const seen = new Mesh(new PlaneGeometry(160, 160), new MeshBasicMaterial({ color: 0xe9eef5 }));
    seen.rotation.x = -Math.PI / 2; seen.position.y = -0.01; seen.layers.set(1);
    this.scene.add(this.floor, seen);

    const keys = small ? 1 : 3, domes = small ? 2 : 3;
    for (let i = 0; i < keys + domes; i++) {
      const key = i < keys, light = new DirectionalLight(key ? 0xffffff : 0xe8efff, key ? 1.5 / keys : 0.9 / domes);
      light.castShadow = true;
      light.shadow.mapSize.setScalar(small ? 1024 : 2048);
      light.shadow.bias = -0.0005;
      light.shadow.normalBias = 0.014;
      light.shadow.camera.near = 1;
      light.shadow.camera.far = 60;
      light.layers.enable(1); // same lights in the mirror, so no second set of shaders is built
      this.scene.add(light, light.target);
      this.lights.push({ light, key, i: key ? i : i - keys });
    }

    this.sample = new WebGLRenderTarget(4, 4, { type: HalfFloatType, samples: small ? 2 : 4 });
    this.sum = new WebGLRenderTarget(4, 4, { type: HalfFloatType, depthBuffer: false });
    const vertexShader = "varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}";
    const add = new ShaderMaterial({ vertexShader, fragmentShader: "varying vec2 u;uniform sampler2D t;void main(){gl_FragColor=texture2D(t,u);}", uniforms: { t: { value: this.sample.texture } }, blending: AdditiveBlending, premultipliedAlpha: true, transparent: true, depthTest: false, depthWrite: false, toneMapped: false });
    const show = new ShaderMaterial({
      vertexShader, uniforms: { t: { value: null }, n: { value: 1 } }, blending: NoBlending, depthTest: false, depthWrite: false,
      fragmentShader: "varying vec2 u;uniform sampler2D t;uniform float n;void main(){vec4 c=texture2D(t,u)/n;gl_FragColor=vec4(c.rgb/max(c.a,1e-4),c.a);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\ngl_FragColor.rgb*=gl_FragColor.a;}",
    });
    const mesh = new Mesh(new PlaneGeometry(2, 2), show), scene = new Scene();
    mesh.frustumCulled = false;
    scene.add(mesh);
    this.quad = { scene, camera: new OrthographicCamera(), mesh, add, show };
    r.toneMappingExposure = 0.96;
    document.addEventListener("visibilitychange", this.wake);
    // The browser can take the graphics memory back at any time. The stills are still there.
    this.canvas.addEventListener("webglcontextlost", () => {
      this.lost = true;
      this.show(null);
      for (const h of this.hosts.values()) h.onLive(false);
    });
  }

  private ticks(): InstancedMesh {
    const g = new BoxGeometry(1, 1, 1), m = new InstancedMesh(g, new MeshStandardMaterial({ color: 0xffffff, roughness: 0.7 }), 101), q = new Quaternion(), c = new Color();
    for (let i = 0; i <= 100; i++) {
      const ten = i % 10 === 0, long = ten ? 0.2 : i % 5 === 0 ? 0.13 : 0.08;
      m.setMatrixAt(i, new Matrix4().compose(new Vector3(at(i / 100), TOP - 0.02, 0.88 - long / 2), q, new Vector3(ten ? 0.022 : 0.012, 0.006, long)));
      m.setColorAt(i, c.set(ten ? COLOR.ink : COLOR.tick));
    }
    m.frustumCulled = false;
    return m;
  }

  /* ---------------------------------------------------------------- page */

  add(el: HTMLElement, view: View, onLive: (live: boolean) => void, onFrame?: (f: FrameInfo) => void) {
    this.hosts.set(el, { el, view, progress: 0, onFrame, onLive });
  }

  remove(el: HTMLElement) {
    this.hosts.delete(el);
    if (this.active?.el === el) this.show(null);
  }

  /** Move the canvas to a scene that has come on screen, or stop when none is. */
  show(el: HTMLElement | null) {
    const next = el && !this.lost ? this.hosts.get(el) ?? null : null;
    if (next === this.active) return;
    this.resize.disconnect();
    this.active = next;
    this.shown = -1;
    if (!next) { cancelAnimationFrame(this.raf); this.raf = 0; return; }
    next.el.append(this.canvas);
    this.resize.observe(next.el);
    this.measure();
  }

  hide(el: HTMLElement) { if (this.active?.el === el) this.show(null); }

  progress(el: HTMLElement, p: number) {
    const h = this.hosts.get(el);
    if (!h) return;
    h.progress = p;
    if (h === this.active) this.wake();
  }

  dispose() {
    this.show(null);
    document.removeEventListener("visibilitychange", this.wake);
    this.renderer.dispose();
    this.canvas.remove();
  }

  private wake = () => {
    if (!this.raf && this.active && !document.hidden) { this.last = 0; this.raf = requestAnimationFrame(this.step); }
  };

  private measure() {
    const el = this.active?.el;
    if (!el) return;
    const w = el.clientWidth, h = el.clientHeight;
    if (!w || !h) return;
    this.size = { w, h, tall: matchMedia(TALL[this.active!.view]).matches };
    this.renderer.setPixelRatio(this.ratio);
    this.renderer.setSize(w, h, false);
    const W = Math.round(w * this.ratio), H = Math.round(h * this.ratio);
    this.sample.setSize(W, H);
    this.sum.setSize(W, H);
    this.pass = 0;
    // Draw at once: a resized canvas is blank until the next frame.
    if (this.shown < 0) this.shown = this.active!.progress;
    this.draw(true);
    this.wake();
  }

  private step = (now: number) => {
    this.raf = 0;
    const host = this.active;
    if (!host || document.hidden) return;
    const dt = this.last ? Math.min((now - this.last) / 1000, 0.1) : 1 / 60;
    if (this.last) this.watch(now - this.last);
    this.last = now;
    const gap = host.progress - this.shown;
    const moving = Math.abs(gap) > 2e-5;
    if (moving) {
      this.shown = Math.abs(gap) < 2e-4 ? host.progress : this.shown + gap * (1 - Math.exp(-dt * (20 + 80 * Math.abs(gap))));
      this.pass = 0;
    }
    if (moving || this.pass < this.passes) {
      this.draw(moving || this.pass === 0);
      this.raf = requestAnimationFrame(this.step);
    } else this.last = 0;
  };

  /** Drop to fewer pixels when this machine cannot keep up. */
  private watch(ms: number) {
    this.stats.frameMs = this.stats.frameMs ? this.stats.frameMs * 0.9 + ms * 0.1 : ms;
    this.slow = ms > 22 && ms < 250 ? this.slow + 1 : Math.max(0, this.slow - 0.5);
    if (this.slow > 14 && this.ratio > 1) { this.slow = 0; this.ratio = Math.max(1, this.ratio - 0.35); this.measure(); }
  }

  /* ---------------------------------------------------------------- draw */

  private draw(fresh: boolean) {
    const host = this.active!, r = this.renderer;
    r.info.reset();
    if (fresh && !this.warm) {
      // Send both scenes to the graphics card now, so the second one does not stutter when it first appears.
      this.warm = true;
      this.pose("peak", 1);
      this.light(0);
      this.frame("peak", 1, 0, 0);
      r.shadowMap.needsUpdate = true;
      r.setRenderTarget(this.sample);
      r.render(this.scene, this.camera);
    }
    if (fresh) { this.pass = 0; this.pose(host.view, this.shown); }
    this.light(fresh ? 0 : this.pass);
    const { w, h } = this.size;
    this.frame(host.view, this.shown, fresh ? 0 : halton(this.pass, 2) - 0.5, fresh ? 0 : halton(this.pass, 3) - 0.5);
    r.toneMapping = NoToneMapping;
    if (fresh || this.pass === 1) this.reflect(!fresh);
    r.shadowMap.needsUpdate = true; // after the mirrors: shadows only include what the current camera can see
    r.setRenderTarget(this.sample);
    r.setClearColor(0x000000, 0);
    r.clear();
    r.render(this.scene, this.camera);

    const q = this.quad;
    // The first picture shows motion and is left out of the average, so the lighting settles instead of jumping.
    if (this.pass > 0) {
      q.mesh.material = q.add;
      r.setRenderTarget(this.sum);
      r.autoClear = false;
      if (this.pass === 1) r.clear();
      r.render(q.scene, q.camera);
      r.autoClear = true;
    }
    q.mesh.material = q.show;
    q.show.uniforms.t.value = this.pass ? this.sum.texture : this.sample.texture;
    q.show.uniforms.n.value = Math.max(this.pass, 1);
    r.setRenderTarget(null);
    r.toneMapping = NeutralToneMapping;
    if (this.pass === 0 || this.pass > 7) r.render(q.scene, q.camera);
    this.pass++;
    const s = this.stats;
    s.frames++; s.passes = this.pass; s.refined = this.pass >= this.passes; s.calls = r.info.render.calls; s.triangles = r.info.render.triangles; s.ratio = this.ratio;
    if (fresh) { host.onFrame?.(this.labels(w, h)); host.onLive(true); }
  }

  /** Put every part where the data says it is at this point of the scroll. */
  private pose(view: View, p: number) {
    const [classic, agent] = this.lanes;
    const peak = view === "peak";
    classic.group.visible = peak;
    classic.group.position.z = -LANE;
    agent.group.position.z = peak ? LANE : 0;
    const t = peak ? p * 63 : 46 + 2 * Math.pow(clamp(p), 1.25);
    const m = bandAt(this.data, t);
    this.place(classic, m.delta, m.delta, m.delta);
    this.place(agent, m.low, m.high, m.held);
    this.lanes.forEach((l, i) => { l.pile = PILE[this.size.tall ? "tall" : "wide"][i]; });
    for (const l of this.lanes) {
      l.plates.visible = peak;
      if (peak) this.stack(l, t);
    }
  }

  private place(l: Lane, low: number, high: number, held: number) {
    l.band.position.x = at((low + high) / 2);
    l.band.morphTargetInfluences![0] = (high - low) * LENGTH - 1;
    l.ball.position.set(at(held), TOP + BALL - 0.1, 0);
    // A real ball rolls. Only its reflection would show it, so nothing turns here.
  }

  /** Each plate slides off the end of the rail while the ball is being pushed, and has landed by the close of that day. */
  private stack(l: Lane, t: number) {
    const m = new Matrix4(), q = new Quaternion(), up = new Vector3(0, 1, 0);
    let n = 0;
    for (const f of l.fees) {
      const k = landed(t, f.day), grow = ease(clamp(k * 5));
      if (grow < 0.1) break; // smaller than this it is only a speck
      const away = (1 - k) * (1 - k);
      m.compose(new Vector3(l.pile + f.x - away * (l.pile - SETS_OFF), f.base + f.thick / 2 + hop(k), f.z), q.setFromAxisAngle(up, f.turn), new Vector3(grow, Math.max(f.thick - 0.0035, 0.004), grow));
      l.plates.setMatrixAt(n++, m);
    }
    l.plates.count = n;
    l.plates.instanceMatrix.needsUpdate = true;
  }

  /** Top of the pile, counting a plate as soon as it sets off, so the label is never in its way. */
  private height(l: Lane, t: number) {
    return l.fees.reduce((y, f) => { const k = landed(t, f.day); return y + f.thick * ease(clamp(k * 3)) + hop(k); }, 0);
  }

  private light(pass: number) {
    const keys = this.lights.filter((l) => l.key).length, domes = this.lights.length - keys, spin = halton(pass + 1, 5) * Math.PI * 2;
    const peak = this.active!.view === "peak", x = peak ? 2 : at(0.1), reach = peak ? 10.5 : 9;
    for (const { light, key, i } of this.lights) {
      const u = pass ? halton(pass * this.lights.length + i + 1, 2) : (i + 0.5) / (key ? keys : domes), v = pass ? halton(pass * this.lights.length + i + 1, 3) : 0.5;
      if (key) light.position.set(-6 + (u - 0.5) * 7, 13, 5 + (v - 0.5) * 7);
      else {
        const a = ((i + u) / domes) * Math.PI * 2 + (pass ? spin : 0.9), e = Math.acos(1 - 0.93 * (pass ? v : 0.42));
        light.position.set(Math.sin(e) * Math.cos(a) * 24, Math.cos(e) * 24 + 0.5, Math.sin(e) * Math.sin(a) * 24);
      }
      light.position.x += x;
      light.target.position.set(x, 0, 0);
      light.shadow.radius = pass ? 2 : key ? 9 : 16;
      const c = light.shadow.camera;
      if (c.right !== reach) { c.left = c.bottom = -reach; c.right = c.top = reach; c.updateProjectionMatrix(); }
    }
  }

  /** The steel ball reflects the real band around it. */
  private reflect(all: boolean) {
    const r = this.renderer;
    this.tick++;
    this.scene.background = this.scene.environment;
    this.lanes.forEach((l, i) => {
      // Phones take turns while moving, and catch up as soon as the scene is still.
      if (!l.group.visible || (this.small && !all && l.mirrored && (this.tick + i) % 2)) return;
      l.mirrored = true;
      l.ball.getWorldPosition(l.mirror.camera.position);
      l.mirror.camera.position.y += 0.3;
      l.mirror.camera.update(r, this.scene);
    });
    this.scene.background = null;
  }

  /** Same framing as object-fit in the page, so the live scene lands exactly on its still picture. */
  private frame(view: View, p: number, jx: number, jy: number) {
    const { w, h, tall } = this.size, c = this.camera, f = frames(view, tall, w / h, p);
    const scale = (f.fit === "cover" ? Math.max : Math.min)(w / f.width, h / f.height), W = f.width * scale, H = f.height * scale;
    c.fov = f.fov;
    c.aspect = W / H;
    c.position.set(...f.from);
    c.lookAt(...f.to);
    c.setViewOffset(W, H, (W - w) * f.anchor[0] - f.shift[0] * W + jx / this.ratio, (H - h) * f.anchor[1] + f.shift[1] * H + jy / this.ratio, w, h);
    c.updateMatrixWorld();
  }

  private labels(w: number, h: number): FrameInfo {
    const t = clamp(this.shown) * 63, v = new Vector3(), { tall } = this.size;
    const on = (x: number, y: number, z: number): Point => { v.set(x, y, z).project(this.camera); return { x: ((v.x + 1) / 2) * w, y: ((1 - v.y) / 2) * h }; };
    const [c, a] = this.lanes;
    return {
      day: t,
      // The middle of the far edge on top of each pile.
      classicTop: tall ? on(c.pile + 0.5, this.height(c, t), -LANE) : on(c.pile, this.height(c, t), -LANE - 0.5),
      agentTop: tall ? on(a.pile + 0.5, this.height(a, t), LANE) : on(a.pile, this.height(a, t), LANE - 0.5),
      classicName: on(-LENGTH / 2 - 0.9, 0, -LANE + 1.05), agentName: on(-LENGTH / 2 - 0.9, 0, LANE + 1.05),
      tall,
    };
  }

  /** For making the still pictures: one finished frame, on a transparent ground. */
  still(passes: number) {
    this.passes = passes;
    this.draw(true);
    while (this.pass < passes) this.draw(false);
    return this.canvas;
  }
}
