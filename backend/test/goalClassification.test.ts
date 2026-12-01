import assert from 'node:assert/strict';
import test from 'node:test';
import jwt from 'jsonwebtoken';

import { classifyCreatedGoal, rewardsAfterDeadlineChange, rewardsForDifficultyScore, stableDifficultyScore } from '../src/goals/classifyGoal.ts';
import { userCompletionDecision } from '../src/goals/lifecycle.ts';
import { rankingRewardsForMode, rankingSubmissionDenial } from '../src/goals/rankingEligibility.ts';
import { acceptAiSuggestion, AI_SUGGESTION_PURPOSE, signAiSuggestion, type TrustedAiSuggestion } from '../src/goals/suggestionToken.ts';

const secret = 'test-suggestion-secret';

function trusted(partial: Partial<TrustedAiSuggestion> = {}): TrustedAiSuggestion {
  return {
    difficultyScore: 40,
    difficultyConfidence: 0.7,
    difficultyReason: 'Steady practice',
    pointsAwarded: rewardsForDifficultyScore(40).pointsAwarded,
    xpAwarded: rewardsForDifficultyScore(40).xpAwarded,
    requirement: 'Practice daily',
    rankField: 'Academy',
    title: 'Practice piano',
    deadline: '2026-12-01',
    rankingEligible: false,
    rankingEligibilityReason: 'Ordinary practice',
    ...partial,
  };
}

function completionStatus(created: ReturnType<typeof classifyCreatedGoal>) {
  return userCompletionDecision(
    { completed: false, failedAt: null, requirementSource: created.requirementSource, difficultyScore: created.difficultyScore },
    true
  );
}

test('difficulty scores snap to the same 5-point band', () => {
  assert.equal(stableDifficultyScore(63), 65);
  assert.equal(stableDifficultyScore(67), 65);
  assert.equal(stableDifficultyScore(1), 5);
  assert.equal(stableDifficultyScore(100), 100);
  assert.equal(rewardsForDifficultyScore(stableDifficultyScore(63)).xpAwarded, rewardsForDifficultyScore(65).xpAwarded);
});

test('a signed AI suggestion is classified from the token, including an empty requirement', () => {
  const suggestion = trusted({ requirement: '', pointsAwarded: 0, xpAwarded: 0 });
  const token = signAiSuggestion('user-1', suggestion, secret);
  const accepted = acceptAiSuggestion(token, secret, 'user-1', suggestion);
  assert.equal(accepted.ok, true);
  if (!accepted.ok) return;
  const created = classifyCreatedGoal(accepted.suggestion);
  assert.equal(created.requirementSource, 'AI');
  assert.equal(created.requiresProof, true);
  assert.equal(created.pointsAwarded, 0);
  assert.equal(created.xpAwarded, 0);
  assert.equal(completionStatus(created), 'complete');
});

test('a forged difficulty score without a suggestion token stays a custom goal', () => {
  const created = classifyCreatedGoal(null);
  assert.equal(created.requirementSource, 'USER');
  assert.equal(created.difficultyScore, null);
  assert.equal(created.pointsAwarded, 0);
  assert.equal(created.xpAwarded, 0);
  assert.equal(created.rankingEligible, false);
  assert.equal(completionStatus(created), 'complete');
});

test('Ranking Mode off saves zero scores and keeps the trusted XP', () => {
  const suggestion = trusted({ difficultyScore: 85, pointsAwarded: 92, xpAwarded: 92, rankingEligible: true });
  const token = signAiSuggestion('user-1', suggestion, secret);
  const accepted = acceptAiSuggestion(token, secret, 'user-1', suggestion);
  assert.ok(accepted.ok);
  const withMode = (mode: boolean | undefined) => classifyCreatedGoal({
    ...accepted.suggestion,
    ...rankingRewardsForMode(mode, accepted.suggestion.pointsAwarded, accepted.suggestion),
  });

  const off = withMode(false);
  assert.equal(off.requirementSource, 'AI');
  assert.equal(off.pointsAwarded, 0);
  assert.equal(off.xpAwarded, 92);
  assert.equal(off.rankingEligible, false);
  assert.equal(completionStatus(off), 'complete');
  assert.equal(rankingSubmissionDenial({ ...off, completed: true, failedAt: null, rankingSettled: false })?.status, 403);
  assert.equal(withMode(true).pointsAwarded, 92);
  assert.equal(withMode(true).rankingEligible, true);
  assert.deepEqual(withMode(undefined), withMode(true));

  const unrankedSuggestion = { ...suggestion, ...rankingRewardsForMode(false, suggestion.pointsAwarded, suggestion) };
  const unrankedToken = signAiSuggestion('user-1', unrankedSuggestion, secret);
  assert.equal(acceptAiSuggestion(unrankedToken, secret, 'user-1', unrankedSuggestion).ok, true);
  assert.equal(acceptAiSuggestion(unrankedToken, secret, 'user-1', suggestion).ok, false);
});

