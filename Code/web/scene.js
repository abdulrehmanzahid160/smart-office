// The 3D office. This file only draws: it makes no decisions.
import * as THREE from 'three';
import { RoundedBoxGeometry } from './lib/geometries/RoundedBoxGeometry.js';
import { OrbitControls } from './lib/controls/OrbitControls.js';
import { RoomEnvironment } from './lib/environments/RoomEnvironment.js';

export const STOP = Symbol('stop');           // thrown when a page is closed
export const C = {
  ink: '#10212b', orange: '#f47230', blue: '#257de0', yellow: '#ffc72c', red: '#e5484d',
  mint: '#38b99a', dirt: '#8a5a33', white: '#ffffff', paleOrange: '#ffd9bf', paleBlue: '#c4defb',
};
const FLOORS = ['#fbe3ab', '#b9d8f5', '#d3c5f2', '#fcc9ad', '#aee3d8', '#cfdcae'];
const key = c => c[0] + ',' + c[1];
const ease = t => t < .5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2;
const pop = t => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;
const rand = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

// ---------------------------------------------------------------- helpers
const mats = new Map();
function mat(color, rough = .75, extra) {
  if (extra) return new THREE.MeshStandardMaterial({ color, roughness: rough, ...extra });
  const id = color + rough;
  if (!mats.has(id)) mats.set(id, new THREE.MeshStandardMaterial({ color, roughness: rough }));
  return mats.get(id);
}
function mesh(geo, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, typeof material === 'string' ? mat(material) : material);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  return m;
}
const box = (w, h, d, color, x, y, z, r = .03) =>
  mesh(new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2, h / 2, d / 2)), color, x, y, z);
const tube = (r1, r2, h, color, x, y, z, n = 24) => mesh(new THREE.CylinderGeometry(r1, r2, h, n), color, x, y, z);
const ball = (r, color, x, y, z) => mesh(new THREE.SphereGeometry(r, 24, 18), color, x, y, z);

function textTexture(text, color, back) {
  const cv = document.createElement('canvas'), g = cv.getContext('2d'), size = 96;
  const font = `600 ${size}px Lexend, sans-serif`;
  g.font = font;
  const long = Math.ceil(g.measureText(text).width), tall = back ? size * 1.7 : size * 1.3;
  const w = back ? Math.max(tall, long + 70) : long + 20;      // long labels become a pill
  cv.width = w; cv.height = tall;
  if (back) {
    const pill = (color, m) => { g.fillStyle = color; g.beginPath(); g.roundRect(m, m, w - 2 * m, tall - 2 * m, tall / 2 - m); g.fill(); };
    pill('#ffffff', 1); pill(back, 11);
  }
  g.font = font; g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, w / 2, cv.height / 2 + 5);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  t.ratio = cv.width / cv.height;
  return t;
}
/** Text lying flat on the floor. */
function floorText(text, height, color = C.ink, opacity = .75) {
  const map = textTexture(text, color);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(height * map.ratio, height),
    new THREE.MeshBasicMaterial({ map, transparent: true, opacity, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.renderOrder = 2;
  m.width = height * map.ratio;
  return m;
}
/** A round label that always faces the camera. */
function pin(text, color, size = .52, ink = '#fff') {
  const map = textTexture(text, ink, color), s = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false }));
  s.scale.set(size * map.ratio, size, 1); s.renderOrder = 5;
  return s;
}

