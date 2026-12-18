import * as THREE from 'three';
import type { Rig, Vec3 } from '../../avatar/rig';
import { characters } from '../../avatar3d/characters';
import type { CharacterId } from '../../avatar3d/names';
import { Puppet } from '../../avatar3d/puppet';
import { curved, solid, starGeometry } from '../adventure/scenery';
import { SPLIT, STUN, forkEnd, type Cart, type HazardKind } from './course';
import { DARK, Scenery, cartGeometry, crystalGeometry, dividerGeometry, glow, hazardGeometry, ropeGeometry, signGeometry } from './scenery';

/** Altura máxima (pixels) do desenho 3D: nítido sem pesar em telas grandes. */
const MAX_HEIGHT = 810;
/** Largura dos ombros do personagem (m) e altura do fundo do carrinho. */
const U = 0.6;
const FLOOR = 0.42;
const MAX_STARS = 120;
const MAX_CRYSTALS = 60;
const MAX_BITS = 160;

/** O que desenhar para cada jogador. */
export interface CartView {
  cart: Cart;
  character: CharacterId;
  color: number;
}

interface Bit {
  x: number;
  y: number;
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
  /** Inclina e chacoalha, sem mexer na posição. */
  tilt: THREE.Group;
  puppet: Puppet;
  body: THREE.Mesh;
  lean: number;
  duck: number;
  arms: number;
  camX: number;
  camY: number;
  bits: Bit[];
}

interface Sign {
  group: THREE.Group;
  /** Variante com o cristal à esquerda (0) ou à direita (1). */
  sides: [THREE.Group, THREE.Group];
}

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/**
 * Desenha a corrida numa tela WebGL própria, com a câmera atrás do carrinho.
 * Em 2 jogadores, a mesma cena é desenhada duas vezes, metade para cada um.
 */
export class World {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(60, 1, 0.1, 400);
  private readonly scenery = new Scenery();
  private readonly riders = new Map<number, Rider>();
  private readonly pools = new Map<HazardKind, THREE.Mesh[]>();
  private readonly geos = new Map<HazardKind, THREE.BufferGeometry>();
  private readonly dividers: THREE.Mesh[] = [];
  private readonly signs: Sign[] = [];
  private readonly dividerGeo = dividerGeometry();
  private readonly signGeo = ([-1, 1] as const).map(signGeometry);
  private readonly stars: THREE.InstancedMesh;
  private readonly crystals: THREE.InstancedMesh;
  private readonly ropes: THREE.InstancedMesh;
  private readonly bits: THREE.InstancedMesh;
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly v = new THREE.Vector3();
  private readonly s = new THREE.Vector3();
  private readonly up = new THREE.Vector3(0, 1, 0);
  private readonly cams: THREE.Matrix4[] = [];

