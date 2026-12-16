import { PixelLayer } from '../avatar/pixelLayer';
import { mapRig } from '../avatar/rig';
import { RigStabilizer } from '../avatar/stabilizer';
import { Scene } from '../avatar/scene';
import type { Avatar3DRenderer, AvatarEntry } from '../avatar3d/renderer';
import type { GameId } from '../games/Game';
import { toBody } from '../pose/body';
import { PoseDetector } from '../pose/PoseDetector';
import { drawSkeleton } from '../pose/skeleton';
import { PlayerTracker, type TrackStats } from '../pose/tracking';
import { saveSettings, type Settings } from '../settings';
import { palette, playerColors } from '../theme/palette';
import { GesturePointer } from '../ui/gesture';
import { iconElement } from '../ui/icons';
import { Sfx } from './audio';
import { CameraError, openCamera } from './camera';
import { Music } from './music';
import { LuminanceMeter } from './luminance';
import type { Screen, ScreenId } from './screen';
import { Viewport } from './viewport';
import { Voice } from './voice';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

/** Rastreio preso por esse tempo (duplicata ou pose rejeitada): reinicia a busca do detector. */
const DUPLICATE_RESET_MS = 500;
const MIN_RESET_INTERVAL_MS = 3000;
/**
 * Altura máxima (pixels) em que os personagens 3D são desenhados. Nítido o
 * bastante para ver as feições, sem pesar em telas 4K de notebooks fracos.
 */
const AVATAR_MAX_HEIGHT = 900;
/** Ao abrir uma tela, as mãos só escolhem depois disso: dá tempo de ver e pensar. */
const GESTURE_GRACE_MS = 1500;
/** Altura da miniatura usada pelo filtro retrô da câmera. */
const RETRO_CAMERA_H = 120;

/** A partida atual: guardada entre telas (escolha → contagem → partida → resultado). */
export interface Session {
  game: GameId | null;
  scores: number[];
}

/**
 * Junta tudo o que as telas compartilham: câmera, detector, jogadores, voz,
 * configurações e o fundo (câmera ou personagens). Também é a máquina de telas.
 */
export class App {
  readonly canvas = $<HTMLCanvasElement>('stage');
  readonly ctx = this.canvas.getContext('2d')!;
  /** Camada acima dos menus, para os cursores das mãos. */
  private readonly overlay = $<HTMLCanvasElement>('overlay');
  private readonly overlayCtx = this.overlay.getContext('2d')!;
  readonly video = document.createElement('video');
  readonly view = new Viewport();
  readonly voice = new Voice();
  readonly sfx = new Sfx();
  readonly music = new Music(this.sfx);
  readonly luminance = new LuminanceMeter();
  readonly pointer = new GesturePointer();
  readonly session: Session = { game: null, scores: [] };
  detector: PoseDetector | null = null;
  tracker: PlayerTracker | null = null;
  cameraReady = false;

  private screens = new Map<ScreenId, Screen>();
  private current: Screen | null = null;
  currentId: ScreenId | null = null;
  /** Tela de onde as configurações foram abertas (para o "Voltar"). */
  previousId: ScreenId = 'start';

  private readonly pixel = new PixelLayer();
  private readonly scene = new Scene();
  private avatars: Avatar3DRenderer | null | 'loading' | undefined;
  /** Um por jogador: segura o personagem firme quando a câmera capta mal. */
  private readonly stabilizers = [new RigStabilizer(), new RigStabilizer()];
  private readonly retroCanvas = document.createElement('canvas');
  private loadingModel = false;
  private lastVideoTime = -1;
  private lastFrame = 0;
  private lastStats: TrackStats = { poses: 0, duplicates: 0, unassigned: [] };
  private duplicateSince: number | null = null;
  private lastReset = -Infinity;
  private resets = 0;
  private readonly counter = { frames: 0, detections: 0, detectMs: 0, since: 0 };
  private readonly messageEl = $('message');
  private readonly hudEl = $('hud');
  private readonly crtEl = $('crt');
  private readonly muteBtn = $<HTMLButtonElement>('mute-btn');