// ---------------------------------------------------------------- stage
export class Stage {
  constructor(el) {
    this.el = el;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    el.prepend(this.renderer.domElement);
    this.scene = new THREE.Scene();
    this.scene.environment = new THREE.PMREMGenerator(this.renderer).fromScene(new RoomEnvironment(), .04).texture;
    this.scene.environmentIntensity = .3;
    this.camera = new THREE.PerspectiveCamera(26, 1, .1, 200);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    Object.assign(this.controls, { enableDamping: true, enablePan: false, maxPolarAngle: 1.35, minPolarAngle: .2 });
    this.hemi = new THREE.HemisphereLight('#ffffff', '#b9c7cf', .95);
    this.sun = new THREE.DirectionalLight('#fff4e0', 2.6);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -.0004; this.sun.shadow.normalBias = .03;
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.ShadowMaterial({ opacity: .2 }));
    ground.rotation.x = -Math.PI / 2; ground.position.y = -.42; ground.receiveShadow = true;
    this.scene.add(this.hemi, this.sun, this.sun.target, ground);
    this.models = []; this.tweens = new Set(); this.run = { dead: false };
    this.speed = 1; this.paused = false; this.skip = false; this.shift = 0; this.time = 0;
    this.pick = null; this.setTime(11);
    this.ray = new THREE.Raycaster();
    this.listen();
    new ResizeObserver(() => this.resize()).observe(el);
    this.clock = new THREE.Clock();
    this.renderer.setAnimationLoop(() => this.frame());
  }

  // ---- time and animation
  frame() {
    const dt = Math.min(.05, this.clock.getDelta());
    this.time += dt;
    if (!this.paused) {
      for (const t of [...this.tweens]) {
        t.at += dt * (t.steady ? 1 : this.speed);
        const k = Math.min(1, t.at / t.sec);
        t.fn(t.ease(k));
        if (k === 1) { this.tweens.delete(t); t.done(); }
      }
    }
    for (const m of this.models) m.idle?.(this.time);
    this.controls.update();
    this.onframe?.();
    this.renderer.render(this.scene, this.camera);
  }
  /** Animate for some seconds. fn gets 0 to 1. */
  tween(sec, fn, how = ease) {
    if (this.skip) { fn(1); return Promise.resolve(); }
    return new Promise((done, stop) => this.tweens.add({ at: 0, sec, fn, ease: how, done, stop }));
  }
  /** A decoration that nobody waits for. */
  fx(sec, fn, how) { this.tween(sec, fn, how).catch(() => {}); }
  wait(sec) { return this.tween(sec, () => {}); }
  /** Wait for Python, but stop if the page was closed in the meantime. */
  async guard(promise) {
    const run = this.run, value = await promise;
    if (run.dead) throw STOP;
    return value;
  }
  /** Stop everything that is still running. */
  restart() {
    this.run.dead = true; this.run = { dead: false };
    const old = [...this.tweens]; this.tweens.clear();
    for (const t of old) t.stop(STOP);
    this.skip = this.paused = false;
  }
  clear() {
    this.restart();
    for (const m of this.models) {
      this.scene.remove(m.group);
      m.group.traverse(o => { o.geometry?.dispose(); o.material?.map?.dispose(); });
    }
    this.models = []; this.pick = null; this.onhover = null; this.shift = 0;
  }
  add(model) { this.models.push(model); this.scene.add(model.group); return model; }

  // ---- camera
  /** Place the models next to each other and fit the camera around them. */
  arrange(turn = .55, gap = 1.6, pitch = 1.15) {
    const wide = this.models.map(m => m.n * (Math.cos(turn) + Math.sin(turn)));
    let x = -(wide.reduce((a, b) => a + b, 0) + gap * (wide.length - 1)) / 2;
    this.models.forEach((m, i) => {
      m.group.rotation.y = -turn; m.group.position.x = x + wide[i] / 2; x += wide[i] + gap;
    });
    this.pitch = pitch;
    this.resize();
  }
  resize() {
    const w = this.el.clientWidth, h = this.el.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.fit();
  }
  fit() {
    if (!this.models.length) return;
    const pts = [], v = new THREE.Vector3();
    for (const m of this.models) {
      m.group.updateMatrixWorld(true);
      const s = m.n / 2 + .3;
      for (const x of [-s, s]) for (const z of [-s, s]) for (const y of [-.4, m.tall ?? 1.4])
        pts.push(new THREE.Vector3(x, y, z).applyMatrix4(m.group.matrixWorld));
    }
    const cam = this.camera, dir = new THREE.Vector3(0, this.pitch ?? 1.02, 1).normalize();
    const target = new THREE.Vector3(0, .1, 0), up = this.top ?? .8, down = this.low ?? .8;
    const wide = .94 - Math.abs(this.shift) * 2; let area;
    cam.clearViewOffset();
    let lo = 3, hi = 90;
    for (let i = 0; i < 26; i++) {
      const d = (lo + hi) / 2;
      cam.position.copy(target).addScaledVector(dir, d); cam.lookAt(target);
      cam.updateMatrixWorld(); cam.updateProjectionMatrix();
      const q = pts.map(p => v.copy(p).project(cam).clone()), xs = q.map(p => p.x), ys = q.map(p => p.y);
      area = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
      if (area[1] - area[0] < wide * 2 && area[3] - area[2] < up + down) hi = d; else lo = d;
    }
    // slide the picture so that it sits in the middle of the free space
    const w = this.el.clientWidth, h = this.el.clientHeight;
    const dx = this.shift * 2 - (area[0] + area[1]) / 2, dy = (up - down) / 2 - (area[2] + area[3]) / 2;
    cam.setViewOffset(w, h, -dx * w / 2, dy * h / 2, w, h);
    this.controls.target.copy(target); this.controls.update();
    const r = Math.max(6, ...pts.map(p => p.length())) + 1, s = this.sun.shadow.camera;
    Object.assign(s, { left: -r, right: r, top: r, bottom: -r, near: 1, far: 70 }); s.updateProjectionMatrix();
  }
  /** Move the sun: 8 is morning, 14 is afternoon. */
  setTime(hour) {
    this.hour = hour;
    const t = Math.max(0, Math.min(1, (hour - 8) / 6)), a = -1.05 + t * 1.5;
    this.sun.position.set(Math.sin(a) * 18, 12 + 10 * Math.sin(t * Math.PI), 11);
    const morning = Math.max(0, 1 - t * 3), late = Math.max(0, t * 2.4 - 1.4);
    const mix = (base, m, l) => new THREE.Color(base).lerp(new THREE.Color(m), morning).lerp(new THREE.Color(l), late * .7);
    this.sun.color.copy(mix('#fff6e6', '#ffb46b', '#ffd28f'));
    this.sun.intensity = 1.75 - morning * .2;
    const css = c => '#' + c.getHexString();
    this.el.style.background = `linear-gradient(${css(mix('#63b8ee', '#7fa9dd', '#5aa6df'))}, ${css(mix('#c9ebfa', '#ffd2ad', '#ffe6bd'))})`;
    for (const m of this.models) m.setClock?.(hour);
  }

  // ---- mouse
  listen() {
    const dom = this.renderer.domElement; let down = null;
    const hit = e => {
      const r = dom.getBoundingClientRect();
      this.ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), this.camera);
      for (const h of this.ray.intersectObjects(this.models.map(m => m.group), true)) {
        let o = h.object;
        while (o && !o.userData.cell && !o.userData.info) o = o.parent;
        if (o) return o.userData;
      }
      return null;
    };
    dom.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
    dom.addEventListener('pointerup', e => {
      if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 6 && this.pick) {
        const h = hit(e); if (h?.cell) this.pick(h.cell, h.model);
      }
      down = null;
    });
    dom.addEventListener('pointermove', e => {
      if (!this.pick && !this.onhover) { dom.style.cursor = 'grab'; return; }
      const h = hit(e);
      dom.style.cursor = this.pick && h?.cell ? 'pointer' : 'grab';
      for (const m of this.models) m.point?.(this.pick && h?.model === m ? h.cell : null);
      this.onhover?.(h, e);
    });
    dom.addEventListener('pointerleave', () => { for (const m of this.models) m.point?.(null); this.onhover?.(null); });
  }
  /** Where a point of a model is on the screen, in pixels. */
  screen(model, cell, y = 1.5) {
    const v = cell.isVector3 ? cell.clone() : model.at(cell, y);
    v.applyMatrix4(model.group.matrixWorld).project(this.camera);
    return [(v.x + 1) / 2 * this.el.clientWidth, (1 - v.y) / 2 * this.el.clientHeight];
  }
}

