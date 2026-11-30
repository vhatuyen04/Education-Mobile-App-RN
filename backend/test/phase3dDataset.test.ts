import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';

import { buildScenarioSnapshot, phase3dDocument, validatePhase3dDataset } from '../src/research/fixtures/phase3dScenarios.ts';

test('phase 3D snapshots match the fixed expectations before they are frozen', () => {
  assert.deepEqual(validatePhase3dDataset(), []);
  const document = phase3dDocument();
  assert.equal(document.scenarioCount, 12);
  assert.equal(document.experimentId, 'phase3d-scenarios');
  for (const task of document.tasks) {
    assert.deepEqual(task.snapshot, buildScenarioSnapshot(task.source));
    assert.equal(task.asOf, '2026-11-21');
  }
  const frozen = JSON.parse(readFileSync(new URL('../research-output/phase3d/phase3d-scenarios.tasks.json', import.meta.url), 'utf8'));
  assert.equal(frozen.scenarioCount, 12);
  assert.deepEqual(frozen.tasks, document.tasks);
  const phase3a = JSON.parse(readFileSync(new URL('../research-output/phase3a/phase3a-manual.summary.json', import.meta.url), 'utf8'));
  assert.equal(phase3a.experimentId, 'phase3a-manual');
});
