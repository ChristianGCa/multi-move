import * as THREE from 'three';
import { Build, bend, curved, solid } from '../adventure/scenery';
import { branchX, forkEnd, type Fork, type HazardKind } from './course';

/*
 * Cenário da Caverna, todo montado em código: chão de pedra, paredes, teto,
 * trilhos (que se dividem nas bifurcações), tochas e cristais nas paredes.
 * Como na Aventura, cada objeto é uma malha só com cores nos vértices.
 */

/** Cor da escuridão no fundo (neblina e fundo da tela). */
export const DARK = 0x1d1430;

const CYL = new THREE.CylinderGeometry(1, 1, 1, 8);
const CONE = new THREE.ConeGeometry(1, 1, 6);
const BALL = new THREE.IcosahedronGeometry(1, 0);
const GEM = new THREE.OctahedronGeometry(1, 0);

/** Material sem luz, para chamas e cristais (brilham no escuro). */
export const glow = curved(new THREE.MeshBasicMaterial({ vertexColors: true }));

const WOOD = 0x9a6136;
const DARK_WOOD = 0x5e3a22;
const IRON = 0x4a4458;
const STEEL = 0xb8b0c8;
const ROCK = 0x6b5a78;
const ROCK_DARK = 0x4d3f5c;
const YELLOW = 0xffd23f;
const INK = 0x1a1226;
const PURPLE = 0xb46cff;
const CYAN = 0x5fe8ff;
const GREEN = 0x4fe07a;

/** Largura da caverna (paredes em ±WALL) e altura do teto. */
const WALL = 7.5;
const ROOF = 6;
/** O chão vai de NEAR (atrás da câmera) até FAR. */
const NEAR = 12;
const FAR = 150;
const LENGTH = NEAR + FAR;

// ---------- Desafios ----------

/** Setas para baixo (agachar) ou para cima (pular), em chevrons. */
function chevrons(b: Build, y: number, down: boolean, c: number): void {
  const k = down ? -1 : 1;
  for (const dy of [0, -0.26]) for (const d of [-1, 1]) b.box(c, [d * 0.17, y + dy * k, 0.12], [0.5, 0.15, 0.1], [0, 0, -d * 0.75 * k]);
}

/** Tábua pendurada por correntes, listrada: agachar. Base a 1,85 m. */
function plank(): THREE.BufferGeometry {
  const b = new Build();
  for (const d of [-1, 1]) b.box(IRON, [d * 0.95, 2.95, 0], [0.06, 1.8, 0.06]);
  b.box(DARK_WOOD, [0, 2.05, 0], [2.5, 0.42, 0.18]);
  for (let i = 0; i < 6; i++) b.box(i % 2 ? INK : YELLOW, [-1.0 + i * 0.4, 2.05, 0.1], [0.4, 0.34, 0.04]);
  chevrons(b, 1.62, true, YELLOW);
  return b.done();
}

/** Três morcegos na altura da cabeça: agachar. */
function bats(): THREE.BufferGeometry {
  const b = new Build();
  for (const [x, y] of [[-0.7, 2.15], [0, 2.4], [0.7, 2.1]]) {
    b.add(BALL, 0x3a2a55, [x, y, 0], [0.2, 0.2, 0.18]);
    for (const d of [-1, 1]) {
      b.box(0x52407a, [x + d * 0.32, y + 0.06, 0], [0.42, 0.05, 0.26], [0, 0, d * 0.4]);
      b.box(0x52407a, [x + d * 0.62, y + 0.16, 0], [0.26, 0.04, 0.2], [0, 0, d * 0.9]);
      b.box(0x52407a, [x + d * 0.09, y + 0.2, 0], [0.06, 0.12, 0.04]);
      b.box(YELLOW, [x + d * 0.07, y + 0.04, 0.17], [0.06, 0.06, 0.03]);
    }
  }
  chevrons(b, 1.55, true, YELLOW);
  return b.done();
}

/** Pedras em cima do trilho, com a seta verde da Aventura: pular. */
function rocks(): THREE.BufferGeometry {
  const b = new Build();
  b.box(0x2a2038, [0, 0.02, 0], [2, 0.02, 1.2]);
  for (const [x, s, c] of [[-0.6, 0.38, ROCK], [0.05, 0.48, 0x7d6c8a], [0.62, 0.34, ROCK_DARK], [-0.2, 0.26, ROCK_DARK], [0.38, 0.24, ROCK]] as const) {
    b.add(BALL, c, [x, s * 0.75, (x * 7) % 0.3], [s, s * 0.9, s]);
  }
  chevrons(b, 1.35, false, GREEN);
  return b.done();
}

export const hazardGeometry: Record<HazardKind, () => THREE.BufferGeometry> = { plank, bats, rocks };

