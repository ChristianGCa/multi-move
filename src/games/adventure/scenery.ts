import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { ObstacleKind } from './course';

/*
 * Cenário da Aventura: uma orla ao pôr do sol, toda montada em código. Cada
 * objeto vira uma malha só (cores nos vértices), para o notebook da escola
 * desenhar tudo com poucas chamadas.
 */

export type V3 = [number, number, number];

// ---------- Materiais ----------

/** Curva do mundo: o chão desce no horizonte e a rua serpenteia de leve. */
export const bend = { value: new THREE.Vector2(0, -0.0006) };

export function curved<T extends THREE.Material>(m: T): T {
  m.onBeforeCompile = (s) => {
    s.uniforms.bend = bend;
    s.vertexShader = `uniform vec2 bend;\n${s.vertexShader.replace(
      '#include <project_vertex>',
      '#include <project_vertex>\n  mvPosition.xy += bend * mvPosition.z * mvPosition.z;\n  gl_Position = projectionMatrix * mvPosition;',
    )}`;
  };
  return m;
}

export const solid = curved(new THREE.MeshLambertMaterial({ vertexColors: true }));
const solid2 = curved(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));

// ---------- Montagem de malhas ----------

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYL = new THREE.CylinderGeometry(1, 1, 1, 8);
const CONE = new THREE.ConeGeometry(1, 1, 8);
const ROOF = new THREE.ConeGeometry(Math.SQRT1_2, 1, 4).rotateY(Math.PI / 4);
const BALL = new THREE.IcosahedronGeometry(1, 1);
const TRI = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0, -1, 0, 0.5, 0, 0], 3));
TRI.computeVertexNormals();

const color = new THREE.Color();

/** Junta peças coloridas numa geometria só. */
export class Build {
  private readonly parts: THREE.BufferGeometry[] = [];

  add(geo: THREE.BufferGeometry, c: number, pos: V3, scale: V3 | number = 1, rot: V3 = [0, 0, 0]): this {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.deleteAttribute('uv');
    const s = typeof scale === 'number' ? new THREE.Vector3(scale, scale, scale) : new THREE.Vector3(...scale);
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), s));
    // Faces retas: visual "low poly".
    g.computeVertexNormals();
    const n = g.getAttribute('position').count;
    color.setHex(c);
    const data = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) color.toArray(data, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(data, 3));
    this.parts.push(g);
    return this;
  }

  box(c: number, pos: V3, size: V3, rot?: V3): this {
    return this.add(BOX, c, pos, size, rot);
  }

  done(): THREE.BufferGeometry {
    return mergeGeometries(this.parts);
  }
}

const WOOD = 0xb9763f;
const DARK_WOOD = 0x7a4a2b;
const CREAM = 0xfff1d6;
const ORANGE = 0xff7a1f;
const SHADE = 0x4b3a5e;

/** Sombra fingida no chão: um retângulo escuro logo abaixo do objeto. */
const shade = (b: Build, w: number, d: number, z = 0) => b.box(SHADE, [0, 0.015, z], [w, 0.01, d]);

/** Seta verde para cima: este é de pular. */
function upArrow(b: Build, y: number): void {
  for (const d of [-1, 1]) b.box(0x4fe07a, [d * 0.17, y, 0.1], [0.5, 0.15, 0.1], [0, 0, -d * 0.75]);
  for (const d of [-1, 1]) b.box(0x4fe07a, [d * 0.17, y - 0.26, 0.1], [0.5, 0.15, 0.1], [0, 0, -d * 0.75]);
}

function barrier(): THREE.BufferGeometry {
  const b = new Build();
  shade(b, 2, 0.9);
  for (const d of [-1, 1]) {
    b.box(DARK_WOOD, [d * 0.75, 0.36, 0.16], [0.12, 0.76, 0.1], [0.35, 0, 0]);
    b.box(DARK_WOOD, [d * 0.75, 0.36, -0.16], [0.12, 0.76, 0.1], [-0.35, 0, 0]);
  }
  for (let i = 0; i < 6; i++) b.box(i % 2 ? CREAM : ORANGE, [-0.75 + i * 0.3, 0.6, 0.06], [0.3, 0.28, 0.12]);
  upArrow(b, 1.45);
  return b.done();
}

function cones(): THREE.BufferGeometry {
  const b = new Build();
  shade(b, 1.9, 0.7);
  for (const x of [-0.62, 0, 0.62]) {
    b.box(0xd8461b, [x, 0.05, 0], [0.5, 0.08, 0.5]);
    b.add(CONE, ORANGE, [x, 0.42, 0], [0.2, 0.75, 0.2]);
    b.add(CYL, CREAM, [x, 0.4, 0], [0.135, 0.14, 0.135]);
  }
  upArrow(b, 1.45);
  return b.done();
}

