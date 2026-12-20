/** Para onde vai um som: efeitos ou música (cada um com o seu volume). */
export type Bus = 'sfx' | 'music';

/** Volume da música em relação aos efeitos: fica no fundo, sem cobrir os avisos. */
const MUSIC_LEVEL = 0.45;

/**
 * Som 8-bit sintetizado com Web Audio (PRD §7): osciladores de onda quadrada
 * e triangular e ruído, sem arquivos de áudio. Os navegadores só liberam o
 * áudio depois de um clique ou tecla: `unlock()` é chamado nesses eventos.
 * Efeitos e música (src/core/music.ts) dividem o mesmo contexto.
 */
export class Sfx {
  /** 0–1 (configuração de volume). */
  volume = 0.7;
  /** Botão de mudo: cala efeitos e música. */
  muted = false;
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private buses: Record<Bus, GainNode> | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  unlock(): void {
    if (!this.ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      const ctx = (this.ctx = new Ctor());
      this.master = ctx.createGain();
      this.master.connect(ctx.destination);
      this.buses = { sfx: ctx.createGain(), music: ctx.createGain() };
      this.buses.music.gain.value = MUSIC_LEVEL;
      this.buses.sfx.connect(this.master);
      this.buses.music.connect(this.master);
      // Um segundo de ruído branco, reaproveitado pela bateria e pelos efeitos.
      this.noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  /** Relógio do áudio (s), ou null enquanto o navegador não liberou o som. */
  get time(): number | null {
    return this.ctx && this.ctx.state === 'running' ? this.ctx.currentTime : null;
  }

  private ready(): AudioContext | null {
    const ctx = this.ctx;
    if (!ctx || !this.master || ctx.state !== 'running') return null;
    this.master.gain.value = this.muted ? 0 : this.volume * 0.5;
    if (this.muted || this.volume <= 0) return null;
    return ctx;
  }

  /**
   * Uma nota com glissando de `from` a `to` Hz, começando no instante `at`
   * (relógio do áudio). Usado pelos efeitos e pela música.
   */
  note(bus: Bus, from: number, to: number, at: number, seconds: number, type: OscillatorType, gain: number): void {
    const ctx = this.ready();
    if (!ctx || !this.buses) return;
    const t0 = Math.max(at, ctx.currentTime);
    const t1 = t0 + seconds;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, t0);
    if (to !== from) osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t1);
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.exponentialRampToValueAtTime(gain, t0 + 0.005);
    env.gain.exponentialRampToValueAtTime(0.0001, t1);
    osc.connect(env).connect(this.buses[bus]);
    osc.start(t0);
    osc.stop(t1 + 0.02);
  }

  /** Ruído filtrado (bateria, chiados). `filter` passa-altas ou passa-faixa em `freq` Hz. */
  noise(bus: Bus, at: number, seconds: number, gain: number, filter: BiquadFilterType, freq: number): void {
    const ctx = this.ready();
    if (!ctx || !this.buses || !this.noiseBuffer) return;
    const t0 = Math.max(at, ctx.currentTime);
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = ctx.createBiquadFilter();
    f.type = filter;
    f.frequency.value = freq;
    const env = ctx.createGain();
    env.gain.setValueAtTime(gain, t0);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
    src.connect(f).connect(env).connect(this.buses[bus]);
    src.start(t0, Math.random() * 0.5);
    src.stop(t0 + seconds + 0.02);
  }

  /** Atalho dos efeitos: nota que começa daqui a `delayMs`. */
  private tone(from: number, to: number, ms: number, type: OscillatorType, gain: number, delayMs = 0): void {
    const now = this.time;
    if (now === null) return;
    this.note('sfx', from, to, now + delayMs / 1000, ms / 1000, type, gain);
  }

  // ---------- Interface ----------

  /** Mão chegou num botão (gesto). */
  hover(): void {
    this.tone(660, 700, 40, 'triangle', 0.1);
  }

  private lastHint = -Infinity;

  /** "Olhe a tela": apareceu um aviso ou uma instrução nova (pli-plim). Não repete em seguida. */
  hint(): void {
    const now = this.time;
    if (now === null || now - this.lastHint < 1.5) return;
    this.lastHint = now;
    this.tone(880, 880, 90, 'triangle', 0.2);
    this.tone(1175, 1175, 180, 'triangle', 0.2, 110);
  }

  /** Algo deu errado (câmera, detector): duas notas descendo, sem assustar. */
  problem(): void {
    this.tone(523, 523, 160, 'triangle', 0.22);
    this.tone(392, 392, 320, 'triangle', 0.22, 180);
  }

  /** Escolheu (clique ou gesto). */
  select(): void {
    this.tone(523, 523, 60, 'square', 0.14);
    this.tone(1047, 1047, 110, 'square', 0.14, 60);
  }

  /** Contagem 3-2-1 e o "JÁ!" mais agudo e longo. */
  count(go = false): void {
    if (go) this.tone(1047, 1047, 380, 'square', 0.18);
    else this.tone(523, 523, 140, 'square', 0.16);
  }

  /** Jogador calibrado. */
  calibrated(): void {
    [784, 1047].forEach((f, i) => this.tone(f, f, 110, 'square', 0.14, i * 90));
  }

  /** Últimos segundos da partida: tique de relógio. */
  tick(): void {
    this.tone(1568, 1568, 30, 'square', 0.07);
  }

  /** Fim da partida: apito descendo. */
  whistle(): void {
    this.tone(1400, 1400, 160, 'square', 0.15);
    this.tone(1400, 700, 380, 'square', 0.15, 180);
  }

