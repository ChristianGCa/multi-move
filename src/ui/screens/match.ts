import type { App } from '../../core/app';
import type { Screen } from '../../core/screen';
import { games } from '../../games';
import type { Game } from '../../games/Game';
import { palette } from '../../theme/palette';
import { PIXEL_FONT, drawBanner } from '../hud';

/** Fora do quadro por mais que isso: pausa automática (PRD §4.5). */
const LOST_PAUSE_MS = 2000;
/** Todos de volta por esse tempo: continua sozinho. */
const RESUME_MS = 1000;
/** Nos últimos segundos a barra de tempo muda de cor e a música acelera. */
const HURRY_MS = 10000;
/** Nos últimos segundos, um tique de relógio a cada segundo. */
const TICK_MS = 5000;

/**
 * Partida (PRD §4.5): roda o minijogo, controla o tempo e a pausa e mostra o
 * HUD mínimo (barra de tempo e placar na cor de cada jogador).
 * Espaço ou P pausa; Esc volta ao menu.
 */
export class MatchScreen implements Screen {
  readonly needsCamera = true;
  readonly music = 'match' as const;
  private game: Game | null = null;
  private elapsed = 0;
  private duration = 60000;
  private paused = false;
  /** Pausa por alguém ter saído do quadro (volta sozinha). */
  private autoPaused = false;
  private allBackSince: number | null = null;

  constructor(private readonly app: App) {}

  enter(): void {
    const id = this.app.session.game;
    if (!id || !this.app.players.length) {
      queueMicrotask(() => this.app.go('select'));
      return;
    }
    const s = this.app.settings;
    this.elapsed = 0;
    this.duration = s.roundSeconds * 1000;
    this.paused = false;
    this.autoPaused = false;
    this.allBackSince = null;
    this.musicOn = true;
    this.game = games[id].create({
      players: this.app.players,
      frame: this.app.frameSize,
      visible: () => this.app.view.visibleFrame(this.app.canvas.width, this.app.canvas.height),
      settings: s,
      voice: this.app.voice,
      sfx: this.app.sfx,
      music: (on) => {
        this.musicOn = on;
        this.syncMusic();
      },
    });
    this.lastTick = -1;
    this.syncMusic();
  }

  private lastTick = -1;
  /** O minijogo quer música agora? (Estátua! para a música no meio da partida.) */
  private musicOn = true;

  /** Música só com o jogo rodando e se o minijogo quiser. */
  private syncMusic(): void {
    this.app.music.play(this.musicOn && !this.paused && !this.autoPaused ? 'match' : null);
  }

  /** Música para durante a pausa e volta junto com o jogo. */
  private setPaused(paused: boolean, auto: boolean): void {
    const wasStopped = this.paused || this.autoPaused;
    if (auto) this.autoPaused = paused;
    else this.paused = paused;
    const stopped = this.paused || this.autoPaused;
    if (stopped === wasStopped) return;
    this.app.sfx.pause(stopped);
    this.syncMusic();
  }

  exit(): void {
    this.game = null;
  }

  update(dt: number, now: number): void {
    if (!this.game) return;
    const players = this.app.players;

    const lost = players.find((p) => p.lostMs(now) > LOST_PAUSE_MS);
    if (lost && !this.autoPaused) {
      this.setPaused(true, true);
      this.allBackSince = null;
    }
    if (this.autoPaused) {
      const text = players.length === 2 && lost ? `Jogador ${lost.index + 1}, volte para o seu lugar!` : 'Volte para o seu lugar!';
      if (lost) this.app.voice.say(text, { key: 'lost', cooldownMs: 6000 });
      if (players.every((p) => p.isPresent(now))) {
        this.allBackSince ??= now;
        if (now - this.allBackSince > RESUME_MS) {
          this.setPaused(false, true);
          this.app.voice.say('Continuando!');
        }
      } else {
        this.allBackSince = null;
      }
    }
    if (this.paused || this.autoPaused) return;

    this.game.update(dt, now);
    this.elapsed += dt;
    const left = this.duration - this.elapsed;
    this.app.music.setHurry(left < HURRY_MS);
    if (left < TICK_MS && left > 0) {
      const sec = Math.ceil(left / 1000);
      if (sec !== this.lastTick) {
        this.lastTick = sec;
        this.app.sfx.tick();
      }
    }
    if (this.elapsed >= this.duration) {
      this.app.session.scores = [...this.game.scores];
      this.app.sfx.whistle();
      this.app.voice.say('Acabou!');
      this.app.go('result');
    }
  }

  render(ctx: CanvasRenderingContext2D, now: number): void {
    if (!this.game) return;
    this.game.render(ctx, this.app.view, now);
    this.drawHud(ctx);

    const players = this.app.players;
    if (this.autoPaused) {
      const lost = players.find((p) => !p.isPresent(now));
      const text = players.length === 2 && lost ? `Jogador ${lost.index + 1}, volte para o seu lugar!` : 'Volte para o seu lugar!';
      drawBanner(ctx, 'return', text, lost?.color);
    } else if (this.paused) {
      ctx.fillStyle = 'rgba(26, 18, 38, 0.55)';
      ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
      drawBanner(ctx, 'pause', 'Pausado. Espaço continua, Esc volta ao menu.');
    }
  }

  /** Barra de tempo que esvazia + placar de cada jogador na cor dele. */
  private drawHud(ctx: CanvasRenderingContext2D): void {
    const W = ctx.canvas.width;
    const H = ctx.canvas.height;
    const pad = Math.round(H * 0.025);
    const barH = Math.round(H * 0.028);
    const left = this.duration - this.elapsed;
    const frac = Math.max(0, left / this.duration);

    ctx.save();
    ctx.fillStyle = palette.ink;
    ctx.fillRect(pad - 4, pad - 4, W - pad * 2 + 8, barH + 8);
    ctx.fillStyle = palette.dusk;
    ctx.fillRect(pad, pad, W - pad * 2, barH);
    // Barra centralizada que encolhe para o meio: lê igual dos dois lados em 2P.
    const w = (W - pad * 2) * frac;
    ctx.fillStyle = left < HURRY_MS && Math.floor(left / 250) % 2 ? palette.ember : palette.sun;
    ctx.fillRect(W / 2 - w / 2, pad, w, barH);

    const fontPx = Math.round(H * 0.07);
    ctx.font = `${fontPx}px ${PIXEL_FONT}`;
    ctx.textBaseline = 'top';
    const y = pad + barH + pad;
    this.app.players.forEach((p, i) => {
      const score = String(this.game?.scores[i] ?? 0);
      const rightSide = i === 1;
      ctx.textAlign = rightSide ? 'right' : 'left';
      const x = rightSide ? W - pad * 2 : pad * 2;
      ctx.fillStyle = palette.ink;
      ctx.fillText(score, x + fontPx * 0.06, y + fontPx * 0.06);
      ctx.fillStyle = p.color;
      ctx.fillText(score, x, y);
    });
    ctx.restore();
  }

  onKey(e: KeyboardEvent): boolean {
    if (e.key === ' ' || e.key.toLowerCase() === 'p') {
      this.setPaused(!this.paused, false);
      if (this.paused) this.app.voice.say('Pausado.');
      return true;
    }
    return false;
  }

  back(): void {
    this.app.go('select');
  }
}
