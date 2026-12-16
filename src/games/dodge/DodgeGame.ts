import { PIXEL_HEIGHT } from '../../avatar/pixelLayer';
import type { Viewport } from '../../core/viewport';
import { LM, type Body } from '../../pose/body';
import type { Box } from '../../pose/calibration';
import type { Player } from '../../pose/tracking';
import type { Difficulty } from '../../settings';
import { palette } from '../../theme/palette';
import { drawBanner } from '../../ui/hud';
import { Effects, drawSparkles, rand } from '../common/effects';
import { Hands, playerUnit } from '../common/hands';
import type { Game, GameEnv } from '../Game';
import { blockSprite, starSprite } from './sprites';

// Todas as medidas em SW (shoulderWidth do jogador), PRD §5.2.

/** Hitbox do jogador: do nariz até isso acima, e a largura dos ombros mais essa margem de cada lado. */
const HEAD_ABOVE_NOSE = 0.8;
const SIDE_MARGIN = 0.1;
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
const overlap = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** Retângulo da cabeça e dos ombros (PRD §5.2), ou null se não dá para saber onde está a cabeça. */
export function headBox(body: Body, u: number): Box | null {
  const nose = body[LM.nose];
  const ls = body[LM.leftShoulder];
  const rs = body[LM.rightShoulder];
  const noseOk = nose.v >= 0.3;
  const shouldersOk = ls.v >= 0.3 && rs.v >= 0.3;
  if (shouldersOk) {
    const left = Math.min(ls.x, rs.x) - SIDE_MARGIN * u;
    const right = Math.max(ls.x, rs.x) + SIDE_MARGIN * u;
    const noseY = noseOk ? nose.y : Math.min(ls.y, rs.y) - 0.6 * u;
    const top = noseY - HEAD_ABOVE_NOSE * u;
    return { x: left, y: top, w: right - left, h: Math.max(ls.y, rs.y) - top };
  }
  if (!noseOk) return null;
  return { x: nose.x - 0.6 * u, y: nose.y - HEAD_ABOVE_NOSE * u, w: 1.2 * u, h: 1.4 * u };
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
  }

  private spawnBlock(p: Player, i: number, now: number, progress: number): void {
    if (now - this.started < FIRST_BLOCK_MS || now < this.nextBlock[i]) return;
    const lv = this.level;
    const u = this.unit(p);
    const size = BLOCK_SIZE * u;
    const [l, r] = this.lane(p);
    const minX = l + size / 2;
    const maxX = Math.max(minX, r - size / 2);
    const head = p.body ? headBox(p.body, u) : null;
    const clamp = (x: number) => Math.max(minX, Math.min(maxX, x));
    // Metade das vezes, mira onde a criança está (senão ela nem precisaria se mexer).
    const first = head && Math.random() < 0.5 ? head.x + head.w / 2 + rand(-0.4, 0.4) * u : rand(minX, maxX);
    const candidates = [first, ...Array.from({ length: 8 }, () => rand(minX, maxX))].map(clamp);
    const x = candidates.find((c) => this.leavesEscape(i, c, size, head, u, l, r));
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
      speed: (lerp(lv.speed[0], lv.speed[1], progress) * u) / 1000,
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
   * Justiça (PRD §5.2, colisão justa): com um bloco novo em `x`, ainda sobra
   * um lugar livre para a cabeça, que dá para alcançar andando devagar
   * durante o aviso? Conta todos os blocos que ainda não passaram da cabeça.
   */
  private leavesEscape(i: number, x: number, size: number, head: Box | null, u: number, l: number, r: number): boolean {
    const hw = head ? head.w : 1.2 * u;
    const headBottom = head ? head.y + head.h : Infinity;
    const lo = l + hw / 2;
    const hi = Math.max(lo, r - hw / 2);
    const blocked = [...this.blocks.filter((b) => b.owner === i && !b.done && b.y - b.size / 2 < headBottom), { x, size }]
      .map((b) => {
        const half = (hw + b.size * BLOCK_HITBOX) / 2 + ESCAPE_MARGIN * u;
        return [b.x - half, b.x + half] as const;
      })
      .sort((a, b) => a[0] - b[0]);
    const cx = head ? head.x + head.w / 2 : (l + r) / 2;
    const reach = (KID_SPEED * u * this.level.warnMs) / 1000;
    // Varre os trechos livres de [lo, hi] e vê se algum fica ao alcance.
    let cursor = lo;
    const free: [number, number][] = [];
    for (const [a, b] of blocked) {
      if (a > cursor) free.push([cursor, Math.min(a, hi)]);
      cursor = Math.max(cursor, b);
      if (cursor >= hi) break;
    }
    if (cursor < hi) free.push([cursor, hi]);
    return free.some(([a, b]) => b - a >= ESCAPE_MIN_GAP * u && a <= cx + reach && b >= cx - reach);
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
    const head = p.body && p.isPresent(now) ? headBox(p.body, u) : null;
    const px = this.pixel;

    // Blocos: só a cabeça e os ombros contam.
    if (head && now >= st.invincibleUntil) {
      for (const b of this.blocks) {
        if (b.owner !== i || b.done || now < b.fallAt) continue;
        const hs = (b.size * BLOCK_HITBOX) / 2;
        if (!overlap(head, { x: b.x - hs, y: b.y - hs, w: hs * 2, h: hs * 2 })) continue;
        b.done = true;
        this.scores[i] = Math.max(0, this.scores[i] - HIT_PENALTY);
        st.invincibleUntil = now + INVINCIBLE_MS;
        st.safeSince = now + INVINCIBLE_MS;
        this.env.sfx.bonk();
        this.fx.burst(b.x, b.y, b.size / 2, palette.stone, 14, u, px, now);
        this.fx.text(head.x + head.w / 2, head.y, `-${HIT_PENALTY}`, palette.ember, now, true);
        break;
      }
    }

    // Estrelas: cabeça (com folga do tamanho da estrela) ou qualquer mão.
    for (const s of this.stars) {
      if (s.owner !== i || s.done) continue;
      const byHead =
        head && s.x > head.x - s.r && s.x < head.x + head.w + s.r && s.y > head.y - s.r && s.y < head.y + head.h + s.r;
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
      this.fx.text(head.x + head.w / 2, head.y - 0.2 * u, '+1', p.color, now);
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

    this.hands.render(ctx, view, now, px, (p) => this.unit(p));

    // Atingido: contorno piscando e estrelinhas girando em volta da cabeça.
    players.forEach((p, i) => {
      const st = this.state[i];
      if (now >= st.invincibleUntil || !p.body) return;
      const head = headBox(p.body, this.unit(p));
      if (!head) return;
      const a = view.frameToScreen(head.x, head.y);
      const w = head.w * view.scale;
      if (Math.floor(now / 100) % 2 === 0) {
        ctx.strokeStyle = palette.ember;
        ctx.lineWidth = px * 2;
        ctx.strokeRect(snap(a.x), snap(a.y), snap(w), snap(head.h * view.scale));
      }
      const cx = a.x + w / 2;
      const cy = a.y;
      ctx.fillStyle = palette.sun;
      for (let k = 0; k < 3; k++) {
        const ang = now / 160 + (k * Math.PI * 2) / 3;
        const sx = snap(cx + Math.cos(ang) * w * 0.4);
        const sy = snap(cy + Math.sin(ang) * w * 0.12);
        ctx.fillRect(sx - px, sy, px * 3, px);
        ctx.fillRect(sx, sy - px, px, px * 3);
      }
    });

    ctx.restore();
    this.fx.render(ctx, view, now, px);

    const crossed = players.find((p) => this.state[p.index].crossed);
    if (crossed) drawBanner(ctx, 'sides', `Jogador ${crossed.index + 1}, volte para o seu lado!`, crossed.color);
  }
}
