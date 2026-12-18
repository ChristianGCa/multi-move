import { PIXEL_HEIGHT } from '../../avatar/pixelLayer';
import type { Viewport } from '../../core/viewport';
import type { Player } from '../../pose/tracking';
import type { Difficulty } from '../../settings';
import { palette } from '../../theme/palette';
import { PIXEL_FONT, drawCheck, drawProgressRing } from '../../ui/hud';
import { Effects } from '../common/effects';
import { playerUnit } from '../common/hands';
import type { Game, GameEnv } from '../Game';
import { armPath, drawFigure, strokePath } from './figure';
import { POSES, SIMILAR_POSE, armLandmarks, armMatches, flip, isResting, poseDistance, type ArmPose } from './poses';

interface Level {
  /** Erro aceito em cada parte do braço (graus). */
  tolerance: number;
  /** Quanto tempo segurar a pose. */
  holdMs: number;
  /** Tempo máximo em cada pose. */
  limitMs: number;
}

const LEVELS: Record<Difficulty, Level> = {
  // Revisto no teste: com 38° no fácil, uma pose mal feita já passava.
  easy: { tolerance: 28, holdMs: 900, limitMs: 9000 },
  medium: { tolerance: 24, holdMs: 1000, limitMs: 7000 },
  hard: { tolerance: 20, holdMs: 1100, limitMs: 5500 },
};

const POINTS = 2;
/** Acertou nesse começo do tempo da pose: ponto extra. */
const FAST_PART = 0.4;
/** Quase: chegou a acertar um dos braços antes de o tempo acabar. */
const ALMOST_POINTS = 1;
/** Os dois jogadores fizeram a pose: ponto extra para cada um. */
const TOGETHER_BONUS = 1;
/** Pausa para comemorar entre uma pose e outra. */
const REST_MS = 900;

const SIDES = [-1, 1] as const;

interface PlayerState {
  /** Braços certos agora: [esquerda, direita] da tela. */
  ok: [boolean, boolean];
  /** Acertou pelo menos um braço nesta pose. */
  tried: boolean;
  holdMs: number;
  done: boolean;
}

/**
 * Imite! (docs/games/mimic.md): aparece uma pose de braços, e cada criança a copia. Os
 * braços pedidos aparecem em volta do corpo dela, como na calibração. Se o
 * tempo acaba, vem outra pose, sem perder pontos.
 */
export class MimicGame implements Game {
  readonly scores: number[];
  private readonly level: Level;
  private readonly state: PlayerState[];
  private readonly fx = new Effects();
  private bag: ArmPose[] = [];
  private pose!: ArmPose;
  /** Relógio do jogo (ms): não anda na pausa. */
  private t = 0;
  private poseStart = 0;
  /** Descanso entre poses: quando a próxima aparece. */
  private restUntil: number | null = null;

  constructor(private readonly env: GameEnv) {
    this.level = LEVELS[env.settings.difficulty];
    this.scores = env.players.map(() => 0);
    this.state = env.players.map(() => ({ ok: [false, false], tried: false, holdMs: 0, done: false }));
    this.nextPose();
  }

  private unit(p: Player): number {
    return playerUnit(p, this.env.frame.w);
  }

  /**
   * Sorteia sem repetir até passar por todas, e nunca uma pose parecida com a
   * anterior (nem espelhada): a criança precisa perceber que mudou.
   */
  private nextPose(): void {
    const prev: ArmPose | undefined = this.pose;
    const shuffled = () => {
      const bag = POSES[this.env.settings.difficulty].filter((p) => p.name !== prev?.name);
      for (let i = bag.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [bag[i], bag[j]] = [bag[j], bag[i]];
      }
      return bag;
    };
    // Cada pose em um dos dois lados, o mais diferente da anterior.
    const oriented = (p: ArmPose): ArmPose => {
      const options = Math.random() < 0.5 ? [p, flip(p)] : [flip(p), p];
      return prev ? options.find((o) => poseDistance(o, prev) > SIMILAR_POSE) ?? options[0] : options[0];
    };
    const differs = (p: ArmPose) => !prev || poseDistance(oriented(p), prev) > SIMILAR_POSE;
    if (!this.bag.length) this.bag = shuffled();
    let k = this.bag.findIndex(differs);
    if (k < 0) {
      // As que sobraram são todas parecidas com a anterior: o saco recomeça.
      this.bag = shuffled();
      k = Math.max(0, this.bag.findIndex(differs));
    }
    const [next] = this.bag.splice(k, 1);
    this.pose = oriented(next);
    this.poseStart = this.t;
    this.restUntil = null;
    for (const s of this.state) {
      s.ok = [false, false];
      s.tried = false;
      s.holdMs = 0;
      s.done = false;
    }
    this.env.sfx.hint();
  }