  constructor(readonly settings: Settings) {
    this.video.className = 'source-video';
    document.body.append(this.video);
    this.applySettings();
    window.addEventListener('resize', () => this.resize());
    window.addEventListener('keydown', (e) => this.onKey(e));
    // O navegador só libera o áudio depois de um clique ou tecla.
    for (const ev of ['pointerdown', 'keydown'] as const) window.addEventListener(ev, () => this.sfx.unlock(), { capture: true });
    // Todo botão faz "blip" ao ser escolhido, por clique ou por gesto.
    document.addEventListener(
      'click',
      (e) => {
        if (e.target instanceof Element && e.target.closest('button') && e.target.closest('button') !== this.muteBtn) this.sfx.select();
      },
      { capture: true },
    );
    this.muteBtn.addEventListener('click', () => this.toggleMute());
    // Mão chegou num botão: som e o nome dele falado (para quem ainda não lê).
    this.pointer.onEnter = (el) => {
      this.sfx.hover();
      const say = el.dataset.say;
      if (say) this.voice.say(say, { key: `hover:${say}`, cooldownMs: 2500 });
    };
    this.pointer.onOneHand = () => this.voice.say('Coloque as duas mãos!', { key: 'two-hands', cooldownMs: 6000, interrupt: false });
    $('retry-btn').addEventListener('click', () => this.retry?.());
    this.resize();
  }

  register(id: ScreenId, screen: Screen): void {
    this.screens.set(id, screen);
    screen.el?.setAttribute('hidden', '');
  }

  /** Troca de tela. */
  go(id: ScreenId): void {
    const next = this.screens.get(id);
    if (!next) throw new Error(`tela desconhecida: ${id}`);
    this.current?.exit?.();
    this.current?.el?.setAttribute('hidden', '');
    if (id === 'settings' && this.currentId && this.currentId !== 'settings') this.previousId = this.currentId;
    this.pointer.reset();
    this.pointer.holdOff(performance.now() + GESTURE_GRACE_MS);
    this.current = next;
    this.currentId = id;
    next.el?.removeAttribute('hidden');
    if (next.music !== undefined) this.music.play(next.music);
    next.enter?.(performance.now());
    // Foco no primeiro botão: dá para jogar só com o teclado também.
    next.el?.querySelector<HTMLElement>('[autofocus], button')?.focus({ preventScroll: true });
  }

  start(first: ScreenId): void {
    this.go(first);
    this.lastFrame = performance.now();
    this.counter.since = this.lastFrame;
    requestAnimationFrame((t) => this.frame(t));
  }

  // ---------- Configurações ----------

  saveSettings(): void {
    saveSettings(this.settings);
    this.applySettings();
  }

  /** Aplica o que muda na hora (voz, espelho, moldura, suavização). */
  private applySettings(): void {
    const s = this.settings;
    this.voice.enabled = s.voice && !s.muted;
    this.voice.volume = s.volume / 100;
    this.sfx.volume = s.volume / 100;
    this.sfx.muted = s.muted;
    if (!this.voice.enabled) this.voice.cancel();
    this.muteBtn.replaceChildren(iconElement(s.muted ? 'mute' : 'sound', 32, '#1a1226'));
    this.muteBtn.setAttribute('aria-pressed', String(s.muted));
    this.muteBtn.setAttribute('aria-label', s.muted ? 'Ligar o som (M)' : 'Tirar o som (M)');
    this.muteBtn.title = this.muteBtn.getAttribute('aria-label')!;
    this.view.mirror = s.mirror;
    this.crtEl.hidden = !s.crtFrame;
    if (this.tracker) this.tracker.smoothing = s.smoothing;
  }

  /** Botão de mudo (ou tecla M): cala música, efeitos e voz. */
  toggleMute(): void {
    this.settings.muted = !this.settings.muted;
    this.saveSettings();
  }

  // ---------- Mensagens (carregando / erros) ----------

  private retry: (() => void) | null = null;

  showMessage(text: string, retry: (() => void) | null = null): void {
    $('message-text').textContent = text;
    $('retry-btn').hidden = !retry;
    this.retry = retry;
    this.messageEl.hidden = false;
  }

  hideMessage(): void {
    this.messageEl.hidden = true;
  }

  // ---------- Câmera, detector e jogadores ----------

