import { LM, dist, type Body } from '../pose/body';
import { BODY_PER_HEAD, buildRig, type Rig, type Vec3 } from './rig';

// Tudo em múltiplos de `unit` (largura dos ombros), como o resto do jogo.

/** Histerese de visibilidade: acende acima de ON e só apaga abaixo de OFF, depois de um tempo. */
const VIS_ON = 0.55;
const VIS_OFF = 0.4;
const VIS_ON_MS = 120;
const VIS_OFF_MS = 220;
/** Confiança média da parte de cima do corpo abaixo disso: quadro ruim, segura a última pose boa. */
const MIN_QUALITY = 0.3;
/** Por quanto tempo segura a pose antes de aceitar o que vier. */
const HOLD_MAX_MS = 1500;
/** Ombros mais afastados que isso (em unit) no quadro: detecção maluca, ignora o quadro. */
const MAX_SHOULDER_SPAN = 1.8;
/** Tamanhos máximos dos ossos (a câmera só encurta um osso, nunca estica). */
const MAX_UPPER_ARM = 1.05;
const MAX_FOREARM = 1.05;
const MAX_THIGH = 1.5;
const MAX_SHIN = 1.5;
const TORSO_MIN = 0.9;
const TORSO_MAX = 2.2;
const MAX_HIP_SPAN = 1.1;
/** Suavização final (ms) e velocidade máxima das juntas (unit por segundo). */
const JOINT_TAU = 30;
const JOINT_MAX_SPEED = 16;
const ANGLE_TAU = 140;
const SIZE_TAU = 250;
/** Parado por mais que isso: recomeça do zero, sem "deslizar" da pose antiga. */
const RESET_GAP_MS = 500;
/** Braços para cima precisam se manter por esse tempo para o personagem comemorar (e para parar). */
const ARMS_UP_MS = 150;

const UPPER: number[] = [LM.nose, LM.leftShoulder, LM.rightShoulder, LM.leftElbow, LM.rightElbow, LM.leftWrist, LM.rightWrist];

interface VisState {
  on: boolean;
  since: number;
}

const sub = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const len3 = (v: Vec3) => Math.hypot(v.x, v.y, v.z);
const plus = (a: Vec3, v: Vec3): Vec3 => ({ x: a.x + v.x, y: a.y + v.y, z: a.z + v.z });
const scale = (v: Vec3, k: number): Vec3 => ({ x: v.x * k, y: v.y * k, z: v.z * k });
const mid = (a: Vec3, b: Vec3): Vec3 => scale(plus(a, b), 0.5);

/** Vetor com no máximo `max` de comprimento. */
const capLen = (v: Vec3, max: number): Vec3 => {
  const l = len3(v);
  return l > max ? scale(v, max / l) : v;
};

/**
 * Deixa o personagem firme quando a câmera capta mal. Uma por jogador.
 * 1. Visibilidade com histerese: um braço meio visível não fica alternando
 *    entre a posição real e a de repouso a cada quadro.
 * 2. Quadros ruins (pouca confiança ou ombros absurdos) são ignorados: segura a última pose boa.
 * 3. Ossos com tamanho máximo e tronco com comprimento plausível: nada de braço esticado ou corpo torto.
 * 4. Pernas sempre presentes (reais ou curtinhas), trocando suavemente.
 * 5. Juntas, ângulos e tamanhos suavizados, com velocidade máxima.
 */
export class RigStabilizer {
  private vis: VisState[] = [];
  private prev: Rig | null = null;
  private lastMs = -Infinity;
  private lastGood = -Infinity;
  private armsUpSince: number | null = null;
  private armsDownSince: number | null = null;
  private armsUp = false;

  reset(): void {
    this.vis = [];
    this.prev = null;
    this.armsUp = false;
    this.armsUpSince = this.armsDownSince = null;
  }

  /** `headR` = raio estável da cabeça (Player.head), se já medido. */
  update(body: Body, unit: number, now: number, headR?: number): Rig | null {
    if (now - this.lastMs > RESET_GAP_MS) this.reset();
    const dt = Math.min(100, Math.max(1, now - this.lastMs));
    this.lastMs = now;

    const holding = this.prev && now - this.lastGood < HOLD_MAX_MS;
    if (holding && !this.goodFrame(body, unit)) return this.prev;
    this.lastGood = now;

    const raw = buildRig(this.withHysteresis(body, now), unit, headR);
    if (!raw) return this.prev;
    const target = this.constrain(raw);
    target.armsUp = this.debounceArmsUp(raw.armsUp, now);
    this.prev = this.prev ? this.smooth(this.prev, target, dt) : target;
    return this.prev;
  }

  /** Quadro confiável o bastante para mexer o personagem? */
  private goodFrame(body: Body, unit: number): boolean {
    const quality = UPPER.reduce((s, i) => s + body[i].v, 0) / UPPER.length;
    if (quality < MIN_QUALITY) return false;
    const ls = body[LM.leftShoulder];
    const rs = body[LM.rightShoulder];
    if (ls.v > 0.5 && rs.v > 0.5 && dist(ls, rs) > MAX_SHOULDER_SPAN * unit) return false;
    return true;
  }

