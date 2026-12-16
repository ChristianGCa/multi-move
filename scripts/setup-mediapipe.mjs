// Copies the MediaPipe wasm runtime and downloads the pose models into
// public/mediapipe/, so the game never loads anything from a third-party CDN.
import { cp, mkdir, stat, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const target = join(root, 'public', 'mediapipe');

const MODELS = {
  'pose_landmarker_lite.task':
    'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/latest/pose_landmarker_lite.task',
  'pose_landmarker_full.task':
    'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/latest/pose_landmarker_full.task',
};

async function exists(path) {
  try {
    return (await stat(path)).size > 0;
  } catch {
    return false;
  }
}

await mkdir(join(target, 'models'), { recursive: true });
await cp(join(root, 'node_modules', '@mediapipe', 'tasks-vision', 'wasm'), join(target, 'wasm'), {
  recursive: true,
});
console.log('[mediapipe] wasm copiado');

for (const [name, url] of Object.entries(MODELS)) {
  const file = join(target, 'models', name);
  if (await exists(file)) continue;
  console.log(`[mediapipe] baixando ${name}...`);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Falha ao baixar ${name}: HTTP ${res.status}`);
  await writeFile(file, Buffer.from(await res.arrayBuffer()));
}
console.log('[mediapipe] modelos prontos');
