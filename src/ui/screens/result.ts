import type { App } from '../../core/app';
import type { Screen } from '../../core/screen';
import { games } from '../../games';
import { PIXEL_HEIGHT } from '../../avatar/pixelLayer';
import { palette } from '../../theme/palette';
import { byId, h } from '../dom';
import { iconElement } from '../icons';

/** Duração da contagem dos pontos subindo. */
const COUNT_MS = 1200;
/** Intervalo entre as estrelas aparecendo (igual ao atraso da animação no CSS). */
const STAR_GAP_MS = 250;
/** A música de menu volta depois da fanfarra. */
const MUSIC_AFTER_MS = 3200;
/** Confete: quantos pedaços na chuva inicial e por estrela ganha. */
const CONFETTI = 90;
const CONFETTI_PER_STAR = 25;
const CONFETTI_COLORS = [palette.sun, palette.orange, palette.cyan, palette.pink, palette.leaf, palette.paper];

interface Confetti {
  /** Posição em fração da tela (0–1), para não depender do tamanho. */
  x: number;
  y: number;
  vx: number;
  vy: number;
  spin: number;
  phase: number;
  color: string;
  size: number;
}

interface Row {
  label: string;
  color: string;
  score: number;
  stars: 1 | 2 | 3;
  winner?: boolean;
  num: HTMLElement;
}

/**
 * Resultado (PRD §4.6): placar animado e de 1 a 3 estrelas. Em 2P, o padrão é
 * cooperativo (soma do time); o competitivo mostra quem venceu. Botões por
 * mouse ou gesto. Fanfarra, pontos subindo com tiques, uma estrela de cada
 * vez com "ding" e confete pixelado.
 */
export class ResultScreen implements Screen {
  readonly el = byId('screen-result');
  readonly needsCamera = true;
  readonly gestures = true;
  /** Fanfarra primeiro; a música de menu entra depois. */
  readonly music = null;
  private readonly board = byId('result-board');
  private rows: Row[] = [];
  private started = 0;
  private confetti: Confetti[] = [];
  private lastShown = -1;
  private lastTickAt = 0;
  private dings = 0;
  private maxStars = 0;
  private musicOn = false;

  constructor(private readonly app: App) {
    const action = (name: string, fn: () => void) => this.el.querySelector(`[data-action="${name}"]`)!.addEventListener('click', fn);
    // Jogar de novo: mesmo jogo, sem recalibrar.
    action('again', () => app.go('countdown'));
    action('switch', () => app.go('select'));
  }

  enter(now: number): void {
    const { game, scores } = this.app.session;
    if (!game) {
      queueMicrotask(() => this.app.go('select'));
      return;
    }
    const info = games[game];
    const seconds = this.app.settings.roundSeconds;
    const players = this.app.players;
    const coop = players.length === 2 && this.app.settings.twoPlayerMode === 'coop';
    this.started = now;
    this.board.replaceChildren();

    let speech: string;
    if (players.length === 1) {
      this.rows = [{ label: 'Você', color: players[0].color, score: scores[0] ?? 0, stars: info.stars(scores[0] ?? 0, seconds), num: h('span') }];
      speech = `Muito bem! Você fez ${scores[0] ?? 0} pontos!`;
    } else if (coop) {
      const total = scores.reduce((a, b) => a + b, 0);
      // Estrelas do time pela média de cada um: jogar em dois não fica mais difícil.
      this.rows = [{ label: 'Time', color: '#ffd23f', score: total, stars: info.stars(total / players.length, seconds), num: h('span') }];
      speech = `Muito bem, time! Vocês fizeram ${total} pontos juntos!`;
    } else {
      const best = Math.max(...scores);
      const tie = scores.every((s) => s === best);
      this.rows = players.map((p, i) => ({
        label: `Jogador ${i + 1}`,
        color: p.color,
        score: scores[i] ?? 0,
        stars: info.stars(scores[i] ?? 0, seconds),
        winner: !tie && scores[i] === best,
        num: h('span'),
      }));
      const winner = scores.indexOf(best);
      speech = tie ? 'Empate! Muito bem, os dois!' : `Jogador ${winner + 1} venceu! Muito bem, os dois!`;
    }

    this.board.append(
      h('p', { class: 'result-game' }, info.name),
      ...this.rows.map((r) => {
        const stars = h('div', { class: 'stars', 'aria-label': `${r.stars} de 3 estrelas` });
        for (let i = 0; i < 3; i++) {
          const star = iconElement('star', 64, i < r.stars ? '#ffd23f' : '#4a3a63');
          // As estrelas chegam uma a uma depois da contagem dos pontos.
          star.style.animationDelay = `${COUNT_MS + i * 250}ms`;
          stars.append(star);
        }
        r.num.className = 'score-num';
        r.num.textContent = '0';
        return h(
          'div',
          { class: `score-row${r.winner ? ' winner' : ''}`, style: `--player: ${r.color}` },
          h('span', { class: 'score-label' }, r.winner ? `${r.label} venceu!` : r.label),
          r.num,
          stars,
        );
      }),
    );
    this.app.voice.say(speech);
    // Para quem não lê: o que cada botão faz.
    this.app.voice.say('Jogar de novo, ou trocar de jogo? Coloque as duas mãos em cima do botão.', { interrupt: false });
    this.app.sfx.fanfare();
    this.lastShown = -1;
    this.dings = 0;
    this.musicOn = false;
    this.maxStars = Math.max(...this.rows.map((r) => r.stars));
    this.confetti = [];
    this.throwConfetti(CONFETTI, -0.3);
  }

