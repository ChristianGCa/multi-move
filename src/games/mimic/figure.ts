import type { Vec } from '../../pose/body';
import { direction, type Arm, type ArmPose } from './poses';

/** Comprimento do braço e do antebraço, em larguras de ombro. */
const UPPER = 0.85;
const FORE = 0.8;

/** Caminho ombro → cotovelo → mão de um braço na pose. */
export function armPath(shoulder: Vec, arm: Arm, side: -1 | 1, unit: number): [Vec, Vec, Vec] {
  const u = direction(arm.upper, side);
  const f = direction(arm.fore, side);
  const elbow = { x: shoulder.x + u.x * UPPER * unit, y: shoulder.y + u.y * UPPER * unit };
  return [shoulder, elbow, { x: elbow.x + f.x * FORE * unit, y: elbow.y + f.y * FORE * unit }];
}

export function strokePath(ctx: CanvasRenderingContext2D, pts: readonly Vec[]): void {
  ctx.beginPath();
  pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.stroke();
}

/** Bonequinho fazendo a pose. (cx, cy) = meio dos ombros; `unit` = largura dos ombros. */
export function drawFigure(ctx: CanvasRenderingContext2D, cx: number, cy: number, unit: number, pose: ArmPose, body: string, arms: string): void {
  ctx.save();
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.fillStyle = ctx.strokeStyle = body;
  ctx.beginPath();
  ctx.arc(cx, cy - 0.72 * unit, 0.4 * unit, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 0.3 * unit;
  ctx.beginPath();
  ctx.moveTo(cx - 0.35 * unit, cy);
  ctx.lineTo(cx + 0.35 * unit, cy);
  ctx.lineTo(cx + 0.25 * unit, cy + 1.1 * unit);
  ctx.lineTo(cx - 0.25 * unit, cy + 1.1 * unit);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = arms;
  ctx.lineWidth = 0.28 * unit;
  strokePath(ctx, armPath({ x: cx - 0.48 * unit, y: cy }, pose.left, -1, unit));
  strokePath(ctx, armPath({ x: cx + 0.48 * unit, y: cy }, pose.right, 1, unit));
  ctx.restore();
}
