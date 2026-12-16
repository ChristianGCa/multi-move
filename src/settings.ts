import type { ModelQuality } from './pose/PoseDetector';

/** Configurações persistidas no localStorage (PRD §8). Cresce a cada fase. */
export interface Settings {
  modelQuality: ModelQuality;
  mirror: boolean;
  debugSkeleton: boolean;
  /** Pessoas procuradas pelo detector. 2 é bem mais pesado (refaz a busca a cada frame). */
  maxPeople: 1 | 2;
  smoothing: boolean;
}

const KEY = 'multimove.settings.v1';

const DEFAULTS: Settings = {
  modelQuality: 'lite',
  mirror: true,
  debugSkeleton: true,
  maxPeople: 1,
  smoothing: true,
};

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? { ...DEFAULTS, ...(JSON.parse(raw) as Partial<Settings>) } : { ...DEFAULTS };
  } catch {
    return { ...DEFAULTS };
  }
}

export function saveSettings(settings: Settings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    // Modo privado ou armazenamento cheio: segue sem salvar.
  }
}
