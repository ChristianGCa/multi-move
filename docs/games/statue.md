# Estátua! (`statue`)

- **Status:** pronto (depois do MVP original)
- **Pasta:** `src/games/statue/` (`StatueGame.ts`, `stillness.ts`)
- **Categoria:** parar

## Ideia
Dançar enquanto a música toca; quando ela para, ninguém se mexe.

## Regras
- **Dança:** dura um tempo sorteado, para a parada ser surpresa. Mexer braços e
  cabeça rende +1 a cada 2,2 SW percorridos (abaixo de 0,4 SW/s é só tremedeira).
- **Estátua:** a música para, a tela "congela" e aparece ESTÁTUA! (dá para jogar
  sem som). Depois de um tempo para reagir, cada segundo parado vale +1.
  Aguentar até o fim sem se mexer vale +3.
- **Mexeu** (`stillness.ts`): um ponto da parte de cima do corpo (cabeça, ombros e
  braços) saiu do lugar além da folga por 150 ms seguidos. Os pulsos têm folga 1,4×
  maior, pontos mal vistos não contam (em dúvida, a criança está parada) e a
  referência acompanha o corpo devagar, para o balanço natural não contar. Mexer
  não tira pontos: só perde o bônus e recomeça a contagem do segundo.

## Dificuldade
| | Fácil | Médio | Difícil |
|---|---|---|---|
| Dança (s) | 4,5–7 | 3,5–7 | 2,5–7 |
| Tempo para reagir (s) | 1,3 | 1,0 | 0,8 |
| Tempo parado (s) | 3 | 4 | 5 |
| Folga (SW) | 0,35 | 0,26 | 0,19 |

## Estrelas
| 2 estrelas | 3 estrelas | Origem |
|---|---|---|
| 18/min | 34/min | estimativa: cada volta (~10 s) rende até 6 pontos parado, mais uns 2 ou 3 dançando |
