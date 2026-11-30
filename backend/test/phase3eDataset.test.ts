import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';

import { phase3dTasks } from '../src/research/fixtures/phase3dScenarios.ts';
import { phase3eDocument, validatePhase3eDataset } from '../src/research/fixtures/phase3eScenarios.ts';

test('phase 3E keeps the 12 phase 3D scenarios and freezes 30 validated tasks', () => {
  assert.deepEqual(validatePhase3eDataset(), []);
  const document = phase3eDocument();
  assert.equal(document.scenarioCount, 30);
  assert.equal(document.experimentId, 'phase3e-scenarios');
  const previous = phase3dTasks();
  assert.equal(previous.length, 12);
  for (const [index, earlier] of previous.entries()) {
    const task = document.tasks[index];
    assert.equal(task?.scenarioId, earlier.scenarioId);
    assert.deepEqual(task?.snapshot, earlier.snapshot);
    assert.deepEqual(task?.requiredRecovery, earlier.requiredRecovery);
    assert.deepEqual(task?.unverified, ['availability']);
  }
  assert.equal(document.tasks.filter(task => task.requiresBacktracking).length, 1);
  assert.equal(document.tasks.find(task => task.scenarioId === 'unspecified-availability')?.expectedFeasibility, 'NOT_EVALUABLE');
  const frozen = JSON.parse(readFileSync(new URL('../research-output/phase3e/phase3e-scenarios.tasks.json', import.meta.url), 'utf8'));
  assert.equal(frozen.scenarioCount, 30);
  assert.deepEqual(frozen.tasks, document.tasks);
  const phase3d = JSON.parse(readFileSync(new URL('../research-output/phase3d/phase3d-scenarios.tasks.json', import.meta.url), 'utf8'));
  const phase3a = JSON.parse(readFileSync(new URL('../research-output/phase3a/phase3a-manual.summary.json', import.meta.url), 'utf8'));
  assert.equal(phase3d.scenarioCount, 12);
  assert.equal(phase3a.experimentId, 'phase3a-manual');
});
