# MultiMove — Especificação do Produto (PRD)

> Documento-fonte para gerar o jogo com Claude Code.
> Versão 0.12 — 2026-12-18 (sair da partida, dicas de captação, teclas de depuração)

## 1. Visão

Jogo web, gratuito e de código aberto, em que crianças de **5 a 10 anos** jogam
com o **corpo inteiro** na frente da webcam do computador. Usado **em casa**
(notebook) e **na escola** (computador ligado a um projetor ou TV).

- Objetivo: **diversão e movimento**. Não é educativo.
- Até **2 jogadores ao mesmo tempo**.
- Estética **retrô** (pixel art, som 8-bit) desenhada **por cima da imagem real
  da câmera**: a criança se vê, com o ambiente, e os elementos do jogo aparecem
  em volta dela.
- Idioma: **português (pt-BR)**.
- Plataforma: **somente computador** (Chrome, Edge, Firefox recentes). Celular e
  tablet ficam fora do escopo.

## 2. Princípios de design (valem para tudo)

1. **Não depender de leitura.** Toda instrução tem ícone ou animação, e um
   som sintetizado chama a atenção para os avisos. O texto é apoio para o
   adulto. Sem voz: a Web Speech API pode mandar o texto para servidores.
2. **Sem game over.** Errar tira pontos ou atordoa por um instante. A partida
   sempre termina com uma tela de comemoração.
3. **Rodadas curtas:** 60 s por padrão (configurável: 45, 60 ou 90).
4. **Detecção generosa.** Hitboxes maiores que o desenho; em dúvida, a criança
   ganha o ponto.
5. **Feedback imediato** em todo acerto: som, partículas e número subindo.
6. **Privacidade:** o vídeo **nunca sai do computador**. Sem servidor, sem
   analytics, sem cookies de terceiros. O MediaPipe 1.x manda métricas de uso
   para o Google, sem opção para desligar: por isso ele fica fixo na 0.10.35, o
   build falha se a telemetria voltar, e uma CSP bloqueia qualquer conexão para
   fora do site. Isso aparece escrito na tela inicial
   (para pais e escolas).

## 3. Escopo do MVP

Incluído:
- Tela inicial, configurações, calibração, seleção de 1 ou 2 jogadores.
- Minijogo **Bolhas**.
- Minijogo **Desvia!**
- Minijogos **Estátua!** e **Imite!** (incluídos depois do MVP original).
- Minijogos **Aventura** e **Caverna**, em 3D (incluídos depois do MVP original).
- Tela de resultado.
- Configurações salvas no `localStorage`.
- **Modo personagens** (seção 7.1): no lugar da imagem da câmera, um cenário
  pixelado com um personagem seguindo o corpo de cada criança.

Próximas versões (roteiro na seção 11): testes automatizados e medição de
desempenho, agachar na Aventura, trilha de minijogos (§5.3), minijogos Voa! e
Defende!.

Fora do escopo por enquanto: outros idiomas, celular/tablet.

## 4. Fluxo de telas

```
Início ──► Jogadores (1 ou 2) ──► Calibração ──► Escolha do minijogo
   ▲                                                    │
   │                                                    ▼
   └──── Resultado ◄──── Contagem 3-2-1 ◄───────── Partida (60 s)
                │
                └──► "Jogar de novo" (mesmo jogo, sem recalibrar)
```

### 4.1 Início
- Logo, botão **Jogar** e ícone de engrenagem (configurações).
- Aviso curto: "A câmera é usada só neste computador. Nenhuma imagem é enviada."
- Aviso de segurança com ícone: "Deixe espaço livre em volta".
- Pede permissão da câmera ao clicar em Jogar (não antes). A câmera desliga ao
  voltar para o início e quando a aba fica escondida por mais de 10 s (religa
  quando ela volta).

### 4.2 Jogadores
- Dois botões grandes: 1 jogador / 2 jogadores.

### 4.3 Calibração
- Câmera espelhada em tela cheia com **silhuetas tracejadas**: uma no centro
  (1P) ou uma em cada metade (2P).
