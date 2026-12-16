import type { Viewport } from '../core/viewport';
import { LM, type Body, type Vec } from '../pose/body';
import type { Player } from '../pose/tracking';
import { palette } from '../theme/palette';
import { drawProgressRing } from './hud';

/** Tempo com a mão parada sobre um botão para escolher (PRD §4.4). */
export const DWELL_MS = 1500;
/** Depois de escolher, as mãos ficam "surdas" por um instante (evita dois cliques seguidos). */
const COOLDOWN_MS = 1000;
/** Margem extra em volta de cada alvo, em fração da menor dimensão da tela: na dúvida, a criança acerta. */
const MARGIN = 0.03;

const HANDS = [
  [LM.leftWrist, LM.leftIndex, LM.leftPinky],
  [LM.rightWrist, LM.rightIndex, LM.rightPinky],
] as const;

/** Ponto da mão: média de pulso, indicador e mindinho visíveis (PRD §5.1). */
export function handPoint(body: Body, side: 0 | 1): Vec | null {
  const pts = HANDS[side].map((i) => body[i]).filter((p) => p.v >= 0.5);
  if (body[HANDS[side][0]].v < 0.5 || pts.length === 0) return null;
  return { x: pts.reduce((s, p) => s + p.x, 0) / pts.length, y: pts.reduce((s, p) => s + p.y, 0) / pts.length };
}

interface Cursor {
  color: string;
  /** Posição na tela, em pixels do canvas. */
  x: number;
  y: number;
  target: HTMLElement | null;
  ms: number;
}

/**
 * Seleção por gesto: cada mão de cada jogador é um cursor. Ficar 1,5 s sobre
 * um elemento com `data-gesture` (dentro da tela ativa) dispara o clique dele.
 * O anel de progresso aparece em volta da mão; o elemento recebe a classe
 * `gesture-hover` e a variável CSS `--dwell` (0–1) para mostrar o progresso.
 */
export class GesturePointer {
  private cursors = new Map<string, Cursor>();
  private cooldownUntil = 0;

  reset(): void {
    const targets = [...this.cursors.values()].map((c) => c.target);
    this.cursors.clear();
    for (const el of targets) this.unmark(el);
  }

  update(dt: number, now: number, players: Player[], view: Viewport, root: HTMLElement): void {
    const dpr = window.devicePixelRatio || 1;
    const targets = [...root.querySelectorAll<HTMLElement>('[data-gesture]')].filter((el) => !el.closest('[hidden]'));
    const margin = Math.min(window.innerWidth, window.innerHeight) * MARGIN;
    const seen = new Set<string>();

    for (const p of players) {
      if (!p.body || !p.isPresent(now)) continue;
      for (const side of [0, 1] as const) {
        const hand = handPoint(p.body, side);
        if (!hand) continue;
        const key = `${p.index}:${side}`;
        seen.add(key);
        const s = view.frameToScreen(hand.x, hand.y);
        const cssX = s.x / dpr;
        const cssY = s.y / dpr;
        const target =
          targets.find((el) => {
            const r = el.getBoundingClientRect();
            return cssX >= r.left - margin && cssX <= r.right + margin && cssY >= r.top - margin && cssY <= r.bottom + margin;
          }) ?? null;

        const c = this.cursors.get(key) ?? { color: p.color, x: 0, y: 0, target: null, ms: 0 };
        c.x = s.x;
        c.y = s.y;
        if (c.target !== target) {
          this.unmark(c.target);
          c.target = target;
          c.ms = 0;
        } else if (target && now >= this.cooldownUntil) {
          c.ms += dt;
        }
        this.cursors.set(key, c);
      }
    }
    for (const [key, c] of this.cursors) {
      if (!seen.has(key)) {
        this.unmark(c.target);
        this.cursors.delete(key);
      }
    }

    // Cada alvo mostra o progresso da mão mais adiantada sobre ele.
    const best = new Map<HTMLElement, number>();
    for (const c of this.cursors.values()) {
      if (c.target) best.set(c.target, Math.max(best.get(c.target) ?? 0, c.ms / DWELL_MS));
    }
    for (const [el, progress] of best) {
      el.classList.add('gesture-hover');
      el.style.setProperty('--dwell', String(Math.min(1, progress)));
    }

    const done = [...this.cursors.values()].find((c) => c.target && c.ms >= DWELL_MS);
    if (done?.target) {
      const el = done.target;
      this.cooldownUntil = now + COOLDOWN_MS;
      this.reset();
      el.click();
    }
  }

  render(ctx: CanvasRenderingContext2D): void {
    const r = Math.max(10, ctx.canvas.height * 0.028);
    for (const c of this.cursors.values()) {
      ctx.save();
      ctx.fillStyle = c.color;
      ctx.strokeStyle = palette.ink;
      ctx.lineWidth = Math.max(2, r * 0.25);
      ctx.beginPath();
      ctx.arc(c.x, c.y, r * 0.55, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      if (c.target && c.ms > 0) drawProgressRing(ctx, c.x, c.y, r * 1.6, c.ms / DWELL_MS, c.color);
    }
  }

  private unmark(el: HTMLElement | null): void {
    if (!el) return;
    if ([...this.cursors.values()].filter((c) => c.target === el).length > 1) return;
    el.classList.remove('gesture-hover');
    el.style.removeProperty('--dwell');
  }
}
