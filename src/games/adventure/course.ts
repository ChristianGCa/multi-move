import type { Difficulty } from '../../settings';

/*
 * Regras da Aventura (docs/games/adventure.md), sem nada de desenho: a pista com obstáculos e
 * estrelas, e o skatista andando nela. Distâncias em metros do mundo do jogo
 * (não são pixels nem medidas da criança: ver control.ts para isso).
 */

export type Lane = -1 | 0 | 1;
export const LANE_W = 2.2;

export interface Level {
  /** Velocidade (m/s) e tempo entre fileiras (s): do começo ao fim da rodada. */
  speed: [number, number];
  gap: [number, number];
  /** Chance de a fileira exigir um pulo, e de ter uma rampa. */
  jump: number;
  ramp: number;
  /** Chance de bloquear duas pistas em vez de uma. */
  double: number;
  /** De uma fileira para a outra, o caminho livre muda no máximo tantas pistas. */
  shift: 1 | 2;
}

export const LEVELS: Record<Difficulty, Level> = {
  easy: { speed: [9, 12], gap: [2.7, 2.1], jump: 0.28, ramp: 0.14, double: 0.35, shift: 1 },
  medium: { speed: [11, 16], gap: [2.1, 1.5], jump: 0.33, ramp: 0.12, double: 0.6, shift: 1 },
  hard: { speed: [13, 20], gap: [1.7, 1.15], jump: 0.36, ramp: 0.1, double: 0.75, shift: 2 },
};

/** Baixos: pular. Altos: sair da frente. Rampa: pulo grátis. */
export type ObstacleKind = 'barrier' | 'cones' | 'cart' | 'crates' | 'ramp';
export const isLow = (k: ObstacleKind): boolean => k === 'barrier' || k === 'cones';
export const isTall = (k: ObstacleKind): boolean => k === 'cart' || k === 'crates';

export interface Obstacle {
  kind: ObstacleKind;
  lane: Lane;
  /** Distância do começo da pista. */
  at: number;
  /** Já passou, foi pulado ou bateu: não conta de novo. */
  done: boolean;
  /** Quando foi atingido (relógio da corrida, s): sai voando. */
  hitAt: number | null;
}

export interface Star {
  x: number;
  y: number;
  at: number;
  big: boolean;
  taken: boolean;
}

export type RunEvent =
  | { type: 'star'; big: boolean; x: number; y: number }
  | { type: 'crash'; x: number; y: number }
  | { type: 'cleared' | 'jump' | 'ramp' | 'land' | 'swish'; x: number; y: number };

/** Pulo comum e pulo da rampa: duração (s) e altura (m). */
const JUMP = { time: 0.85, height: 1.7 };
const RAMP_JUMP = { time: 1.25, height: 2.7 };
/** Pediu o pulo um pouco antes de aterrissar: pula assim que encostar no chão. */
const JUMP_BUFFER = 0.25;
/** Altura que passa por cima dos obstáculos baixos (menor que o desenho: em dúvida, passa). */
const CLEAR_Y = 0.45;
/** Meia largura do contato com obstáculos e alcance das estrelas (generoso). */
const HIT_X = 0.8;
const STAR_X = 1.15;
const STAR_Y = 1.15;
/** Meio do corpo, onde as estrelas são pegas. */
const BODY_Y = 0.9;
/** O obstáculo só conta depois de passar um pouco da criança: dá tempo de um pulo atrasado. */
const LATE = 0.35;
/** Troca de pista (m/s para o lado). */
const SIDE_SPEED = 9;
/** Depois de bater: devagar, sem bater de novo. */
export const STUN = 1.5;
const AHEAD = 150;
const BEHIND = 12;

/** Gerador de números repetível: em 2 jogadores, a pista é a mesma para os dois. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const LANES: Lane[] = [-1, 0, 1];

/** Um skatista na sua pista. */
export class Run {
  dist = 0;
  /** Relógio da corrida (s): não anda na pausa. */
  t = 0;
  speed: number;
  lane: Lane = 0;
  x = 0;
  y = 0;
  /** Velocidade lateral (m/s), para inclinar o skate. */
  vx = 0;
  /** Tempo desde que aterrissou ou bateu (s). */
  landedAt = -Infinity;
  crashedAt = -Infinity;
  obstacles: Obstacle[] = [];
  stars: Star[] = [];
  events: RunEvent[] = [];