/** Carrinho de pipoca com guarda-sol listrado. */
function cart(): THREE.BufferGeometry {
  const b = new Build();
  shade(b, 2.1, 1.5);
  b.box(0xe0345a, [0, 0.72, 0], [1.6, 0.8, 1]);
  for (let i = 0; i < 4; i++) b.box(CREAM, [-0.6 + i * 0.4, 0.72, 0.01], [0.18, 0.81, 1.01]);
  b.box(CREAM, [0, 1.16, 0], [1.75, 0.1, 1.15]);
  b.box(0xbfeef2, [0, 1.5, 0], [1.2, 0.6, 0.75]);
  for (const [x, y, z] of [[-0.35, 1.5, 0.3], [0, 1.6, 0.32], [0.33, 1.48, 0.3], [0.15, 1.38, 0.33], [-0.15, 1.42, 0.33]]) b.add(BALL, 0xffe9a0, [x, y, z], 0.15);
  for (const d of [-1, 1]) {
    b.add(CYL, 0x2b1f3d, [d * 0.84, 0.36, 0.1], [0.36, 0.1, 0.36], [0, 0, Math.PI / 2]);
    b.add(CYL, 0xffd23f, [d * 0.9, 0.36, 0.1], [0.14, 0.1, 0.14], [0, 0, Math.PI / 2]);
  }
  b.add(CYL, CREAM, [0, 2, 0], [0.05, 0.9, 0.05]);
  b.add(CONE, 0xffd23f, [0, 2.55, 0], [1.25, 0.5, 1.25]);
  b.add(CONE, 0xe0345a, [0, 2.66, 0], [0.8, 0.36, 0.8]);
  b.add(BALL, CREAM, [0, 2.88, 0], 0.09);
  return b.done();
}

/** Pilha de caixotes de frutas. */
function crates(): THREE.BufferGeometry {
  const b = new Build();
  shade(b, 2.1, 1.4);
  const crate = (x: number, y: number, s: number, c: number, turn: number) => {
    b.box(WOOD, [x, y, 0], [s, s * 0.82, s], [0, turn, 0]);
    for (const k of [-0.3, 0, 0.3]) b.box(0xdba062, [x, y + k * s * 0.8, 0], [s * 1.04, s * 0.17, s * 1.04], [0, turn, 0]);
    for (let i = 0; i < 4; i++) b.add(BALL, c, [x + (i - 1.5) * s * 0.23, y + s * 0.46, s * 0.15 * (i % 2 ? 1 : -1)], s * 0.16);
  };
  crate(-0.47, 0.4, 0.92, 0xff8a1f, 0.05);
  crate(0.48, 0.4, 0.9, 0x62c04a, -0.07);
  crate(0.02, 1.25, 0.92, 0xe0345a, 0.12);
  // Abacaxi no topo.
  b.add(BALL, 0xf0b429, [0.02, 2.0, 0], [0.26, 0.36, 0.26]);
  for (let i = 0; i < 5; i++) b.add(CONE, 0x2e8a48, [0.02 + Math.cos(i * 1.26) * 0.09, 2.45, Math.sin(i * 1.26) * 0.09], [0.07, 0.4, 0.07], [Math.sin(i * 1.26) * 0.5, 0, -Math.cos(i * 1.26) * 0.5]);
  return b.done();
}

/** Rampa de skate: sobe para a frente (-z), com setas. */
function ramp(): THREE.BufferGeometry {
  const b = new Build();
  shade(b, 2, 2.6);
  const tilt = Math.atan2(0.85, 2.3);
  b.box(0x25a9c4, [0, 0.42, 0], [1.8, 0.12, 2.45], [tilt, 0, 0]);
  b.box(SHADE, [0, 0.4, -1.08], [1.7, 0.8, 0.08]);
  for (const d of [-1, 1]) b.box(0xffd23f, [d * 0.88, 0.45, 0], [0.1, 0.16, 2.45], [tilt, 0, 0]);
  for (const z of [0.55, -0.15]) {
    for (const d of [-1, 1]) {
      b.box(CREAM, [d * 0.24, 0.5 - z * Math.tan(tilt), z], [0.62, 0.05, 0.16], [tilt, d * -0.7, 0]);
    }
  }
  return b.done();
}

