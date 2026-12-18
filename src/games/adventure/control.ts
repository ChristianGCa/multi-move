import { LM, isVisible, type Body } from '../../pose/body';
import type { Player } from '../../pose/tracking';
import { playerUnit } from '../common/hands';
import type { Lane } from './course';

// Todas as medidas em SW (shoulderWidth do jogador).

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
/** A altura normal é a mediana deste período: acompanha a criança que chega perto ou se afasta. */
const BASELINE_MS = 1400;
const MIN_SAMPLES = 5;

interface Sample {
  t: number;
  shoulders: number;
  /** null quando o rosto não aparece. */
  nose: number | null;
}

const median = (v: number[]): number => {
  const s = [...v].sort((a, b) => a - b);
  return s[s.length >> 1];
};

/**
 * Lê o corpo como um controle: onde a criança está (esquerda, meio, direita) e
 * quando ela pula. Só usa ombros e nariz, então funciona sem ver as pernas.
 */
export class BodyControl {
  /** Deslocamento para a direita da criança, em SW. */
  offset = 0;
  private zone: Lane = 0;
  private last: Body | null = null;
  private history: Sample[] = [];
  private armed = true;
  private lastJump = -Infinity;

  constructor(
    private readonly player: Player,
    private readonly mirror: boolean,
    private readonly frameW: number,
  ) {}

  /** `lane` só vem quando a criança muda de lugar (assim o teclado também pode mandar). */
  update(now: number): { lane: Lane | null; jump: boolean } {
    const none = { lane: null, jump: false };
    const p = this.player;
    const body = p.isPresent(now) ? p.body : null;
    if (!body) {
      this.history = [];
      return none;
    }
    // A detecção é mais lenta que o desenho: só há novidade quando chega outra pose.
    if (body === this.last) return none;
    this.last = body;
    const l = body[LM.leftShoulder];
    const r = body[LM.rightShoulder];
    if (!isVisible(l) || !isVisible(r)) return none;
    const unit = playerUnit(p, this.frameW);

    const home = p.calibration?.homeX ?? this.frameW / 2;
    // Sem espelho, a direita da criança é a esquerda da imagem.
    this.offset = (((l.x + r.x) / 2 - home) / unit) * (this.mirror ? 1 : -1);
    const zone = this.zoneOf(this.offset);
    const lane = zone !== this.zone ? zone : null;
    this.zone = zone;
    return { lane, jump: this.detectJump(body, unit, now) };
  }

  private zoneOf(o: number): Lane {
    if (o > LANE_ENTER) return 1;
    if (o < -LANE_ENTER) return -1;
    if (this.zone === 1 && o > LANE_LEAVE) return 1;
    if (this.zone === -1 && o < -LANE_LEAVE) return -1;
    return 0;
  }

  private detectJump(body: Body, unit: number, now: number): boolean {
    const nose = body[LM.nose];
    const s: Sample = {
      t: now,
      shoulders: (body[LM.leftShoulder].y + body[LM.rightShoulder].y) / 2,
      nose: isVisible(nose) ? nose.y : null,
    };
    this.history = this.history.filter((h) => now - h.t < BASELINE_MS);
    const past = this.history;
    this.history = [...past, s];
    if (past.length < MIN_SAMPLES) return false;

    // Quanto subiu: o menor entre cabeça e ombros. Levantar os braços ergue só os ombros; a cabeça, só o nariz.
    const rise = (from: { shoulders: number; nose: number | null }) => {
      const sh = (from.shoulders - s.shoulders) / unit;
      return s.nose !== null && from.nose !== null ? Math.min(sh, (from.nose - s.nose) / unit) : sh;
    };
    const noses = past.flatMap((h) => (h.nose === null ? [] : [h.nose]));
    const up = rise({ shoulders: median(past.map((h) => h.shoulders)), nose: noses.length >= MIN_SAMPLES ? median(noses) : null });
    if (up < JUMP_REARM) this.armed = true;
    const recent = past.filter((h) => now - h.t <= JUMP_WINDOW_MS);
    // Câmera lenta: compara pelo menos com o quadro anterior.
    const burst = Math.max(...(recent.length ? recent : past.slice(-1)).map(rise));
    if (!this.armed || up < JUMP_RISE || burst < JUMP_BURST || now - this.lastJump < JUMP_COOLDOWN_MS) return false;
    this.armed = false;
    this.lastJump = now;
    return true;
  }
}
