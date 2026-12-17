import { defineConfig, type Plugin } from 'vite';

/**
 * Nada sai do navegador (PRD §2.6). A partir da 1.0, o pacote npm do MediaPipe
 * manda métricas de uso para o Google, sem opção para desligar; por isso ele
 * fica fixo na 0.10.35, a última sem esse envio. Se uma atualização trouxer a
 * telemetria de volta, o build falha aqui em vez de publicar.
 */
function forbidTelemetry(): Plugin {
  return {
    name: 'forbid-telemetry',
    generateBundle(_options, bundle) {
      for (const file of Object.values(bundle)) {
        if (file.type === 'chunk' && /https?:\/\/[\w.-]*googleapis\.com|mediapipeLogger/.test(file.code)) {
          this.error(`${file.fileName} envia dados para o Google (telemetria do MediaPipe?). Use @mediapipe/tasks-vision 0.10.35.`);
        }
      }
    },
  };
}

/** Segunda barreira: o próprio navegador bloqueia qualquer conexão para fora do site. */
function contentSecurityPolicy(): Plugin {
  return {
    name: 'content-security-policy',
    transformIndexHtml(_html, ctx) {
      const policy = [
        "default-src 'self'",
        "script-src 'self' 'wasm-unsafe-eval'",
        "style-src 'self' 'unsafe-inline'",
        "img-src 'self' data: blob:",
        // No desenvolvimento, o Vite recarrega a página por WebSocket.
        `connect-src 'self'${ctx.server ? ' ws:' : ''}`,
        "object-src 'none'",
        "base-uri 'none'",
        "form-action 'none'",
      ].join('; ');
      return [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: policy }, injectTo: 'head-prepend' }];
    },
  };
}

// base relativa: funciona em qualquer pasta ou endereço.
export default defineConfig({
  base: './',
  plugins: [forbidTelemetry(), contentSecurityPolicy()],
  build: {
    // O Three.js (~550 kB) fica num pedaço separado, baixado só no modo personagens.
    chunkSizeWarningLimit: 600,
  },
});
