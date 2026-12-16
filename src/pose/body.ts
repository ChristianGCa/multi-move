import type { NormalizedLandmark } from '@mediapipe/tasks-vision';

/** Ponto de uma pose em pixels do frame da câmera, já na orientação exibida (espelhada ou não). */
export interface Point {
  x: number;
  y: number;
  /** Profundidade relativa ao quadril, na mesma escala de x (menor = mais perto da câmera). */
  z: number;
  /** Visibilidade estimada pelo MediaPipe (0–1). */
  v: number;
}

export interface Vec {
  x: number;
  y: number;
}

/** Os 33 landmarks do MediaPipe Pose, em pixels do frame exibido. */
export type Body = Point[];

/** Índices dos landmarks usados no jogo. "left"/"right" são do ponto de vista da pessoa. */
export const LM = {
  nose: 0,
  leftEye: 2,
  rightEye: 5,
  leftEar: 7,
  rightEar: 8,
  leftShoulder: 11,
  rightShoulder: 12,
  leftElbow: 13,
  rightElbow: 14,
  leftWrist: 15,
  rightWrist: 16,
  leftPinky: 17,
  rightPinky: 18,
  leftIndex: 19,
  rightIndex: 20,
  leftHip: 23,
  rightHip: 24,
  leftKnee: 25,
  rightKnee: 26,
  leftAnkle: 27,
  rightAnkle: 28,
} as const;

/**
 * Converte landmarks normalizados (0–1, imagem original da câmera) em pixels
 * do frame exibido. Pixels mantêm a proporção, então distâncias em x e y são
 * comparáveis (importante para medir tudo em shoulderWidth).
 */
export function toBody(landmarks: NormalizedLandmark[], frameW: number, frameH: number, mirror: boolean): Body {
  return landmarks.map((lm) => ({
    x: (mirror ? 1 - lm.x : lm.x) * frameW,
    y: lm.y * frameH,
    z: lm.z * frameW,
    v: lm.visibility ?? 1,
  }));
}

export const dist = (a: Vec, b: Vec): number => Math.hypot(a.x - b.x, a.y - b.y);

export const isVisible = (p: Point, min = 0.5): boolean => p.v >= min;

/** Distância entre os ombros, ou null se algum ombro não estiver visível. */
export function shoulderWidth(body: Body, minVisibility = 0.5): number | null {
  const l = body[LM.leftShoulder];
  const r = body[LM.rightShoulder];
  if (!isVisible(l, minVisibility) || !isVisible(r, minVisibility)) return null;
  return dist(l, r);
}

/** Centro do corpo: meio dos ombros; na falta deles, o nariz; senão a média do tronco visível. */
export function bodyCenter(body: Body): Vec | null {
  const l = body[LM.leftShoulder];
  const r = body[LM.rightShoulder];
  if (isVisible(l) && isVisible(r)) return { x: (l.x + r.x) / 2, y: (l.y + r.y) / 2 };
  const nose = body[LM.nose];
  if (isVisible(nose)) return { x: nose.x, y: nose.y };
  let x = 0;
  let y = 0;
  let n = 0;
  for (let i = 0; i <= LM.rightHip && i < body.length; i++) {
    if (!isVisible(body[i])) continue;
    x += body[i].x;
    y += body[i].y;
    n++;
  }
  return n ? { x: x / n, y: y / n } : null;
}
