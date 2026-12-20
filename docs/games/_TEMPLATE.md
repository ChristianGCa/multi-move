# Nome do minijogo (`id`)

> Modelo de especificação. Copie para `docs/games/<id>.md` e preencha **antes**
> de escrever código. Regras gerais: `docs/PRD.md` §2 (princípios) e §5 (regras
> comuns). Nada aqui pode contrariar o PRD; se precisar, mude o PRD primeiro.

- **Status:** proposta | em implementação | pronto
- **Pasta:** `src/games/<id>/`
- **Categoria** (para a trilha, PRD §5.3): mãos | corpo | parar

## Ideia
Uma ou duas frases: o que a criança faz e o que acontece na tela.

## Controles
- **Corpo:** quais landmarks, o movimento e os limites, **sempre em SW**.
  Explique o que *não* conta (para evitar falsos acertos).
- **Teclado** (opcional, para testar sem câmera): teclas do P1 e do P2.

## Regras
- Objetos ou alvos, onde surgem (sempre dentro do alcance: `reachBox` ou `homeX`).
- Hitboxes: tamanho em SW e folga (em dúvida, a criança ganha).
- Sinal antes de qualquer coisa que exija reação (tempo mínimo em segundos).

## Pontos
| Evento | Pontos |
|---|---|
| … | … |

Nunca abaixo de zero. Errar tira pontos ou atordoa por um instante, nunca encerra.

## 2 jogadores
Lados separados ou espaço compartilhado? O que acontece se um invade o lado do outro?
Existe bônus cooperativo?

## Dificuldade
| | Fácil | Médio | Difícil |
|---|---|---|---|
| … | | | |

## Estrelas
Limites em pontos por minuto (`perMinute` em `src/games/index.ts`).
Origem: **estimativa** até ser medido (PRD §5.4). Ao medir, anote data, número de
crianças e idades.

| 2 estrelas | 3 estrelas | Origem |
|---|---|---|
| … | … | estimativa |

## Sem leitura
- Ícone do cartão (`src/ui/icons.ts`) e animação em loop (`src/ui/screens/select.ts`).
- Frase de `intro` (para o adulto) e o que a criança vê para entender sozinha.
- Sons: acerto, erro, avisos (sintetizados em `src/core/audio.ts`).

## Arquivos
Separar a lógica pura (regras, detecção, colisão) do desenho, para ser testável
com Vitest (PRD §9).

## Critério de pronto
- [ ] Criança de 5 anos pontua no fácil sem ajuda de adulto.
- [ ] Funciona com 1 e 2 jogadores, no modo câmera e no modo personagens.
- [ ] Testes unitários da lógica pura passando.
- [ ] fps medido num notebook fraco e anotado aqui.
- [ ] Registrado em `src/games/index.ts`, `index.html` e no índice do PRD §5.

## Decisões e notas de teste
Registre aqui o que mudou depois de testar e por quê.