export const obstacleGeometry: Record<ObstacleKind, () => THREE.BufferGeometry> = { barrier, cones, cart, crates, ramp };

/** Estrela de cinco pontas, com volume. */
export function starGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 ? 0.17 : 0.36;
    if (i) shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    else shape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  const g = new THREE.ExtrudeGeometry(shape, { depth: 0.08, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.04, bevelSegments: 1 });
  return g.translate(0, 0, -0.04);
}

/** Mochila do skatista (ele é visto de costas o tempo todo). Origem no meio das costas. */
export function backpackGeometry(): THREE.BufferGeometry {
  const b = new Build();
  b.box(0x2b1f3d, [0, 0, 0.1], [0.4, 0.46, 0.2]);
  b.box(0x5d3fa8, [0, 0, 0.12], [0.36, 0.42, 0.22]);
  b.box(0x7f5fd0, [0, -0.08, 0.24], [0.26, 0.2, 0.06]);
  b.box(0xffd23f, [0, 0.005, 0.275], [0.2, 0.03, 0.01]);
  b.box(0x2b1f3d, [0, 0.25, 0.12], [0.12, 0.06, 0.04]);
  return b.done();
}

/** Skate na cor do jogador: prancha de 1,5 m ao longo de z, rodas no chão. */
export function boardGeometry(shirt: number): THREE.BufferGeometry {
  const b = new Build();
  b.box(shirt, [0, 0.17, 0], [0.42, 0.06, 1.05]);
  b.box(0x2b1f3d, [0, 0.205, 0], [0.36, 0.02, 1.02]);
  for (const d of [-1, 1]) {
    b.box(shirt, [0, 0.23, d * 0.62], [0.42, 0.06, 0.32], [-d * 0.38, 0, 0]);
    b.box(0xd8d2e0, [0, 0.11, d * 0.36], [0.34, 0.05, 0.08]);
    for (const e of [-1, 1]) b.add(CYL, CREAM, [e * 0.19, 0.075, d * 0.36], [0.075, 0.08, 0.075], [0, 0, Math.PI / 2]);
  }
  return b.done();
}

// ---------- Beira da pista ----------

function palm(lean: number): THREE.BufferGeometry {
  const b = new Build();
  let x = 0;
  for (let i = 0; i < 7; i++) {
    b.add(CYL, i % 2 ? 0xa8764a : 0x946238, [x, 0.45 + i * 0.85, 0], [0.24 - i * 0.016, 0.9, 0.24 - i * 0.016], [0, 0, -lean * i * 0.05]);
    x += lean * i * 0.045;
  }
  const top = 6.1;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.2;
    const c = i % 2 ? 0x2f9e55 : 0x47b865;
    // Cada folha: quatro pedaços emendados que sobem um pouco e vão caindo.
    let r = 0;
    let y = top;
    for (const [tilt, len, w] of [[-0.35, 0.8, 0.5], [0.15, 0.85, 0.62], [0.65, 0.8, 0.5], [1.1, 0.75, 0.28]]) {
      const [dr, dy] = [Math.cos(tilt) * len, -Math.sin(tilt) * len];
      b.add(BOX, c, [x + Math.cos(a) * (r + dr / 2), y + dy / 2, Math.sin(a) * (r + dr / 2)], [len * 1.08, 0.07, w], [0, -a, -tilt]);
      r += dr;
      y += dy;
    }
  }
  for (const a of [0.5, 2.6, 4.5]) b.add(BALL, 0x6b4226, [x + Math.cos(a) * 0.26, top - 0.2, Math.sin(a) * 0.26], 0.18);
  return b.done();
}

const HOUSES = [
  [0xff9a76, 0xc2453c],
  [0x7fd6cf, 0x2f7f9c],
  [0xffd56b, 0xd9733a],
  [0xf7a8c4, 0x9c4a86],
  [0xa9d97f, 0x4b7d4a],
  [0xbfa8ec, 0x5d4a9c],
];

