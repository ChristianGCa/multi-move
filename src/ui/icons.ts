import { palette } from '../theme/palette';

/** Ícones desenhados em código, para as instruções não dependerem de leitura. */
export type IconName =
  | 'armsUp'
  | 'stepBack'
  | 'light'
  | 'distance'
  | 'sides'
  | 'return'
  | 'play'
  | 'gear'
  | 'onePlayer'
  | 'twoPlayers'
  | 'bubbles'
  | 'dodge'
  | 'replay'
  | 'swap'
  | 'space'
  | 'lock'
  | 'pause'
  | 'star'
  | 'back'
  | 'hand'
  | 'sound'
  | 'mute'
  | 'music'
  | 'statue'
  | 'mimic'
  | 'adventure'
  | 'jump'
  | 'cave'
  | 'duck'
  | 'lean'
  | 'stepForward'
  | 'center'
  | 'camera'
  | 'cameraOff'
  | 'computer';

type Ctx = CanvasRenderingContext2D;

/** Bonequinho de palito com altura h, a partir do topo da cabeça. */
function figure(ctx: Ctx, x: number, top: number, h: number, arms: 'up' | 'down'): void {
  const r = h * 0.12;
  const neck = top + 2 * r;
  const shoulder = neck + h * 0.06;
  const hip = top + h * 0.62;
  ctx.beginPath();
  ctx.arc(x, top + r, r, 0, Math.PI * 2);
  ctx.moveTo(x, neck);
  ctx.lineTo(x, hip);
  ctx.lineTo(x - h * 0.16, top + h);
  ctx.moveTo(x, hip);
  ctx.lineTo(x + h * 0.16, top + h);
  if (arms === 'up') {
    ctx.moveTo(x - h * 0.28, top);
    ctx.lineTo(x, shoulder);
    ctx.lineTo(x + h * 0.28, top);
  } else {
    ctx.moveTo(x - h * 0.2, hip);
    ctx.lineTo(x, shoulder);
    ctx.lineTo(x + h * 0.2, hip);
  }
  ctx.stroke();
}

function arrow(ctx: Ctx, x1: number, y1: number, x2: number, y2: number, head: number, bothEnds = false): void {
  const a = Math.atan2(y2 - y1, x2 - x1);
  const tip = (x: number, y: number, ang: number) => {
    ctx.moveTo(x - head * Math.cos(ang - 0.6), y - head * Math.sin(ang - 0.6));
    ctx.lineTo(x, y);
    ctx.lineTo(x - head * Math.cos(ang + 0.6), y - head * Math.sin(ang + 0.6));
  };
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  tip(x2, y2, a);
  if (bothEnds) tip(x1, y1, a + Math.PI);
  ctx.stroke();
}