  /** Abre a câmera e o detector (só na primeira vez, ao clicar em Jogar). */
  async ensureCamera(): Promise<boolean> {
    if (this.cameraReady) return true;
    try {
      this.showMessage('Abrindo a câmera…');
      try {
        await openCamera(this.video, this.settings.cameraId || undefined);
      } catch (err) {
        // A câmera escolhida sumiu (desconectada): tenta a padrão.
        if (!(err instanceof CameraError && err.kind === 'missing' && this.settings.cameraId)) throw err;
        this.settings.cameraId = '';
        this.saveSettings();
        await openCamera(this.video);
      }
      this.showMessage('Preparando o detector de movimentos…');
      await this.loadDetector(this.settings.players);
    } catch (err) {
      console.error(err);
      const text =
        err instanceof CameraError
          ? err.message
          : 'Não foi possível iniciar o detector de movimentos. Atualize o navegador e tente de novo.';
      this.showMessage(text, () => {
        this.hideMessage();
        void this.ensureCamera();
      });
      return false;
    }
    this.cameraReady = true;
    this.newTracker(this.settings.players);
    this.hideMessage();
    this.resize();
    return true;
  }

  /** Troca de câmera com o jogo aberto (configurações). */
  async switchCamera(): Promise<void> {
    if (!this.cameraReady) return;
    this.cameraReady = false;
    await this.ensureCamera();
  }

  private async loadDetector(numPoses: number): Promise<void> {
    this.loadingModel = true;
    this.detector?.close();
    this.detector = null;
    try {
      this.detector = await PoseDetector.create(this.settings.modelQuality, numPoses);
    } finally {
      this.loadingModel = false;
    }
  }

  /** Recarrega o detector se o modelo mudou nas configurações. */
  async reloadDetectorIfNeeded(): Promise<void> {
    if (!this.cameraReady || !this.detector || this.detector.quality === this.settings.modelQuality) return;
    this.showMessage('Trocando o modelo de detecção…');
    await this.loadDetector(this.detector.numPoses);
    this.hideMessage();
  }

  /** Define quantos jogadores vão jogar: recarrega o detector se preciso e cria jogadores novos (sem calibração). */
  async setPlayers(count: 1 | 2): Promise<void> {
    this.settings.players = count;
    this.saveSettings();
    if (this.detector?.numPoses !== count) {
      this.showMessage('Preparando…');
      await this.loadDetector(count);
      this.hideMessage();
    }
    this.newTracker(count);
  }

  private newTracker(count: 1 | 2): void {
    this.tracker = new PlayerTracker(playerColors, count, this.video.videoWidth, this.video.videoHeight);
    this.tracker.smoothing = this.settings.smoothing;
  }

  get players() {
    return this.tracker?.players ?? [];
  }

  get frameSize(): { w: number; h: number } {
    return { w: this.video.videoWidth, h: this.video.videoHeight };
  }

  /**
   * O detector às vezes "gruda" na pessoa errada e não volta sozinho:
   * - em 2P, a segunda pose escorrega para a primeira pessoa (pose duplicada);
   * - com alguém passando, ele segue essa pessoa e o jogador fica sem pose
   *   (a pose existe, mas o limite de movimento do tracker rejeita).
   * Quando isso persiste, recomeça a busca para reencontrar os jogadores.
   */
  private unstickDetector(now: number): void {
    const stuck =
      this.lastStats.duplicates > 0 ||
      (this.lastStats.unassigned.length > 0 && this.players.some((p) => !p.isPresent(now)));
    if (!stuck) {
      this.duplicateSince = null;
      return;
    }
    this.duplicateSince ??= now;
    if (now - this.duplicateSince < DUPLICATE_RESET_MS || now - this.lastReset < MIN_RESET_INTERVAL_MS) return;
    this.lastReset = now;
    this.duplicateSince = null;
    this.resets++;
    console.info('[pose] detector preso na pessoa errada: reiniciando a busca');
    this.detector?.resetTracking().catch((err) => console.error('[pose] falha ao reiniciar o detector', err));
  }

  // ---------- Desenho ----------

