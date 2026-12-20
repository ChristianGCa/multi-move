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
    // Teste pelo teclado: não há câmera para escolher por gesto.
    if (this.app.keyboardTest) {
      queueMicrotask(() => this.app.go('start'));
      return;
    }
    // Sem jogadores calibrados (ex.: voltou das configurações sem câmera), recomeça pelo começo.
    if (!this.app.players.length || this.app.players.some((p) => !p.calibration)) {
      queueMicrotask(() => this.app.go(this.app.players.length ? 'calibration' : 'players'));
      return;
    }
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
  } else if (id === 'adventure') {
    // Rua em perspectiva com o skatista de costas: troca de pista e pula.
    ctx.fillStyle = palette.pink;
    ctx.fillRect(0, 0, W, 22);
    ctx.fillStyle = palette.sun;
    ctx.fillRect(22, 10, 12, 12);
    ctx.fillStyle = palette.leaf;
    ctx.fillRect(0, 22, W, H - 22);
    ctx.fillStyle = palette.sea;
    ctx.fillRect(0, 22, 30, 12);
    const row = (y: number, half: number, c: string) => {
      ctx.fillStyle = c;
      ctx.fillRect(Math.round(48 - half), y, Math.round(half * 2), 1);
    };
    for (let y = 22; y < H; y++) {
      const z = (y - 20) / (H - 20);
      row(y, 4 + z * 40, palette.stone);
      if (Math.floor(1.6 / z + t * 4) % 2) {
        ctx.fillStyle = palette.paper;
        for (const d of [-1, 1]) ctx.fillRect(Math.round(48 + d * z * 14), y, Math.ceil(z * 2), 1);
      }
    }
    const cycle = t % 4;
    const ease = (a: number) => Math.max(0, Math.min(1, (cycle - a) * 4));
    const lane = ease(0.7) - ease(2.2);
    const hop = cycle > 2.9 && cycle < 3.6 ? Math.sin(((cycle - 2.9) / 0.7) * Math.PI) * 14 : 0;
    // Caixa no meio (desviar) e cavalete (pular).
    const near = (hit: number) => (cycle - hit + 1.4) / 1.4;
    const thing = (p: number, tall: boolean) => {
      if (p <= 0.1 || p > 1.25) return;
      const z = p * p;
      const s = 3 + z * 17;
      const y = 22 + z * 36;
      ctx.fillStyle = tall ? palette.sand : palette.orange;
      ctx.fillRect(Math.round(48 - s / 2), Math.round(y - (tall ? s : s * 0.4)), Math.round(s), Math.round(tall ? s : s * 0.4));
      ctx.fillStyle = palette.paper;
      ctx.fillRect(Math.round(48 - s / 2), Math.round(y - (tall ? s * 0.6 : s * 0.25)), Math.round(s), 2);
    };
    thing(near(1.2), true);
    thing(near(3.25), false);
    const x = Math.round(48 + lane * 26);
    const y = Math.round(-hop);
    ctx.fillStyle = palette.night;
    ctx.fillRect(x - 7, 60 + y, 14, 2);
    ctx.save();
    ctx.translate(0, y - 4);
    kid(x, hop > 2);
    ctx.restore();
  } else if (id === 'cave') {
    // Caverna escura com trilho em perspectiva: a criança agacha sob a tábua e
    // levanta os braços para o cristal.
    ctx.fillStyle = palette.ink;
    ctx.fillRect(0, 0, W, H);
    for (let y = 20; y < H; y++) {
      const z = (y - 18) / (H - 18);
      const half = 4 + z * 46;
      ctx.fillStyle = palette.night;
      ctx.fillRect(Math.round(48 - half), y, Math.round(half * 2), 1);
      // Dormentes passando.
      if (Math.floor(1.4 / z + t * 5) % 2) {
        ctx.fillStyle = palette.sand;
        ctx.fillRect(Math.round(48 - z * 12), y, Math.round(z * 24), 1);
      }
      ctx.fillStyle = palette.fog;
      for (const d of [-1, 1]) ctx.fillRect(Math.round(48 + d * z * 9), y, 1, 1);
    }
    // Tochas nas paredes.
    const flick = Math.floor(t * 8) % 2;
    for (const x of [8, 86]) {
      ctx.fillStyle = palette.orange;
      ctx.fillRect(x, 14 - flick, 3, 4 + flick);
      ctx.fillStyle = palette.sun;
      ctx.fillRect(x + 1, 16, 1, 2);
    }
    const cycle = t % 4;
    const near = (hit: number) => (cycle - hit + 1.2) / 1.2;
    const duck = cycle > 0.9 && cycle < 1.5;
    const reach = cycle > 2.7 && cycle < 3.3;
    // Tábua listrada (agachar) e cristal pendurado (braços).
    const plank = near(1.3);
    if (plank > 0.05 && plank < 1.2) {
      const z = plank * plank;
      const w = 6 + z * 50;
      const y = 18 + z * 14;
      for (let i = 0; i < 6; i++) {
        ctx.fillStyle = i % 2 ? palette.ink : palette.sun;
        ctx.fillRect(Math.round(48 - w / 2 + (i * w) / 6), Math.round(y), Math.ceil(w / 6), Math.max(1, Math.round(z * 5)));
      }
    }
    const gem = near(3.1);
    if (gem > 0.05 && gem < 1.2) {
      const z = gem * gem;
      const s = 2 + z * 6;
      const y = 14 + z * 14;
      ctx.fillStyle = palette.stone;
      ctx.fillRect(48, 0, 1, Math.round(y - s));
      ctx.fillStyle = palette.pink;
      ctx.fillRect(Math.round(48 - s / 2), Math.round(y - s), Math.round(s), Math.round(s * 1.5));
    }
    // Carrinho com a criança dentro.
    ctx.save();
    ctx.translate(0, duck ? 6 : 0);
    kid(48, reach);
    ctx.restore();
    ctx.fillStyle = palette.ember;
    ctx.fillRect(36, 50, 24, 10);
    ctx.fillStyle = palette.dusk;
    ctx.fillRect(35, 49, 26, 2);
    ctx.fillStyle = palette.ink;
    ctx.fillRect(39, 60, 4, 3);
    ctx.fillRect(53, 60, 4, 3);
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
