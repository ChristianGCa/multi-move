# Aventura (`adventure`)

- **Status:** pronto (F7). Agachar previsto na F9.
- **Pasta:** `src/games/adventure/`
  - `control.ts`: corpo → comandos (pista, pulo), em SW;
  - `course.ts`: regras puras (pista, obstáculos, estrelas, skatista), em metros do mundo;
  - `world.ts`: cena Three.js e telinha da câmera;
  - `scenery.ts`: orla montada em código (uma malha por objeto, cores nos vértices);
  - `AdventureGame.ts`: junta tudo e implementa `Game`.
- **Categoria:** corpo
- Única exceção ao Canvas 2D além dos personagens: usa Three.js (CLAUDE.md).

## Ideia
Um skatista 3D, visto de costas, desce a orla sem parar, e a criança é o controle.
Ele não copia os movimentos dela: troca de pista e pula quando ela faz isso.

## Controles
- **Lados:** três pistas. A criança troca de pista ao andar ou se inclinar 0,55 SW
  para o lado (medido nos ombros, a partir de `homeX`) e volta ao meio ao chegar a
  0,33 SW dele.
- **Pulo:** nariz e ombros sobem juntos pelo menos 0,2 SW acima da altura normal
  (mediana de 1,4 s), depressa (0,13 SW em 170 ms). Levantar os braços, balançar a
  cabeça ou ficar na ponta dos pés não conta. Não precisa ver as pernas.
- **Agachar** (F9, ainda não feito): ver "Próximo" abaixo.
- **Teclado:** `←`, `→` e `↑` (segundo jogador: `A`, `D` e `W`). Na tela inicial há
  um teste só com o teclado, sem câmera (`env.keyboard`).

## Regras
- **Obstáculos:**
  | Objeto | O que fazer | Efeito |
  |---|---|---|
  | Carrinho de pipoca, caixotes | desviar | bater: −2 (mínimo 0), pirueta e 1,5 s devagar, sem bater de novo nesse tempo |
  | Cavalete, cones (seta verde) | pular ou desviar | pulou: +1; bateu: igual à linha acima |
  | Rampa | entrar nela | voo com estrelas no caminho |
- **Estrelas:** +1, e a grande +5. As fileiras de estrelas mostram o caminho livre.
- **Pista justa:** sempre há um caminho. No fácil e no médio, ele muda no máximo
  uma pista por fileira. A primeira fileira ensina a desviar, e a segunda, a pular.
- **Telinha da câmera** com as três zonas: a criança vê onde está e qual pista vale.
  No modo personagens, ela mostra os personagens.
- **Visual:** orla ao pôr do sol, com o personagem escolhido nas configurações.

## 2 jogadores
Tela dividida ao meio, com a mesma pista para os dois.

## Dificuldade (do começo ao fim da rodada)
| | Fácil | Médio | Difícil |
|---|---|---|---|
| Velocidade (m/s no jogo) | 9–12 | 11–16 | 13–20 |
| Tempo entre fileiras (s) | 2,7–2,1 | 2,1–1,5 | 1,7–1,15 |

## Estrelas
| 2 estrelas | 3 estrelas | Origem |
|---|---|---|
| 30/min | 60/min | estimativa: parado no meio, as estrelas do caminho já rendem uns 25/min |

Atenção: o "parado" fica perto do limite de 2 estrelas. Medir na F8.

## Carregamento
`preloadAdventure()` roda durante a contagem 3-2-1. Se falhar, a partida tenta de
novo e explica o problema na tela.

## Próximo: agachar (F9)
- **Detecção:** o contrário do pulo. Nariz e ombros **descem juntos** depressa abaixo
  da altura normal. Não precisa ver as pernas, então vale em qualquer sala.
  Valores iniciais sugeridos: os do pulo espelhados (0,2 SW abaixo, 0,13 SW em 170 ms),
  ajustados no teste.
- **Não pode contar:** olhar para baixo ou inclinar só a cabeça (nariz sem ombros),
  curvar o tronco para a frente devagar.
- **Cuidado:** a altura normal é uma mediana de 1,4 s. Um agachamento longo puxa essa
  referência para baixo e, ao levantar, pode parecer um pulo. A referência deve
  congelar enquanto a criança está agachada.
- **Obstáculo:** algo alto para passar por baixo (ex.: faixa ou bandeirola entre dois
  postes), com um sinal próprio (seta para baixo, como a seta verde do pulo).
  Desviar para o lado também vale, como nos cavaletes.
- **Só no médio e no difícil.** O fácil continua só com desviar e pular.
- **Teclado:** `↓` (segundo jogador: `S`).
- **Ensino:** no médio e no difícil, a terceira fileira ensina a agachar.