/** Casinha colorida virada para a rua (-x). */
function house(i: number): THREE.BufferGeometry {
  const [wall, roof] = HOUSES[i % HOUSES.length];
  const tall = i % 3 === 1;
  const h = tall ? 5.4 : 3.6;
  const b = new Build();
  b.box(wall, [0, h / 2, 0], [5, h, 6]);
  b.box(CREAM, [-2.52, 0.2, 0], [0.1, 0.4, 6.1]);
  if (i % 2) b.add(ROOF, roof, [0, h + 0.95, 0], [6, 1.9, 7]);
  else {
    b.box(roof, [0, h + 0.15, 0], [5.5, 0.3, 6.5]);
    b.box(wall, [0, h + 0.55, 0], [4.4, 0.6, 5.4]);
    b.box(roof, [0, h + 0.95, 0], [4.8, 0.2, 5.8]);
  }
  const front = (c: number, y: number, z: number, w: number, hh: number, out = 0) => b.box(c, [-2.52 - out, y, z], [0.12, hh, w]);
  front(CREAM, 1.1, 0, 1.3, 2.2);
  front(roof, 1.05, 0, 1.05, 2.05, 0.04);
  for (const z of [-1.95, 1.95]) {
    for (const y of tall ? [1.6, 3.9] : [1.6]) {
      front(CREAM, y, z, 1.45, 1.45);
      front(0xffe28a, y, z, 1.15, 1.15, 0.04);
      front(CREAM, y, z, 0.1, 1.15, 0.07);
      front(roof, y - 0.85, z, 1.5, 0.28, 0.12);
      for (const d of [-0.45, 0, 0.45]) b.add(BALL, d ? 0xff7aa8 : 0xfff1d6, [-2.75, y - 0.62, z + d], 0.2);
    }
  }
  // Lado que se vê chegando (de frente para a câmera): janela também.
  for (const x of [-1.1, 1.1]) {
    b.box(CREAM, [x, tall ? 3.9 : 1.9, 3.02], [1.3, 1.4, 0.1]);
    b.box(0xffe28a, [x, tall ? 3.9 : 1.9, 3.06], [1, 1.1, 0.1]);
  }
  // Toldo listrado.
  for (let k = 0; k < 6; k++) b.box(k % 2 ? CREAM : roof, [-3.05, 2.5, -1.25 + k * 0.5], [1.1, 0.08, 0.5], [0, 0, 0.4]);
  return b.done();
}

function umbrella(c: number): THREE.BufferGeometry {
  const b = new Build();
  b.add(CYL, CREAM, [0, 1.1, 0], [0.05, 2.2, 0.05], [0, 0, 0.12]);
  b.add(CONE, c, [-0.15, 2.25, 0], [1.5, 0.6, 1.5], [0, 0, 0.12]);
  b.add(CONE, CREAM, [-0.17, 2.36, 0], [0.95, 0.44, 0.95], [0, 0, 0.12]);
  b.box(c, [1.3, 0.04, 0.5], [0.9, 0.05, 1.9], [0, 0.3, 0]);
  b.box(CREAM, [1.3, 0.05, 0.5], [0.3, 0.06, 1.9], [0, 0.3, 0]);
  b.add(BALL, 0xff5a4a, [-1.2, 0.3, 1], 0.3);
  return b.done();
}

function surfboards(): THREE.BufferGeometry {
  const b = new Build();
  [0xff7aa8, 0x2fd6e8, 0xffd23f].forEach((c, i) => {
    b.add(BALL, c, [i * 0.75, 1.15, 0], [0.3, 1.4, 0.07], [0, 0.25, 0.08 * (i - 1)]);
    b.add(BALL, CREAM, [i * 0.75, 1.15, 0.03], [0.09, 1.3, 0.07], [0, 0.25, 0.08 * (i - 1)]);
  });
  return b.done();
}

function castle(): THREE.BufferGeometry {
  const b = new Build();
  const S = 0xe3b06a;
  b.box(S, [0, 0.35, 0], [1.7, 0.7, 1.7]);
  for (const x of [-0.85, 0.85]) for (const z of [-0.85, 0.85]) {
    b.add(CYL, 0xeebf7c, [x, 0.6, z], [0.35, 1.2, 0.35]);
    b.add(CONE, S, [x, 1.45, z], [0.42, 0.6, 0.42]);
  }
  b.add(CYL, 0xeebf7c, [0, 1, 0], [0.45, 1.1, 0.45]);
  b.add(CONE, S, [0, 1.85, 0], [0.55, 0.7, 0.55]);
  b.box(0xe0345a, [0.2, 2.4, 0], [0.4, 0.25, 0.03]);
  b.box(DARK_WOOD, [0, 2.3, 0], [0.03, 0.5, 0.03]);
  return b.done();
}

function bush(seed: number): THREE.BufferGeometry {
  const b = new Build();
  const flowers = [0xff7aa8, 0xffd23f, 0xfff1d6][seed % 3];
  for (const [x, y, z, r] of [[0, 0.45, 0, 0.75], [0.6, 0.35, 0.5, 0.55], [-0.1, 0.35, -0.75, 0.6]]) {
    b.add(BALL, seed % 2 ? 0x3da35d : 0x58b368, [x, y, z], r);
    for (let i = 0; i < 4; i++) b.add(BALL, flowers, [x - r * 0.7, y + 0.15 + (i % 2) * 0.25, z + (i - 1.5) * 0.28], 0.11);
  }
  return b.done();
}

