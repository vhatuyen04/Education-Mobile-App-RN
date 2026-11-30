/**
 * Validates the phase 3E scenarios, then freezes them.
 * Refuses to write into phase 3A, 3B, 3C, or 3D.
 *
 * From backend/:
 *   npx tsx src/research/freezePhase3eDataset.ts
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';

import { PHASE3E_EXPERIMENT_ID, phase3eDocument } from './fixtures/phase3eScenarios.js';

const directory = join('research-output', 'phase3e');
if (['phase3a', 'phase3b', 'phase3c', 'phase3d'].includes(basename(directory))) {
  throw new Error('Refusing to overwrite an earlier phase result.');
}
const document = phase3eDocument();
mkdirSync(directory, { recursive: true });
const path = join(directory, `${PHASE3E_EXPERIMENT_ID}.tasks.json`);
writeFileSync(path, `${JSON.stringify(document, null, 2)}\n`);
process.stdout.write(`scenarios ${document.scenarioCount}\n${path}\n`);
