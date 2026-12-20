# MultiMove

Jogo web de movimento corporal pela webcam para crianças de 5 a 10 anos.
Todo o processamento acontece no navegador: nenhuma imagem sai do computador.

Especificação: [`docs/PRD.md`](docs/PRD.md), com um documento por minijogo em [`docs/games/`](docs/games/).

## Como jogar

1. Abra o jogo no Chrome, Edge ou Firefox atualizado, em um **computador** com webcam.
2. Clique em **Jogar** e permita o uso da câmera.
3. Escolha 1 ou 2 jogadores, fique dentro do desenho e levante os braços.
4. Escolha o jogo com as duas mãos (ou com o mouse) e mexa-se.

O que precisa:

- **Espaço:** área livre em volta de quem joga, sem móveis nem tapete solto.
- **Distância:** cerca de 2 m da câmera. Basta aparecer da cintura para cima.
- **Luz:** ambiente claro, de preferência sem uma janela forte atrás das crianças.
- **Internet:** para abrir o jogo. A primeira vez baixa uns 20 MB (o detector de movimentos).

Se algo falhar (câmera bloqueada, ocupada ou desconectada, gráficos desligados), a tela explica o
que fazer. Se a câmera cair no meio da partida, o jogo espera e continua de onde parou.

## Privacidade

O vídeo é processado no próprio navegador e nunca é enviado. A câmera desliga ao voltar para o início
e quando a aba fica escondida por mais de 10 s. Não há servidor, cookies nem analytics.
A biblioteca que detecta os movimentos, o MediaPipe, passou a mandar métricas de uso para o Google na
versão 1.0: por isso ela fica **fixa na 0.10.35**, a última sem esse envio. O build falha se a
telemetria voltar (`vite.config.ts`), e uma política de segurança (CSP) faz o navegador bloquear
qualquer conexão para fora do site.

## Rodar localmente

```bash
npm install     # também copia o runtime do MediaPipe e baixa os modelos para public/mediapipe/
npm run dev     # abre em http://localhost:5173
```

A câmera só funciona em `localhost` ou em endereços `https`.

## O que já funciona

Fluxo completo: **Início → Jogadores → Calibração → Escolha do jogo → Contagem 3-2-1 → Partida →
Resultado** ("Jogar de novo" repete o jogo sem recalibrar; "Trocar jogo" volta à escolha).

- **Gesto:** as mãos viram cursores na cor do jogador. Ficar 1,5 s com **as duas mãos** sobre um
  cartão ou botão escolhe (o cartão enche de baixo para cima); ao abrir cada tela, o gesto só vale
  depois de 1,5 s. Mouse e teclado também funcionam.
- **Partida:** barra de tempo e placar na cor de cada jogador. Se alguém sai do quadro por mais
  de 2 s, pausa sozinha e pede "Volte para o seu lugar!". Para desistir: Esc, ou na pausa o botão
  "Sair do jogo" (com as duas mãos ou o mouse), ou sair todos da câmera por 10 s. Avisos pequenos
  ajudam a câmera a ver melhor: chegar mais perto, dar um passo para trás, ir para o meio,
  acender a luz.
- **Bolhas:** bolhas sobem dentro do alcance de cada jogador (medido na calibração) e estouram
  com as mãos. Normal vale 1, dourada (brilha e é mais rápida) vale 3, gigante (com duas mãozinhas
  desenhadas) vale 5 e precisa das duas mãos ao mesmo tempo. Em 2 jogadores, cada um estoura só
  as bolhas da sua cor, no seu lado. Bolha que escapa não tira ponto. Som 8-bit sintetizado,
  partículas e "+N" em cada acerto. A dificuldade muda quantidade, velocidade e tamanho.
- **Desvia!:** blocos de pedra caem do céu e a criança anda para os lados para desviar. Antes de
  cada bloco, uma sombra pisca no topo onde ele vai cair (1,2 s no fácil). Bloco na cabeça: "bonk",
  −2 pontos (nunca abaixo de zero) e 1 s piscando sem levar outro. Estrela vale 1, estrela grande
  vale 5 (com a cabeça ou as mãos), e cada 5 s sem ser atingido vale +1. Em 2 jogadores a tela
  é dividida por uma linha pontilhada, cada um com a sua chuva; quem invade o lado do outro
  recebe o aviso "Volte para o seu lado!". A queda acelera ao longo da rodada.
- **Estátua!:** dança enquanto a música toca; quando ela para, vira estátua. Cada segundo parado vale
  +1, e aguentar até o fim vale +3. Mexer não tira pontos. A tela também mostra quando parar, então
  dá para jogar sem som.
