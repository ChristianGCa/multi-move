import { PIXEL_HEIGHT } from '../../avatar/pixelLayer';
import type { Viewport } from '../../core/viewport';
import type { Body } from '../../pose/body';
import type { Player } from '../../pose/tracking';
import type { Difficulty } from '../../settings';
import { palette } from '../../theme/palette';
import { PIXEL_FONT } from '../../ui/hud';
import { drawIcon } from '../../ui/icons';
import { Effects, rand } from '../common/effects';
import { playerUnit } from '../common/hands';
import type { Game, GameEnv } from '../Game';
import { StillnessJudge, bodySpeed } from './stillness';

interface Level {
  /** Duração da dança (ms): sorteada, para a parada ser surpresa. */
  dance: [number, number];
  /** Tempo para parar depois que a música para, sem contar nada. */
  graceMs: number;
  /** Quanto tempo ficar de estátua. */
  holdMs: number;
  /** Quanto o corpo pode sair do lugar sem contar como mexida (SW). */
  tolerance: number;
}

const LEVELS: Record<Difficulty, Level> = {
  easy: { dance: [4500, 7000], graceMs: 1300, holdMs: 3100, tolerance: 0.35 },
  medium: { dance: [3500, 7000], graceMs: 1000, holdMs: 4100, tolerance: 0.26 },
  hard: { dance: [2500, 7000], graceMs: 800, holdMs: 5100, tolerance: 0.19 },
};

/** +1 a cada segundo parado; aguentar até o fim sem mexer vale o bônus. */
const STILL_EVERY_MS = 1000;
const PERFECT_BONUS = 3;
/** Dança: abaixo dessa velocidade (SW/s) é só tremedeira; acima do teto não rende mais. */
const DANCE_MIN = 0.4;
const DANCE_MAX = 3;
/** Quanto de dança (SW percorridos acima do mínimo) vale +1. */
const DANCE_PER_POINT = 2.2;
/** Depois de uma mexida, um instante para se ajeitar. */
const WOBBLE_MS = 700;
/** Intervalo entre poses acima disso: a velocidade não é confiável. */
const MAX_SAMPLE_GAP_MS = 300;

interface PlayerState {
  lastBody: Body | null;
  lastAt: number;
  danced: number;
  judge: StillnessJudge;
  stillMs: number;
  paid: number;
  moved: boolean;
  wobbleUntil: number;
}

/**
 * Estátua! (PRD §5.3): dançar enquanto a música toca e parar quando ela para.
 * Mexer não tira pontos: só perde o bônus e recomeça a contar o segundo.
 */
export class StatueGame implements Game {
  readonly scores: number[];
  private readonly level: Level;
  private readonly state: PlayerState[];
  private readonly fx = new Effects();
  /** Relógio do jogo (ms): não anda na pausa. */
  private t = 0;
  private phase: 'dance' | 'freeze' = 'dance';
  private phaseStart = 0;
  private phaseEnd = 0;

  constructor(private readonly env: GameEnv) {
    this.level = LEVELS[env.settings.difficulty];
    this.scores = env.players.map(() => 0);
    this.state = env.players.map(() => ({
      lastBody: null,
      lastAt: 0,
      danced: 0,
      judge: new StillnessJudge(this.level.tolerance),
      stillMs: 0,
      paid: 0,
      moved: false,
      wobbleUntil: 0,
    }));
    this.startDance();
  }

  private unit(p: Player): number {
    return playerUnit(p, this.env.frame.w);
  }

  private startDance(): void {
    this.phase = 'dance';
    this.phaseStart = this.t;
    this.phaseEnd = this.t + rand(...this.level.dance);
    this.env.music(true);
    this.env.voice.say('Dance!', { interrupt: false });
  }

  private startFreeze(): void {
    this.phase = 'freeze';
    this.phaseStart = this.t;
    this.phaseEnd = this.t + this.level.graceMs + this.level.holdMs;
    for (const s of this.state) {
      s.judge.reset();
      s.stillMs = 0;
      s.paid = 0;
      s.moved = false;
      s.wobbleUntil = 0;
    }
    this.env.music(false);
    this.env.sfx.freeze();
    this.env.voice.say('Estátua!');
  }

  /** Já passou o tempo de parar: agora vale. */
  private get judging(): boolean {
    return this.phase === 'freeze' && this.t >= this.phaseStart + this.level.graceMs;
  }

