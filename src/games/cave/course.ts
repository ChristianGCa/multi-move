import type { Difficulty } from '../../settings';
import { seeded } from '../adventure/course';
import type { Side } from '../common/bodyControl';

/*
 * Regras da Caverna (docs/games/cave.md), sem nada de desenho: o trilho com
 * bifurcações, os desafios, cristais e estrelas, e o carrinho andando nele.
 * Distâncias em metros do mundo do jogo (as medidas da criança, em SW, ficam
 * no BodyControl).
 */

export interface Level {
  /** Velocidade (m/s) e tempo entre fileiras (s): do começo ao fim da rodada. */
  speed: [number, number];
  gap: [number, number];
  /** Chance de a fileira pedir agachar ou pular (o resto é de cristais). */
  duck: number;
  jump: number;
  /** Fileiras entre duas bifurcações. */
  forkEvery: number;
  /** Quanto tempo antes de cada desafio o aviso aparece (s). */
  cue: number;
}

export const LEVELS: Record<Difficulty, Level> = {
  easy: { speed: [8, 10.5], gap: [2.9, 2.3], duck: 0.22, jump: 0.3, forkEvery: 4, cue: 1.6 },
  medium: { speed: [9.5, 13], gap: [2.3, 1.7], duck: 0.32, jump: 0.32, forkEvery: 4, cue: 1.2 },
  hard: { speed: [11, 15.5], gap: [1.9, 1.35], duck: 0.36, jump: 0.34, forkEvery: 3, cue: 1.0 },
};

/** Tábua e morcegos: agachar. Pedras: pular. */
export type HazardKind = 'plank' | 'bats' | 'rocks';
export const needsDuck = (k: HazardKind): boolean => k !== 'rocks';

export interface Hazard {
  kind: HazardKind;
  /** Distância do começo do trilho. */
  at: number;
  /** Já passou ou bateu: não conta de novo. */
  done: boolean;
  /** Quando foi atingido (relógio da corrida, s): sai voando. */
  hitAt: number | null;
}

/** Estrela (pega sozinha, na altura do corpo) ou cristal (pendurado: braços para cima). */
export interface Pickup {
  x: number;
  y: number;
  at: number;
  big: boolean;
  taken: boolean;
}

export interface Fork {
  /** Onde o trilho começa a se dividir. */
  at: number;
  /** Trecho reto dos túneis (m). */
  len: number;
  /** O túnel rico. */
  rich: -1 | 1;
  /** Para onde o carrinho foi (null até decidir). */
  chosen: -1 | 1 | null;
}

export type CueKind = 'duck' | 'jump' | 'armsUp' | 'sides';

export type CartEvent =
  | { type: 'star' | 'crystal'; big: boolean; x: number; y: number }
  | { type: 'fork'; rich: boolean; x: number; y: number }
  | { type: 'crash' | 'cleared' | 'jump' | 'land' | 'swish' | 'duck'; x: number; y: number };

/** Distância lateral dos túneis e o comprimento da curva que leva até eles (m). */
export const BRANCH_X = 2.6;
export const SPLIT = 9;
/** A escolha do túnel vale até tanto antes da divisão. */
const DECIDE = 1;
/** Altura dos cristais pendurados e do meio do corpo, onde as estrelas são pegas. */
export const CRYSTAL_Y = 2.45;
const BODY_Y = 1.3;
/** Pulo do carrinho: duração (s) e altura (m). */
const JUMP = { time: 0.8, height: 1.4 };
const JUMP_BUFFER = 0.25;
/** Altura que passa por cima das pedras (menor que o desenho: em dúvida, passa). */
const CLEAR_Y = 0.4;
/** Agachou há menos que isso (s) quando a tábua passou: conta (em dúvida, passa). */
const DUCK_GRACE = 0.35;
/** Braços para cima há menos que isso (s): pega o cristal. */
const ARMS_GRACE = 0.4;
/** Alcance das estrelas e cristais (generoso). */
const REACH_X = 1.1;
const STAR_Y = 1.2;
/** O desafio só conta depois de passar um pouco: dá tempo de uma reação atrasada. */
const LATE = 0.35;
/** Depois de bater: devagar, sem bater de novo. */
export const STUN = 1.5;
/** Nenhum desafio a menos disso de uma bifurcação (m antes, m depois). */
const FORK_CLEAR_BEFORE = 14;
const FORK_CLEAR_AFTER = 6;
const AHEAD = 140;
const BEHIND = 12;

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (t: number) => t * t * (3 - 2 * t);

/** Fim de uma bifurcação: onde os túneis voltam a ser um trilho só. */
export const forkEnd = (f: Fork): number => f.at + SPLIT * 2 + f.len;

/** Posição lateral do túnel `side` de uma bifurcação, na distância `d`. */
export function branchX(f: Fork, side: -1 | 1, d: number): number {
  const u = d - f.at;
  if (u <= 0 || u >= SPLIT * 2 + f.len) return 0;
  const k = u < SPLIT ? smooth(u / SPLIT) : u < SPLIT + f.len ? 1 : smooth((SPLIT * 2 + f.len - u) / SPLIT);
  return side * BRANCH_X * k;
}

