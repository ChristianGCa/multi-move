import type { App } from '../../core/app';
import type { Screen } from '../../core/screen';
import { games } from '../../games';
import { byId, h } from '../dom';
import { iconElement } from '../icons';

/** Duração da contagem dos pontos subindo. */
const COUNT_MS = 1200;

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
 * mouse ou gesto. Confete e sons entram na F5.
 */
export class ResultScreen implements Screen {
  readonly el = byId('screen-result');
  readonly needsCamera = true;
  readonly gestures = true;
  private readonly board = byId('result-board');
  private rows: Row[] = [];
  private started = 0;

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
  }

  update(_dt: number, now: number): void {
    const t = Math.min(1, (now - this.started) / COUNT_MS);
    for (const r of this.rows) r.num.textContent = String(Math.round(r.score * t));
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
