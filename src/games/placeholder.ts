import type { Viewport } from '../core/viewport';
import { LM, type Body } from '../pose/body';
import { palette } from '../theme/palette';
import { FONT } from '../ui/hud';
import type { Game, GameEnv } from './Game';

interface Pop {
  x: number;
  y: number;
  born: number;
  color: string;
}

const armsUp = (b: Body | null): boolean => {
  if (!b) return false;
  const nose = b[LM.nose];
  const l = b[LM.leftWrist];
  const r = b[LM.rightWrist];
  return nose.v > 0.5 && l.v > 0.5 && r.v > 0.5 && l.y < nose.y && r.y < nose.y;
};

/**
 * Jogo provisório da F2, para o fluxo inteiro rodar antes dos minijogos de
 * verdade (F3 e F4): cada vez que o jogador levanta os dois braços, ganha 1 ponto.
 */
export class PlaceholderGame implements Game {
  readonly scores: number[];
  private wasUp: boolean[];
  private pops: Pop[] = [];

  constructor(
    private readonly env: GameEnv,
    private readonly title: string,
  ) {
    this.scores = env.players.map(() => 0);
    this.wasUp = env.players.map(() => true); // só conta depois de baixar os braços uma vez
  }

  update(_dt: number, now: number): void {
    this.env.players.forEach((p, i) => {
      const up = armsUp(p.body);
      if (up && !this.wasUp[i] && p.body) {
        this.scores[i]++;
        const nose = p.body[LM.nose];
        this.pops.push({ x: nose.x, y: nose.y - p.unit * 1.6, born: now, color: p.color });
      }
      this.wasUp[i] = up;
    });
    this.pops = this.pops.filter((p) => now - p.born < 900);
  }

  render(ctx: CanvasRenderingContext2D, view: Viewport, now: number): void {
    const H = ctx.canvas.height;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 ${Math.round(H * 0.035)}px ${FONT}`;
    ctx.fillStyle = 'rgba(26, 18, 38, 0.75)';
    const label = `${this.title} · em construção — levante os braços para pontuar`;
    const w = ctx.measureText(label).width + H * 0.04;
    ctx.fillRect(ctx.canvas.width / 2 - w / 2, H * 0.88, w, H * 0.07);
    ctx.fillStyle = palette.paper;
    ctx.fillText(label, ctx.canvas.width / 2, H * 0.915);

    for (const p of this.pops) {
      const age = (now - p.born) / 900;
      const s = view.frameToScreen(p.x, p.y);
      ctx.globalAlpha = 1 - age;
      ctx.font = `700 ${Math.round(H * 0.08)}px ${FONT}`;
      ctx.fillStyle = palette.ink;
      ctx.fillText('+1', s.x + H * 0.005, s.y - age * H * 0.1 + H * 0.005);
      ctx.fillStyle = p.color;
      ctx.fillText('+1', s.x, s.y - age * H * 0.1);
    }
    ctx.restore();
  }
}
