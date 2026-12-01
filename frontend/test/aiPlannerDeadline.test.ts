import assert from 'node:assert/strict';
import test from 'node:test';

import { resolvePlannerDeadline } from '../src/components/aiPlannerDeadline.ts';
import { previewRewardsForDeadline } from '../src/motivation/deadlineDifficulty.ts';

test('deadline field validates calendar input independently of goal language', () => {
  const now = new Date(2026, 10, 24, 12);
  for (const input of ['2026-12-20', '12/20/2026']) {
    const result = resolvePlannerDeadline(input, now);
    assert.ok(result.kind === 'resolved');
    assert.equal(result.civil, '2026-12-20');
  }
  assert.equal(resolvePlannerDeadline('', now).kind, 'missing');
  assert.equal(resolvePlannerDeadline('2026-02-30', now).kind, 'invalid');
  assert.equal(resolvePlannerDeadline('2026-11-23', now).kind, 'past');
});

test('the preview hides ranking value independently of XP, including after deadline changes', () => {
  const base = {
    difficultyScore: 80,
    pointsAwarded: 100,
    xpAwarded: 100,
    suggestedDeadline: '2026-11-15',
    now: new Date('2026-11-01T12:00:00Z'),
  };
  for (const chosenDeadline of ['2026-11-15', '2026-12-27']) {
    const on = previewRewardsForDeadline({ ...base, chosenDeadline, rankingMode: true });
    assert.ok(on.pointsAwarded > 0);
    assert.ok(on.xpAwarded > 0);
    assert.deepEqual(previewRewardsForDeadline({ ...base, chosenDeadline, rankingMode: false }), { ...on, pointsAwarded: 0 });
    assert.deepEqual(previewRewardsForDeadline({ ...base, chosenDeadline, rankingMode: true, pointsAwarded: 0 }), { ...on, pointsAwarded: 0 });
  }
});
