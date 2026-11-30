import assert from 'node:assert/strict';
import test from 'node:test';

import { clearedGoalStreak, nextGoalStreak } from '../src/goals/streak.ts';

test('each completed goal extends the streak, including several on the same day and after a gap', () => {
  const first = nextGoalStreak({ goalStreakDays: 0 }, new Date('2026-11-27T08:00:00.000Z'));
  const second = nextGoalStreak({ goalStreakDays: first.goalStreakDays }, new Date('2026-11-27T18:00:00.000Z'));
  const third = nextGoalStreak({ goalStreakDays: second.goalStreakDays }, new Date('2026-12-04T18:00:00.000Z'));
  assert.equal(first.goalStreakDays, 1);
  assert.equal(second.goalStreakDays, 2);
  assert.equal(third.goalStreakDays, 3);
});

test('a failed goal clears the streak', () => {
  assert.deepEqual(clearedGoalStreak(), { goalStreakDays: 0 });
  const again = nextGoalStreak({ goalStreakDays: clearedGoalStreak().goalStreakDays }, new Date('2026-11-27T18:00:00.000Z'));
  assert.equal(again.goalStreakDays, 1);
});
