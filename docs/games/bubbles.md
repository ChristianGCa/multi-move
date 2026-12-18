# Bolhas (`bubbles`)

- **Status:** pronto (F3)
- **Pasta:** `src/games/bubbles/` (`BubblesGame.ts`, `sprites.ts`)
- **Categoria:** mãos

## Ideia
Bolhas sobem flutuando ao redor da criança, e ela as estoura com as mãos.

## Controles
- **Mãos:** ponto médio dos landmarks de pulso, indicador e mindinho de cada lado
  (MediaPipe 15/17/19 e 16/18/20), via `Hands` em `src/games/common/hands.ts`.
  Hitbox da mão: círculo de raio 0,2 SW. A bolha estoura quando a hitbox da mão
  encosta nela (distância entre os centros ≤ raio da bolha + 0,2 SW).

## Regras
- **Onde nascem:** dentro do `reachBox` do jogador, saindo da parte de baixo e
  subindo com um leve zigue-zague. Nunca fora do alcance.
- **Tipos:**
  | Tipo | Visual | Pontos | Regra |
  |---|---|---|---|
  | Normal | bolha pixelada na cor do jogador | 1 | toque simples |
  | Dourada | brilha e é mais rápida | 3 | rara (10%) |
  | Gigante | grande (raio 0,6 / 0,55 / 0,5 SW) e lenta, com duas mãozinhas desenhadas | 5 | precisa das **duas mãos** dentro ao mesmo tempo ("bater palmas") |
- Não aparece gigante logo no começo da partida, e há um intervalo mínimo entre
  duas gigantes do mesmo jogador.
- Uma bolha que escapa não tira ponto.

## 2 jogadores
Cada um tem bolhas da sua cor no seu lado e só estoura as suas.

## Dificuldade
| | Fácil | Médio | Difícil |
|---|---|---|---|
| Bolhas simultâneas por jogador | 3 | 5 | 7 |
| Velocidade de subida (SW/s) | 0,6 | 0,9 | 1,3 |
| Tamanho (raio, SW) | 0,32 | 0,26 | 0,2 |

## Estrelas
| 2 estrelas | 3 estrelas | Origem |
|---|---|---|
| 10/min | 22/min | estimativa: no fácil, uma criança de 5 anos estoura umas 10–15 bolhas por minuto |

## Decisões e notas de teste
- Os raios originais da tabela cobriam o corpo todo e foram reduzidos depois do teste.
