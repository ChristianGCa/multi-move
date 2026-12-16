export class CameraError extends Error {
  constructor(
    public readonly kind: 'denied' | 'busy' | 'missing' | 'unsupported' | 'unknown',
    message: string,
  ) {
    super(message);
  }
}

/** Abre a webcam em 640×480 (bom equilíbrio entre detecção e desempenho). */
export async function openCamera(video: HTMLVideoElement, deviceId?: string): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new CameraError(
      'unsupported',
      'Este navegador não permite usar a câmera. Use Chrome, Edge ou Firefox atualizados, em um endereço https.',
    );
  }

  // Ao tentar de novo, libera a câmera aberta antes.
  if (video.srcObject instanceof MediaStream) {
    video.srcObject.getTracks().forEach((t) => t.stop());
    video.srcObject = null;
  }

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
    if (name === 'NotAllowedError' || name === 'SecurityError') {
      throw new CameraError(
        'denied',
        'A câmera foi bloqueada. Clique no ícone de câmera na barra de endereço, permita o acesso e tente de novo.',
      );
    }
    if (name === 'NotReadableError' || name === 'AbortError') {
      throw new CameraError(
        'busy',
        'A câmera está sendo usada por outro programa (videochamada?). Feche-o e tente de novo.',
      );
    }
    if (name === 'NotFoundError' || name === 'OverconstrainedError') {
      throw new CameraError('missing', 'Nenhuma câmera foi encontrada neste computador.');
    }
    throw new CameraError('unknown', 'Não foi possível abrir a câmera.');
  }

  video.srcObject = stream;
  video.muted = true;
  video.playsInline = true;
  await video.play();
  if (video.videoWidth === 0) {
    await new Promise<void>((resolve) => video.addEventListener('loadedmetadata', () => resolve(), { once: true }));
  }
  return stream;
}
