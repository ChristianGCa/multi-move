import { LM, isVisible, type Body, type Point } from '../pose/body';

/** Ponto com profundidade (z: menor = mais perto da câmera, mesma escala de x). */
export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/** Pose simplificada para animar um personagem. Pares são [esquerda, direita] da pessoa. */
export interface Rig {
  /** Unidade de escala (largura dos ombros). */
  unit: number;
  head: Vec3;
  headR: number;
  /** Inclinação da cabeça (giro no plano da tela), em radianos. */
  tilt: number;
  /** Para onde a pessoa olha (-1 a 1): vira a cabeça do personagem. */
  gaze: { x: number; y: number };
  /**
   * Giro do tronco em torno do eixo vertical, em radianos, pela profundidade dos ombros.
   * Positivo = o ombro do lado direito da tela vem para a frente.
   */
  yaw: number;
  shoulders: [Vec3, Vec3];
  elbows: [Vec3, Vec3];
  hands: [Vec3, Vec3];
  hips: [Vec3, Vec3];
  /** null quando as pernas não aparecem: o personagem ganha perninhas curtas. */
  knees: [Vec3, Vec3] | null;
  ankles: [Vec3, Vec3] | null;
  /** Os dois braços acima da cabeça: o personagem comemora. */
  armsUp: boolean;
}

/** Grossura máxima do corpo, em raios de cabeça (numa criança, ombros ≈ 3,3 raios de cabeça). */
export const BODY_PER_HEAD = 3.3;

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
const mid = (a: Vec3, b: Vec3): Vec3 => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 });
const add = (a: Vec3, x: number, y: number, z = 0): Vec3 => ({ x: a.x + x, y: a.y + y, z: a.z + z });
const vis = (p: Point) => isVisible(p, 0.5);
const v3 = (p: Point): Vec3 => ({ x: p.x, y: p.y, z: p.z });

/**
 * Raio da cabeça = distância entre as orelhas × HEAD_FROM_EARS: fica do tamanho
 * da cabeça de verdade, cobrindo o rosto da criança. Mede pela própria cabeça e
 * não pelos ombros: de perto, os ombros saem do quadro e a medida deles incha.
 */
const HEAD_FROM_EARS = 0.62;
/** Sem orelhas visíveis: distância entre os olhos × isto. */
const HEAD_FROM_EYES = 1.4;
/** Sem rosto visível: raio em múltiplos da largura dos ombros. */
const HEAD_R_DEFAULT = 0.35;
/** Teto de segurança (em ombros), para um rosto mal detectado não virar uma cabeça gigante. */
const HEAD_R_MAX = 0.45;
/** Ângulo máximo de inclinação da cabeça (evita giros estranhos quando os olhos somem). */
const MAX_TILT = 0.6;
const MAX_YAW = 0.9;
/** A profundidade do MediaPipe é ruidosa: usa só uma parte e limita o quanto mãos e cotovelos saem do corpo. */
const DEPTH_GAIN = 0.6;
const MAX_DEPTH = 1.2;

/**
 * Monta o rig a partir do corpo detectado (pixels do frame). O que não está
 * visível ganha uma posição de repouso, para o personagem nunca "quebrar".
 * As profundidades saem relativas ao meio dos ombros.
 * `headR0` (opcional) é o raio estável da cabeça (HeadTracker): sem ele, mede neste quadro.
 */
