/**
 * Efeitos sonoros 8-bit sintetizados com Web Audio (PRD §7): osciladores de
 * onda quadrada e triangular, sem arquivos de áudio. Os navegadores só liberam
 * o áudio depois de um clique ou tecla: `unlock()` é chamado nesses eventos.
 */
export class Sfx {
  /** 0–1 (configuração de volume). */
  volume = 0.7;
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;

  unlock(): void {
    if (!this.ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  /** Um bipe com glissando de `from` a `to` Hz. */
  private tone(from: number, to: number, ms: number, type: OscillatorType, gain: number, delayMs = 0): void {
    const ctx = this.ctx;
    if (!ctx || !this.master || ctx.state !== 'running' || this.volume <= 0) return;
    this.master.gain.value = this.volume * 0.5;
    const t0 = ctx.currentTime + delayMs / 1000;
    const t1 = t0 + ms / 1000;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t1);
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.exponentialRampToValueAtTime(gain, t0 + 0.005);
    env.gain.exponentialRampToValueAtTime(0.0001, t1);
    osc.connect(env).connect(this.master);
    osc.start(t0);
    osc.stop(t1 + 0.02);
  }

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

  /** Estrela pega. */
  star(): void {
    this.tone(1319, 1319, 60, 'square', 0.16);
    this.tone(1760, 1760, 90, 'square', 0.16, 55);
  }

  /** Bônus por ficar um tempo sem ser atingido. */
  bonus(): void {
    this.tone(660, 990, 90, 'triangle', 0.18);
  }

  /** Aviso curtinho quando a sombra de um bloco aparece. */
  warn(): void {
    this.tone(880, 820, 45, 'triangle', 0.08);
  }
}