  /** Lança erro se o WebGL não estiver disponível. */
  constructor() {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(1);
    this.renderer.autoClear = false;
    this.renderer.setClearColor(DARK, 1);
    this.scene.fog = new THREE.Fog(DARK, 28, 95);
    this.scene.add(new THREE.HemisphereLight(0xd8c8ff, 0x3a2a30, 1.8));
    // Luz de trás da câmera (como uma lanterna) e um brilho quente das tochas lá na frente.
    const lamp = new THREE.DirectionalLight(0xffe6c0, 1.7);
    lamp.position.set(-2, 5, 8);
    const torches = new THREE.DirectionalLight(0xff9a50, 0.6);
    torches.position.set(0, 2, -6);
    this.scene.add(lamp, torches, this.scenery.root);

    const gold = curved(new THREE.MeshLambertMaterial({ color: 0xffd23f, emissive: 0xc77a00, emissiveIntensity: 0.7 }));
    this.stars = new THREE.InstancedMesh(starGeometry(), gold, MAX_STARS);
    this.crystals = new THREE.InstancedMesh(crystalGeometry(), glow, MAX_CRYSTALS);
    this.ropes = new THREE.InstancedMesh(ropeGeometry(), solid, MAX_CRYSTALS);
    this.bits = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), curved(new THREE.MeshBasicMaterial()), MAX_BITS);
    this.bits.setColorAt(0, new THREE.Color(1, 1, 1));
    for (const o of [this.stars, this.crystals, this.ropes, this.bits]) {
      o.frustumCulled = false;
      this.scene.add(o);
    }
    for (const kind of Object.keys(hazardGeometry) as HazardKind[]) {
      this.geos.set(kind, hazardGeometry[kind]());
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
      r.body.geometry.dispose();
    }
    this.riders.clear();
  }

  resize(screenW: number, screenH: number): void {
    const r = Math.min(1, MAX_HEIGHT / Math.max(1, screenH));
    const w = Math.max(2, Math.round(screenW * r));
    const h = Math.max(2, Math.round(screenH * r));
    if (this.canvas.width !== w || this.canvas.height !== h) this.renderer.setSize(w, h, false);
  }

  /** Estilhaços coloridos num ponto do trilho do jogador. */
  burst(player: number, cart: Cart, x: number, y: number, color: number, n: number, power: number): void {
    const bits = this.riders.get(player)?.bits;
    if (!bits) return;
    const c = new THREE.Color(color);
    for (let i = 0; i < n && bits.length < MAX_BITS; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random();
      const v = power * (0.6 + Math.random() * 0.8);
      bits.push({
        x,
        y,
        at: cart.dist + 0.2,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v + power * 0.6,
        // Acompanha o jogador, para dar tempo de ver.
        vz: cart.speed * 0.85 + (Math.random() - 0.5) * v,
        born: cart.t,
        life: 0.45 + Math.random() * 0.35,
        size: 0.07 + Math.random() * 0.09,
        color: i % 3 === 0 ? new THREE.Color(0xfff1d6) : c,
      });
    }
  }

  /** Onde fica, na tela (0–1 da metade do jogador), um ponto perto do carrinho. */
  toView(player: number, x: number, y: number): { x: number; y: number } {
    const m = this.cams[player];
    if (!m) return { x: 0.5, y: 0.5 };
    this.v.set(x, y, 0).applyMatrix4(m);
    return { x: (this.v.x + 1) / 2, y: (1 - this.v.y) / 2 };
  }

  /** `dt` em segundos (0 na pausa). */
  render(views: CartView[], dt: number): HTMLCanvasElement {
    const W = this.canvas.width;
    const H = this.canvas.height;
    this.renderer.setScissorTest(true);
    views.forEach((view, i) => {
      const x = Math.round((W * i) / views.length);
      const w = Math.round((W * (i + 1)) / views.length) - x;
      this.renderer.setViewport(x, 0, w, H);
      this.renderer.setScissor(x, 0, w, H);
      this.drawCart(view, i, w / H, dt);
    });
    return this.canvas;
  }

  private drawCart(view: CartView, i: number, aspect: number, dt: number): void {
    const { cart } = view;
    const rider = this.rider(view, i);
    for (const [k, r] of this.riders) r.root.visible = k === i;

    // Câmera: atrás e acima, seguindo com um pouco de atraso.
    const ease = 1 - Math.exp(-dt * 6);
    rider.camX += (cart.x * 0.95 - rider.camX) * ease;
    rider.camY += (cart.y * 0.3 - rider.camY) * ease;
    const cam = this.camera;
    cam.aspect = aspect;
    cam.fov = aspect < 1.2 ? 66 : 58;
    cam.position.set(rider.camX, 3.4 + rider.camY, 6.2);
    cam.lookAt(rider.camX * 0.9, 1.6 + rider.camY * 0.8, -5);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    this.cams[i] = new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);

    this.scenery.update(cart.dist, cart.t, cart.forks);
    this.poseRider(rider, cart, dt);
    this.placeHazards(cart);
    this.placeForks(cart);
    this.placePickups(cart);
    this.placeBits(rider, cart, dt);
    this.renderer.clear();
    this.renderer.render(this.scene, cam);
  }

  // ---------- Objetos do trilho ----------

  private placeHazards(cart: Cart): void {
    const used = new Map<HazardKind, number>();
    for (const o of cart.hazards) {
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
      mesh.position.set(0, 0, cart.dist - o.at);
      mesh.rotation.set(0, 0, 0);
      // Morcegos batendo asas no lugar.
      if (o.kind === 'bats') mesh.position.y = Math.sin(cart.t * 7 + o.at) * 0.08;
      if (o.kind === 'plank') mesh.rotation.z = Math.sin(cart.t * 1.5 + o.at) * 0.04;
      if (o.hitAt !== null) {
        // Atingido: sai voando para cima e para o lado, girando.
        const t = cart.t - o.hitAt;
        mesh.position.x += t * 4;
        mesh.position.y += o.kind === 'rocks' ? Math.max(0, 6 * t - 9 * t * t) : t * 5;
        mesh.position.z = cart.dist - o.at - t * 12;
        mesh.rotation.set(-t * 6, t * 3, -t * 5);
        mesh.visible = t < 1;
      }
    }
    for (const [kind, pool] of this.pools) for (let k = used.get(kind) ?? 0; k < pool.length; k++) pool[k].visible = false;
  }

  /** Rocha entre os túneis e a placa que mostra o túnel rico. */
  private placeForks(cart: Cart): void {
    cart.forks.forEach((f, n) => {
      let rock = this.dividers[n];
      if (!rock) {
        this.dividers.push((rock = new THREE.Mesh(this.dividerGeo, solid)));
        rock.frustumCulled = false;
        this.scene.add(rock);
      }
      let sign = this.signs[n];
      if (!sign) {
        const parts = this.signGeo.map((g) => {
          const side = new THREE.Group();
          side.add(new THREE.Mesh(g.wood, solid), new THREE.Mesh(g.gems, glow));
          side.traverse((o) => (o.frustumCulled = false));
          return side;
        }) as [THREE.Group, THREE.Group];
        const group = new THREE.Group();
        group.add(...parts);
        this.scene.add(group);
        this.signs.push((sign = { group, sides: parts }));
      }
      const start = f.at + SPLIT * 0.75;
      const len = forkEnd(f) - SPLIT * 0.75 - start;
      rock.visible = true;
      rock.position.set(0, 0, cart.dist - (start + len / 2));
      rock.scale.set(1, 1, len);
      sign.group.visible = true;
      sign.group.position.set(0, 1.6, cart.dist - start + 0.6);
      sign.sides[0].visible = f.rich === -1;
      sign.sides[1].visible = f.rich === 1;
    });
    for (let k = cart.forks.length; k < this.dividers.length; k++) this.dividers[k].visible = false;
    for (let k = cart.forks.length; k < this.signs.length; k++) this.signs[k].group.visible = false;
  }

  private placePickups(cart: Cart): void {
    let n = 0;
    for (const s of cart.stars) {
      if (s.taken || n >= MAX_STARS) continue;
      this.q.setFromAxisAngle(this.up, cart.t * 3 + s.at * 0.25);
      this.v.set(s.x, s.y + Math.sin(cart.t * 4 + s.at) * 0.07, cart.dist - s.at);
      this.stars.setMatrixAt(n++, this.m.compose(this.v, this.q, this.s.setScalar(s.big ? 2 : 1)));
    }
    this.stars.count = n;
    this.stars.instanceMatrix.needsUpdate = true;

    n = 0;
    for (const c of cart.crystals) {
      if (c.taken || n >= MAX_CRYSTALS) continue;
      const y = c.y + Math.sin(cart.t * 2 + c.at) * 0.06;
      this.q.setFromAxisAngle(this.up, cart.t * 1.5 + c.at);
      this.crystals.setMatrixAt(n, this.m.compose(this.v.set(c.x, y, cart.dist - c.at), this.q, this.s.setScalar(1)));
      this.q.identity();
      this.ropes.setMatrixAt(n++, this.m.compose(this.v.set(c.x, y + 0.3, cart.dist - c.at), this.q, this.s.set(1, 1, 1)));
    }
    this.crystals.count = n;
    this.ropes.count = n;
    this.crystals.instanceMatrix.needsUpdate = true;
    this.ropes.instanceMatrix.needsUpdate = true;
  }

  private placeBits(rider: Rider, cart: Cart, dt: number): void {
    rider.bits = rider.bits.filter((b) => cart.t - b.born < b.life);
    this.q.identity();
    rider.bits.forEach((b, n) => {
      b.vy -= 12 * dt;
      b.x += b.vx * dt;
      b.y = Math.max(0.05, b.y + b.vy * dt);
      b.at += b.vz * dt;
      const k = 1 - (cart.t - b.born) / b.life;
      this.bits.setMatrixAt(n, this.m.compose(this.v.set(b.x, b.y, cart.dist - b.at), this.q, this.s.setScalar(b.size * (0.4 + 0.6 * k))));
      this.bits.setColorAt(n, b.color);
    });
    this.bits.count = rider.bits.length;
    this.bits.instanceMatrix.needsUpdate = true;
    if (this.bits.instanceColor) this.bits.instanceColor.needsUpdate = true;
  }

  // ---------- Carrinho e personagem ----------

  private rider(view: CartView, i: number): Rider {
    const key = `${view.character}|${view.color}`;
    const old = this.riders.get(i);
    if (old?.key === key) return old;
    old?.root.removeFromParent();
    const root = new THREE.Group();
    const tilt = new THREE.Group();
    const puppet = new Puppet(characters[view.character].look, view.color);
    // O boneco olha para +z (para a tela); de costas, meia-volta.
    puppet.root.rotation.y = Math.PI;
    const body = new THREE.Mesh(cartGeometry(view.color), solid);
    tilt.add(puppet.root, body);
    root.add(tilt);
    root.traverse((o) => (o.frustumCulled = false));
    this.scene.add(root);
    const rider: Rider = { key, root, tilt, puppet, body, lean: 0, duck: 0, arms: 0, camX: 0, camY: 0, bits: [] };
    this.riders.set(i, rider);
    return rider;
  }

  private poseRider(r: Rider, cart: Cart, dt: number): void {
    const t = cart.t;
    const ease = (k: number) => 1 - Math.exp(-dt * k);
    // Antes da bifurcação, o carrinho já pende para o lado escolhido: a criança vê que funcionou.
    const pending = cart.choosing ? cart.lane * 0.6 : 0;
    r.lean += (clamp(cart.vx / 5, -1, 1) + pending - r.lean) * ease(10);
    r.duck += ((cart.ducking ? 1 : 0) - r.duck) * ease(16);
    r.arms += ((cart.armsUp || cart.airborne ? 1 : 0) - r.arms) * ease(14);
    const crash = clamp((t - cart.crashedAt) / STUN, 0, 1);

    r.root.position.set(cart.x, cart.y, 0);
    // Batida: o carrinho chacoalha. Nada de cair.
    const shake = cart.stunned && crash < 0.5 ? Math.sin(t * 45) * 0.14 * (1 - crash * 2) : 0;
    // Trepidação dos trilhos.
    const rattle = cart.airborne ? 0 : Math.sin(t * 31) * 0.008;
    r.tilt.rotation.set(cart.airborne ? Math.cos(cart.airPhase * Math.PI) * 0.18 : 0, -r.lean * 0.15, -r.lean * 0.18 + shake);
    r.tilt.position.y = rattle;

    const rig = cartRig(t, r.duck, r.arms, r.lean);
    r.puppet.update(rig, t * 1000, t % 3.7 < 0.14);
  }
}