export function buildRig(body: Body, unit: number, headR0?: number): Rig | null {
  const u = unit;
  const nose = body[LM.nose];
  const shouldersOk = vis(body[LM.leftShoulder]) && vis(body[LM.rightShoulder]);
  let ls = v3(body[LM.leftShoulder]);
  let rs = v3(body[LM.rightShoulder]);
  if (!shouldersOk) {
    if (!vis(nose)) return null;
    // Só o rosto aparece: ombros estimados abaixo do nariz.
    ls = add(v3(nose), -u / 2, 0.7 * u);
    rs = add(v3(nose), u / 2, 0.7 * u);
  }
  const neck = mid(ls, rs);
  const z0 = neck.z;
  // Profundidade relativa ao pescoço, amortecida e limitada.
  const depth = (p: Vec3): Vec3 => ({ ...p, z: clamp((p.z - z0) * DEPTH_GAIN, -MAX_DEPTH * u, MAX_DEPTH * u) });
  // Para que lado da tela fica o ombro esquerdo (depende do espelhamento).
  const outL = Math.sign(ls.x - rs.x) || -1;

  const [a, b] = ls.x < rs.x ? [ls, rs] : [rs, ls];
  const yaw = shouldersOk ? clamp(Math.atan2(-(b.z - a.z) * DEPTH_GAIN, b.x - a.x), -MAX_YAW, MAX_YAW) : 0;

  // Cabeça: tamanho e posição medidos pelo próprio rosto.
  const le = body[LM.leftEar];
  const re = body[LM.rightEar];
  const earsOk = vis(le) && vis(re);
  const earMid = mid(v3(le), v3(re));
  const eyesOk = vis(body[LM.leftEye]) && vis(body[LM.rightEye]);
  // Distância 3D (com a profundidade): a cabeça não encolhe quando a criança vira o rosto.
  const dist3 = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y, (a.z - b.z) * DEPTH_GAIN);
  const measured = earsOk
    ? dist3(le, re) * HEAD_FROM_EARS
    : eyesOk
      ? dist3(body[LM.leftEye], body[LM.rightEye]) * HEAD_FROM_EYES
      : HEAD_R_DEFAULT * u;
  const headR = headR0 ?? Math.min(measured, HEAD_R_MAX * u);

  let head: Vec3;
  if (earsOk) head = add(earMid, 0, -0.15 * headR);
  else if (vis(nose)) head = add(v3(nose), 0, -0.3 * headR);
  else head = add(neck, 0, -2 * headR);
  // Não deixa a cabeça afundar no tronco.
  head.y = Math.min(head.y, neck.y - 1.15 * headR);
  head.z = z0;

  let tilt = 0;
  const eyeA = body[LM.leftEye];
  const eyeB = body[LM.rightEye];
  if (eyesOk) {
    const [l, r] = eyeA.x < eyeB.x ? [eyeA, eyeB] : [eyeB, eyeA];
    tilt = clamp(Math.atan2(r.y - l.y, r.x - l.x), -MAX_TILT, MAX_TILT);
  }

  const gaze =
    earsOk && vis(nose)
      ? {
          x: clamp((nose.x - earMid.x) / (0.7 * headR), -1, 1),
          y: clamp((nose.y - earMid.y - 0.2 * headR) / (0.6 * headR), -1, 1),
        }
      : { x: 0, y: 0 };

  // Braços: cotovelo e mão visíveis ou, senão, pendurados ao lado do corpo.
  const arm = (sh: Vec3, elI: number, wrI: number, idxI: number, pinI: number, out: number): [Vec3, Vec3] => {
    const el = body[elI];
    const wr = body[wrI];
    const elbow = shouldersOk && vis(el) ? depth(v3(el)) : add({ ...sh, z: 0 }, out * 0.2 * u, 0.6 * u);
    if (!(shouldersOk && vis(el) && vis(wr))) return [elbow, add(elbow, out * 0.05 * u, 0.55 * u)];
    // Mão = média de pulso, indicador e mindinho (o mesmo ponto que o jogo usa para tocar).
    const pts = [wr, body[idxI], body[pinI]].filter(vis);
    const n = pts.length;
    const hand = pts.reduce((acc, p) => ({ x: acc.x + p.x / n, y: acc.y + p.y / n, z: acc.z + p.z / n }), { x: 0, y: 0, z: 0 });
    return [elbow, depth(hand)];
  };
  const [elL, handL] = arm(ls, LM.leftElbow, LM.leftWrist, LM.leftIndex, LM.leftPinky, outL);
  const [elR, handR] = arm(rs, LM.rightElbow, LM.rightWrist, LM.rightIndex, LM.rightPinky, -outL);

  // Quadril e pernas (sem profundidade: o MediaPipe chuta muito quando estão longe).
  const flat = (p: Point): Vec3 => ({ x: p.x, y: p.y, z: 0 });
  const lh = body[LM.leftHip];
  const rh = body[LM.rightHip];
  const hipsOk = vis(lh) && vis(rh);
  const hips: [Vec3, Vec3] = hipsOk
    ? [flat(lh), flat(rh)]
    : [add({ ...ls, z: 0 }, -outL * 0.08 * u, 1.5 * u), add({ ...rs, z: 0 }, outL * 0.08 * u, 1.5 * u)];
  const kl = body[LM.leftKnee];
  const kr = body[LM.rightKnee];
  const legsOk = hipsOk && vis(kl) && vis(kr);
  const al = body[LM.leftAnkle];
  const ar = body[LM.rightAnkle];
  const knees: [Vec3, Vec3] | null = legsOk ? [flat(kl), flat(kr)] : null;
  const ankles: [Vec3, Vec3] | null =
    legsOk && knees
      ? [vis(al) ? flat(al) : add(knees[0], 0, 0.8 * u), vis(ar) ? flat(ar) : add(knees[1], 0, 0.8 * u)]
      : null;

  const armsUp =
    shouldersOk && vis(body[LM.leftWrist]) && vis(body[LM.rightWrist]) && vis(nose) &&
    body[LM.leftWrist].y < nose.y && body[LM.rightWrist].y < nose.y;

  const flatShoulder = (p: Vec3): Vec3 => ({ ...p, z: 0 });
  return {
    unit: u,
    head: { ...head, z: 0 },
    headR,
    tilt,
    gaze,
    yaw,
    shoulders: [flatShoulder(ls), flatShoulder(rs)],
    elbows: [elL, elR],
    hands: [handL, handR],
    hips,
    knees,
    ankles,
    armsUp,
  };
}

/** Leva o rig para outro sistema de coordenadas (escala uniforme `k` + deslocamento em x/y). */
export function mapRig(rig: Rig, f: (v: { x: number; y: number }) => { x: number; y: number }, k: number): Rig {
  const m = (p: Vec3): Vec3 => ({ ...f(p), z: p.z * k });
  const pair = (p: [Vec3, Vec3]): [Vec3, Vec3] => [m(p[0]), m(p[1])];
  return {
    ...rig,
    unit: rig.unit * k,
    headR: rig.headR * k,
    head: m(rig.head),
    shoulders: pair(rig.shoulders),
    elbows: pair(rig.elbows),
    hands: pair(rig.hands),
    hips: pair(rig.hips),
    knees: rig.knees && pair(rig.knees),
    ankles: rig.ankles && pair(rig.ankles),
  };
}
