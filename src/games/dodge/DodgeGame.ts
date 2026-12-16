import { PIXEL_HEIGHT } from '../../avatar/pixelLayer';
import type { Viewport } from '../../core/viewport';
import type { Head } from '../../pose/head';
import type { Player } from '../../pose/tracking';
import type { Difficulty } from '../../settings';
import { palette } from '../../theme/palette';
import { drawBanner } from '../../ui/hud';
import { HitboxPen } from '../common/debug';
import { Effects, drawSparkles, rand } from '../common/effects';
import { Hands, playerUnit } from '../common/hands';
import type { Game, GameEnv } from '../Game';
import { Bonks } from './bonk';
import { blockSprite, starSprite } from './sprites';

// Todas as medidas em SW (shoulderWidth do jogador), PRD §5.2.

/**
 * Hitbox do jogador: um círculo do tamanho da cabeça (o raio estável do
 * HeadTracker, que só muda com a distância). Os ombros não contam.
 */
const HEAD_HIT_SCALE = 1;
/** Lado do bloco desenhado e fração dele que conta na colisão (menor: em dúvida, a criança escapa). */
const BLOCK_SIZE = 0.7;
const BLOCK_HITBOX = 0.7;
const STAR_R = 0.28;
const BIG_STAR_R = 0.42;
const BIG_STAR_CHANCE = 0.12;
const HIT_PENALTY = 2;
const INVINCIBLE_MS = 1000;
/** +1 ponto a cada tanto tempo sem ser atingido. */
const BONUS_EVERY_MS = 5000;
/** Sem blocos no comecinho: dá tempo de entender o jogo. */
const FIRST_BLOCK_MS = 1500;
/** Em 2P, a faixa da chuva vai de homeX − isso até homeX + isso. */
const LANE_HALF = 1.5;
/** Lugar livre mínimo para a cabeça (em SW) e folga extra de cada bloco. */
const ESCAPE_MIN_GAP = 0.25;
const ESCAPE_MARGIN = 0.1;
/** Velocidade de uma criança pequena andando de lado (SW/s): o lugar livre tem que dar para alcançar. */
const KID_SPEED = 1.2;
/** Sem posição justa para um bloco: tenta de novo depois disso. */
const RETRY_MS = 250;
/** Passar do meio da tela mais que isso (SW) = está no lado do outro. */
const CROSS_MARGIN = 0.3;

interface Level {
  /** Velocidade de queda (SW/s) e intervalo entre blocos (ms): do começo ao fim da rodada. */
  speed: [number, number];
  every: [number, number];
  /** Tempo da sombra antes da queda (o PRD pede pelo menos 0,8 s). */
  warnMs: number;
  starEvery: number;
  starSpeed: number;
}

const LEVELS: Record<Difficulty, Level> = {
  easy: { speed: [1.6, 2.6], every: [1700, 1000], warnMs: 1200, starEvery: 1800, starSpeed: 1.2 },
  medium: { speed: [2.2, 3.4], every: [1300, 750], warnMs: 1000, starEvery: 1700, starSpeed: 1.5 },
  hard: { speed: [2.8, 4.4], every: [1000, 550], warnMs: 800, starEvery: 1600, starSpeed: 1.8 },
};

interface Block {
  owner: number;
  x: number;
  /** Centro; enquanto avisa, fica acima da área visível. */
  y: number;
  size: number;
  /** Pixels do frame por ms. */
  speed: number;
  /** Até quando a sombra avisa antes de cair. */
  fallAt: number;
  warnMs: number;
  done: boolean;
}

interface Star {
  owner: number;
  x: number;
  y: number;
  r: number;
  big: boolean;
  speed: number;
  done: boolean;
}

