import type { Body } from './body';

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

// Valores para coordenadas normalizadas pela largura do frame. Ajustáveis após testes com crianças.
const MIN_CUTOFF = 1.2; // Hz: menor = mais liso parado
const BETA = 8; // maior = responde mais rápido em movimento

/** Suaviza o corpo de UM jogador. Cada jogador tem o seu, então a troca de índices do MediaPipe não mistura pessoas. */
export class BodySmoother {
  private filters: { x: OneEuroFilter; y: OneEuroFilter; z: OneEuroFilter }[] = [];

  /** `unit` normaliza as coordenadas (largura do frame) para os parâmetros valerem em qualquer resolução. */
  apply(body: Body, nowMs: number, unit: number): Body {
    const t = nowMs / 1000;
    return body.map((p, i) => {
      const f = (this.filters[i] ??= {
        x: new OneEuroFilter(MIN_CUTOFF, BETA),
        y: new OneEuroFilter(MIN_CUTOFF, BETA),
        // A profundidade estimada treme bem mais: filtro mais forte.
        z: new OneEuroFilter(MIN_CUTOFF * 0.5, BETA * 0.5),
      });
      return {
        ...p,
        x: f.x.filter(p.x / unit, t) * unit,
        y: f.y.filter(p.y / unit, t) * unit,
        z: f.z.filter(p.z / unit, t) * unit,
      };
    });
  }

  reset(): void {
    this.filters = [];
  }
}
