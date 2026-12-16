const W = 32;
const H = 24;
const INTERVAL_MS = 500;

/** Mede a luminância média do vídeo (0–255) numa miniatura, duas vezes por segundo. */
export class LuminanceMeter {
  value = 255;
  private readonly ctx: CanvasRenderingContext2D;
  private last = -Infinity;

  constructor() {
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    this.ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  }

  sample(video: HTMLVideoElement, now: number): void {
    if (now - this.last < INTERVAL_MS || !video.videoWidth) return;
    this.last = now;
    this.ctx.drawImage(video, 0, 0, W, H);
    const data = this.ctx.getImageData(0, 0, W, H).data;
    let sum = 0;
    for (let i = 0; i < data.length; i += 4) {
      sum += 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
    }
    this.value = sum / (W * H);
  }
}
