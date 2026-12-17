export class CameraError extends Error {
  constructor(
    public readonly kind: 'denied' | 'busy' | 'missing' | 'unsupported' | 'unknown',
    message: string,
  ) {
    super(message);
  }
}

const UNKNOWN_TEXT = 'Feche outros programas que usam a câmera, confira se ela está bem conectada e tente de novo.';

/** Desliga a câmera (a luzinha apaga). */
export function closeCamera(video: HTMLVideoElement): void {
  if (!(video.srcObject instanceof MediaStream)) return;
  video.srcObject.getTracks().forEach((t) => t.stop());
  video.srcObject = null;
}

/** Abre a webcam em 640×480 (bom equilíbrio entre detecção e desempenho). */
export async function openCamera(video: HTMLVideoElement, deviceId?: string): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new CameraError(
      'unsupported',
      window.isSecureContext
        ? 'Abra no Chrome, Edge ou Firefox atualizado, em um computador.'
        : 'A câmera só funciona em endereços seguros. Confira se o endereço começa com https.',
    );
  }

  // Ao tentar de novo, libera a câmera aberta antes.
  closeCamera(video);

  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        width: { ideal: 640 },
        height: { ideal: 480 },
        frameRate: { ideal: 30 },
        ...(deviceId ? { deviceId: { exact: deviceId } } : { facingMode: 'user' }),
      },
    });
  } catch (err) {
    const name = err instanceof DOMException ? err.name : '';
    if (name === 'NotAllowedError' && /system/i.test((err as DOMException).message)) {
      throw new CameraError(
        'denied',
        'O sistema do computador não deixa o navegador usar a câmera. Permita nas configurações de privacidade do sistema e tente de novo.',
      );
    }
    if (name === 'NotAllowedError' || name === 'SecurityError') {
      throw new CameraError(
        'denied',
        'Clique no ícone de câmera na barra de endereço, permita o acesso e tente de novo.',
      );
    }
    if (name === 'NotReadableError' || name === 'AbortError') {
      throw new CameraError(
        'busy',
        'Outro programa está usando a câmera (uma videochamada?). Feche-o e tente de novo.',
      );
    }
    if (name === 'NotFoundError' || name === 'OverconstrainedError') {
      throw new CameraError('missing', 'Conecte uma câmera ao computador e tente de novo.');
    }
    throw new CameraError('unknown', UNKNOWN_TEXT);
  }

  video.srcObject = stream;
  video.muted = true;
  video.playsInline = true;
  try {
    await video.play();
  } catch (err) {
    console.error(err);
    closeCamera(video);
    throw new CameraError('unknown', UNKNOWN_TEXT);
  }
  if (video.videoWidth === 0) {
    await new Promise<void>((resolve) => video.addEventListener('loadedmetadata', () => resolve(), { once: true }));
  }
  return stream;
}
