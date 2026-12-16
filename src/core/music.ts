import type { Sfx } from './audio';

/**
 * Música chiptune sintetizada (PRD §7): um sequenciador pequeno que agenda as
 * notas um pouco à frente no relógio do Web Audio (sem atrasos nem engasgos
 * quando o jogo pesa). Melodias compostas para o MultiMove.
 */

export type SongId = 'menu' | 'match';

interface Song {
  bpm: number;
  /** Melodia e baixo em colcheias, compasso por compasso: nota ("C5", "F#4"), "-" segura, "." pausa. */
  lead: string[];
  bass: string[];
  /** Bateria em colcheias: k = bumbo, s = caixa, h = chimbal ("kh" = os dois). */
  drums: string[];
  leadWave: OscillatorType;
  leadGain: number;
}

const bassBar = (root: string, fifth: string) => `${root} . ${root} ${fifth} ${root} . ${fifth} .`;

const SONGS: Record<SongId, Song> = {
  // Menus e calibração: calma, em dó maior, sem bateria pesada.
  menu: {
    bpm: 100,
    leadWave: 'triangle',
    leadGain: 0.16,
    lead: [
      'E5 - G5 - A5 - G5 -',
      'E5 - C5 - D5 - E5 -',
      'F5 - A5 - G5 - F5 -',
      'D5 - E5 - D5 - - -',
      'G5 - E5 - C5 - E5 G5',
      'A5 - G5 - E5 - C5 -',
      'D5 - F5 - A5 - G5 F5',
      'E5 - D5 - C5 - - -',
    ],
    bass: [
      'C3 - . . G2 - . .',
      'A2 - . . E3 - . .',
      'F2 - . . C3 - . .',
      'G2 - . . D3 - . .',
      'C3 - . . G2 - . .',
      'A2 - . . E3 - . .',
      'F2 - . . C3 - . .',
      'G2 - . . C3 - . .',
    ],
    drums: Array(8).fill('. . h . . . h .'),
  },
  // Partida: animada, com bateria.
  match: {
    bpm: 138,
    leadWave: 'square',
    leadGain: 0.07,
    lead: [
      'C5 E5 G5 E5 C6 - G5 -',
      'A5 - F5 A5 C6 - A5 -',
      'B5 - G5 B5 D6 - B5 G5',
      'C6 - G5 E5 C5 - - -',
      'E5 E5 G5 . A5 . G5 E5',
      'F5 F5 A5 . C6 . A5 F5',
      'D5 G5 B5 D6 B5 G5 D5 G5',
      'C6 - - . G5 . C6 .',
    ],
    bass: [
      bassBar('C3', 'G2'),
      bassBar('F2', 'C3'),
      bassBar('G2', 'D3'),
      bassBar('C3', 'G2'),
      bassBar('C3', 'G2'),
      bassBar('F2', 'C3'),
      bassBar('G2', 'D3'),
      bassBar('C3', 'G2'),
    ],
    drums: Array(8).fill('k h s h k kh s h'),
  },
};

const NOTE_INDEX: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** "C5" → Hz (A4 = 440). */
function freq(note: string): number {
  const m = /^([A-G])([#b]?)(\d)$/.exec(note);
  if (!m) return 0;
  const semis = NOTE_INDEX[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
  const midi = (Number(m[3]) + 1) * 12 + semis;
  return 440 * 2 ** ((midi - 69) / 12);
}

interface Track {
  /** Notas por colcheia (já em Hz), com a duração em colcheias; 0 = nada nesta colcheia. */
  notes: { hz: number; len: number }[];
}

function parse(bars: string[]): Track {
  const tokens = bars.join(' ').split(/\s+/).filter(Boolean);
  const notes = tokens.map(() => ({ hz: 0, len: 0 }));
  tokens.forEach((tok, i) => {
    if (tok === '-' || tok === '.') return;
    let len = 1;
    while (tokens[i + len] === '-') len++;
    notes[i] = { hz: freq(tok), len };
  });
  return { notes };
}

/** Quanto à frente as notas são agendadas (s) e de quanto em quanto tempo o agendador roda (ms). */
const LOOKAHEAD = 0.15;
const TICK_MS = 30;
/** Pressa nos últimos segundos da partida: a música acelera. */
const HURRY_SCALE = 1.18;

export class Music {
  private song: SongId | null = null;
  private lead: Track | null = null;
  private bass: Track | null = null;
  private drums: string[] = [];
  private step = 0;
  private nextTime = 0;
  private timer: number | null = null;
  private hurry = false;

  constructor(private readonly sfx: Sfx) {}

  get playing(): SongId | null {
    return this.song;
  }

  /** Toca uma música em loop (null para). Pedir a que já está tocando não recomeça. */
  play(id: SongId | null): void {
    if (id === this.song) return;
    this.stop();
    if (!id) return;
    const s = SONGS[id];
    this.song = id;
    this.lead = parse(s.lead);
    this.bass = parse(s.bass);
    this.drums = s.drums.join(' ').split(/\s+/).filter(Boolean);
    this.step = 0;
    this.nextTime = 0;
    this.hurry = false;
    this.timer = window.setInterval(() => this.schedule(), TICK_MS);
  }

  stop(): void {
    if (this.timer !== null) window.clearInterval(this.timer);
    this.timer = null;
    this.song = null;
  }

  setHurry(on: boolean): void {
    this.hurry = on;
  }

  private schedule(): void {
    const now = this.sfx.time;
    const id = this.song;
    if (now === null || !id || !this.lead || !this.bass) return; // áudio ainda não liberado: espera
    const song = SONGS[id];
    const eighth = 60 / (song.bpm * (this.hurry ? HURRY_SCALE : 1)) / 2;
    // Começo (ou voltou depois de o áudio ficar parado): recomeça do agora.
    if (this.nextTime < now - 0.25) this.nextTime = now + 0.05;
    while (this.nextTime < now + LOOKAHEAD) {
      this.playStep(this.step, this.nextTime, eighth, song);
      this.nextTime += eighth;
      this.step = (this.step + 1) % this.lead.notes.length;
    }
  }

  private playStep(i: number, t: number, eighth: number, song: Song): void {
    const sfx = this.sfx;
    const lead = this.lead!.notes[i];
    if (lead.hz) sfx.note('music', lead.hz, lead.hz, t, lead.len * eighth * 0.9, song.leadWave, song.leadGain);
    const bass = this.bass!.notes[i % this.bass!.notes.length];
    if (bass.hz) sfx.note('music', bass.hz, bass.hz, t, bass.len * eighth * 0.85, 'triangle', 0.22);
    const d = this.drums[i % this.drums.length] ?? '.';
    if (d.includes('k')) sfx.note('music', 150, 45, t, 0.12, 'sine', 0.45);
    if (d.includes('s')) sfx.noise('music', t, 0.09, 0.22, 'bandpass', 1800);
    if (d.includes('h')) sfx.noise('music', t, 0.03, 0.08, 'highpass', 7000);
  }
}
