import type { Viewport } from '../core/viewport';
import type { Sfx } from '../core/audio';
import type { Voice } from '../core/voice';
import { CalibrationSampler, checkCalibrationPose, type PoseIssue } from '../pose/calibration';
import type { PlayerTracker } from '../pose/tracking';
import { palette } from '../theme/palette';
import { drawBanner, drawCheck, drawPlayerTag, drawProgressRing } from './hud';
import type { IconName } from './icons';
import { SilhouetteSprite, silhouetteSpec } from './silhouette';

/** Tempo segurando a pose para calibrar (PRD §4.3). */
const HOLD_MS = 1500;
/** Sem ninguém por esse tempo: mostra a dica da distância. */
const NOBODY_MS = 5000;
/** Um problema precisa durar isso antes de virar aviso (evita piscar). */
const ISSUE_STABLE_MS = 600;
/** Luminância média (0–255) abaixo da qual a sala está escura demais. */
const DARK_LUMA = 45;
const DARK_STABLE_MS = 1000;

interface Hint {
  key: string;
  icon: IconName;
  text: string;
  speech: string;
}

const HINTS = {
  intro: {
    key: 'intro',
    icon: 'armsUp',
    text: 'Fique dentro do desenho e levante os braços!',
    speech: 'Fique dentro do desenho e levante os braços!',
  },
  dark: { key: 'dark', icon: 'light', text: 'Está escuro. Acenda a luz!', speech: 'Está escuro. Acenda a luz!' },
  nobody: {
    key: 'nobody',
    icon: 'distance',
    text: 'Não estou vendo ninguém. Fique a uns 2 metros da câmera.',
    speech: 'Não estou vendo ninguém. Fique a uns dois metros da câmera.',
  },
  tooClose: { key: 'tooClose', icon: 'stepBack', text: 'Dê um passo para trás.', speech: 'Dê um passo para trás.' },
  wrongSide: { key: 'wrongSide', icon: 'sides', text: 'Cada um no seu desenho!', speech: 'Cada um no seu desenho!' },
} satisfies Record<string, Hint>;

interface Slot {
  sampler: CalibrationSampler;
  holdMs: number;
  done: boolean;
  issue: PoseIssue | null;
  issueSince: number;
}

/**
 * Calibração (PRD §4.3): cada jogador fica 1,5 s de braços para cima dentro
 * da sua silhueta. Mede shoulderWidth, reachBox e homeX e mostra diagnósticos
 * com ícone e voz.
 */
export class CalibrationScreen {
  private readonly slots: Slot[];
  private readonly sprites: SilhouetteSprite[];
  private nobodySince: number | null = null;
  private darkSince: number | null = null;
  private hint: Hint = HINTS.intro;
  private hintColor: string = palette.sun;
  private finished = false;

  constructor(
    private readonly tracker: PlayerTracker,
    private readonly voice: Voice,
    private readonly sfx: Sfx | null = null,
  ) {
    this.slots = tracker.players.map(() => ({
      sampler: new CalibrationSampler(),
      holdMs: 0,
      done: false,
      issue: null,
      issueSince: 0,
    }));
    this.sprites = tracker.players.map(() => new SilhouetteSprite());
    tracker.players.forEach((p) => (p.calibration = null));
  }

  start(now: number): void {
    this.nobodySince = now;
    this.voice.say(HINTS.intro.speech, { key: HINTS.intro.key });
  }

