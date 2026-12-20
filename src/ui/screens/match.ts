import { characterIds, characterNames } from '../../avatar3d/names';
import type { App } from '../../core/app';
import type { Screen } from '../../core/screen';
import { games } from '../../games';
import type { Game } from '../../games/Game';
import type { Difficulty, Settings } from '../../settings';
import { palette } from '../../theme/palette';
import { byId } from '../dom';
import { FONT, PIXEL_FONT, drawBanner } from '../hud';
import { TrackingHints } from '../trackingHints';

/** Fora do quadro por mais que isso: pausa automática (PRD §4.5). */
const LOST_PAUSE_MS = 2000;
/** Todos de volta por esse tempo: continua sozinho. */
const RESUME_MS = 1000;
/** Ninguém na câmera por tanto tempo (contando desde a pausa): a partida acaba e volta ao menu de jogos. */
const QUIT_AWAY_MS = 10000;
/** Nos últimos segundos a barra de tempo muda de cor e a música acelera. */
const HURRY_MS = 10000;
/** Nos últimos segundos, um tique de relógio a cada segundo. */
const TICK_MS = 5000;
/** Teclas de depuração: quanto tempo [ e ] tiram ou põem. */
const DEBUG_TIME_STEP_MS = 10000;

const DIFFICULTIES: Difficulty[] = ['easy', 'medium', 'hard'];
const DIFFICULTY_NAMES: Record<Difficulty, string> = { easy: 'fácil', medium: 'médio', hard: 'difícil' };
const yes = (b: boolean) => (b ? 'sim' : 'não');

/**
 * Partida (PRD §4.5): roda o minijogo, controla o tempo e a pausa e mostra o
 * HUD mínimo (barra de tempo e placar na cor de cada jogador).
 * Espaço ou P pausa; Esc sai do jogo. Na pausa, "Continuar" e "Sair do jogo"
 * também se escolhem com as duas mãos; e sair da câmera por 10 s sai do jogo.
 */
export class MatchScreen implements Screen {
  readonly el = byId('screen-match');
  readonly needsCamera = true;
  readonly music = 'match' as const;
  private readonly pauseEl = byId('match-pause');
  private readonly hints: TrackingHints;
  private game: Game | null = null;
  private elapsed = 0;
  private duration = 60000;
  private paused = false;
  /** Pausa por alguém ter saído do quadro (volta sozinha). */
  private autoPaused = false;
  private allBackSince: number | null = null;
  /** Desde quando não há ninguém na câmera (para sair do jogo). */
  private nobodySince: number | null = null;
  /** Depuração: o quadro de teclas está à mostra. */
  private debugBoard = true;
  /** Depuração: não pausa quando alguém sai do quadro (para testar sozinho). */
  private noAutoPause = false;

  constructor(private readonly app: App) {
    this.hints = new TrackingHints(app.sfx);
    byId('match-resume').addEventListener('click', () => this.setPaused(false, false));
    byId('match-quit').addEventListener('click', () => this.quit());
  }

  /** As mãos viram cursores só na pausa (para escolher Continuar ou Sair). */
  get gestures(): boolean {
    return this.paused || this.autoPaused;
  }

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
    this.nobodySince = null;
    this.musicOn = true;
    this.hints.reset();
    this.showPauseButtons();
    this.game = games[id].create({
      players: this.app.players,
      frame: this.app.frameSize,
      visible: () => this.app.view.visibleFrame(this.app.canvas.width, this.app.canvas.height),
      settings: s,
      keyboard: this.app.keyboardTest,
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
    this.showPauseButtons();
    if (stopped === wasStopped) return;
    if (stopped) {
      // Tempo de ver os botões antes de as mãos valerem; e o Espaço não "clica" num botão focado.
      this.app.pointer.holdOff(performance.now() + 1500);
      (document.activeElement as HTMLElement | null)?.blur();
    }
    this.app.sfx.pause(stopped);
    this.syncMusic();
  }

  private showPauseButtons(): void {
    this.pauseEl.hidden = !(this.paused || this.autoPaused);
    // Pausa automática: continua sozinho quando todos voltam; só "Sair" é botão.
    this.pauseEl.classList.toggle('auto', this.autoPaused && !this.paused);
  }

  /** Desiste da partida: volta para a escolha de jogo, sem resultado. */
  private quit(): void {
    this.app.sfx.select();
    this.app.go('select');
  }

  exit(): void {
    this.game = null;
    this.pauseEl.hidden = true;
  }

  update(dt: number, now: number): void {
    if (!this.game) return;
    const players = this.app.players;

    // No teste pelo teclado não há ninguém na câmera: nunca pausa sozinho.
    const watching = !this.app.keyboardTest;
    const lost = watching && !this.noAutoPause ? players.find((p) => p.lostMs(now) > LOST_PAUSE_MS) : undefined;
    if (lost && !this.autoPaused) {
      this.setPaused(true, true);
      this.allBackSince = null;
    }
    if (this.autoPaused) {
      if (players.every((p) => p.isPresent(now))) {
        this.allBackSince ??= now;
        if (now - this.allBackSince > RESUME_MS) {
          this.setPaused(false, true);
        }
      } else {
        this.allBackSince = null;
      }
    }
    // Ninguém na frente da câmera: a contagem para sair começa (vale também na pausa).
    if (watching && !this.noAutoPause && players.every((p) => !p.isPresent(now))) this.nobodySince ??= now;
    else this.nobodySince = null;
    if (this.nobodySince !== null && now - this.nobodySince > QUIT_AWAY_MS) {
      this.quit();
      return;
    }
    if (this.paused || this.autoPaused) return;

    if (watching) {
      this.hints.update(now, players, this.app.frameSize.w, this.app.view.visibleFrame(this.app.canvas.width, this.app.canvas.height), this.app.luminance.value);
    }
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
      this.app.go('result');
    }
  }

