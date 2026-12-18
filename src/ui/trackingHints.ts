import type { Sfx } from '../core/audio';
import type { Box } from '../pose/calibration';
import { LM, isVisible, shoulderWidth } from '../pose/body';
import type { Player } from '../pose/tracking';
import { palette } from '../theme/palette';
import { FONT } from './hud';
import { drawIcon, type IconName } from './icons';

/*
 * Dicas de captação durante a partida: quando o detector começa a ver mal a
 * criança (perto ou longe demais, na beira da imagem, cabeça cortada, sala
 * escura), aparece um aviso pequeno com ícone, na cor do jogador.
 */

/** Ombros ocupando mais que isso da imagem: perto demais (o mesmo limite da calibração). */
const TOO_CLOSE_FRAME = 0.45;
/** Em relação à largura dos ombros medida na calibração. */
const CLOSER_THAN = 1.45;
const FARTHER_THAN = 0.65;
/** Ombros menores que isso da imagem: longe demais em qualquer caso. */
const TOO_FAR_FRAME = 0.07;
/** Centro do corpo a menos disso (fração da largura visível) da borda: vá para o meio. */
const EDGE = 0.1;
/** Topo da cabeça (nariz − isso em SW) acima da área visível: cabeça cortada. */
const HEAD_ABOVE_NOSE = 0.6;
/** Luminância média (0–255) abaixo da qual a sala está escura demais (como na calibração). */
const DARK_LUMA = 45;
/** O problema precisa durar isso para virar aviso (sem piscar), e o aviso fica pelo menos isso. */
const STABLE_MS = 1500;
const MIN_SHOW_MS = 2000;

export type TrackingIssue = 'dark' | 'tooClose' | 'headCut' | 'tooFar' | 'edge';

const HINTS: Record<TrackingIssue, { icon: IconName; text: string }> = {
  dark: { icon: 'light', text: 'Está escuro. Acenda a luz!' },
  tooClose: { icon: 'stepBack', text: 'Dê um passo para trás.' },
  headCut: { icon: 'stepBack', text: 'Afaste-se um pouco: a cabeça saiu da tela.' },
  tooFar: { icon: 'stepForward', text: 'Chegue um pouco mais perto.' },
  edge: { icon: 'center', text: 'Vá mais para o meio.' },
};

/** O que está atrapalhando a captação deste jogador agora (o mais importante primeiro). */
export function trackingIssue(p: Player, now: number, frameW: number, vis: Box, twoPlayers: boolean): TrackingIssue | null {
  const body = p.isPresent(now) ? p.body : null;
  if (!body) return null;
  const sw = shoulderWidth(body);
  const calib = p.calibration?.shoulderWidth;
  if (sw !== null) {
    if (sw > TOO_CLOSE_FRAME * frameW || (calib && sw > CLOSER_THAN * calib)) return 'tooClose';
    if (sw < TOO_FAR_FRAME * frameW || (calib && sw < FARTHER_THAN * calib)) return 'tooFar';
  }
  const unit = sw ?? calib ?? frameW * 0.2;
  const nose = body[LM.nose];
  if (isVisible(nose) && nose.y - HEAD_ABOVE_NOSE * unit < vis.y) return 'headCut';
  const c = p.center;
  if (c) {
    const margin = EDGE * vis.w;
    // Em 2P, só a borda de fora: perto do meio é o lado do outro (o jogo já avisa).
    const nearLeft = c.x < vis.x + margin && (!twoPlayers || p.index === 0);
    const nearRight = c.x > vis.x + vis.w - margin && (!twoPlayers || p.index === 1);
    if (nearLeft || nearRight) return 'edge';
  }
  return null;
}

interface Slot {
  issue: TrackingIssue | null;
  since: number;
  shown: TrackingIssue | null;
  shownAt: number;
}

export class TrackingHints {
  private slots: Slot[] = [];
  private darkSince: number | null = null;

  constructor(private readonly sfx: Sfx) {}

  reset(): void {
    this.slots = [];
    this.darkSince = null;
  }

  update(now: number, players: Player[], frameW: number, vis: Box, luminance: number): void {
    if (luminance < DARK_LUMA) this.darkSince ??= now;
    else this.darkSince = null;
    const dark = this.darkSince !== null;
    players.forEach((p, i) => {
      const slot = (this.slots[i] ??= { issue: null, since: now, shown: null, shownAt: 0 });
      const issue = dark ? 'dark' : trackingIssue(p, now, frameW, vis, players.length === 2);
      if (issue !== slot.issue) {
        slot.issue = issue;
        slot.since = now;
      }
      // Muda o aviso só quando a situação se firmou; resolvido, ele ainda fica um tempo mínimo.
      if (now - slot.since < STABLE_MS || issue === slot.shown) return;
      if (issue === null && now - slot.shownAt < MIN_SHOW_MS) return;
      slot.shown = issue;
      slot.shownAt = now;
      if (issue) this.sfx.hint();
    });
  }

  /** Avisos pequenos, um por jogador, na metade dele da tela (abaixo do meio, longe do placar). */
  render(ctx: CanvasRenderingContext2D, players: Player[]): void {
    const W = ctx.canvas.width;
    const H = ctx.canvas.height;
    const n = players.length;
    // Sala escura vale para todos: um aviso só.
    const shownDark = this.slots.some((s) => s.shown === 'dark');
    players.forEach((p, i) => {
      const issue = shownDark ? (i === 0 ? 'dark' : null) : this.slots[i]?.shown;
      if (!issue) return;
      const hint = HINTS[issue];
      const cx = shownDark ? W / 2 : ((i + 0.5) / n) * W;
      const size = Math.round(H * 0.075);
      const pad = Math.round(size * 0.2);
      const fontPx = Math.round(size * 0.32);
      ctx.save();
      ctx.font = `700 ${fontPx}px ${FONT}`;
      const textW = Math.min(ctx.measureText(hint.text).width, (W / n) * 0.62);
      const w = size + pad * 3 + textW;
      const h = size + pad * 2;
      const x = Math.round(cx - w / 2);
      const y = Math.round(H * 0.6);
      const color = shownDark ? palette.sun : p.color;
      ctx.fillStyle = 'rgba(26, 18, 38, 0.86)';
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = color;
      ctx.fillRect(x, y, Math.max(4, pad * 0.4), h);
      drawIcon(ctx, hint.icon, x + pad + size / 2, y + h / 2, size, color);
      ctx.fillStyle = palette.paper;
      ctx.textBaseline = 'middle';
      ctx.fillText(hint.text, x + size + pad * 2, y + h / 2, textW);
      ctx.restore();
    });
  }
}
