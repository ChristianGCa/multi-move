import { bodyCenter, dist, shoulderWidth, type Body, type Vec } from './body';
import type { Calibration } from './calibration';
import { HeadTracker, type Head } from './head';
import { BodySmoother } from './smoothing';

/** Falhas curtas de detecção (1–2 frames) não fazem o jogador "sumir". */
const PRESENT_GRACE_MS = 250;
/**
 * Por quanto tempo o corpo fica parado no último lugar bom quando a pose some
 * ou é rejeitada (pulo impossível): o personagem congela em vez de sumir ou pular.
 */
const HOLD_BODY_MS = 1000;
/**
 * Limite de movimento ao seguir (em SW): uma pose só é aceita a até
 * JUMP_BASE + MAX_SPEED × (tempo desde o último quadro bom). Uma criança
 * correndo para o lado não passa de ~3 SW/s; pular 2 SW num quadro é erro do
 * detector ou outra pessoa. Se a falha continuar, o limite cresce com o tempo
 * e o movimento de verdade é aceito logo depois.
 */
const JUMP_BASE = 0.6;
const MAX_SPEED = 3.5;
/**
 * Enquanto existe uma pose sendo rejeitada por estar longe (outra pessoa, ou o
 * detector grudou nela), o limite NÃO cresce: o jogador espera a pose dele
 * voltar. Se a pose longe continuar por mais que isso, aceita (pode ter se
 * mexido de verdade).
 */
const REJECT_ACCEPT_MS = 1500;
/** Ombros crescendo mais que isso de um quadro para o outro: alguém passou na frente. */
const MAX_GROWTH = 1.7;
/** Ao reencontrar: até essa distância (SW) de onde sumiu, mais REACQUIRE_SPEED por segundo sumido. */
const REACQUIRE_BASE = 2;
const REACQUIRE_SPEED = 3;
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
/** Sumido por mais que isso, o tamanho da cabeça é medido de novo (pode ser outra pessoa). */
const RESET_HEAD_MS = 3000;
/** Raio da cabeça ≈ isso × largura dos ombros, enquanto não calibrou. */
const HEAD_PER_SHOULDER = 0.33;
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
  /** Cabeça com tamanho estável (só muda quando a pessoa chega perto ou se afasta). */
  head: Head | null = null;
  readonly headTracker = new HeadTracker();
  /** Raio da cabeça na hora da calibração: liga o tamanho da cabeça à distância. */
  private headRef = 0;
  /** Tempo seguido em que só houve poses longe demais para este jogador (rejeitadas). */
  rejectMs = 0;
  /** Tempo sumido que conta para o limite de movimento: sem contar o tempo rejeitando. */
  effectiveLostMs(now: number): number {
    return Math.max(0, this.lostMs(now) - this.rejectMs);
  }
  private headRefFor: Calibration | null = null;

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

  /**
   * Escala do corpo para desenhar (SW), acompanhando a distância: a largura dos
   * ombros calibrada × quanto a cabeça cresceu ou diminuiu desde a calibração.
   * Não "pulsa" quando a criança vira de lado ou uma orelha some.
   */
  get bodyScale(): number {
    const r = this.headTracker.r;
    if (!r) return this.unit;
    const cal = this.calibration;
    if (cal && this.headRef) {
      const sw = cal.shoulderWidth;
      return Math.max(0.5 * sw, Math.min(2 * sw, (sw * r) / this.headRef));
    }
    return r / HEAD_PER_SHOULDER;
  }

  /** Atualiza a cabeça estável (chamado pelo tracker a cada pose). */
  updateHead(body: Body, now: number): void {
    this.head = this.headTracker.update(body, this.unit, now);
    if (this.calibration && this.calibration !== this.headRefFor && this.headTracker.r) {
      this.headRef = this.headTracker.r;
      this.headRefFor = this.calibration;
    }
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

  private lastUpdate = 0;

  update(rawBodies: Body[], now: number): TrackStats {
    const stats = this.track(rawBodies, now);
    this.lastUpdate = now;
    return stats;
  }

  private track(rawBodies: Body[], now: number): TrackStats {
    const { bodies, duplicates } = this.dedupe(rawBodies);
    const results = this.players.map((p) => bodies.map((b) => this.cost(p, b, now)));
    const pick = bestAssignment(results.map((row) => row.map((r) => (typeof r === 'number' ? r : null))));

    this.players.forEach((player, i) => {
      const b = pick[i];
      if (b < 0) {
        // Pose existe mas foi rejeitada por distância: o limite de movimento não cresce.
        if (results[i].includes('longe')) player.rejectMs += Math.max(0, now - this.lastUpdate);
        if (player.lostMs(now) > HOLD_BODY_MS) {
          player.body = null;
          player.head = null;
        }
        player.status = rejectReason(results[i]);
        return;
      }
      player.rejectMs = 0;
      if (player.lostMs(now) > RESET_SMOOTHING_MS) player.smoother.reset();
      if (player.lostMs(now) > RESET_HEAD_MS) player.headTracker.reset();
      const body = this.smoothing ? player.smoother.apply(bodies[b], now, this.frameW, player.unit) : bodies[b];
      player.body = body;
      player.lastSeen = now;
      player.status = 'ok';
      player.center = bodyCenter(body) ?? player.center;
      const sw = shoulderWidth(body);
      // Média lenta: virar de lado encolhe os ombros por um instante, sem mexer na escala.
      if (sw) player.liveShoulderWidth = player.liveShoulderWidth ? player.liveShoulderWidth * 0.92 + sw * 0.08 : sw;
      player.updateHead(body, now);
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
      // Seguindo: barra quem é muito maior (adulto passando na frente) ou cresceu de repente.
      if (ratio > SIZE_RATIO_MAX) return 'tamanho';
      if (sw && player.liveShoulderWidth && sw / player.liveShoulderWidth > MAX_GROWTH) return 'tamanho';
      // Limite de movimento: quanto mais tempo sem pose nenhuma, mais longe pode ter ido.
      const gate = player.rejectMs > REJECT_ACCEPT_MS ? Infinity : JUMP_BASE + (MAX_SPEED * player.effectiveLostMs(now)) / 1000;
      const d = dist(c, player.center) / ref;
      return d <= gate ? d : 'longe';
    }

    if (ratio < SIZE_RATIO_MIN || ratio > SIZE_RATIO_MAX) return 'tamanho';
    // Reencontro: perto de onde o jogador sumiu (alguém entrando pelo canto não vira o jogador).
    if (player.center && player.rejectMs <= REJECT_ACCEPT_MS) {
      const gate = REACQUIRE_BASE + (REACQUIRE_SPEED * Math.max(0, player.effectiveLostMs(now) - CONTINUITY_MS)) / 1000;
      if (dist(c, player.center) / ref > gate) return 'longe';
    }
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
