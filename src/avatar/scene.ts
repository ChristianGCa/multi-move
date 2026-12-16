import { palette } from '../theme/palette';

interface Star {
  x: number;
  y: number;
  phase: number;
  big: boolean;
}

/** Gerador pseudoaleatório com semente: o céu fica igual a cada redimensionamento. */
function seeded(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

/** Altura do chão, em fração da altura da camada. */
const GROUND = 0.86;

/**
 * Cenário do modo personagens: céu noturno em faixas, lua, morros e grama.
 * A parte fixa fica em cache; só as estrelas piscam a cada frame.
 */
export class Scene {
  private bg = document.createElement('canvas');
  private stars: Star[] = [];
  private key = '';

  private build(w: number, h: number): void {
    this.bg.width = w;
    this.bg.height = h;
    const ctx = this.bg.getContext('2d')!;
    const rand = seeded(7);

    // Céu em faixas (degradê "posterizado", bem retrô).
    const bands = [palette.ink, palette.night, palette.night, palette.dusk];
    const skyH = h * GROUND;
    bands.forEach((color, i) => {
      ctx.fillStyle = color;
      ctx.fillRect(0, Math.floor((skyH * i) / bands.length), w, Math.ceil(skyH / bands.length) + 1);
    });

    // Lua com crateras
    const mx = Math.round(w * 0.84);
    const my = Math.round(h * 0.16);
    const mr = Math.round(h * 0.07);
    ctx.fillStyle = palette.paper;
    ctx.beginPath();
    ctx.arc(mx, my, mr, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = palette.fog;
    for (const [dx, dy, rr] of [[-0.3, -0.2, 0.25], [0.35, 0.25, 0.18], [-0.1, 0.45, 0.12]]) {
      ctx.beginPath();
      ctx.arc(mx + dx * mr, my + dy * mr, rr * mr, 0, Math.PI * 2);
      ctx.fill();
    }

    // Morros ao longe (duas camadas)
    const hills = (color: string, base: number, amp: number, freq: number, seed: number) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, h);
      for (let x = 0; x <= w; x += 2) {
        const y = base - amp * (0.6 * Math.sin(x * freq + seed) + 0.4 * Math.sin(x * freq * 2.3 + seed * 2));
        ctx.lineTo(x, Math.round(y));
      }
      ctx.lineTo(w, h);
      ctx.fill();
    };
    hills(palette.sea, h * 0.72, h * 0.06, 0.02, 1);
    hills(palette.moss, h * 0.8, h * 0.04, 0.035, 4);

    // Grama com listras
    const gy = Math.round(h * GROUND);
    ctx.fillStyle = palette.leaf;
    ctx.fillRect(0, gy, w, h - gy);
    ctx.fillStyle = palette.moss;
    for (let x = 0; x < w; x += 8) ctx.fillRect(x, gy + 3, 4, 1);
    for (let x = 4; x < w; x += 8) ctx.fillRect(x, gy + 7, 4, 1);
    ctx.fillStyle = palette.paper;
    ctx.globalAlpha = 0.25;
    ctx.fillRect(0, gy, w, 1);
    ctx.globalAlpha = 1;

    this.stars = Array.from({ length: Math.round(w / 6) }, () => ({
      x: Math.floor(rand() * w),
      y: Math.floor(rand() * h * 0.6),
      phase: rand() * Math.PI * 2,
      big: rand() < 0.15,
    })).filter((s) => Math.hypot(s.x - mx, s.y - my) > mr * 1.6);
  }

  render(ctx: CanvasRenderingContext2D, now: number): void {
    const { width: w, height: h } = ctx.canvas;
    const key = `${w}x${h}`;
    if (key !== this.key) {
      this.build(w, h);
      this.key = key;
    }
    ctx.drawImage(this.bg, 0, 0);
    for (const s of this.stars) {
      const on = Math.sin(now / 500 + s.phase);
      if (on < -0.4) continue;
      ctx.fillStyle = on > 0.6 ? palette.paper : palette.fog;
      ctx.fillRect(s.x, s.y, 1, 1);
      if (s.big && on > 0.6) {
        ctx.fillRect(s.x - 1, s.y, 3, 1);
        ctx.fillRect(s.x, s.y - 1, 1, 3);
      }
    }
  }
}