function tree(): THREE.BufferGeometry {
  const b = new Build();
  b.add(CYL, DARK_WOOD, [0, 1.1, 0], [0.22, 2.2, 0.22]);
  // Ipê florido.
  for (const [x, y, z, r, c] of [[0, 3.2, 0, 1.5, 0xff9ac0], [0.9, 2.8, 0.6, 1, 0xff7aa8], [-0.9, 2.9, -0.4, 1.05, 0xffb0d0], [0.1, 4.1, 0.3, 0.95, 0xffc4dc]]) b.add(BALL, c, [x, y, z], r);
  return b.done();
}

/** Dois postes com lampiões e um varal de bandeirinhas atravessando a rua. */
function bunting(): THREE.BufferGeometry {
  const b = new Build();
  const half = 4.3;
  for (const d of [-1, 1]) {
    b.add(CYL, 0x3b2c52, [d * half, 2.9, 0], [0.09, 5.8, 0.09]);
    b.add(CYL, 0x3b2c52, [d * half, 0.2, 0], [0.2, 0.4, 0.2]);
    b.box(0x3b2c52, [d * (half - 0.35), 5.1, 0], [0.8, 0.08, 0.08]);
    b.add(BALL, 0xffe9a0, [d * (half - 0.75), 4.8, 0], 0.26);
    b.add(CONE, 0x3b2c52, [d * (half - 0.75), 5.08, 0], [0.32, 0.25, 0.32]);
  }
  const colors = [0xff5a4a, 0xffd23f, 0x2fd6e8, 0xff7aa8, 0x5bc24a, CREAM];
  const n = 15;
  const at = (i: number): [number, number] => {
    const k = (i / n) * 2 - 1;
    return [k * half, 5.7 - 0.8 * (1 - k * k)];
  };
  for (let i = 0; i < n; i++) {
    const [x1, y1] = at(i);
    const [x2, y2] = at(i + 1);
    const x = (x1 + x2) / 2;
    const y = (y1 + y2) / 2;
    b.box(CREAM, [x, y, 0], [Math.hypot(x2 - x1, y2 - y1), 0.03, 0.03], [0, 0, Math.atan2(y2 - y1, x2 - x1)]);
    b.add(TRI, colors[i % colors.length], [x, y, 0], [0.42, 0.55, 1]);
  }
  return b.done();
}

function sailboat(c: number): THREE.BufferGeometry {
  const b = new Build();
  b.box(CREAM, [0, 0.3, 0], [1.1, 0.7, 3.2]);
  b.box(c, [0, 0.62, 0], [1.2, 0.16, 3.4]);
  b.add(CYL, DARK_WOOD, [0, 2.8, 0], [0.06, 4.6, 0.06]);
  b.add(TRI, CREAM, [0, 1.1, 0.9], [1.7, -3.8, 1], [0, Math.PI / 2, 0]);
  b.add(TRI, c, [0, 1.1, -0.75], [1.2, -2.9, 1], [0, Math.PI / 2, 0]);
  return b.done();
}

// ---------- Texturas pintadas ----------

