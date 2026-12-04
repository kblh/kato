// Doplní chybějící ID položek přímo do souborů lekcí.
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { addIdsInDir } from './lib/ids.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const n = addIdsInDir(join(root, 'kato-data', 'lessons'));
console.log(n ? `Doplněno ${n} ID.` : 'Žádné chybějící ID.');