// ---------------------------------------------------------------- office
export class OfficeModel {
  constructor(stage, { n = 6, rooms = null, accent = C.blue } = {}) {
    Object.assign(this, { stage, n, rooms, accent });
    this.group = new THREE.Group(); this.tiles = new Map();
    this.dirt = new Map(); this.walls = new Map(); this.points = {}; this.marks = []; this.cones = new Map();
    this.items = new THREE.Group(); this.group.add(this.items);
    const s = n / 2;
    this.group.add(box(n + .5, .34, n + .5, '#f4f6f7', 0, -.24, 0, .08));
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      const color = this.floor([r, c]);
      const t = mesh(new RoundedBoxGeometry(.965, .1, .965, 2, .025), mat(color, .7, {}), ...this.at([r, c], -.05).toArray());
      t.castShadow = false; t.userData = { cell: [r, c], model: this };
      this.group.add(t); this.tiles.set(r + ',' + c, t);
    }
    this.shell(s);
    if (rooms) this.names(s);
    this.ring = new THREE.Mesh(new THREE.RingGeometry(.4, .47, 4, 1, Math.PI / 4), new THREE.MeshBasicMaterial({ color: C.ink }));
    this.ring.rotation.x = -Math.PI / 2; this.ring.visible = false; this.group.add(this.ring);
  }
  at(cell, y = 0) { return new THREE.Vector3(cell[1] - (this.n - 1) / 2, y, cell[0] - (this.n - 1) / 2); }
  room(cell) { return Math.floor(cell[0] / 2) * 2 + Math.floor(cell[1] / 3); }
  floor(cell) { return this.rooms ? FLOORS[this.room(cell)] : (cell[0] + cell[1]) % 2 ? '#e3eefb' : '#f8fbff'; }

  /** Outer walls with windows, a clock and pictures. */
  shell(s) {
    const color = this.accent, h = this.n > 3 ? 1.35 : .8; this.tall = h;
    const back = new THREE.Group(), left = new THREE.Group();
    for (const [g, long] of [[back, 2 * s + .5], [left, 2 * s + .22]]) {
      g.add(box(long, h, .16, color, 0, h / 2 - .06, 0, .04), box(long + .06, .08, .24, '#fff', 0, h - .06, 0, .03),
        box(long, .12, .2, '#fff', 0, .02, .01, .03));
    }
    if (this.n > 3) {
      for (const [g, xs] of [[back, [-1.95, 1.95]], [left, [-1.6, 1.6]]]) for (const x of xs) {
        g.add(box(1.5, .74, .1, '#fff', x, .72, .06, .03));
        for (const d of [-.36, .36]) {
          const glass = mesh(new THREE.PlaneGeometry(.64, .6), mat('#a9dcf8', .15, { emissive: '#8fd0f5', emissiveIntensity: .45 }), x + d, .72, .115);
          glass.castShadow = false; g.add(glass);
        }
      }
      const face = tube(.3, .3, .06, '#fff', 0, .75, .1, 40), rim = tube(.35, .35, .05, C.ink, 0, .75, .085, 40);
      face.rotation.x = rim.rotation.x = Math.PI / 2;
      this.hands = [.16, .24].map((len, i) => {
        const pivot = new THREE.Group(), hand = box(i ? .025 : .04, len, .015, C.ink, 0, len / 2, 0, .005);
        pivot.position.set(0, .75, .145); pivot.add(hand); return pivot;
      });
      back.add(rim, face, ...this.hands);
    }
    back.position.set(-.1, 0, -s - .13); left.position.set(-s - .13, 0, .0); left.rotation.y = Math.PI / 2;
    this.group.add(back, left);
    this.setClock(this.stage.hour);
  }
  setClock(hour) {
    if (!this.hands) return;
    this.hands[0].rotation.z = -hour / 12 * Math.PI * 2;
    this.hands[1].rotation.z = -(hour % 1) * Math.PI * 2;
  }
  names(s) {
    this.rooms.forEach((name, i) => {
      const r = Math.floor(i / 2) * 2, c = i % 2 * 3, t = floorText(name, .27);
      t.position.set(c - s + t.width / 2 + .1, .012, r - s + 1.86);
      t.userData.keep = true;
      this.group.add(t);
    });
    const line = (w, d, x, z) => { const m = box(w, .02, d, '#ffffff', x, .004, z, .005); m.castShadow = false; this.group.add(m); };
    line(.05, 2 * s, 0, 0); line(2 * s, .05, 0, -1); line(2 * s, .05, 0, 1);
  }

  // ---- things on the floor
  load(data) {
    this.items.clear(); this.walls.clear(); this.dirt.clear(); this.points = {}; this.cones.clear(); this.unmark();
    this.data = data;
    for (const w of data.walls ?? []) this.addWall(w);
    for (const d of data.dirt ?? []) this.addDirt(d, false);
    for (const [name, cell] of Object.entries(data.points ?? {})) this.addPoint(name, cell);
    if (data.start) this.addStart(data.start);
    return this;
  }
  addWall(cell) {
    const g = new THREE.Group(), side = this.room(cell);
    g.position.copy(this.at(cell));
    g.add(box(1, .44, 1, '#fbfcfd', 0, .22, 0, .03), box(1.005, .07, 1.005, '#2f5673', 0, .46, 0, .03));
    if (this.rooms) this.decorate(g, side, rand(cell[0] * 31 + cell[1] * 7 + 5));
    g.userData = { cell, model: this };
    this.items.add(g); this.walls.set(key(cell), g);
  }
  /** Small things on top of the walls, different in every room. */
  decorate(g, room, rnd) {
    const y = .495, turn = new THREE.Group(); turn.position.y = y; g.add(turn);
    const add = (...m) => turn.add(...m);
    if (room === 0) {
      add(tube(.17, .13, .24, '#fff', 0, .12, 0));
      for (let i = 0; i < 9; i++) {
        const leaf = ball(.1, i % 2 ? '#2f9e5c' : '#47b970', 0, 0, 0), a = i * 2.4, d = .06 + rnd() * .13;
        leaf.scale.set(.8, 1.7, .8); leaf.position.set(Math.cos(a) * d, .34 + rnd() * .16, Math.sin(a) * d);
        leaf.rotation.set(Math.sin(a) * .6, 0, -Math.cos(a) * .6); add(leaf);
      }
    } else if (room === 1) {
      add(box(.76, .46, .05, C.ink, 0, .33, 0), box(.7, .4, .02, '#fff', 0, .33, .025), box(.3, .05, .2, C.ink, 0, .03, 0));
      [.14, .26, .2].forEach((h, i) => add(box(.09, h, .01, [C.orange, C.blue, C.yellow][i], -.17 + i * .17, .17 + h / 2, .04, .004)));
    } else if (room === 2) {
      add(box(.6, .38, .05, C.ink, .05, .32, -.1), box(.54, .32, .02, '#8fd0f5', .05, .32, -.07), box(.07, .14, .05, C.ink, .05, .07, -.1),
        box(.5, .03, .16, '#dfe6ea', .05, .02, .18), box(.12, .05, .2, C.red, -.35, .03, .1), box(.11, .05, .19, C.yellow, -.35, .08, .1));
    } else if (room === 3) {
      add(box(.36, .44, .34, '#d8433f', -.14, .22, 0, .05), box(.24, .14, .02, C.ink, -.14, .3, .175), box(.3, .04, .16, '#c9d3d9', -.14, .03, .22),
        tube(.07, .055, .13, '#fff', .24, .07, .12), tube(.07, .055, .13, C.yellow, .32, .07, -.1));
    } else if (room === 4) {
      [['#fff', .05], ['#7fd1c8', .14], ['#fff', .23]].forEach(([c, h]) => add(box(.4, .085, .28, c, -.14, h, 0, .035)));
      add(tube(.07, .07, .22, '#38b99a', .25, .11, 0), tube(.02, .02, .08, '#fff', .25, .26, 0), box(.1, .025, .04, '#fff', .28, .3, 0));
    } else {
      add(box(.4, .3, .36, '#d9a066', -.16, .15, 0, .015), box(.08, .305, .365, '#f1d3a8', -.16, .15, 0, .005),
        box(.28, .22, .28, '#c98d52', .22, .11, .08, .015), box(.25, .2, .25, '#d9a066', -.12, .4, 0, .015));
    }
    turn.rotation.y = (rnd() - .5) * .3 + .25;
  }
  addDirt(cell, animate = true) {
    if (this.dirt.has(key(cell))) return;
    const g = new THREE.Group(), rnd = rand(cell[0] * 53 + cell[1] * 17 + 11); g.position.copy(this.at(cell));
    const stain = (r, x, z, color) => {
      const shape = new THREE.Shape(), k = 13, pts = [];
      for (let i = 0; i < k; i++) { const a = i / k * 6.283, d = r * (.75 + rnd() * .6); pts.push(new THREE.Vector2(Math.cos(a) * d, Math.sin(a) * d)); }
      shape.setFromPoints(new THREE.SplineCurve([...pts, pts[0]]).getPoints(40));
      const m = new THREE.Mesh(new THREE.ShapeGeometry(shape), mat(color, .35, { polygonOffset: true, polygonOffsetFactor: -2 }));
      m.rotation.x = -Math.PI / 2; m.position.set(x, .008 + rnd() * .006, z); m.receiveShadow = true; g.add(m);
    };
    stain(.25, -.04, .02, C.dirt); stain(.09, .31, -.27, C.dirt); stain(.07, -.33, .3, C.dirt); stain(.06, .27, .33, C.dirt); stain(.05, -.3, -.33, C.dirt);
    for (let i = 0; i < 3; i++) {
      const paper = mesh(new THREE.IcosahedronGeometry(.075 + rnd() * .035, 0), mat(['#ffffff', '#f3e3c3', '#cfd8dc'][i], .9, { flatShading: true }),
        (rnd() - .5) * .6, .07, (rnd() - .5) * .6);
      paper.rotation.set(rnd() * 3, rnd() * 3, 0); g.add(paper);
    }
    g.traverse(o => { o.userData = { cell, model: this }; });
    this.items.add(g); this.dirt.set(key(cell), g);
    if (animate) this.stage.fx(.35, t => g.scale.setScalar(Math.max(.01, t)), pop);
  }
  removeDirt(cell) {
    const g = this.dirt.get(key(cell)); if (!g) return;
    this.dirt.delete(key(cell)); this.sparkle(cell);
    this.stage.fx(.25, t => { g.scale.setScalar(Math.max(.01, 1 - t)); if (t === 1) this.items.remove(g); });
  }
  setDirt(cells) {
    const want = new Set(cells.map(key));
    for (const k of [...this.dirt.keys()]) if (!want.has(k)) { this.items.remove(this.dirt.get(k)); this.dirt.delete(k); }
    for (const c of cells) this.addDirt(c, false);
  }
  sparkle(cell, color = C.yellow, count = 9) {
    if (this.stage.skip) return;
    const p = this.at(cell, .25);
    for (let i = 0; i < count; i++) {
      const s = new THREE.Mesh(new THREE.OctahedronGeometry(.06), new THREE.MeshBasicMaterial({ color: i % 2 ? color : '#fff' }));
      const a = i / count * 6.28; this.group.add(s);
      this.stage.fx(.6, t => {
        s.position.set(p.x + Math.cos(a) * t * .65, p.y + Math.sin(t * 3.1) * .55, p.z + Math.sin(a) * t * .65);
        s.scale.setScalar(Math.max(.01, 1 - t)); if (t === 1) this.group.remove(s);
      });
    }
  }
  addPoint(name, cell) {
    const g = new THREE.Group(); g.position.copy(this.at(cell));
    const mark = pin(name, '#0b6e55'); mark.position.y = 1.55; g.pin = mark;
    g.add(tube(.42, .42, .035, C.mint, 0, .02, 0, 40), tube(.33, .33, .04, '#e9fbf6', 0, .022, 0, 40), mark);
    // letter box
    g.add(box(.07, .34, .07, C.ink, .36, .17, -.36, .01), box(.26, .22, .22, '#0b6e55', .34, .42, -.34, .06), box(.15, .025, .01, '#fff', .34, .46, -.225, .004));
    g.files = 0; g.cell = cell;
    g.traverse(o => { o.userData = { cell, model: this }; });
    this.items.add(g); this.points[name] = g;
  }
  /** Leave a file at a delivery point. */
  drop(name, color = C.yellow) {
    const g = this.points[name], f = box(.3, .035, .22, color, -.28, .06 + g.files * .045, .3, .01); g.files++;
    f.rotation.y = g.files * .4; g.add(f);
    const y = f.position.y; this.stage.fx(.35, t => { f.position.y = y + (1 - t) * .8; });
    this.sparkle(g.cell, C.mint);
  }
  addStart(cell) {
    const g = new THREE.Group(); g.position.copy(this.at(cell));
    const t = floorText('Start', .22, '#fff', 1); t.position.y = .05;
    g.add(box(.8, .035, .8, C.ink, 0, .015, 0, .015), t);
    g.traverse(o => { o.userData = { cell, model: this }; });
    this.items.add(g);
  }
  addCone(cell) {
    const g = new THREE.Group(); g.position.copy(this.at(cell));
    for (const [x, z] of [[-.2, .1], [.22, -.12]]) {
      g.add(box(.36, .04, .36, C.ink, x, .02, z, .01), tube(.035, .14, .46, C.orange, x, .26, z), tube(.075, .1, .1, '#fff', x, .27, z));
    }
    g.traverse(o => { o.userData = { cell, model: this }; });
    this.items.add(g); this.cones.set(key(cell), g);
    this.stage.fx(.4, t => { g.position.y = (1 - t) * 2; g.scale.setScalar(.4 + .6 * t); }, pop);
  }
  removeCone(cell) { const g = this.cones.get(key(cell)); this.items.remove(g); this.cones.delete(key(cell)); }

  // ---- marks for searches and memory
  paint(cell, color, hop = 0) {
    const t = this.tiles.get(key(cell)); if (!t) return;
    const from = t.material.color.clone(), to = new THREE.Color(color ?? this.floor(cell));
    if (from.equals(to)) return;
    const y = -.05;
    this.stage.fx(.28, k => { t.material.color.copy(from).lerp(to, k); if (hop) t.position.y = y + Math.sin(k * Math.PI) * hop; });
  }
  number(cell, text, color = C.ink) {
    const t = floorText(String(text), .26, color, .9); t.position.copy(this.at(cell, .03)).add(new THREE.Vector3(.3, 0, .31));
    this.group.add(t); this.marks.push(t);
  }
  /** Dots along a route. */
  route(path, color) {
    const dots = [];
    for (let i = 0; i < path.length - 1; i++) for (const k of [0, .5]) {
      const a = this.at(path[i], .06), b = this.at(path[i + 1], .06), m = tube(.085, .085, .03, color, 0, 0, 0, 20);
      m.position.copy(a.lerp(b, k)); m.castShadow = false; this.group.add(m); this.marks.push(m); dots.push(m);
    }
    return dots;
  }
  unmark(tiles = true) {
    for (const m of this.marks) this.group.remove(m);
    this.marks = [];
    if (tiles) for (const [k, t] of this.tiles) { t.material.color.set(this.floor(k.split(',').map(Number))); t.position.y = -.05; }
  }
  tag(cell, text, color, y = 1.1, size = .55) {
    const p = pin(text, color, size); p.position.copy(this.at(cell, y)); this.group.add(p); this.marks.push(p); return p;
  }
  /** A see-through copy of the robot on a square it could move to. */
  ghost(cell) {
    const g = this.robot.group.clone(true), from = this.robot.group.position.clone(), to = this.at(cell);
    g.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); Object.assign(o.material, { transparent: true, opacity: .3, depthWrite: false }); o.castShadow = o.receiveShadow = false; } });
    g.position.copy(from); this.group.add(g); this.marks.push(g);
    this.stage.fx(.45, t => g.position.lerpVectors(from, to, t));
  }
  point(cell) { this.ring.visible = !!cell; if (cell) this.ring.position.copy(this.at(cell, this.walls.has(key(cell)) ? .51 : .03)); }
  /** Little people standing in a room. */
  people(room, count) {
    this.crowd && this.group.remove(this.crowd);
    this.crowd = new THREE.Group(); this.group.add(this.crowd);
    const free = [...this.tiles.keys()].map(k => k.split(',').map(Number)).filter(c => this.room(c) === room && !this.walls.has(key(c)));
    const rnd = rand(room * 97 + 3), skins = ['#f2c9a5', '#c98f62', '#8d5b3a', '#e8b48a'], tops = [C.blue, C.orange, C.yellow, C.mint, '#8a6be0', C.red];
    for (let i = 0; i < count; i++) {
      const cell = free[i % free.length], p = new THREE.Group(), a = rnd() * 6.28, d = .1 + rnd() * .27;
      p.position.copy(this.at(cell)).add(new THREE.Vector3(Math.cos(a) * d, 0, Math.sin(a) * d));
      const body = mesh(new THREE.CapsuleGeometry(.085, .17, 6, 14), tops[i % 6], 0, .18, 0); body.scale.set(1, 1, .8);
      p.add(body, ball(.085, skins[i % 4], 0, .42, 0)); p.phase = rnd() * 6; this.crowd.add(p);
    }
  }
  idle(time) {
    for (const g of Object.values(this.points)) g.pin.position.y = 1.55 + Math.sin(time * 2 + g.cell[1]) * .05;
    this.crowd?.children.forEach(p => { p.position.y = Math.abs(Math.sin(time * 2.4 + p.phase)) * .025; });
    this.robot?.idle(time); this.monster?.idle(time);
  }
}

