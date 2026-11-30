import assert from 'node:assert/strict';
import test from 'node:test';

import { summarizeCoverageMetrics } from '../src/research/experiment/ruleExperiment.ts';

test('verified coverage counts only a PASS date verdict and keeps the shared denominator', () => {
  const metrics = summarizeCoverageMetrics([
    { required: 2, rawCovered: 2, dateVerdict: 'PASS' },
    { required: 1, rawCovered: 1, dateVerdict: 'UNKNOWN' },
    { required: 1, rawCovered: 1, dateVerdict: 'FAIL' },
    { required: 2, rawCovered: 0, dateVerdict: null },
  ]);
  assert.equal(metrics.rawCoverage.covered, 4);
  assert.equal(metrics.verifiedCoverage.covered, 2);
  assert.equal(metrics.rawCoverage.required, 6);
  assert.equal(metrics.verifiedCoverage.required, 6);
  assert.equal(metrics.verifiedCoverage.percentage, 2 / 6);
  assert.match(metrics.definition.denominator, /including rows with no plan/);
  assert.match(metrics.definition.verifiedCoverage, /date-level verdict is PASS/);
});
