import { LM, dist, type Body } from './body';

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Medidas de um jogador, em pixels do frame exibido (PRD §4.3). */
export interface Calibration {
  /** Distância entre os ombros: a unidade de escala de todo o jogo. */
  shoulderWidth: number;
  /** Área que as mãos alcançam com os braços para cima e abertos. */
  reachBox: Box;
  /** Posição horizontal de repouso. */
  homeX: number;
}

export const CALIBRATION_MIN_VISIBILITY = 0.6;
/** Ombros ocupando mais que isso da largura da imagem = muito perto. */
export const TOO_CLOSE_RATIO = 0.45;

const REQUIRED = [
  LM.nose,
  LM.leftShoulder,
  LM.rightShoulder,
  LM.leftElbow,
  LM.rightElbow,
  LM.leftWrist,
  LM.rightWrist,
];

export type PoseIssue = 'notVisible' | 'tooClose' | 'wrongSide' | 'armsDown';

/**
 * Confere se o jogador está na pose de calibração (braços para cima, parte
 * de cima do corpo visível). Retorna o problema mais importante, ou null se está tudo certo.
 */
export function checkCalibrationPose(
  body: Body | null,
  slot: number,
  playerCount: number,
  frameW: number,
): PoseIssue | null {
  if (!body) return 'notVisible';
  const l = body[LM.leftShoulder];
  const r = body[LM.rightShoulder];
  if (l.v >= 0.5 && r.v >= 0.5 && dist(l, r) > TOO_CLOSE_RATIO * frameW) return 'tooClose';
  if (REQUIRED.some((i) => body[i].v < CALIBRATION_MIN_VISIBILITY)) return 'notVisible';
  if (playerCount === 2) {
    const onLeft = (l.x + r.x) / 2 < frameW / 2;
    if (onLeft !== (slot === 0)) return 'wrongSide';
  }
  const noseY = body[LM.nose].y;
  if (body[LM.leftWrist].y >= noseY || body[LM.rightWrist].y >= noseY) return 'armsDown';
  return null;
}

const median = (values: number[]): number => {
  const s = [...values].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/** Junta amostras durante a pose de calibração e tira medianas (robusto a frames ruins). */
export class CalibrationSampler {
  private sw: number[] = [];
  private arm: number[] = [];
  private cx: number[] = [];
  private shoulderY: number[] = [];
  private top: number[] = [];

  get size(): number {
    return this.sw.length;
  }

  add(body: Body): void {
    const ls = body[LM.leftShoulder];
    const rs = body[LM.rightShoulder];
    const armL = dist(ls, body[LM.leftElbow]) + dist(body[LM.leftElbow], body[LM.leftWrist]);
    const armR = dist(rs, body[LM.rightElbow]) + dist(body[LM.rightElbow], body[LM.rightWrist]);
    this.sw.push(dist(ls, rs));
    this.arm.push((armL + armR) / 2);
    this.cx.push((ls.x + rs.x) / 2);
    this.shoulderY.push((ls.y + rs.y) / 2);
    this.top.push(Math.min(body[LM.leftWrist].y, body[LM.rightWrist].y));
  }

  reset(): void {
    this.sw = [];
    this.arm = [];
    this.cx = [];
    this.shoulderY = [];
    this.top = [];
  }

  /** `minX`/`maxX` limitam o alcance (em 2P, a metade da tela do jogador). */
  result(frameW: number, frameH: number, minX = 0, maxX = frameW): Calibration {
    const sw = median(this.sw);
    const arm = median(this.arm);
    const cx = median(this.cx);
    const sy = median(this.shoulderY);
    // Braços abertos alcançam meio ombro + um braço para cada lado; para baixo, até a altura do quadril.
    const left = Math.max(minX, cx - sw / 2 - arm);
    const right = Math.min(maxX, cx + sw / 2 + arm);
    const top = Math.max(0, Math.min(median(this.top), sy - arm));
    const bottom = Math.min(frameH, sy + arm);
    return {
      shoulderWidth: sw,
      reachBox: { x: left, y: top, w: right - left, h: bottom - top },
      homeX: cx,
    };
  }
}
