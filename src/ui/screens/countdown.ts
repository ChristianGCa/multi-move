import type { App } from '../../core/app';
import type { Screen } from '../../core/screen';
import { games } from '../../games';
import { palette } from '../../theme/palette';
import { FONT, PIXEL_FONT } from '../hud';
import { drawIcon } from '../icons';

/** Tempo mostrando o jogo e a explicação antes dos números. */
const INTRO_MS = 3000;
const STEP_MS = 1000;
const STEPS = ['3', '2', '1', 'JÁ!'];
const SPOKEN = ['Três', 'Dois', 'Um', 'Já!'];

/** Contagem 3-2-1 (PRD §4): explica o jogo com ícone e voz e conta em voz alta. */
export class CountdownScreen implements Screen {
  readonly needsCamera = true;
  /** Silêncio na contagem: só os bipes e a voz. */
  readonly music = null;
  private started = 0;
  private spoken = -1;

  constructor(private readonly app: App) {}

  enter(now: number): void {
    const id = this.app.session.game;
    if (!id) {
      queueMicrotask(() => this.app.go('select'));
      return;
    }
    this.started = now;
    this.spoken = -1;
    this.app.voice.say(`${games[id].name.replace(/!$/, '')}! ${games[id].intro}`);
  }

  update(_dt: number, now: number): void {
    const step = Math.floor((now - this.started - INTRO_MS) / STEP_MS);
    if (step >= STEPS.length) {
      this.app.go('match');
      return;
    }
    if (step >= 0 && step !== this.spoken) {
      this.spoken = step;
      this.app.voice.say(SPOKEN[step]);
      this.app.sfx.count(step === STEPS.length - 1);
    }
  }

  render(ctx: CanvasRenderingContext2D, now: number): void {
    const id = this.app.session.game;
    if (!id) return;
    const info = games[id];
    const W = ctx.canvas.width;
    const H = ctx.canvas.height;
    const elapsed = now - this.started;
    ctx.save();
    ctx.fillStyle = 'rgba(26, 18, 38, 0.45)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (elapsed < INTRO_MS) {
      const size = H * 0.3;
      drawIcon(ctx, info.icon, W / 2, H * 0.36, size, palette.sun);
      ctx.font = `${Math.round(H * 0.075)}px ${PIXEL_FONT}`;
      ctx.fillStyle = palette.paper;
      ctx.fillText(info.name, W / 2, H * 0.64);
      ctx.font = `700 ${Math.round(H * 0.04)}px ${FONT}`;
      ctx.fillStyle = palette.fog;
      ctx.fillText(info.intro, W / 2, H * 0.74);
    } else {
      const step = Math.min(STEPS.length - 1, Math.floor((elapsed - INTRO_MS) / STEP_MS));
      const t = ((elapsed - INTRO_MS) % STEP_MS) / STEP_MS;
      // Cada número chega grande e encolhe: dá ritmo à contagem.
      const scale = 1.4 - 0.4 * Math.min(1, t * 3);
      const px = Math.round(H * 0.26 * scale);
      ctx.font = `${px}px ${PIXEL_FONT}`;
      ctx.fillStyle = palette.ink;
      ctx.fillText(STEPS[step], W / 2 + px * 0.06, H / 2 + px * 0.06);
      ctx.fillStyle = step === STEPS.length - 1 ? palette.leaf : palette.sun;
      ctx.fillText(STEPS[step], W / 2, H / 2);
    }
    ctx.restore();
  }

  back(): void {
    this.app.go('select');
  }
}