interface PlayerState {
  invincibleUntil: number;
  /** Desde quando conta o bônus por não ser atingido. */
  safeSince: number;
  /** Está no lado do outro jogador (2P). */
  crossed: boolean;
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** Círculo cruzando um quadrado (centro e metade do lado). */
const circleHitsSquare = (c: Head, sx: number, sy: number, half: number) => {
  const dx = Math.max(Math.abs(c.x - sx) - half, 0);
  const dy = Math.max(Math.abs(c.y - sy) - half, 0);
  return dx * dx + dy * dy < c.r * c.r;
};

/** Cabeça do jogador como hitbox (null se não dá para saber onde ela está). */
export function headHit(p: Player): Head | null {
  return p.head ? { ...p.head, r: p.head.r * HEAD_HIT_SCALE } : null;
}

/**
 * Desvia! (PRD §5.2): blocos caem do céu (com sombra de aviso antes) e a
 * criança vai para os lados para desviar. Estrelas valem pontos, pegas com a
 * cabeça ou as mãos. Ficar 5 s sem ser atingido também vale ponto.
 */
export class DodgeGame implements Game {
  readonly scores: number[];
  private blocks: Block[] = [];
  private stars: Star[] = [];
  private readonly fx = new Effects();
  private readonly bonks = new Bonks();
  private readonly hands: Hands;
  private readonly state: PlayerState[];
  private readonly level: Level;
  private nextBlock: number[];
  private nextStar: number[];
  private started = -1;
  private elapsed = 0;
  private readonly duration: number;
  private shadowExplained = false;

  constructor(private readonly env: GameEnv) {
    this.level = LEVELS[env.settings.difficulty];
    this.duration = env.settings.roundSeconds * 1000;
    this.scores = env.players.map(() => 0);
    this.hands = new Hands(env.players);
    this.state = env.players.map(() => ({ invincibleUntil: 0, safeSince: 0, crossed: false }));
    this.nextBlock = env.players.map(() => 0);
    this.nextStar = env.players.map(() => 0);
  }

  private unit(p: Player): number {
    return playerUnit(p, this.env.frame.w);
  }

  /** Tamanho do pixel de arte em pixels do frame. */
  private get pixel(): number {
    return this.env.visible().h / PIXEL_HEIGHT;
  }

  /** Faixa horizontal da chuva do jogador: a tela visível em 1P; homeX ± 1,5 SW (na metade dele) em 2P. */
  private lane(p: Player): [number, number] {
    const vis = this.env.visible();
    const [visL, visR] = [vis.x, vis.x + vis.w];
    if (this.env.players.length === 1) return [visL, visR];
    const mid = this.env.frame.w / 2;
    const [halfL, halfR] = p.index === 0 ? [visL, mid] : [mid, visR];
    const u = this.unit(p);
    const home = p.calibration?.homeX ?? (halfL + halfR) / 2;
    let l = Math.max(halfL, home - LANE_HALF * u);
    let r = Math.min(halfR, home + LANE_HALF * u);
    // Perto da borda, a faixa escorrega para dentro em vez de encolher.
    const want = Math.min(2 * LANE_HALF * u, halfR - halfL);
    if (r - l < want) {
      if (l === halfL) r = Math.min(halfR, l + want);
      else l = Math.max(halfL, r - want);
    }
    return [l, r];
  }

  // ---------- Atualização ----------

  update(dt: number, now: number): void {
    if (this.started < 0) {
      this.started = now;
      this.state.forEach((s) => (s.safeSince = now));
    }
    this.elapsed += dt;
    const progress = Math.min(1, this.elapsed / this.duration);
    this.hands.update(now);

    this.env.players.forEach((p, i) => {
      this.spawnBlock(p, i, now, progress);
      this.spawnStar(p, i, now);
      this.checkSide(p, i, now);
    });

    const vis = this.env.visible();
    const bottom = vis.y + vis.h;
    for (const b of this.blocks) {
      if (now >= b.fallAt) b.y += b.speed * dt;
      if (b.y - b.size / 2 > bottom) b.done = true;
    }
    for (const s of this.stars) {
      s.y += s.speed * dt;
      if (s.y - s.r > bottom) s.done = true;
    }

    this.env.players.forEach((p, i) => this.collide(p, i, now));
    this.blocks = this.blocks.filter((b) => !b.done);
    this.stars = this.stars.filter((s) => !s.done);
    this.fx.update(dt, now);
    this.bonks.update(dt, now);
  }

