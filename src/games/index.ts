import type { GameId, GameInfo } from './Game';
import { AdventureGame, preloadAdventure } from './adventure/AdventureGame';
import { BubblesGame } from './bubbles/BubblesGame';
import { CaveGame, preloadCave } from './cave/CaveGame';
import { DodgeGame } from './dodge/DodgeGame';
import { MimicGame } from './mimic/MimicGame';
import { StatueGame } from './statue/StatueGame';

/** Estrelas por pontos por minuto. */
const perMinute = (score: number, seconds: number, two: number, three: number): 1 | 2 | 3 => {
  const rate = score / (seconds / 60);
  return rate >= three ? 3 : rate >= two ? 2 : 1;
};

/** Para adicionar um minijogo: criar a pasta em games/ e registrar aqui (PRD §9). */
export const games: Record<GameId, GameInfo> = {
  bubbles: {
    id: 'bubbles',
    name: 'Bolhas',
    intro: 'Estoure as bolhas com as mãos!',
    icon: 'bubbles',
    create: (env) => new BubblesGame(env),
    // No fácil, uma criança de 5 anos estoura umas 10–15 bolhas por minuto.
    stars: (score, seconds) => perMinute(score, seconds, 10, 22),
  },
  dodge: {
    id: 'dodge',
    name: 'Desvia!',
    intro: 'Desvie dos blocos e pegue as estrelas!',
    icon: 'dodge',
    create: (env) => new DodgeGame(env),
    // Estrelas (~30 por minuto caindo) + 1 ponto a cada 5 s sem ser atingido.
    stars: (score, seconds) => perMinute(score, seconds, 8, 16),
  },
  statue: {
    id: 'statue',
    name: 'Estátua!',
    intro: 'Dance com a música. Quando ela parar, vire estátua!',
    icon: 'statue',
    create: (env) => new StatueGame(env),
    // Cada volta (~10 s) rende até 6 pontos parado, mais uns 2 ou 3 dançando.
    stars: (score, seconds) => perMinute(score, seconds, 18, 34),
  },
  mimic: {
    id: 'mimic',
    name: 'Imite!',
    intro: 'Faça com os braços a mesma pose do boneco!',
    icon: 'mimic',
    create: (env) => new MimicGame(env),
    // Uma pose a cada ~5 s, valendo 2 ou 3 pontos.
    stars: (score, seconds) => perMinute(score, seconds, 10, 20),
  },
  adventure: {
    id: 'adventure',
    name: 'Aventura',
    intro: 'Vá para os lados para desviar e pule para saltar!',
    icon: 'adventure',
    // Parado no meio, as estrelas do caminho já rendem uns 25 por minuto.
    // Se falhar, a partida tenta de novo e explica.
    preload: () => void preloadAdventure().catch(() => {}),
    create: (env) => new AdventureGame(env),
    stars: (score, seconds) => perMinute(score, seconds, 30, 60),
  },
  cave: {
    id: 'cave',
    name: 'Caverna',
    intro: 'Incline para escolher o túnel, agache, pule e pegue os cristais!',
    icon: 'cave',
    // Se falhar, a partida tenta de novo e explica.
    preload: () => void preloadCave().catch(() => {}),
    create: (env) => new CaveGame(env),
    // Simulado: parado, ~5–17 por minuto; jogando tudo certo, 85 (fácil) a 130 (difícil).
    stars: (score, seconds) => perMinute(score, seconds, 35, 70),
  },
};

export const gameList: GameInfo[] = Object.values(games);
