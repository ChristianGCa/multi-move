import { PixelLayer } from '../avatar/pixelLayer';
import { mapRig } from '../avatar/rig';
import { RigStabilizer } from '../avatar/stabilizer';
import { Scene } from '../avatar/scene';
import type { Avatar3DRenderer, AvatarEntry } from '../avatar3d/renderer';
import type { GameId } from '../games/Game';
import { toBody } from '../pose/body';
import { PoseDetector, type Pose } from '../pose/PoseDetector';
import { drawSkeleton } from '../pose/skeleton';
import { PlayerTracker, type TrackStats } from '../pose/tracking';
import { saveSettings, type Settings } from '../settings';
import { palette, playerColors } from '../theme/palette';
import { GesturePointer } from '../ui/gesture';
import { iconElement, type IconName } from '../ui/icons';
import { Sfx } from './audio';
import { CameraError, closeCamera, openCamera } from './camera';
import { Music } from './music';
import { LuminanceMeter } from './luminance';
import { CAMERA_LOST, checkBrowser, describeProblem, DETECTOR_STOPPED, ProblemError, type Problem } from './problems';
import type { Screen, ScreenId } from './screen';
import { Viewport } from './viewport';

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
/** Tantos quadros seguidos com erro: o detector quebrou (o navegador perdeu o WebGL, por exemplo). */
const MAX_DETECT_FAILURES = 15;
/** Aba escondida por esse tempo: desliga a câmera. (Uma olhada rápida em outra janela não desliga.) */
const HIDDEN_CAMERA_OFF_MS = 10000;
/** Altura da miniatura usada pelo filtro retrô da câmera. */
const RETRO_CAMERA_H = 120;

/** A partida atual: guardada entre telas (escolha → contagem → partida → resultado). */
export interface Session {
  game: GameId | null;
  scores: number[];
}