  private air: { t: number; time: number; height: number } | null = null;
  private jumpWanted = -Infinity;
  private readonly rnd: () => number;
  private nextRow = 26;
  private rows = 0;
  private safe: Lane = 0;

  constructor(
    private readonly level: Level,
    seed: number,
  ) {
    this.rnd = seeded(seed);
    this.speed = level.speed[0];
    this.extend(0);
  }

  get airborne(): boolean {
    return this.air !== null;
  }

  /** 0–1 durante o pulo. */
  get airPhase(): number {
    return this.air ? this.air.t / this.air.time : 0;
  }

  get stunned(): boolean {
    return this.t - this.crashedAt < STUN;
  }

  setLane(lane: Lane): void {
    if (lane === this.lane) return;
    this.lane = lane;
    this.events.push({ type: 'swish', x: this.x, y: this.y });
  }

  jump(): void {
    this.jumpWanted = this.t;
    if (!this.air) this.takeOff(JUMP, 'jump');
  }

  private takeOff(j: typeof JUMP, type: 'jump' | 'ramp'): void {
    this.air = { t: 0, ...j };
    this.jumpWanted = -Infinity;
    this.events.push({ type, x: this.x, y: 0 });
  }

  /** `dt` em segundos; `progress` 0–1 da rodada (a velocidade sobe aos poucos). */
  update(dt: number, progress: number): void {
    this.t += dt;
    const cruise = lerp(this.level.speed[0], this.level.speed[1], progress);
    // Depois de bater, retoma a velocidade aos poucos.
    const since = this.t - this.crashedAt;
    this.speed = cruise * (since < STUN ? 0.35 + 0.65 * (since / STUN) ** 2 : 1);
    this.dist += this.speed * dt;

    const goal = this.lane * LANE_W;
    const before = this.x;
    const step = SIDE_SPEED * dt;
    this.x = Math.abs(goal - this.x) <= step ? goal : this.x + Math.sign(goal - this.x) * step;
    this.vx = dt > 0 ? (this.x - before) / dt : 0;

    if (this.air) {
      this.air.t += dt;
      const p = this.air.t / this.air.time;
      if (p >= 1) {
        this.air = null;
        this.y = 0;
        this.landedAt = this.t;
        this.events.push({ type: 'land', x: this.x, y: 0 });
        if (this.t - this.jumpWanted < JUMP_BUFFER) this.takeOff(JUMP, 'jump');
      } else {
        this.y = 4 * this.air.height * p * (1 - p);
      }
    }

    this.collide();
    this.obstacles = this.obstacles.filter((o) => o.at > this.dist - BEHIND || (o.hitAt !== null && this.t - o.hitAt < 1));
    this.stars = this.stars.filter((s) => !s.taken && s.at > this.dist - BEHIND);
    this.extend(progress);
  }

  private collide(): void {
    for (const o of this.obstacles) {
      if (o.done) continue;
      const near = Math.abs(this.x - o.lane * LANE_W) < HIT_X;
      if (o.kind === 'ramp') {
        // Subiu na rampa (não precisa pular).
        if (this.dist < o.at - 1) continue;
        if (near && !this.air && this.dist < o.at + 1.5) {
          o.done = true;
          this.takeOff(RAMP_JUMP, 'ramp');
        } else if (this.dist > o.at + 1.5) o.done = true;
        continue;
      }
      if (this.dist < o.at + LATE) continue;
      o.done = true;
      if (!near) continue;
      if (isLow(o.kind) && this.y >= CLEAR_Y) {
        this.events.push({ type: 'cleared', x: this.x, y: this.y });
      } else if (!this.stunned) {
        o.hitAt = this.t;
        this.crashedAt = this.t;
        this.events.push({ type: 'crash', x: this.x, y: this.y });
      } else {
        // Ainda se recuperando: passa por cima sem castigo.
        o.hitAt = this.t;
      }
    }
    for (const s of this.stars) {
      if (s.taken || Math.abs(s.at - this.dist) > 0.9) continue;
      if (Math.abs(s.x - this.x) > STAR_X || Math.abs(s.y - (this.y + BODY_Y)) > STAR_Y) continue;
      s.taken = true;
      this.events.push({ type: 'star', big: s.big, x: s.x, y: s.y });
    }
  }

