import { bodyCenter, dist, shoulderWidth, type Body, type Vec } from './body';
import type { Calibration } from './calibration';
import { BodySmoother } from './smoothing';

/** Falhas curtas de detecção (1–2 frames) não fazem o jogador "sumir". */
const PRESENT_GRACE_MS = 250;
/** Até quanto tempo sumido o jogador ainda é procurado perto de onde estava. */
const CONTINUITY_MS = 1000;
/** Depois disso, o filtro recomeça (evita o corpo "deslizar" da posição antiga). */
const RESET_SMOOTHING_MS = 300;
/** Custo de deixar um jogador sem pose: maior que qualquer atribuição válida. */
const UNASSIGNED_COST = 1000;
/** Reencontrar um jogador perdido custa mais que seguir quem já está sendo seguido. */
const REACQUIRE_COST = 10;
/**
 * Faixa aceita de tamanho (ombros) em relação à calibração, ao REENCONTRAR um jogador:
 * barra um adulto na frente ou alguém lá atrás. O mínimo é baixo porque de lado os ombros "encolhem".
 */
const SIZE_RATIO_MIN = 0.35;
const SIZE_RATIO_MAX = 2.5;
/** Duas poses com centros mais perto que isso (em SW) são a mesma pessoa detectada duas vezes. */
const DUPLICATE_DIST = 0.5;
/** Ao reencontrar em 2P, tolera passar um pouco do meio da tela (em SW). */
const SIDE_MARGIN = 0.5;

/** Por que um jogador está sem pose (aparece no painel de depuração). */
export type TrackStatus = 'ok' | 'sem pose' | 'ocupada' | 'longe' | 'tamanho' | 'lado';

/** Resultado de uma atualização, para o painel e para destravar o detector. */
export interface TrackStats {
  poses: number;
  duplicates: number;
  /** Poses que não ficaram com nenhum jogador (terceira pessoa, duplicata…). */
  unassigned: Body[];
}

export class Player {
  /** Corpo suavizado, em pixels do frame exibido. null se o jogador não está no quadro. */
  body: Body | null = null;
  center: Vec | null = null;
  /** Largura dos ombros medida agora (média móvel). */
  liveShoulderWidth = 0;
  lastSeen = -Infinity;
  calibration: Calibration | null = null;
  status: TrackStatus = 'sem pose';
  readonly smoother = new BodySmoother();

  constructor(
    readonly index: number,
    readonly color: string,
  ) {}

  get label(): string {
    return `P${this.index + 1}`;
  }

  /** Unidade de escala (SW): a calibrada, ou a medida agora enquanto não calibrou. */
  get unit(): number {
    return this.calibration?.shoulderWidth || this.liveShoulderWidth;
  }

  lostMs(now: number): number {
    return now - this.lastSeen;
  }

  isPresent(now: number): boolean {
    return now - this.lastSeen <= PRESENT_GRACE_MS;
  }
}

/**
 * Liga as poses do MediaPipe aos jogadores (PRD §6).
 * - Continuidade: cada jogador fica com a pose mais próxima de onde estava.
 * - Reencontro: um jogador perdido só pega uma pose do seu lado (2P) e de tamanho parecido.
 * - Uma pessoa a mais (professor passando) fica sem jogador quando não cumpre essas regras.
 */
export class PlayerTracker {
  readonly players: Player[];
  smoothing = true;

  constructor(
    colors: readonly string[],
    count: 1 | 2,
    private frameW: number,
    private frameH: number,
  ) {
    this.players = Array.from({ length: count }, (_, i) => new Player(i, colors[i % colors.length]));
  }

  get frame(): { w: number; h: number } {
    return { w: this.frameW, h: this.frameH };
  }

  update(rawBodies: Body[], now: number): TrackStats {
    const { bodies, duplicates } = this.dedupe(rawBodies);
    const results = this.players.map((p) => bodies.map((b) => this.cost(p, b, now)));
    const pick = bestAssignment(results.map((row) => row.map((r) => (typeof r === 'number' ? r : null))));

    this.players.forEach((player, i) => {
      const b = pick[i];
      if (b < 0) {
        if (!player.isPresent(now)) player.body = null;
        player.status = rejectReason(results[i]);
        return;
      }
      if (player.lostMs(now) > RESET_SMOOTHING_MS) player.smoother.reset();
      const body = this.smoothing ? player.smoother.apply(bodies[b], now, this.frameW, player.unit) : bodies[b];
      player.body = body;
      player.lastSeen = now;
      player.status = 'ok';
      player.center = bodyCenter(body) ?? player.center;
      const sw = shoulderWidth(body);
      if (sw) player.liveShoulderWidth = player.liveShoulderWidth ? player.liveShoulderWidth * 0.8 + sw * 0.2 : sw;
    });

    return {
      poses: rawBodies.length,
      duplicates,
      unassigned: bodies.filter((_, b) => !pick.includes(b)),
    };
  }

