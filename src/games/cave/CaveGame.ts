import { Viewport } from '../../core/viewport';
import { palette } from '../../theme/palette';
import { drawBanner } from '../../ui/hud';
import { drawIcon, type IconName } from '../../ui/icons';
import { BodyControl, LANE_ENTER, type Side } from '../common/bodyControl';
import { Effects } from '../common/effects';
import { playerUnit } from '../common/hands';
import type { Game, GameEnv } from '../Game';
import { Cart, LEVELS, type CartEvent, type CueKind } from './course';
import type { World } from './world';

const STAR_POINTS = 1;
const BIG_STAR_POINTS = 5;
const CRYSTAL_POINTS = 2;
const CLEARED_POINTS = 1;
const CRASH_PENALTY = 2;
/** Estrelas seguidas em menos que isso sobem o tom do som. */
const COMBO_MS = 900;
/** Teclado: quanto tempo agachar ou levantar os braços com um toque. */
const KEY_HOLD_S = 0.8;

/** Teclas de cada jogador: [esquerda, direita, pular, agachar, braços]. */
const KEYS = [
  ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Enter'],
  ['a', 'd', 'w', 's', 'e'],
];

const CUE_ICON: Record<CueKind, IconName> = { duck: 'duck', jump: 'jump', armsUp: 'armsUp', sides: 'lean' };

let worldJob: Promise<World> | null = null;

/** Baixa o Three.js e monta a caverna com antecedência (durante a contagem). */
export function preloadCave(): Promise<World> {
  worldJob ??= import('./world')
    .then((m) => m.loadWorld())
    .catch((err) => {
      worldJob = null;
      throw err;
    });
  return worldJob;
}

interface Rider {
  cart: Cart;
  control: BodyControl;
  combo: number;
  lastStar: number;
}

/**
 * Caverna (docs/games/cave.md): um carrinho de mina desce os trilhos. A criança
 * se inclina para escolher o túnel, agacha, pula e levanta os braços para pegar
 * cristais. O teclado também controla, para testar sem se mexer.
 */
export class CaveGame implements Game {
  readonly scores: number[];
  private readonly riders: Rider[];
  private readonly fx = new Effects();
  /** Os números subindo já vêm em pixels da tela: sem conversão. */
  private readonly screen = new Viewport();
  private readonly duration: number;
  private readonly pip = document.createElement('canvas');
  private elapsed = 0;
  private drawnAt = 0;
  private world: World | null = null;
  private failed = false;
  private size = { w: 1, h: 1 };

  constructor(private readonly env: GameEnv) {
    const level = LEVELS[env.settings.difficulty];
    // A mesma caverna para os dois.
    const seed = Math.floor(Math.random() * 2 ** 31);
    this.duration = env.settings.roundSeconds * 1000;
    this.scores = env.players.map(() => 0);
    this.riders = env.players.map((p) => ({
      cart: new Cart(level, seed),
      control: new BodyControl(p, env.settings.mirror, env.frame.w),
      combo: 0,
      lastStar: -Infinity,
    }));
    preloadCave()
      .then((w) => {
        w.reset();
        this.world = w;
      })
      .catch((err) => {
        console.error('[caverna] não foi possível abrir o 3D', err);
        this.failed = true;
      });
  }

  onKey(e: KeyboardEvent): boolean {
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    // Sozinho, as duas teclas servem.
    const who = KEYS.findIndex((k) => k.includes(key));
    if (who < 0) return false;
    const cart = this.riders[Math.min(who, this.riders.length - 1)].cart;
    const k = KEYS[who].indexOf(key);
    if (k === 2) cart.jump();
    else if (k === 3) cart.holdDuck(KEY_HOLD_S);
    else if (k === 4) cart.holdArms(KEY_HOLD_S);
    else cart.setLane(Math.max(-1, Math.min(1, cart.lane + (k ? 1 : -1))) as Side);
    return true;
  }

  update(dt: number, now: number): void {
    // O 3D ainda está carregando: espera na largada.
    if (!this.world) return;
    this.elapsed += dt;
    const progress = Math.min(1, this.elapsed / this.duration);
    this.riders.forEach((r, i) => {
      const move = r.control.update(now);
      if (move.lane !== null) r.cart.setLane(move.lane);
      if (move.jump) r.cart.jump();
      r.cart.body(move.duck, move.armsUp);
      r.cart.update(dt / 1000, progress);
      for (const e of r.cart.events) this.handle(e, r, i, now);
      r.cart.events.length = 0;
    });
    this.fx.update(dt, now);
  }

