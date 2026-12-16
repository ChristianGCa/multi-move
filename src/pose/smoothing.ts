import type { Pose } from './PoseDetector';

/**
 * Filtro One Euro (Casiez et al., 2012): suaviza muito quando o ponto está
 * parado (tira a tremedeira) e quase nada quando se move rápido (sem atraso).
 */
class OneEuroFilter {
  private x: number | null = null;
  private dx = 0;
  private t = 0;

  constructor(
    private minCutoff: number,
    private beta: number,
    private dCutoff = 1,
  ) {}

  private static alpha(cutoff: number, dt: number): number {
    const tau = 1 / (2 * Math.PI * cutoff);
    return 1 / (1 + tau / dt);
  }

  filter(value: number, tSeconds: number): number {
    if (this.x === null) {
      this.x = value;
      this.t = tSeconds;
      return value;
    }
    const dt = Math.max(tSeconds - this.t, 1e-3);
    this.t = tSeconds;
    const rawDx = (value - this.x) / dt;
    this.dx += OneEuroFilter.alpha(this.dCutoff, dt) * (rawDx - this.dx);
    const cutoff = this.minCutoff + this.beta * Math.abs(this.dx);
    this.x += OneEuroFilter.alpha(cutoff, dt) * (value - this.x);
    return this.x;
  }
}

// Valores para coordenadas normalizadas (0–1). Ajustáveis após testes com crianças.
const MIN_CUTOFF = 1.2; // Hz: menor = mais liso parado
const BETA = 8; // maior = responde mais rápido em movimento

/**
 * Suaviza cada pose pelo índice. A troca de índice entre duas pessoas
 * será resolvida pelo tracking de jogadores na F1.
 */
export class PoseSmoother {
  private filters: { x: OneEuroFilter; y: OneEuroFilter }[][] = [];

  apply(poses: Pose[], nowMs: number): Pose[] {
    const t = nowMs / 1000;
    if (poses.length < this.filters.length) this.filters.length = poses.length;
    return poses.map((pose, p) => {
      this.filters[p] ??= [];
      const set = this.filters[p];
      return pose.map((lm, i) => {
        set[i] ??= { x: new OneEuroFilter(MIN_CUTOFF, BETA), y: new OneEuroFilter(MIN_CUTOFF, BETA) };
        return { ...lm, x: set[i].x.filter(lm.x, t), y: set[i].y.filter(lm.y, t) };
      });
    });
  }

  reset(): void {
    this.filters = [];
  }
}
