# Voa! (`fly`)

- **Status:** proposta (F11). Os valores abaixo são pontos de partida para o
  primeiro teste, não decisões medidas.
- **Pasta:** `src/games/fly/`
- **Categoria:** corpo

## Ideia
Bater os braços faz um passarinho pixelado subir; inclinar o corpo muda a direção.
Ele voa entre nuvens pegando estrelas. Traz um movimento que nenhum outro jogo
pede: o bater de braços.

## Controles
- **Bater asas:** os dois pulsos descem juntos, de acima dos ombros para abaixo
  deles, depressa. Cada batida é um impulso para cima. Um braço só dá meio impulso
  (em dúvida, a criança ganha).
- **Direção:** inclinar ou andar para o lado, medido nos ombros a partir de `homeX`,
  como na Aventura. Contínuo, sem faixas.
- **Gravidade suave:** sem bater, o passarinho desce devagar e pousa numa nuvem no
  fundo da tela. **Nunca cai para fora** (sem game over).
- **Teclado:** `↑` bate as asas, `←` `→` mudam a direção (P2: `W`, `A`, `D`).

## Regras
- Estrelas em fileiras ou arcos, que mostram o caminho. Estrela grande rara no alto,
  para recompensar quem bate os braços com mais força.
- Obstáculos (a decidir no teste): nuvens de chuva que só atordoam por um instante
  (passarinho molhado, 1 s mais lento, sem tirar pontos), ou nenhum no fácil.
- A tela anda sozinha para a direita (rolagem lateral) **ou** as estrelas sobem pela
  tela, como no Desvia! ao contrário. A escolha sai do protótipo.

## Pontos
| Evento | Pontos |
|---|---|
| Estrela | +1 |
| Estrela grande | +5 |

## 2 jogadores
Tela dividida ao meio, um passarinho na cor de cada jogador.

## Dificuldade
Sugestão: no fácil, gravidade mais fraca e estrelas mais baixas; no difícil, estrelas
mais altas e espalhadas.

## Perguntas abertas
- Bater os braços cansa: a rodada de 60 s é demais? Talvez com pausas de planar.
- A detecção do bater confunde com levantar os braços para comemorar?
- Com câmera baixa de notebook, os pulsos acima da cabeça saem do quadro?