  /** Avança a calibração. Retorna true quando todos os jogadores calibraram. */
  update(dt: number, now: number, luminance: number): boolean {
    const players = this.tracker.players;
    const count = players.length;
    const { w: frameW, h: frameH } = this.tracker.frame;

    if (luminance < DARK_LUMA) this.darkSince ??= now;
    else this.darkSince = null;
    const dark = this.darkSince !== null && now - this.darkSince > DARK_STABLE_MS;

    if (players.some((p) => p.isPresent(now))) this.nobodySince = null;
    else this.nobodySince ??= now;
    const nobody = this.nobodySince !== null && now - this.nobodySince > NOBODY_MS;

    players.forEach((player, i) => {
      const slot = this.slots[i];
      if (slot.done) return;
      const body = player.isPresent(now) ? player.body : null;
      const issue = checkCalibrationPose(body, i, count, frameW);
      if (issue !== slot.issue) {
        slot.issue = issue;
        slot.issueSince = now;
      }
      if (!issue && body) {
        slot.holdMs += dt;
        slot.sampler.add(body);
        if (slot.holdMs >= HOLD_MS) {
          slot.done = true;
          const [minX, maxX] = count === 1 ? [0, frameW] : i === 0 ? [0, frameW / 2] : [frameW / 2, frameW];
          player.calibration = slot.sampler.result(frameW, frameH, minX, maxX);
          this.sfx?.calibrated();
          this.voice.say(count === 1 ? 'Muito bem!' : `Jogador ${i + 1} pronto!`, { interrupt: false });
        }
      } else {
        // Perder a pose por um instante não zera tudo: o progresso desce rápido, mas não some de uma vez.
        slot.holdMs = Math.max(0, slot.holdMs - dt * 2);
        if (slot.holdMs === 0) slot.sampler.reset();
      }
    });

    const stableIssue = (issue: PoseIssue) =>
      this.slots.findIndex((s) => !s.done && s.issue === issue && now - s.issueSince > ISSUE_STABLE_MS);
    const tooClose = stableIssue('tooClose');
    const wrongSide = stableIssue('wrongSide');
    let next: Hint = HINTS.intro;
    let color: string = palette.sun;
    if (dark) next = HINTS.dark;
    else if (nobody) next = HINTS.nobody;
    else if (tooClose >= 0) [next, color] = [HINTS.tooClose, players[tooClose].color];
    else if (wrongSide >= 0) next = HINTS.wrongSide;
    this.hintColor = color;

    if (next !== this.hint) {
      this.hint = next;
      this.voice.say(next.speech, { key: next.key, cooldownMs: 4000 });
    } else if (next === HINTS.intro && this.slots.every((s) => s.done || s.holdMs === 0) && !this.voice.speaking) {
      // Lembrete periódico enquanto ninguém está fazendo a pose.
      this.voice.say(next.speech, { key: next.key, cooldownMs: 12000 });
    }

    const allDone = this.slots.every((s) => s.done);
    if (allDone && !this.finished) {
      this.finished = true;
      if (count === 2) this.voice.say('Todo mundo pronto!', { interrupt: false });
    }
    return allDone;
  }

  render(ctx: CanvasRenderingContext2D, view: Viewport): void {
    const players = this.tracker.players;
    const count = players.length;
    const { w: frameW, h: frameH } = this.tracker.frame;
    const W = ctx.canvas.width;
    const H = ctx.canvas.height;

    ctx.fillStyle = 'rgba(26, 18, 38, 0.3)';
    ctx.fillRect(0, 0, W, H);

    if (count === 2) {
      const mid = view.frameToScreen(frameW / 2, 0).x;
      ctx.save();
      ctx.strokeStyle = palette.paper;
      ctx.globalAlpha = 0.6;
      ctx.lineWidth = Math.max(3, H * 0.006);
      ctx.setLineDash([H * 0.02, H * 0.02]);
      ctx.beginPath();
      ctx.moveTo(mid, 0);
      ctx.lineTo(mid, H);
      ctx.stroke();
      ctx.restore();
    }

    players.forEach((player, i) => {
      const slot = this.slots[i];
      const spec = silhouetteSpec(i, count, frameW, frameH);
      this.sprites[i].draw(ctx, view, spec, player.color, slot.holdMs / HOLD_MS, slot.done);
      const head = SilhouetteSprite.head(view, spec);
      if (slot.done) drawCheck(ctx, head.x, head.y, head.r * 0.8, player.color);
      else if (slot.holdMs > 0) drawProgressRing(ctx, head.x, head.y, head.r * 1.25, slot.holdMs / HOLD_MS, palette.sun);
    });

    if (count === 2) players.forEach((p) => p.body && drawPlayerTag(ctx, view, p));
    drawBanner(ctx, this.hint.icon, this.hint.text, this.hintColor);
  }
}
