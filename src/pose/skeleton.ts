import type { Viewport } from '../core/viewport';
import { POSE_CONNECTIONS, type Pose } from './PoseDetector';

const MIN_VISIBILITY = 0.5;

/** Desenha o esqueleto de depuração de uma pose. */
export function drawSkeleton(ctx: CanvasRenderingContext2D, view: Viewport, pose: Pose, color: string): void {
  const pts = pose.map((lm) => view.toScreen(lm.x, lm.y));
  const visible = pose.map((lm) => (lm.visibility ?? 1) >= MIN_VISIBILITY);
  const unit = Math.max(4, view.w / 160);

  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = color;
  ctx.lineWidth = unit;
  ctx.beginPath();
  for (const { start, end } of POSE_CONNECTIONS) {
    if (!visible[start] || !visible[end]) continue;
    ctx.moveTo(pts[start].x, pts[start].y);
    ctx.lineTo(pts[end].x, pts[end].y);
  }
  ctx.stroke();

  // Pontos quadrados: combina com a estética pixel.
  const s = unit * 1.6;
  pts.forEach((p, i) => {
    if (!visible[i]) return;
    ctx.fillStyle = '#1a1226';
    ctx.fillRect(p.x - s / 2 - 2, p.y - s / 2 - 2, s + 4, s + 4);
    ctx.fillStyle = color;
    ctx.fillRect(p.x - s / 2, p.y - s / 2, s, s);
  });
  ctx.restore();
}
