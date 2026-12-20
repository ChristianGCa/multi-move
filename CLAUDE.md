# CLAUDE.md — MultiMove

Jogo web de movimento corporal via webcam para crianças de 5–10 anos.
A especificação completa está em `docs/PRD.md`: leia antes de implementar qualquer coisa.
Cada minijogo tem a sua spec em `docs/games/<id>.md` (índice no PRD §5); leia a do jogo
que for mexer.

## Regras do projeto
- Idioma da interface: pt-BR. Código e nomes de arquivos em inglês.
- Vite + TypeScript + Canvas 2D. Sem framework de UI, sem engine de jogo. Exceção: Three.js (WebGL) só para desenhar os personagens 3D do modo personagens (`src/avatar3d/`) e os minijogos Aventura (`src/games/adventure/`) e Caverna (`src/games/cave/`).
- Nenhum dado ou imagem sai do navegador: sem analytics, sem CDN de terceiros (MediaPipe self-hosted em `public/mediapipe/`).
- Medidas de jogo sempre relativas a `shoulderWidth` do jogador, nunca em pixels fixos.
- Sem game over, hitboxes generosas, toda instrução com ícone ou animação.
- Sem voz (nada de Web Speech API, que pode mandar texto para servidores). Sons sempre sintetizados com Web Audio.
- Implementar por fases (seção 11 do PRD); cada fase deve rodar com `npm run dev` antes de seguir.
- Minijogo novo: primeiro a spec (`docs/games/_TEMPLATE.md`) e a entrada no índice do PRD §5;
  depois o código. Propostas com "Perguntas abertas" são resolvidas com o usuário antes.
- Mudou uma regra, número ou limite de estrelas no código? Atualize o doc do jogo no mesmo commit.
- Lógica pura (regras, detecção, colisão) separada do desenho e coberta por testes Vitest
  (a partir da F8). Testes nunca acessam a rede.
