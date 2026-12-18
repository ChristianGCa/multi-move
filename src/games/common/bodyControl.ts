import { LM, isVisible, type Body, type Point } from '../../pose/body';
import type { Player } from '../../pose/tracking';
import { playerUnit } from './hands';

// Todas as medidas em SW (shoulderWidth do jogador).

/** Esquerda, meio ou direita (do ponto de vista da criança). */
export type Side = -1 | 0 | 1;

/** Andar isso para o lado troca de pista; para voltar ao meio, basta chegar perto dele. */
export const LANE_ENTER = 0.55;
const LANE_LEAVE = 0.33;
/** Pulo: cabeça e ombros sobem isso acima da altura normal… */
const JUMP_RISE = 0.2;
/** …depressa (subida nos últimos JUMP_WINDOW_MS): ficar na ponta dos pés não conta. */
const JUMP_BURST = 0.13;
const JUMP_WINDOW_MS = 170;
/** Só pula de novo depois de descer. */
const JUMP_REARM = 0.1;
const JUMP_COOLDOWN_MS = 400;
/** Agachar: cabeça e ombros descem isso abaixo da altura normal… */
const DUCK_DROP = 0.22;
/** …depressa (descida nos últimos DUCK_WINDOW_MS): curvar o tronco devagar não conta. */
const DUCK_BURST = 0.1;
const DUCK_WINDOW_MS = 300;
/** Levantou: voltou a menos disso da altura normal. */
const DUCK_RELEASE = 0.1;
/** Agachado por mais que isso: a altura normal recomeça (a criança sentou, ou a câmera mexeu). */
const DUCK_MAX_MS = 4000;
/** Braços para cima: o pulso acima do nariz por pelo menos isso. */
const HAND_ABOVE_NOSE = 0.1;
/** Pulso fora do quadro (saiu pelo topo): vale o cotovelo acima do ombro por isso. */
const ELBOW_ABOVE_SHOULDER = 0.3;
/** Visibilidade mínima das mãos (baixa: em dúvida, a criança ganha). */
const HAND_VISIBILITY = 0.3;
/** A altura normal é a mediana deste período: acompanha a criança que chega perto ou se afasta. */
const BASELINE_MS = 1400;
const MIN_SAMPLES = 5;

interface Sample {
  t: number;
  shoulders: number;
  /** null quando o rosto não aparece. */
  nose: number | null;
}

interface Height {
  shoulders: number;
  nose: number | null;
}

export interface BodyMove {
  /** Só vem quando a criança muda de zona (assim o teclado também pode mandar). */
  lane: Side | null;
  jump: boolean;
  /** Estados (valem enquanto durarem). */
  duck: boolean;
  armsUp: boolean;
}

const median = (v: number[]): number => {
  const s = [...v].sort((a, b) => a - b);
  return s[s.length >> 1];
};

/**
 * Lê o corpo como um controle: onde a criança está (esquerda, meio, direita),
 * quando ela pula, se está agachada e se está de braços para cima. Só usa a
 * parte de cima do corpo, então funciona sem ver as pernas.
 */
export class BodyControl {
  /** Deslocamento para a direita da criança, em SW. */
  offset = 0;
  ducking = false;
  armsUp = false;
  private zone: Side = 0;
  private last: Body | null = null;
  private history: Sample[] = [];
  private armed = true;
  private lastJump = -Infinity;
  private duckedAt = 0;
  /** Altura normal congelada enquanto está agachada. */
  private frozen: Height | null = null;

  constructor(
    private readonly player: Player,
    private readonly mirror: boolean,
    private readonly frameW: number,
  ) {}

  update(now: number): BodyMove {
    const p = this.player;
    const body = p.isPresent(now) ? p.body : null;
    if (!body) {
      this.history = [];
      this.standUp();
      this.armsUp = false;
      return { lane: null, jump: false, duck: false, armsUp: false };
    }
    const states = () => ({ duck: this.ducking, armsUp: this.armsUp });
    // A detecção é mais lenta que o desenho: só há novidade quando chega outra pose.
    if (body === this.last) return { lane: null, jump: false, ...states() };
    this.last = body;
    const l = body[LM.leftShoulder];
    const r = body[LM.rightShoulder];
    if (!isVisible(l) || !isVisible(r)) return { lane: null, jump: false, ...states() };
    const unit = playerUnit(p, this.frameW);

    const home = p.calibration?.homeX ?? this.frameW / 2;
    // Sem espelho, a direita da criança é a esquerda da imagem.
    this.offset = (((l.x + r.x) / 2 - home) / unit) * (this.mirror ? 1 : -1);
    const zone = this.zoneOf(this.offset);
    const lane = zone !== this.zone ? zone : null;
    this.zone = zone;
    this.armsUp = this.readArms(body, unit);
    const jump = this.readHeight(body, unit, now);
    return { lane, jump, ...states() };
  }