  update(dt: number, now: number): void {
    this.t += dt;
    this.fx.update(dt, now);
    if (this.restUntil !== null) {
      if (this.t >= this.restUntil) this.nextPose();
      return;
    }
    this.env.players.forEach((p, i) => this.updatePlayer(p, i, dt, now));

    const allDone = this.state.every((s) => s.done);
    if (allDone) {
      if (this.state.length === 2) {
        this.env.players.forEach((p, i) => this.award(p, i, TOGETHER_BONUS, palette.sun, now, 0.6));
        this.env.sfx.giant();
      }
      this.restUntil = this.t + REST_MS;
    } else if (this.t - this.poseStart >= this.level.limitMs) {
      this.env.players.forEach((p, i) => {
        const s = this.state[i];
        if (s.done || !s.tried) return;
        this.award(p, i, ALMOST_POINTS, p.color, now);
        this.env.sfx.bonus();
      });
      this.restUntil = this.t + REST_MS;
    }
  }

  private updatePlayer(p: Player, i: number, dt: number, now: number): void {
    const s = this.state[i];
    if (s.done) return;
    const body = p.isPresent(now) ? p.body : null;
    const { mirror } = this.env.settings;
    const before = s.ok;
    s.ok = body
      ? [
          armMatches(body, this.pose.left, -1, mirror, this.level.tolerance),
          armMatches(body, this.pose.right, 1, mirror, this.level.tolerance),
        ]
      : [false, false];
    if (!s.tried && s.ok.some((ok, k) => ok && !before[k])) this.env.sfx.hover();
    if ((s.ok[0] && !isResting(this.pose.left)) || (s.ok[1] && !isResting(this.pose.right))) s.tried = true;

    // Tremeu um instante: o progresso desce devagar, em vez de zerar.
    s.holdMs = s.ok[0] && s.ok[1] ? s.holdMs + dt : Math.max(0, s.holdMs - dt * 0.5);
    if (s.holdMs < this.level.holdMs) return;
    s.done = true;
    const fast = this.t - this.poseStart < this.level.limitMs * FAST_PART;
    this.award(p, i, POINTS + (fast ? 1 : 0), palette.leaf, now);
    this.env.sfx.star();
    const c = p.center;
    if (c) this.fx.burst(c.x, c.y, 0.8 * this.unit(p), p.color, 20, this.unit(p), this.env.frame.h / PIXEL_HEIGHT, now, 1.4);
  }

  /** `lift` (SW) sobe o número, para dois não ficarem em cima um do outro. */
  private award(p: Player, i: number, pts: number, color: string, now: number, lift = 0): void {
    this.scores[i] += pts;
    const u = this.unit(p);
    const vis = this.env.visible();
    const x = p.center?.x ?? this.env.frame.w / 2;
    const y = (p.center?.y ?? this.env.frame.h / 2) - (1.4 + lift) * u;
    this.fx.text(x, Math.max(vis.y + vis.h * 0.25, y), `+${pts}`, color, now, true);
  }

  // ---------- Desenho ----------

  render(ctx: CanvasRenderingContext2D, view: Viewport, now: number): void {
    const px = ctx.canvas.height / PIXEL_HEIGHT;
    this.drawCard(ctx, px);
    this.env.players.forEach((p, i) => this.drawGuide(ctx, view, p, i));
    this.fx.render(ctx, view, now, px);
  }