- Instrução: "Fique dentro do desenho e levante os braços!"
- Passa quando cada jogador fica **1,5 s** com a pose de braços para cima,
  com ombros, cotovelos, pulsos e nariz visíveis e confiança acima de 0,6.
- Mede e guarda, por jogador:
  - `shoulderWidth`: distância entre os ombros, a unidade de escala de tudo;
  - `reachBox`: área que as mãos alcançam (braços para cima e abertos);
  - `homeX`: posição horizontal de repouso.
- Diagnósticos com ícone, texto e som de aviso:
  - **Muito perto** (ombros ocupam mais de 45% da largura): "Dê um passo para trás".
  - **Escuro** (luminância média baixa): "Acenda a luz".
  - **Ninguém detectado** por 5 s: dica com desenho da distância (~2 m).
- Funciona **só com a parte de cima do corpo**, porque os minijogos
  não precisam de pernas. Isso resolve salas pequenas e câmeras baixas de notebook.

### 4.4 Escolha do minijogo
- Seis cartões (grade 3×2) com animação em loop: Bolhas, Desvia!, Estátua!,
  Imite!, Aventura e Caverna. Teclas `1` a `6`.
- **Limite: grade 3×2, no máximo 6 cartões numa tela.** O menu está cheio: o 6º
  lugar, antes reservado para a Trilha, ficou com a Caverna (decisão do
  responsável). Antes de entrar a **Trilha** (F10) ou outro jogo (Voa!,
  Defende!), é preciso decidir como o menu cresce, sem cartões menores que as
  duas mãos.
- Selecionáveis com mouse/teclado **e** com gesto: manter **as duas mãos** sobre
  o cartão por 1,5 s (anel de progresso em volta das mãos). Assim a criança
  escolhe sozinha, e um braço passando por cima não escolhe nada. Com uma mão só,
  aparecem duas mãozinhas acima do cursor, com um som de aviso.
- Ao abrir cada tela, o gesto só vale depois de 1,5 s (tempo de ver e pensar).
- Cartões médios (até ~300 px), centralizados e bem separados: cabem as duas
  mãos, mas não ocupam a tela. O vão entre eles é maior que a margem do gesto.

### 4.5 Partida
- HUD mínimo: tempo (barra que esvazia, não só número) e placar de cada jogador
  na cor dele.
- Tecla **Espaço** ou **P** pausa; **Esc** sai do jogo e volta à escolha de jogo
  (atalhos do adulto ou professor).
- Se um jogador sai do quadro por mais de 2 s: pausa automática e "Volte para o
  seu lugar!". Volta sozinha quando todos ficam 1 s no quadro.
- **Desistir:** na pausa aparecem dois botões grandes nas laterais, **Continuar**
  e **Sair do jogo**, escolhidos com as duas mãos (como nos menus) ou com o
  mouse. Na pausa automática, só **Sair do jogo** (continuar é sozinho). Se
  **ninguém** aparece na câmera por 10 s, a partida acaba sozinha e volta à
  escolha de jogo; o aviso mostra a contagem. Desistir não mostra resultado.
- **Dicas de captação:** quando a câmera vê mal um jogador por 1,5 s, aparece um
  aviso pequeno na metade dele da tela, com ícone, som de aviso e a cor dele
  (`src/ui/trackingHints.ts`). Some 1,5 s depois de resolvido (fica no mínimo
  2 s):
  | Situação | Aviso |
  |---|---|
  | Ombros 1,45× maiores que na calibração, ou mais de 45% da imagem | "Dê um passo para trás." |
  | Ombros 0,65× menores que na calibração, ou menos de 7% da imagem | "Chegue um pouco mais perto." |
  | Topo da cabeça (nariz − 0,6 SW) acima da imagem | "Afaste-se um pouco: a cabeça saiu da tela." |
  | Meio do corpo a menos de 10% da borda (em 2P, só a borda de fora) | "Vá mais para o meio." |
  | Luminância média abaixo de 45 (um aviso só, para todos) | "Está escuro. Acenda a luz!" |
