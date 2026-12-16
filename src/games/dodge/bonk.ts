import type { Viewport } from '../../core/viewport';
import type { Head } from '../../pose/head';
import { palette } from '../../theme/palette';
import { starSprite } from './sprites';

// Animação de pancada na cabeça, estilo desenho animado: POW!, bloco quicando,
// galo crescendo e estrelinhas de tontura. Tempos em ms desde a batida.

/** Quanto dura o "POW!" (surge grande, encolhe e some). */
const POW_MS = 340;
/** Linhas de impacto saindo do ponto da batida. */
const LINES_MS = 240;
/** Galo e estrelinhas duram a invencibilidade mais isso (para sumirem com calma). */
const TAIL_MS = 250;
/** Galo: raio (SW), tempo do "boing" elástico e da saída. */
const BUMP_R = 0.17;
const BUMP_POP_MS = 260;
const BUMP_OUT_MS = 200;
/** Estrelinhas de tontura. */
const DIZZY_STARS = 4;
const DIZZY_FROM_MS = 120;
/** Bloco quicando: velocidades em SW/s, gravidade em SW/s². */
const DEBRIS_UP = 2.2;
const DEBRIS_SIDE = 1.4;
const DEBRIS_GRAVITY = 7;
const DEBRIS_MS = 1400;

interface Hit {
  player: number;
  at: number;
  /** Até quando dura (invencibilidade + cauda). */
  until: number;
  /** Ponto da batida relativo ao centro da cabeça, em SW (acompanha a criança). */
  dx: number;
  /** Lado do galo (fica um pouco para o lado de onde o bloco bateu). */
  side: number;
}

interface Debris {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vr: number;
  size: number;
  unit: number;
  born: number;
}

const cache = new Map<string, HTMLCanvasElement>();

/** Explosão em estrela de 8 pontas ("POW!"), `n`×`n` pixels de arte. */
function powSprite(n: number): HTMLCanvasElement {
  const key = `pow:${n}`;
  let c = cache.get(key);
  if (c) return c;
  c = document.createElement('canvas');
  c.width = c.height = n;
  const ctx = c.getContext('2d')!;
  const R = n / 2;
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const dx = x + 0.5 - R;
      const dy = y + 0.5 - R;
      const d = Math.hypot(dx, dy);
      // Raio em dente de serra: 8 pontas.
      const a = (Math.atan2(dy, dx) / (Math.PI * 2)) * 8 + 0.25;
      const tri = Math.abs((a - Math.floor(a)) * 2 - 1);
      const edge = R * (0.55 + 0.45 * tri);
      if (d > edge) continue;
      ctx.fillStyle = d > edge - Math.max(1, n / 14) ? palette.ink : d > edge * 0.62 ? palette.ember : d > edge * 0.3 ? palette.sun : palette.paper;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  cache.set(key, c);
  return c;
}

/** Galo: bolinha rosa com sombra e brilho. */
function bumpSprite(n: number): HTMLCanvasElement {
  const key = `bump:${n}`;
  let c = cache.get(key);
  if (c) return c;
  c = document.createElement('canvas');
  c.width = c.height = n;
  const ctx = c.getContext('2d')!;
  const R = n / 2;
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const dx = x + 0.5 - R;
      const dy = y + 0.5 - R;
      const d = Math.hypot(dx, dy);
      if (d > R) continue;
      const shade = Math.hypot(dx - R * 0.35, dy - R * 0.35) < R * 0.6 && d > R * 0.55;
      const shine = Math.hypot(dx + R * 0.35, dy + R * 0.35) < R * 0.25;
      ctx.fillStyle = d > R - 1 ? palette.ink : shine ? palette.paper : shade ? palette.berry : palette.pink;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  cache.set(key, c);
  return c;
}

/** Curva com passada do ponto (0 → 1,1 → 1): o "boing" do galo. */
function easeOutBack(t: number): number {
  const c = 2.2;
  const u = t - 1;
  return 1 + (c + 1) * u * u * u + c * u * u;
}

export class Bonks {
  private hits: Hit[] = [];
  private debris: Debris[] = [];

  /** Registra uma batida: o bloco quica na cabeça em vez de sumir. */
  hit(player: number, now: number, durationMs: number, block: { x: number; y: number; size: number }, head: Head, unit: number): void {
    const cx = head.x;
    const dx = Math.max(-0.4, Math.min(0.4, (block.x - cx) / unit));
    const away = Math.sign(block.x - cx) || (Math.random() < 0.5 ? -1 : 1);
    this.hits = this.hits.filter((h) => h.player !== player);
    this.hits.push({ player, at: now, until: now + durationMs + TAIL_MS, dx, side: away });
    this.debris.push({
      x: block.x,
      y: Math.min(block.y, head.y - head.r - block.size / 2),
      vx: (away * DEBRIS_SIDE * unit) / 1000,
      vy: (-DEBRIS_UP * unit) / 1000,
      rot: 0,
      vr: away * 0.012,
      size: block.size,
      unit,
      born: now,
    });
  }

  update(dt: number, now: number): void {
    for (const d of this.debris) {
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.vy += (DEBRIS_GRAVITY * d.unit * dt) / 1e6;
      d.rot += d.vr * dt;
    }
    this.debris = this.debris.filter((d) => now - d.born < DEBRIS_MS);
    this.hits = this.hits.filter((h) => now < h.until);
  }

