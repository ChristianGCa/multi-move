/**
 * Mapeia coordenadas normalizadas da câmera para pixels da tela,
 * preenchendo a tela inteira (cover) e espelhando como um espelho de verdade.
 */
export class Viewport {
  /** Retângulo onde o vídeo é desenhado (pode ultrapassar a tela, como object-fit: cover). */
  x = 0;
  y = 0;
  w = 0;
  h = 0;
  mirror = true;

  fit(screenW: number, screenH: number, videoW: number, videoH: number): void {
    const scale = Math.max(screenW / videoW, screenH / videoH);
    this.w = videoW * scale;
    this.h = videoH * scale;
    this.x = (screenW - this.w) / 2;
    this.y = (screenH - this.h) / 2;
  }

  /** Converte um ponto normalizado (0–1, imagem original da câmera) em pixels da tela. */
  toScreen(nx: number, ny: number): { x: number; y: number } {
    const fx = this.mirror ? 1 - nx : nx;
    return { x: this.x + fx * this.w, y: this.y + ny * this.h };
  }

  drawVideo(ctx: CanvasRenderingContext2D, video: HTMLVideoElement): void {
    ctx.save();
    if (this.mirror) {
      ctx.translate(this.x * 2 + this.w, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, this.x, this.y, this.w, this.h);
    ctx.restore();
  }
}
