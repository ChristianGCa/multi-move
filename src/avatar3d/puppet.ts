import * as THREE from 'three';
import type { Rig, Vec3 } from '../avatar/rig';
import { palette } from '../theme/palette';

// ---------- Materiais e geometrias compartilhados ----------

/** Rampa de 3 tons com filtro "nearest": sombreamento em degraus, estilo desenho/retrô. */
const toonRamp = (() => {
  const tex = new THREE.DataTexture(new Uint8Array([90, 175, 255]), 3, 1, THREE.RedFormat);
  tex.minFilter = tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
})();

const toonCache = new Map<number, THREE.MeshToonMaterial>();
export function toon(color: number): THREE.MeshToonMaterial {
  let m = toonCache.get(color);
  if (!m) toonCache.set(color, (m = new THREE.MeshToonMaterial({ color, gradientMap: toonRamp })));
  return m;
}

const glowCache = new Map<number, THREE.MeshBasicMaterial>();
/** Material sem sombra (luzes, telas de LED, olhos de robô). */
export function glow(color: number): THREE.MeshBasicMaterial {
  let m = glowCache.get(color);
  if (!m) glowCache.set(color, (m = new THREE.MeshBasicMaterial({ color })));
  return m;
}

/** Contorno por "casca invertida": cópia um pouco maior, só com as faces de trás, em tinta escura. */
const OUTLINE = new THREE.MeshBasicMaterial({ color: palette.ink, side: THREE.BackSide });

// Poucos polígonos de propósito: combina com o visual retrô.
export const GEO = {
  sphere: new THREE.SphereGeometry(1, 14, 10),
  cylinder: new THREE.CylinderGeometry(1, 1, 1, 10),
  box: new THREE.BoxGeometry(1, 1, 1),
  cone: new THREE.ConeGeometry(1, 1, 10),
  /** Meio anel (∩): olho fechado de alegria, "^". */
  arc: new THREE.TorusGeometry(1, 0.28, 5, 10, Math.PI),
};

export const hex = (css: string): number => parseInt(css.slice(1), 16);
export const INK = hex(palette.ink);

type V3 = [number, number, number];

interface Options {
  rot?: V3;
  /** Espessura do contorno (fração do tamanho). 0 = sem contorno. */
  outline?: number;
  parent?: THREE.Object3D;
}

/** Estado animado do rosto e dos enfeites, preenchido por cada personagem. */
export interface Anim {
  /** Olhos: fecham ao piscar. */
  eyes: THREE.Object3D[];
  /** Só aparecem quando feliz (língua, dentes…) ou só quando não está. */
  happy: THREE.Object3D[];
  normal: THREE.Object3D[];
  /** Peças que balançam sozinhas (orelhas, antenas). */
  wobble: { obj: THREE.Object3D; axis: 'x' | 'y' | 'z'; base: number; amp: number; speed: number; phase: number }[];
  /** Peças que giram para abrir quando feliz (bico). */
  open: { obj: THREE.Object3D; axis: 'x' | 'y' | 'z'; closed: number; opened: number }[];
  /** Luzes que piscam entre duas cores. */
  lights: { mesh: THREE.Mesh; colors: [number, number]; period: number }[];
}

/** Ferramentas para montar a cabeça e o peito de um personagem (cabeça de raio 1, olhando para +z). */
export class Kit {
  constructor(
    readonly parent: THREE.Object3D,
    readonly anim: Anim,
  ) {}

  part(geo: THREE.BufferGeometry, mat: number | THREE.Material, pos: V3, scale: V3 | number, opts: Options = {}): THREE.Mesh {
    const mesh = new THREE.Mesh(geo, typeof mat === 'number' ? toon(mat) : mat);
    mesh.position.set(...pos);
    if (typeof scale === 'number') mesh.scale.setScalar(scale);
    else mesh.scale.set(...scale);
    if (opts.rot) mesh.rotation.set(...opts.rot);
    const o = opts.outline ?? 0.12;
    if (o > 0) addOutline(mesh, o, geo === GEO.cylinder);
    (opts.parent ?? this.parent).add(mesh);
    return mesh;
  }

