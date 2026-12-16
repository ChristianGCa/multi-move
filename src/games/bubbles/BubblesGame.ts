import type { Viewport } from '../../core/viewport';
import { PIXEL_HEIGHT } from '../../avatar/pixelLayer';
import { LM, type Body, type Vec } from '../../pose/body';
import type { Box } from '../../pose/calibration';
import type { Player } from '../../pose/tracking';
import type { Difficulty } from '../../settings';
import { palette } from '../../theme/palette';
import { FONT } from '../../ui/hud';
import type { Game, GameEnv } from '../Game';
import { bubbleSprite, type BubbleKind } from './sprites';

// Todas as medidas em SW (shoulderWidth do jogador), PRD §5.1.

/** Raio da hitbox da mão (uma mão de criança tem uns 0,25 SW de largura: já sobra margem). */
const HAND_R = 0.2;
/** Tabela de dificuldade do PRD (raios revistos no teste: os originais cobriam o corpo todo). */
const LEVELS: Record<Difficulty, { count: number; speed: number; radius: number; giantRadius: number }> = {
  easy: { count: 3, speed: 0.6, radius: 0.32, giantRadius: 0.6 },
  medium: { count: 5, speed: 0.9, radius: 0.26, giantRadius: 0.55 },
  hard: { count: 7, speed: 1.3, radius: 0.2, giantRadius: 0.5 },
};
const POINTS: Record<BubbleKind, number> = { normal: 1, gold: 3, giant: 5 };
const GOLD_CHANCE = 0.1;
const GOLD_SPEED = 1.6;
const GIANT_CHANCE = 0.1;
const GIANT_SPEED = 0.55;
/** Sem gigante no comecinho, e no máximo uma a cada tanto tempo por jogador. */
const GIANT_FIRST_MS = 6000;
const GIANT_COOLDOWN_MS = 9000;
/** As duas mãos contam "ao mesmo tempo" se tocaram a gigante dentro dessa janela. */
const BOTH_HANDS_MS = 450;
/** Zigue-zague. */
const ZIGZAG_AMP = 0.22;
const ZIGZAG_HZ = 0.35;
/** Acima do alcance a bolha some devagar (escapou, sem perder ponto). */
const FADE_MS = 450;
/** Visibilidade mínima de um landmark da mão (baixa: em dúvida, a criança ganha). */
const HAND_MIN_VIS = 0.3;
/** Sem ver a mão por mais que isso, não liga a posição antiga à nova (sem "varrer" a tela). */
const SWEEP_MAX_GAP_MS = 200;

interface Bubble {
  owner: number;
  kind: BubbleKind;
  /** Centro em pixels do frame; x0 é o eixo do zigue-zague. */
  x0: number;
  x: number;
  y: number;
  r: number;
  /** Pixels do frame por ms. */
  speed: number;
  phase: number;
  amp: number;
  born: number;
  /** Quando escapou por cima (começa a sumir). */
  fadingSince: number | null;
  /** Último toque de cada mão (bolha gigante). */
  touched: [number, number];
  wobbleUntil: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  born: number;
  life: number;
  color: string;
  size: number;
}

interface FloatText {
  x: number;
  y: number;
  text: string;
  color: string;
  born: number;
  big: boolean;
}

interface Hand {
  pos: Vec | null;
  prev: Vec | null;
  seen: number;
}

/** Ponto médio de pulso, indicador e mindinho (PRD §5.1), só com os visíveis. */
function handPoint(body: Body, side: 'left' | 'right'): Vec | null {
  const ids = side === 'left' ? [LM.leftWrist, LM.leftIndex, LM.leftPinky] : [LM.rightWrist, LM.rightIndex, LM.rightPinky];
  let x = 0;
  let y = 0;
  let n = 0;
  for (const i of ids) {
    const p = body[i];
    if (p.v < HAND_MIN_VIS) continue;
    x += p.x;
    y += p.y;
    n++;
  }
  return n ? { x: x / n, y: y / n } : null;
}

/** Distância de um ponto ao segmento a→b. */
function distToSegment(p: Vec, a: Vec, b: Vec): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2)) : 0;
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

const rand = (a: number, b: number) => a + Math.random() * (b - a);

/**
 * Bolhas (PRD §5.1): bolhas sobem dentro do alcance de cada jogador e ele
 * estoura com as mãos. Dourada vale 3, gigante vale 5 e precisa das duas mãos.
 */