  /** Braços pedidos em volta do corpo da criança: cada um fica verde quando acerta. */
  private drawGuide(ctx: CanvasRenderingContext2D, view: Viewport, p: Player, i: number): void {
    const body = p.body;
    if (!body) return;
    const s = this.state[i];
    const unit = (p.bodyScale || this.unit(p)) * view.scale;
    const head = p.head && view.frameToScreen(p.head.x, p.head.y - p.head.r);

    if (s.done) {
      // No peito: os pontos sobem acima da cabeça.
      const c = p.center && view.frameToScreen(p.center.x, p.center.y);
      if (c) drawCheck(ctx, c.x, c.y + unit * 0.5, unit * 0.3, palette.leaf);
      return;
    }
    if (this.restUntil !== null) return;
    ctx.save();
    ctx.lineCap = ctx.lineJoin = 'round';
    SIDES.forEach((side, k) => {
      const shoulder = body[armLandmarks(side, this.env.settings.mirror)[0]];
      const path = armPath(view.frameToScreen(shoulder.x, shoulder.y), side === -1 ? this.pose.left : this.pose.right, side, unit);
      const color = s.ok[k] ? palette.leaf : p.color;
      ctx.setLineDash([]);
      ctx.globalAlpha = s.ok[k] ? 0.6 : 0.35;
      ctx.strokeStyle = color;
      ctx.lineWidth = 0.36 * unit;
      strokePath(ctx, path);
      ctx.globalAlpha = 1;
      ctx.lineWidth = Math.max(3, 0.05 * unit);
      ctx.strokeStyle = palette.paper;
      ctx.setLineDash([0.12 * unit, 0.14 * unit]);
      strokePath(ctx, path);
      // Onde vai a mão.
      ctx.setLineDash([]);
      ctx.strokeStyle = color;
      ctx.beginPath();
      ctx.arc(path[2].x, path[2].y, 0.24 * unit, 0, Math.PI * 2);
      ctx.stroke();
    });
    ctx.restore();
    if (s.holdMs > 0 && head) {
      const r = unit * 0.28;
      drawProgressRing(ctx, head.x, Math.max(ctx.canvas.height * 0.2, head.y - r * 1.5), r, s.holdMs / this.level.holdMs, palette.leaf);
    }
  }

  /** Cartão com o bonequinho na pose: ao lado em 1P, entre os dois em 2P. A barra mostra o tempo que resta. */
  private drawCard(ctx: CanvasRenderingContext2D, px: number): void {
    const W = ctx.canvas.width;
    const H = ctx.canvas.height;
    // Em 2P, menor: cabe entre as mãos dos dois.
    const h = H * (this.env.players.length === 2 ? 0.26 : 0.32);
    const w = h * 0.95;
    const x = Math.round(this.env.players.length === 2 ? (W - w) / 2 : W - w - H * 0.04);
    // No alto, acima da linha dos ombros: não cobre os braços abertos.
    const y = Math.round(H * 0.1);
    const resting = this.restUntil !== null;
    ctx.save();
    ctx.fillStyle = 'rgba(26, 18, 38, 0.85)';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = palette.sun;
    ctx.lineWidth = px * 2;
    ctx.strokeRect(x, y, w, h);
    ctx.globalAlpha = resting ? 0.35 : 1;
    drawFigure(ctx, x + w / 2, y + h * 0.4, h * 0.19, this.pose, palette.fog, palette.sun);
    ctx.globalAlpha = 1;
    ctx.fillStyle = palette.paper;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `${Math.round(w * 0.08)}px ${PIXEL_FONT}`;
    ctx.fillText(this.pose.name, x + w / 2, y + h * 0.8);
    const left = resting ? 0 : Math.max(0, 1 - (this.t - this.poseStart) / this.level.limitMs);
    ctx.fillStyle = palette.dusk;
    ctx.fillRect(x + px * 4, y + h - px * 6, w - px * 8, px * 3);
    ctx.fillStyle = palette.sun;
    ctx.fillRect(x + px * 4, y + h - px * 6, (w - px * 8) * left, px * 3);
    ctx.restore();
  }
}
