# Imite! (`mimic`)

- **Status:** pronto (depois do MVP original)
- **Pasta:** `src/games/mimic/` (`MimicGame.ts`, `poses.ts`, `figure.ts`)
- **Categoria:** mãos

## Ideia
Aparece uma pose de braços, e a criança a copia.

## Regras
- A pose aparece num cartão com um boneco (`figure.ts`) e o nome dela, e os braços
  pedidos são desenhados em volta do corpo da criança. Cada braço fica verde quando acerta.
- **Acerto:** compara a direção do braço e do antebraço, não a posição, então
  funciona com criança de qualquer tamanho. Em `poses.ts`, cada braço é a direção do
  ombro ao cotovelo e do cotovelo ao pulso, em graus (0 = para fora, 90 = para cima,
  −90 = para baixo, 180 = para dentro do corpo). Mãos perto do corpo (cintura,
  cabeça) têm folga 1,5× maior, porque o detector erra mais o antebraço, mas o
  cotovelo precisa estar dobrado.

## Pontos
2 por pose, +1 se for rápida. Se o tempo acabar com um braço certo: +1. Nada tira pontos.

## 2 jogadores
A mesma pose para os dois. Se ambos acertam, +1 para cada um e uma fanfarra.

## Dificuldade
O médio inclui poses com um braço diferente do outro, e o difícil, poses como
espantalho, Egito e bule.

| | Fácil | Médio | Difícil |
|---|---|---|---|
| Poses | 5 | 8 | 11 |
| Erro aceito | 38° | 31° | 25° |
| Segurar (s) | 0,6 | 0,8 | 1,0 |
| Tempo por pose (s) | 9 | 7 | 5,5 |

## Estrelas
| 2 estrelas | 3 estrelas | Origem |
|---|---|---|
| 10/min | 20/min | estimativa: uma pose a cada ~5 s, valendo 2 ou 3 pontos |
