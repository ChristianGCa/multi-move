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

## Estado atual: F0 (teste de detecção)

- Câmera espelhada em tela cheia, com esqueleto de até 2 pessoas (laranja e ciano).
- Painel com fps da câmera, da detecção e da tela.
- Teclas: `M` troca o modelo (leve/completo), `E` liga/desliga o esqueleto, `V` liga/desliga o vídeo.

Licença: MIT.