/** Um carrinho no seu trilho. */
export class Cart {
  dist = 0;
  /** Relógio da corrida (s): não anda na pausa. */
  t = 0;
  speed: number;
  /** Para onde a criança está inclinada (vale só nas bifurcações). */
  lane: Side = 0;
  x = 0;
  y = 0;
  /** Velocidade lateral (m/s), para inclinar o carrinho nas curvas. */
  vx = 0;
  landedAt = -Infinity;
  crashedAt = -Infinity;
  hazards: Hazard[] = [];
  stars: Pickup[] = [];
  crystals: Pickup[] = [];
  forks: Fork[] = [];
  events: CartEvent[] = [];

  private air: { t: number; time: number; height: number } | null = null;
  private jumpWanted = -Infinity;
  private duckSeen = -Infinity;
  private armsSeen = -Infinity;
  private duckNow = false;
  private armsNow = false;
  /** Teclado: segura o agachar ou os braços até este instante. */
  private duckHeld = -Infinity;
  private armsHeld = -Infinity;
  private readonly rnd: () => number;
  private nextRow = 24;
  private rows = 0;
  private sinceFork = 0;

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

  get ducking(): boolean {
    return this.duckNow || this.t < this.duckHeld;
  }

  get armsUp(): boolean {
    return this.armsNow || this.t < this.armsHeld;
  }

  /** A bifurcação em que o carrinho está ou que vem pela frente. */
  get fork(): Fork | null {
    return this.forks.find((f) => forkEnd(f) > this.dist) ?? null;
  }

  /** Uma bifurcação chegando: agora inclinar escolhe o túnel. */
  get choosing(): boolean {
    const f = this.fork;
    return !!f && f.chosen === null && (f.at - DECIDE - this.dist) / this.speed <= this.level.cue * 1.5;
  }

  setLane(lane: Side): void {
    if (lane === this.lane) return;
    this.lane = lane;
    if (this.choosing) this.events.push({ type: 'swish', x: this.x, y: this.y });
  }

  jump(): void {
    this.jumpWanted = this.t;
    if (!this.air) this.takeOff();
  }

  /** Estado do corpo, a cada quadro. */
  body(duck: boolean, armsUp: boolean): void {
    if (duck && !this.ducking) this.events.push({ type: 'duck', x: this.x, y: this.y });
    this.duckNow = duck;
    this.armsNow = armsUp;
    if (duck) this.duckSeen = this.t;
    if (armsUp) this.armsSeen = this.t;
  }

  /** Teclado: agacha ou levanta os braços por `s` segundos. */
  holdDuck(s: number): void {
    if (!this.ducking) this.events.push({ type: 'duck', x: this.x, y: this.y });
    this.duckHeld = this.t + s;
  }

  holdArms(s: number): void {
    this.armsHeld = this.t + s;
  }

  /** O que vem pela frente e pede uma ação logo: para o aviso na tela. */
  cue(): CueKind | null {
    const within = (at: number, k = 1) => at > this.dist && (at - this.dist) / this.speed <= this.level.cue * k;
    if (this.choosing) return 'sides';
    const h = this.hazards.find((o) => !o.done && within(o.at));
    if (h) return needsDuck(h.kind) ? 'duck' : 'jump';
    if (this.crystals.some((c) => !c.taken && within(c.at) && Math.abs(c.x - this.x) < REACH_X)) return 'armsUp';
    return null;
  }

  private takeOff(): void {
    this.air = { t: 0, ...JUMP };
    this.jumpWanted = -Infinity;
    this.events.push({ type: 'jump', x: this.x, y: 0 });
  }

  /** `dt` em segundos; `progress` 0–1 da rodada (a velocidade sobe aos poucos). */
  update(dt: number, progress: number): void {
    this.t += dt;
    const cruise = lerp(this.level.speed[0], this.level.speed[1], progress);
    const since = this.t - this.crashedAt;
    this.speed = cruise * (since < STUN ? 0.35 + 0.65 * (since / STUN) ** 2 : 1);
    this.dist += this.speed * dt;

    // Escolhe o túnel perto da divisão. Sem inclinar, vai pelo simples: nunca há castigo.
    const f = this.fork;
    if (f && f.chosen === null && this.dist >= f.at - DECIDE) {
      f.chosen = this.lane !== 0 ? this.lane : ((-f.rich) as -1 | 1);
      this.events.push({ type: 'fork', rich: f.chosen === f.rich, x: this.x, y: this.y });
    }
    const before = this.x;
    this.x = f && f.chosen !== null ? branchX(f, f.chosen, this.dist) : 0;
    this.vx = dt > 0 ? (this.x - before) / dt : 0;

    if (this.air) {
      this.air.t += dt;
      const p = this.air.t / this.air.time;
      if (p >= 1) {
        this.air = null;
        this.y = 0;
        this.landedAt = this.t;
        this.events.push({ type: 'land', x: this.x, y: 0 });
        if (this.t - this.jumpWanted < JUMP_BUFFER) this.takeOff();
      } else {
        this.y = 4 * this.air.height * p * (1 - p);
      }
    }

    this.collide();
    this.hazards = this.hazards.filter((o) => o.at > this.dist - BEHIND || (o.hitAt !== null && this.t - o.hitAt < 1));
    this.stars = this.stars.filter((s) => !s.taken && s.at > this.dist - BEHIND);
    this.crystals = this.crystals.filter((s) => !s.taken && s.at > this.dist - BEHIND);
    this.forks = this.forks.filter((k) => forkEnd(k) > this.dist - BEHIND);
    this.extend(progress);
  }