// ---------------------------------------------------------------- robot
export class Robot {
  constructor(model, cell) {
    this.model = model; this.stage = model.stage; model.robot = this;
    const g = this.group = new THREE.Group(), body = this.body = new THREE.Group(), color = model.accent;
    const white = mat('#ffffff', .28), dark = mat('#14202b', .2);
    this.brush = tube(.35, .39, .08, mat(C.yellow, .8), 0, .07, 0, 9); g.add(this.brush);
    body.add(box(.6, .34, .54, white, 0, .3, 0, .13), box(.62, .1, .56, color, 0, .27, 0, .05));
    this.head = new THREE.Group(); this.head.position.y = .67;
    this.head.add(box(.56, .4, .46, white, 0, 0, 0, .16), box(.46, .27, .06, dark, 0, 0, .215, .028));
    const glow = new THREE.MeshBasicMaterial({ color: '#7df3ff' });
    this.eyes = [-.1, .1].map(x => { const e = new THREE.Mesh(new THREE.CapsuleGeometry(.032, .05, 4, 12), glow); e.position.set(x, .025, .25); this.head.add(e); return e; });
    const smile = new THREE.Mesh(new THREE.TorusGeometry(.055, .011, 8, 20, 2.4), glow); smile.position.set(0, -.045, .25); smile.rotation.z = Math.PI + .37; this.head.add(smile);
    for (const x of [-.29, .29]) { const ear = tube(.08, .08, .06, color, x, 0, 0); ear.rotation.z = Math.PI / 2; this.head.add(ear); }
    this.head.add(tube(.014, .014, .16, '#90a0aa', 0, .27, 0), ball(.045, color, 0, .37, 0));
    body.add(this.head);
    this.file = new THREE.Group();
    this.file.add(box(.34, .04, .26, C.yellow, 0, 0, 0, .01), box(.28, .03, .2, '#fff', 0, .03, 0, .01));
    this.file.position.set(0, .42, .4); this.file.rotation.x = .3; this.file.visible = false; body.add(this.file);
    g.add(body); g.rotation.y = .5;
    model.group.add(g); this.place(cell);
  }
  place(cell) { this.cell = cell; this.group.position.copy(this.model.at(cell)); }
  carry(on, color) { this.file.visible = on; if (on && color) this.file.children[0].material = mat(color); }
  async move(cell, sec = .32) {
    const from = this.group.position.clone(), to = this.model.at(cell), a = this.group.rotation.y;
    let turn = Math.atan2(to.x - from.x, to.z - from.z) - a; turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    this.cell = cell;
    await this.stage.tween(sec, t => {
      this.group.position.lerpVectors(from, to, t);
      this.group.rotation.y = a + turn * Math.min(1, t * 1.8);
      this.body.rotation.x = Math.sin(t * Math.PI) * .13; this.body.position.y = Math.sin(t * Math.PI) * .04;
    });
  }
  async clean(cell, sec = .5) {
    const a = this.group.rotation.y;
    if (sec > .15) this.model.stage.sound?.('clean');
    this.model.removeDirt(cell);
    await this.stage.tween(sec, t => { this.brush.rotation.y = t * 14; this.body.position.y = Math.sin(t * Math.PI) * .12; this.group.rotation.y = a + t * Math.PI * 2; });
    this.group.rotation.y = a;
  }
  cheer() { this.stage.fx(.7, t => { this.body.position.y = Math.abs(Math.sin(t * Math.PI * 2)) * .3; }, t => t); }
  idle(time) {
    const blink = time % 3.4 < .12 ? .1 : 1;
    for (const e of this.eyes) e.scale.y = blink;
    this.head.position.y = .67 + Math.sin(time * 2.6) * .012; this.head.rotation.z = Math.sin(time * 1.1) * .03;
  }
}

