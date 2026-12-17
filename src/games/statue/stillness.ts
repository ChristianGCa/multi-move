import { LM, type Body, type Vec } from '../../pose/body';

/** Pontos que contam: cabeça, ombros e braços (só a parte de cima do corpo, como na calibração). */
const POINTS = [LM.nose, LM.leftShoulder, LM.rightShoulder, LM.leftElbow, LM.rightElbow, LM.leftWrist, LM.rightWrist];
/** Os pulsos tremem mais, tanto na criança quanto no detector: folga maior. */
const WRIST_SLACK = 1.4;
/** Ponto mal visto não conta: em dúvida, a criança está parada. */
const MIN_VIS = 0.6;
/** A referência acompanha o corpo devagar: o balanço natural de quem tenta ficar parado não conta. */
const ANCHOR_TAU_MS = 1500;
/** Fora da folga por esse tempo seguido = mexeu (um quadro ruim do detector não conta). */
const SUSTAIN_MS = 150;

const isWrist = (id: number) => id === LM.leftWrist || id === LM.rightWrist;

/**
 * Velocidade média dos braços e da cabeça entre duas poses, em SW/s.
 * 0 se não dá para medir.
 */
export function bodySpeed(prev: Body, body: Body, dt: number, unit: number): number {
  if (dt <= 0 || unit <= 0) return 0;
  let sum = 0;
  let n = 0;
  for (const i of POINTS) {
    if (prev[i].v < MIN_VIS || body[i].v < MIN_VIS) continue;
    sum += Math.hypot(body[i].x - prev[i].x, body[i].y - prev[i].y);
    n++;
  }
  return n ? ((sum / n / unit) * 1000) / dt : 0;
}

/** Diz se alguém saiu do lugar, comparando com a pose em que parou. */
export class StillnessJudge {
  private anchor = new Map<number, Vec>();
  private offMs = 0;

  /** `tolerance` em SW. */
  constructor(private readonly tolerance: number) {}

  reset(): void {
    this.anchor.clear();
    this.offMs = 0;
  }

  /** Recebe cada pose nova, `dt` ms depois da anterior. Retorna true quando a criança mexeu (e recomeça a medir). */
  update(body: Body, dt: number, unit: number): boolean {
    const follow = 1 - Math.exp(-dt / ANCHOR_TAU_MS);
    let off = false;
    for (const i of POINTS) {
      const p = body[i];
      if (p.v < MIN_VIS) {
        this.anchor.delete(i); // ao reaparecer, mede a partir de onde estiver
        continue;
      }
      const a = this.anchor.get(i);
      if (!a) {
        this.anchor.set(i, { x: p.x, y: p.y });
        continue;
      }
      if (Math.hypot(p.x - a.x, p.y - a.y) > this.tolerance * unit * (isWrist(i) ? WRIST_SLACK : 1)) off = true;
      a.x += (p.x - a.x) * follow;
      a.y += (p.y - a.y) * follow;
    }
    this.offMs = off ? this.offMs + dt : 0;
    if (this.offMs < SUSTAIN_MS) return false;
    this.reset();
    return true;
  }
}
