import { characterIds, type CharacterId } from './avatar3d/names';
import type { ModelQuality } from './pose/PoseDetector';

export type Difficulty = 'easy' | 'medium' | 'hard';
export type TwoPlayerMode = 'coop' | 'versus';

/** Configurações persistidas no localStorage (PRD §8). */
export interface Settings {
  difficulty: Difficulty;
  roundSeconds: 45 | 60 | 90;
  twoPlayerMode: TwoPlayerMode;
  /** 0–100. */
  volume: number;
  /** Botão de mudo: cala música e efeitos. */
  muted: boolean;
  /** deviceId da câmera; vazio = padrão do sistema. */
  cameraId: string;
  mirror: boolean;
  crtFrame: boolean;
  retroCameraFilter: boolean;
  modelQuality: ModelQuality;
  /** Depuração: desenha os landmarks de cada jogador. */
  debugSkeleton: boolean;
  /** Depuração: painel técnico (fps, detector, jogadores). */
  debugPanel: boolean;
  /** Depuração: áreas de colisão dos minijogos (mãos, cabeça, bolhas, blocos, estrelas). */
  debugHitboxes: boolean;
  /** Depuração: teclas para mudar coisas durante a partida, com um quadro mostrando quais são. */
  debugKeys: boolean;
  /** Fundo: a imagem da câmera ou o cenário. Desligado, fica só o fundo escuro. */
  showBackground: boolean;
  /** Personagens 3D no modo personagens. */
  showCharacters: boolean;
  /** Círculos tracejados onde as mãos "pegam" nos minijogos. */
  showHandMarkers: boolean;
  /** O que aparece na tela: a imagem da câmera ou personagens no lugar das crianças. */
  view: 'camera' | 'avatar';
  /** Personagem de cada jogador no modo personagens. */
  characters: [CharacterId, CharacterId];
  /** Último número de jogadores escolhido (o detector já abre procurando esse tanto). */
  players: 1 | 2;
  smoothing: boolean;
}

const KEY = 'multimove.settings.v1';

export const DEFAULTS: Readonly<Settings> = {
  difficulty: 'easy',
  roundSeconds: 60,
  twoPlayerMode: 'coop',
  volume: 70,
  muted: false,
  cameraId: '',
  mirror: true,
  crtFrame: true,
  retroCameraFilter: false,
  modelQuality: 'lite',
  debugSkeleton: false,
  debugPanel: false,
  debugHitboxes: false,
  debugKeys: false,
  showBackground: true,
  showCharacters: true,
  showHandMarkers: true,
  view: 'camera',
  characters: ['dog', 'chicken'],
  players: 1,
  smoothing: true,
};

const oneOf = <T>(value: unknown, allowed: readonly T[], fallback: T): T =>
  allowed.includes(value as T) ? (value as T) : fallback;
const bool = (value: unknown, fallback: boolean): boolean => (typeof value === 'boolean' ? value : fallback);

/** Aceita só valores válidos: um localStorage antigo ou editado à mão não quebra o jogo. */
function sanitize(raw: Partial<Record<keyof Settings, unknown>>): Settings {
  const d = DEFAULTS;
  const chars = Array.isArray(raw.characters) ? raw.characters : [];
  return {
    difficulty: oneOf(raw.difficulty, ['easy', 'medium', 'hard'] as const, d.difficulty),
    roundSeconds: oneOf(raw.roundSeconds, [45, 60, 90] as const, d.roundSeconds),
    twoPlayerMode: oneOf(raw.twoPlayerMode, ['coop', 'versus'] as const, d.twoPlayerMode),
    volume: typeof raw.volume === 'number' ? Math.max(0, Math.min(100, Math.round(raw.volume))) : d.volume,
    muted: bool(raw.muted, d.muted),
    cameraId: typeof raw.cameraId === 'string' ? raw.cameraId : d.cameraId,
    mirror: bool(raw.mirror, d.mirror),
    crtFrame: bool(raw.crtFrame, d.crtFrame),
    retroCameraFilter: bool(raw.retroCameraFilter, d.retroCameraFilter),
    modelQuality: oneOf(raw.modelQuality, ['lite', 'full'] as const, d.modelQuality),
    debugSkeleton: bool(raw.debugSkeleton, d.debugSkeleton),
    // Antes o painel ligava junto com o esqueleto: quem já usava continua vendo.
    debugPanel: bool(raw.debugPanel, bool(raw.debugSkeleton, d.debugPanel)),
    debugHitboxes: bool(raw.debugHitboxes, d.debugHitboxes),
    debugKeys: bool(raw.debugKeys, d.debugKeys),
    showBackground: bool(raw.showBackground, d.showBackground),
    showCharacters: bool(raw.showCharacters, d.showCharacters),
    showHandMarkers: bool(raw.showHandMarkers, d.showHandMarkers),
    view: oneOf(raw.view, ['camera', 'avatar'] as const, d.view),
    characters: [oneOf(chars[0], characterIds, d.characters[0]), oneOf(chars[1], characterIds, d.characters[1])],
    players: oneOf(raw.players, [1, 2] as const, d.players),
    smoothing: bool(raw.smoothing, d.smoothing),
  };
}

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    return sanitize(raw ? (JSON.parse(raw) as Partial<Record<keyof Settings, unknown>>) : {});
  } catch {
    return sanitize({});
  }
}

export function saveSettings(settings: Settings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    // Modo privado ou armazenamento cheio: segue sem salvar.
  }
}
