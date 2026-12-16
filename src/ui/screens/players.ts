import type { App } from '../../core/app';
import type { Screen } from '../../core/screen';
import { byId } from '../dom';

/** Jogadores (PRD §4.2): 1 ou 2, com mouse, teclado ou gesto. */
export class PlayersScreen implements Screen {
  readonly el = byId('screen-players');
  readonly needsCamera = true;
  readonly gestures = true;
  readonly music = 'menu' as const;
  private busy = false;

  constructor(private readonly app: App) {
    for (const b of this.el.querySelectorAll<HTMLElement>('[data-players]')) {
      b.addEventListener('click', () => void this.choose(Number(b.dataset.players) as 1 | 2));
    }
    this.el.querySelector('[data-action="back"]')!.addEventListener('click', () => this.back());
  }

  enter(): void {
    this.app.voice.say('Quantos vão jogar? Coloque as duas mãos em cima do desenho.', { key: 'players', cooldownMs: 8000 });
  }

  private async choose(count: 1 | 2): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    try {
      await this.app.setPlayers(count);
      this.app.voice.say(count === 1 ? 'Um jogador!' : 'Dois jogadores!');
      this.app.go('calibration');
    } catch (err) {
      console.error(err);
      this.app.showMessage('Não foi possível preparar o detector.', () => {
        this.app.hideMessage();
        void this.choose(count);
      });
    } finally {
      this.busy = false;
    }
  }

  onKey(e: KeyboardEvent): boolean {
    if (e.key === '1' || e.key === '2') {
      void this.choose(e.key === '1' ? 1 : 2);
      return true;
    }
    return false;
  }

  back(): void {
    this.app.go('start');
  }
}
