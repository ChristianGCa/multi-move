import { palette } from '../../theme/palette';

export type BubbleKind = 'normal' | 'gold' | 'giant';

/** Mãozinha aberta em pixel art (para a bolha gigante pedir as duas mãos). */
const HAND = [
  '..x.x.x..',
  '..x.x.x.x',
  '..x.x.x.x',
  'x.xxxxxxx',
  'xxxxxxxxx',
  '.xxxxxxx.',
  '..xxxxxx.',
  '..xxxxx..',
];

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

const cache = new Map<string, HTMLCanvasElement>();

/**
 * Bolha de `n`×`n` pixels de arte, gerada em código e guardada em cache.
 * Desenhada ampliada sem suavização, fica pixelada na mesma grade do jogo (PRD §7).
 */
export function bubbleSprite(kind: BubbleKind, color: string, n: number): HTMLCanvasElement {
  const key = `${kind}:${color}:${n}`;
  const hit = cache.get(key);
  if (hit) return hit;
  if (cache.size > 300) cache.clear();

  const c = document.createElement('canvas');
  c.width = c.height = n;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(n, n);
  const base = hexToRgb(kind === 'gold' ? palette.sun : color);
  const dark = hexToRgb(palette.ink);
  const light = hexToRgb(palette.paper);
  const R = n / 2;
  const rim = Math.max(1, n / 12);
  const fillAlpha = kind === 'gold' ? 90 : 35;

  const put = (i: number, rgb: [number, number, number], a: number) => {
    img.data[i] = rgb[0];
    img.data[i + 1] = rgb[1];
    img.data[i + 2] = rgb[2];
    img.data[i + 3] = a;
  };

  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const dx = x + 0.5 - R;
      const dy = y + 0.5 - R;
      const d = Math.hypot(dx, dy);
      if (d > R) continue;
      const i = (y * n + x) * 4;
      if (d > R - 1) put(i, dark, 200); // contorno escuro: aparece em qualquer fundo
      else if (d > R - 1 - rim) put(i, base, 255);
      else {
        // Brilho no alto à esquerda, como uma bolha de sabão.
        const ang = Math.atan2(dy, dx);
        const shine = d > R * 0.5 && d < R * 0.72 && ang > -2.7 && ang < -1.75;
        if (shine) put(i, light, 235);
        else put(i, base, fillAlpha + Math.round((d / R) * 50));
      }
    }
  }
  // Pontinho de brilho.
  const sx = Math.round(R * 0.62);
  const sy = Math.round(R * 0.5);
  if (n >= 10) put((sy * n + sx) * 4, light, 255);
  ctx.putImageData(img, 0, 0);

  if (kind === 'giant') {
    // Duas mãos dentro: "precisa das duas mãos" sem precisar ler.
    const k = Math.max(1, Math.floor(n / 22));
    const hw = HAND[0].length * k;
    const hh = HAND.length * k;
    const top = Math.round(R - hh / 2 + k);
    ctx.fillStyle = palette.paper;
    for (const [left, flip] of [[Math.round(R - hw - k), true], [Math.round(R + k), false]] as const) {
      HAND.forEach((row, ry) => {
        for (let rx = 0; rx < row.length; rx++) {
          if (row[flip ? row.length - 1 - rx : rx] === 'x') ctx.fillRect(left + rx * k, top + ry * k, k, k);
        }
      });
    }
  }

  cache.set(key, c);
  return c;
}