// ---------------------------------------------------------------- mess maker
export class Monster {
  constructor(model) {
    this.model = model; this.stage = model.stage; model.monster = this;
    const g = this.group = new THREE.Group(), fur = mat('#7b4bd1', .8), dark = mat('#4d2a93', .8);
    const body = ball(.42, fur, 0, .5, 0); body.scale.set(1, 1.05, .92); g.add(body);
    for (const x of [-1, 1]) {
      const horn = mesh(new THREE.ConeGeometry(.08, .24, 12), '#ffe3b0', x * .22, .98, 0); horn.rotation.z = -x * .4;
      const brow = box(.19, .05, .05, dark, x * .15, .75, .37, .02); brow.rotation.z = x * .4;
      g.add(horn, brow, ball(.11, '#ffffff', x * .15, .6, .33), ball(.05, C.ink, x * .14, .59, .425), ball(.1, dark, x * .2, .08, .06), ball(.1, fur, x * .44, .45, .12));
    }
    const mouth = new THREE.Mesh(new THREE.TorusGeometry(.12, .025, 8, 20, Math.PI), mat(C.ink)); mouth.position.set(0, .42, .385); mouth.rotation.z = Math.PI; g.add(mouth);
    const sack = ball(.2, C.dirt, .5, .3, -.1); g.add(sack);
    g.position.set(model.n / 2 + 1.0, -.25, .3); g.rotation.y = -.7; model.group.add(g);
  }
  async throw(cell) {
    const mud = mesh(new THREE.IcosahedronGeometry(.13, 1), C.dirt), from = this.group.position.clone().add(new THREE.Vector3(0, 1, 0)), to = this.model.at(cell, .05);
    this.model.group.add(mud); this.stage.sound?.('throw');
    await this.stage.tween(.5, t => {
      mud.position.lerpVectors(from, to, t); mud.position.y += Math.sin(t * Math.PI) * 1.3; mud.rotation.x = t * 9;
      this.group.rotation.x = Math.sin(t * Math.PI) * .25;
    }, t => t);
    this.model.group.remove(mud); this.model.addDirt(cell);
  }
  cheer() { this.stage.fx(1.2, t => { this.group.rotation.y = -.7 + Math.sin(t * Math.PI) * 6.28; }); }
  idle(time) { this.group.position.y = -.18 + Math.abs(Math.sin(time * 2.2)) * .1; this.group.rotation.z = Math.sin(time * 1.7) * .05; }
}