- **Teclas de depuração** (configuração `debugKeys`): um quadro no lado direito
  mostra as teclas e o valor atual de cada coisa (no meio, durante a pausa):
  `R` reinicia, `F` termina agora, `[` `]` tiram ou põem 10 s, `N` troca a
  dificuldade (e reinicia), `G` câmera/personagens, `C` e `V` trocam o
  personagem de cada jogador, `B` fundo, `K` esqueleto, `H` áreas de colisão,
  `J` painel técnico, `L` liga/desliga a pausa ao sair do quadro (para testar
  sozinho) e `I` esconde o quadro. As mudanças ficam salvas como nas
  configurações. Nenhuma dessas letras é usada pelos minijogos.

### 4.6 Resultado
- Placar animado, de 1 a 3 estrelas por jogador e confete.
- Em 2P, o padrão é **cooperativo**: mostra a soma do time. O modo competitivo
  pode ser ligado nas configurações.
- Botões (mouse ou gesto): Jogar de novo / Trocar jogo.

## 5. Minijogos

Cada minijogo tem uma especificação própria em `docs/games/<id>.md`, com regras,
dificuldade, estrelas e notas de teste. Um minijogo novo começa copiando
[`docs/games/_TEMPLATE.md`](games/_TEMPLATE.md) e preenchendo a especificação
**antes** do código.

| # | Minijogo | `id` | Categoria | Status | Spec |
|---|---|---|---|---|---|
| 1 | Bolhas | `bubbles` | mãos | pronto | [bubbles.md](games/bubbles.md) |
| 2 | Desvia! | `dodge` | corpo | pronto | [dodge.md](games/dodge.md) |
| 3 | Estátua! | `statue` | parar | pronto | [statue.md](games/statue.md) |
| 4 | Imite! | `mimic` | mãos | pronto | [mimic.md](games/mimic.md) |
| 5 | Aventura | `adventure` | corpo | pronto (agachar na F9) | [adventure.md](games/adventure.md) |
| 6 | Caverna | `cave` | corpo | pronto (falta teste com câmera) | [cave.md](games/cave.md) |
| — | Voa! | `fly` | corpo | proposta (F11) | [fly.md](games/fly.md) |
| — | Defende! | `keeper` | mãos | proposta (F12) | [keeper.md](games/keeper.md) |

### 5.1 Regras comuns a todos os minijogos
- Toda medida é um múltiplo de `shoulderWidth` (SW) do jogador (`playerUnit` em
  `src/games/common/hands.ts`), para funcionar igual com a criança perto ou longe
  da câmera. A exceção são distâncias do mundo 3D da Aventura, em metros do jogo.
- **Mãos:** sempre `Hands` (`src/games/common/hands.ts`), com hitbox de 0,2 SW e
  colisão contínua. **Cabeça:** sempre `HeadTracker` (`src/pose/head.ts`).
- Nada surge fora do alcance: dentro do `reachBox` ou perto de `homeX`.
- Tudo que exige reação tem um sinal antes, de pelo menos 0,8 s (1,2 s no fácil).
- Errar tira pontos (nunca abaixo de zero) ou atordoa por um instante, e nunca
  encerra a partida.
- Funciona só com a parte de cima do corpo. Um movimento que precise de pernas é
  sempre opcional e nunca necessário para pontuar.
- 2P: os jogos usam lados separados (tela dividida) ou a mesma tarefa para os dois.
  O modo cooperativo/competitivo é só da tela de resultado.
- Feedback de acerto com `Effects` (`src/games/common/effects.ts`): partículas,
  "+N" e som.
- Teclado opcional para testar sem câmera: setas para o P1 e `WASD` para o P2.
- Funciona igual no modo câmera e no modo personagens.

### 5.2 Categorias
Cada minijogo tem uma categoria, usada para variar a trilha (§5.3):
- **mãos:** alcançar e tocar coisas em volta do corpo (Bolhas, Imite!, Defende!);
- **corpo:** deslocar o corpo inteiro para os lados, pular, agachar (Desvia!,
  Aventura, Caverna, Voa!);
- **parar:** controle e imobilidade (Estátua!).

