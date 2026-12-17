import { LM, type Body, type Vec } from '../../pose/body';
import type { Difficulty } from '../../settings';

/**
 * Um braço: direção do ombro ao cotovelo e do cotovelo ao pulso, em graus.
 * 0 = para fora, 90 = para cima, -90 = para baixo, 180 = para dentro do corpo.
 */
export interface Arm {
  upper: number;
  fore: number;
  /** Mão perto do corpo: o detector erra mais o antebraço, então a folga é maior. */
  loose?: boolean;
}

/** Uma pose de braços, como aparece na tela (esquerda e direita da TELA). */
export interface ArmPose {
  name: string;
  /** Falado quando a pose aparece. */
  say: string;
  left: Arm;
  right: Arm;
}

const arm = (upper: number, fore: number, loose = false): Arm => ({ upper, fore, loose });
const both = (name: string, say: string, a: Arm): ArmPose => ({ name, say, left: a, right: a });

const SIMPLE: ArmPose[] = [
  both('Pra cima', 'Braços para cima!', arm(75, 80)),
  both('Avião', 'Abra os braços, como um avião!', arm(0, 0)),
  both('Forte', 'Mostre os músculos!', arm(0, 90)),
  both('Cintura', 'Mãos na cintura!', arm(-50, -130, true)),
  both('Cabeça', 'Mãos na cabeça!', arm(30, 135, true)),
];
const ONE_SIDED: ArmPose[] = [
  { name: 'Oi!', say: 'Dê um oi!', left: arm(-80, -80), right: arm(0, 90) },
  { name: 'Foguete', say: 'Um braço para cima, como um foguete!', left: arm(-80, -80), right: arm(80, 85) },
  { name: 'Curva', say: 'Avião fazendo curva!', left: arm(35, 35), right: arm(-35, -35) },
];
const TRICKY: ArmPose[] = [
  both('Espantalho', 'Espantalho! Mãos penduradas!', arm(0, -90)),
  { name: 'Egito', say: 'Dança do Egito! Uma mão para cima e outra para baixo!', left: arm(0, 90), right: arm(0, -90) },
  { name: 'Bule', say: 'Um bule! Uma mão na cintura e outra para cima!', left: arm(-50, -130, true), right: arm(0, 90) },
];

export const POSES: Record<Difficulty, ArmPose[]> = {
  easy: SIMPLE,
  medium: [...SIMPLE, ...ONE_SIDED],
  hard: [...SIMPLE, ...ONE_SIDED, ...TRICKY],
};

export const flip = (p: ArmPose): ArmPose => ({ ...p, left: p.right, right: p.left });

/** Direção na tela (y para baixo) de um ângulo de braço. `side`: -1 = esquerda da tela, 1 = direita. */
export function direction(deg: number, side: -1 | 1): Vec {
  const a = (deg * Math.PI) / 180;
  return { x: side * Math.cos(a), y: -Math.sin(a) };
}

/** Em dúvida (braço mal visto), não conta como certo, mas o limite é baixo. */
const MIN_VIS = 0.3;
const LOOSE_FACTOR = 1.5;
/** Com a folga maior, o cotovelo tem que estar mesmo dobrado (graus): braço caído não é mão na cintura. */
const LOOSE_MIN_BEND = 40;
/** Braço pedido mais para baixo que isso é só um braço solto: acertar não mostra que a criança tentou. */
const RESTING_BELOW = -60;

export const isResting = (a: Arm): boolean => a.upper < RESTING_BELOW;

/** Landmarks do braço que aparece em cada lado da tela: com espelho, o braço esquerdo fica à esquerda. */
export function armLandmarks(side: -1 | 1, mirror: boolean): [number, number, number] {
  return (side === -1) === mirror
    ? [LM.leftShoulder, LM.leftElbow, LM.leftWrist]
    : [LM.rightShoulder, LM.rightElbow, LM.rightWrist];
}

/** Diferença em graus entre o segmento a→b e o ângulo pedido. */
function angleError(a: Vec, b: Vec, deg: number, side: -1 | 1): number {
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  if (len < 1e-6) return 180;
  const d = direction(deg, side);
  const cos = ((b.x - a.x) * d.x + (b.y - a.y) * d.y) / len;
  return (Math.acos(Math.max(-1, Math.min(1, cos))) * 180) / Math.PI;
}

/** O braço desse lado da tela está na pose? `tolerance` em graus. */
export function armMatches(body: Body, target: Arm, side: -1 | 1, mirror: boolean, tolerance: number): boolean {
  const [s, e, w] = armLandmarks(side, mirror).map((i) => body[i]);
  if (s.v < MIN_VIS || e.v < MIN_VIS || w.v < MIN_VIS) return false;
  if (target.loose) {
    const bend = Math.abs(Math.atan2((e.x - s.x) * (w.y - e.y) - (e.y - s.y) * (w.x - e.x), (e.x - s.x) * (w.x - e.x) + (e.y - s.y) * (w.y - e.y)));
    if ((bend * 180) / Math.PI < LOOSE_MIN_BEND) return false;
  }
  const k = target.loose ? LOOSE_FACTOR : 1;
  return angleError(s, e, target.upper, side) <= tolerance * k && angleError(e, w, target.fore, side) <= tolerance * k;
}
