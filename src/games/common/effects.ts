import type { Viewport } from '../../core/viewport';
import { palette } from '../../theme/palette';
import { PIXEL_FONT } from '../../ui/hud';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  born: number;
  life: number;
  color: string;
  /** Lado do quadradinho, em pixels do frame. */
  size: number;
}

interface FloatText {
  x: number;
  y: number;
  text: string;
  color: string;
  born: number;
  big: boolean;
}

const TEXT_MS = 900;

export const rand = (a: number, b: number) => a + Math.random() * (b - a);

/**
 * Feedback de acerto (PRD §2.5): partículas pixeladas e números subindo.
 * Posições em pixels do frame da câmera.
 */
export class Effects {
  private particles: Particle[] = [];
  private texts: FloatText[] = [];

  /** `pixel` = tamanho do pixel de arte em pixels do frame; `unit` = SW de quem acertou. */
  burst(x: number, y: number, r: number, color: string, count: number, unit: number, pixel: number, now: number, power = 1): void {
    for (let k = 0; k < count; k++) {
      const a = (k / count) * Math.PI * 2 + rand(-0.2, 0.2);
      const v = rand(0.25, 0.6) * (unit / 300) * power;
      this.particles.push({
        x: x + Math.cos(a) * r * 0.7,
        y: y + Math.sin(a) * r * 0.7,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - 0.1 * (unit / 300),
        born: now,
        life: rand(400, 700),
        color: k % 3 === 0 ? palette.paper : color,
        size: pixel * (k % 4 === 0 ? 2 : 1),
      });
    }
  }

  text(x: number, y: number, text: string, color: string, now: number, big = false): void {
    this.texts.push({ x, y, text, color, born: now, big });
  }

  update(dt: number, now: number): void {
    for (const pt of this.particles) {
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += pt.size * 0.00015 * dt; // gravidade
    }
    this.particles = this.particles.filter((pt) => now - pt.born < pt.life);
    this.texts = this.texts.filter((t) => now - t.born < TEXT_MS);
  }

  render(ctx: CanvasRenderingContext2D, view: Viewport, now: number, px: number): void {
    const H = ctx.canvas.height;
    const snap = (v: number) => Math.round(v / px) * px;
    ctx.save();
    for (const pt of this.particles) {
      const s = view.frameToScreen(pt.x, pt.y);
      const k = Math.max(1, Math.round((pt.size * view.scale) / px)) * px;
      ctx.globalAlpha = Math.max(0, 1 - (now - pt.born) / pt.life);
      ctx.fillStyle = pt.color;
      ctx.fillRect(snap(s.x), snap(s.y), k, k);
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const t of this.texts) {
      const age = (now - t.born) / TEXT_MS;
      const s = view.frameToScreen(t.x, t.y);
      const fontPx = Math.round(H * (t.big ? 0.075 : 0.05));
      const y = s.y - age * H * 0.08;
      ctx.globalAlpha = Math.max(0, Math.min(1, 2 - age * 2));
      ctx.font = `${fontPx}px ${PIXEL_FONT}`;
      ctx.fillStyle = palette.ink;
      ctx.fillText(t.text, s.x + px, y + px);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, s.x, y);
    }
    ctx.restore();
  }
}

/** Brilhinhos piscando e girando em volta de um objeto (coordenadas de tela). */
export function drawSparkles(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, px: number, now: number): void {
  const snap = (v: number) => Math.round(v / px) * px;
  ctx.fillStyle = palette.paper;
  for (let k = 0; k < 4; k++) {
    const a = now / 400 + (k * Math.PI) / 2;
    if (Math.floor(now / 120 + k) % 3 === 0) continue;
    const sx = snap(x + Math.cos(a) * (r + px * 3));
    const sy = snap(y + Math.sin(a) * (r + px * 3));
    ctx.fillRect(sx - px, sy, px * 3, px);
    ctx.fillRect(sx, sy - px, px, px * 3);
  }
}
