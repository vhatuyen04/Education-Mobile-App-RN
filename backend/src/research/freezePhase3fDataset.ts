/**
 * Validates the phase 3F scenarios, then freezes tasks and references separately.
 * Refuses to write into phase 3A, 3B, 3C, 3D, or 3E.
 *
 * From backend/:
 *   npx tsx src/research/freezePhase3fDataset.ts
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';

import { PHASE3F_EXPERIMENT_ID, PHASE3F_RECORDED_AT, phase3fDocument, phase3fReferences } from './fixtures/phase3fScenarios.js';

const directory = join('research-output', 'phase3f');
if (['phase3a', 'phase3b', 'phase3c', 'phase3d', 'phase3e'].includes(basename(directory))) {
  throw new Error('Refusing to overwrite an earlier phase result.');
}
const document = phase3fDocument();
mkdirSync(directory, { recursive: true });
const tasksPath = join(directory, `${PHASE3F_EXPERIMENT_ID}.tasks.json`);
const referencesPath = join(directory, `${PHASE3F_EXPERIMENT_ID}.references.json`);
writeFileSync(tasksPath, `${JSON.stringify(document, null, 2)}\n`);
writeFileSync(referencesPath, `${JSON.stringify({
  experimentId: PHASE3F_EXPERIMENT_ID,
  recordedAt: PHASE3F_RECORDED_AT,
  excludedFromPlannerInputs: true,
  references: phase3fReferences(),
}, null, 2)}\n`);
process.stdout.write(`scenarios ${document.scenarioCount}\n${tasksPath}\n${referencesPath}\n`);
