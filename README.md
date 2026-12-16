# MultiMove

Jogo web de movimento corporal pela webcam para crianças de 5 a 10 anos.
Todo o processamento acontece no navegador: nenhuma imagem sai do computador.

Especificação: [`docs/PRD.md`](docs/PRD.md).

## Rodar localmente

```bash
npm install     # também copia o runtime do MediaPipe e baixa os modelos para public/mediapipe/
npm run dev     # abre em http://localhost:5173
```

A câmera só funciona em `localhost` ou em endereços `https`.

## Estado atual: F5 (retrô, sons e jogável sem ler)

Fluxo completo: **Início → Jogadores → Calibração → Escolha do jogo → Contagem 3-2-1 → Partida →
Resultado** ("Jogar de novo" repete o jogo sem recalibrar; "Trocar jogo" volta à escolha).

- **Gesto:** as mãos viram cursores na cor do jogador. Ficar 1,5 s com **as duas mãos** sobre um
  cartão ou botão escolhe (o cartão enche de baixo para cima); ao abrir cada tela, o gesto só vale
  depois de 1,5 s. Mouse e teclado também funcionam.
- **Partida:** barra de tempo e placar na cor de cada jogador. Se alguém sai do quadro por mais
  de 2 s, pausa sozinha e pede "Volte para o seu lugar!".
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
  ouve "volte para o seu lado". A queda acelera ao longo da rodada.
- **Resultado:** pontos subindo, de 1 a 3 estrelas, time somado (cooperativo) ou vencedor
  (competitivo).
- **Configurações** (engrenagem no início ou no menu de jogos), salvas no navegador: dificuldade,
  duração, modo de 2 jogadores, câmera ou personagens 3D (Pocotó, Totó, Miau, Robô, Bip, Penosa,
  Ursão), espelho, moldura de TV, câmera pixelada, volume, voz, câmera e modelo.
- **Depuração** (nas configurações): mostrar ou esconder o fundo, os personagens 3D, o esqueleto,
  o marcador das mãos, as áreas de colisão dos minijogos (em verde) e o painel técnico.
- **Som:** música chiptune própria (calma nos menus, animada na partida, acelerando nos últimos
  10 s), efeitos 8-bit em tudo (gesto, contagem, acertos, fim da partida, resultado) e voz em
  pt-BR. Tudo sintetizado no navegador, sem arquivos de áudio. Botão de mudo no canto (tecla `M`).
- **Sem precisar ler:** ao passar a mão num botão, a voz diz o nome dele; no resultado, a voz
  explica os dois botões. Pontos sobem com tiques, cada estrela chega com um "ding" e confete.
- **Visual:** pixel font Press Start 2P (self-hosted) em títulos e números.
- **Teclas do adulto:** `Espaço`/`P` pausa a partida, `Esc` volta, `1`/`2` escolhem nos menus,
  `M` tira e põe o som.

## Criar um minijogo novo

1. Crie uma pasta em `src/games/` com uma classe que implementa `Game` (`src/games/Game.ts`):
   `update(dt, now)`, `render(ctx, view, now)` e `scores`.
2. Registre em `src/games/index.ts` (nome, frase de explicação falada, ícone e estrelas).
3. Use `src/games/common/` para as mãos (`Hands`, com colisão contínua) e os efeitos de acerto
   (`Effects`). Meça tudo em `shoulderWidth` do jogador (`playerUnit`), nunca em pixels fixos.

Licença: MIT. Componentes de terceiros em [`THIRD_PARTY_LICENSES.md`](THIRD_PARTY_LICENSES.md).