/** Cristal pendurado (octaedro), com o fio até o teto. */
export function crystalGeometry(): THREE.BufferGeometry {
  return new Build().add(GEM, PURPLE, [0, 0, 0], [0.22, 0.36, 0.22]).add(GEM, 0xe9c8ff, [0.05, 0.08, 0.1], [0.08, 0.14, 0.08]).done();
}

export function ropeGeometry(): THREE.BufferGeometry {
  return new Build().box(0x8a7a6a, [0, ROOF / 2, 0], [0.04, ROOF, 0.04]).done();
}

/** Carrinho de mina na cor do jogador. Origem no chão, entre os trilhos; ~1,1 × 1,5 m. */
export function cartGeometry(color: number): THREE.BufferGeometry {
  const b = new Build();
  b.box(IRON, [0, 0.4, 0], [1.1, 0.08, 1.4]);
  for (const d of [-1, 1]) {
    // Laterais um pouco abertas para cima.
    b.box(color, [d * 0.6, 0.68, 0], [0.08, 0.56, 1.5], [0, 0, -d * 0.12]);
    b.box(color, [0, 0.68, d * 0.72], [1.2, 0.56, 0.08]);
    b.box(IRON, [d * 0.65, 0.98, 0], [0.12, 0.08, 1.56]);
    b.box(IRON, [0, 0.98, d * 0.76], [1.34, 0.08, 0.12]);
    b.box(INK, [d * 0.64, 0.68, 0], [0.04, 0.08, 1.4], [0, 0, -d * 0.12]);
    for (const e of [-1, 1]) {
      b.add(CYL, INK, [d * 0.5, 0.2, e * 0.45], [0.2, 0.08, 0.2], [0, 0, Math.PI / 2]);
      b.add(CYL, STEEL, [d * 0.55, 0.2, e * 0.45], [0.08, 0.04, 0.08], [0, 0, Math.PI / 2]);
    }
  }
  // Faixa e rebites na frente e atrás.
  for (const z of [-0.77, 0.77]) for (const x of [-0.4, 0, 0.4]) b.box(STEEL, [x, 0.82, z], [0.07, 0.07, 0.03]);
  return b.done();
}

/** Rocha comprida entre os dois túneis (1 m de comprimento: estica em z). */
export function dividerGeometry(): THREE.BufferGeometry {
  const b = new Build();
  for (let i = 0; i < 6; i++) {
    const z = -0.5 + (i + 0.5) / 6;
    b.add(BALL, i % 2 ? ROCK : ROCK_DARK, [((i * 5) % 3 - 1) * 0.1, 0.7 + (i % 3) * 0.3, z], [0.75, 1.1 + (i % 2) * 0.5, 0.12]);
  }
  b.add(BALL, ROCK, [0, 1.9, 0], [0.55, 1.7, 0.5]);
  return b.done();
}

/** Placa da bifurcação: setas para os dois lados; o lado rico tem um cristal. */
export function signGeometry(rich: -1 | 1): { wood: THREE.BufferGeometry; gems: THREE.BufferGeometry } {
  const wood = new Build();
  wood.box(DARK_WOOD, [0, 1.1, 0], [0.16, 2.2, 0.16]);
  for (const d of [-1, 1]) {
    wood.box(WOOD, [d * 0.55, 2.05 - (d + 1) * 0.15, 0], [1.0, 0.32, 0.08]);
    wood.box(WOOD, [d * 1.1, 2.05 - (d + 1) * 0.15, 0], [0.32, 0.32, 0.08], [0, 0, Math.PI / 4]);
  }
  const gems = new Build();
  gems.add(GEM, PURPLE, [rich * 1.1, 2.75 - (rich + 1) * 0.15, 0], [0.24, 0.36, 0.24]);
  gems.add(GEM, CYAN, [rich * 0.75, 2.6 - (rich + 1) * 0.15, 0], [0.14, 0.22, 0.14]);
  return { wood: wood.done(), gems: gems.done() };
}

// ---------- Beira do trilho ----------

function support(): THREE.BufferGeometry {
  const b = new Build();
  for (const d of [-1, 1]) {
    b.box(WOOD, [d * 6.2, 2.6, 0], [0.32, 5.2, 0.32]);
    b.box(DARK_WOOD, [d * 5.4, 4.7, 0], [1.6, 0.22, 0.2], [0, 0, d * 0.6]);
  }
  b.box(WOOD, [0, 5.3, 0], [13, 0.36, 0.36]);
  return b.done();
}

function torch(side: -1 | 1): { base: THREE.BufferGeometry; fire: THREE.BufferGeometry } {
  const base = new Build();
  base.box(IRON, [-side * 0.2, 0, 0], [0.4, 0.08, 0.08]);
  base.box(DARK_WOOD, [0, 0.2, 0], [0.12, 0.5, 0.12]);
  const fire = new Build();
  fire.add(CONE, 0xff7a1f, [0, 0.62, 0], [0.18, 0.5, 0.18]);
  fire.add(CONE, YELLOW, [0, 0.58, 0], [0.1, 0.32, 0.1]);
  return { base: base.done(), fire: fire.done() };
}

