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

/**
 * Velocidade acima da qual um ponto "teleportou" (erro do detector), em
 * larguras de ombro por segundo. Uma mão de criança balançando rápido fica
 * bem abaixo disso.
 */
const JUMP_SW_PER_S = 25;
/** Quantos quadros seguidos um salto é ignorado; depois disso a pessoa se mexeu mesmo. */
const MAX_REJECTED = 3;
/**
 * Pontos com pouca confiança andam só uma fração do caminho a cada quadro
 * (o detector chuta posições quando não vê bem). Confiança ≥ FULL_TRUST anda tudo.
 */
const LOW_TRUST = 0.15;
const FULL_TRUST = 0.6;
const MIN_STEP = 0.15;
/** Suavização da visibilidade, para ela não ficar piscando em volta dos limites. */
const VISIBILITY_TAU_MS = 90;

interface PointState {
  x: OneEuroFilter;
  y: OneEuroFilter;
  z: OneEuroFilter;
  /** Última entrada aceita (antes do One Euro). */
  ix: number;
  iy: number;
  iz: number;
  v: number;
  rejected: number;
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

/**
 * Suaviza o corpo de UM jogador. Cada jogador tem o seu, então a troca de
 * índices do MediaPipe não mistura pessoas. Além do One Euro:
 * - ignora saltos impossíveis de um quadro (pontos que teleportam);
 * - pontos com pouca confiança se mexem devagar em vez de pular;
 * - a visibilidade sai suavizada.
 */
export class BodySmoother {
  private points: PointState[] = [];
  private lastMs = 0;

  /**
   * `unit` normaliza as coordenadas (largura do frame) para os parâmetros valerem em
   * qualquer resolução. `shoulderWidth` (0 = desconhecida) liga o filtro de saltos.
   */
  apply(body: Body, nowMs: number, unit: number, shoulderWidth = 0): Body {
    const t = nowMs / 1000;
    const dtMs = this.points.length ? Math.max(1, nowMs - this.lastMs) : 0;
    this.lastMs = nowMs;
    const maxJump = shoulderWidth > 0 ? (JUMP_SW_PER_S * shoulderWidth * Math.max(dtMs, 33)) / 1000 : Infinity;
    const visAlpha = 1 - Math.exp(-dtMs / VISIBILITY_TAU_MS);

    return body.map((p, i) => {
      let s = this.points[i];
      if (!s) {
        s = this.points[i] = {
          x: new OneEuroFilter(MIN_CUTOFF, BETA),
          y: new OneEuroFilter(MIN_CUTOFF, BETA),
          // A profundidade estimada treme bem mais: filtro mais forte.
          z: new OneEuroFilter(MIN_CUTOFF * 0.5, BETA * 0.5),
          ix: p.x,
          iy: p.y,
          iz: p.z,
          v: p.v,
          rejected: 0,
        };
      } else {
        s.v += visAlpha * (p.v - s.v);
        const jump = Math.hypot(p.x - s.ix, p.y - s.iy);
        if (jump > maxJump && s.rejected < MAX_REJECTED) {
          // Teleporte: segura a última posição boa por alguns quadros.
          s.rejected++;
        } else {
          s.rejected = 0;
          const step = Math.max(MIN_STEP, clamp01((p.v - LOW_TRUST) / (FULL_TRUST - LOW_TRUST)));
          s.ix += step * (p.x - s.ix);
          s.iy += step * (p.y - s.iy);
          s.iz += step * (p.z - s.iz);
        }
      }
      return {
        x: s.x.filter(s.ix / unit, t) * unit,
        y: s.y.filter(s.iy / unit, t) * unit,
        z: s.z.filter(s.iz / unit, t) * unit,
        v: s.v,
      };
    });
  }

  reset(): void {
    this.points = [];
  }
}
