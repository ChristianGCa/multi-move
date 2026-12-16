import type { Viewport } from '../core/viewport';
import type { Vec } from '../pose/body';

/** Altura interna do canvas pixelado (PRD §7: 320×180 em 16:9). */
export const PIXEL_HEIGHT = 180;

/**
 * Canvas de baixa resolução ampliado sem suavização: tudo o que é desenhado
 * nele vira pixel art. A largura acompanha a proporção da tela.
 */
export class PixelLayer {
  readonly canvas = document.createElement('canvas');
  readonly ctx = this.canvas.getContext('2d')!;
  /** Pixels internos por pixel de tela. */
  ratio = 1;

  resize(screenW: number, screenH: number): void {
    this.ratio = PIXEL_HEIGHT / screenH;
    this.canvas.width = Math.max(1, Math.round(screenW * this.ratio));
    this.canvas.height = PIXEL_HEIGHT;
  }

  get width(): number {
    return this.canvas.width;
  }

  get height(): number {
    return this.canvas.height;
  }

  /** Converte pixels do frame da câmera em pixels internos desta camada. */
  fromFrame(view: Viewport, p: Vec): Vec {
    const s = view.frameToScreen(p.x, p.y);
    return { x: s.x * this.ratio, y: s.y * this.ratio };
  }

  /** Escala de comprimentos: frame → camada. */
  frameScale(view: Viewport): number {
    return view.scale * this.ratio;
  }

  /** Amplia para a tela, com pixels nítidos. */
  present(target: CanvasRenderingContext2D): void {
    target.save();
    target.imageSmoothingEnabled = false;
    target.drawImage(this.canvas, 0, 0, target.canvas.width, target.canvas.height);
    target.restore();
  }
}
