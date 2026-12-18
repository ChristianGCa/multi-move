# Caverna (`cave`)

- **Status:** pronto (F7b), testado só pelo teclado; falta o teste com câmera e
  com crianças. Os números de dificuldade e de estrelas são estimativas até a
  medição da F8.
- **Pasta:** `src/games/cave/`
  - `course.ts`: regras puras (trilho, bifurcações, obstáculos, cristais, estrelas,
    carrinho), em metros do mundo;
  - `world.ts`: cena Three.js (carrinho, personagem, objetos, câmera);
  - `scenery.ts`: caverna montada em código (chão, paredes, teto, trilhos, tochas);
  - `CaveGame.ts`: junta tudo e implementa `Game`.
  - O corpo é lido por `BodyControl` (`src/games/common/bodyControl.ts`), o mesmo da
    Aventura, que também detecta agachar e braços para cima.
- **Categoria:** corpo
- Usa Three.js, como a Aventura (exceção registrada no CLAUDE.md).

## Ideia
Um carrinho de mina, visto de costas, desce os trilhos de uma caverna iluminada
por tochas. A criança é o controle: ela se inclina para escolher o túnel nas
bifurcações, agacha para passar sob tábuas e morcegos, pula sobre pedras no trilho
e levanta os braços para pegar cristais pendurados.

## Controles
- **Lados** (só nas bifurcações): andar ou se inclinar 0,55 SW para o lado, como
  na Aventura (mesmas zonas e a mesma folga para voltar ao meio).
- **Pulo:** o mesmo da Aventura (nariz e ombros sobem 0,2 SW, depressa).
- **Agachar:** nariz e ombros **descem juntos** pelo menos 0,22 SW abaixo da altura
  normal, depressa (0,1 SW em 300 ms). Fica agachado até voltar a menos de
  0,1 SW da altura normal. Enquanto está agachado, a altura normal congela, para
  não parecer um pulo ao levantar; depois de 4 s agachado, ela recomeça do zero.
  Não precisa ver as pernas. Olhar para baixo (só o nariz desce) não conta.
- **Braços para cima:** as duas mãos acima do nariz. Uma mão que saiu pelo topo
  da câmera conta se o cotovelo dela está acima do ombro (câmera baixa de notebook).
- **Teclado:** `←` `→` lados, `↑` pula, `↓` agacha (0,8 s), `Enter` braços para
  cima (0,8 s). Segundo jogador: `A` `D` `W` `S` e `E`. Na tela inicial há um teste
  só com o teclado, sem câmera.

## Regras
- **Trilho único** com **fileiras** de desafios, uma ação por fileira:
  | Desafio | O que fazer | Efeito |
  |---|---|---|
  | Tábua pendurada, morcegos | agachar | passou: +1; bateu: −2 (mínimo 0), o carrinho chacoalha e fica 1,5 s devagar, sem bater de novo nesse tempo |
  | Pedras no trilho (seta verde) | pular | passou: +1, e uma estrela no alto do pulo; bateu: igual acima |
  | Cristais pendurados (2 por fileira) | braços para cima (pulando também alcança) | +2 cada um; perdeu: nada acontece |
- **Ensino:** a 1ª fileira é de cristais, a 2ª de pular e a 3ª de agachar, em
  todos os níveis.
- **Aviso:** antes de cada desafio, um ícone grande pisca no alto da tela de cada
  jogador (agachar, pular, braços para cima, lados), com antecedência fixa por
  nível (abaixo). As tábuas são listradas de amarelo e preto, e as pedras têm a
  seta verde da Aventura.
- **Bifurcações:** de tempos em tempos, o trilho se divide em dois túneis
  separados por uma rocha. Um deles é o **túnel rico** (cristais brilhando na
  entrada, mais uma estrela grande), e o outro tem só uma fileira de estrelas.
  Inclinar-se escolhe o túnel até 1 m antes da divisão. **Sem inclinar, o carrinho
  vai pelo túnel simples**: nunca há castigo, só a chance de ganhar mais. Os túneis
  não têm obstáculos e se juntam de novo no fim.
- **Pista justa:** sempre uma ação de cada vez; nenhum desafio aparece perto da
  bifurcação; o intervalo entre fileiras nunca é menor que o tempo de aviso.

## Pontos
| Evento | Pontos |
|---|---|
| Estrela | +1 |
| Estrela grande (túnel rico) | +5 |
| Cristal | +2 |
| Passou por um obstáculo | +1 |
| Bateu | −2 (nunca abaixo de 0) |

## 2 jogadores
Tela dividida ao meio, cada um no seu carrinho e com a mesma caverna (mesma semente).
Cada um escolhe o seu túnel.

## Dificuldade (do começo ao fim da rodada)
| | Fácil | Médio | Difícil |
|---|---|---|---|
| Velocidade (m/s no jogo) | 8–10,5 | 9,5–13 | 11–15,5 |
| Tempo entre fileiras (s) | 2,9–2,3 | 2,3–1,7 | 1,9–1,35 |
| Aviso antes do desafio (s) | 1,6 | 1,2 | 1,0 |
| Chance de agachar / pular | 22% / 30% | 32% / 32% | 36% / 34% |
| Fileiras entre bifurcações | 4 | 4 | 3 |

No fácil, agachar aparece menos e com o aviso mais longo (decisão do responsável:
agachar é central neste jogo, então vale em todos os níveis).

## Estrelas
| 2 estrelas | 3 estrelas | Origem |
|---|---|---|
| 35/min | 70/min | simulação das regras (`course.ts`, 60 s): sem se mexer, 5 (fácil) a 17 (difícil) por minuto; acertando tudo, 85 (fácil) a 129 (difícil). Falta medir com crianças |

## Sem leitura
- Ícone `cave` (carrinho de mina) e animação do cartão: carrinho nos trilhos, a
  criança agacha sob a tábua e levanta os braços para o cristal.
- Ícones de aviso: `duck` e `lean` (novos), `jump`, `armsUp`. A telinha da câmera
  também mostra `duck` ou `armsUp` enquanto o corpo está fazendo isso.
- Telinha da câmera com as três zonas, como na Aventura.
- Sons: cristal (sino agudo), agachar (sopro descendo), túnel rico (fanfarrinha),
  além dos sons da Aventura (estrela, pulo, aterrissagem, batida).

## Critério de pronto
- [x] Registrado em `src/games/index.ts`, `index.html` e no índice do PRD §5.
- [x] Funciona com o teclado, em 1 jogador (teste automático com Chromium headless).
- [ ] 2 jogadores e modo personagens, com câmera.
- [ ] Criança de 5 anos pontua no fácil sem ajuda de adulto.
- [ ] Agachar não é confundido com pulo nem com olhar para baixo (teste com câmera).
- [ ] Testes unitários da lógica pura (F8).
- [ ] fps medido num notebook fraco (F8).

## Decisões e notas de teste
- 2026-12-18: decisões do responsável: bifurcações (e não 3 trilhos), movimentos
  agachar + braços + pular, tela dividida em 2P, agachar também no fácil, 6º cartão
  do menu.
- A detecção de agachar fica no `BodyControl` comum e serve também para a F9 da
  Aventura.
