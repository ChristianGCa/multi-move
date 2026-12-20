# Desvia! (`dodge`)

- **Status:** pronto (F4)
- **Pasta:** `src/games/dodge/` (`DodgeGame.ts`, `sprites.ts`, `bonk.ts`)
- **Categoria:** corpo

## Ideia
Blocos pixelados caem do céu, e a criança vai para os lados para desviar. Estrelas
também caem, e pegá-las com a cabeça ou com as mãos dá pontos.

## Controles
- **Hitbox do jogador:** um **círculo do tamanho da cabeça** (os ombros não contam).
  O raio é medido pelo rosto (orelhas, olhos ou, na falta deles, os ombros) e
  estabilizado pelo `HeadTracker` (`src/pose/head.ts`): mediana de 1 s e mudanças
  menores que 7% ignoradas, então ele só muda quando a criança chega perto ou se
  afasta. Movimento **contínuo**, sem faixas fixas.
- **Mãos:** `Hands`, hitbox de 0,2 SW (só para pegar estrelas).

## Regras
- **Objetos:**
  | Objeto | Efeito |
  |---|---|
  | Bloco/pedra (com carinha emburrada: para desviar, não para dar medo) | se acertar: pisca, "bonk" (animação de desenho animado: POW!, galo, estrelinhas), −2 pontos (mínimo 0) e 1 s de invencibilidade |
  | Estrela | +1 ponto |
  | Estrela grande (rara) | +5 pontos |
- **Sinal prévio:** antes de cair, o bloco **entra devagar pelo topo** até mostrar
  75% dele, balançando cada vez mais rápido, com uma setinha piscando embaixo:
  1,5 s no fácil, 1,2 s no médio e 0,95 s no difícil (nunca menos de 0,8 s).
- **Queda suave:** depois do aviso, o bloco começa devagar e acelera até a
  velocidade de queda em 0,7 s.
- **Queda justa:** um bloco só cai se a criança conseguir sair de baixo de todos
  andando devagar (1,2 SW/s) antes de cada um chegar na cabeça.
- **Colisão justa:** só 70% do bloco desenhado conta na colisão. Para as estrelas,
  a cabeça ganha a folga do tamanho da estrela e as mãos usam a hitbox de 0,2 SW.
- **Área de queda:** só na faixa horizontal que o jogador alcança andando
  (`homeX` ± 1,5 SW em 2P; a tela inteira em 1P).

## Pontos
Estrelas, mais 1 ponto a cada 5 s sem ser atingido.

## 2 jogadores
A tela é dividida ao meio por uma linha pontilhada, e cada um tem a sua chuva. Se um
jogador cruza o meio, aparece o aviso "Volte para o seu lado".

## Dificuldade
A velocidade de queda e a frequência sobem ao longo da rodada. O nível escolhido
define o começo e o teto da curva, além do tempo do aviso (acima).

| | Fácil | Médio | Difícil |
|---|---|---|---|
| Velocidade máxima de queda (SW/s, começo–fim) | 1,25–2,0 | 1,8–2,8 | 2,4–3,7 |
| Intervalo entre blocos (s, começo–fim) | 1,9–1,2 | 1,45–0,85 | 1,1–0,62 |
| Aviso (s) | 1,5 | 1,2 | 0,95 |

Simulação (criança parada com a cabeça a 150 px num frame de 480 px): do bloco
aparecer até chegar na cabeça, ~2,4 s no fácil, ~1,9 s no médio e ~1,6 s no
difícil. Fugindo a 1,2 SW/s, nenhuma batida em nenhum nível.

## Decisões e notas de teste
- 2026-12-18: no teste (fácil), os blocos caíam rápido demais. Agora eles aparecem
  devagar no topo e aceleram suavemente; velocidades ~20% menores, blocos mais
  espaçados e aviso mais longo. Falta conferir com crianças.

## Estrelas
| 2 estrelas | 3 estrelas | Origem |
|---|---|---|
| 8/min | 16/min | estimativa: ~30 estrelas caindo por minuto + 1 ponto a cada 5 s |
