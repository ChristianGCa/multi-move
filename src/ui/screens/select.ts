import type { App } from '../../core/app';
import type { Screen } from '../../core/screen';
import { gameList } from '../../games';
import type { GameId } from '../../games/Game';
import { drawFigure } from '../../games/mimic/figure';
import { POSES } from '../../games/mimic/poses';
import { palette } from '../../theme/palette';
import { byId } from '../dom';

/** Escolha do minijogo (PRD §4.4): um cartão por jogo, com animação em loop, por gesto, mouse ou teclado. */
export class SelectScreen implements Screen {
  readonly el = byId('screen-select');
  readonly needsCamera = true;
  readonly gestures = true;
  readonly music = 'menu' as const;
  private readonly anims: HTMLCanvasElement[];

  constructor(private readonly app: App) {
    for (const b of this.el.querySelectorAll<HTMLElement>('[data-game]')) {
      b.addEventListener('click', () => this.choose(b.dataset.game as GameId));
    }
    const action = (name: string, fn: () => void) => this.el.querySelector(`[data-action="${name}"]`)!.addEventListener('click', fn);
    action('players', () => this.back());
    action('recalibrate', () => app.go('calibration'));
    action('settings', () => app.go('settings'));
    this.anims = [...this.el.querySelectorAll<HTMLCanvasElement>('canvas.card-anim')];
  }

  enter(): void {
    // Sem jogadores calibrados (ex.: voltou das configurações sem câmera), recomeça pelo começo.
    if (!this.app.players.length || this.app.players.some((p) => !p.calibration)) {
      queueMicrotask(() => this.app.go(this.app.players.length ? 'calibration' : 'players'));
      return;
    }
    this.app.voice.say('Escolha um jogo! Coloque as duas mãos em cima do desenho.', { key: 'select', cooldownMs: 10000 });
  }

  private choose(id: GameId): void {
    this.app.session.game = id;
    this.app.go('countdown');
  }

  onKey(e: KeyboardEvent): boolean {
    const game = /^[1-9]$/.test(e.key) ? gameList[Number(e.key) - 1] : undefined;
    if (game) {
      this.choose(game.id);
      return true;
    }
    return false;
  }

  back(): void {
    this.app.go('players');
  }

  update(_dt: number, now: number): void {
    for (const c of this.anims) drawCardAnim(c, c.dataset.anim as GameId, now);
  }
}

/** Animações dos cartões em pixel art: mostram como se joga sem precisar ler. */
function drawCardAnim(canvas: HTMLCanvasElement, id: GameId, now: number): void {
  const W = 96;
  const H = 64;
  if (canvas.width !== W) {
    canvas.width = W;
    canvas.height = H;
  }
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = palette.night;
  ctx.fillRect(0, 0, W, H);
  const t = now / 1000;
  // Bonequinho no meio (a criança).
  const kid = (x: number, armsUp: boolean) => {
    ctx.fillStyle = palette.orange;
    ctx.fillRect(x - 3, 38, 6, 6);
    ctx.fillRect(x - 4, 45, 8, 11);
    ctx.fillRect(x - 4, 56, 3, 8);
    ctx.fillRect(x + 1, 56, 3, 8);
    if (armsUp) {
      ctx.fillRect(x - 9, 36, 3, 10);
      ctx.fillRect(x + 6, 36, 3, 10);
    } else {
      ctx.fillRect(x - 7, 45, 3, 9);
      ctx.fillRect(x + 4, 45, 3, 9);
    }
  };

  if (id === 'bubbles') {
    kid(48, Math.floor(t * 2) % 2 === 0);
    for (let i = 0; i < 4; i++) {
      const phase = (t * 0.5 + i / 4) % 1;
      const x = 20 + i * 19 + Math.sin(t * 2 + i) * 4;
      const y = H - phase * (H + 10);
      const popped = phase > 0.55 && i % 2 === 0;
      ctx.strokeStyle = i === 1 ? palette.sun : palette.cyan;
      ctx.fillStyle = ctx.strokeStyle;
      if (popped) {
        for (const [dx, dy] of [[-5, 0], [5, 0], [0, -5], [0, 5]]) ctx.fillRect(x + dx, y + dy, 2, 2);
      } else {
        ctx.beginPath();
        ctx.arc(x, y, 6, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillRect(x - 3, y - 3, 2, 2);
      }
    }
  } else if (id === 'statue') {
    // Dança com notas e, de repente, congela.
    const frozen = t % 4 > 2.4;
    const step = Math.floor(t * 4);
    if (frozen) {
      ctx.fillStyle = palette.sea;
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = palette.cyan;
      for (let i = 0; i < 12; i++) ctx.fillRect(i * 8, 0, 6, 4 + ((i * 7) % 9));
      kid(48, true);
    } else {
      kid(48 + (step % 2 ? 5 : -5), step % 4 < 2);
      for (let i = 0; i < 4; i++) {
        const phase = (t * 0.6 + i / 4) % 1;
        const x = i % 2 ? 76 + (i % 3) * 4 : 12 + i * 4;
        const y = 58 - phase * 52;
        ctx.fillStyle = [palette.sun, palette.pink, palette.leaf, palette.cyan][i];
        ctx.fillRect(x, y, 4, 3);
        ctx.fillRect(x + 3, y - 8, 2, 10);
      }
    }
  } else if (id === 'mimic') {
    // O boneco muda de pose, e a criança copia logo depois.
    const poses = POSES.medium;
    const at = (time: number) => poses[Math.floor(time / 1.6) % poses.length];
    drawFigure(ctx, 26, 28, 12, at(t), palette.fog, palette.sun);
    drawFigure(ctx, 70, 28, 12, at(Math.max(0, t - 0.6)), palette.orange, palette.orange);
  } else {
    const kx = 48 + Math.sin(t * 1.6) * 24;
    kid(kx, false);
    for (let i = 0; i < 3; i++) {
      const phase = (t * 0.6 + i / 3) % 1;
      const x = 14 + i * 34;
      const y = -8 + phase * (H + 8);
      ctx.fillStyle = palette.stone;
      ctx.fillRect(x - 6, y - 6, 12, 12);
      ctx.fillStyle = palette.fog;
      ctx.fillRect(x - 6, y - 6, 12, 2);
    }
    const sy = ((t * 0.4) % 1) * H;
    ctx.fillStyle = palette.sun;
    ctx.fillRect(72, sy - 1, 5, 3);
    ctx.fillRect(73, sy - 2, 3, 5);
  }
}
