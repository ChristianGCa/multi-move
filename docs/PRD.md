# MultiMove — Especificação do Produto (PRD)

> Documento-fonte para gerar o jogo com Claude Code.
> Versão 0.9 — 2026-12-17 (minijogo Aventura, em 3D)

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
- Minijogo **Aventura**, em 3D (incluído depois do MVP original).
- Tela de resultado.
- Configurações salvas no `localStorage`.
- **Modo personagens** (seção 7.1): no lugar da imagem da câmera, um cenário
  pixelado com um personagem seguindo o corpo de cada criança.

Fora do MVP (próximas versões): agachar, sequência
de minijogos, outros idiomas, celular/tablet.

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
- Cinco cartões (três em cima, dois embaixo) com animação em loop: Bolhas,
  Desvia!, Estátua!, Imite! e Aventura. Teclas `1` a `5`.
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
- Tecla **Espaço** ou **P** pausa; **Esc** volta ao menu (atalhos do adulto ou
  professor).
- Se um jogador sai do quadro por mais de 2 s: pausa automática e "Volte para o
  seu lugar!".

### 4.6 Resultado
- Placar animado, de 1 a 3 estrelas por jogador e confete.
- Em 2P, o padrão é **cooperativo**: mostra a soma do time. O modo competitivo
  pode ser ligado nas configurações.
- Botões (mouse ou gesto): Jogar de novo / Trocar jogo.

## 5. Minijogos

Todas as medidas abaixo são em múltiplos de `shoulderWidth` (SW) do jogador, para
funcionar igual com criança perto ou longe da câmera.

### 5.1 Bolhas
**Ideia:** bolhas sobem flutuando ao redor da criança; ela estoura com as mãos.

- **Mãos:** ponto médio dos landmarks de pulso, indicador e mindinho de cada lado
  (MediaPipe 15/17/19 e 16/18/20). Hitbox da mão: círculo de raio 0,2 SW. Uma bolha estoura quando a hitbox da
  mão encosta nela (distância entre os centros ≤ raio da bolha + 0,2 SW).
- **Onde nascem:** dentro do `reachBox` do jogador, saindo da parte de baixo e
  subindo com leve zigue-zague. Nunca fora do alcance.
- **Tipos:**
  | Tipo | Visual | Pontos | Regra |
  |---|---|---|---|
  | Normal | bolha pixelada na cor do jogador | 1 | toque simples |
  | Dourada | brilha e é mais rápida | 3 | rara (10%) |
  | Gigante | grande (raio 0,6 / 0,55 / 0,5 SW) e lenta | 5 | precisa das **duas mãos** dentro ao mesmo tempo ("bater palmas") |
- **2 jogadores:** cada um tem bolhas da sua cor no seu lado e só estoura as
  suas. Uma bolha que escapa não tira ponto.
- **Dificuldade:**
  | | Fácil | Médio | Difícil |
  |---|---|---|---|
  | Bolhas simultâneas por jogador | 3 | 5 | 7 |
  | Velocidade de subida (SW/s) | 0,6 | 0,9 | 1,3 |
  | Tamanho (raio, SW) | 0,32 | 0,26 | 0,2 |

### 5.2 Desvia!
**Ideia:** blocos pixelados caem do céu; a criança vai para os lados para
desviar. Estrelas também caem, e pegá-las com a cabeça ou as mãos dá pontos.

- **Hitbox do jogador:** um **círculo do tamanho da cabeça** (os ombros não contam).
  O raio é medido pelo rosto (orelhas, olhos ou, na falta deles, os ombros) e
  estabilizado: mediana de 1 s e mudanças menores que 7% ignoradas, então só muda
  quando a criança chega perto ou se afasta. Movimento **contínuo**, sem faixas fixas.
- **Objetos:**
  | Objeto | Efeito |
  |---|---|
  | Bloco/pedra | se acertar: piscar, som de "bonk", −2 pontos (mínimo 0) e 1 s de invencibilidade |
  | Estrela | +1 ponto |
  | Estrela grande (rara) | +5 pontos |