  private spawnBlock(p: Player, i: number, now: number, progress: number): void {
    if (now - this.started < FIRST_BLOCK_MS || now < this.nextBlock[i]) return;
    const lv = this.level;
    const u = this.unit(p);
    const size = BLOCK_SIZE * u;
    const [l, r] = this.lane(p);
    const minX = l + size / 2;
    const maxX = Math.max(minX, r - size / 2);
    const head = headHit(p);
    const clamp = (x: number) => Math.max(minX, Math.min(maxX, x));
    // Metade das vezes, mira onde a criança está (senão ela nem precisaria se mexer).
    const first = head && Math.random() < 0.5 ? head.x + rand(-0.4, 0.4) * u : rand(minX, maxX);
    const candidates = [first, ...Array.from({ length: 8 }, () => rand(minX, maxX))].map(clamp);
    const speed = (lerp(lv.speed[0], lv.speed[1], progress) * u) / 1000;
    const x = candidates.find((c) => this.leavesEscape(i, c, size, speed, head, u, l, r, now));
    if (x === undefined) {
      // Sem posição justa agora: tenta de novo daqui a pouco.
      this.nextBlock[i] = now + RETRY_MS;
      return;
    }
    const vis = this.env.visible();
    this.blocks.push({
      owner: i,
      x,
      y: vis.y - size / 2,
      size,
      speed,
      fallAt: now + lv.warnMs,
      warnMs: lv.warnMs,
      done: false,
    });
    this.env.sfx.warn();
    if (!this.shadowExplained) {
      this.shadowExplained = true;
      this.env.voice.say('Cuidado! Saia de baixo da sombra!', { interrupt: false });
    }
    this.nextBlock[i] = now + lerp(lv.every[0], lv.every[1], progress) * rand(0.8, 1.2);
  }

  /**
   * Justiça (PRD §5.2, colisão justa): com um bloco novo em `x`, a criança
   * ainda consegue sair de baixo de tudo andando devagar, antes de cada bloco
   * chegar na cabeça? Cada bloco tem o seu tempo até o impacto (os que já
   * estão caindo dão menos tempo que o novo).
   */
  private leavesEscape(i: number, x: number, size: number, speed: number, head: Head | null, u: number, l: number, r: number, now: number): boolean {
    const hw = head ? 2 * head.r : 0.7 * u;
    const headTop = head ? head.y - head.r : this.env.visible().y;
    const headBottom = head ? head.y + head.r : Infinity;
    const lo = l + hw / 2;
    const hi = Math.max(lo, r - hw / 2);
    const vis = this.env.visible();
    const fresh = { x, y: vis.y - size / 2, size, speed, fallAt: now + this.level.warnMs };
    // Trecho onde o centro da cabeça é atingido por cada bloco, e em quanto tempo.
    const spans = [...this.blocks.filter((b) => b.owner === i && !b.done && b.y - b.size / 2 < headBottom), fresh]
      .map((b) => {
        const half = (hw + b.size * BLOCK_HITBOX) / 2 + ESCAPE_MARGIN * u;
        const fall = Math.max(0, headTop - (b.y + (b.size * BLOCK_HITBOX) / 2)) / b.speed;
        return { a: b.x - half, b: b.x + half, t: Math.max(0, b.fallAt - now) + fall };
      })
      .sort((p, q) => p.a - q.a);
    // Junta trechos que se tocam: sair de um deles exige sair de todos.
    const merged: { a: number; b: number; t: number }[] = [];
    for (const sp of spans) {
      const last = merged[merged.length - 1];
      if (last && sp.a <= last.b) {
        last.b = Math.max(last.b, sp.b);
        last.t = Math.min(last.t, sp.t);
      } else merged.push({ ...sp });
    }
    const cx = head ? head.x : (l + r) / 2;
    const zone = merged.find((m) => cx > m.a && cx < m.b);
    if (!zone) return true; // já está num lugar livre
    const minGap = ESCAPE_MIN_GAP * u;
    const speedPx = (KID_SPEED * u) / 1000;
    const idx = merged.indexOf(zone);
    // Saída pela esquerda: precisa de espaço livre antes do trecho e de tempo para chegar.
    const leftRoom = zone.a - Math.max(lo, idx > 0 ? merged[idx - 1].b : lo);
    const rightRoom = Math.min(hi, idx < merged.length - 1 ? merged[idx + 1].a : hi) - zone.b;
    const left = zone.a > lo && leftRoom >= minGap && (cx - zone.a) / speedPx <= zone.t;
    const right = zone.b < hi && rightRoom >= minGap && (zone.b - cx) / speedPx <= zone.t;
    return left || right;
  }