function canvasTexture(w: number, h: number, paint: (ctx: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  paint(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const tile = (t: THREE.Texture, x: number, y: number): THREE.Texture => {
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(x, y);
  t.anisotropy = 8;
  return t;
};

/** Céu de fim de tarde. Ocupa 180° à frente; azimute positivo = direita. */
function paintSky(ctx: CanvasRenderingContext2D): void {
  const { width: W, height: H } = ctx.canvas;
  const px = W / 180;
  const X = (az: number) => (90 - az) * px; // a esfera é vista por dentro: fica espelhada
  const Y = (el: number) => ((SKY_TOP - el) / SKY_SPAN) * H;

  const g = ctx.createLinearGradient(0, Y(50), 0, Y(-6));
  g.addColorStop(0, '#3d56b2');
  g.addColorStop(0.4, '#7f7ad0');
  g.addColorStop(0.62, '#e58fc0');
  g.addColorStop(0.8, '#ffab87');
  g.addColorStop(0.93, '#ffd791');
  g.addColorStop(1, '#ffe9b0');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // Sol baixo sobre o mar, com halo.
  const [sx, sy] = [X(-13), Y(3.5)];
  const halo = ctx.createRadialGradient(sx, sy, 0, sx, sy, 34 * px);
  halo.addColorStop(0, 'rgba(255,246,200,0.95)');
  halo.addColorStop(0.18, 'rgba(255,226,140,0.6)');
  halo.addColorStop(1, 'rgba(255,190,130,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#fffbe0';
  ctx.beginPath();
  ctx.arc(sx, sy, 5 * px, 0, Math.PI * 2);
  ctx.fill();

  // Nuvens: barriga rosa, topo claro.
  const puff = (az: number, el: number, s: number) => {
    for (const [dy, c] of [[0.7, '#e07fa8'], [0.25, '#ffb59c'], [0, '#fff0d8']] as const) {
      ctx.fillStyle = c;
      ctx.beginPath();
      for (const [dx, yy, r] of [[-5, 0.6, 1.5], [-3, 0, 2.2], [-0.5, -0.8, 2.8], [2.2, -0.2, 2.3], [4.6, 0.5, 1.6]]) {
        ctx.ellipse(X(az) + dx * s * px, Y(el) + (yy + dy) * s * px, r * s * px, r * s * 0.62 * px, 0, 0, Math.PI * 2);
        ctx.closePath();
      }
      ctx.fill();
    }
  };
  for (const [az, el, s] of [[-36, 15, 1], [-3, 15.5, 0.75], [17, 12.5, 0.55], [33, 17, 0.9], [-62, 20, 1.2], [60, 16, 1], [8, 25, 1], [-24, 24, 1.1]]) puff(az, el, s);

  // Morros redondos ao longe, em duas camadas. A base passa do horizonte (o chão curvo a esconde).
  const hills = (c: string, list: number[][]) => {
    ctx.fillStyle = c;
    ctx.beginPath();
    for (const [az, w, h] of list) {
      ctx.moveTo(X(az - w), Y(-12));
      ctx.bezierCurveTo(X(az - w * 0.55), Y(-2), X(az - w * 0.5), Y(h), X(az), Y(h));
      ctx.bezierCurveTo(X(az + w * 0.5), Y(h), X(az + w * 0.55), Y(-2), X(az + w), Y(-12));
    }
    ctx.fill();
  };
  hills('#c57fb0', [[-46, 13, 9], [-58, 18, 5], [-34, 12, 3.5], [8, 16, 5], [22, 18, 8], [44, 22, 10], [66, 24, 8]]);
  hills('#94609f', [[-52, 10, 4], [-70, 18, 7], [15, 14, 3], [31, 16, 5.5], [54, 22, 7], [78, 20, 9]]);

  // Gaivotas.
  ctx.strokeStyle = '#5a4a86';
  ctx.lineWidth = px * 0.28;
  ctx.lineCap = 'round';
  for (const [az, el, s] of [[-20, 14, 1], [-16.5, 15.6, 0.8], [-24, 16.5, 0.7], [13, 19, 0.8]]) {
    ctx.beginPath();
    ctx.moveTo(X(az) - 1.3 * s * px, Y(el) - 0.5 * s * px);
    ctx.quadraticCurveTo(X(az) - 0.5 * s * px, Y(el) - 0.8 * s * px, X(az), Y(el));
    ctx.quadraticCurveTo(X(az) + 0.5 * s * px, Y(el) - 0.8 * s * px, X(az) + 1.3 * s * px, Y(el) - 0.5 * s * px);
    ctx.stroke();
  }
}
const SKY_TOP = 63;
const SKY_SPAN = 84;

/** Cor da neblina: a mesma do horizonte. */
export const HAZE = 0xffc79a;

function sky(): THREE.Mesh {
  const rad = Math.PI / 180;
  const geo = new THREE.SphereGeometry(400, 40, 20, Math.PI, Math.PI, (90 - SKY_TOP) * rad, SKY_SPAN * rad);
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: canvasTexture(2048, 1024, paintSky), side: THREE.BackSide, fog: false, depthWrite: false }));
  mesh.renderOrder = -1;
  mesh.frustumCulled = false;
  return mesh;
}

// ---------- Chão ----------

/** O chão vai de NEAR (atrás da câmera) até FAR. */
const NEAR = 12;
const FAR = 190;
const LENGTH = NEAR + FAR;

/** Faixa do chão ao longo da pista, dividida no comprimento para poder curvar. */
function strip(x1: number, x2: number, y: number, material: THREE.Material): THREE.Mesh {
  const g = new THREE.PlaneGeometry(x2 - x1, LENGTH, 1, 80).rotateX(-Math.PI / 2).translate((x1 + x2) / 2, y, NEAR - LENGTH / 2);
  const m = new THREE.Mesh(g, material);
  m.frustumCulled = false;
  return m;
}

interface Scrolling {
  tex: THREE.Texture;
  /** Comprimento (m) de uma repetição. */
  len: number;
  /** Velocidade própria (m/s), além da corrida: ondas do mar. */
  drift: number;
}

const lit = (map: THREE.Texture) => curved(new THREE.MeshLambertMaterial({ map }));
const flat = (opts: THREE.MeshBasicMaterialParameters) => curved(new THREE.MeshBasicMaterial(opts));

function speckle(ctx: CanvasRenderingContext2D, base: string, dots: string[], n: number): void {
  const { width: w, height: h } = ctx.canvas;
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = dots[i % dots.length];
    ctx.fillRect(Math.random() * w, Math.random() * h, 2 + Math.random() * 2, 2 + Math.random() * 2);
  }
}