  private withHysteresis(body: Body, now: number): Body {
    return body.map((p, i) => {
      const s = (this.vis[i] ??= { on: p.v >= VIS_ON, since: now });
      const wants = s.on ? p.v >= VIS_OFF : p.v >= VIS_ON;
      if (wants === s.on) s.since = now;
      else if (now - s.since >= (s.on ? VIS_OFF_MS : VIS_ON_MS)) {
        s.on = wants;
        s.since = now;
      }
      return { ...p, v: s.on ? 1 : 0 };
    });
  }

  private debounceArmsUp(up: boolean, now: number): boolean {
    if (up) {
      this.armsDownSince = null;
      this.armsUpSince ??= now;
      if (now - this.armsUpSince >= ARMS_UP_MS) this.armsUp = true;
    } else {
      this.armsUpSince = null;
      this.armsDownSince ??= now;
      if (now - this.armsDownSince >= ARMS_UP_MS) this.armsUp = false;
    }
    return this.armsUp;
  }

  /** Corrige proporções impossíveis. */
  private constrain(rig: Rig): Rig {
    const u = rig.unit;
    const [ls, rs] = rig.shoulders;
    const sMid = mid(ls, rs);

    // Braços: ombro → cotovelo → mão, cada osso com tamanho máximo.
    const elbows = [0, 1].map((i) => plus(rig.shoulders[i], capLen(sub(rig.elbows[i], rig.shoulders[i]), MAX_UPPER_ARM * u)));
    const hands = [0, 1].map((i) => plus(elbows[i], capLen(sub(rig.hands[i], rig.elbows[i]), MAX_FOREARM * u)));

    // Tronco: quadril abaixo dos ombros e com comprimento plausível.
    let hMid = mid(rig.hips[0], rig.hips[1]);
    let torso = sub(hMid, sMid);
    if (torso.y < 0.5 * u) torso = { x: torso.x * 0.3, y: 1.5 * u, z: 0 };
    const tl = len3(torso) || 1;
    torso = scale(torso, Math.min(TORSO_MAX * u, Math.max(TORSO_MIN * u, tl)) / tl);
    hMid = plus(sMid, torso);
    const halfHip = capLen(scale(sub(rig.hips[1], rig.hips[0]), 0.5), (MAX_HIP_SPAN * u) / 2);
    const hips: [Vec3, Vec3] = [sub(hMid, halfHip), plus(hMid, halfHip)];

    // Pernas: reais (com ossos limitados) ou curtinhas, iguais às que o boneco desenharia.
    const t = Math.min(u, rig.headR * BODY_PER_HEAD);
    const knees = hips.map((h, i) =>
      rig.knees ? plus(h, capLen(sub(rig.knees[i], rig.hips[i]), MAX_THIGH * u)) : plus(h, { x: 0, y: 0.28 * t, z: 0 }),
    );
    const ankles = knees.map((k, i) =>
      rig.knees && rig.ankles
        ? plus(k, capLen(sub(rig.ankles[i], rig.knees[i]), MAX_SHIN * u))
        : plus(hips[i], { x: 0, y: 0.6 * t, z: 0 }),
    );

    return {
      ...rig,
      elbows: [elbows[0], elbows[1]],
      hands: [hands[0], hands[1]],
      hips,
      knees: [knees[0], knees[1]],
      ankles: [ankles[0], ankles[1]],
    };
  }

  private smooth(prev: Rig, target: Rig, dt: number): Rig {
    const a = (tau: number) => 1 - Math.exp(-dt / tau);
    const aj = a(JOINT_TAU);
    const maxStep = (JOINT_MAX_SPEED * target.unit * dt) / 1000;
    const joint = (p: Vec3, q: Vec3): Vec3 => plus(p, capLen(scale(sub(q, p), aj), maxStep));
    const pair = (p: [Vec3, Vec3], q: [Vec3, Vec3]): [Vec3, Vec3] => [joint(p[0], q[0]), joint(p[1], q[1])];
    const num = (p: number, q: number, tau: number) => p + a(tau) * (q - p);
    const prevKnees = prev.knees ?? target.knees!;
    const prevAnkles = prev.ankles ?? target.ankles!;
    return {
      unit: num(prev.unit, target.unit, SIZE_TAU),
      headR: num(prev.headR, target.headR, SIZE_TAU),
      head: joint(prev.head, target.head),
      tilt: num(prev.tilt, target.tilt, ANGLE_TAU),
      gaze: { x: num(prev.gaze.x, target.gaze.x, ANGLE_TAU), y: num(prev.gaze.y, target.gaze.y, ANGLE_TAU) },
      yaw: num(prev.yaw, target.yaw, ANGLE_TAU),
      shoulders: pair(prev.shoulders, target.shoulders),
      elbows: pair(prev.elbows, target.elbows),
      hands: pair(prev.hands, target.hands),
      hips: pair(prev.hips, target.hips),
      knees: pair(prevKnees, target.knees!),
      ankles: pair(prevAnkles, target.ankles!),
      armsUp: target.armsUp,
    };
  }
}
