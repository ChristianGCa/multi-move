import type { Viewport } from '../core/viewport';
import { palette } from '../theme/palette';

/** Posição e tamanho de uma silhueta, em pixels do frame (mesma escala do corpo detectado). */
export interface SilhouetteSpec {
  cx: number;
  shoulderY: number;
  sw: number;
}

// Caixa da silhueta em múltiplos de SW, a partir do meio dos ombros.
const BOX_X = 1.25;
const BOX_TOP = 1.55;
const BOX_BOTTOM = 1.55;
const HEAD_Y = -0.78;
const HEAD_R = 0.33;

/** Onde fica a silhueta de cada jogador: no centro (1P) ou uma em cada metade (2P). Tamanho de criança a ~2 m. */
export function silhouetteSpec(slot: number, count: number, frameW: number, frameH: number): SilhouetteSpec {
  return {
    cx: count === 1 ? frameW / 2 : frameW * (slot === 0 ? 0.25 : 0.75),
    shoulderY: frameH * 0.5,
    sw: frameW * (count === 1 ? 0.15 : 0.12),
  };
}

/**
 * Silhueta de braços para cima, com contorno tracejado. Os bitmaps ficam em
 * cache e só são refeitos quando o tamanho ou a cor mudam.
 */
export class SilhouetteSprite {
  private solid = document.createElement('canvas');
  private outline = document.createElement('canvas');
  private key = '';
  private pad = 0;

  private build(sw: number, color: string): void {
    const pad = Math.ceil(sw * 0.08);
    const w = Math.ceil(sw * BOX_X * 2) + pad * 2;
    const h = Math.ceil(sw * (BOX_TOP + BOX_BOTTOM)) + pad * 2;
    this.pad = pad;
    this.solid.width = this.outline.width = w;
    this.solid.height = this.outline.height = h;

    const s = this.solid.getContext('2d')!;
    s.translate(w / 2, pad + sw * BOX_TOP);
    s.fillStyle = s.strokeStyle = color;
    s.lineCap = s.lineJoin = 'round';
    // Tronco
    s.beginPath();
    s.moveTo(-0.55 * sw, 0);
    s.lineTo(0.55 * sw, 0);
    s.lineTo(0.42 * sw, 1.4 * sw);
    s.lineTo(-0.42 * sw, 1.4 * sw);
    s.closePath();
    s.lineWidth = 0.14 * sw;
    s.fill();
    s.stroke();
    // Pescoço e cabeça
    s.fillRect(-0.12 * sw, -0.5 * sw, 0.24 * sw, 0.55 * sw);
    s.beginPath();
    s.arc(0, HEAD_Y * sw, HEAD_R * sw, 0, Math.PI * 2);
    s.fill();
    // Braços para cima
    s.lineWidth = 0.32 * sw;
    for (const d of [-1, 1]) {
      s.beginPath();
      s.moveTo(d * 0.45 * sw, 0.08 * sw);
      s.lineTo(d * 0.9 * sw, -0.55 * sw);
      s.lineTo(d * 1.0 * sw, -1.3 * sw);
      s.stroke();
    }

    // Contorno: silhueta "engordada" menos a original, recortada em listras diagonais (tracejado).
    const o = this.outline.getContext('2d')!;
    const t = Math.max(2, Math.round(sw * 0.04));
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) if (dx || dy) o.drawImage(this.solid, dx * t, dy * t);
    }
    o.globalCompositeOperation = 'destination-out';
    o.drawImage(this.solid, 0, 0);
    o.globalCompositeOperation = 'destination-in';
    const period = Math.max(8, sw * 0.18);
    o.lineWidth = period / 2;
    o.beginPath();
    for (let x = -h; x < w; x += period) {
      o.moveTo(x, 0);
      o.lineTo(x + h, h);
    }
    o.stroke();
  }

  /** Desenha a silhueta. `progress` (0–1) enche de baixo para cima; `done` a deixa cheia. */
  draw(ctx: CanvasRenderingContext2D, view: Viewport, spec: SilhouetteSpec, color: string, progress: number, done: boolean): void {
    const sw = Math.round(spec.sw * view.scale);
    const key = `${sw}|${color}`;
    if (key !== this.key) {
      this.build(sw, color);
      this.key = key;
    }
    const o = view.frameToScreen(spec.cx, spec.shoulderY);
    const w = this.solid.width;
    const h = this.solid.height;
    const x = Math.round(o.x - w / 2);
    const y = Math.round(o.y - this.pad - sw * BOX_TOP);

    ctx.save();
    ctx.globalAlpha = done ? 0.55 : 0.14;
    ctx.drawImage(this.solid, x, y);
    if (!done && progress > 0) {
      const fh = Math.max(1, Math.round(h * Math.min(1, progress)));
      ctx.globalAlpha = 0.5;
      ctx.drawImage(this.solid, 0, h - fh, w, fh, x, y + h - fh, w, fh);
    }
    ctx.globalAlpha = 1;
    ctx.shadowColor = palette.ink;
    ctx.shadowOffsetX = ctx.shadowOffsetY = Math.max(1, sw * 0.02);
    ctx.drawImage(this.outline, x, y);
    ctx.restore();
  }

  /** Centro e raio da cabeça da silhueta, em pixels da tela. */
  static head(view: Viewport, spec: SilhouetteSpec): { x: number; y: number; r: number } {
    const p = view.frameToScreen(spec.cx, spec.shoulderY + HEAD_Y * spec.sw);
    return { ...p, r: HEAD_R * spec.sw * view.scale };
  }
}