  render(ctx: CanvasRenderingContext2D, now: number): void {
    if (!this.game) return;
    this.game.render(ctx, this.app.view, now);
    this.drawHud(ctx);
    const players = this.app.players;
    if (!this.paused && !this.autoPaused && !this.app.keyboardTest) this.hints.render(ctx, players);

    if (this.autoPaused) {
      const lost = players.find((p) => !p.isPresent(now));
      let text = players.length === 2 && lost ? `Jogador ${lost.index + 1}, volte para o seu lugar!` : 'Volte para o seu lugar!';
      if (this.nobodySince !== null) {
        const secs = Math.max(1, Math.ceil((QUIT_AWAY_MS - (now - this.nobodySince)) / 1000));
        text += ` Sem ninguém, o jogo acaba em ${secs} s.`;
      }
      drawBanner(ctx, 'return', text, lost?.color);
    } else if (this.paused) {
      ctx.fillStyle = 'rgba(26, 18, 38, 0.55)';
      ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
      drawBanner(ctx, 'pause', 'Pausado. Espaço continua, Esc sai do jogo.');
    }
    if (this.app.settings.debugKeys && this.debugBoard) this.drawDebugBoard(ctx);
  }

  /** Barra de tempo que esvazia + placar de cada jogador na cor dele. */
  private drawHud(ctx: CanvasRenderingContext2D): void {
    const W = ctx.canvas.width;
    const H = ctx.canvas.height;
    const pad = Math.round(H * 0.025);
    const barH = Math.round(H * 0.028);
    const left = this.duration - this.elapsed;
    const frac = Math.max(0, Math.min(1, left / this.duration));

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

  // ---------- Depuração ----------

  /** Teclas de depuração (configuração "Teclas de depuração"): [tecla, o que faz, valor agora]. */
  private debugLines(): [string, string, string][] {
    const s = this.app.settings;
    const two = this.app.players.length === 2;
    const secs = Math.max(0, Math.ceil((this.duration - this.elapsed) / 1000));
    return [
      ['Espaço', 'pausar', yes(this.paused)],
      ['Esc', 'sair do jogo', ''],
      ['R', 'reiniciar partida', ''],
      ['F', 'terminar agora', ''],
      ['[ ]', '−/+ 10 s', `${secs} s`],
      ['N', 'dificuldade (reinicia)', DIFFICULTY_NAMES[s.difficulty]],
      ['G', 'câmera / personagens', s.view === 'avatar' ? 'personagens' : 'câmera'],
      ['C', 'personagem J1', characterNames[s.characters[0]]],
      ...(two ? [['V', 'personagem J2', characterNames[s.characters[1]]] as [string, string, string]] : []),
      ['B', 'fundo', yes(s.showBackground)],
      ['K', 'esqueleto', yes(s.debugSkeleton)],
      ['H', 'áreas de colisão', yes(s.debugHitboxes)],
      ['J', 'painel técnico', yes(s.debugPanel)],
      ['L', 'pausa ao sair do quadro', yes(!this.noAutoPause)],
      ['I', 'esconder este quadro', ''],
    ];
  }

  /** Trata uma tecla de depuração; retorna true se era uma. */
  private debugKey(key: string): boolean {
    const s = this.app.settings;
    const save = () => this.app.saveSettings();
    const toggle = (k: keyof Pick<Settings, 'showBackground' | 'debugSkeleton' | 'debugHitboxes' | 'debugPanel'>) => {
      s[k] = !s[k];
      save();
    };
    const nextChar = (i: 0 | 1) => {
      const c = s.characters;
      const next = characterIds[(characterIds.indexOf(c[i]) + 1) % characterIds.length];
      s.characters = i === 0 ? [next, c[1]] : [c[0], next];
      save();
    };
    switch (key) {
      case 'i':
        this.debugBoard = !this.debugBoard;
        break;
      case 'r':
        this.enter();
        break;
      case 'f':
        this.elapsed = this.duration;
        break;
      case '[':
        this.duration = Math.max(this.elapsed + 3000, this.duration - DEBUG_TIME_STEP_MS);
        break;
      case ']':
        this.duration += DEBUG_TIME_STEP_MS;
        break;
      case 'n':
        s.difficulty = DIFFICULTIES[(DIFFICULTIES.indexOf(s.difficulty) + 1) % DIFFICULTIES.length];
        save();
        this.enter();
        break;
      case 'g':
        s.view = s.view === 'avatar' ? 'camera' : 'avatar';
        save();
        break;
      case 'c':
        nextChar(0);
        break;
      case 'v':
        if (this.app.players.length < 2) return false;
        nextChar(1);
        break;
      case 'b':
        toggle('showBackground');
        break;
      case 'k':
        toggle('debugSkeleton');
        break;
      case 'h':
        toggle('debugHitboxes');
        break;
      case 'j':
        toggle('debugPanel');
        break;
      case 'l':
        this.noAutoPause = !this.noAutoPause;
        if (this.noAutoPause && this.autoPaused) this.setPaused(false, true);
        break;
      default:
        return false;
    }
    this.app.sfx.select();
    return true;
  }

  /** Quadro com as teclas de depuração e o valor de cada coisa agora, no lado direito da tela (no meio, na pausa). */
  private drawDebugBoard(ctx: CanvasRenderingContext2D): void {
    const W = ctx.canvas.width;
    const H = ctx.canvas.height;
    const lines = this.debugLines();
    const fontPx = Math.max(11, Math.round(H * 0.022));
    const lineH = Math.round(fontPx * 1.45);
    const pad = Math.round(fontPx * 0.8);
    ctx.save();
    ctx.font = `${fontPx}px ${FONT}`;
    const keyW = Math.max(...lines.map(([k]) => ctx.measureText(k).width)) + pad;
    const labelW = Math.max(...lines.map(([, l]) => ctx.measureText(l).width)) + pad;
    const valueW = Math.max(...lines.map(([, , v]) => ctx.measureText(v).width));
    const w = pad * 2 + keyW + labelW + valueW;
    const h = pad * 2 + lineH * (lines.length + 1);
    // Na pausa os botões ocupam as laterais: o quadro vai para o meio, entre eles.
    const stopped = this.paused || this.autoPaused;
    const x = Math.round(stopped ? (W - w) / 2 : W - w - H * 0.02);
    const y = Math.round(stopped ? H * 0.08 : H * 0.2);
    ctx.fillStyle = 'rgba(26, 18, 38, 0.82)';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = palette.leaf;
    ctx.fillRect(x, y, w, Math.max(3, Math.round(fontPx * 0.2)));
    ctx.textBaseline = 'top';
    ctx.fillStyle = palette.leaf;
    ctx.fillText('DEPURAÇÃO', x + pad, y + pad);
    lines.forEach(([k, label, value], i) => {
      const ly = y + pad + lineH * (i + 1);
      ctx.fillStyle = palette.sun;
      ctx.fillText(k, x + pad, ly);
      ctx.fillStyle = palette.paper;
      ctx.fillText(label, x + pad + keyW, ly);
      ctx.fillStyle = palette.cyan;
      ctx.fillText(value, x + pad + keyW + labelW, ly);
    });
    ctx.restore();
  }

  onKey(e: KeyboardEvent): boolean {
    if (e.key === ' ' || e.key.toLowerCase() === 'p') {
      this.setPaused(!this.paused, false);
      return true;
    }
    if (this.app.settings.debugKeys && this.debugKey(e.key.length === 1 ? e.key.toLowerCase() : e.key)) return true;
    return !this.paused && !this.autoPaused && !!this.game?.onKey?.(e);
  }

  back(): void {
    this.quit();
  }
}
