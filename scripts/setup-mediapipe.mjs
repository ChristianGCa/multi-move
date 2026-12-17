// Copies the MediaPipe wasm runtime and downloads the pose models into
// public/mediapipe/, so the game never loads anything from a third-party CDN.
import { createHash } from 'node:crypto';
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const target = join(root, 'public', 'mediapipe');

// Versão e conteúdo fixos: o endereço "latest" muda sem aviso.
const MODELS = {
  'pose_landmarker_lite.task': {
    url: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',
    sha256: '59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a',
  },
  'pose_landmarker_full.task': {
    url: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task',
    sha256: '5134a3aad27a58b93da0088d431f366da362b44e3ccfbe3462b3827a839011b1',
  },
};

const sha256 = (data) => createHash('sha256').update(data).digest('hex');

async function isReady(path, hash) {
  try {
    return sha256(await readFile(path)) === hash;
  } catch {
    return false;
  }
}

await mkdir(join(target, 'models'), { recursive: true });
// Apaga o anterior: arquivos de outra versão não podem sobrar.
await rm(join(target, 'wasm'), { recursive: true, force: true });
await cp(join(root, 'node_modules', '@mediapipe', 'tasks-vision', 'wasm'), join(target, 'wasm'), {
  recursive: true,
});
console.log('[mediapipe] wasm copiado');

for (const [name, { url, sha256: hash }] of Object.entries(MODELS)) {
  const file = join(target, 'models', name);
  if (await isReady(file, hash)) continue;
  console.log(`[mediapipe] baixando ${name}...`);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Falha ao baixar ${name}: HTTP ${res.status}`);
  const data = Buffer.from(await res.arrayBuffer());
  if (sha256(data) !== hash) throw new Error(`${name} veio diferente do esperado: confira a versão do modelo.`);
  await writeFile(file, data);
}
console.log('[mediapipe] modelos prontos');
