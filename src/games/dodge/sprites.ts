import { palette } from '../../theme/palette';

const cache = new Map<string, HTMLCanvasElement>();

function cached(key: string, w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void): HTMLCanvasElement {
  const hit = cache.get(key);
  if (hit) return hit;
  if (cache.size > 200) cache.clear();
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  cache.set(key, c);
  return c;
}

/**
 * Bloco de pedra de `n`×`n` pixels de arte, com carinha emburrada: é para
 * desviar, mas não para dar medo.
 */
export function blockSprite(n: number): HTMLCanvasElement {
  return cached(`block:${n}`, n, n, (ctx) => {
    const e = Math.max(1, Math.round(n / 10)); // espessura das bordas
    ctx.fillStyle = palette.ink;
    ctx.fillRect(0, 0, n, n);
    ctx.fillStyle = palette.stone;
    ctx.fillRect(1, 1, n - 2, n - 2);
    ctx.fillStyle = palette.fog; // luz em cima e à esquerda
    ctx.fillRect(1, 1, n - 2, e);
    ctx.fillRect(1, 1, e, n - 2);
    ctx.fillStyle = palette.dusk; // sombra embaixo e à direita
    ctx.fillRect(1, n - 1 - e, n - 2, e);
    ctx.fillRect(n - 1 - e, 1, e, n - 2);
    // Rachadura.
    ctx.fillStyle = palette.dusk;
    const k = Math.max(1, Math.round(n / 16));
    for (let i = 0; i < 4; i++) ctx.fillRect(Math.round(n * 0.62) + (i % 2) * k, Math.round(n * 0.12) + i * k * 2, k, k * 2);
    // Carinha: olhos e sobrancelhas bravas.
    if (n >= 10) {
      const ey = Math.round(n * 0.45);
      const es = Math.max(1, Math.round(n / 9));
      const lx = Math.round(n * 0.27);
      const rx = Math.round(n * 0.73) - es;
      ctx.fillStyle = palette.ink;
      ctx.fillRect(lx, ey, es, es + k);
      ctx.fillRect(rx, ey, es, es + k);
      ctx.fillRect(lx - k, ey - 2 * k, es + k, k);
      ctx.fillRect(rx, ey - 2 * k, es + k, k);
      ctx.fillRect(Math.round(n * 0.4), Math.round(n * 0.72), Math.round(n * 0.2), k);
    }
  });
}

/** Estrela de 5 pontas em pixel art (9×9), ampliada por inteiro. */
const STAR = [
  '....x....',
  '....x....',
  '...xxx...',
  'xxxxxxxxx',
  '.xxxxxxx.',
  '..xxxxx..',
  '..xxxxx..',
  '.xx...xx.',
  '.x.....x.',
];

/** Estrela com contorno escuro. `k` = tamanho de cada pixel da estrela. */
export function starSprite(k: number, big: boolean): HTMLCanvasElement {
  const n = (STAR.length + 2) * k;
  return cached(`star:${k}:${big}`, n, n, (ctx) => {
    const paint = (dx: number, dy: number, color: string) => {
      ctx.fillStyle = color;
      STAR.forEach((row, y) => {
        for (let x = 0; x < row.length; x++) if (row[x] === 'x') ctx.fillRect((x + 1 + dx) * k, (y + 1 + dy) * k, k, k);
      });
    };
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) paint(dx, dy, palette.ink);
    paint(0, 0, palette.sun);
    // Brilho no meio (a grande ganha um miolo claro maior).
    ctx.fillStyle = palette.paper;
    ctx.fillRect(5 * k, 4 * k, k, k);
    if (big) ctx.fillRect(4 * k, 5 * k, 3 * k, k);
  });
}