/**
 * Junta tudo o que as telas compartilham: câmera, detector, jogadores, som,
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
  readonly sfx = new Sfx();
  readonly music = new Music(this.sfx);
  readonly luminance = new LuminanceMeter();
  readonly pointer = new GesturePointer();
  readonly session: Session = { game: null, scores: [] };
  detector: PoseDetector | null = null;
  tracker: PlayerTracker | null = null;
  cameraReady = false;
  /** Teste pelo teclado: joga sem câmera, com as setas. */
  keyboardTest = false;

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
    this.pointer.onEnter = () => this.sfx.hover();
    this.pointer.onOneHand = () => this.sfx.hint();
    $('retry-btn').addEventListener('click', () => this.answerProblem(true));
    $('home-btn').addEventListener('click', () => this.answerProblem(false));
    document.addEventListener('visibilitychange', () => this.onVisibility());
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

  /** Aplica o que muda na hora (som, espelho, moldura, suavização). */
  private applySettings(): void {
    const s = this.settings;
    this.sfx.volume = s.volume / 100;
    this.sfx.muted = s.muted;
    this.muteBtn.replaceChildren(iconElement(s.muted ? 'mute' : 'sound', 32, '#1a1226'));
    this.muteBtn.setAttribute('aria-pressed', String(s.muted));
    this.muteBtn.setAttribute('aria-label', s.muted ? 'Ligar o som (M)' : 'Tirar o som (M)');
    this.muteBtn.title = this.muteBtn.getAttribute('aria-label')!;
    this.view.mirror = s.mirror;
    this.crtEl.hidden = !s.crtFrame;
    if (this.tracker) this.tracker.smoothing = s.smoothing;
  }

  /** Botão de mudo (ou tecla M): cala música e efeitos. */
  toggleMute(): void {
    this.settings.muted = !this.settings.muted;
    this.saveSettings();
  }

  // ---------- Mensagens (carregando / erros) ----------

  private messageId = 0;
  /** O que tinha o foco antes da mensagem, para devolver depois. */
  private focusBefore: Element | null = null;
  /** Erro na tela, à espera de "Tentar de novo" (true) ou "Início" (false). */
  private problem: { answer: Promise<boolean>; resolve: (retry: boolean) => void } | null = null;

  /** Com uma mensagem na tela, o jogo, os gestos e as teclas da tela de baixo ficam parados. */
  private get blocked(): boolean {
    return !this.messageEl.hidden;
  }

  private openMessage(icon: IconName, title: string, text: string): number {
    if (!this.blocked) this.focusBefore = document.activeElement;
    $('message-icon').replaceChildren(iconElement(icon, 120));
    $('message-title').textContent = title;
    $('message-title').hidden = !title;
    $('message-text').textContent = text;
    this.messageEl.hidden = false;
    this.pointer.reset();
    return ++this.messageId;
  }

  /** Aviso de espera. Retorna o número da mensagem, para fechar só ela. */
  private showWaiting(text: string, icon: IconName = 'camera'): number {
    if (this.problem) return 0;
    const id = this.openMessage(icon, '', text);
    $('message-actions').hidden = true;
    (document.activeElement as HTMLElement | null)?.blur?.();
    return id;
  }

  private hideMessage(id = this.messageId): void {
    if (id !== this.messageId) return;
    this.messageEl.hidden = true;
    if (this.focusBefore instanceof HTMLElement) this.focusBefore.focus({ preventScroll: true });
    this.focusBefore = null;
  }

  /** Explica um erro com ícone, texto e som. Resolve true em "Tentar de novo" e false em "Início". */
  private showProblem(problem: Problem): Promise<boolean> {
    // Dois erros ao mesmo tempo: a mesma resposta vale para os dois.
    if (this.problem) return this.problem.answer;
    this.openMessage(problem.icon, problem.title, problem.text);
    $('message-actions').hidden = false;
    $('retry-btn').focus({ preventScroll: true });
    this.sfx.problem();
    let resolve!: (retry: boolean) => void;
    const answer = new Promise<boolean>((r) => (resolve = r));
    this.problem = { answer, resolve };
    return answer;
  }

  private answerProblem(retry: boolean): void {
    const p = this.problem;
    if (!p) return;
    this.problem = null;
    this.hideMessage();
    p.resolve(retry);
  }

  /** Desiste depois de um erro: desliga tudo e volta ao início, onde "Jogar" recomeça do zero. */
  private goHome(): void {
    this.stopCamera();
    this.detector?.close();
    this.detector = null;
    if (this.currentId !== 'start') this.go('start');
  }

  // ---------- Câmera, detector e jogadores ----------

  /** Desliga a câmera (a luzinha apaga). O detector continua carregado: reabrir é rápido. */
  stopCamera(): void {
    this.cameraReady = false;
    this.suspended = false;
    closeCamera(this.video);
  }

  /** Câmera desligada porque a aba ficou escondida; religa quando ela voltar. */
  private suspended = false;
  private hiddenTimer: number | undefined;

  /** Aba escondida ou janela minimizada por um tempo: ninguém está jogando, então a câmera desliga. */
  private onVisibility(): void {
    window.clearTimeout(this.hiddenTimer);
    if (document.hidden) {
      this.hiddenTimer = window.setTimeout(() => {
        // Abrindo a câmera ou com um erro na tela: confere de novo depois.
        if (this.opening || this.blocked) return this.onVisibility();
        if (!this.cameraReady) return;
        this.stopCamera();
        this.suspended = true;
      }, HIDDEN_CAMERA_OFF_MS);
    } else if (this.suspended) {
      this.suspended = false;
      void this.reopenCamera();
    }
  }

  private opening: Promise<boolean> | null = null;
  /** Câmera para a qual os jogadores atuais foram calibrados. */
  private trackerCamera = '';

  /**
   * Abre a câmera e o detector (só na primeira vez, ao clicar em Jogar).
   * Se algo falha, explica e tenta de novo até dar certo (true) ou até o
   * adulto voltar ao início (false).
   */
  ensureCamera(): Promise<boolean> {
    if (this.cameraReady) return Promise.resolve(true);
    this.opening ??= this.openCameraAndDetector().finally(() => (this.opening = null));
    return this.opening;
  }

  private async openCameraAndDetector(): Promise<boolean> {
    for (;;) {
      try {
        checkBrowser();
        this.showWaiting('Abrindo a câmera… Se o navegador perguntar, clique em “Permitir”.');
        await this.openChosenCamera();
        this.showWaiting('Preparando o detector de movimentos… Na primeira vez pode demorar um pouco.', 'armsUp');
        await this.loadDetector(this.settings.players);
        // A câmera pode ter caído enquanto o detector carregava.
        if (this.cameraTrack?.readyState !== 'live') throw new ProblemError(CAMERA_LOST);
        break;
      } catch (err) {
        console.error(err);
        if (await this.showProblem(describeProblem(err))) continue;
        this.goHome();
        return false;
      }
    }
    this.cameraReady = true;
    this.lastVideoTime = -1;
    this.detectFailures = 0;
    // A mesma câmera voltou (cabo solto): os jogadores e a calibração continuam valendo.
    if (!this.tracker || this.tracker.players.length !== this.settings.players || this.trackerCamera !== this.cameraKey) {
      this.newTracker(this.settings.players);
    }
    this.hideMessage();
    this.resize();
    return true;
  }

  private async openChosenCamera(): Promise<void> {
    try {
      await openCamera(this.video, this.settings.cameraId || undefined);
    } catch (err) {
      // A câmera escolhida sumiu (desconectada): tenta a padrão.
      if (!(err instanceof CameraError && err.kind === 'missing' && this.settings.cameraId)) throw err;
      this.settings.cameraId = '';
      this.saveSettings();
      await openCamera(this.video);
    }
    const track = this.cameraTrack;
    // Cabo puxado ou permissão retirada. (Desligar por conta própria não dispara este evento.)
    track?.addEventListener('ended', () => {
      if (this.cameraTrack === track) void this.onCameraLost();
    });
  }

  private get cameraTrack(): MediaStreamTrack | undefined {
    return this.video.srcObject instanceof MediaStream ? this.video.srcObject.getVideoTracks()[0] : undefined;
  }

  private get cameraKey(): string {
    return `${this.cameraTrack?.getSettings().deviceId ?? ''}:${this.video.videoWidth}x${this.video.videoHeight}`;
  }

  /** A câmera caiu com o jogo aberto: a partida espera e continua de onde parou. */
  private async onCameraLost(): Promise<void> {
    // Ainda abrindo: openCameraAndDetector confere a câmera no fim.
    if (!this.cameraReady) return;
    this.cameraReady = false;
    // Nessas telas a câmera não faz falta: reabre quando clicarem em Jogar.
    if (this.currentId === 'start' || this.currentId === 'settings') return;
    if (!(await this.showProblem(CAMERA_LOST))) return this.goHome();
    await this.reopenCamera();
  }

  /** Religa a câmera no meio do jogo e continua de onde parou. */
  private async reopenCamera(): Promise<void> {
    const before = this.tracker;
    if (!(await this.ensureCamera())) return;
    // Voltou outra câmera: as medidas antigas não valem mais.
    if (this.tracker !== before && this.currentId !== 'players') this.go('calibration');
    // A contagem anda pelo relógio: recomeça, em vez de pular direto para o jogo.
    else if (this.currentId === 'countdown') this.go('countdown');
  }

  /** Troca de câmera com o jogo aberto (configurações). */
  async switchCamera(): Promise<void> {
    if (!this.cameraReady) return;
    this.cameraReady = false;
    await this.ensureCamera();
  }

  private detectorJob: Promise<void> = Promise.resolve();

  /** Deixa pronto o detector com o modelo das configurações. Um pedido por vez. */
  private loadDetector(numPoses: number): Promise<void> {
    this.detectorJob = this.detectorJob
      .catch(() => {})
      .then(async () => {
        const quality = this.settings.modelQuality;
        if (this.detector?.numPoses === numPoses && this.detector.quality === quality) return;
        this.detector?.close();
        this.detector = null;
        this.detector = await PoseDetector.create(quality, numPoses);
        this.detectFailures = 0;
      });
    return this.detectorJob;
  }

  /** Carrega o detector com o jogo aberto, explicando se falhar. Retorna false se voltou ao início. */
  private async prepareDetector(numPoses: number, text: string): Promise<boolean> {
    for (;;) {
      const id = this.showWaiting(text, 'armsUp');
      try {
        await this.loadDetector(numPoses);
        this.hideMessage(id);
        return true;
      } catch (err) {
        console.error(err);
        if (await this.showProblem(describeProblem(err))) continue;
        this.goHome();
        return false;
      }
    }
  }

  /** Recarrega o detector se o modelo mudou nas configurações. */
  async reloadDetectorIfNeeded(): Promise<void> {
    if (!this.cameraReady || !this.detector || this.detector.quality === this.settings.modelQuality) return;
    await this.prepareDetector(this.detector.numPoses, 'Trocando o modelo de detecção…');
  }

  /**
   * Define quantos jogadores vão jogar: recarrega o detector se preciso e cria
   * jogadores novos (sem calibração). Retorna false se falhou e voltou ao início.
   */
  async setPlayers(count: 1 | 2): Promise<boolean> {
    this.settings.players = count;
    this.saveSettings();
    if (this.detector?.numPoses !== count && !(await this.prepareDetector(count, 'Preparando…'))) return false;
    this.newTracker(count);
    return true;
  }

  private newTracker(count: 1 | 2): void {
    this.tracker = new PlayerTracker(playerColors, count, this.video.videoWidth, this.video.videoHeight);
    this.tracker.smoothing = this.settings.smoothing;
    this.trackerCamera = this.cameraKey;
  }

  /** Começa um jogo 3D sem câmera, controlado pelo teclado (para testar sem se mexer). */
  startKeyboardTest(game: GameId): void {
    this.keyboardTest = true;
    this.tracker = new PlayerTracker(playerColors, 1, 640, 480);
    this.trackerCamera = '';
    this.session.game = game;
    this.go('countdown');
  }

  private detectFailures = 0;

  /** Um quadro com erro não para o jogo; muitos seguidos, sim: o detector quebrou e precisa recomeçar. */
  private detectPoses(now: number): Pose[] {
    try {
      const poses = this.detector!.detect(this.video, now);
      this.detectFailures = 0;
      return poses;
    } catch (err) {
      if (this.detectFailures++ === 0) console.error('[pose] falha ao detectar', err);
      if (this.detectFailures === MAX_DETECT_FAILURES) void this.onDetectorStopped();
      return [];
    }
  }

  private async onDetectorStopped(): Promise<void> {
    const numPoses = this.detector!.numPoses;
    const broken = this.detector!;
    this.detector = null;
    try {
      broken.close();
    } catch {
      // Já estava quebrado.
    }
    if (await this.showProblem(DETECTOR_STOPPED)) await this.prepareDetector(numPoses, 'Preparando…');
    else this.goHome();
  }

  get players() {
    return this.tracker?.players ?? [];
  }

  get frameSize(): { w: number; h: number } {
    if (this.keyboardTest) return this.tracker!.frame;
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
    if (this.cameraReady && this.detector && this.tracker && video.currentTime !== this.lastVideoTime) {
      this.lastVideoTime = video.currentTime;
      const t0 = performance.now();
      const raw = this.detectPoses(now);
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

    if (!this.blocked) screen?.update?.(dt, now);
    screen?.render?.(ctx, now);
    this.overlayCtx.clearRect(0, 0, this.overlay.width, this.overlay.height);
    if (screen?.gestures && screen.el && this.cameraReady && !this.blocked) {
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
    if (this.blocked) {
      if (e.key === 'Escape') this.answerProblem(false);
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