- **Sinal prévio:** uma sombra aparece no topo antes de cada bloco cair, para dar
  tempo de reagir: 1,2 s no fácil, 1,0 s no médio e 0,8 s no difícil (nunca menos).
  Um bloco só cai se a criança conseguir sair de baixo de todos andando devagar
  (1,2 SW/s) antes de cada um chegar na cabeça.
  Ela cresce e pisca mais rápido perto da queda, com uma setinha para baixo.
- **Colisão justa:** só 70% do bloco desenhado conta na colisão; para as estrelas,
  a cabeça ganha a folga do tamanho da estrela e as mãos usam a hitbox de 0,2 SW.
- **Área de queda:** só na faixa horizontal que o jogador consegue alcançar
  andando (`homeX` ± 1,5 SW em 2P; tela inteira em 1P).
- **2 jogadores:** a tela é dividida ao meio por uma linha pontilhada; cada um
  tem a sua chuva. Se um jogador cruzar o meio, aparece o aviso "Volte para o
  seu lado".
- **Pontuação:** estrelas mais 1 ponto a cada 5 s sem ser atingido.
- **Dificuldade:** a velocidade de queda e a frequência sobem ao longo da
  rodada. O nível escolhido define o começo e o teto da curva.

### 5.3 Estátua!
**Ideia:** dançar enquanto a música toca; quando ela para, ninguém se mexe.

- **Dança:** dura um tempo sorteado, para a parada ser surpresa. Mexer braços e
  cabeça rende +1 a cada 2,2 SW percorridos (abaixo de 0,4 SW/s é só tremedeira).
- **Estátua:** a música para, a tela "congela" e aparece ESTÁTUA! (dá para jogar
  sem som). Depois de um tempo para reagir, cada segundo parado vale +1.
  Aguentar até o fim sem mexer vale +3.
- **Mexeu:** um ponto da parte de cima do corpo saiu do lugar além da folga por
  150 ms seguidos. Os pulsos têm folga 1,4× maior, pontos mal vistos não contam
  e a referência acompanha o corpo devagar (o balanço natural não conta). Não
  tira pontos: só perde o bônus e recomeça o segundo.
- **Dificuldade:**
  | | Fácil | Médio | Difícil |
  |---|---|---|---|
  | Dança (s) | 4,5–7 | 3,5–7 | 2,5–7 |
  | Tempo para reagir (s) | 1,3 | 1,0 | 0,8 |
  | Tempo parado (s) | 3 | 4 | 5 |
  | Folga (SW) | 0,35 | 0,26 | 0,19 |

### 5.4 Imite!
**Ideia:** aparece uma pose de braços, e a criança a copia.

- A pose aparece num cartão com um boneco e o nome dela, e os
  braços pedidos são desenhados em volta do corpo da criança. Cada braço fica
  verde quando acerta.
- **Acerto:** compara a direção do braço e do antebraço, não a posição; funciona
  com qualquer tamanho de criança. Mãos perto do corpo (cintura, cabeça) têm
  folga 1,5× maior, mas o cotovelo precisa estar dobrado.
- **Pontos:** 2 por pose, +1 se for rápida. O tempo acabou com um braço certo:
  +1. Nada tira pontos.
- **2 jogadores:** a mesma pose para os dois; se ambos acertam, +1 para cada
  um e uma fanfarra.
- **Dificuldade:** o médio inclui poses com um braço diferente do outro, e o
  difícil, poses como espantalho, Egito e bule.
  | | Fácil | Médio | Difícil |
  |---|---|---|---|
  | Poses | 5 | 8 | 11 |
  | Erro aceito | 38° | 31° | 25° |
  | Segurar (s) | 0,6 | 0,8 | 1,0 |
  | Tempo por pose (s) | 9 | 7 | 5,5 |