  private handle(e: CartEvent, r: Rider, i: number, now: number): void {
    const { sfx } = this.env;
    const world = this.world!;
    const score = (pts: number, color: string, big: boolean) => {
      this.scores[i] = Math.max(0, this.scores[i] + pts);
      const n = this.riders.length;
      const v = world.toView(i, r.cart.x, r.cart.y + 3);
      this.fx.text(((i + v.x) / n) * this.size.w, Math.max(0.3, v.y) * this.size.h, pts > 0 ? `+${pts}` : `${pts}`, color, now, big);
    };
    switch (e.type) {
      case 'star':
        if (e.big) {
          score(BIG_STAR_POINTS, palette.sun, true);
          sfx.gold();
        } else {
          // Muitas em seguida: o número em cada uma só atrapalharia. O som sobe de tom.
          this.scores[i] += STAR_POINTS;
          r.combo = this.elapsed - r.lastStar < COMBO_MS ? r.combo + 1 : 0;
          sfx.coin(r.combo);
        }
        r.lastStar = this.elapsed;
        world.burst(i, r.cart, e.x, e.y, 0xffd23f, e.big ? 26 : 8, e.big ? 4 : 2.2);
        break;
      case 'crystal':
        score(CRYSTAL_POINTS, palette.pink, false);
        sfx.crystal();
        world.burst(i, r.cart, e.x, e.y, 0xb46cff, 16, 2.6);
        break;
      case 'cleared':
        score(CLEARED_POINTS, palette.leaf, false);
        sfx.bonus();
        break;
      case 'crash':
        score(-CRASH_PENALTY, palette.ember, true);
        sfx.bonk();
        sfx.dizzy();
        world.burst(i, r.cart, e.x, 1.6, 0xff8a1f, 24, 3.6);
        break;
      case 'fork':
        if (e.rich) sfx.bonus();
        break;
      case 'jump':
        sfx.jump();
        break;
      case 'land':
        sfx.land();
        world.burst(i, r.cart, e.x, 0.2, 0xfff1d6, 8, 1.4);
        break;
      case 'duck':
        sfx.duck();
        break;
      case 'swish':
        sfx.swish();
        break;
    }
  }

  // ---------- Desenho ----------

  render(ctx: CanvasRenderingContext2D, view: Viewport, now: number): void {
    const W = ctx.canvas.width;
    const H = ctx.canvas.height;
    this.size = { w: W, h: H };
    this.screen.fit(W, H, W, H);

    if (!this.world) {
      ctx.fillStyle = palette.ink;
      ctx.fillRect(0, 0, W, H);
      if (this.failed) drawBanner(ctx, 'computer', 'O 3D não abriu. Aperte Esc e escolha outro jogo.', palette.ember);
      else drawIcon(ctx, 'cave', W / 2, H / 2, H * 0.3, palette.sun);
      return;
    }

    // O fundo já desenhado (câmera ou personagens) vira uma telinha no canto.
    const pip = this.env.keyboard ? null : this.grabBackground(ctx);

    const { settings, players } = this.env;
    const views = this.riders.map((r, i) => ({
      cart: r.cart,
      character: settings.characters[i],
      color: parseInt(players[i].color.slice(1), 16),
    }));
    this.world.resize(W, H);
    // Na pausa o relógio da corrida não anda, e a câmera também para.
    const dt = Math.min(0.1, (this.elapsed - this.drawnAt) / 1000);
    this.drawnAt = this.elapsed;
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.world.render(views, dt), 0, 0, W, H);
    ctx.restore();

