/**
 * Validates the phase 3D scenarios, then freezes them.
 * Refuses to write into phase 3A, 3B, or 3C.
 *
 * From backend/:
 *   npx tsx src/research/freezePhase3dDataset.ts
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';

import { PHASE3D_EXPERIMENT_ID, phase3dDocument } from './fixtures/phase3dScenarios.js';

const directory = join('research-output', 'phase3d');
if (basename(directory) === 'phase3a' || basename(directory) === 'phase3b' || basename(directory) === 'phase3c') {
  throw new Error('Refusing to write a phase 3A, 3B, or 3C result.');
}
const document = phase3dDocument();
mkdirSync(directory, { recursive: true });
const path = join(directory, `${PHASE3D_EXPERIMENT_ID}.tasks.json`);
writeFileSync(path, `${JSON.stringify(document, null, 2)}\n`);
process.stdout.write(`scenarios ${document.scenarioCount}\n${path}\n`);