  private resize(): void {
    const dpr = window.devicePixelRatio || 1;
    this.canvas.width = Math.round(window.innerWidth * dpr);
    this.canvas.height = Math.round(window.innerHeight * dpr);
    this.overlay.width = this.canvas.width;
    this.overlay.height = this.canvas.height;
    if (this.video.videoWidth) this.view.fit(this.canvas.width, this.canvas.height, this.video.videoWidth, this.video.videoHeight);
    this.pixel.resize(this.canvas.width, this.canvas.height);
    if (this.avatars && this.avatars !== 'loading') this.avatars.setSize(...this.avatarSize());
  }

  /** Escala tela → canvas dos personagens 3D, e o tamanho dele. */
  private get avatarRatio(): number {
    return Math.min(1, AVATAR_MAX_HEIGHT / Math.max(1, this.canvas.height));
  }

  private avatarSize(): [number, number] {
    const r = this.avatarRatio;
    return [Math.max(1, Math.round(this.canvas.width * r)), Math.max(1, Math.round(this.canvas.height * r))];
  }

  /** Personagens 3D: o Three.js só é baixado na primeira vez que o modo personagens é usado. */
  private getAvatars(): Avatar3DRenderer | null | 'loading' {
    if (this.avatars === undefined) {
      this.avatars = 'loading';
      import('../avatar3d/renderer')
        .then(({ Avatar3DRenderer }) => {
          const r = new Avatar3DRenderer();
          r.setSize(...this.avatarSize());
          this.avatars = r;
        })
        .catch((err) => {
          console.error('[avatar] não foi possível iniciar os personagens 3D (WebGL?)', err);
          this.avatars = null;
        });
    }
    return this.avatars;
  }

  private drawScene(now: number): void {
    this.scene.render(this.pixel.ctx, now);
    this.pixel.present(this.ctx);
  }

  private drawCamera(): void {
    if (!this.settings.retroCameraFilter) return this.view.drawVideo(this.ctx, this.video);
    // Filtro retrô: vídeo em baixa resolução ampliado sem suavização (pixelado).
    const c = this.retroCanvas;
    const h = RETRO_CAMERA_H;
    const w = Math.round((h * this.video.videoWidth) / this.video.videoHeight);
    if (c.width !== w || c.height !== h) {
      c.width = w;
      c.height = h;
    }
    const rctx = c.getContext('2d')!;
    rctx.save();
    if (this.view.mirror) {
      rctx.translate(w, 0);
      rctx.scale(-1, 1);
    }
    rctx.drawImage(this.video, 0, 0, w, h);
    rctx.restore();
    this.ctx.save();
    this.ctx.imageSmoothingEnabled = false;
    this.ctx.drawImage(c, this.view.x, this.view.y, this.view.w, this.view.h);
    this.ctx.restore();
  }

  /** Modo personagens: cenário + um personagem 3D por jogador, tudo na camada pixelada. */
  private drawAvatars(now: number): void {
    const renderer = this.getAvatars();
    if (!renderer) {
      // Sem WebGL: volta para a câmera em vez de mostrar uma tela vazia.
      this.settings.view = 'camera';
      return this.drawCamera();
    }
    // Cenário pixelado (retrô); os personagens por cima, em resolução normal, para as feições ficarem legíveis.
    if (this.settings.showBackground) this.drawScene(now);
    if (renderer !== 'loading' && this.settings.showCharacters) {
      const entries: AvatarEntry[] = [];
      const r = this.avatarRatio;
      const toAvatar = (v: { x: number; y: number }) => {
        const s = this.view.frameToScreen(v.x, v.y);
        return { x: s.x * r, y: s.y * r };
      };
      for (const p of this.players) {
        if (!p.body) continue;
        // Escala e cabeça estáveis: o boneco só muda de tamanho quando a criança chega perto ou se afasta.
        const rig = this.stabilizers[p.index].update(p.body, p.bodyScale || this.video.videoWidth * 0.12, now, p.head?.r);
        if (!rig) continue;
        entries.push({
          slot: p.index,
          rig: mapRig(rig, toAvatar, this.view.scale * r),
          character: this.settings.characters[p.index],
          color: parseInt(p.color.slice(1), 16),
        });
      }
      const ctx = this.ctx;
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(renderer.render(entries, now), 0, 0, this.canvas.width, this.canvas.height);
      ctx.restore();
    }
  }