    const n = this.riders.length;
    if (n === 2) {
      ctx.fillStyle = palette.ink;
      ctx.fillRect(W / 2 - H * 0.005, 0, H * 0.01, H);
    }
    this.riders.forEach((r, i) => this.drawCue(ctx, r.cart.cue(), ((i + 0.5) / n) * W, now));
    this.fx.render(ctx, this.screen, now, H / 180);
    if (pip) this.drawPip(ctx, view, pip, now);
    else this.drawKeys(ctx);
  }

  /** Aviso do próximo desafio: ícone grande piscando no alto da tela do jogador. */
  private drawCue(ctx: CanvasRenderingContext2D, cue: CueKind | null, x: number, now: number): void {
    if (!cue || Math.floor(now / 180) % 3 === 2) return;
    const H = ctx.canvas.height;
    const s = H * 0.16;
    const y = H * 0.14;
    ctx.save();
    ctx.fillStyle = 'rgba(26, 18, 38, 0.75)';
    ctx.beginPath();
    ctx.arc(x, y, s * 0.68, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    drawIcon(ctx, CUE_ICON[cue], x, y, s, cue === 'duck' ? palette.sun : cue === 'armsUp' ? palette.pink : palette.leaf);
  }

  private grabBackground(ctx: CanvasRenderingContext2D): HTMLCanvasElement {
    const h = Math.round(ctx.canvas.height * 0.24);
    const w = Math.round((h * ctx.canvas.width) / ctx.canvas.height);
    if (this.pip.width !== w || this.pip.height !== h) {
      this.pip.width = w;
      this.pip.height = h;
    }
    this.pip.getContext('2d')!.drawImage(ctx.canvas, 0, 0, w, h);
    return this.pip;
  }

  /**
   * Telinha da câmera com as três zonas de cada jogador, como na Aventura: a
   * criança vê para que lado está inclinada (vale nas bifurcações).
   */
  private drawPip(ctx: CanvasRenderingContext2D, view: Viewport, pip: HTMLCanvasElement, now: number): void {
    const W = ctx.canvas.width;
    const H = ctx.canvas.height;
    const { w, h } = { w: pip.width, h: pip.height };
    const k = w / W;
    const x0 = this.riders.length === 2 ? Math.round((W - w) / 2) : Math.round(H * 0.03);
    const y0 = Math.round(H * 0.97 - h);
    const line = Math.max(2, Math.round(H * 0.005));
    ctx.save();
    ctx.fillStyle = palette.ink;
    ctx.fillRect(x0 - line, y0 - line, w + line * 2, h + line * 2);
    ctx.drawImage(pip, x0, y0);
    ctx.beginPath();
    ctx.rect(x0, y0, w, h);
    ctx.clip();

    this.env.players.forEach((p, i) => {
      const r = this.riders[i];
      const unit = playerUnit(p, this.env.frame.w);
      const home = p.calibration?.homeX ?? this.env.frame.w / 2;
      const dir = this.env.settings.mirror ? 1 : -1;
      const sx = (offset: number) => x0 + view.frameToScreen(home + offset * dir * unit, 0).x * k;
      const lo = this.riders.length === 2 ? x0 + (w / 2) * i : x0;
      const hi = this.riders.length === 2 ? lo + w / 2 : x0 + w;
      const [a, b] = [sx(-LANE_ENTER), sx(LANE_ENTER)].sort((m, n) => m - n);
      const edges = [lo, a, b, hi];
      const zone = r.cart.lane * dir + 1;
      ctx.globalAlpha = 0.38;
      ctx.fillStyle = p.color;
      ctx.fillRect(edges[zone], y0, edges[zone + 1] - edges[zone], h);
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = palette.paper;
      for (const x of [a, b]) for (let y = y0; y < y0 + h; y += line * 5) ctx.fillRect(x - line / 2, y, line, line * 3);
      // Onde a criança está.
      const at = p.isPresent(now) ? Math.max(lo + line * 3, Math.min(hi - line * 3, sx(r.control.offset))) : null;
      if (at !== null) {
        ctx.globalAlpha = 1;
        ctx.fillStyle = palette.ink;
        ctx.fillRect(at - line * 3, y0 + h - line * 7, line * 6, line * 6);
        ctx.fillStyle = p.color;
        ctx.fillRect(at - line * 2, y0 + h - line * 6, line * 4, line * 4);
      }
      // O que o corpo está fazendo agora: agachado ou de braços para cima.
      const state: IconName | null = r.cart.ducking ? 'duck' : r.cart.armsUp ? 'armsUp' : null;
      if (state) drawIcon(ctx, state, (lo + hi) / 2, y0 + h * 0.4, h * 0.6, palette.leaf);
    });
    ctx.restore();
  }

  /** Modo teclado: as teclas no canto, acesas conforme o carrinho se mexe. */
  private drawKeys(ctx: CanvasRenderingContext2D): void {
    const H = ctx.canvas.height;
    const s = H * 0.07;
    const gap = s * 0.14;
    const x = H * 0.04;
    const y = H * 0.96 - s;
    const c = this.riders[0].cart;
    const key = (kx: number, ky: number, turn: number, on: boolean) => {
      ctx.save();
      ctx.fillStyle = on ? palette.sun : 'rgba(26, 18, 38, 0.8)';
      ctx.fillRect(kx, ky, s, s);
      ctx.translate(kx + s / 2, ky + s / 2);
      ctx.rotate(turn);
      ctx.fillStyle = on ? palette.ink : palette.paper;
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.26);
      ctx.lineTo(s * 0.26, s * 0.18);
      ctx.lineTo(-s * 0.26, s * 0.18);
      ctx.fill();
      ctx.restore();
    };
    key(x, y, -Math.PI / 2, c.lane < 0);
    key(x + s + gap, y - s - gap, 0, c.airborne);
    key(x + s + gap, y, Math.PI, c.ducking);
    key(x + (s + gap) * 2, y, Math.PI / 2, c.lane > 0);
    // Enter: braços para cima.
    const ex = x + (s + gap) * 3 + gap * 2;
    ctx.fillStyle = c.armsUp ? palette.sun : 'rgba(26, 18, 38, 0.8)';
    ctx.fillRect(ex, y - s - gap, s * 1.3, s * 2 + gap);
    drawIcon(ctx, 'armsUp', ex + s * 0.65, y - gap / 2, s * 1.1, c.armsUp ? palette.ink : palette.paper);
  }
}
