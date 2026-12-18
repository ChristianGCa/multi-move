import * as THREE from 'three';
import type { Rig, Vec3 } from '../../avatar/rig';
import { characters } from '../../avatar3d/characters';
import type { CharacterId } from '../../avatar3d/names';
import { Puppet } from '../../avatar3d/puppet';
import { STUN, type ObstacleKind, type Run } from './course';
import { HAZE, Scenery, backpackGeometry, boardGeometry, curved, obstacleGeometry, solid, starGeometry } from './scenery';

/** Altura máxima (pixels) do desenho 3D: nítido sem pesar em telas grandes. */
const MAX_HEIGHT = 810;
/** Largura dos ombros do personagem (m). */
const U = 0.6;
const DECK = 0.22;
const MAX_STARS = 160;
const MAX_BITS = 160;

/** O que desenhar para cada jogador. */
export interface RunnerView {
  run: Run;
  character: CharacterId;
  color: number;
}

interface Bit {
  x: number;
  y: number;
  /** Distância na pista. */
  at: number;
  vx: number;
  vy: number;
  vz: number;
  born: number;
  life: number;
  size: number;
  color: THREE.Color;
}

interface Rider {
  key: string;
  root: THREE.Group;
  /** Gira no tombo, sem mexer na posição. */
  spin: THREE.Group;
  puppet: Puppet;
  board: THREE.Mesh;
  pack: THREE.Mesh;
  lean: number;
  camX: number;
  camY: number;
  bits: Bit[];
}

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const smooth = (t: number) => t * t * (3 - 2 * t);

/**
 * Desenha a corrida numa tela WebGL própria, com a câmera atrás do skatista.
 * Em 2 jogadores, a mesma cena é desenhada duas vezes, metade para cada um.
 */
export class World {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(60, 1, 0.1, 900);
  private readonly scenery = new Scenery();
  private readonly riders = new Map<number, Rider>();
  private readonly pools = new Map<ObstacleKind, THREE.Mesh[]>();
  private readonly geos = new Map<ObstacleKind, THREE.BufferGeometry>();
  private readonly packGeo = backpackGeometry();
  private readonly stars: THREE.InstancedMesh;
  private readonly bits: THREE.InstancedMesh;
  private readonly shadow: THREE.Mesh;
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly v = new THREE.Vector3();
  private readonly s = new THREE.Vector3();
  private readonly up = new THREE.Vector3(0, 1, 0);