function wallCrystals(c: number, seed: number): THREE.BufferGeometry {
  const b = new Build();
  for (let i = 0; i < 4; i++) {
    const a = (i - 1.5) * 0.5 + seed;
    b.add(GEM, i % 2 ? c : 0xffffff, [Math.sin(a) * 0.4, 0.3 + i * 0.12, Math.cos(a) * 0.3], [0.14, 0.3 + (i % 3) * 0.12, 0.14], [0, 0, Math.sin(a) * 0.6]);
  }
  return b.done();
}

function stalactites(seed: number): THREE.BufferGeometry {
  const b = new Build();
  for (let i = 0; i < 5; i++) {
    const h = 0.6 + ((i * 7 + seed) % 5) * 0.25;
    b.add(CONE, i % 2 ? ROCK : ROCK_DARK, [(i - 2) * 0.7, ROOF - h / 2, ((i * 3 + seed) % 4) * 0.3], [0.22, h, 0.22], [Math.PI, 0, 0]);
  }
  return b.done();
}

function boulders(seed: number): THREE.BufferGeometry {
  const b = new Build();
  for (let i = 0; i < 3; i++) {
    const s = 0.35 + ((i + seed) % 3) * 0.25;
    b.add(BALL, i % 2 ? ROCK : ROCK_DARK, [i * 0.6, s * 0.7, (i % 2) * 0.5], s);
  }
  return b.done();
}

// ---------- Texturas ----------