  /**
   * O MediaPipe às vezes devolve a mesma pessoa duas vezes (o rastreio da
   * segunda pose "escorrega" para a primeira). Fica só a cópia mais visível.
   */
  private dedupe(bodies: Body[]): { bodies: Body[]; duplicates: number } {
    const keep: Body[] = [];
    let duplicates = 0;
    const score = (b: Body) => b.reduce((sum, p) => sum + p.v, 0);
    for (const body of [...bodies].sort((a, b) => score(b) - score(a))) {
      const c = bodyCenter(body);
      const sw = shoulderWidth(body) ?? this.frameW * 0.12;
      const twin = keep.some((k) => {
        const kc = bodyCenter(k);
        return c && kc && dist(c, kc) < DUPLICATE_DIST * Math.min(sw, shoulderWidth(k) ?? sw);
      });
      if (twin) duplicates++;
      else keep.push(body);
    }
    return { bodies: keep, duplicates };
  }

  /** Custo de dar esta pose a este jogador (menor é melhor), ou o motivo de não poder. */
  private cost(player: Player, body: Body, now: number): number | TrackStatus {
    const c = bodyCenter(body);
    if (!c) return 'sem pose';
    const ref = player.unit || this.frameW * 0.12;
    const sw = shoulderWidth(body);
    const ratio = sw && player.calibration ? sw / player.calibration.shoulderWidth : 1;

    const lost = player.lostMs(now);
    if (player.center && lost <= CONTINUITY_MS) {
      // Seguindo: só barra quem é muito maior (adulto passando na frente).
      if (ratio > SIZE_RATIO_MAX) return 'tamanho';
      // Quanto mais tempo sumido, mais longe pode ter ido.
      const gate = 2.5 + (3 * lost) / 1000;
      const d = dist(c, player.center) / ref;
      return d <= gate ? d : 'longe';
    }

    if (ratio < SIZE_RATIO_MIN || ratio > SIZE_RATIO_MAX) return 'tamanho';
    const count = this.players.length;
    if (count === 2) {
      const mid = this.frameW / 2;
      const margin = SIDE_MARGIN * ref;
      const onSide = player.index === 0 ? c.x < mid + margin : c.x > mid - margin;
      if (!onSide) return 'lado';
    }
    const anchorX = player.calibration?.homeX ?? this.frameW * (count === 1 ? 0.5 : player.index === 0 ? 0.25 : 0.75);
    return REACQUIRE_COST + Math.abs(c.x - anchorX) / ref;
  }
}

/** Motivo de um jogador ter ficado sem pose. */
function rejectReason(row: (number | TrackStatus)[]): TrackStatus {
  if (row.length === 0) return 'sem pose';
  if (row.some((r) => typeof r === 'number')) return 'ocupada';
  return (row as TrackStatus[]).find((r) => r !== 'sem pose') ?? 'sem pose';
}

/** Busca exaustiva (no máximo 2 jogadores): índice da pose de cada jogador, ou -1. */
function bestAssignment(costs: (number | null)[][]): number[] {
  let best: number[] = costs.map(() => -1);
  let bestScore = Infinity;
  const pick: number[] = [];
  const used = new Set<number>();

  const visit = (p: number, score: number): void => {
    if (score >= bestScore) return;
    if (p === costs.length) {
      bestScore = score;
      best = [...pick];
      return;
    }
    costs[p].forEach((c, b) => {
      if (c === null || used.has(b)) return;
      used.add(b);
      pick.push(b);
      visit(p + 1, score + c);
      pick.pop();
      used.delete(b);
    });
    pick.push(-1);
    visit(p + 1, score + UNASSIGNED_COST);
    pick.pop();
  };

  visit(0, 0);
  return best;
}