  private frame(now: number): void {
    const dt = Math.min(100, now - this.lastFrame);
    this.lastFrame = now;
    const video = this.video;

    // Só detecta quando a câmera entregou um frame novo.
    if (this.cameraReady && this.detector && this.tracker && !this.loadingModel && video.currentTime !== this.lastVideoTime) {
      this.lastVideoTime = video.currentTime;
      const t0 = performance.now();
      const raw = this.detector.detect(video, now);
      this.counter.detectMs += performance.now() - t0;
      const bodies = raw.map((lm) => toBody(lm, video.videoWidth, video.videoHeight, this.view.mirror));
      this.lastStats = this.tracker.update(bodies, now);
      this.counter.detections++;
      this.unstickDetector(now);
    }
    if (this.cameraReady) this.luminance.sample(video, now);

    const ctx = this.ctx;
    ctx.fillStyle = palette.ink;
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    const screen = this.current;
    if (screen?.needsCamera && this.cameraReady) {
      if (this.settings.view === 'avatar') this.drawAvatars(now);
      else if (this.settings.showBackground) this.drawCamera();
      if (this.settings.debugSkeleton) {
        // Em cinza: poses que o detector achou mas não ficaram com nenhum jogador.
        for (const b of this.lastStats.unassigned) drawSkeleton(ctx, this.view, b, palette.stone);
        for (const p of this.players) if (p.body) drawSkeleton(ctx, this.view, p.body, p.color);
      }
    } else {
      this.drawScene(now);
    }

    screen?.update?.(dt, now);
    screen?.render?.(ctx, now);
    this.overlayCtx.clearRect(0, 0, this.overlay.width, this.overlay.height);
    if (screen?.gestures && screen.el && this.cameraReady) {
      this.pointer.update(dt, now, this.players, this.view, screen.el);
      this.pointer.render(this.overlayCtx);
    }

    this.updateHud(now);
    requestAnimationFrame((t) => this.frame(t));
  }

  /** Painel de depuração (com o esqueleto ligado nas configurações). */
  private updateHud(now: number): void {
    const c = this.counter;
    c.frames++;
    this.hudEl.hidden = !(this.settings.debugPanel && this.cameraReady);
    if (now - c.since < 1000) return;
    const secs = (now - c.since) / 1000;
    if (!this.hudEl.hidden) {
      const set = (id: string, text: string) => ($(id).textContent = text);
      set('hud-res', `${this.video.videoWidth}×${this.video.videoHeight}`);
      set('hud-fps', String(Math.round(c.frames / secs)));
      set('hud-det', String(Math.round(c.detections / secs)));
      set('hud-ms', c.detections ? (c.detectMs / c.detections).toFixed(0) : '–');
      set('hud-light', String(Math.round(this.luminance.value)));
      set(
        'hud-players',
        this.players
          .map((p) => `${p.label} ${p.isPresent(now) ? '●' : `○ ${p.status}`}${p.calibration ? ` SW ${Math.round(p.calibration.shoulderWidth)}` : ''}`)
          .join(' · ') || '–',
      );
      set('hud-poses', `${this.lastStats.poses} · duplicadas ${this.lastStats.duplicates} · reinícios ${this.resets}`);
      set('hud-model', this.detector ? `${this.detector.quality === 'lite' ? 'leve' : 'completo'} · ${this.detector.delegate}` : '–');
    }
    c.frames = 0;
    c.detections = 0;
    c.detectMs = 0;
    c.since = now;
  }

  private onKey(e: KeyboardEvent): void {
    if (e.repeat) return;
    // Dentro de campos de formulário, as teclas são do formulário.
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) {
      if (e.key !== 'Escape') return;
    }
    if (e.key.toLowerCase() === 'm' && !(e.target instanceof HTMLInputElement)) {
      e.preventDefault();
      this.toggleMute();
      return;
    }
    if (this.current?.onKey?.(e)) {
      e.preventDefault();
      return;
    }
    if (e.key === 'Escape' && this.current?.back) {
      e.preventDefault();
      this.current.back();
    }
  }
}