export class BubblesGame implements Game {
  readonly scores: number[];
  private bubbles: Bubble[] = [];
  private particles: Particle[] = [];
  private texts: FloatText[] = [];
  private hands: Hand[][];
  private nextSpawn: number[];
  private lastGiant: number[];
  private started = -1;
  private readonly level: (typeof LEVELS)[Difficulty];
  private giantExplained = false;

  constructor(private readonly env: GameEnv) {
    this.level = LEVELS[env.settings.difficulty];
    this.scores = env.players.map(() => 0);
    this.hands = env.players.map(() => [
      { pos: null, prev: null, seen: -Infinity },
      { pos: null, prev: null, seen: -Infinity },
    ]);
    this.nextSpawn = env.players.map(() => 0);
    this.lastGiant = env.players.map(() => -Infinity);
  }

  // ---------- Medidas por jogador ----------

  private unit(p: Player): number {
    return p.calibration?.shoulderWidth || p.unit || this.env.frame.w * 0.12;
  }

  /** Faixa horizontal permitida: a tela toda em 1P, a metade do jogador em 2P. */
  private lane(p: Player): [number, number] {
    const W = this.env.frame.w;
    if (this.env.players.length === 1) return [0, W];
    return p.index === 0 ? [0, W / 2] : [W / 2, W];
  }

  /**
   * Alcance atual do jogador: o reachBox da calibração, acompanhando o corpo
   * para os lados (se a criança andou um pouco, as bolhas vão junto).
   */
  private reach(p: Player): Box {
    const { w: W, h: H } = this.env.frame;
    const u = this.unit(p);
    const cal = p.calibration;
    const box: Box = cal
      ? { ...cal.reachBox }
      : { x: (p.center?.x ?? W / 2) - 1.8 * u, y: H * 0.15, w: 3.6 * u, h: H * 0.7 };
    if (cal && p.center) box.x += p.center.x - cal.homeX;
    const [minX, maxX] = this.lane(p);
    // Encaixa na faixa do jogador sem encolher além de 2 SW.
    const w = Math.min(box.w, maxX - minX);
    box.x = Math.max(minX, Math.min(maxX - w, box.x));
    box.w = Math.max(w, Math.min(2 * u, maxX - minX));
    box.y = Math.max(0, box.y);
    box.h = Math.min(H - box.y, box.h);
    return box;
  }

  // ---------- Atualização ----------

  update(dt: number, now: number): void {
    if (this.started < 0) this.started = now;
    const players = this.env.players;

    players.forEach((p, i) => {
      this.updateHands(p, i, now);
      this.spawn(p, i, now);
    });

    for (const b of this.bubbles) this.move(b, dt, now);
    for (const b of this.bubbles) this.collide(b, now);
    this.bubbles = this.bubbles.filter((b) => !(b.fadingSince !== null && now - b.fadingSince > FADE_MS) && b.r > 0);

    for (const pt of this.particles) {
      const g = pt.size * 0.00015; // gravidade das partículas
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += g * dt;
    }
    this.particles = this.particles.filter((pt) => now - pt.born < pt.life);
    this.texts = this.texts.filter((t) => now - t.born < 900);
  }

  private updateHands(p: Player, i: number, now: number): void {
    const body = p.isPresent(now) ? p.body : null;
    (['left', 'right'] as const).forEach((side, h) => {
      const hand = this.hands[i][h];
      const pos = body ? handPoint(body, side) : null;
      hand.prev = pos && hand.pos && now - hand.seen < SWEEP_MAX_GAP_MS ? hand.pos : null;
      hand.pos = pos;
      if (pos) hand.seen = now;
    });
  }

