import type { App } from '../../core/app';
import type { Screen } from '../../core/screen';
import { byId } from '../dom';

/** Início (PRD §4.1): logo, Jogar e engrenagem. A câmera só liga ao clicar em Jogar e desliga ao voltar para cá. */
export class StartScreen implements Screen {
  readonly el = byId('screen-start');
  readonly needsCamera = false;
  /** Começa a tocar assim que o navegador liberar o som (no clique em Jogar). */
  readonly music = 'menu' as const;

  constructor(private readonly app: App) {
    byId('start-play').addEventListener('click', () => void this.play());
    byId('start-keys').addEventListener('click', () => app.startKeyboardTest('adventure'));
    byId('start-keys-cave').addEventListener('click', () => app.startKeyboardTest('cave'));
    byId('start-settings').addEventListener('click', () => app.go('settings'));
  }

  enter(): void {
    this.app.stopCamera();
    this.app.keyboardTest = false;
  }

  private async play(): Promise<void> {
    if (await this.app.ensureCamera()) this.app.go('players');
  }

  onKey(e: KeyboardEvent): boolean {
    if (e.key === 'Enter' && document.activeElement === document.body) {
      void this.play();
      return true;
    }
    return false;
  }
}
