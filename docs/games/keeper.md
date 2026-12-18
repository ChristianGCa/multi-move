# Defende! (`keeper`)

- **Status:** proposta (F12). Os valores abaixo são pontos de partida para o
  primeiro teste, não decisões medidas.
- **Pasta:** `src/games/keeper/`
- **Categoria:** mãos

## Ideia
A criança é o goleiro. Bolas pixeladas vêm do fundo da tela em direção a ela,
crescendo em perspectiva, e ela as defende com as mãos, a cabeça ou o corpo.

## Controles
- **Mãos:** `Hands`, hitbox de 0,2 SW. **Cabeça:** círculo do `HeadTracker`, como no
  Desvia!. **Corpo:** retângulo entre os ombros e um pouco abaixo deles.
- A defesa só conta quando a bola chega no "plano do gol", ou seja, quando atinge o
  tamanho final. Antes disso, nada colide.

## Regras
- **Sinal antes de cada chute:** um alvo pisca no lugar onde a bola vai chegar,
  com o mesmo tempo mínimo de reação do Desvia! (1,2 / 1,0 / 0,8 s).
- **Onde chega:** sempre dentro do `reachBox` do jogador.
- **Bola que passa:** não tira ponto; a rede balança e um som curto toca.
- Bola dourada rara, que vale mais. Talvez uma bola gigante que pede as duas mãos,
  como a bolha gigante.

## Pontos
| Evento | Pontos |
|---|---|
| Defesa | +1 |
| Bola dourada | +3 |

## 2 jogadores
Cada um no seu gol, na sua metade da tela, com chutes próprios.

## Dificuldade
Sugestão: bolas mais rápidas, mais chutes ao mesmo tempo e alvos mais afastados do
centro do corpo.

## Perguntas abertas
- É parecido demais com Bolhas (as duas usam as mãos)? Ele se diferencia pela
  reação rápida e pela perspectiva.
- A perspectiva deixa claro, sem ler nada, quando a bola "chega"?