### 5.3 Trilha (sequência de minijogos), prevista na F10
- Um cartão **Trilha** no menu. Ele sorteia **3 minijogos diferentes**, tentando
  um de cada categoria (com 2 categorias disponíveis, a terceira escolha não
  repete o jogo).
- Cada jogo dura **45 s**, qualquer que seja `roundSeconds`.
- Entre os jogos aparece uma tela curta com o próximo cartão animado e a contagem
  3-2-1. Não há recalibração.
- O placar soma os 3 jogos, e no final há **uma tela de resultado** com as
  estrelas da trilha (média das estrelas de cada jogo, arredondada para cima: sem
  castigo).
- Pausa, saída do quadro e `Esc` funcionam como numa partida comum. `Esc` encerra
  a trilha inteira.

### 5.4 Estrelas
- De 1 a 3. **1 estrela só por jogar**, nunca zero.
- Os limites de 2 e 3 estrelas são em pontos por minuto (`perMinute` em
  `src/games/index.ts`) e ficam escritos no doc de cada jogo, com a origem.
- Os limites atuais são **estimativas**. Eles devem ser medidos com o painel
  técnico (que vai mostrar pontos/min, F8), jogando com crianças reais: 2 estrelas
  ≈ o ritmo de uma criança de 5 anos no fácil, e 3 estrelas ≈ o de uma de 10 anos.
  Ao medir, anote no doc do jogo a data, quantas crianças jogaram e as idades.

## 6. Identificação de jogadores

- MediaPipe com `numPoses` igual ao número de jogadores. Medido na F0: procurar
  2 pessoas refaz a busca completa a cada quadro e derrubou a detecção de 27
  para 13 fps num notebook de entrada.
- **1P:** `numPoses: 1`. O MediaPipe segue a pessoa que já está rastreando, o que
  na prática ignora quem passa atrás.
- **2P:** P1 é a pose na metade esquerda da imagem espelhada e P2 a da metade
  direita. A atribuição segue a continuidade frame a frame (a pose mais próxima
  da posição anterior de cada jogador), para não trocar quando alguém se mexe.
- Uma terceira pessoa (professor passando) é ignorada: valem só as 2 poses mais
  próximas das posições conhecidas.
- **Limite de movimento** (contra o personagem "teletransportar"): seguindo um
  jogador, uma pose só é aceita a até 0,6 SW + 3,5 SW/s × o tempo sem pose. Se há
  uma pose sendo rejeitada por estar longe (outra pessoa, ou o detector grudou
  nela), esse limite não cresce; ela só é aceita se continuar por 1,5 s. Ombros
  crescendo 1,7× de um quadro para o outro também são rejeitados. Enquanto isso,
  o corpo fica parado no último lugar bom por até 1 s, e o detector recomeça a
  busca para reencontrar o jogador.
- Cores fixas: **P1 = laranja**, **P2 = azul-ciano** (bem distintas também para
  daltonismo). Um contorno da cor do jogador aparece em volta dele na câmera.

## 7. Estética retrô

- **Camadas:** vídeo da câmera em resolução normal (espelhado) e, por cima, um
  canvas do jogo em **baixa resolução interna (320×180)** escalado com
  `image-rendering: pixelated`. A criança fica nítida e o jogo fica pixelado.
- **Paleta própria** de 16 cores, definida em `src/theme/palette.ts`.
- **Moldura opcional "CRT":** scanlines leves e cantos arredondados (desligável).
- **Filtro retrô na câmera** (opcional, desligado por padrão): posterização ou
  pixelização leve do vídeo.
- **Fonte:** pixel font com licença OFL, "Press Start 2P", só para títulos e
  números (`src/theme/fonts/`, self-hosted). O texto de apoio para o adulto fica
  na monoespaçada do sistema, mais legível.
- **Sprites:** desenhados em código ou em PNGs pequenos feitos para o projeto.
  Nenhum asset de jogo existente.