  /** Pausa e volta da pausa. */
  pause(on: boolean): void {
    if (on) this.tone(784, 392, 160, 'triangle', 0.16);
    else this.tone(392, 784, 160, 'triangle', 0.16);
  }

  /** Resultado: fanfarra curta. */
  fanfare(): void {
    const notes: [number, number, number][] = [[523, 0, 120], [523, 130, 120], [523, 260, 120], [659, 390, 260], [784, 660, 160], [1047, 830, 520]];
    for (const [f, at, ms] of notes) {
      this.tone(f, f, ms, 'square', 0.15, at);
      this.tone(f / 2, f / 2, ms, 'triangle', 0.18, at);
    }
  }

  /** Pontos subindo no resultado (tique curtinho, sobe de tom com o placar). */
  countUp(progress: number): void {
    const f = 700 + progress * 700;
    this.tone(f, f, 25, 'square', 0.06);
  }

  /** Cada estrela que aparece no resultado (a terceira mais aguda). */
  starDing(i: number): void {
    const f = [1319, 1568, 2093][i] ?? 2093;
    this.tone(f, f, 90, 'square', 0.14);
    this.tone(f * 1.5, f * 1.5, 160, 'triangle', 0.1, 70);
  }

  // ---------- Minijogos ----------

  /** Bolha estourando. `pitch` varia um pouco para não cansar. */
  pop(pitch = 1): void {
    this.tone(420 * pitch, 1300 * pitch, 70, 'square', 0.25);
    this.tone(1800 * pitch, 900 * pitch, 50, 'triangle', 0.2, 40);
  }

  /** Bolha dourada: arpejo rápido para cima. */
  gold(): void {
    [988, 1319, 1976].forEach((f, i) => this.tone(f, f, 80, 'square', 0.18, i * 60));
  }

  /** Bolha gigante: fanfarra curta. */
  giant(): void {
    [523, 659, 784, 1047].forEach((f, i) => this.tone(f, f * (i === 3 ? 1.01 : 1), i === 3 ? 260 : 90, 'square', 0.2, i * 85));
    this.tone(180, 60, 220, 'triangle', 0.35);
  }

  /** Toque sem efeito (ex.: bolha gigante com uma mão só). */
  boing(): void {
    this.tone(300, 520, 120, 'triangle', 0.22);
  }

  /** Bloco acertou a cabeça: "bonk" grave, engraçado (não assustador). */
  bonk(): void {
    this.tone(260, 70, 180, 'square', 0.28);
    this.tone(520, 180, 90, 'triangle', 0.2, 20);
  }

  /** Passarinhos de tontura depois da pancada: "piu-piu". */
  dizzy(): void {
    for (let i = 0; i < 3; i++) {
      this.tone(2200, 3100, 70, 'triangle', 0.1, 220 + i * 170);
      this.tone(3100, 2400, 60, 'triangle', 0.08, 300 + i * 170);
    }
  }

  /** Estrela pega. */
  star(): void {
    this.tone(1319, 1319, 60, 'square', 0.16);
    this.tone(1760, 1760, 90, 'square', 0.16, 55);
  }

  /** Bônus por ficar um tempo sem ser atingido. */
  bonus(): void {
    this.tone(660, 990, 90, 'triangle', 0.18);
  }

  /** Aventura: estrelas em seguida sobem a escala (pentatônica: sempre soa bem). */
  coin(step: number): void {
    const scale = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
    const f = 784 * 2 ** (scale[Math.min(step, scale.length - 1)] / 12);
    this.tone(f, f, 90, 'square', 0.12);
    this.tone(f * 2, f * 2, 70, 'triangle', 0.08, 30);
  }

  /** Skate saltando. */
  jump(): void {
    this.tone(260, 780, 190, 'square', 0.13);
  }

  /** Voo da rampa: sobe mais e brilha. */
  ramp(): void {
    this.tone(260, 1320, 380, 'square', 0.13);
    [1047, 1319, 1568].forEach((f, i) => this.tone(f, f, 90, 'triangle', 0.12, 160 + i * 80));
  }

  /** Rodinhas batendo no chão. */
  land(): void {
    this.tone(170, 80, 90, 'triangle', 0.3);
    const now = this.time;
    if (now !== null) this.noise('sfx', now, 0.07, 0.14, 'bandpass', 900);
  }

  /** Deslizando para outra pista. */
  swish(): void {
    const now = this.time;
    if (now !== null) this.noise('sfx', now, 0.14, 0.12, 'bandpass', 2400);
  }

  /** Caverna: cristal pego (sino agudo, com eco). */
  crystal(): void {
    [1568, 2093, 2637].forEach((f, i) => this.tone(f, f, 140, 'triangle', 0.14, i * 45));
    this.tone(3136, 3136, 220, 'triangle', 0.05, 160);
  }

  /** Caverna: agachou (sopro descendo). */
  duck(): void {
    this.tone(520, 180, 160, 'triangle', 0.14);
    const now = this.time;
    if (now !== null) this.noise('sfx', now, 0.12, 0.08, 'lowpass', 900);
  }

  /** Estátua!: a música "congela" (desce de uma vez e tilinta). */
  freeze(): void {
    this.tone(1400, 180, 260, 'square', 0.18);
    [2093, 2637, 3136].forEach((f, i) => this.tone(f, f, 90, 'triangle', 0.12, 240 + i * 70));
  }

  /** Aviso curtinho quando a sombra de um bloco aparece. */
  warn(): void {
    this.tone(880, 820, 45, 'triangle', 0.08);
  }
}
