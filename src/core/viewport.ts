/**
 * Mapeia pixels do frame da câmera para pixels da tela, preenchendo a tela
 * inteira (cover). O espelhamento dos pontos já vem feito em `toBody`; aqui só
 * o vídeo é espelhado ao desenhar.
 */
export class Viewport {
  /** Retângulo onde o vídeo é desenhado (pode ultrapassar a tela, como object-fit: cover). */
  x = 0;
  y = 0;
  w = 0;
  h = 0;
  mirror = true;
  private videoW = 1;

  fit(screenW: number, screenH: number, videoW: number, videoH: number): void {
    const scale = Math.max(screenW / videoW, screenH / videoH);
    this.videoW = videoW;
    this.w = videoW * scale;
    this.h = videoH * scale;
    this.x = (screenW - this.w) / 2;
    this.y = (screenH - this.h) / 2;
  }

  /** Pixels de tela por pixel do frame. */
  get scale(): number {
    return this.w / this.videoW;
  }

  /** Converte um ponto em pixels do frame exibido para pixels da tela. */
  frameToScreen(fx: number, fy: number): { x: number; y: number } {
    const s = this.scale;
    return { x: this.x + fx * s, y: this.y + fy * s };
  }

  /** Parte do frame que aparece na tela (em pixels do frame): o "cover" corta as bordas. */
  visibleFrame(screenW: number, screenH: number): { x: number; y: number; w: number; h: number } {
    const s = this.scale || 1;
    const videoH = this.h / s;
    const x = Math.max(0, -this.x / s);
    const y = Math.max(0, -this.y / s);
    return { x, y, w: Math.min(this.videoW, screenW / s), h: Math.min(videoH, screenH / s) };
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
