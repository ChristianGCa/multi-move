interface SayOptions {
  /** Identifica a fala para o cooldown (padrão: o próprio texto). */
  key?: string;
  /** Não repete a mesma fala antes desse tempo. */
  cooldownMs?: number;
  /** Corta o que estiver sendo falado (padrão). Se false, entra na fila. */
  interrupt?: boolean;
}

/** Falas em pt-BR com a Web Speech API (local, sem servidor). */
export class Voice {
  enabled = true;
  /** 0–1 (configuração de volume). */
  volume = 1;
  private readonly synth: SpeechSynthesis | null = 'speechSynthesis' in window ? window.speechSynthesis : null;
  private voice: SpeechSynthesisVoice | null = null;
  private lastSaid = new Map<string, number>();

  constructor() {
    if (!this.synth) return;
    this.pickVoice();
    this.synth.addEventListener('voiceschanged', () => this.pickVoice());
  }

  private pickVoice(): void {
    const voices = this.synth?.getVoices() ?? [];
    const norm = (v: SpeechSynthesisVoice) => v.lang.toLowerCase().replace('_', '-');
    this.voice = voices.find((v) => norm(v) === 'pt-br') ?? voices.find((v) => norm(v).startsWith('pt')) ?? null;
  }

  get speaking(): boolean {
    return this.synth?.speaking ?? false;
  }

  say(text: string, { key = text, cooldownMs = 0, interrupt = true }: SayOptions = {}): void {
    if (!this.enabled || !this.synth) return;
    const now = performance.now();
    const last = this.lastSaid.get(key);
    if (last !== undefined && now - last < cooldownMs) return;
    this.lastSaid.set(key, now);

    if (interrupt) this.synth.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'pt-BR';
    if (this.voice) u.voice = this.voice;
    u.volume = this.volume;
    u.rate = 0.95;
    u.pitch = 1.15;
    this.synth.speak(u);
  }

  cancel(): void {
    this.synth?.cancel();
  }
}