  /** Lança erro se o WebGL não estiver disponível. */
  constructor() {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(1);
    this.renderer.autoClear = false;
    this.scene.background = null;
    this.scene.fog = new THREE.Fog(HAZE, 55, 175);
    this.scene.add(new THREE.HemisphereLight(0xfff0e0, 0xb08fc0, 2));
    // Sol à frente, à esquerda; e uma luz de trás da câmera, para ver bem o personagem e os obstáculos.
    const sun = new THREE.DirectionalLight(0xffd9a0, 1.1);
    sun.position.set(-4, 4, -6);
    const fill = new THREE.DirectionalLight(0xfff4ea, 1.5);
    fill.position.set(-2, 5, 8);
    this.scene.add(sun, fill, this.scenery.root);

    const gold = curved(new THREE.MeshLambertMaterial({ color: 0xffd23f, emissive: 0xc77a00, emissiveIntensity: 0.55 }));
    this.stars = new THREE.InstancedMesh(starGeometry(), gold, MAX_STARS);
    this.bits = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), curved(new THREE.MeshBasicMaterial()), MAX_BITS);
    this.bits.setColorAt(0, new THREE.Color(1, 1, 1));
    this.shadow = new THREE.Mesh(
      new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x2b1f3d, transparent: true, opacity: 0.45, depthWrite: false }),
    );
    for (const o of [this.stars, this.bits]) {
      o.frustumCulled = false;
      this.scene.add(o);
    }
    this.scene.add(this.shadow);
    for (const kind of Object.keys(obstacleGeometry) as ObstacleKind[]) {
      this.geos.set(kind, obstacleGeometry[kind]());
      this.pools.set(kind, []);
    }
  }

  get canvas(): HTMLCanvasElement {
    return this.renderer.domElement;
  }

  /** Partida nova: personagens e partículas do zero. */
  reset(): void {
    for (const r of this.riders.values()) {
      r.root.removeFromParent();
      r.board.geometry.dispose();
    }
    this.riders.clear();
  }

  resize(screenW: number, screenH: number): void {
    const r = Math.min(1, MAX_HEIGHT / Math.max(1, screenH));
    const w = Math.max(2, Math.round(screenW * r));
    const h = Math.max(2, Math.round(screenH * r));
    if (this.canvas.width !== w || this.canvas.height !== h) this.renderer.setSize(w, h, false);
  }

  /** Estilhaços coloridos num ponto da pista do jogador. */
  burst(player: number, run: Run, x: number, y: number, color: number, n: number, power: number): void {
    const bits = this.riders.get(player)?.bits;
    if (!bits) return;
    const c = new THREE.Color(color);
    for (let i = 0; i < n && bits.length < MAX_BITS; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random();
      const v = power * (0.6 + Math.random() * 0.8);
      bits.push({
        x,
        y,
        at: run.dist + 0.2,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v + power * 0.6,
        // Acompanha o jogador, para dar tempo de ver.
        vz: run.speed * 0.85 + (Math.random() - 0.5) * v,
        born: run.t,
        life: 0.45 + Math.random() * 0.35,
        size: 0.07 + Math.random() * 0.09,
        color: i % 3 === 0 ? new THREE.Color(0xfff1d6) : c,
      });
    }
  }

  /** Onde fica, na tela (0–1 da metade do jogador), um ponto perto do skatista. Vale para o último desenho dele. */
  private readonly cams: THREE.Matrix4[] = [];
  toView(player: number, x: number, y: number): { x: number; y: number } {
    const m = this.cams[player];
    if (!m) return { x: 0.5, y: 0.5 };
    this.v.set(x, y, 0).applyMatrix4(m);
    return { x: (this.v.x + 1) / 2, y: (1 - this.v.y) / 2 };
  }

  /** `dt` em segundos (0 na pausa). */
  render(views: RunnerView[], dt: number): HTMLCanvasElement {
    const W = this.canvas.width;
    const H = this.canvas.height;
    this.renderer.setScissorTest(true);
    views.forEach((view, i) => {
      const x = Math.round((W * i) / views.length);
      const w = Math.round((W * (i + 1)) / views.length) - x;
      this.renderer.setViewport(x, 0, w, H);
      this.renderer.setScissor(x, 0, w, H);
      this.drawRun(view, i, w / H, dt);
    });
    return this.canvas;
  }

  private drawRun(view: RunnerView, i: number, aspect: number, dt: number): void {
    const { run } = view;
    const rider = this.rider(view, i);
    for (const [k, r] of this.riders) r.root.visible = k === i;

    // Câmera: atrás e acima, seguindo com um pouco de atraso.
    const ease = 1 - Math.exp(-dt * 8);
    rider.camX += (run.x * 0.72 - rider.camX) * ease;
    rider.camY += (run.y * 0.3 - rider.camY) * ease;
    const cam = this.camera;
    cam.aspect = aspect;
    cam.fov = aspect < 1.2 ? 66 : 56;
    cam.position.set(rider.camX, 3.5 + rider.camY, 6.4);
    cam.lookAt(rider.camX * 0.9, 1.35 + rider.camY * 0.8, -5);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    this.cams[i] = new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);

    this.scenery.update(run.dist, run.t, cam);
    this.poseRider(rider, run, dt);
    this.placeObstacles(run);
    this.placeStars(run);
    this.placeBits(rider, run, dt);
    this.renderer.clear();
    this.renderer.render(this.scene, cam);
  }

  // ---------- Objetos da pista ----------

  private placeObstacles(run: Run): void {
    const used = new Map<ObstacleKind, number>();
    for (const o of run.obstacles) {
      const pool = this.pools.get(o.kind)!;
      const n = used.get(o.kind) ?? 0;
      used.set(o.kind, n + 1);
      let mesh = pool[n];
      if (!mesh) {
        pool.push((mesh = new THREE.Mesh(this.geos.get(o.kind)!, solid)));
        mesh.frustumCulled = false;
        this.scene.add(mesh);
      }
      mesh.visible = true;
      mesh.position.set(o.lane * 2.2, 0, run.dist - o.at);
      mesh.rotation.set(0, 0, 0);
      // Já ficou para trás: afunda no chão, para não tapar a câmera.
      const past = mesh.position.z - 1.5;
      if (past > 0) mesh.position.y = -past * 1.3;
      if (o.hitAt !== null) {
        // Atingido: sai voando para a frente e para o lado, girando.
        const t = run.t - o.hitAt;
        const side = o.lane || 1;
        mesh.position.x += side * t * 5;
        mesh.position.y = Math.max(0, 8 * t - 9 * t * t);
        mesh.position.z = run.dist - o.at - t * 14;
        mesh.rotation.set(-t * 7, t * 3, -side * t * 5);
        mesh.visible = t < 1;
      }
    }
    for (const [kind, pool] of this.pools) for (let k = used.get(kind) ?? 0; k < pool.length; k++) pool[k].visible = false;
  }

  private placeStars(run: Run): void {
    let n = 0;
    for (const s of run.stars) {
      if (s.taken || n >= MAX_STARS) continue;
      this.q.setFromAxisAngle(this.up, run.t * 3 + s.at * 0.25);
      this.v.set(s.x, s.y + Math.sin(run.t * 4 + s.at) * 0.07, run.dist - s.at);
      this.stars.setMatrixAt(n++, this.m.compose(this.v, this.q, this.s.setScalar(s.big ? 2 : 1)));
    }
    this.stars.count = n;
    this.stars.instanceMatrix.needsUpdate = true;
  }

  private placeBits(rider: Rider, run: Run, dt: number): void {
    rider.bits = rider.bits.filter((b) => run.t - b.born < b.life);
    this.q.identity();
    rider.bits.forEach((b, n) => {
      b.vy -= 12 * dt;
      b.x += b.vx * dt;
      b.y = Math.max(0.05, b.y + b.vy * dt);
      b.at += b.vz * dt;
      const k = 1 - (run.t - b.born) / b.life;
      this.bits.setMatrixAt(n, this.m.compose(this.v.set(b.x, b.y, run.dist - b.at), this.q, this.s.setScalar(b.size * (0.4 + 0.6 * k))));
      this.bits.setColorAt(n, b.color);
    });
    this.bits.count = rider.bits.length;
    this.bits.instanceMatrix.needsUpdate = true;
    if (this.bits.instanceColor) this.bits.instanceColor.needsUpdate = true;
  }

  // ---------- Skatista ----------

  private rider(view: RunnerView, i: number): Rider {
    const key = `${view.character}|${view.color}`;
    const old = this.riders.get(i);
    if (old?.key === key) return old;
    old?.root.removeFromParent();
    const root = new THREE.Group();
    const spin = new THREE.Group();
    const puppet = new Puppet(characters[view.character].look, view.color);
    // O boneco olha para +z (para a tela); de costas, meia-volta.
    puppet.root.rotation.y = Math.PI;
    const board = new THREE.Mesh(boardGeometry(view.color), solid);
    const pack = new THREE.Mesh(this.packGeo, solid);
    spin.add(puppet.root, board, pack);
    root.add(spin);
    this.scene.add(root);
    const rider: Rider = { key, root, spin, puppet, board, pack, lean: 0, camX: 0, camY: 0, bits: [] };
    this.riders.set(i, rider);
    return rider;
  }

  private poseRider(r: Rider, run: Run, dt: number): void {
    const t = run.t;
    r.lean += (clamp(run.vx / 9, -1, 1) - r.lean) * (1 - Math.exp(-dt * 12));
    const crash = clamp((t - run.crashedAt) / STUN, 0, 1);
    const land = clamp(1 - (t - run.landedAt) / 0.3, 0, 1);
    const p = run.airPhase;

    r.root.position.set(run.x, run.y, 0);
    r.root.rotation.set(0, -r.lean * 0.35, -r.lean * 0.3);
    // Trombada: uma pirueta e um pulinho. Nada de cair no chão.
    const tumble = crash < 0.55 ? smooth(crash / 0.55) : 1;
    r.spin.rotation.y = run.stunned ? tumble * Math.PI * 2 : 0;
    r.spin.position.y = run.stunned ? Math.sin(Math.min(1, crash / 0.55) * Math.PI) * 0.5 : 0;
    // No ar, o bico do skate sobe e depois desce.
    r.spin.rotation.x = run.airborne ? Math.cos(p * Math.PI) * 0.32 : 0;

    const rig = riderRig(run, t, r.lean, land);
    r.puppet.update(rig, t * 1000, t % 3.7 < 0.14);
    // Mochila: no meio das costas, girando com os ombros. (O rig está de frente; aqui, de costas: x e z trocam de sinal.)
    const mid = (i: 'x' | 'y' | 'z') => (rig.shoulders[0][i] + rig.shoulders[1][i]) * 0.36 + (rig.hips[0][i] + rig.hips[1][i]) * 0.14;
    r.pack.position.set(-mid('x'), -mid('y'), mid('z') + 0.2);
    r.pack.rotation.set(-0.15, -rig.yaw, 0);

    this.shadow.position.set(run.x, 0.03, 0);
    const k = 1 - clamp(run.y / 5, 0, 0.6);
    this.shadow.scale.set(0.5 * k, 1, 0.85 * k);
  }
}