  /** Grupo de articulação (o que for colocado nele gira em torno de `pos`). */
  pivot(pos: V3, parent: THREE.Object3D = this.parent): THREE.Group {
    const g = new THREE.Group();
    g.position.set(...pos);
    parent.add(g);
    return g;
  }

  /** Olho de desenho: branco grande com pupila; feliz, vira um "^". */
  eye(pos: V3, size: number, { white = 0xffffff, pupil = INK, rotY = 0 } = {}): THREE.Group {
    const g = this.pivot(pos);
    g.rotation.y = rotY;
    const open = this.pivot([0, 0, 0], g);
    this.part(GEO.sphere, white, [0, 0, 0], [size * 0.8, size, size * 0.45], { parent: open, outline: 0.18 });
    this.part(GEO.sphere, pupil, [0, -size * 0.1, size * 0.32], [size * 0.42, size * 0.5, size * 0.2], { parent: open, outline: 0 });
    this.part(GEO.sphere, glow(0xffffff), [-size * 0.15, size * 0.15, size * 0.45], size * 0.12, { parent: open, outline: 0 });
    const happy = this.part(GEO.arc, glow(INK), [0, -size * 0.2, size * 0.3], [size * 0.6, size * 0.6, size * 0.6], { parent: g, outline: 0 });
    this.anim.normal.push(open);
    this.anim.happy.push(happy);
    this.anim.eyes.push(g);
    return g;
  }

  wobble(obj: THREE.Object3D, axis: 'x' | 'y' | 'z', amp: number, speed = 1, phase = 0): void {
    this.anim.wobble.push({ obj, axis, base: obj.rotation[axis], amp, speed, phase });
  }
}

function addOutline(mesh: THREE.Mesh, thickness: number, cylinder: boolean): void {
  const shell = new THREE.Mesh(mesh.geometry, OUTLINE);
  const f = 1 + thickness;
  shell.scale.set(f, cylinder ? 1 : f, f);
  mesh.add(shell);
}

// ---------- Corpo articulado ----------

/** Aparência de um personagem: cores do corpo e como montar cabeça e peito. */
export interface Look {
  skin: number;
  hand: number;
  foot: number;
  /** Cor do tronco, ou 'shirt' para camiseta na cor do jogador. */
  torso: number | 'shirt';
  torsoBox?: boolean;
  /** Grossura de braços e pernas, em múltiplos da largura dos ombros. */
  armR?: number;
  legR?: number;
  /** Cauda (cor) que balança atrás do quadril. */
  tail?: number;
  head(kit: Kit, shirt: number): void;
  chest?(kit: Kit, shirt: number): void;
}

interface Arm {
  upper: THREE.Mesh;
  fore: THREE.Mesh;
  shoulder: THREE.Mesh;
  elbow: THREE.Mesh;
  hand: THREE.Mesh;
}

interface Leg {
  thigh: THREE.Mesh;
  shin: THREE.Mesh;
  knee: THREE.Mesh;
  foot: THREE.Mesh;
}

const UP = new THREE.Vector3(0, 1, 0);
/** Grossura máxima do corpo, em raios de cabeça (numa criança, ombros ≈ 3,3 raios de cabeça). */
const BODY_PER_HEAD = 3.3;
const tmp = new THREE.Vector3();

/** Pixels da camada (y para baixo, z para dentro) → mundo do Three.js (y para cima, z para fora). */
const world = (p: Vec3, out = new THREE.Vector3()) => out.set(p.x, -p.y, -p.z);