  /** Blocos quicando (desenhar junto com os blocos). */
  renderDebris(ctx: CanvasRenderingContext2D, view: Viewport, now: number, px: number, sprite: (n: number) => HTMLCanvasElement): void {
    for (const d of this.debris) {
      const s = view.frameToScreen(d.x, d.y);
      const n = Math.max(6, Math.round((d.size * view.scale) / px));
      const size = n * px;
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, (DEBRIS_MS - (now - d.born)) / 300));
      ctx.translate(s.x, s.y);
      // Gira em passos de 15°: continua parecendo pixel art.
      ctx.rotate(Math.round(d.rot / (Math.PI / 12)) * (Math.PI / 12));
      ctx.drawImage(sprite(n), -size / 2, -size / 2, size, size);
      ctx.restore();
    }
  }

  /**
   * POW!, galo e tontura de cada jogador atingido. `headOf` dá a cabeça atual
   * (o galo e as estrelinhas acompanham a criança).
   */
  render(
    ctx: CanvasRenderingContext2D,
    view: Viewport,
    now: number,
    px: number,
    headOf: (player: number) => { head: Head; unit: number } | null,
  ): void {
    const snap = (v: number) => Math.round(v / px) * px;
    for (const h of this.hits) {
      const cur = headOf(h.player);
      if (!cur) continue;
      const { head, unit } = cur;
      const t = now - h.at;
      const k = view.scale;
      // Alto da cabeça e ponto da batida, em tela.
      const top = view.frameToScreen(head.x, head.y - head.r);
      const hitX = top.x + h.dx * unit * k;

      // Estrelinhas de trás (desenhadas antes do galo).
      const dizzy = t >= DIZZY_FROM_MS ? this.dizzyStars(now, h, top.x, top.y - 0.25 * unit * k, unit * k, px) : [];
      for (const st of dizzy.filter((s) => s.back)) this.drawStar(ctx, st, snap);

      // Galo: brota com "boing" e murcha no fim.
      if (t > 60) {
        const grow = easeOutBack(Math.min(1, (t - 60) / BUMP_POP_MS));
        const shrink = Math.min(1, Math.max(0, (h.until - now) / BUMP_OUT_MS));
        const r = BUMP_R * unit * k * grow * shrink;
        if (r > px) {
          const n = Math.max(4, Math.round((2 * r) / px));
          const size = n * px;
          const bx = top.x + h.side * 0.12 * unit * k;
          ctx.drawImage(bumpSprite(n), snap(bx - size / 2), snap(top.y - size * 0.75), size, size);
        }
      }

      for (const st of dizzy.filter((s) => !s.back)) this.drawStar(ctx, st, snap);

      // Linhas de impacto.
      if (t < LINES_MS) {
        const p = t / LINES_MS;
        ctx.fillStyle = palette.paper;
        ctx.globalAlpha = 1 - p;
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
          for (let j = 0; j < 3; j++) {
            const dist = (0.35 + p * 0.5 + j * 0.07) * unit * k;
            ctx.fillRect(snap(hitX + Math.cos(a) * dist), snap(top.y + Math.sin(a) * dist), px * 2, px * 2);
          }
        }
        ctx.globalAlpha = 1;
      }

      // POW!
      if (t < POW_MS) {
        const scale = t < 70 ? 0.5 + (t / 70) * 0.8 : t < 150 ? 1.3 - ((t - 70) / 80) * 0.3 : 1;
        const n = Math.max(8, Math.round((0.75 * unit * k * scale) / px));
        const size = n * px;
        ctx.globalAlpha = t > POW_MS - 100 ? (POW_MS - t) / 100 : 1;
        ctx.drawImage(powSprite(n), snap(hitX - size / 2), snap(top.y - size / 2), size, size);
        ctx.globalAlpha = 1;
      }
    }
  }

  private dizzyStars(now: number, h: Hit, cx: number, cy: number, unitPx: number, px: number) {
    const fade = Math.min(1, (h.until - now) / 250, (now - h.at - DIZZY_FROM_MS) / 150);
    const kStar = Math.max(1, Math.round((0.2 * unitPx) / px / 11));
    return Array.from({ length: DIZZY_STARS }, (_, i) => {
      const a = now / 170 + (i / DIZZY_STARS) * Math.PI * 2;
      const back = Math.sin(a) < 0;
      return {
        x: cx + Math.cos(a) * 0.55 * unitPx,
        y: cy + Math.sin(a) * 0.14 * unitPx,
        k: back ? Math.max(1, kStar - 1) : kStar,
        alpha: fade * (back ? 0.55 : 1),
        back,
        px,
      };
    });
  }

  private drawStar(
    ctx: CanvasRenderingContext2D,
    st: { x: number; y: number; k: number; alpha: number; px: number },
    snap: (v: number) => number,
  ): void {
    const sprite = starSprite(st.k, false);
    const size = sprite.width * st.px;
    ctx.globalAlpha = Math.max(0, st.alpha);
    ctx.drawImage(sprite, snap(st.x - size / 2), snap(st.y - size / 2), size, size);
    ctx.globalAlpha = 1;
  }
}