### 5.5 Aventura
**Ideia:** um skatista 3D, visto de costas, desce a orla sem parar; a criança é o
controle. Ele não copia os movimentos dela: troca de pista e pula quando ela faz isso.

- **Lados:** três pistas. A criança troca de pista ao andar ou se inclinar 0,55 SW
  para o lado (medido nos ombros, a partir de `homeX`) e volta ao meio ao chegar a
  0,33 SW dele.
- **Pulo:** nariz e ombros sobem juntos pelo menos 0,2 SW acima da altura normal
  (mediana de 1,4 s), depressa (0,13 SW em 170 ms). Levantar os braços, balançar a
  cabeça ou ficar na ponta dos pés não conta. Não precisa ver as pernas.
- **Obstáculos:**
  | Objeto | O que fazer | Efeito |
  |---|---|---|
  | Carrinho de pipoca, caixotes | desviar | bater: −2 (mínimo 0), pirueta e 1,5 s devagar, sem bater de novo |
  | Cavalete, cones (seta verde) | pular ou desviar | pulou: +1; bateu: igual acima |
  | Rampa | entrar nela | voo com estrelas no caminho |
- **Estrelas:** +1, e a grande +5. As fileiras de estrelas mostram o caminho livre.
- **Pista justa:** sempre há um caminho. No fácil e no médio, ele muda no máximo
  uma pista por fileira. A primeira fileira ensina a desviar e a segunda, a pular.
- **Dificuldade** (do começo ao fim da rodada):
  | | Fácil | Médio | Difícil |
  |---|---|---|---|
  | Velocidade (m/s no jogo) | 9–12 | 11–16 | 13–20 |
  | Tempo entre fileiras (s) | 2,7–2,1 | 2,1–1,5 | 1,7–1,15 |
- **2 jogadores:** tela dividida ao meio, com a mesma pista para os dois.
- **Telinha da câmera** com as três zonas: a criança vê onde está e qual pista vale.
  No modo personagens, ela mostra os personagens.
- **Visual:** orla ao pôr do sol, montada em código (Three.js), com o personagem
  escolhido nas configurações.
- **Teclado:** `←`, `→` e `↑` (segundo jogador: `A`, `D` e `W`). Na tela inicial há
  um teste só com o teclado, sem câmera.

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
| `showBackground` | sim / não (imagem da câmera ou cenário) | sim |
| `showCharacters` | sim / não (personagens 3D no modo personagens) | sim |
| `showHandMarkers` | sim / não (círculos onde as mãos "pegam") | sim |

## 9. Arquitetura técnica

- **Stack:** Vite + TypeScript, Canvas 2D, sem framework de UI. Three.js só
  para os personagens 3D (seção 7.1) e a Aventura (seção 5.5). Não usar engine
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
      Game.ts    interface comum (init, update(dt, players), render, result)
    ui/          telas: start, players, calibration, select, result, settings
    avatar/      modo personagens: rig (pose → personagem), cenário, camada pixelada
    avatar3d/    personagens 3D (Three.js): boneco articulado e os personagens
    theme/       palette, fonts, sprites
    settings.ts  load/save localStorage
  public/mediapipe/
  docs/PRD.md
  ```
- **Adicionar um minijogo** = criar uma pasta em `games/` implementando a
  interface `Game`.
- **Desempenho:** precisa rodar a 30 fps de detecção em um notebook comum de
  ~5 anos atrás com o modelo `lite` e a câmera em 640×480.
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

## 12. Testes com crianças (checklist)

- [ ] Criança de 5 anos entende o que fazer só pelos ícones e pela animação?
- [ ] Criança de 10 anos acha o fácil chato? (o médio e o difícil resolvem?)
- [ ] Funciona com 2 crianças de alturas diferentes lado a lado?
- [ ] Funciona em sala com luz de janela lateral?
- [ ] Funciona no projetor da escola (resolução e latência)?
- [ ] Notebook comum mantém fluidez durante 10 partidas seguidas?