/**
 * Personagem em pé dentro do carrinho, na "linguagem" do modo personagens
 * (rig): y para baixo, z positivo = costas do boneco. Origem no chão.
 * `duck` e `arms` vão de 0 a 1.
 */
function cartRig(t: number, duck: number, arms: number, lean: number): Rig {
  const at = (x: number, y: number, z: number): Vec3 => ({ x: x * U, y: -(y * U + FLOOR), z: z * U });
  const lerp = (a: number, b: number) => a + (b - a) * arms;
  const bob = Math.sin(t * 9) * 0.02;
  const hip = 1.0 - duck * 0.5 + bob;
  const chest = hip + 0.8;
  const fwd = -0.1 - duck * 0.35;
  // O boneco está de costas: o lado direito da tela é o x negativo dele.
  const side = -lean;
  const sx = side * 0.2;
  const c = 0.5;
  const shoulders: [Vec3, Vec3] = [at(sx - c, chest, fwd), at(sx + c, chest, fwd)];
  // Mãos na beirada do carrinho; com os braços para cima, bem alto para pegar o cristal.
  const rim = 0.95;
  const arm = (d: -1 | 1): [Vec3, Vec3] => [
    at(sx + d * lerp(c + 0.25, c + 0.3), lerp(chest - 0.45, chest + 0.5), lerp(fwd - 0.15, fwd)),
    at(sx + d * lerp(c + 0.35, c + 0.42), lerp(rim, chest + 1.2), lerp(fwd - 0.5, fwd + 0.05)),
  ];
  const [le, lh] = arm(-1);
  const [re, rh] = arm(1);
  return {
    unit: U,
    head: at(sx * 1.2, chest + 0.6 - duck * 0.12, fwd - 0.06 - duck * 0.1),
    headR: 0.42 * U,
    tilt: lean * 0.2,
    gaze: { x: side * 0.4, y: duck * 0.3 },
    yaw: 0,
    shoulders,
    elbows: [le, re],
    hands: [lh, rh],
    hips: [at(-0.24, hip, 0), at(0.24, hip, 0)],
    knees: [at(-0.26, hip * 0.5, -0.1 - duck * 0.3), at(0.26, hip * 0.5, -0.1 - duck * 0.3)],
    ankles: [at(-0.22, 0.02, 0), at(0.22, 0.02, 0)],
    armsUp: arms > 0.6,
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
