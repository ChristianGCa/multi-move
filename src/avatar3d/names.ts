/**
 * Lista e nomes dos personagens, sem depender do Three.js: assim a tela e as
 * configurações não carregam o 3D (que só é baixado ao ligar o modo personagens).
 */
export type CharacterId = 'horse' | 'dog' | 'cat' | 'robot' | 'bip' | 'chicken' | 'bear';

/** Nome mostrado e falado (pt-BR). */
export const characterNames: Record<CharacterId, string> = {
  horse: 'Pocotó',
  dog: 'Totó',
  cat: 'Miau',
  robot: 'Robô',
  bip: 'Bip',
  chicken: 'Penosa',
  bear: 'Ursão',
};

export const characterIds = Object.keys(characterNames) as CharacterId[];
export const DEFAULT_CHARACTER: CharacterId = 'dog';
