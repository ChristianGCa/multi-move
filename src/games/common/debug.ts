import type { Viewport } from '../../core/viewport';
import type { Box } from '../../pose/calibration';

/** Cor das áreas de colisão (depuração): verde-limão, fora da paleta para não confundir com o jogo. */
export const HITBOX_COLOR = '#39ff6a';

/**
 * Desenha áreas de colisão em coordenadas do frame (configuração "Áreas de
 * colisão"). Dois círculos se encostando = toque; retângulos se cruzando = batida.
 */
export class HitboxPen {
  constructor(
    private readonly ctx: CanvasRenderingContext2D,
    private readonly view: Viewport,
  ) {
    ctx.save();
    ctx.strokeStyle = HITBOX_COLOR;
    ctx.fillStyle = 'rgba(57, 255, 106, 0.12)';
    ctx.lineWidth = Math.max(2, ctx.canvas.height / 360);
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
  }

  circle(x: number, y: number, r: number): void {
    const s = this.view.frameToScreen(x, y);
    this.ctx.beginPath();
    this.ctx.arc(s.x, s.y, Math.max(1, r * this.view.scale), 0, Math.PI * 2);
    this.ctx.fill();
    this.ctx.stroke();
  }

  rect(b: Box): void {
    const s = this.view.frameToScreen(b.x, b.y);
    const k = this.view.scale;
    this.ctx.fillRect(s.x, s.y, b.w * k, b.h * k);
    this.ctx.strokeRect(s.x, s.y, b.w * k, b.h * k);
  }

  done(): void {
    this.ctx.restore();
  }
}
