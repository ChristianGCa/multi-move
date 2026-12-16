import type { GameId, GameInfo } from './Game';
import { BubblesGame } from './bubbles/BubblesGame';
import { DodgeGame } from './dodge/DodgeGame';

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
};

export const gameList: GameInfo[] = Object.values(games);