  private collide(): void {
    const ducked = this.t - Math.max(this.duckSeen, Math.min(this.t, this.duckHeld)) <= DUCK_GRACE;
    for (const o of this.hazards) {
      if (o.done || this.dist < o.at + LATE) continue;
      o.done = true;
      const ok = needsDuck(o.kind) ? ducked : this.y >= CLEAR_Y;
      if (ok) {
        this.events.push({ type: 'cleared', x: this.x, y: this.y });
      } else {
        o.hitAt = this.t;
        // Ainda se recuperando: passa sem castigo.
        if (!this.stunned) {
          this.crashedAt = this.t;
          this.events.push({ type: 'crash', x: this.x, y: this.y });
        }
      }
    }
    const near = (p: Pickup) => !p.taken && Math.abs(p.at - this.dist) <= 0.9 && Math.abs(p.x - this.x) <= REACH_X;
    for (const s of this.stars) {
      if (!near(s) || Math.abs(s.y - (this.y + BODY_Y)) > STAR_Y) continue;
      s.taken = true;
      this.events.push({ type: 'star', big: s.big, x: s.x, y: s.y });
    }
    const arms = this.t - Math.max(this.armsSeen, Math.min(this.t, this.armsHeld)) <= ARMS_GRACE;
    for (const c of this.crystals) {
      // Pulando, alcança o cristal até sem levantar os braços.
      if (!near(c) || !(arms || this.y > 0.8)) continue;
      c.taken = true;
      this.events.push({ type: 'crystal', big: c.big, x: c.x, y: c.y });
    }
  }

  // ---------- Montagem do trilho ----------

  private extend(progress: number): void {
    while (this.nextRow < this.dist + AHEAD) this.addRow(progress);
  }

  private pickup(list: Pickup[], x: number, y: number, at: number, big = false): void {
    list.push({ x, y, at, big, taken: false });
  }

  /** Uma fileira (um desafio só) ou, de tempos em tempos, uma bifurcação. */
  private addRow(progress: number): void {
    const lv = this.level;
    const speed = lerp(lv.speed[0], lv.speed[1], progress);
    const gap = speed * lerp(lv.gap[0], lv.gap[1], progress);
    // Nunca menos que o aviso, mais o tempo de reagir a ele.
    const space = Math.max(gap, speed * (lv.cue + 0.4));
    const n = this.rows;

    // As três primeiras fileiras ensinam: braços, pular, agachar. Depois delas, bifurcações.
    if (n >= 3 && this.sinceFork >= lv.forkEvery) {
      this.sinceFork = 0;
      const at = this.nextRow + FORK_CLEAR_BEFORE - space * 0.5;
      const fork: Fork = { at, len: speed * 3, rich: this.rnd() < 0.5 ? -1 : 1, chosen: null };
      this.forks.push(fork);
      const mid = at + SPLIT;
      const rich = fork.rich;
      // Túnel rico: cristais pendurados e uma estrela grande. O simples: uma fileira de estrelas.
      for (let d = 3; d < fork.len - 1; d += 6) this.pickup(this.crystals, branchX(fork, rich, mid + d), CRYSTAL_Y, mid + d);
      this.pickup(this.stars, branchX(fork, rich, mid + fork.len / 2 + 2), BODY_Y, mid + fork.len / 2 + 2, true);
      for (let d = 3; d < fork.len - 1; d += 6) this.pickup(this.stars, branchX(fork, -rich as -1 | 1, mid + d), BODY_Y, mid + d);
      this.nextRow = forkEnd(fork) + FORK_CLEAR_AFTER + space * 0.5;
      return;
    }

    this.rows++;
    this.sinceFork++;
    const at = this.nextRow;
    const roll = this.rnd();
    const type = n === 0 ? 'crystal' : n === 1 ? 'jump' : n === 2 ? 'duck' : roll < lv.duck ? 'duck' : roll < lv.duck + lv.jump ? 'jump' : 'crystal';

    if (type === 'duck') {
      this.hazards.push({ kind: this.rnd() < 0.6 ? 'plank' : 'bats', at, done: false, hitAt: null });
    } else if (type === 'jump') {
      this.hazards.push({ kind: 'rocks', at, done: false, hitAt: null });
      // Uma estrela no alto do pulo.
      this.pickup(this.stars, 0, BODY_Y + JUMP.height * 0.9, at - 0.5);
    } else {
      for (const d of [0, 2.2]) this.pickup(this.crystals, 0, CRYSTAL_Y, at + d);
    }
    this.nextRow = at + space;
  }
}