- **Som:** efeitos e música **sintetizados com Web Audio** (osciladores de onda
  quadrada e triangular), sem arquivos de áudio de terceiros. Tem botão de mudo
  (canto da tela, tecla M, salvo nas configurações).
  - Música: uma calma nos menus e uma animada na partida, que acelera nos últimos
    10 s e para durante a pausa. No resultado, fanfarra e depois a de menu.
  - Efeitos: gesto (mão chegou num botão, escolheu), contagem, jogador calibrado,
    acertos e erros dos minijogos, tique de relógio nos últimos 5 s, apito no fim,
    pontos subindo e cada estrela no resultado.
  - Sem voz. Se um dia fizer falta, só com áudios gravados para o projeto.

### 7.1 Modo personagens

- Liga-se nas configurações (`view`). A criança **não aparece**: a tela mostra um
  cenário retrô (céu noturno, lua, morros, grama) e um personagem **3D** por
  jogador que copia os movimentos dela.
- Útil quando a escola ou a família prefere não exibir a imagem das crianças
  (no projetor, por exemplo) e quando a sala tem muita bagunça no fundo.
- Personagens 3D com **Three.js** (WebGL), montados em código com formas simples
  (esferas, cilindros, cones, caixas), sem modelos de terceiros. Sombreamento
  "toon" em 3 tons, desenhados em **resolução normal** (com antisserrilhado) por
  cima do cenário pixelado: no teste, os personagens pixelados ficaram sem
  feições legíveis.
- O tamanho do personagem (cabeça, grossura de braços, pernas e tronco) vem da
  mesma medida estável da cabeça: cresce quando a criança chega perto, mas não
  fica "pulsando" quando uma orelha some ou ela vira de lado.
- O personagem segue os landmarks: a cabeça vira para onde a criança olha e
  inclina junto; o tronco gira com a profundidade dos ombros; braços e mãos
  seguem os dela. Pernas aparecem quando estão visíveis; senão viram perninhas
  curtas.
- Olhos piscam sozinhos; com os braços para cima o personagem comemora (olhos
  "^^" e uma reação própria: dentões, língua, bico abrindo, luzes).
- Personagens: **Pocotó** (cavalo), **Totó** (cachorro), **Miau** (gato),
  **Robô**, **Bip** (robô ciclope de antenas), **Penosa** (galinha) e **Ursão**
  (urso). Os animais vestem camiseta na cor do jogador; os robôs têm luzes e
  painéis nessa cor.
- Sem WebGL, volta para a imagem da câmera.
- Os minijogos funcionam igual nos dois modos: só muda o que é desenhado embaixo.

## 8. Configurações (salvas em `localStorage`)

| Chave | Opções | Padrão |
|---|---|---|
| `difficulty` | fácil / médio / difícil | fácil |
| `roundSeconds` | 45 / 60 / 90 | 60 |
| `twoPlayerMode` | cooperativo / competitivo | cooperativo |
| `volume` | 0–100 | 70 |
| `muted` | sim / não (botão de mudo: música e efeitos) | não |
| `cameraId` | lista de câmeras disponíveis | padrão do sistema |
| `mirror` | sim / não | sim |
| `view` | câmera / personagens | câmera |
| `characters` | personagem de cada jogador (Pocotó, Totó, Miau, Robô, Bip, Penosa, Ursão) | Totó, Penosa |
| `crtFrame` | sim / não | sim |
| `retroCameraFilter` | sim / não | não |
| `modelQuality` | leve / completo | leve |
| `debugSkeleton` | sim / não (desenha os landmarks) | não |
| `debugPanel` | sim / não (painel técnico: fps, detector, jogadores) | não |
| `debugHitboxes` | sim / não (áreas de colisão dos minijogos, em verde) | não |
| `debugKeys` | sim / não (teclas de depuração na partida, com quadro; §4.5) | não |
| `showBackground` | sim / não (imagem da câmera ou cenário) | sim |
| `showCharacters` | sim / não (personagens 3D no modo personagens) | sim |
| `showHandMarkers` | sim / não (círculos onde as mãos "pegam") | sim |

## 9. Arquitetura técnica