/**
 * Pose do skatista, na mesma "linguagem" do modo personagens (rig): y para
 * baixo, z positivo = costas do boneco. Origem no chão, embaixo do skate.
 */
function riderRig(run: Run, t: number, lean: number, land: number): Rig {
  const p = run.airPhase;
  const air = run.airborne;
  // Agachado: um pouco sempre, mais ao aterrissar e encolhendo as pernas no ar.
  const tuck = air ? Math.sin(p * Math.PI) : 0;
  const crouch = 0.22 + Math.sin(t * 5) * 0.02 + land * 0.4 + tuck * 0.3;
  const at = (x: number, y: number, z: number): Vec3 => ({ x: x * U, y: -(y * U + DECK), z: z * U });

  // De tempos em tempos, um impulso com o pé de trás.
  const cycle = t % 3.2;
  const push = !air && !run.stunned && Math.abs(lean) < 0.1 && cycle < 0.7 ? Math.sin((cycle / 0.7) * Math.PI) : 0;

  const hip = 1.02 - crouch * 0.75;
  const chest = hip + 0.82 - crouch * 0.1;
  const fwd = -0.18 - crouch * 0.3; // tronco inclinado para a frente
  const sway = Math.sin(t * 2.6) * 0.06;
  // O boneco está de costas: o lado direito da tela é o x negativo dele.
  const side = -lean;
  const yaw = 0.35;

  const ankles: [Vec3, Vec3] = [at(-0.12, 0.04, -0.5), at(0.12 + push * 0.4, 0.04 - push * 0.3, 0.5 + push * 0.5)];
  const hips: [Vec3, Vec3] = [at(-0.24 + side * 0.1, hip, -0.08), at(0.24 + side * 0.1, hip, 0.1)];
  const knees: [Vec3, Vec3] = [at(-0.3, hip * 0.55 + 0.04, -0.48), at(0.32, hip * 0.55 + 0.02, 0.2)];
  const c = Math.cos(yaw) * 0.5;
  const s = Math.sin(yaw) * 0.5;
  const sx = side * 0.28;
  const shoulders: [Vec3, Vec3] = [at(sx - c, chest, fwd + s), at(sx + c, chest, fwd - s)];
  // Braços abertos para equilibrar; no ar, para cima.
  const raise = air ? 0.75 * Math.sin(Math.min(1, p * 2.2) * (Math.PI / 2)) : 0;
  const arm = (d: -1 | 1, i: 0 | 1): [Vec3, Vec3] => {
    const wave = (d * sway + side * d * 0.35) * 1.2;
    const z = fwd + (i ? -s : s);
    return [at(sx + d * (c + 0.42), chest - 0.16 + raise * 0.5 + wave * 0.5, z + 0.05), at(sx + d * (c + 0.78 - raise * 0.2), chest - 0.2 + raise * 1.2 + wave, z - 0.12)];
  };
  const [le, lh] = arm(-1, 0);
  const [re, rh] = arm(1, 1);
  return {
    unit: U,
    head: at(sx * 1.25, chest + 0.6, fwd - 0.08),
    headR: 0.42 * U,
    tilt: lean * 0.25,
    gaze: { x: side * 0.5, y: 0 },
    yaw,
    shoulders,
    elbows: [le, re],
    hands: [lh, rh],
    hips,
    knees,
    ankles,
    armsUp: air,
  };
}

let shared: Promise<World> | null = null;

/** Um mundo só, reaproveitado entre partidas (os navegadores limitam os contextos WebGL). */
export function loadWorld(): Promise<World> {
  shared ??= Promise.resolve()
    .then(() => new World())
    .catch((err) => {
      shared = null;
      throw err;
    });
  return shared;
}