  update(dt: number, now: number): void {
    this.t += dt;
    this.env.players.forEach((p, i) => this.updatePlayer(p, i, dt, now));
    if (this.t >= this.phaseEnd) {
      if (this.phase === 'dance') this.startFreeze();
      else {
        this.payPerfect(now);
        this.startDance();
      }
    }
    this.fx.update(dt, now);
  }

  private updatePlayer(p: Player, i: number, dt: number, now: number): void {
    const s = this.state[i];
    if (!p.body || !p.isPresent(now)) {
      s.lastBody = null;
      s.judge.reset();
      return;
    }
    // A detecção é mais lenta que o desenho: mede só quando chega uma pose nova.
    const body = p.body;
    const isNew = body !== s.lastBody;
    const gap = this.t - s.lastAt;
    const prev = gap <= MAX_SAMPLE_GAP_MS ? s.lastBody : null;
    if (isNew) {
      s.lastBody = body;
      s.lastAt = this.t;
    }

    if (this.phase === 'dance') {
      if (!isNew || !prev) return;
      const speed = Math.min(DANCE_MAX, bodySpeed(prev, body, gap, this.unit(p)));
      if (speed > DANCE_MIN) s.danced += ((speed - DANCE_MIN) * gap) / 1000;
      if (s.danced >= DANCE_PER_POINT) {
        s.danced -= DANCE_PER_POINT;
        this.award(p, i, 1, p.color, now);
        this.env.sfx.bonus();
      }
      return;
    }

    if (!this.judging || this.t < s.wobbleUntil) return;
    if (isNew && s.judge.update(body, prev ? gap : 0, this.unit(p))) {
      s.moved = true;
      s.stillMs = 0;
      s.paid = 0;
      s.wobbleUntil = this.t + WOBBLE_MS;
      this.env.sfx.boing();
      this.env.voice.say('Opa, mexeu!', { key: 'moved', cooldownMs: 4000, interrupt: false });
      const at = this.above(p);
      this.fx.text(at.x, at.y, 'OPA!', palette.pink, now, true);
      return;
    }
    s.stillMs += dt;
    if (Math.floor(s.stillMs / STILL_EVERY_MS) > s.paid) {
      s.paid++;
      this.award(p, i, 1, palette.sun, now);
      this.env.sfx.star();
    }
  }

  /** Quem ficou de estátua até o fim, sem mexer nenhuma vez. */
  private payPerfect(now: number): void {
    let any = false;
    this.env.players.forEach((p, i) => {
      const s = this.state[i];
      if (s.moved || s.paid < Math.floor(this.level.holdMs / STILL_EVERY_MS) || !p.isPresent(now)) return;
      any = true;
      this.award(p, i, PERFECT_BONUS, palette.sun, now);
      const at = this.above(p);
      this.fx.burst(at.x, at.y, 0.3 * this.unit(p), palette.sun, 24, this.unit(p), this.env.frame.h / PIXEL_HEIGHT, now, 1.5);
    });
    if (any) this.env.sfx.gold();
  }

  private award(p: Player, i: number, pts: number, color: string, now: number): void {
    this.scores[i] += pts;
    const at = this.above(p);
    this.fx.text(at.x, at.y, `+${pts}`, color, now, pts > 1);
  }

  /** Um pouco acima da cabeça, em pixels do frame (sem sair da parte visível). */
  private above(p: Player): { x: number; y: number } {
    const u = this.unit(p);
    const vis = this.env.visible();
    const x = p.head?.x ?? p.center?.x ?? this.env.frame.w / 2;
    const y = p.head ? p.head.y - p.head.r - 0.45 * u : (p.center?.y ?? this.env.frame.h / 2) - 1.4 * u;
    return { x, y: Math.max(vis.y + vis.h * 0.3, y) };
  }

  // ---------- Desenho ----------