- **Imite!:** aparece uma pose de braços (avião, mãos na cintura, músculos…) e a criança a copia,
  seguindo os braços desenhados em volta do corpo dela. Em 2 jogadores, os dois fazem a mesma pose e
  ganham um extra se acertarem juntos.
- **Aventura:** um skatista 3D, visto de costas, desce a orla ao pôr do sol. A criança vai para os lados
  para trocar de pista e pula para ele pular. Carrinhos e caixotes: desviar. Cavaletes e cones (com a
  seta verde): pular. Rampa: voo grátis. Estrela vale 1, estrela grande vale 5, pular um obstáculo vale
  +1 e bater tira 2. Em 2 jogadores a tela é dividida, com a mesma pista para os dois.
- **Caverna:** um carrinho de mina desce os trilhos de uma caverna com tochas. A criança se inclina para
  escolher o túnel nas bifurcações (um deles é cheio de cristais; sem inclinar, vai pelo simples),
  agacha para passar sob tábuas e morcegos, pula as pedras e levanta os braços para pegar cristais
  pendurados (2 pontos cada). Um ícone grande avisa o que vem pela frente.
- **Resultado:** pontos subindo, de 1 a 3 estrelas, time somado (cooperativo) ou vencedor
  (competitivo).
- **Configurações** (engrenagem no início ou no menu de jogos), salvas no navegador: dificuldade,
  duração, modo de 2 jogadores, câmera ou personagens 3D (Pocotó, Totó, Miau, Robô, Bip, Penosa,
  Ursão), espelho, moldura de TV, câmera pixelada, volume, câmera e modelo.
- **Depuração** (nas configurações): mostrar ou esconder o fundo, os personagens 3D, o esqueleto,
  o marcador das mãos, as áreas de colisão dos minijogos (em verde) e o painel técnico. Com
  **Teclas de depuração** ligado, a partida mostra um quadro com teclas para trocar personagens,
  visão, dificuldade e tempo, reiniciar, terminar e mais (lista no PRD §4.5).
- **Som:** música chiptune própria (calma nos menus, animada na partida, acelerando nos últimos
  10 s), efeitos 8-bit em tudo (gesto, contagem, acertos, fim da partida, resultado) e um
  som de aviso quando aparece uma instrução. Tudo sintetizado no navegador, sem voz e sem arquivos
  de áudio. Botão de mudo no canto (tecla `M`).
- **Sem precisar ler:** todo botão e aviso tem ícone ou animação. Com uma mão só num botão, duas
  mãozinhas pedem a outra. Pontos sobem com tiques, cada estrela chega com um "ding" e confete.
- **Visual:** pixel font Press Start 2P (self-hosted) em títulos e números.
- **Teclas do adulto:** `Espaço`/`P` pausa a partida, `Esc` volta, `1` a `6` escolhem nos menus,
  `M` tira e põe o som.

## Testar sem se mexer

Na tela inicial, **Testar a Aventura pelo teclado** abre o jogo sem câmera: `←` e `→` trocam de
pista e `↑` pula. As setas também funcionam na Aventura com a câmera ligada (em 2 jogadores, o segundo
usa `A`, `D` e `W`).

**Testar a Caverna pelo teclado** faz o mesmo com a Caverna: `←` e `→` escolhem o túnel, `↑` pula, `↓`
agacha e `Enter` levanta os braços (segundo jogador: `A`, `D`, `W`, `S` e `E`).

## Criar um minijogo novo

0. Escreva a especificação em `docs/games/<id>.md` a partir de
   [`docs/games/_TEMPLATE.md`](docs/games/_TEMPLATE.md) e inclua no índice do PRD (§5).
1. Crie uma pasta em `src/games/` com uma classe que implementa `Game` (`src/games/Game.ts`):
   `update(dt, now)`, `render(ctx, view, now)` e `scores`.
2. Registre em `src/games/index.ts` (nome, frase de explicação, ícone e estrelas) e crie o
   cartão em `index.html` (animação em `src/ui/screens/select.ts`).
3. Use `src/games/common/` para as mãos (`Hands`, com colisão contínua) e os efeitos de acerto
   (`Effects`). Meça tudo em `shoulderWidth` do jogador (`playerUnit`), nunca em pixels fixos.

## Licença

[MIT](LICENSE). Componentes de terceiros em [`THIRD_PARTY_LICENSES.md`](THIRD_PARTY_LICENSES.md); o
texto completo vai junto com o jogo publicado (Configurações → Licenças).