function segment(mesh: THREE.Mesh, a: THREE.Vector3, b: THREE.Vector3, r: number): void {
  tmp.subVectors(b, a);
  const len = tmp.length() || 1e-3;
  mesh.position.addVectors(a, b).multiplyScalar(0.5);
  mesh.scale.set(r, len, r);
  mesh.quaternion.setFromUnitVectors(UP, tmp.divideScalar(len));
}

function joint(mesh: THREE.Mesh, p: THREE.Vector3, r: number): void {
  mesh.position.copy(p);
  mesh.scale.setScalar(r);
}

/** Um personagem montado: recebe o rig a cada frame e posiciona todas as peças. */
export class Puppet {
  readonly root = new THREE.Group();
  private readonly torsoPivot = new THREE.Group();
  private readonly torsoYaw = new THREE.Group();
  private readonly torsoBody: THREE.Mesh;
  private readonly head = new THREE.Group();
  private readonly neck: THREE.Mesh;
  private readonly arms: Arm[] = [];
  private readonly legs: Leg[] = [];
  private readonly tail: THREE.Mesh[] = [];
  private readonly anim: Anim = { eyes: [], happy: [], normal: [], wobble: [], open: [], lights: [] };
  private readonly eyeBaseY = new Map<THREE.Object3D, number>();

  constructor(private readonly look: Look, shirt: number) {
    const kit = new Kit(this.root, this.anim);
    const torsoColor = look.torso === 'shirt' ? shirt : look.torso;
    const limb = (color: number, cyl = false) => kit.part(cyl ? GEO.cylinder : GEO.sphere, color, [0, 0, 0], 1, { outline: cyl ? 0.3 : 0.2 });

    // Pernas primeiro (ficam atrás do tronco na ordem de criação; a profundidade decide o resto).
    for (let i = 0; i < 2; i++) {
      this.legs.push({
        thigh: limb(look.skin, true),
        shin: limb(look.skin, true),
        knee: limb(look.skin),
        foot: limb(look.foot),
      });
    }

    this.root.add(this.torsoPivot);
    this.torsoPivot.add(this.torsoYaw);
    this.torsoBody = kit.part(look.torsoBox ? GEO.box : GEO.sphere, torsoColor, [0, 0, 0], 1, {
      parent: this.torsoYaw,
      outline: look.torsoBox ? 0.06 : 0.08,
    });
    look.chest?.(new Kit(this.torsoBody, this.anim), shirt);

    this.neck = limb(look.skin, true);
    for (let i = 0; i < 2; i++) {
      this.arms.push({
        upper: limb(look.skin, true),
        fore: limb(look.skin, true),
        shoulder: limb(look.skin),
        elbow: limb(look.skin),
        hand: limb(look.hand),
      });
    }
    if (look.tail !== undefined) for (let i = 0; i < 6; i++) this.tail.push(limb(look.tail));

    this.root.add(this.head);
    look.head(new Kit(this.head, this.anim), shirt);
    for (const e of this.anim.eyes) this.eyeBaseY.set(e, e.scale.y);
  }

