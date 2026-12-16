import type { Viewport } from '../core/viewport';
import { LM } from '../pose/body';
import type { Player } from '../pose/tracking';
import { palette } from '../theme/palette';
import { drawIcon, type IconName } from './icons';

/** Texto de apoio (banners para o adulto): monoespaçada, mais legível. */
export const FONT = "ui-monospace, 'Cascadia Mono', 'DejaVu Sans Mono', monospace";
/** Títulos e números (placar, contagem, "+N"): pixel font self-hosted (PRD §7). Só tem peso normal. */
export const PIXEL_FONT = `'Press Start 2P', ${FONT}`;

function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > maxW) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/** Faixa de instrução no rodapé: ícone grande + texto de apoio para o adulto. */
export function drawBanner(ctx: CanvasRenderingContext2D, icon: IconName, text: string, accent: string = palette.sun): void {
  const W = ctx.canvas.width;
  const H = ctx.canvas.height;
  const size = Math.round(Math.min(H * 0.15, W * 0.12));
  const pad = Math.round(size * 0.2);
  const fontPx = Math.round(size * 0.26);
  const lineH = Math.round(fontPx * 1.3);

  ctx.save();
  ctx.font = `700 ${fontPx}px ${FONT}`;
  const lines = wrap(ctx, text, W * 0.55);
  const textW = Math.max(...lines.map((l) => ctx.measureText(l).width));
  const panelW = size + textW + pad * 3;
  const panelH = Math.max(size, lines.length * lineH) + pad * 2;
  const x = Math.round((W - panelW) / 2);
  const y = Math.round(H - panelH - H * 0.05);

  ctx.fillStyle = 'rgba(26, 18, 38, 0.88)';
  ctx.fillRect(x, y, panelW, panelH);
  ctx.fillStyle = accent;
  ctx.fillRect(x, y, Math.max(4, pad * 0.4), panelH);

  drawIcon(ctx, icon, x + pad + size / 2, y + panelH / 2, size, accent);

  ctx.fillStyle = palette.paper;
  ctx.textBaseline = 'middle';
  const textTop = y + panelH / 2 - ((lines.length - 1) * lineH) / 2;
  lines.forEach((l, i) => ctx.fillText(l, x + size + pad * 2, textTop + i * lineH));
  ctx.restore();
}

/** Etiqueta "P1"/"P2" na cor do jogador, acima da cabeça. */
export function drawPlayerTag(ctx: CanvasRenderingContext2D, view: Viewport, player: Player): void {
  const body = player.body;
  if (!body || !player.unit) return;
  const nose = body[LM.nose];
  const p = view.frameToScreen(nose.x, nose.y - player.unit * 1.1);
  const fontPx = Math.max(12, Math.round(player.unit * view.scale * 0.24));
  ctx.save();
  ctx.font = `${fontPx}px ${PIXEL_FONT}`;
  const w = ctx.measureText(player.label).width + fontPx * 0.8;
  const h = fontPx * 1.5;
  ctx.fillStyle = player.color;
  ctx.fillRect(p.x - w / 2, p.y - h / 2, w, h);
  ctx.beginPath();
  ctx.moveTo(p.x - h * 0.25, p.y + h / 2);
  ctx.lineTo(p.x + h * 0.25, p.y + h / 2);
  ctx.lineTo(p.x, p.y + h * 0.8);
  ctx.fill();
  ctx.fillStyle = palette.ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(player.label, p.x, p.y + fontPx * 0.05);
  ctx.restore();
}

/** Anel de progresso (0–1) em volta de um ponto da tela. */
export function drawProgressRing(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, progress: number, color: string): void {
  ctx.save();
  ctx.lineWidth = Math.max(4, r * 0.18);
  ctx.strokeStyle = 'rgba(26, 18, 38, 0.6)';
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, progress));
  ctx.stroke();
  ctx.restore();
}

/** Marca de "pronto" num círculo. */
export function drawCheck(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string): void {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = palette.ink;
  ctx.lineWidth = Math.max(3, r * 0.22);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(x - r * 0.45, y + r * 0.02);
  ctx.lineTo(x - r * 0.1, y + r * 0.38);
  ctx.lineTo(x + r * 0.5, y - r * 0.35);
  ctx.stroke();
  ctx.restore();
}