  render(ctx: CanvasRenderingContext2D, view: Viewport, now: number): void {
    const W = ctx.canvas.width;
    const H = ctx.canvas.height;
    const px = H / PIXEL_HEIGHT;
    const dance = this.phase === 'dance';

    ctx.save();
    if (dance) this.drawNotes(ctx, W, H, px);
    else this.drawIce(ctx, W, H, px);

    // Aviso grande: com o som desligado, dá para jogar só olhando.
    const size = Math.round(H * 0.09);
    const y = H * 0.135;
    const color = dance ? palette.sun : palette.cyan;
    const text = dance ? 'DANCE!' : 'ESTÁTUA!';
    const pulse = dance ? 1 + 0.08 * Math.sin(this.t / 110) : 1;
    ctx.font = `${Math.round(H * 0.045 * pulse)}px ${PIXEL_FONT}`;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    const textW = ctx.measureText(text).width;
    const x = (W - textW - size) / 2;
    ctx.fillStyle = 'rgba(26, 18, 38, 0.8)';
    ctx.fillRect(x - px * 4, y - size / 2 - px * 2, size + textW + px * 10, size + px * 4);
    drawIcon(ctx, dance ? 'music' : 'statue', x + size / 2, y, size, color);
    ctx.fillStyle = color;
    ctx.fillText(text, x + size + px * 2, y + px);

    if (!dance) {
      this.env.players.forEach((p, i) => this.drawStillBar(ctx, view, p, i, px));
    }
    ctx.restore();
    this.fx.render(ctx, view, now, px);
  }

  /** Barra na barriga (sem tapar o rosto) que enche enquanto a criança fica parada. */
  private drawStillBar(ctx: CanvasRenderingContext2D, view: Viewport, p: Player, i: number, px: number): void {
    if (!p.body || !p.center) return;
    const s = this.state[i];
    const c = view.frameToScreen(p.center.x, p.center.y + 0.7 * this.unit(p));
    const w = Math.round((1.4 * this.unit(p) * view.scale) / px) * px;
    const h = px * 4;
    const shake = this.t < s.wobbleUntil ? Math.sin(this.t / 20) * px * 2 : 0;
    const x = c.x - w / 2 + shake;
    ctx.fillStyle = palette.ink;
    ctx.fillRect(x - px, c.y - px, w + px * 2, h + px * 2);
    ctx.fillStyle = palette.dusk;
    ctx.fillRect(x, c.y, w, h);
    ctx.fillStyle = s.moved ? palette.pink : palette.cyan;
    ctx.fillRect(x, c.y, w * Math.min(1, s.stillMs / this.level.holdMs), h);
  }

  /** Dança: notas musicais subindo pelas laterais. */
  private drawNotes(ctx: CanvasRenderingContext2D, W: number, H: number, px: number): void {
    const colors = [palette.sun, palette.pink, palette.leaf, palette.cyan];
    for (let k = 0; k < 8; k++) {
      const phase = (this.t / 3600 + k / 8) % 1;
      const left = k % 2 === 0;
      const x = (left ? 0.05 : 0.91) * W + Math.sin(this.t / 400 + k * 2) * W * 0.02;
      const y = H * (1.02 - phase * 0.8);
      ctx.globalAlpha = Math.min(1, (1 - phase) * 3);
      ctx.fillStyle = colors[k % colors.length];
      ctx.fillRect(x, y, px * 5, px * 4);
      ctx.fillRect(x + px * 4, y - px * 10, px * 2, px * 12);
      ctx.fillRect(x + px * 4, y - px * 10, px * 6, px * 3);
    }
    ctx.globalAlpha = 1;
  }

  /** Estátua: moldura de gelo em volta da tela. */
  private drawIce(ctx: CanvasRenderingContext2D, W: number, H: number, px: number): void {
    ctx.fillStyle = 'rgba(47, 214, 232, 0.14)';
    ctx.fillRect(0, 0, W, H);
    const grow = Math.min(1, (this.t - this.phaseStart) / 250);
    const step = px * 8;
    ctx.fillStyle = palette.cyan;
    ctx.globalAlpha = 0.7;
    for (let x = 0, k = 0; x < W; x += step, k++) {
      const len = (6 + ((k * 7) % 11)) * px * grow;
      ctx.fillRect(x, 0, step, len);
      ctx.fillRect(x + px * 2, len, step - px * 4, px * 3 * grow);
      ctx.fillRect(x, H - len * 0.6, step, len * 0.6);
    }
    for (let y = 0, k = 0; y < H; y += step, k++) {
      const len = (4 + ((k * 5) % 7)) * px * grow;
      ctx.fillRect(0, y, len, step);
      ctx.fillRect(W - len, y, len, step);
    }
    ctx.globalAlpha = 1;
  }
}
