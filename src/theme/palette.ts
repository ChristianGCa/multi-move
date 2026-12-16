// Paleta própria de 16 cores do MultiMove (PRD §7).
export const palette = {
  ink: '#1a1226', // fundo escuro, ameixa
  night: '#2b1f3d',
  dusk: '#4a3a63',
  stone: '#7d7391',
  fog: '#bdb4c9',
  paper: '#f5ead2', // texto claro, creme
  sun: '#ffd23f', // amarelo de destaque
  orange: '#ff8a1f', // jogador 1
  ember: '#d8461b',
  berry: '#c22f5c',
  pink: '#ff7aa8',
  cyan: '#2fd6e8', // jogador 2
  sea: '#1f7fa8',
  leaf: '#5bc24a',
  moss: '#2e7a3d',
  sand: '#d9a35b',
} as const;

export const playerColors = [palette.orange, palette.cyan] as const;
