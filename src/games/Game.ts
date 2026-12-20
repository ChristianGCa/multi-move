import type { Sfx } from '../core/audio';
import type { Viewport } from '../core/viewport';
import type { Box } from '../pose/calibration';
import type { Player } from '../pose/tracking';
import type { Settings } from '../settings';
import type { IconName } from '../ui/icons';

export type GameId = 'bubbles' | 'dodge' | 'statue' | 'mimic' | 'adventure' | 'cave';

/** O que um minijogo recebe ao começar uma partida. */
export interface GameEnv {
  /** Jogadores já calibrados (medidas em `player.calibration`, tudo relativo a shoulderWidth). */
  players: Player[];
  /** Tamanho do frame da câmera: as coordenadas dos corpos estão nesses pixels. */
  frame: { w: number; h: number };
  /** Parte do frame que aparece na tela agora (o resto fica cortado pelas bordas). */
  visible(): Box;
  settings: Readonly<Settings>;
  sfx: Sfx;
  /** Liga ou para a música da partida (a pausa continua mandando nela). */
  music(on: boolean): void;
  /** Teste pelo teclado: sem câmera e sem ninguém para detectar. */
  keyboard: boolean;
}

/**
 * Interface comum dos minijogos (PRD §9). A partida (tempo, pausa, placar,
 * resultado) é da tela de partida; o jogo só cuida das próprias regras.
 */
export interface Game {
  /** dt em ms; só é chamado com a partida rodando (não durante a pausa). */
  update(dt: number, now: number): void;
  render(ctx: CanvasRenderingContext2D, view: Viewport, now: number): void;
  /** Tecla apertada com a partida rodando; retorna true se usou. */
  onKey?(e: KeyboardEvent): boolean;
  /** Pontos de cada jogador, na ordem de `env.players`. */
  readonly scores: readonly number[];
}

/** Cartão do minijogo no menu e regras de pontuação. */
export interface GameInfo {
  id: GameId;
  name: string;
  /** Explicação curta, mostrada antes da contagem. */
  intro: string;
  icon: IconName;
  /** Carrega com antecedência o que for pesado (chamado na contagem). */
  preload?(): void;
  create(env: GameEnv): Game;
  /** De 1 a 3 estrelas (nunca zero: sem game over). */
  stars(score: number, seconds: number): 1 | 2 | 3;
}
