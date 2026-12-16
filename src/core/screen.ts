import type { SongId } from './music';

export type ScreenId = 'start' | 'settings' | 'players' | 'calibration' | 'select' | 'countdown' | 'match' | 'result';

/**
 * Uma tela do jogo (PRD §4). Telas com menus usam uma <section> do HTML;
 * as de jogo desenham no canvas. A App chama os métodos na ordem:
 * enter → (update → render)* → exit.
 */
export interface Screen {
  /** Seção do HTML mostrada enquanto a tela está ativa. */
  readonly el?: HTMLElement;
  /** Mostra a câmera (ou os personagens) ao fundo. Sem isso, o cenário noturno. */
  readonly needsCamera: boolean;
  /** Música desta tela (null = silêncio; sem o campo, continua a que estava tocando). */
  readonly music?: SongId | null;
  /** As mãos dos jogadores viram cursores de gesto. */
  readonly gestures?: boolean;
  enter?(now: number): void;
  exit?(): void;
  update?(dt: number, now: number): void;
  render?(ctx: CanvasRenderingContext2D, now: number): void;
  /** Tecla Esc: voltar. */
  back?(): void;
  /** Outras teclas; retorna true se tratou. */
  onKey?(e: KeyboardEvent): boolean;
}