  update(rig: Rig, time: number, blink: boolean): void {
    const u = rig.unit;
    // Grossura das peças: pela largura dos ombros, mas no máximo proporcional à cabeça.
    // De perto, os ombros saem do quadro e a medida deles incha; a da cabeça é confiável.
    const t = Math.min(u, rig.headR * BODY_PER_HEAD);
    const armR = (this.look.armR ?? 0.15) * t;
    const legR = (this.look.legR ?? 0.17) * t;
    const [ls, rs] = rig.shoulders.map((p) => world(p));
    const [lh, rh] = rig.hips.map((p) => world(p));
    const sMid = new THREE.Vector3().addVectors(ls, rs).multiplyScalar(0.5);
    const hMid = new THREE.Vector3().addVectors(lh, rh).multiplyScalar(0.5);

    // Tronco: entre ombros e quadril, inclinado junto e girando com a profundidade dos ombros.
    const up = new THREE.Vector3().subVectors(sMid, hMid);
    const len = up.length() || u;
    this.torsoPivot.position.addVectors(sMid, hMid).multiplyScalar(0.5);
    this.torsoPivot.position.y += len * 0.04;
    this.torsoPivot.rotation.z = Math.atan2(up.y, up.x) - Math.PI / 2;
    this.torsoYaw.rotation.y = -rig.yaw;
    // A largura do tronco acompanha os ombros de verdade; a profundidade, a grossura.
    if (this.look.torsoBox) this.torsoBody.scale.set(u * 1.1, len * 1.1, t * 0.65);
    else this.torsoBody.scale.set(u * 0.55, len * 0.6, t * 0.4);

    // Cabeça: vira para onde a criança olha (é aqui que o 3D aparece).
    const head = world(rig.head);
    segment(this.neck, sMid, head, t * 0.16);
    this.head.position.copy(head);
    this.head.position.z += t * 0.1;
    this.head.rotation.set(rig.gaze.y * 0.45, rig.gaze.x * 0.75, -rig.tilt);
    this.head.scale.setScalar(rig.headR);

    // Braços um pouco à frente do tronco, para não sumirem dentro dele.
    rig.shoulders.forEach((_, i) => {
      const a = this.arms[i];
      const s = world(rig.shoulders[i]);
      const e = world(rig.elbows[i]);
      const h = world(rig.hands[i]);
      for (const p of [s, e, h]) p.z += t * 0.15;
      segment(a.upper, s, e, armR);
      segment(a.fore, e, h, armR);
      joint(a.shoulder, s, armR * 1.15);
      joint(a.elbow, e, armR);
      joint(a.hand, h, t * 0.2);
    });

    // Pernas: as de verdade, ou perninhas curtas quando não aparecem.
    [lh, rh].forEach((hip, i) => {
      const leg = this.legs[i];
      const knee = rig.knees ? world(rig.knees[i]) : hip.clone().add(new THREE.Vector3(0, -0.28 * t, 0));
      const ankle = rig.ankles ? world(rig.ankles[i]) : hip.clone().add(new THREE.Vector3(0, -0.6 * t, 0));
      segment(leg.thigh, hip, knee, legR);
      segment(leg.shin, knee, ankle, legR);
      joint(leg.knee, knee, legR);
      leg.foot.position.copy(ankle).add(new THREE.Vector3(0, -0.04 * t, 0.12 * t));
      leg.foot.scale.set(t * 0.22, t * 0.13, t * 0.3);
    });

    // Cauda balançando atrás do quadril.
    const side = Math.sign(rs.x - ls.x) || 1;
    this.tail.forEach((m, i) => {
      const k = i + 1;
      const swing = Math.sin(time / 320 - k * 0.5) * 0.12 * t * k;
      m.position.set(hMid.x + side * (0.18 * t * k + swing), hMid.y + 0.1 * t + 0.03 * t * k * k, hMid.z - 0.45 * t);
      m.scale.setScalar(t * (0.13 - k * 0.008));
    });

    this.animate(time, blink, rig.armsUp);
  }

  private animate(t: number, blink: boolean, happy: boolean): void {
    const a = this.anim;
    for (const e of a.eyes) e.scale.y = (this.eyeBaseY.get(e) ?? 1) * (blink ? 0.12 : 1);
    for (const o of a.happy) o.visible = happy;
    for (const o of a.normal) o.visible = !happy;
    for (const w of a.wobble) w.obj.rotation[w.axis] = w.base + Math.sin((t / 1000) * w.speed * Math.PI * 2 + w.phase) * w.amp;
    for (const o of a.open) o.obj.rotation[o.axis] = happy ? o.opened : o.closed;
    for (const l of a.lights) l.mesh.material = glow(l.colors[Math.floor(t / l.period) % 2]);
  }

  dispose(): void {
    // Geometrias e materiais são compartilhados entre personagens: nada a liberar aqui.
    this.root.removeFromParent();
  }
}