interface Prop {
  mesh: THREE.Mesh;
  at: number;
  x: number;
  kind: 'still' | 'boat';
}

/** Tudo o que não é jogo: céu, chão, mar, casas, palmeiras. Anda conforme a distância. */
export class Scenery {
  readonly root = new THREE.Group();
  private readonly skyMesh = sky();
  private readonly scrolling: Scrolling[] = [];
  private readonly props: Prop[] = [];
  private readonly foam: THREE.Mesh;

  constructor() {
    this.root.add(this.skyMesh);
    const ground = (x1: number, x2: number, y: number, len: number, across: number, make: (t: THREE.Texture) => THREE.Material, w: number, h: number, paint: (c: CanvasRenderingContext2D) => void, drift = 0) => {
      const tex = tile(canvasTexture(w, h, paint), across, LENGTH / len);
      this.scrolling.push({ tex, len, drift });
      this.root.add(strip(x1, x2, y, make(tex)));
    };

    // Rua: três pistas bem marcadas.
    ground(-3.5, 3.5, 0, 6, 1, lit, 448, 384, (c) => {
      speckle(c, '#8d7fa8', ['#9a8cb4', '#83759e', '#a397bb'], 900);
      c.fillStyle = '#fff1d6';
      for (const x of [-1.1, 1.1]) c.fillRect(((x + 3.5) / 7) * 448 - 5, 40, 10, 200);
      c.fillStyle = '#ffd23f';
      for (const x of [6, 432]) c.fillRect(x, 0, 10, 384);
    });
    // Calçadão de ondas, à esquerda.
    ground(-7.4, -3.5, 0.14, 4, 1, lit, 256, 256, (c) => {
      speckle(c, '#fff3dc', ['#f3e2c4', '#fffaf0'], 500);
      c.fillStyle = '#5c4a78';
      for (const x0 of [20, 148]) {
        c.beginPath();
        for (let y = 0; y <= 256; y += 4) c.lineTo(x0 + 26 + Math.sin((y / 256) * Math.PI * 2) * 26, y);
        for (let y = 256; y >= 0; y -= 4) c.lineTo(x0 + 78 + Math.sin((y / 256) * Math.PI * 2) * 26, y);
        c.fill();
      }
    });
    ground(3.5, 6.6, 0.14, 3, 1, lit, 192, 192, (c) => {
      speckle(c, '#f0cfae', ['#e8c19c', '#f7dcc0'], 300);
      c.strokeStyle = '#d3a480';
      c.lineWidth = 4;
      c.strokeRect(0, 0, 96, 96);
      c.strokeRect(96, 96, 96, 96);
    });
    ground(-19, -7.4, 0.05, 9, 1, lit, 256, 256, (c) => speckle(c, '#ffdf9e', ['#f7cf86', '#ffebbd', '#efc27c'], 1200));
    ground(6.6, 90, 0.05, 10, 8, lit, 256, 256, (c) => speckle(c, '#7cc56a', ['#69b55c', '#92d47a', '#5da655'], 1300));
    const curb = flat({ color: 0xc9664f });
    for (const x of [-3.5, 3.5]) {
      const tex = tile(canvasTexture(8, 64, (c) => {
        c.fillStyle = '#fff1d6';
        c.fillRect(0, 0, 8, 32);
        c.fillStyle = '#ff7a5a';
        c.fillRect(0, 32, 8, 32);
      }), 1, LENGTH / 2);
      this.scrolling.push({ tex, len: 2, drift: 0 });
      this.root.add(strip(x - 0.14, x + 0.14, 0.17, lit(tex)));
      // Face do meio-fio: fecha o vão entre a rua e a calçada.
      this.root.add(strip(x - 0.4, x + 0.4, -0.01, curb));
    }

    // Mar: azul perto, dourado sob o sol, com reflexos em tracinhos.
    ground(-230, -18, 0, 26, 9, (map) => flat({ map }), 512, 512, (c) => {
      const g = c.createLinearGradient(0, 0, 512, 0);
      g.addColorStop(0, '#2d9fc0');
      g.addColorStop(0.5, '#38b2c8');
      g.addColorStop(1, '#2d9fc0');
      c.fillStyle = g;
      c.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 170; i++) {
        c.fillStyle = ['#ffe9b0', '#7fe0dc', '#ffc08a', '#2488ad'][i % 4];
        c.fillRect(Math.random() * 480, Math.random() * 508, 14 + Math.random() * 34, 4);
      }
    }, 1.6);
    this.foam = strip(-18.8, -17.2, 0.08, flat({ color: 0xfffaf0, transparent: true, opacity: 0.85 }));
    this.root.add(this.foam);

