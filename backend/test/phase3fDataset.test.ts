import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';

import { phase3fDocument, phase3fReferences, validatePhase3fDataset } from '../src/research/fixtures/phase3fScenarios.ts';

test('phase 3F freezes 12 increasing scenarios and keeps references out of planner inputs', () => {
  assert.deepEqual(validatePhase3fDataset(), []);
  const document = phase3fDocument();
  assert.equal(document.scenarioCount, 12);
  assert.equal(document.experimentId, 'phase3f-scenarios');
  const references = phase3fReferences();
  assert.equal(references.length, 12);
  assert.equal(JSON.stringify(document).includes('recoveryDate'), false);
  assert.equal(document.tasks.filter(task => task.requiresBacktracking).length, 2);
  assert.equal(document.tasks.filter(task => task.expectedFeasibility === 'FEASIBLE').length, 8);
  assert.equal(document.tasks.filter(task => task.expectedFeasibility === 'INFEASIBLE').length, 4);
  for (let index = 1; index < document.tasks.length; index += 1) {
    const previous = document.tasks[index - 1];
    const current = document.tasks[index];
    assert.ok(previous && current);
    assert.ok(current.requiredCount > previous.requiredCount);
    assert.ok(current.candidateDates > previous.candidateDates);
  }
  const frozen = JSON.parse(readFileSync(new URL('../research-output/phase3f/phase3f-scenarios.tasks.json', import.meta.url), 'utf8'));
  const storedReferences = JSON.parse(readFileSync(new URL('../research-output/phase3f/phase3f-scenarios.references.json', import.meta.url), 'utf8'));
  assert.deepEqual(frozen.tasks, document.tasks);
  assert.equal(storedReferences.excludedFromPlannerInputs, true);
  assert.equal(storedReferences.references.filter((item: { assignments: unknown[] }) => item.assignments.length > 0).length, 8);
  const phase3e = JSON.parse(readFileSync(new URL('../research-output/phase3e/phase3e-scenarios.tasks.json', import.meta.url), 'utf8'));
  const phase3a = JSON.parse(readFileSync(new URL('../research-output/phase3a/phase3a-manual.summary.json', import.meta.url), 'utf8'));
  assert.equal(phase3e.scenarioCount, 30);
  assert.equal(phase3a.experimentId, 'phase3a-manual');
});
