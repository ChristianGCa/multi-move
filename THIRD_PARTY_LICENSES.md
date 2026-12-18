# Licenças de terceiros

O código do MultiMove é MIT ([`LICENSE`](LICENSE)). Estes componentes de terceiros vão
junto com o jogo:

| Componente | Uso | Licença | Onde |
|---|---|---|---|
| [MediaPipe Tasks Vision](https://github.com/google-ai-edge/mediapipe) (`@mediapipe/tasks-vision`) e o modelo Pose Landmarker | detecção de pose, no navegador | Apache 2.0 | `node_modules/@mediapipe/tasks-vision`, copiado para `public/mediapipe/` |
| [Three.js](https://threejs.org) | personagens 3D do modo personagens e minijogo Aventura | MIT | `node_modules/three` |
| [Press Start 2P](https://fonts.google.com/specimen/Press+Start+2P), de CodeMan38 | pixel font de títulos e números | SIL Open Font License 1.1 | `src/theme/fonts/` (texto da licença em `src/theme/fonts/OFL.txt`) |

O texto completo das licenças é reunido em `public/licenses.txt` por
`scripts/build-licenses.mjs` e publicado com o jogo. Ao incluir um componente
novo, acrescente-o à tabela e a esse script.

**MediaPipe fixo na 0.10.35:** é a última versão do pacote npm sem envio de
métricas para o Google ([#6407](https://github.com/google-ai-edge/mediapipe/issues/6407)).
Não atualize para a 1.x sem conferir isso. Esse pacote não traz o arquivo de
licença; `third_party/mediapipe/LICENSE` é o do repositório oficial, na mesma
versão.

Todos os sons e músicas são sintetizados em código (Web Audio), e todos os
desenhos, sprites e personagens foram feitos para o projeto.