  private spawnStar(p: Player, i: number, now: number): void {
    if (now < this.nextStar[i]) return;
    const lv = this.level;
    const u = this.unit(p);
    const big = Math.random() < BIG_STAR_CHANCE;
    const r = (big ? BIG_STAR_R : STAR_R) * u;
    const [l, rr] = this.lane(p);
    const minX = l + r;
    const maxX = Math.max(minX, rr - r);
    // Longe dos blocos que vão cair, para pegar a estrela não ser uma armadilha.
    const danger = this.blocks.filter((b) => b.owner === i && b.y < this.env.visible().y + this.env.visible().h / 2);
    let x = rand(minX, maxX);
    let best = -1;
    for (let k = 0; k < 6; k++) {
      const cand = rand(minX, maxX);
      const gap = Math.min(Infinity, ...danger.map((b) => Math.abs(b.x - cand)));
      if (gap > best) {
        best = gap;
        x = cand;
      }
    }
    this.stars.push({
      owner: i,
      x,
      y: this.env.visible().y - r,
      r,
      big,
      speed: ((lv.starSpeed * (big ? 0.8 : 1)) * u) / 1000,
      done: false,
    });
    this.nextStar[i] = now + lv.starEvery * rand(0.7, 1.3);
  }

  /** 2P: avisa quando alguém entra no lado do outro (PRD §5.2). */
  private checkSide(p: Player, i: number, now: number): void {
    const st = this.state[i];
    if (this.env.players.length < 2 || !p.center || !p.isPresent(now)) {
      st.crossed = false;
      return;
    }
    const mid = this.env.frame.w / 2;
    const m = CROSS_MARGIN * this.unit(p);
    const crossed = i === 0 ? p.center.x > mid + m : p.center.x < mid - m;
    if (crossed && !st.crossed) {
      this.env.voice.say(`Jogador ${i + 1}, volte para o seu lado!`, { key: `side-${i}`, cooldownMs: 5000 });
    }
    st.crossed = crossed;
  }

  private collide(p: Player, i: number, now: number): void {
    const st = this.state[i];
    const u = this.unit(p);
    const head = p.isPresent(now) ? headHit(p) : null;
    const px = this.pixel;

    // Blocos: só a cabeça conta.
    if (head && now >= st.invincibleUntil) {
      for (const b of this.blocks) {
        if (b.owner !== i || b.done || now < b.fallAt) continue;
        const hs = (b.size * BLOCK_HITBOX) / 2;
        if (!circleHitsSquare(head, b.x, b.y, hs)) continue;
        b.done = true;
        this.scores[i] = Math.max(0, this.scores[i] - HIT_PENALTY);
        st.invincibleUntil = now + INVINCIBLE_MS;
        st.safeSince = now + INVINCIBLE_MS;
        this.env.sfx.bonk();
        this.env.sfx.dizzy();
        // O bloco quica na cabeça (animação em bonk.ts) e solta umas lasquinhas.
        this.bonks.hit(i, now, INVINCIBLE_MS, b, head, u);
        this.fx.burst(b.x, head.y - head.r, b.size / 3, palette.stone, 6, u, px, now, 0.7);
        this.fx.text(head.x + (b.x < head.x ? 0.7 : -0.7) * u, head.y - head.r, `-${HIT_PENALTY}`, palette.ember, now, true);
        break;
      }
    }

    // Estrelas: cabeça (com folga do tamanho da estrela) ou qualquer mão.
    for (const s of this.stars) {
      if (s.owner !== i || s.done) continue;
      const byHead =
        head && Math.hypot(s.x - head.x, s.y - head.y) < head.r + s.r;
      const byHand = this.hands.touching(i, s, s.r, u).length > 0;
      if (!byHead && !byHand) continue;
      s.done = true;
      const pts = s.big ? 5 : 1;
      this.scores[i] += pts;
      if (s.big) this.env.sfx.gold();
      else this.env.sfx.star();
      this.fx.burst(s.x, s.y, s.r, palette.sun, s.big ? 22 : 10, u, px, now, s.big ? 1.4 : 1);
      this.fx.text(s.x, s.y - s.r, `+${pts}`, palette.sun, now, s.big);
    }

    // Bônus por ficar sem ser atingido.
    if (head && now - st.safeSince >= BONUS_EVERY_MS) {
      st.safeSince = now;
      this.scores[i] += 1;
      this.env.sfx.bonus();
      this.fx.text(head.x, head.y - head.r - 0.2 * u, '+1', p.color, now);
    }
  }