- **Stack:** Vite + TypeScript, Canvas 2D, sem framework de UI. Three.js só
  para os personagens 3D (seção 7.1), a Aventura e a Caverna (`docs/games/`). Não usar engine
  de jogo no MVP; um game loop próprio com `requestAnimationFrame` basta.
- **Pose:** `@mediapipe/tasks-vision` (PoseLandmarker), modo `VIDEO`, GPU
  delegate com fallback para CPU. Os arquivos **wasm e `.task` do modelo ficam no
  próprio repositório** (`public/mediapipe/`), sem CDN de terceiros. Isso
  funciona offline depois do primeiro carregamento e reforça a privacidade.
- **Suavização:** filtro One Euro nos landmarks, para reduzir tremedeira sem
  atraso perceptível.
- **Desacoplamento:** a detecção roda no ritmo que conseguir (alvo de 30 fps); o
  jogo renderiza a 60 fps interpolando a última pose.
- **Estrutura sugerida:**
  ```
  src/
    main.ts
    core/        loop, input (pose → jogadores), state machine de telas, audio, music
    pose/        PoseLandmarker wrapper, one-euro filter, player tracking, calibration
    games/
      bubbles/
      dodge/
      statue/
      mimic/
      adventure/
      cave/
      common/    Hands (mãos + colisão contínua), BodyControl (lados, pulo, agachar, braços), Effects, debug
      Game.ts    interfaces Game, GameEnv e GameInfo
      index.ts   registro dos minijogos (nome, intro, ícone, estrelas)
    ui/          telas: start, players, calibration, select, result, settings
    avatar/      modo personagens: rig (pose → personagem), cenário, camada pixelada
    avatar3d/    personagens 3D (Three.js): boneco articulado e os personagens
    theme/       palette, fonts, sprites
    settings.ts  load/save localStorage
  public/mediapipe/
  docs/PRD.md
  docs/games/    uma spec por minijogo + _TEMPLATE.md
  ```
- **Interface dos minijogos** (`src/games/Game.ts`): a tela de partida cuida do
  tempo, da pausa, do placar e do resultado; o jogo cuida só das próprias regras.
  - `GameInfo`: `id`, `name`, `intro` (frase para o adulto), `icon`,
    `preload?()` (chamado durante a contagem), `create(env)` e
    `stars(score, seconds)`, que retorna 1, 2 ou 3.
  - `GameEnv` (o que o jogo recebe): `players` calibrados, `frame` (tamanho do
    frame da câmera, a coordenada dos corpos), `visible()` (parte do frame na
    tela), `settings`, `sfx`, `music(on)` e `keyboard` (teste sem câmera).
  - `Game`: `update(dt, now)` (dt em ms, só com a partida rodando), `render(ctx,
    view, now)`, `onKey?(e)` e `scores` (um por jogador, na ordem de `players`).
- **Adicionar um minijogo:**
  1. escrever `docs/games/<id>.md` a partir do `_TEMPLATE.md` e incluir no índice
     do §5;
  2. criar `src/games/<id>/` implementando `Game`, com a lógica pura (regras,
     detecção, colisão) em arquivos separados do desenho;
  3. registrar em `GameId` e em `src/games/index.ts`, criar o ícone em
     `src/ui/icons.ts` e o cartão em `index.html`, com a animação em
     `src/ui/screens/select.ts`;
  4. escrever os testes unitários da lógica pura e medir o fps (abaixo).
- **Testes (a partir da F8):** Vitest, rodando com `npm test`, para a lógica pura:
  geração de pista justa, detecção de pulo/agachar, colisões, imobilidade, acerto
  de pose, estrelas. Sem testes de tela nem de câmera. Os testes não acessam a
  rede. Todo código novo de regras vem com teste.
- **Medição de desempenho (a partir da F8):** o painel técnico mostra o fps de
  detecção e o de desenho e os pontos por minuto da partida atual. Cada minijogo
  anota no seu doc o fps medido num notebook fraco.
- **Desempenho:** precisa rodar a 30 fps de detecção em um notebook comum de
  ~5 anos atrás com o modelo `lite` e a câmera em 640×480, **com qualquer
  minijogo aberto**, incluindo os em 3D. O desenho não pode derrubar a detecção.