  private spawn(p: Player, i: number, now: number): void {
    const lv = this.level;
    const mine = this.bubbles.filter((b) => b.owner === i && b.fadingSince === null);
    if (mine.length >= lv.count || now < this.nextSpawn[i]) return;

    const u = this.unit(p);
    const box = this.reach(p);
    const playing = now - this.started;
    let kind: BubbleKind = 'normal';
    const giantOnScreen = mine.some((b) => b.kind === 'giant');
    if (!giantOnScreen && playing > GIANT_FIRST_MS && now - this.lastGiant[i] > GIANT_COOLDOWN_MS && Math.random() < GIANT_CHANCE) {
      kind = 'giant';
      this.lastGiant[i] = now;
    } else if (Math.random() < GOLD_CHANCE) {
      kind = 'gold';
    }

    const r = (kind === 'giant' ? lv.giantRadius : lv.radius) * u;
    const speed = ((lv.speed * u) / 1000) * (kind === 'gold' ? GOLD_SPEED : kind === 'giant' ? GIANT_SPEED : 1);
    const amp = kind === 'giant' ? ZIGZAG_AMP * 0.4 * u : ZIGZAG_AMP * u;
    // Fica longe das bordas do alcance (braço todo esticado é difícil para os pequenos).
    const inset = Math.min(box.w / 2, r + amp + box.w * 0.06);
    const minX = box.x + inset;
    const maxX = box.x + box.w - inset;

    // Escolhe, entre algumas tentativas, o x mais longe das outras bolhas de baixo.
    let x0 = (minX + maxX) / 2;
    let best = -1;
    for (let k = 0; k < 6; k++) {
      const cand = rand(minX, maxX);
      const gap = Math.min(Infinity, ...mine.map((b) => Math.abs(b.x0 - cand) + Math.max(0, box.y + box.h - b.y) * 0.5));
      if (gap > best) {
        best = gap;
        x0 = cand;
      }
    }

    // No começo da partida já enche a tela, com as bolhas escalonadas na altura.
    const filling = playing < 400;
    const bottom = box.y + box.h + r;
    const y = filling ? bottom - (mine.length + 0.5) * (box.h / lv.count) * 0.8 : bottom;

    this.bubbles.push({
      owner: i,
      kind,
      x0,
      x: x0,
      y,
      r,
      speed,
      phase: rand(0, Math.PI * 2),
      amp,
      born: now,
      fadingSince: null,
      touched: [-Infinity, -Infinity],
      wobbleUntil: 0,
    });

    // Intervalo para as bolhas saírem espaçadas na subida.
    const riseMs = (box.h + 2 * r) / ((lv.speed * u) / 1000);
    this.nextSpawn[i] = filling ? now : now + Math.max(350, (riseMs / lv.count) * rand(0.6, 1.1));

    if (kind === 'giant' && !this.giantExplained) {
      this.giantExplained = true;
      this.env.voice.say('Bolha gigante! Bata palmas nela com as duas mãos!', { interrupt: false });
    }
  }

  private move(b: Bubble, dt: number, now: number): void {
    const p = this.env.players[b.owner];
    b.y -= b.speed * dt;
    b.x = b.x0 + Math.sin(((now - b.born) / 1000) * Math.PI * 2 * ZIGZAG_HZ + b.phase) * b.amp;
    // Passou do topo do alcance: escapou (não tira ponto, só some).
    if (b.fadingSince === null && b.y + b.r * 0.3 < this.reach(p).y) b.fadingSince = now;
  }

  private collide(b: Bubble, now: number): void {
    if (b.fadingSince !== null && now - b.fadingSince > FADE_MS * 0.6) return;
    const p = this.env.players[b.owner];
    const reach = b.r + HAND_R * this.unit(p);
    const hands = this.hands[b.owner];
    let hit = false;
    hands.forEach((h, side) => {
      if (!h.pos) return;
      const d = h.prev ? distToSegment(b, h.prev, h.pos) : Math.hypot(b.x - h.pos.x, b.y - h.pos.y);
      if (d > reach) return;
      if (b.kind !== 'giant') {
        hit = true;
        return;
      }
      if (now - b.touched[side] > BOTH_HANDS_MS && now > b.wobbleUntil) {
        // Primeiro toque de uma mão: balança e espera a outra.
        b.wobbleUntil = now + 250;
        this.env.sfx.boing();
      }
      b.touched[side] = now;
    });
    if (b.kind === 'giant') {
      const [l, r] = b.touched;
      hit = now - l < BOTH_HANDS_MS && now - r < BOTH_HANDS_MS;
      if (!hit && (now - l < 50 || now - r < 50)) {
        this.env.voice.say('Use as duas mãos!', { key: 'giant-hint', cooldownMs: 7000, interrupt: false });
      }
    }
    if (hit) this.pop(b, now);
  }

