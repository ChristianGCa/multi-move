import type { IconName } from '../ui/icons';
import { CameraError } from './camera';

/** Um erro explicado na tela (PRD §9): ícone e voz para a criança, texto para o adulto. */
export interface Problem {
  icon: IconName;
  title: string;
  /** O que o adulto pode fazer para resolver. */
  text: string;
}

/** O computador ou o navegador não tem algo de que o jogo precisa. */
export class ProblemError extends Error {
  constructor(readonly problem: Problem) {
    super(`${problem.title} ${problem.text}`);
  }
}

const CAMERA_TITLES: Record<CameraError['kind'], string> = {
  denied: 'A câmera está bloqueada.',
  busy: 'A câmera está ocupada.',
  missing: 'Não achei nenhuma câmera.',
  unsupported: 'Este navegador não abre a câmera.',
  unknown: 'A câmera não abriu.',
};

export const CAMERA_LOST: Problem = {
  icon: 'cameraOff',
  title: 'A câmera desligou.',
  text: 'Confira se o cabo está bem encaixado e se a câmera continua permitida no navegador. Depois, tente de novo.',
};

export const DETECTOR_STOPPED: Problem = {
  icon: 'computer',
  title: 'O jogo parou de ver os movimentos.',
  text: 'Tente de novo. Se continuar, feche outros programas e abas e atualize a página.',
};

function hasWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') ?? canvas.getContext('webgl');
    // Os navegadores limitam quantos contextos ficam abertos: devolve este.
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return gl !== null;
  } catch {
    return false;
  }
}

/**
 * Confere o navegador antes de pedir a câmera. O MediaPipe precisa do WebGL
 * mesmo quando calcula na CPU: é por ele que cada imagem do vídeo entra.
 */
export function checkBrowser(): void {
  if (typeof WebAssembly !== 'object') {
    throw new ProblemError({
      icon: 'computer',
      title: 'Este navegador não roda o jogo.',
      text: 'Abra no Chrome, Edge ou Firefox atualizado, em um computador.',
    });
  }
  if (!hasWebGL()) {
    throw new ProblemError({
      icon: 'computer',
      title: 'Os gráficos (WebGL) estão desligados.',
      text: 'Ligue a aceleração gráfica nas configurações do navegador, reinicie-o e tente de novo. Se não resolver, use o Chrome, Edge ou Firefox atualizado.',
    });
  }
}

/** Traduz qualquer erro de abertura (câmera, navegador ou detector) para a tela de erro. */
export function describeProblem(err: unknown): Problem {
  if (err instanceof ProblemError) return err.problem;
  if (err instanceof CameraError) {
    return { icon: err.kind === 'unsupported' ? 'computer' : 'cameraOff', title: CAMERA_TITLES[err.kind], text: err.message };
  }
  return {
    icon: 'computer',
    title: 'O detector de movimentos não abriu.',
    text: navigator.onLine
      ? 'Atualize a página e tente de novo. Se continuar, use o Chrome, Edge ou Firefox atualizado.'
      : 'O computador está sem internet, e ela é necessária para abrir o jogo. Conecte-se e tente de novo.',
  };
}