function canvasTexture(w: number, h: number, paint: (ctx: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  paint(c.getContext('2d')!);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function speckle(ctx: CanvasRenderingContext2D, base: string, dots: string[], n: number): void {
  const { width: w, height: h } = ctx.canvas;
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = dots[i % dots.length];
    const s = 2 + Math.random() * 6;
    ctx.fillRect(Math.random() * w, Math.random() * h, s, s);
  }
}

interface Scrolling {
  tex: THREE.Texture;
  len: number;
}

interface Prop {
  mesh: THREE.Mesh;
  at: number;
  /** Chama: tremula. */
  fire: boolean;
}

/** Superfície ao longo do trilho (largura `w`), deitada; gire depois para virar parede ou teto. */
function surface(w: number, map: THREE.Texture): THREE.Mesh {
  const g = new THREE.PlaneGeometry(w, LENGTH, 1, 60).rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(g, curved(new THREE.MeshLambertMaterial({ map })));
  m.frustumCulled = false;
  return m;
}

const SLEEPERS = 320;
const RAILS = SLEEPERS * 2;
const GAUGE = 0.55;

/** Tudo o que não é jogo: chão, paredes, teto, trilhos, tochas. Anda conforme a distância. */
export class Scenery {
  readonly root = new THREE.Group();
  private readonly scrolling: Scrolling[] = [];
  private readonly props: Prop[] = [];
  private readonly sleepers: THREE.InstancedMesh;
  private readonly rails: THREE.InstancedMesh;
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly v = new THREE.Vector3();
  private readonly s = new THREE.Vector3();
  private readonly up = new THREE.Vector3(0, 1, 0);

  constructor() {
    const tiled = (w: number, len: number, across: number, size: number, paint: (c: CanvasRenderingContext2D) => void) => {
      const tex = canvasTexture(size, size, paint);
      tex.repeat.set(across, LENGTH / len);
      this.scrolling.push({ tex, len });
      return surface(w, tex);
    };
    const floor = tiled(WALL * 2, 6, 3, 256, (c) => speckle(c, '#4a3a5c', ['#57466b', '#3e304f', '#6a5578', '#5a4a3a'], 700));
    floor.position.set(0, 0, NEAR - LENGTH / 2);
    const wallPaint = (c: CanvasRenderingContext2D) => {
      speckle(c, '#3b2d4e', ['#4a3a5f', '#2e2340', '#55446b'], 500);
      c.fillStyle = '#2a1f3a';
      for (let i = 0; i < 6; i++) c.fillRect(0, Math.random() * 256, 256, 3 + Math.random() * 5);
    };
    for (const d of [-1, 1] as const) {
      const wall = tiled(ROOF, 8, 1, 256, wallPaint);
      // Deitada → em pé, de frente para o trilho.
      wall.geometry.rotateZ(-d * (Math.PI / 2));
      wall.position.set(d * WALL, ROOF / 2, NEAR - LENGTH / 2);
      this.root.add(wall);
    }
    const roof = tiled(WALL * 2, 8, 2, 256, (c) => speckle(c, '#2a2038', ['#33284a', '#221a2e'], 400));
    roof.geometry.rotateZ(Math.PI);
    roof.position.set(0, ROOF, NEAR - LENGTH / 2);
    this.root.add(floor, roof);

    const wood = curved(new THREE.MeshLambertMaterial({ color: 0x6e4428 }));
    const steel = curved(new THREE.MeshLambertMaterial({ color: STEEL, emissive: 0x2a2440 }));
    this.sleepers = new THREE.InstancedMesh(new THREE.BoxGeometry(1.6, 0.12, 0.3), wood, SLEEPERS);
    this.rails = new THREE.InstancedMesh(new THREE.BoxGeometry(0.09, 0.14, 1.04), steel, RAILS);
    for (const o of [this.sleepers, this.rails]) {
      o.frustumCulled = false;
      this.root.add(o);
    }
    this.placeProps();
  }

  private place(geo: THREE.BufferGeometry, x: number, y: number, at: number, { material = solid as THREE.Material, rot = 0, fire = false } = {}): void {
    const mesh = new THREE.Mesh(geo, material);
    mesh.position.set(x, y, 0);
    mesh.rotation.y = rot;
    mesh.frustumCulled = false;
    this.root.add(mesh);
    this.props.push({ mesh, at, fire });
  }

  private placeProps(): void {
    const frame = support();
    const torches = ([-1, 1] as const).map(torch);
    const gems = [wallCrystals(PURPLE, 0), wallCrystals(CYAN, 1), wallCrystals(0xff7ad0, 2)];
    const tites = [0, 1, 2].map(stalactites);
    const stones = [0, 1, 2].map(boulders);
    for (let i = 0; i * 16 < LENGTH; i++) this.place(frame, 0, 0, i * 16);
    for (let i = 0; i * 16 < LENGTH; i++) {
      const d = i % 2 ? 1 : -1;
      const t = torches[(d + 1) / 2];
      this.place(t.base, d * (WALL - 0.25), 2.6, i * 16 + 8);
      this.place(t.fire, d * (WALL - 0.25), 2.6, i * 16 + 8, { material: glow, fire: true });
    }
    for (let i = 0; i * 11 < LENGTH; i++) {
      const d = i % 3 === 1 ? 1 : -1;
      this.place(gems[i % 3], d * (WALL - 0.4), 0.05 + (i % 2) * 1.6, i * 11 + 3, { material: glow, rot: i });
      this.place(tites[i % 3], ((i * 5) % 7) - 3, 0, i * 11 + 6);
      this.place(stones[i % 3], -d * (WALL - 1.4), 0, i * 11 + 1, { rot: i });
    }
  }

  /** Trilhos: um só, ou dois nas bifurcações. */
  private placeTrack(dist: number, forks: readonly Fork[]): void {
    let ns = 0;
    let nr = 0;
    const put = (x: number, slope: number, z: number) => {
      if (ns >= SLEEPERS || nr + 2 > RAILS) return;
      // Para a frente (−z), anda `slope` metros de lado por metro.
      this.q.setFromAxisAngle(this.up, -Math.atan(slope));
      this.sleepers.setMatrixAt(ns++, this.m.compose(this.v.set(x, 0.06, z), this.q, this.s.set(1, 1, 1)));
      for (const d of [-1, 1]) this.rails.setMatrixAt(nr++, this.m.compose(this.v.set(x + d * GAUGE, 0.16, z), this.q, this.s.set(1, 1, Math.hypot(1, slope))));
    };
    for (let d = Math.floor(dist) - 10; d < dist + FAR - 20; d++) {
      const z = dist - d;
      const f = forks.find((k) => d > k.at && d < forkEnd(k));
      if (!f) {
        put(0, 0, z);
        continue;
      }
      for (const side of [-1, 1] as const) put(branchX(f, side, d), branchX(f, side, d + 0.5) - branchX(f, side, d - 0.5), z);
    }
    this.sleepers.count = ns;
    this.rails.count = nr;
    this.sleepers.instanceMatrix.needsUpdate = true;
    this.rails.instanceMatrix.needsUpdate = true;
  }

  update(dist: number, t: number, forks: readonly Fork[]): void {
    for (const s of this.scrolling) s.tex.offset.y = (dist / s.len) % 1;
    for (const p of this.props) {
      const ahead = (((p.at - dist) % LENGTH) + LENGTH) % LENGTH;
      p.mesh.position.z = NEAR - ahead;
      if (p.fire) {
        const k = 1 + Math.sin(t * 17 + p.at) * 0.08 + Math.sin(t * 29 + p.at * 3) * 0.06;
        p.mesh.scale.set(1, k, 1);
      }
    }
    this.placeTrack(dist, forks);
    // O trilho desce e faz curvas de leve.
    bend.value.set(Math.sin(dist / 90) * 0.0007, -0.0004);
  }
}