  /** Joga `n` pedaços de confete a partir do topo (`fromY` em fração da tela, negativo = acima). */
  private throwConfetti(n: number, fromY: number): void {
    const rand = (a: number, b: number) => a + Math.random() * (b - a);
    for (let i = 0; i < n; i++) {
      this.confetti.push({
        x: rand(0, 1),
        y: rand(fromY, 0),
        vx: rand(-0.04, 0.04),
        vy: rand(0.12, 0.28),
        spin: rand(4, 10),
        phase: rand(0, Math.PI * 2),
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
        size: Math.random() < 0.3 ? 3 : 2,
      });
    }
  }

  update(dt: number, now: number): void {
    const elapsed = now - this.started;
    const t = Math.min(1, elapsed / COUNT_MS);
    for (const r of this.rows) r.num.textContent = String(Math.round(r.score * t));

    // Tique enquanto os pontos sobem (no máximo um a cada 60 ms).
    const shown = Math.round(Math.max(...this.rows.map((r) => r.score)) * t);
    if (shown !== this.lastShown && now - this.lastTickAt > 60 && t < 1) {
      this.app.sfx.countUp(t);
      this.lastTickAt = now;
    }
    this.lastShown = shown;

    // Uma estrela ganha de cada vez, com "ding" e mais confete.
    const due = Math.floor((elapsed - COUNT_MS) / STAR_GAP_MS) + 1;
    while (this.dings < Math.min(due, this.maxStars)) {
      this.app.sfx.starDing(this.dings);
      this.throwConfetti(CONFETTI_PER_STAR, -0.1);
      this.dings++;
    }

    if (!this.musicOn && elapsed > MUSIC_AFTER_MS) {
      this.musicOn = true;
      this.app.music.play('menu');
    }

    const s = dt / 1000;
    for (const c of this.confetti) {
      c.x += (c.vx + Math.sin(now / 300 + c.phase) * 0.03) * s;
      c.y += c.vy * s;
    }
    this.confetti = this.confetti.filter((c) => c.y < 1.05);
  }

  /** Confete em pixel art, girando (a largura "pisca" como um papel virando). */
  render(ctx: CanvasRenderingContext2D, now: number): void {
    const W = ctx.canvas.width;
    const H = ctx.canvas.height;
    const px = H / PIXEL_HEIGHT;
    const snap = (v: number) => Math.round(v / px) * px;
    ctx.save();
    for (const c of this.confetti) {
      const turn = Math.abs(Math.cos(now / 1000 * c.spin + c.phase));
      const w = Math.max(1, Math.round(c.size * turn)) * px;
      const h = c.size * px;
      ctx.fillStyle = c.color;
      ctx.fillRect(snap(c.x * W - w / 2), snap(c.y * H), w, h);
    }
    ctx.restore();
  }

  onKey(e: KeyboardEvent): boolean {
    if (e.key === 'Enter' && !(document.activeElement instanceof HTMLButtonElement)) {
      this.app.go('countdown');
      return true;
    }
    return false;
  }

  back(): void {
    this.app.go('select');
  }
}
