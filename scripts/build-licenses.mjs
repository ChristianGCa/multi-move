// Gera public/licenses.txt com o texto completo das licenças: elas precisam
// acompanhar o jogo publicado, não só o repositório.
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

const PARTS = [
  ['MultiMove', 'LICENSE'],
  ['MediaPipe Tasks Vision e modelo Pose Landmarker', 'third_party/mediapipe/LICENSE'],
  ['Three.js', 'node_modules/three/LICENSE'],
  ['Press Start 2P', 'src/theme/fonts/OFL.txt'],
];

const line = '='.repeat(78);
const texts = await Promise.all(
  PARTS.map(async ([name, file]) => `${line}\n${name}\n${line}\n\n${(await readFile(join(root, file), 'utf8')).trim()}\n`),
);
await writeFile(join(root, 'public', 'licenses.txt'), texts.join('\n\n'));
console.log('[licenças] public/licenses.txt gerado');
