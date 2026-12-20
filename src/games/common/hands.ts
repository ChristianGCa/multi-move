import type { Viewport } from '../../core/viewport';
import { LM, type Body, type Vec } from '../../pose/body';
import type { Player } from '../../pose/tracking';
import type { HitboxPen } from './debug';

/** Raio da hitbox da mão, em SW (uma mão de criança tem uns 0,25 SW de largura: já sobra margem). */
export const HAND_R = 0.2;
/** Visibilidade mínima de um landmark da mão (baixa: em dúvida, a criança ganha). */
const HAND_MIN_VIS = 0.3;
/** Sem ver a mão por mais que isso, não liga a posição antiga à nova (sem "varrer" a tela). */
const SWEEP_MAX_GAP_MS = 200;

export interface Hand {
  pos: Vec | null;
  /** Posição no quadro anterior, para testar o caminho da mão (movimentos rápidos). */
  prev: Vec | null;
  seen: number;
}

/** Unidade de escala do jogador (SW): a calibrada, a medida agora ou um palpite. */
export function playerUnit(p: Player, frameW: number): number {
  return p.calibration?.shoulderWidth || p.unit || frameW * 0.12;
}

/** Ponto médio de pulso, indicador e mindinho (docs/games/bubbles.md), só com os visíveis. */
export function handPoint(body: Body, side: 'left' | 'right'): Vec | null {
  const ids = side === 'left' ? [LM.leftWrist, LM.leftIndex, LM.leftPinky] : [LM.rightWrist, LM.rightIndex, LM.rightPinky];
  let x = 0;
  let y = 0;
  let n = 0;
  for (const i of ids) {
    const p = body[i];
    if (p.v < HAND_MIN_VIS) continue;
    x += p.x;
    y += p.y;
    n++;
  }
  return n ? { x: x / n, y: y / n } : null;
}

/** Distância de um ponto ao segmento a→b. */
export function distToSegment(p: Vec, a: Vec, b: Vec): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2)) : 0;
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/** As duas mãos de cada jogador, com a posição anterior para colisão contínua. */
export class Hands {
  /** [jogador][0 = esquerda, 1 = direita] */
  readonly of: Hand[][];

  constructor(private readonly players: Player[]) {
    this.of = players.map(() => [
      { pos: null, prev: null, seen: -Infinity },
      { pos: null, prev: null, seen: -Infinity },
    ]);
  }

  update(now: number): void {
    this.players.forEach((p, i) => {
      const body = p.isPresent(now) ? p.body : null;
      (['left', 'right'] as const).forEach((side, h) => {
        const hand = this.of[i][h];
        const pos = body ? handPoint(body, side) : null;
        hand.prev = pos && hand.pos && now - hand.seen < SWEEP_MAX_GAP_MS ? hand.pos : null;
        hand.pos = pos;
        if (pos) hand.seen = now;
      });
    });
  }

  /** Lados (0/1) das mãos do jogador que encostam num círculo de centro `c` e raio `r` (pixels do frame). */
  touching(player: number, c: Vec, r: number, unit: number): number[] {
    const reach = r + HAND_R * unit;
    const out: number[] = [];
    this.of[player].forEach((h, side) => {
      if (!h.pos) return;
      const d = h.prev ? distToSegment(c, h.prev, h.pos) : Math.hypot(c.x - h.pos.x, c.y - h.pos.y);
      if (d <= reach) out.push(side);
    });
    return out;
  }

  /** Áreas de colisão das mãos (depuração). */
  renderHitboxes(pen: HitboxPen, unit: (p: Player) => number): void {
    this.players.forEach((p, i) => {
      for (const h of this.of[i]) if (h.pos) pen.circle(h.pos.x, h.pos.y, HAND_R * unit(p));
    });
  }

  /** Círculo tracejado onde a mão "pega" (ajuda muito no modo personagens). */
  render(ctx: CanvasRenderingContext2D, view: Viewport, now: number, px: number, unit: (p: Player) => number): void {
    const snap = (v: number) => Math.round(v / px) * px;
    ctx.save();
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = Math.max(2, px);
    ctx.setLineDash([px * 2, px * 2]);
    this.players.forEach((p, i) => {
      const r = HAND_R * unit(p) * view.scale;
      ctx.strokeStyle = p.color;
      for (const h of this.of[i]) {
        if (!h.pos || now - h.seen > 300) continue;
        const s = view.frameToScreen(h.pos.x, h.pos.y);
        ctx.beginPath();
        ctx.arc(snap(s.x), snap(s.y), r, 0, Math.PI * 2);
        ctx.stroke();
      }
    });
    ctx.restore();
  }
}