/** Desenha o ícone centrado em (cx, cy), cabendo num quadrado de lado `size`. */
export function drawIcon(ctx: Ctx, name: IconName, cx: number, cy: number, size: number, color: string = palette.paper): void {
  const s = size;
  const l = cx - s / 2;
  const t = cy - s / 2;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = Math.max(2, s * 0.06);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  switch (name) {
    case 'armsUp':
      figure(ctx, cx, t + s * 0.14, s * 0.8, 'up');
      ctx.beginPath();
      for (const d of [-1, 1]) {
        ctx.moveTo(cx + d * s * 0.36, t + s * 0.08);
        ctx.lineTo(cx + d * s * 0.44, t + s * 0.02);
        ctx.moveTo(cx + d * s * 0.38, t + s * 0.2);
        ctx.lineTo(cx + d * s * 0.48, t + s * 0.18);
      }
      ctx.stroke();
      break;

    case 'stepBack':
      ctx.globalAlpha = 0.4;
      figure(ctx, l + s * 0.22, t + s * 0.04, s * 0.92, 'down');
      ctx.globalAlpha = 1;
      figure(ctx, l + s * 0.82, t + s * 0.42, s * 0.5, 'down');
      arrow(ctx, l + s * 0.42, cy, l + s * 0.66, cy, s * 0.1);
      break;

    case 'stepForward':
      // O contrário do passo para trás: o boneco pequeno (longe) vem e fica grande.
      ctx.globalAlpha = 0.4;
      figure(ctx, l + s * 0.82, t + s * 0.42, s * 0.5, 'down');
      ctx.globalAlpha = 1;
      figure(ctx, l + s * 0.22, t + s * 0.04, s * 0.92, 'down');
      arrow(ctx, l + s * 0.66, cy, l + s * 0.42, cy, s * 0.1);
      break;

    case 'center':
      // Boneco no meio, com setas das bordas apontando para ele.
      figure(ctx, cx, t + s * 0.1, s * 0.8, 'down');
      ctx.fillRect(l, t + s * 0.05, s * 0.04, s * 0.9);
      ctx.fillRect(l + s * 0.96, t + s * 0.05, s * 0.04, s * 0.9);
      arrow(ctx, l + s * 0.08, cy, l + s * 0.3, cy, s * 0.09);
      arrow(ctx, l + s * 0.92, cy, l + s * 0.7, cy, s * 0.09);
      break;

    case 'light': {
      const by = t + s * 0.4;
      const r = s * 0.22;
      ctx.beginPath();
      ctx.arc(cx, by, r, Math.PI * 0.8, Math.PI * 2.2);
      ctx.lineTo(cx + r * 0.5, t + s * 0.72);
      ctx.lineTo(cx - r * 0.5, t + s * 0.72);
      ctx.closePath();
      ctx.moveTo(cx - r * 0.45, t + s * 0.82);
      ctx.lineTo(cx + r * 0.45, t + s * 0.82);
      ctx.moveTo(cx - r * 0.3, t + s * 0.92);
      ctx.lineTo(cx + r * 0.3, t + s * 0.92);
      for (let i = 0; i < 5; i++) {
        const a = Math.PI * (1.0 + i * 0.25);
        ctx.moveTo(cx + Math.cos(a) * r * 1.45, by + Math.sin(a) * r * 1.45);
        ctx.lineTo(cx + Math.cos(a) * r * 1.95, by + Math.sin(a) * r * 1.95);
      }
      ctx.stroke();
      break;
    }

    case 'distance': {
      // Câmera à esquerda, criança à direita, cota de "2 m" entre as duas.
      ctx.strokeRect(l + s * 0.02, t + s * 0.3, s * 0.2, s * 0.15);
      ctx.beginPath();
      ctx.arc(l + s * 0.12, t + s * 0.375, s * 0.04, 0, Math.PI * 2);
      ctx.moveTo(l + s * 0.12, t + s * 0.45);
      ctx.lineTo(l + s * 0.12, t + s * 0.8);
      ctx.stroke();
      figure(ctx, l + s * 0.85, t + s * 0.1, s * 0.7, 'down');
      arrow(ctx, l + s * 0.12, t + s * 0.93, l + s * 0.85, t + s * 0.93, s * 0.07, true);
      ctx.font = `700 ${Math.round(s * 0.2)}px ui-monospace, monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText('2 m', l + s * 0.48, t + s * 0.82);
      break;
    }

    case 'sides':
      ctx.save();
      ctx.setLineDash([s * 0.06, s * 0.06]);
      ctx.beginPath();
      ctx.moveTo(cx, t);
      ctx.lineTo(cx, t + s);
      ctx.stroke();
      ctx.restore();
      ctx.strokeStyle = palette.orange;
      figure(ctx, l + s * 0.24, t + s * 0.2, s * 0.7, 'up');
      ctx.strokeStyle = palette.cyan;
      figure(ctx, l + s * 0.76, t + s * 0.2, s * 0.7, 'up');
      break;

    case 'return':
      arrow(ctx, l + s * 0.04, cy, l + s * 0.48, cy, s * 0.12);
      figure(ctx, l + s * 0.76, t + s * 0.1, s * 0.8, 'down');
      break;

    case 'play':
      ctx.beginPath();
      ctx.moveTo(l + s * 0.28, t + s * 0.15);
      ctx.lineTo(l + s * 0.85, cy);
      ctx.lineTo(l + s * 0.28, t + s * 0.85);
      ctx.closePath();
      ctx.fill();
      break;

    case 'gear': {
      const teeth = 8;
      ctx.beginPath();
      for (let i = 0; i < teeth * 2; i++) {
        const a = (i / (teeth * 2)) * Math.PI * 2;
        const r = i % 2 ? s * 0.36 : s * 0.46;
        const a2 = a + Math.PI / (teeth * 2);
        ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
        ctx.lineTo(cx + Math.cos(a2) * r, cy + Math.sin(a2) * r);
      }
      ctx.closePath();
      ctx.fill();
      ctx.globalCompositeOperation = 'destination-out';
      ctx.beginPath();
      ctx.arc(cx, cy, s * 0.15, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'onePlayer':
      figure(ctx, cx, t + s * 0.08, s * 0.84, 'up');
      break;

    case 'twoPlayers':
      ctx.strokeStyle = palette.orange;
      figure(ctx, l + s * 0.27, t + s * 0.08, s * 0.84, 'up');
      ctx.strokeStyle = palette.cyan;
      figure(ctx, l + s * 0.73, t + s * 0.08, s * 0.84, 'up');
      break;

    case 'bubbles':
      for (const [x, y, r] of [[0.32, 0.62, 0.22], [0.68, 0.4, 0.17], [0.42, 0.2, 0.1], [0.75, 0.78, 0.1]]) {
        ctx.beginPath();
        ctx.arc(l + s * x, t + s * y, s * r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(l + s * (x - r * 0.35), t + s * (y - r * 0.35), s * r * 0.3, Math.PI, Math.PI * 1.5);
        ctx.stroke();
      }
      break;

    case 'dodge':
      ctx.fillRect(l + s * 0.12, t + s * 0.05, s * 0.22, s * 0.22);
      ctx.fillRect(l + s * 0.62, t + s * 0.18, s * 0.22, s * 0.22);
      figure(ctx, l + s * 0.42, t + s * 0.45, s * 0.52, 'down');
      arrow(ctx, l + s * 0.62, t + s * 0.75, l + s * 0.92, t + s * 0.75, s * 0.08);
      break;

    case 'replay':
      ctx.beginPath();
      ctx.arc(cx, cy, s * 0.32, Math.PI * 0.3, Math.PI * 1.9);
      ctx.stroke();
      arrow(ctx, cx + s * 0.3, cy - s * 0.22, cx + s * 0.3, cy - s * 0.02, s * 0.14);
      break;

    case 'swap':
      arrow(ctx, l + s * 0.12, t + s * 0.32, l + s * 0.88, t + s * 0.32, s * 0.12);
      arrow(ctx, l + s * 0.88, t + s * 0.68, l + s * 0.12, t + s * 0.68, s * 0.12);
      break;

    case 'space':
      // Criança no meio com setas para os lados: deixe espaço livre em volta.
      figure(ctx, cx, t + s * 0.12, s * 0.76, 'up');
      arrow(ctx, cx - s * 0.2, cy + s * 0.1, l + s * 0.02, cy + s * 0.1, s * 0.1);
      arrow(ctx, cx + s * 0.2, cy + s * 0.1, l + s * 0.98, cy + s * 0.1, s * 0.1);
      break;

    case 'lock':
      ctx.fillRect(l + s * 0.2, t + s * 0.45, s * 0.6, s * 0.45);
      ctx.beginPath();
      ctx.arc(cx, t + s * 0.42, s * 0.2, Math.PI, 0);
      ctx.lineTo(cx + s * 0.2, t + s * 0.47);
      ctx.moveTo(cx - s * 0.2, t + s * 0.47);
      ctx.lineTo(cx - s * 0.2, t + s * 0.42);
      ctx.stroke();
      break;

    case 'pause':
      ctx.fillRect(l + s * 0.22, t + s * 0.15, s * 0.2, s * 0.7);
      ctx.fillRect(l + s * 0.58, t + s * 0.15, s * 0.2, s * 0.7);
      break;

    case 'star': {
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const r = i % 2 ? s * 0.2 : s * 0.48;
        ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();
      break;
    }

    case 'sound':
    case 'mute': {
      // Alto-falante: caixinha + cone.
      ctx.beginPath();
      ctx.moveTo(l + s * 0.1, t + s * 0.38);
      ctx.lineTo(l + s * 0.26, t + s * 0.38);
      ctx.lineTo(l + s * 0.48, t + s * 0.18);
      ctx.lineTo(l + s * 0.48, t + s * 0.82);
      ctx.lineTo(l + s * 0.26, t + s * 0.62);
      ctx.lineTo(l + s * 0.1, t + s * 0.62);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      if (name === 'sound') {
        // Ondas saindo.
        ctx.arc(l + s * 0.5, cy, s * 0.18, -0.8, 0.8);
        ctx.moveTo(l + s * 0.5 + Math.cos(-0.8) * s * 0.34, cy + Math.sin(-0.8) * s * 0.34);
        ctx.arc(l + s * 0.5, cy, s * 0.34, -0.8, 0.8);
      } else {
        // X: sem som.
        ctx.moveTo(l + s * 0.62, t + s * 0.36);
        ctx.lineTo(l + s * 0.9, t + s * 0.64);
        ctx.moveTo(l + s * 0.9, t + s * 0.36);
        ctx.lineTo(l + s * 0.62, t + s * 0.64);
      }
      ctx.stroke();
      break;
    }

    case 'music':
      // Duas colcheias ligadas.
      ctx.beginPath();
      ctx.ellipse(l + s * 0.27, t + s * 0.78, s * 0.14, s * 0.1, -0.3, 0, Math.PI * 2);
      ctx.ellipse(l + s * 0.74, t + s * 0.68, s * 0.14, s * 0.1, -0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(l + s * 0.39, t + s * 0.76);
      ctx.lineTo(l + s * 0.39, t + s * 0.22);
      ctx.lineTo(l + s * 0.86, t + s * 0.12);
      ctx.lineTo(l + s * 0.86, t + s * 0.66);
      ctx.stroke();
      break;

    case 'statue':
      // Boneco parado em cima de um pedestal.
      figure(ctx, cx, t + s * 0.02, s * 0.7, 'up');
      ctx.fillRect(l + s * 0.26, t + s * 0.76, s * 0.48, s * 0.08);
      ctx.fillRect(l + s * 0.18, t + s * 0.86, s * 0.64, s * 0.1);
      break;

    case 'mimic':
      // Dois bonecos na mesma pose: um mostra, o outro copia.
      figure(ctx, l + s * 0.26, t + s * 0.12, s * 0.76, 'up');
      ctx.globalAlpha = 0.5;
      figure(ctx, l + s * 0.74, t + s * 0.12, s * 0.76, 'up');
      break;

    case 'adventure':
      // Boneco em cima de um skate, com risquinhos de velocidade.
      figure(ctx, cx + s * 0.06, t + s * 0.02, s * 0.72, 'up');
      ctx.beginPath();
      ctx.moveTo(l + s * 0.14, t + s * 0.74);
      ctx.lineTo(l + s * 0.24, t + s * 0.8);
      ctx.lineTo(l + s * 0.88, t + s * 0.8);
      ctx.lineTo(l + s * 0.98, t + s * 0.74);
      for (const y of [0.3, 0.46]) {
        ctx.moveTo(l, t + s * y);
        ctx.lineTo(l + s * 0.18, t + s * y);
      }
      ctx.stroke();
      ctx.beginPath();
      for (const x of [0.34, 0.78]) {
        ctx.moveTo(l + s * x, t + s * 0.91);
        ctx.arc(l + s * x, t + s * 0.91, s * 0.07, 0, Math.PI * 2);
      }
      ctx.fill();
      break;

    case 'jump':
      figure(ctx, l + s * 0.36, t + s * 0.06, s * 0.66, 'up');
      arrow(ctx, l + s * 0.82, t + s * 0.8, l + s * 0.82, t + s * 0.12, s * 0.14);
      ctx.beginPath();
      ctx.moveTo(l + s * 0.14, t + s * 0.94);
      ctx.lineTo(l + s * 0.58, t + s * 0.94);
      ctx.stroke();
      break;

    case 'cave': {
      // Carrinho de mina com o boneco de braços para cima e um cristal no alto.
      figure(ctx, cx, t + s * 0.16, s * 0.5, 'up');
      ctx.beginPath();
      ctx.moveTo(l + s * 0.14, t + s * 0.52);
      ctx.lineTo(l + s * 0.86, t + s * 0.52);
      ctx.lineTo(l + s * 0.76, t + s * 0.82);
      ctx.lineTo(l + s * 0.24, t + s * 0.82);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      for (const x of [0.32, 0.68]) {
        ctx.moveTo(l + s * x + s * 0.07, t + s * 0.9);
        ctx.arc(l + s * x, t + s * 0.9, s * 0.07, 0, Math.PI * 2);
      }
      ctx.fill();
      ctx.fillRect(l, t + s * 0.97, s, s * 0.03);
      const gx = l + s * 0.84;
      const gy = t + s * 0.14;
      ctx.beginPath();
      ctx.moveTo(gx, gy - s * 0.13);
      ctx.lineTo(gx + s * 0.08, gy);
      ctx.lineTo(gx, gy + s * 0.13);
      ctx.lineTo(gx - s * 0.08, gy);
      ctx.closePath();
      ctx.fill();
      break;
    }

    case 'duck': {
      // Boneco agachado embaixo de uma tábua, com uma seta para baixo.
      ctx.fillRect(l + s * 0.04, t + s * 0.1, s * 0.92, s * 0.1);
      const x = l + s * 0.42;
      const r = s * 0.09;
      ctx.beginPath();
      ctx.arc(x + s * 0.06, t + s * 0.44, r, 0, Math.PI * 2);
      ctx.moveTo(x, t + s * 0.54);
      ctx.lineTo(x - s * 0.08, t + s * 0.74);
      ctx.lineTo(x + s * 0.12, t + s * 0.82);
      ctx.lineTo(x - s * 0.02, t + s * 0.96);
      ctx.moveTo(x - s * 0.08, t + s * 0.74);
      ctx.lineTo(x - s * 0.16, t + s * 0.96);
      ctx.moveTo(x - s * 0.02, t + s * 0.6);
      ctx.lineTo(x + s * 0.18, t + s * 0.7);
      ctx.stroke();
      arrow(ctx, l + s * 0.82, t + s * 0.32, l + s * 0.82, t + s * 0.88, s * 0.14);
      break;
    }

    case 'lean':
      // Boneco inclinado, com setas para os dois lados.
      ctx.save();
      ctx.translate(cx, t + s * 0.78);
      ctx.rotate(-0.3);
      figure(ctx, 0, -s * 0.7, s * 0.68, 'down');
      ctx.restore();
      arrow(ctx, l + s * 0.08, t + s * 0.92, l + s * 0.92, t + s * 0.92, s * 0.12, true);
      break;

    case 'camera':
    case 'cameraOff':
      // Webcam: lente redonda sobre um pezinho.
      ctx.beginPath();
      ctx.arc(cx, t + s * 0.4, s * 0.3, 0, Math.PI * 2);
      ctx.moveTo(cx + s * 0.12, t + s * 0.4);
      ctx.arc(cx, t + s * 0.4, s * 0.12, 0, Math.PI * 2);
      ctx.moveTo(cx, t + s * 0.7);
      ctx.lineTo(cx, t + s * 0.88);
      ctx.moveTo(cx - s * 0.22, t + s * 0.88);
      ctx.lineTo(cx + s * 0.22, t + s * 0.88);
      ctx.stroke();
      if (name === 'cameraOff') {
        ctx.strokeStyle = palette.ember;
        ctx.lineWidth = s * 0.1;
        ctx.beginPath();
        ctx.moveTo(l + s * 0.12, t + s * 0.08);
        ctx.lineTo(l + s * 0.88, t + s * 0.84);
        ctx.stroke();
      }
      break;

    case 'computer':
      // Notebook com um "!" na tela.
      ctx.strokeRect(l + s * 0.14, t + s * 0.16, s * 0.72, s * 0.5);
      ctx.beginPath();
      ctx.moveTo(l + s * 0.04, t + s * 0.82);
      ctx.lineTo(l + s * 0.96, t + s * 0.82);
      ctx.stroke();
      ctx.strokeStyle = palette.ember;
      ctx.lineWidth = s * 0.09;
      ctx.beginPath();
      ctx.moveTo(cx, t + s * 0.28);
      ctx.lineTo(cx, t + s * 0.42);
      ctx.moveTo(cx, t + s * 0.55);
      ctx.lineTo(cx, t + s * 0.551);
      ctx.stroke();
      break;

    case 'back':
      arrow(ctx, l + s * 0.85, cy, l + s * 0.15, cy, s * 0.22);
      break;

    case 'hand':
      // Mão aberta: palma e cinco dedos.
      ctx.beginPath();
      ctx.arc(cx, t + s * 0.62, s * 0.22, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = s * 0.1;
      ctx.beginPath();
      for (const [dx, len] of [[-0.18, 0.3], [-0.06, 0.38], [0.06, 0.38], [0.18, 0.3]]) {
        ctx.moveTo(cx + s * dx, t + s * 0.55);
        ctx.lineTo(cx + s * dx, t + s * (0.55 - len));
      }
      ctx.moveTo(cx - s * 0.18, t + s * 0.68);
      ctx.lineTo(cx - s * 0.38, t + s * 0.5);
      ctx.stroke();
      break;
  }
  ctx.restore();
}

/** Ícone num <canvas> próprio, para usar dentro de botões e textos do HTML. */
export function iconElement(name: IconName, cssSize: number, color: string = palette.paper): HTMLCanvasElement {
  const dpr = window.devicePixelRatio || 1;
  const c = document.createElement('canvas');
  c.width = c.height = Math.round(cssSize * dpr);
  c.style.width = c.style.height = `${cssSize}px`;
  c.className = 'icon';
  c.setAttribute('aria-hidden', 'true');
  drawIcon(c.getContext('2d')!, name, c.width / 2, c.height / 2, c.width * 0.9, color);
  return c;
}
