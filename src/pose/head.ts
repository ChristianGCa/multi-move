import { LM, type Body, type Point } from './body';

/** Cabeça de um jogador: círculo em pixels do frame. */
export interface Head {
  x: number;
  y: number;
  r: number;
}

// O tamanho medido em um quadro varia muito (orelha aparece e some, olhos
// piscam, o rosto vira). Aqui ele vira um tamanho estável, que só muda quando a
// pessoa chega perto ou se afasta da câmera.

/** Raio da cabeça a partir de cada medida (mesmos valores do personagem). */
const R_FROM_EARS = 0.62;
const R_FROM_EYES = 1.4;
/** Sem rosto: raio ≈ isto × largura dos ombros. */
const R_FROM_SHOULDERS = 0.33;
/** A profundidade do MediaPipe é ruidosa: entra só uma parte na distância 3D. */
const DEPTH_GAIN = 0.6;
const MIN_VIS = 0.5;
/** Janela da mediana (ms): ignora quadros malucos. */
const WINDOW_MS = 1000;
/** Mudanças menores que isso (fração) são ignoradas: tamanho parado. */
const DEADBAND = 0.07;
/** Quanto tempo leva para chegar no tamanho novo (ms). */
const EASE_MS = 450;
/** Aprendizado das proporções entre as medidas (olhos→orelhas, ombros→orelhas). */
const RATIO_RATE = 0.05;
/** Limites do raio em larguras de ombro (segurança contra rosto mal detectado). */
const MIN_R = 0.22;
const MAX_R = 0.5;

const vis = (p: Point) => p.v >= MIN_VIS;
const dist3 = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y, (a.z - b.z) * DEPTH_GAIN);

const median = (values: number[]): number => {
  const s = [...values].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

export class HeadTracker {
  /** Raio estável (0 = ainda não mediu). */
  r = 0;
  private target = 0;
  private samples: { t: number; r: number }[] = [];
  /** Fatores que levam a medida dos olhos e dos ombros para a escala da das orelhas. */
  private eyesToEars = 1;
  private shouldersToEars = 1;
  private lastMs = 0;

  reset(): void {
    this.r = 0;
    this.target = 0;
    this.samples = [];
    this.lastMs = 0;
  }

  /** `unit` = largura dos ombros de referência (limita o raio a valores plausíveis). */
  update(body: Body, unit: number, now: number): Head | null {
    const raw = this.measure(body);
    if (raw !== null) {
      const clamped = unit > 0 ? Math.max(MIN_R * unit, Math.min(MAX_R * unit, raw)) : raw;
      this.samples.push({ t: now, r: clamped });
    }
    this.samples = this.samples.filter((s) => now - s.t <= WINDOW_MS);
    if (this.samples.length) {
      const m = median(this.samples.map((s) => s.r));
      if (!this.target) this.r = this.target = m;
      else if (Math.abs(m - this.target) / this.target > DEADBAND) this.target = m;
    }
    const dt = this.lastMs ? Math.min(100, now - this.lastMs) : 0;
    this.lastMs = now;
    if (this.target) this.r += (1 - Math.exp(-dt / (EASE_MS / 3))) * (this.target - this.r);
    if (!this.r) return null;
    return this.center(body);
  }

  /** Medida deste quadro na escala das orelhas (aprendendo as proporções quando dá). */
  private measure(body: Body): number | null {
    const le = body[LM.leftEar];
    const re = body[LM.rightEar];
    const ly = body[LM.leftEye];
    const ry = body[LM.rightEye];
    const ls = body[LM.leftShoulder];
    const rs = body[LM.rightShoulder];
    const ears = vis(le) && vis(re) ? dist3(le, re) * R_FROM_EARS : null;
    const eyes = vis(ly) && vis(ry) ? dist3(ly, ry) * R_FROM_EYES : null;
    const shoulders = vis(ls) && vis(rs) ? Math.hypot(ls.x - rs.x, ls.y - rs.y) * R_FROM_SHOULDERS : null;
    const learn = (current: number, ratio: number) => current + RATIO_RATE * (ratio - current);
    if (ears && eyes) this.eyesToEars = learn(this.eyesToEars, ears / eyes);
    if (ears && shoulders) this.shouldersToEars = learn(this.shouldersToEars, ears / shoulders);
    if (ears) return ears;
    if (eyes) return eyes * this.eyesToEars;
    if (shoulders) return shoulders * this.shouldersToEars;
    return null;
  }

  /** Centro da cabeça: meio das orelhas, senão acima do nariz, senão acima dos ombros. */
  private center(body: Body): Head | null {
    const r = this.r;
    const le = body[LM.leftEar];
    const re = body[LM.rightEar];
    const nose = body[LM.nose];
    if (vis(le) && vis(re)) return { x: (le.x + re.x) / 2, y: (le.y + re.y) / 2 - 0.15 * r, r };
    if (vis(nose)) return { x: nose.x, y: nose.y - 0.3 * r, r };
    const ls = body[LM.leftShoulder];
    const rs = body[LM.rightShoulder];
    if (vis(ls) && vis(rs)) return { x: (ls.x + rs.x) / 2, y: (ls.y + rs.y) / 2 - 2.2 * r, r };
    return null;
  }
}