  private pop(b: Bubble, now: number): void {
    const pts = POINTS[b.kind];
    this.scores[b.owner] += pts;
    b.r = 0; // marcada para sair
    const color = b.kind === 'gold' ? palette.sun : this.env.players[b.owner].color;
    const u = this.unit(this.env.players[b.owner]);
    const n = b.kind === 'giant' ? 28 : b.kind === 'gold' ? 18 : 12;
    const pxFrame = this.env.frame.h / PIXEL_HEIGHT;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + rand(-0.2, 0.2);
      const v = rand(0.25, 0.6) * (u / 300) * (b.kind === 'giant' ? 1.6 : 1);
      this.particles.push({
        x: b.x + Math.cos(a) * b.r * 0.7,
        y: b.y + Math.sin(a) * b.r * 0.7,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - 0.1 * (u / 300),
        born: now,
        life: rand(400, 700),
        color: k % 3 === 0 ? palette.paper : color,
        size: pxFrame * (k % 4 === 0 ? 2 : 1),
      });
    }
    this.texts.push({ x: b.x, y: b.y - u * 0.2, text: `+${pts}`, color, born: now, big: pts > 1 });
    if (b.kind === 'gold') this.env.sfx.gold();
    else if (b.kind === 'giant') this.env.sfx.giant();
    else this.env.sfx.pop(rand(0.85, 1.2));
  }

  // ---------- Desenho ----------

  render(ctx: CanvasRenderingContext2D, view: Viewport, now: number): void {
    const H = ctx.canvas.height;
    /** Tamanho do pixel de arte na tela (grade de 320×180, PRD §7). */
    const px = H / PIXEL_HEIGHT;
    const snap = (v: number) => Math.round(v / px) * px;

    ctx.save();
    ctx.imageSmoothingEnabled = false;

    // Marcador das mãos: mostra onde a mão "pega" (ajuda muito no modo personagens).
    this.env.players.forEach((p, i) => {
      const r = HAND_R * this.unit(p) * view.scale;
      for (const h of this.hands[i]) {
        if (!h.pos || now - h.seen > 300) continue;
        const s = view.frameToScreen(h.pos.x, h.pos.y);
        ctx.globalAlpha = 0.55;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(2, px);
        ctx.setLineDash([px * 2, px * 2]);
        ctx.beginPath();
        ctx.arc(snap(s.x), snap(s.y), r, 0, Math.PI * 2);
        ctx.stroke();
      }
    });
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;

    for (const b of this.bubbles) {
      const p = this.env.players[b.owner];
      const fade = b.fadingSince === null ? 1 : Math.max(0, 1 - (now - b.fadingSince) / FADE_MS);
      const wob = now < b.wobbleUntil ? 1 + Math.sin(now / 25) * 0.08 : 1;
      const s = view.frameToScreen(b.x, b.y);
      const n = Math.max(8, Math.round((2 * b.r * view.scale * wob) / px));
      const size = n * px;
      ctx.globalAlpha = fade;
      ctx.drawImage(bubbleSprite(b.kind, p.color, n), snap(s.x - size / 2), snap(s.y - size / 2), size, size);
      if (b.kind === 'gold') this.drawSparkles(ctx, s.x, s.y, size / 2, px, now, snap);
    }
    ctx.globalAlpha = 1;

    for (const pt of this.particles) {
      const s = view.frameToScreen(pt.x, pt.y);
      const k = Math.max(1, Math.round((pt.size * view.scale) / px)) * px;
      ctx.globalAlpha = 1 - (now - pt.born) / pt.life;
      ctx.fillStyle = pt.color;
      ctx.fillRect(snap(s.x), snap(s.y), k, k);
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const t of this.texts) {
      const age = (now - t.born) / 900;
      const s = view.frameToScreen(t.x, t.y);
      const fontPx = Math.round(H * (t.big ? 0.1 : 0.07));
      const y = s.y - age * H * 0.08;
      ctx.globalAlpha = Math.min(1, 2 - age * 2);
      ctx.font = `700 ${fontPx}px ${FONT}`;
      ctx.fillStyle = palette.ink;
      ctx.fillText(t.text, s.x + px, y + px);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, s.x, y);
    }
    ctx.restore();
  }

  /** Brilhinhos girando em volta da bolha dourada. */
  private drawSparkles(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    r: number,
    px: number,
    now: number,
    snap: (v: number) => number,
  ): void {
    ctx.fillStyle = palette.paper;
    for (let k = 0; k < 4; k++) {
      const a = now / 400 + (k * Math.PI) / 2;
      const on = Math.floor(now / 120 + k) % 3 !== 0;
      if (!on) continue;
      const sx = snap(x + Math.cos(a) * (r + px * 3));
      const sy = snap(y + Math.sin(a) * (r + px * 3));
      ctx.fillRect(sx - px, sy, px * 3, px);
      ctx.fillRect(sx, sy - px, px, px * 3);
    }
  }
}