// ---------------------------------------------------------------- random forest
/** Every tree shows the vote of one Decision Tree: tall and green is clean, small and brown is dirty. */
export class ForestModel {
  constructor(stage, count = 100) {
    Object.assign(this, { stage, count, n: 9.6, tall: 1.3, group: new THREE.Group() });
    this.group.add(box(9.9, .34, 9.9, '#f4f6f7', 0, -.24, 0, .08), box(9.5, .1, 9.5, '#bfe6cf', 0, -.05, 0, .04));
    const make = (geo, color) => {
      const m = new THREE.InstancedMesh(geo, mat(color, .8, {}), count);
      m.castShadow = m.receiveShadow = true; m.frustumCulled = false; this.group.add(m); return m;
    };
    this.trunk = make(new THREE.CylinderGeometry(.07, .1, .36, 10), '#6d4c33');
    this.leaves = [make(new THREE.ConeGeometry(.41, .74, 10), '#fff'), make(new THREE.ConeGeometry(.3, .62, 10), '#fff')];
    const rnd = rand(11);
    this.spots = Array.from({ length: count }, (_, i) => ({ x: (i % 10 - 4.5) * .93 + (rnd() - .5) * .16, z: (Math.floor(i / 10) - 4.5) * .93 + (rnd() - .5) * .16, size: .88 + rnd() * .24, spin: rnd() * 6 }));
    this.now = Array(count).fill(0); this.goal = [...this.now]; this.draw();
  }
  draw() {
    const o = new THREE.Object3D(), color = new THREE.Color(), green = new THREE.Color('#2fa587'), brown = new THREE.Color('#a5622b');
    const put = (m, i, y, wide, high) => { const s = this.spots[i]; o.position.set(s.x, y, s.z); o.rotation.y = s.spin; o.scale.set(wide * s.size, high * s.size, wide * s.size); o.updateMatrix(); m.setMatrixAt(i, o.matrix); };
    for (let i = 0; i < this.count; i++) {
      const v = this.now[i];
      put(this.trunk, i, .16, 1, 1); put(this.leaves[0], i, .64 - .13 * v, 1 - .12 * v, 1 - .34 * v); put(this.leaves[1], i, 1.04 - .32 * v, 1 - .16 * v, 1 - .34 * v);
      color.copy(green).lerp(brown, v); for (const m of this.leaves) m.setColorAt(i, color);
    }
    for (const m of [this.trunk, ...this.leaves]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
  }
  vote(trees) { this.goal = trees.map(Number); }
  /** Every tree slowly changes to its newest vote. */
  idle(time) {
    const step = Math.min(.05, time - (this.last ?? time)) * 3.2; this.last = time; let moved = false;
    this.goal.forEach((g, i) => { const d = g - this.now[i]; if (d) { this.now[i] = Math.abs(d) <= step ? g : this.now[i] + Math.sign(d) * step; moved = true; } });
    if (moved) this.draw();
  }
}

// ---------------------------------------------------------------- confusion matrix
/** Every test room is a cube that falls into one of the four boxes. */
export class MatrixModel {
  constructor(stage, accent) {
    this.stage = stage; this.n = 7.4; this.tall = 1.2; this.group = new THREE.Group(); this.count = {}; this.pins = {};
    this.group.add(box(8, .3, 8, '#f4f6f7', .1, -.24, .1, .08), box(8, .5, .16, accent, .1, .1, -3.95, .04), box(.16, .5, 8, accent, -3.95, .1, .1, .04));
    this.spots = { TP: [-1.75, -1.75], FN: [1.95, -1.75], FP: [-1.75, 1.95], TN: [1.95, 1.95] };
    for (const [name, [x, z]] of Object.entries(this.spots)) {
      const good = name[0] === 'T', pad = box(3.45, .12, 3.45, good ? '#cfeedd' : '#ff9d90', x, -.05, z, .05); pad.castShadow = false;
      const t = floorText({ TP: 'Dirty, said dirty', FN: 'Dirty, said clean', FP: 'Clean, said dirty', TN: 'Clean, said clean' }[name], .36, C.ink, .85);
      t.position.set(x - 1.6 + t.width / 2, .03, z + 1.45); this.group.add(pad, t); this.count[name] = 0;
    }
  }
  async drop(kind, info, sec = .35) {
    const i = this.count[kind]++, [x, z] = this.spots[kind], c = i % 6, r = Math.floor(i / 6) % 4, dirty = info.dirty === 'yes';
    const cube = box(.42, .42, .42, dirty ? C.dirt : '#5ed0b6', x - 1.35 + c * .54, 0, z - 1.35 + r * .62, .07);
    cube.userData = { info, kind }; this.group.add(cube);
    await this.stage.tween(sec, t => { cube.position.y = .23 + (1 - t) * 4; }, t => t * t);
  }
  label(kind, text, good) {
    const p = pin(text, good ? '#0b6e55' : '#c22f35', 1.1); const [x, z] = this.spots[kind];
    p.position.set(x + .9, 1.05, z + .3); this.group.add(p);
    this.stage.fx(.4, t => p.scale.setScalar(Math.max(.01, 1.1 * t)), pop);
  }
}