- **Erros tratados com tela amigável:** câmera negada, câmera em uso por outro
  app, sem câmera, WebGL indisponível (o MediaPipe precisa dele mesmo na CPU),
  navegador não suportado, detector que não carrega ou para, e câmera
  desconectada durante o jogo. Cada um tem ícone, som de
  aviso, explicação para o adulto, "Tentar de novo" (continua de onde parou)
  e "Início".

## 10. Distribuição e código aberto

- Site estático (`npm run build` gera `dist/`), servido em HTTPS, exigido para a
  câmera. Onde hospedar ainda será decidido.
- Licença do código: **MIT**. Licenças de terceiros (MediaPipe: Apache 2.0;
  Three.js: MIT; fonte: OFL) listadas em `THIRD_PARTY_LICENSES.md`.
- README com: como jogar, requisitos (espaço, luz, distância), como rodar
  localmente (`npm i && npm run dev`) e como criar um minijogo novo.

## 11. Fases de entrega (para o Claude Code)

| Fase | Entrega | Critério de pronto |
|---|---|---|
| **F0** | Projeto Vite+TS, câmera espelhada, PoseLandmarker com esqueleto de debug | esqueleto acompanha o corpo a ≥ 25 fps |
| **F1** | Tracking de 1 e 2 jogadores, filtro One Euro, calibração com diagnósticos | 2 pessoas calibram, e um terceiro passando não rouba o lugar |
| **F2** | Máquina de telas, configurações no localStorage, seleção por gesto | fluxo completo navegável com placeholders |
| **F3** | Minijogo Bolhas (1P e 2P) | criança de 5 anos consegue pontuar no fácil |
| **F4** | Minijogo Desvia! (1P e 2P) | sombra prévia visível e colisão justa |
| **F5** | Estética retrô, sons sintetizados, resultado com estrelas | jogável sem ler nada |
| **F6** | Tratamento de erros, README, licenças | erros explicados na tela; build pronto para hospedar |
| **F7** | Minijogo Aventura, em 3D ([spec](games/adventure.md)) | troca de pista e pulo sem teclado; sempre há caminho livre; teste só com teclado na tela inicial |
| **F7b** | Minijogo Caverna, em 3D ([spec](games/cave.md)); agachar e braços para cima no `BodyControl` comum | agachar não se confunde com pulo; sem inclinar nunca há castigo; teste só com teclado na tela inicial |
| **F8** | Qualidade: Vitest (`npm test`) para a lógica pura dos 5 jogos; painel técnico com fps de detecção e de desenho e pontos/min | testes passando; fps de cada jogo medido num notebook fraco e anotado no doc; estrelas recalibradas com crianças (§5.4) |
| **F9** | Agachar na Aventura, no médio e no difícil ([spec](games/adventure.md#próximo-agachar-f9)) | agachar não é confundido com pulo nem com olhar para baixo; o fácil não muda |
| **F10** | Trilha: 3 jogos sorteados de 45 s, placar somado (§5.3) | trilha completa sem recalibrar; resultado único no final; decidir antes onde ela entra no menu (§4.4) |
| **F11** | Minijogo Voa! ([spec](games/fly.md)) | critérios do `_TEMPLATE.md`, e decisão de como o menu passa de 6 cartões |
| **F12** | Minijogo Defende! ([spec](games/keeper.md)) | critérios do `_TEMPLATE.md` |

As propostas das F11 e F12 têm perguntas abertas nos docs: resolver com o
responsável pelo projeto antes de implementar.

## 12. Testes com crianças (checklist)

- [ ] Criança de 5 anos entende o que fazer só pelos ícones e pela animação?
- [ ] Criança de 10 anos acha o fácil chato? (o médio e o difícil resolvem?)
- [ ] Funciona com 2 crianças de alturas diferentes lado a lado?
- [ ] Funciona em sala com luz de janela lateral?
- [ ] Funciona no projetor da escola (resolução e latência)?
- [ ] Notebook comum mantém fluidez durante 10 partidas seguidas?