  // ---------- Desenho ----------

  render(ctx: CanvasRenderingContext2D, view: Viewport, now: number): void {
    const H = ctx.canvas.height;
    /** Tamanho do pixel de arte na tela (grade de 320×180, PRD §7). */
    const px = H / PIXEL_HEIGHT;
    const snap = (v: number) => Math.round(v / px) * px;
    const players = this.env.players;

    ctx.save();
    ctx.imageSmoothingEnabled = false;

    // 2P: linha pontilhada no meio.
    if (players.length === 2) {
      const x = snap(view.frameToScreen(this.env.frame.w / 2, 0).x);
      ctx.fillStyle = palette.paper;
      ctx.globalAlpha = 0.7;
      for (let y = 0; y < H; y += px * 6) ctx.fillRect(x - px, y, px * 2, px * 3);
      ctx.globalAlpha = 1;
    }

    // Sombras de aviso no topo: crescem e piscam mais rápido até o bloco cair.
    const warnY = snap(H * 0.075);
    for (const b of this.blocks) {
      if (now >= b.fallAt) continue;
      const t = 1 - (b.fallAt - now) / b.warnMs;
      const s = view.frameToScreen(b.x, 0);
      const w = b.size * view.scale * (0.5 + 0.5 * t);
      const blink = Math.floor(now / (t > 0.6 ? 80 : 160)) % 2 === 0;
      ctx.globalAlpha = 0.75;
      ctx.fillStyle = palette.ink;
      ctx.fillRect(snap(s.x - w / 2), warnY, snap(w), px * 3);
      if (blink) {
        // Setinha para baixo.
        ctx.fillStyle = palette.ember;
        for (let k = 0; k < 4; k++) ctx.fillRect(snap(s.x) - (3 - k) * px, warnY + (4 + k) * px, (7 - 2 * k) * px, px);
      }
    }
    ctx.globalAlpha = 1;

    for (const b of this.blocks) {
      if (now < b.fallAt) continue;
      const s = view.frameToScreen(b.x, b.y);
      const n = Math.max(6, Math.round((b.size * view.scale) / px));
      const size = n * px;
      ctx.drawImage(blockSprite(n), snap(s.x - size / 2), snap(s.y - size / 2), size, size);
    }
    this.bonks.renderDebris(ctx, view, now, px, blockSprite);

    for (const st of this.stars) {
      const s = view.frameToScreen(st.x, st.y);
      const k = Math.max(1, Math.round((2 * st.r * view.scale) / px / 11));
      const sprite = starSprite(k, st.big);
      const size = sprite.width * px;
      // Balancinho para chamar atenção.
      const bob = Math.sin(now / 150 + st.x) * px;
      ctx.drawImage(sprite, snap(s.x - size / 2), snap(s.y - size / 2 + bob), size, size);
      if (st.big) drawSparkles(ctx, s.x, s.y, size / 2, px, now);
    }

    if (this.env.settings.showHandMarkers) this.hands.render(ctx, view, now, px, (p) => this.unit(p));

    // Atingido: POW!, galo e estrelinhas de tontura, acompanhando a cabeça.
    this.bonks.render(ctx, view, now, px, (i) => {
      const head = players[i].head;
      return head ? { head, unit: this.unit(players[i]) } : null;
    });

    ctx.restore();
    this.fx.render(ctx, view, now, px);

    if (this.env.settings.debugHitboxes) {
      // Bloco encostando no círculo da cabeça = batida; estrela encostando na cabeça ou numa mão = ponto.
      const pen = new HitboxPen(ctx, view);
      players.forEach((p) => {
        const head = headHit(p);
        if (head) pen.circle(head.x, head.y, head.r);
      });
      for (const b of this.blocks) {
        if (now < b.fallAt) continue;
        const hs = (b.size * BLOCK_HITBOX) / 2;
        pen.rect({ x: b.x - hs, y: b.y - hs, w: hs * 2, h: hs * 2 });
      }
      for (const st of this.stars) pen.circle(st.x, st.y, st.r);
      this.hands.renderHitboxes(pen, (p) => this.unit(p));
      pen.done();
    }

    const crossed = players.find((p) => this.state[p.index].crossed);
    if (crossed) drawBanner(ctx, 'sides', `Jogador ${crossed.index + 1}, volte para o seu lado!`, crossed.color);
  }
}
