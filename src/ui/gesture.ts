import type { Viewport } from '../core/viewport';
import { LM, type Body, type Vec } from '../pose/body';
import type { Player } from '../pose/tracking';
import { palette } from '../theme/palette';
import { drawProgressRing } from './hud';
import { drawIcon } from './icons';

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

/** Ponto da mão: média de pulso, indicador e mindinho visíveis (docs/games/bubbles.md). */
export function handPoint(body: Body, side: 0 | 1): Vec | null {
  const pts = HANDS[side].map((i) => body[i]).filter((p) => p.v >= 0.5);
  if (body[HANDS[side][0]].v < 0.5 || pts.length === 0) return null;
  return { x: pts.reduce((s, p) => s + p.x, 0) / pts.length, y: pts.reduce((s, p) => s + p.y, 0) / pts.length };
}

interface Cursor {
  color: string;
  player: number;
  /** Posição na tela, em pixels do canvas. */
  x: number;
  y: number;
  target: HTMLElement | null;
}

/** Progresso de um jogador: as duas mãos dele em cima do mesmo alvo. */
interface Dwell {
  target: HTMLElement | null;
  ms: number;
  /** Desde quando só uma mão está em cima (para pedir a outra). */
  oneHandSince: number | null;
  /** Já está pedindo a outra mão. */
  asking: boolean;
}

/** Uma mão só em cima por tanto tempo: aparece o pedido da outra. */
const ONE_HAND_HINT_MS = 900;

/**
 * Seleção por gesto: cada mão de cada jogador vira um cursor. Para escolher,
 * o jogador põe AS DUAS MÃOS em cima do mesmo elemento com `data-gesture`
 * (dentro da tela ativa) e espera 1,5 s: braço passando por cima sem querer
 * não escolhe nada. O anel de progresso aparece nas mãos; o elemento recebe
 * a classe `gesture-hover` e a variável CSS `--dwell` (0–1).
 */
export class GesturePointer {
  private cursors = new Map<string, Cursor>();
  private dwell = new Map<number, Dwell>();
  private cooldownUntil = 0;
  /** Uma mão chegou num alvo (som). */
  onEnter: ((el: HTMLElement) => void) | null = null;
  /** Só uma mão em cima há um tempo: pedir as duas. */
  onOneHand: (() => void) | null = null;

  reset(): void {
    const targets = [...this.cursors.values()].map((c) => c.target);
    this.cursors.clear();
    this.dwell.clear();
    for (const el of targets) this.unmark(el);
  }

  /** Ignora as mãos até `until` (ms): ao abrir uma tela, dá tempo de a criança ver e pensar. */
  holdOff(until: number): void {
    this.cooldownUntil = Math.max(this.cooldownUntil, until);
  }

  update(dt: number, now: number, players: Player[], view: Viewport, root: HTMLElement): void {
    const dpr = window.devicePixelRatio || 1;
    const targets = [...root.querySelectorAll<HTMLElement>('[data-gesture]')].filter((el) => !el.closest('[hidden]'));
    const margin = Math.min(window.innerWidth, window.innerHeight) * MARGIN;
    const seen = new Set<string>();
    const active = now >= this.cooldownUntil;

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

        const c = this.cursors.get(key) ?? { color: p.color, player: p.index, x: 0, y: 0, target: null };
        c.x = s.x;
        c.y = s.y;
        if (c.target !== target) {
          this.unmark(c.target);
          c.target = target;
          if (target && active) this.onEnter?.(target);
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

    // Progresso por jogador: só conta com as duas mãos dele no mesmo alvo.
    for (const p of players) {
      const l = this.cursors.get(`${p.index}:0`)?.target ?? null;
      const r = this.cursors.get(`${p.index}:1`)?.target ?? null;
      const both = l && l === r ? l : null;
      const d = this.dwell.get(p.index) ?? { target: null, ms: 0, oneHandSince: null, asking: false };
      if (both !== d.target) {
        d.target = both;
        d.ms = 0;
      } else if (both && active) {
        d.ms += dt;
      }
      const oneHand = !both && (l || r) && active;
      d.oneHandSince = oneHand ? (d.oneHandSince ?? now) : null;
      const asking = d.oneHandSince !== null && now - d.oneHandSince > ONE_HAND_HINT_MS;
      if (asking && !d.asking) this.onOneHand?.();
      d.asking = asking;
      this.dwell.set(p.index, d);
    }

    // Destaque: qualquer mão em cima; o enchimento mostra o progresso das duas mãos.
    const best = new Map<HTMLElement, number>();
    for (const c of this.cursors.values()) if (c.target) best.set(c.target, best.get(c.target) ?? 0);
    for (const d of this.dwell.values()) {
      if (d.target) best.set(d.target, Math.max(best.get(d.target) ?? 0, d.ms / DWELL_MS));
    }
    for (const [el, progress] of best) {
      el.classList.add('gesture-hover');
      el.style.setProperty('--dwell', String(Math.min(1, progress)));
    }

    const done = [...this.dwell.values()].find((d) => d.target && d.ms >= DWELL_MS);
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
      const d = this.dwell.get(c.player);
      if (c.target && d && d.target === c.target && d.ms > 0) drawProgressRing(ctx, c.x, c.y, r * 1.6, d.ms / DWELL_MS, c.color);
      // Uma mão só: duas mãozinhas acima do cursor pedem a outra, sem precisar ler.
      if (c.target && d?.asking) {
        const size = r * 2.6;
        const y = Math.max(size, c.y - r * 3.2);
        ctx.save();
        ctx.fillStyle = 'rgba(26, 18, 38, 0.85)';
        ctx.fillRect(c.x - size * 1.2, y - size * 0.65, size * 2.4, size * 1.3);
        ctx.restore();
        drawIcon(ctx, 'hand', c.x - size * 0.55, y, size, c.color);
        drawIcon(ctx, 'hand', c.x + size * 0.55, y, size, c.color);
      }
    }
  }

  private unmark(el: HTMLElement | null): void {
    if (!el) return;
    if ([...this.cursors.values()].filter((c) => c.target === el).length > 1) return;
    el.classList.remove('gesture-hover');
    el.style.removeProperty('--dwell');
  }
}