  private zoneOf(o: number): Side {
    if (o > LANE_ENTER) return 1;
    if (o < -LANE_ENTER) return -1;
    if (this.zone === 1 && o > LANE_LEAVE) return 1;
    if (this.zone === -1 && o < -LANE_LEAVE) return -1;
    return 0;
  }

  private standUp(): void {
    this.ducking = false;
    this.frozen = null;
  }

  /** As duas mãos no alto. Uma mão que saiu pelo topo da câmera vale pelo cotovelo. */
  private readArms(body: Body, unit: number): boolean {
    const nose = body[LM.nose];
    const shoulderY = (body[LM.leftShoulder].y + body[LM.rightShoulder].y) / 2;
    // Sem rosto: o nariz fica mais ou menos isso acima dos ombros.
    const noseY = isVisible(nose) ? nose.y : shoulderY - 0.8 * unit;
    const up = (wrist: Point, elbow: Point, shoulder: Point) =>
      isVisible(wrist, HAND_VISIBILITY)
        ? wrist.y < noseY - HAND_ABOVE_NOSE * unit
        : isVisible(elbow, HAND_VISIBILITY) && elbow.y < shoulder.y - ELBOW_ABOVE_SHOULDER * unit;
    return (
      up(body[LM.leftWrist], body[LM.leftElbow], body[LM.leftShoulder]) &&
      up(body[LM.rightWrist], body[LM.rightElbow], body[LM.rightShoulder])
    );
  }

  /** Pulo (retorna true no momento em que acontece) e agachar (atualiza `ducking`). */
  private readHeight(body: Body, unit: number, now: number): boolean {
    const nose = body[LM.nose];
    const s: Sample = {
      t: now,
      shoulders: (body[LM.leftShoulder].y + body[LM.rightShoulder].y) / 2,
      nose: isVisible(nose) ? nose.y : null,
    };
    // Quanto subiu (negativo = desceu): o menor entre cabeça e ombros, para levantar os braços
    // (ergue só os ombros) ou olhar para baixo (desce só o nariz) não contarem.
    const rise = (from: Height) => {
      const sh = (from.shoulders - s.shoulders) / unit;
      if (s.nose === null || from.nose === null) return sh;
      const no = (from.nose - s.nose) / unit;
      return sh > 0 ? Math.min(sh, no) : Math.max(sh, no);
    };

    if (this.ducking && this.frozen) {
      const up = rise(this.frozen);
      if (up > -DUCK_RELEASE || now - this.duckedAt > DUCK_MAX_MS) {
        this.standUp();
        // Agachou demais: a altura normal recomeça de onde a criança está.
        if (now - this.duckedAt > DUCK_MAX_MS) this.history = [];
        // Ao levantar, não conta como pulo.
        this.armed = false;
      }
      return false;
    }

    this.history = this.history.filter((h) => now - h.t < BASELINE_MS);
    const past = this.history;
    this.history = [...past, s];
    if (past.length < MIN_SAMPLES) return false;

    const noses = past.flatMap((h) => (h.nose === null ? [] : [h.nose]));
    const base: Height = { shoulders: median(past.map((h) => h.shoulders)), nose: noses.length >= MIN_SAMPLES ? median(noses) : null };
    const up = rise(base);
    const recent = past.filter((h) => now - h.t <= Math.max(JUMP_WINDOW_MS, DUCK_WINDOW_MS));
    // Câmera lenta: compara pelo menos com o quadro anterior.
    const window = (ms: number) => {
      const r = recent.filter((h) => now - h.t <= ms);
      return (r.length ? r : past.slice(-1)).map(rise);
    };

    if (up < -DUCK_DROP && -Math.min(...window(DUCK_WINDOW_MS)) >= DUCK_BURST) {
      this.ducking = true;
      this.duckedAt = now;
      this.frozen = base;
      return false;
    }

    if (up < JUMP_REARM) this.armed = true;
    const burst = Math.max(...window(JUMP_WINDOW_MS));
    if (!this.armed || up < JUMP_RISE || burst < JUMP_BURST || now - this.lastJump < JUMP_COOLDOWN_MS) return false;
    this.armed = false;
    this.lastJump = now;
    return true;
  }
}
