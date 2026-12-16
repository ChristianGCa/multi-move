import { FilesetResolver, PoseLandmarker, type NormalizedLandmark } from '@mediapipe/tasks-vision';

export type ModelQuality = 'lite' | 'full';
export type Pose = NormalizedLandmark[];

const BASE = `${import.meta.env.BASE_URL}mediapipe`;

/**
 * Wrapper do PoseLandmarker. Tudo é carregado de public/mediapipe/
 * (sem CDN de terceiros) e roda localmente no navegador.
 */
export class PoseDetector {
  private landmarker: PoseLandmarker | null = null;
  private lastTimestamp = -1;
  private resetting = false;
  delegate: 'GPU' | 'CPU' = 'GPU';

  private constructor(
    public readonly quality: ModelQuality,
    public readonly numPoses: number,
  ) {}

  static async create(quality: ModelQuality, numPoses = 2): Promise<PoseDetector> {
    const detector = new PoseDetector(quality, numPoses);
    const fileset = await FilesetResolver.forVisionTasks(`${BASE}/wasm`);
    const options = (delegate: 'GPU' | 'CPU') => ({
      baseOptions: {
        modelAssetPath: `${BASE}/models/pose_landmarker_${quality}.task`,
        delegate,
      },
      runningMode: 'VIDEO' as const,
      numPoses,
      minPoseDetectionConfidence: 0.5,
      minPosePresenceConfidence: 0.5,
      minTrackingConfidence: 0.5,
    });

    try {
      detector.landmarker = await PoseLandmarker.createFromOptions(fileset, options('GPU'));
    } catch (err) {
      console.warn('[pose] GPU indisponível, usando CPU', err);
      detector.delegate = 'CPU';
      detector.landmarker = await PoseLandmarker.createFromOptions(fileset, options('CPU'));
    }
    return detector;
  }

  /** Detecta poses no frame atual. Coordenadas normalizadas (0–1) da imagem NÃO espelhada. */
  detect(video: HTMLVideoElement, now: number): Pose[] {
    if (!this.landmarker || this.resetting) return [];
    // O MediaPipe exige timestamps estritamente crescentes.
    const ts = now <= this.lastTimestamp ? this.lastTimestamp + 1 : now;
    this.lastTimestamp = ts;
    return this.landmarker.detectForVideo(video, ts).landmarks;
  }

  /**
   * Esquece as pessoas que estava rastreando e volta a procurar do zero.
   * Reaplicar as opções reconstrói o grafo do MediaPipe (o modelo continua carregado).
   * Usado quando o rastreio de uma pose escorrega para outra pessoa e fica preso lá.
   */
  async resetTracking(): Promise<void> {
    if (!this.landmarker || this.resetting) return;
    this.resetting = true;
    try {
      await this.landmarker.setOptions({ numPoses: this.numPoses });
    } finally {
      this.resetting = false;
    }
  }

  close(): void {
    this.landmarker?.close();
    this.landmarker = null;
  }
}

export const POSE_CONNECTIONS = PoseLandmarker.POSE_CONNECTIONS;
