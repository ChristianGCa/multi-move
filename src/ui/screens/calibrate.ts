import type { App } from '../../core/app';
import type { Screen } from '../../core/screen';
import { CalibrationScreen } from '../calibration';

/** Depois que todos calibram, espera um pouco (o "Pronto!" aparece) antes do menu. */
const DONE_DELAY_MS = 1200;

/** Calibração (PRD §4.3) dentro do fluxo de telas. */
export class CalibrationStep implements Screen {
  readonly needsCamera = true;
  readonly music = 'menu' as const;
  private calibration: CalibrationScreen | null = null;
  private doneAt: number | null = null;

  constructor(private readonly app: App) {}

  enter(now: number): void {
    const tracker = this.app.tracker;
    if (!tracker) {
      queueMicrotask(() => this.app.go('players'));
      return;
    }
    this.doneAt = null;
    this.calibration = new CalibrationScreen(tracker, this.app.voice, this.app.sfx);
    this.calibration.start(now);
  }

  exit(): void {
    this.calibration = null;
  }

  update(dt: number, now: number): void {
    if (!this.calibration) return;
    const done = this.calibration.update(dt, now, this.app.luminance.value);
    if (done) this.doneAt ??= now;
    if (this.doneAt !== null && now - this.doneAt > DONE_DELAY_MS) this.app.go('select');
  }

  render(ctx: CanvasRenderingContext2D): void {
    this.calibration?.render(ctx, this.app.view);
  }

  back(): void {
    this.app.go('players');
  }
}
