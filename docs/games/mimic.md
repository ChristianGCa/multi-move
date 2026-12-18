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
  cabeça) têm folga 1,3× maior, porque o detector erra mais o antebraço, mas o
  cotovelo precisa estar dobrado.
- **Sorteio sem repetir o parecido:** a próxima pose nunca é a mesma nem uma
  parecida com a anterior. "Parecida" é a soma das diferenças de ângulo dos dois
  braços (braço + antebraço, comparando também com a versão espelhada) de até 200°
  (`poseDistance` e `SIMILAR_POSE` em `poses.ts`). Ex.: Oi! e Bule (80°), Oi! e
  Foguete (85°), Egito e Bule (90°) não saem uma depois da outra. Na simulação de
  500 sorteios por nível, a menor distância entre poses seguidas foi 240°.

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
| Erro aceito | 28° | 24° | 20° |
| Segurar (s) | 0,9 | 1,0 | 1,1 |
| Tempo por pose (s) | 9 | 7 | 5,5 |

## Decisões e notas de teste
- 2026-12-18: no teste (fácil), uma pose mal feita já passava com 38° de erro e
  0,6 s. Ficou mais rígido: 28° e 0,9 s no fácil (e os outros níveis junto), folga
  das mãos perto do corpo de 1,5× para 1,3×. Poses parecidas não saem seguidas.
  As estrelas (abaixo) podem precisar baixar: conferir num teste.

## Estrelas
| 2 estrelas | 3 estrelas | Origem |
|---|---|---|
| 10/min | 20/min | estimativa: uma pose a cada ~5 s, valendo 2 ou 3 pontos |