test('a farther saved deadline lowers difficulty and XP, while a closer one does not raise them', () => {
  const now = new Date('2026-11-01T12:00:00.000Z');
  const same = rewardsAfterDeadlineChange({
    difficultyScore: 80,
    pointsAwarded: rewardsForDifficultyScore(80).pointsAwarded,
    xpAwarded: rewardsForDifficultyScore(80).xpAwarded,
    fromDeadline: new Date('2026-12-01T00:00:00.000Z'),
    toDeadline: new Date('2026-12-01T22:59:59.000Z'),
    now,
  });
  assert.equal(same.difficultyScore, 80);
  assert.equal(same.pointsAwarded, rewardsForDifficultyScore(80).pointsAwarded);

  const farther = rewardsAfterDeadlineChange({
    difficultyScore: 80,
    pointsAwarded: rewardsForDifficultyScore(80).pointsAwarded,
    xpAwarded: rewardsForDifficultyScore(80).xpAwarded,
    fromDeadline: new Date('2026-11-15T00:00:00.000Z'),
    toDeadline: new Date('2026-12-27T00:00:00.000Z'),
    now,
  });
  assert.ok(farther.difficultyScore < 80);
  assert.equal(farther.pointsAwarded, rewardsForDifficultyScore(farther.difficultyScore).pointsAwarded);
  assert.equal(farther.xpAwarded, farther.pointsAwarded);

  const closer = rewardsAfterDeadlineChange({
    difficultyScore: 80,
    pointsAwarded: rewardsForDifficultyScore(80).pointsAwarded,
    xpAwarded: rewardsForDifficultyScore(80).xpAwarded,
    fromDeadline: new Date('2026-12-27T00:00:00.000Z'),
    toDeadline: new Date('2026-11-15T00:00:00.000Z'),
    now,
  });
  assert.equal(closer.difficultyScore, 80);
  assert.equal(closer.pointsAwarded, rewardsForDifficultyScore(80).pointsAwarded);
  assert.equal(closer.xpAwarded, rewardsForDifficultyScore(80).xpAwarded);

  const farm = rewardsAfterDeadlineChange({
    difficultyScore: 80,
    pointsAwarded: 0,
    xpAwarded: 0,
    fromDeadline: new Date('2026-11-15T00:00:00.000Z'),
    toDeadline: new Date('2026-12-27T00:00:00.000Z'),
    now,
  });
  assert.equal(farm.pointsAwarded, 0);
  assert.equal(farm.xpAwarded, 0);

  const unranked = rewardsAfterDeadlineChange({
    difficultyScore: 80,
    pointsAwarded: 0,
    xpAwarded: rewardsForDifficultyScore(80).xpAwarded,
    fromDeadline: new Date('2026-11-15T00:00:00.000Z'),
    toDeadline: new Date('2026-12-27T00:00:00.000Z'),
    now,
  });
  assert.deepEqual(unranked, { ...farther, pointsAwarded: 0 });
});

test('suggestion tokens reject bad signatures, expiry, other users, modified rewards, and other purposes', () => {
  const suggestion = trusted();
  const token = signAiSuggestion('user-1', suggestion, secret);
  assert.equal(acceptAiSuggestion(`${token}x`, secret, 'user-1', suggestion).ok, false);
  assert.equal(acceptAiSuggestion(token, secret, 'user-2', suggestion).error, 'Suggestion does not match this user');
  assert.equal(acceptAiSuggestion(token, secret, 'user-1', { ...suggestion, pointsAwarded: 1000 }).error, 'Suggestion does not match the goal');
  assert.equal(acceptAiSuggestion(token, secret, 'user-1', { ...suggestion, difficultyScore: 100 }).error, 'Suggestion does not match the goal');
  assert.equal(acceptAiSuggestion(token, secret, 'user-1', { ...suggestion, title: 'Different title' }).error, 'Suggestion does not match the goal');
  assert.equal(acceptAiSuggestion(token, secret, 'user-1', suggestion).ok, true);

  const expired = jwt.sign({ purpose: AI_SUGGESTION_PURPOSE, sub: 'user-1', ...suggestion, exp: Math.floor(Date.now() / 1000) - 60 }, secret);
  assert.equal(acceptAiSuggestion(expired, secret, 'user-1', suggestion).error, 'Suggestion expired');

  const wrongPurpose = jwt.sign({ purpose: 'access', sub: 'user-1', ...suggestion }, secret, { expiresIn: '1h' });
  assert.equal(acceptAiSuggestion(wrongPurpose, secret, 'user-1', suggestion).error, 'Invalid suggestion');
});