    this.placeProps();
  }

  private place(geo: THREE.BufferGeometry, x: number, at: number, { y = 0.1, rot = 0, scale = 1, kind = 'still' as Prop['kind'], material = solid as THREE.Material } = {}): void {
    const mesh = new THREE.Mesh(geo, material);
    mesh.position.set(x, y, 0);
    mesh.rotation.y = rot;
    mesh.scale.setScalar(scale);
    mesh.frustumCulled = false;
    this.root.add(mesh);
    this.props.push({ mesh, at, x, kind });
  }

  private placeProps(): void {
    const palms = [palm(1), palm(-0.7), palm(0.3)];
    const houses = HOUSES.map((_, i) => house(i));
    const umbrellas = [0xff5a4a, 0x2fa8d8, 0xff9ac0, 0xffb02e].map(umbrella);
    const bushes = [0, 1, 2].map(bush);
    const boats = [0xff5a4a, 0xffd23f, 0x7a5ac8].map(sailboat);
    const [flags, boards, sand, ipe] = [bunting(), surfboards(), castle(), tree()];
    for (let i = 0; i * 12 < LENGTH - 6; i++) this.place(palms[i % 3], -8.4 - (i % 2) * 0.7, i * 12.6 + 4, { rot: i * 1.3, scale: 0.95 + (i % 3) * 0.1 });
    for (let i = 0; i < 18; i++) this.place(houses[(i * 5) % 6], 11.5 + (i % 4 === 2 ? 1.2 : 0), i * 11.2);
    for (let i = 0; i < 18; i++) this.place(i % 3 === 0 ? ipe : bushes[i % 3], i % 3 === 0 ? 7.7 : 7.5, i * 11.2 + 5.4, { rot: i });
    for (let i = 0; i < 9; i++) this.place(flags, 0, i * 22.4 + 10, { material: solid2 });
    for (let i = 0; i < 13; i++) {
      const x = -11.6 - ((i * 7) % 5);
      if (i % 5 === 2) this.place(sand, x, i * 15.5 + 8);
      else if (i % 5 === 4) this.place(boards, x, i * 15.5 + 8, { rot: 0.3 });
      else this.place(umbrellas[i % 4], x, i * 15.5 + 8, { rot: i });
    }
    for (let i = 0; i < 5; i++) this.place(boats[i % 3], -34 - ((i * 17) % 40), i * 40 + 15, { y: -0.1, rot: 0.6 + i, scale: 1.5, kind: 'boat', material: solid2 });
  }

  /** `dist`: quanto já correu; `t`: relógio (s) para ondas e barcos. */
  update(dist: number, t: number, camera: THREE.Camera): void {
    this.skyMesh.position.copy(camera.position);
    for (const s of this.scrolling) s.tex.offset.y = ((dist + t * s.drift) / s.len) % 1;
    for (const p of this.props) {
      const ahead = (((p.at - dist) % LENGTH) + LENGTH) % LENGTH;
      p.mesh.position.z = NEAR - ahead;
      if (p.kind === 'boat') {
        p.mesh.position.y = -0.1 + Math.sin(t * 1.3 + p.at) * 0.15;
        p.mesh.rotation.z = Math.sin(t * 0.9 + p.at) * 0.06;
      }
    }
    this.foam.position.x = Math.sin(t * 0.8) * 0.5;
    // A rua serpenteia devagar.
    bend.value.set(Math.sin(dist / 140) * 0.0005, -0.0006);
  }
}