  // ---------- Montagem da pista ----------

  private extend(progress: number): void {
    while (this.nextRow < this.dist + AHEAD) this.addRow(progress);
  }

  private put(kind: ObstacleKind, lane: Lane, at: number): void {
    this.obstacles.push({ kind, lane, at, done: false, hitAt: null });
  }

  private star(x: number, y: number, at: number, big = false): void {
    this.stars.push({ x, y, at, big, taken: false });
  }

  private tall(): ObstacleKind {
    return this.rnd() < 0.5 ? 'cart' : 'crates';
  }

  /**
   * Uma fileira de obstáculos. Sempre sobra um caminho justo: uma pista livre
   * perto da anterior, um obstáculo baixo para pular ou uma rampa.
   */
  private addRow(progress: number): void {
    const lv = this.level;
    const at = this.nextRow;
    const speed = lerp(lv.speed[0], lv.speed[1], progress);
    const gap = speed * lerp(lv.gap[0], lv.gap[1], progress);
    const n = this.rows++;
    const from = this.safe;

    const roll = this.rnd();
    // As duas primeiras ensinam: sair da frente e, depois, pular.
    const type = n === 0 ? 'side' : n === 1 ? 'jump' : roll < lv.jump ? 'jump' : roll < lv.jump + lv.ramp ? 'ramp' : 'side';

    // Para onde vai o caminho livre. Na fileira de desviar, costuma mudar: é o que faz a criança se mexer.
    const near = LANES.filter((l) => Math.abs(l - from) <= lv.shift);
    const others = near.filter((l) => l !== from);
    const move = type === 'side' && (n === 0 || this.rnd() < 0.8);
    const safe = move ? others[Math.floor(this.rnd() * others.length)] : near[Math.floor(this.rnd() * near.length)];
    this.safe = safe;
    const x = safe * LANE_W;

    // Estrelas mostram o caminho até esta fileira.
    const trail = n === 0 ? 3 : 4;
    for (let i = 0; i < trail; i++) this.star(x, 0.9, at - gap * 0.18 - 2 - i * 1.7);

    if (type === 'jump') {
      const kind: ObstacleKind = this.rnd() < 0.5 ? 'barrier' : 'cones';
      // Às vezes dá para escapar pelo lado; às vezes só pulando.
      const wall = n === 1 || this.rnd() < 0.6;
      for (const l of LANES) if (l === safe || wall) this.put(l === safe || this.rnd() < 0.6 ? kind : this.tall(), l, at);
      for (const d of [-1.5, 0, 1.5]) this.star(x, d === 0 ? 2.5 : 2.2, at + d);
    } else if (type === 'ramp') {
      this.put('ramp', safe, at);
      for (const l of LANES) if (l !== safe && this.rnd() < lv.double) this.put(this.tall(), l, at + 1);
      // Estrelas no arco do voo, com uma grande no alto.
      for (const p of [0.2, 0.35, 0.5, 0.65, 0.8]) {
        this.star(x, BODY_Y + 4 * RAMP_JUMP.height * p * (1 - p), at - 1 + speed * RAMP_JUMP.time * p, p === 0.5);
      }
    } else {
      // A pista de onde a criança vem fica bloqueada; a terceira, às vezes.
      const block = LANES.filter((l) => l !== safe);
      const main = safe !== from ? from : block[Math.floor(this.rnd() * block.length)];
      this.put(this.tall(), main, at);
      const third = block.find((l) => l !== main)!;
      if (this.rnd() < lv.double) this.put(this.rnd() < 0.5 ? this.tall() : 'barrier', third, at);
      if (this.rnd() < 0.08) this.star(x, 1, at + 1, true);
    }
    // Depois da rampa, o voo come um pedaço da distância: folga maior.
    this.nextRow = at + gap + (type === 'ramp' ? speed * 0.9 : 0);
  }
}
