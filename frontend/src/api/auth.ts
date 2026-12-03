import { API_BASE_URL } from '../config/api';
import { createSessionGate, type SessionSnapshot } from '../auth/refreshGate';
import { createSessionCoordinator } from '../auth/sessionCoordinator';

export type AuthUser = {
  id: string;
  email: string;
  name: string | null;
  role?: 'USER' | 'ADMIN';
};

export type AuthTokens = {
  accessToken: string;
  refreshToken: string;
};

export type AuthResponse = {
  user: AuthUser;
} & AuthTokens;

export type { SessionSnapshot };

let persistSession: ((next: SessionSnapshot | null) => Promise<void>) | null = null;

const coordinator = createSessionCoordinator({
  persist: async next => {
    await persistSession?.(next);
  },
});

export function configureSessionPersistence(persist: (next: SessionSnapshot | null) => Promise<void>) {
  persistSession = persist;
}

export function currentSessionGeneration() {
  return coordinator.currentGeneration();
}

export function currentRefreshToken() {
  return coordinator.getSession()?.refreshToken ?? null;
}

export function adoptSession(next: SessionSnapshot | null, seenGeneration?: number) {
  return coordinator.adoptSession(next, seenGeneration);
}

export function subscribeSession(listener: (next: SessionSnapshot | null) => void) {
  return coordinator.subscribe(listener);
}

export async function replaceSession(next: SessionSnapshot) {
  await coordinator.replaceSession(next);
}

export async function dropSession() {
  await coordinator.dropSession();
}

const gate = createSessionGate({
  getSession: () => coordinator.getSession(),
  getGeneration: () => coordinator.currentGeneration(),
  setSession: (next, generation) => coordinator.replaceSession(next, generation),
  clearSession: () => coordinator.dropSession(),
  refresh: async refreshToken => {
    const resp = await postJson<AuthResponse>('/auth/refresh', { refreshToken });
    return { user: resp.user, accessToken: resp.accessToken, refreshToken: resp.refreshToken };
  },
});

async function readBody(res: Response): Promise<any> {
  const text = await res.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

async function postJson<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  const data = await readBody(res);

  if (!res.ok) {
    const message = data?.error ?? `Request failed (${res.status})`;
    throw new Error(message);
  }

  return data as T;
}

export class RequestError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

async function authorized<T>(
  method: 'GET' | 'POST' | 'PUT' | 'DELETE',
  path: string,
  body: unknown,
  _accessToken: string
): Promise<T> {
  return gate.withAuthRetry(async accessToken => {
    const debugPlanner = __DEV__ && path === '/auth/ai/goal';
    const res = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers: {
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        Authorization: `Bearer ${accessToken}`,
        ...(debugPlanner && { 'X-SmartGoal-Debug': 'planner' }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const data = await readBody(res);
    if (debugPlanner) {
      console.info('SmartGoal planner endpoint', JSON.stringify({
        origin: new URL(API_BASE_URL).origin, status: res.status, traceId: res.headers.get('X-SmartGoal-Trace'),
        model: data?.plannerTrace?.model, pid: data?.plannerTrace?.pid,
      }));
      for (const event of data?.plannerTrace?.events ?? []) {
        const { raw, normalized, ...summary } = event;
        console.info('SmartGoal planner attempt', JSON.stringify(summary));
        for (const row of raw) console.info('SmartGoal planner step', JSON.stringify({
          traceId: event.correlationId, attempt: event.attempt, submitted: row, normalized: normalized?.[row.stepNumber - 1]?.schedule ?? null,
        }));
      }
    }
    if (!res.ok) {
      throw new RequestError(data?.error ?? `Request failed (${res.status})`, res.status);
    }
    return data as T;
  });
}

async function deleteJsonAuth<T>(path: string, accessToken: string): Promise<T> {
  return authorized<T>('DELETE', path, undefined, accessToken);
}

async function postJsonAuth<T>(path: string, body: unknown, accessToken: string): Promise<T> {
  return authorized<T>('POST', path, body, accessToken);
}

async function getJsonAuth<T>(path: string, accessToken: string): Promise<T> {
  return authorized<T>('GET', path, undefined, accessToken);
}

async function putJsonAuth<T>(path: string, body: unknown, accessToken: string): Promise<T> {
  return authorized<T>('PUT', path, body, accessToken);
}

export async function register(email: string, password: string, name?: string): Promise<AuthResponse> {
  return postJson<AuthResponse>('/auth/register', { email, password, name });
}

export async function login(email: string, password: string): Promise<AuthResponse> {
  return postJson<AuthResponse>('/auth/login', { email, password });
}

export async function logout(refreshToken: string): Promise<{ ok: true }> {
  return postJson<{ ok: true }>('/auth/logout', { refreshToken });
}

export async function updateMeName(accessToken: string, name: string): Promise<{ user: AuthUser }> {
  return putJsonAuth<{ user: AuthUser }>('/auth/me', { name }, accessToken);
}

export async function changeMyPassword(
  accessToken: string,
  body: { oldPassword: string; newPassword: string; confirmNewPassword: string }
): Promise<{ ok: true }> {
  return putJsonAuth<{ ok: true }>('/auth/me/password', body, accessToken);
}

export type AiGoalSuggestion = {
  title: string;
  description?: string;
  field: LeaderboardField;
  deadline: string;
  expectation?: string;
  requirement: string;
  difficultyScore: number;
  difficultyConfidence: number;
  difficultyReason: string;
  pointsAwarded: number;
  xpAwarded: number;
  rankingEligible?: boolean;
  rankingEligibilityReason?: string;
  suggestionToken?: string;
  steps: AiGoalStep[];
};

export type AiGoalStepSchedule =
  | { type: 'none' }
  | { type: 'once'; due: string }
  | { type: 'repeat'; repeat: string; repeatDay?: number; repeatMonth?: number; repeatDays?: number[]; customDates?: string[] | null };

export type AiGoalStep = {
  durationMinutes?: number;
  text: string;
  description?: string;
  schedule: AiGoalStepSchedule;
};

export type AiGoalSuggestResponse =
  | { ok: false; message: string; questions: string[]; planDeadline?: string }
  | { ok: true; suggestion: AiGoalSuggestion };

export async function aiSuggestGoal(
  accessToken: string,
  body: { prompt: string; deadline?: string; deadlineConfirmed?: boolean; intensity?: 'Light' | 'Normal' | 'Hard'; mode?: 'planner' | 'recommendation'; rankingMode?: boolean }
): Promise<AiGoalSuggestResponse> {
  return postJsonAuth<AiGoalSuggestResponse>('/auth/ai/goal', body, accessToken);
}

export type DashboardGoal = {
  id: string;
  title: string;
  progressPct: number;
  todayPct?: number | null;
  dueAt: string | null;
  rankField?: LeaderboardField | null;
} | null;

export type GoalItem = {
  id: string;
  title: string;
  description?: string | null;
  requirement?: string | null;
  expectation?: string | null;
  requirementSource?: 'USER' | 'AI' | null;
  rankField?: LeaderboardField | null;
  progressPct: number;
  recoveryOccurrences?: RecoveryOccurrence[];
  dueAt: string | null;
  createdAt?: string | null;
  completed: boolean;
  pointsAwarded?: number | null;
  xpAwarded?: number | null;
  difficultyScore?: number | null;
  rankingEligible?: boolean | null;
  rankingEligibilityReason?: string | null;
  deletedAt?: string | null;
  failedAt?: string | null;
  failedReason?: 'EXPIRED' | 'GAVE_UP' | null;
  completedAt?: string | null;
};

export type DashboardEvent = {
  id: string;
  title: string;
  startAt: string;
  endAt: string | null;
  repeat: string | null;
} | null;

export type EventItem = {
  id: string;
  title: string;
  description?: string | null;
  startAt: string;
  endAt: string | null;
  repeat: string | null;
  repeatDay?: number | null;
  repeatMonth?: number | null;
  repeatDays?: number[] | null;
  customDates?: string[] | null;
  excludedDates?: string[] | null;
  startDate?: string | null;
  endDate?: string | null;
  startTime?: string | null;
  endTime?: string | null;
  seriesId?: string | null;
  seriesStartAt?: string | null;
  seriesEndAt?: string | null;
  occurrenceDate?: string | null;
};

export type EventWriteBody = {
  title: string;
  description?: string | null;
  startDate: string;
  endDate: string;
  startTime: string;
  endTime: string;
  repeat: string;
  repeatDay?: number | null;
  repeatMonth?: number | null;
  repeatDays?: number[];
  customDates?: string[];
  excludedDates?: string[];
};

export type TodayStepItem = {
  id: string;
  goalId: string;
  goalTitle: string;
  text: string;
  dueAt: string | null;
  repeat: string | null;
  repeatDay: number | null;
  repeatMonth: number | null;
  repeatDays?: number[] | null;
  doneToday: boolean;
  recoveryToday?: boolean;
  scheduledDate?: string;
};

export type DashboardResponse = {
  recoveryAsOf?: string;
  recoveryTimeZone?: string | null;
  score: number;
  xp: number;
  level: number;
  goalStreakDays: number;
  lastGoalCompletedAt: string | null;
  tasksPlanned: number;
  nextGoal: DashboardGoal;
  nextEvent: DashboardEvent;
  todayEvents: EventItem[];
  todayGoals: Exclude<DashboardGoal, null>[];
  todaySteps: TodayStepItem[];
};

export type SmartGoalProofStatus = 'PENDING_UPLOAD' | 'PENDING_REVIEW' | 'APPROVED' | 'REJECTED' | 'NEEDS_CLARIFICATION';

export type SmartGoalProofAttempt = {
  id: string;
  goalId?: string;
  status: SmartGoalProofStatus;
  requirementText: string | null;
  proofUrl: string | null;
  aiFeedback: string | null;
  moderationStatus?: 'CLEAR' | 'FLAGGED' | 'UNCERTAIN' | null;
  moderationNote?: string | null;
  reviewedBy?: string | null;
  awardedPoints?: number | null;
  awardedXp?: number | null;
  createdAt: string;
  updatedAt: string;
};

export type AdminSmartGoalProofAttempt = {
  id: string;
  userId: string;
  userEmail?: string | null;
  username?: string | null;
  goalId: string;
  goalTitle?: string | null;
  goalDescription?: string | null;
  requirement?: string | null;
  difficultyScore?: number | null;
  potentialRankingPoints?: number | null;
  status: SmartGoalProofStatus;
  requirementText: string | null;
  proofKey: string | null;
  proofUrl: string | null;
  aiFeedback: string | null;
  moderationStatus?: 'CLEAR' | 'FLAGGED' | 'UNCERTAIN' | null;
  moderationNote?: string | null;
  moderationLimitation?: string | null;
  challengeCode?: string | null;
  awardedPoints?: number | null;
  awardedXp?: number | null;
  createdAt?: string;
  updatedAt?: string;
};

export type UserNotificationItem = {
  id: string;
  type: string;
  title: string;
  body: string;
  data: any | null;
  createdAt: string | null;
  readAt: string | null;
};

export async function openRankingProof(
  accessToken: string,
  goalId: string
): Promise<{ attemptId: string; status: SmartGoalProofStatus; challengeCode: string | null; challengeExpiresAt: string | null; aiFeedback: string | null }> {
  return postJsonAuth(`/auth/goals/${goalId}/proof-attempts/challenge`, {}, accessToken);
}

export async function presignSmartGoalProof(
  accessToken: string,
  goalId: string,
  body: { requirementText?: string | null; contentType?: string; fileExt?: string }
): Promise<{ attemptId: string; status: SmartGoalProofStatus; uploadUrl: string; proofKey: string; proofUrl?: string | null; challengeCode: string; challengeExpiresAt: string }> {
  return postJsonAuth(`/auth/goals/${goalId}/proof-attempts/presign`, body, accessToken);
}

export async function submitSmartGoalProof(
  accessToken: string,
  goalId: string,
  attemptId: string
): Promise<{ attempt: Pick<SmartGoalProofAttempt, 'id' | 'status' | 'aiFeedback'> }> {
  return postJsonAuth(`/auth/goals/${goalId}/proof-attempts/${attemptId}/submit`, {}, accessToken);
}

export async function deleteSmartGoalProofAttempt(accessToken: string, goalId: string, attemptId: string): Promise<{ ok: true }> {
  return deleteJsonAuth(`/auth/goals/${goalId}/proof-attempts/${encodeURIComponent(attemptId)}`, accessToken);
}

export async function deleteSmartGoalProofsForGoal(accessToken: string, goalId: string): Promise<{ ok: true; deleted: number; keptApproved: number }> {
  return deleteJsonAuth(`/auth/goals/${goalId}/proof-attempts`, accessToken);
}

export async function getSmartGoalProofAttempt(
  accessToken: string,
  goalId: string,
  attemptId: string
): Promise<{ attempt: SmartGoalProofAttempt }> {
  return getJsonAuth(`/auth/goals/${goalId}/proof-attempts/${attemptId}`, accessToken);
}

export async function presignMySmartGoalProofView(
  accessToken: string,
  goalId: string,
  attemptId: string
): Promise<{ url: string; expiresInSec: number }> {
  return postJsonAuth(`/auth/goals/${goalId}/proof-attempts/${encodeURIComponent(attemptId)}/presign-view`, {}, accessToken);
}

export async function getLatestSmartGoalProofAttempt(
  accessToken: string,
  goalId: string
): Promise<{ attempt: SmartGoalProofAttempt | null }> {
  return getJsonAuth(`/auth/goals/${goalId}/proof-attempts/latest`, accessToken);
}

export async function listMySmartGoalProofAttempts(accessToken: string): Promise<{ attempts: Array<SmartGoalProofAttempt & { goalId: string }> }> {
  return getJsonAuth('/auth/me/proof-attempts', accessToken);
}

export type ScoreHistoryPoint = { ts: number; score: number };

export async function getMyScoreHistory(accessToken: string): Promise<{ points: ScoreHistoryPoint[] }> {
  return getJsonAuth('/auth/me/score-history', accessToken);
}

export async function appendMyScoreHistoryPoint(
  accessToken: string,
  body: { score: number; ts?: number }
): Promise<{ ok: true } | { ok: boolean }> {
  return postJsonAuth('/auth/me/score-history/append', body, accessToken);
}

export async function listMyNotifications(
  accessToken: string,
  opts?: { sinceMs?: number }
): Promise<{ notifications: UserNotificationItem[] }> {
  const sp = new URLSearchParams();
  if (opts?.sinceMs != null) sp.set('sinceMs', String(opts.sinceMs));
  const qs = sp.toString();
  return getJsonAuth(`/auth/me/notifications${qs ? `?${qs}` : ''}`, accessToken);
}

export async function mockReviewSmartGoalProof(
  accessToken: string,
  goalId: string,
  attemptId: string,
  body: { decision: 'APPROVE' | 'REJECT'; feedback?: string }
): Promise<{ attempt: Pick<SmartGoalProofAttempt, 'id' | 'status' | 'aiFeedback'> }> {
  return postJsonAuth(`/auth/goals/${goalId}/proof-attempts/${attemptId}/mock-review`, body, accessToken);
}

export async function adminListProofAttempts(
  accessToken: string,
  opts?: { status?: SmartGoalProofStatus }
): Promise<{ attempts: AdminSmartGoalProofAttempt[] }> {
  const sp = new URLSearchParams();
  if (opts?.status) sp.set('status', opts.status);
  const qs = sp.toString();
  return getJsonAuth(`/auth/admin/proof-attempts${qs ? `?${qs}` : ''}`, accessToken);
}

export async function adminPresignProofAttemptView(
  accessToken: string,
  attemptId: string
): Promise<{ url: string; expiresInSec: number }> {
  return postJsonAuth(`/auth/admin/proof-attempts/${encodeURIComponent(attemptId)}/presign-view`, {}, accessToken);
}

export async function adminDecideProofAttempt(
  accessToken: string,
  attemptId: string,
  body: {
    decision: 'APPROVE' | 'REJECT';
    feedback?: string | null;
    challengeCode?: string;
    usernameConfirmed?: boolean;
    achievementConfirmed?: boolean;
    username?: string;
  }
): Promise<{ attempt: AdminSmartGoalProofAttempt } | { attempt: any }> {
  return postJsonAuth(`/auth/admin/proof-attempts/${encodeURIComponent(attemptId)}/decision`, body, accessToken);
}

export async function adminHideProofAttempt(accessToken: string, attemptId: string): Promise<{ ok: true }> {
  return postJsonAuth(`/auth/admin/proof-attempts/${encodeURIComponent(attemptId)}/hide`, {}, accessToken);
}

export async function adminAiReviewProofAttempt(
  accessToken: string,
  attemptId: string
): Promise<{ attempt: AdminSmartGoalProofAttempt } | { attempt: any }> {
  return postJsonAuth(`/auth/admin/proof-attempts/${encodeURIComponent(attemptId)}/ai-review`, {}, accessToken);
}

export async function adminGetAutoAiReviewSetting(accessToken: string): Promise<{ enabled: boolean }> {
  return getJsonAuth('/auth/admin/settings/auto-ai-review', accessToken);
}

export async function adminSetAutoAiReviewSetting(accessToken: string, body: { enabled: boolean }): Promise<{ enabled: boolean }> {
  return postJsonAuth('/auth/admin/settings/auto-ai-review', body, accessToken);
}

export type LeaderboardField = 'Sport' | 'Academy' | 'Entertainment';

export type LeaderboardEntry = {
  userId: string;
  name: string;
  points: number;
  rank: number | null;
};

export type LeaderboardFieldResponse = {
  field: LeaderboardField;
  topUser: string | null;
  leaders: LeaderboardEntry[];
  me: LeaderboardEntry;
};

export type LeaderboardFieldPageResponse = LeaderboardFieldResponse & {
  total: number;
  limit: number;
  offset: number;
};

export type LeaderboardResponse = {
  leaderboards: LeaderboardFieldResponse[];
};

export async function getDashboard(accessToken: string): Promise<DashboardResponse> {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  const clientToday = `${now.getFullYear()}-${month}-${day}`;
  let timeZone = '';
  try {
    timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  } catch {
    timeZone = '';
  }
  const params = new URLSearchParams({ clientToday });
  if (timeZone) params.set('timeZone', timeZone);
  return getJsonAuth<DashboardResponse>(`/auth/dashboard?${params.toString()}`, accessToken);
}

export async function toggleGoalStepCompletion(
  accessToken: string,
  params: { goalId: string; stepId: string; dateIso: string; done: boolean; timeZone?: string }
): Promise<{ ok: true }> {
  return postJsonAuth<{ ok: true }>(
    `/auth/goals/${encodeURIComponent(params.goalId)}/steps/${encodeURIComponent(params.stepId)}/completion`,
    { date: params.dateIso, done: params.done, ...(params.timeZone ? { timeZone: params.timeZone } : null) },
    accessToken
  );
}

export async function getLeaderboard(accessToken: string): Promise<LeaderboardResponse> {
  return getJsonAuth<LeaderboardResponse>('/auth/leaderboard', accessToken);
}

export async function getLeaderboardField(
  accessToken: string,
  params: { field: LeaderboardField; limit?: number; offset?: number }
): Promise<LeaderboardFieldPageResponse> {
  const sp = new URLSearchParams();
  sp.set('field', params.field);
  if (params.limit !== undefined) sp.set('limit', String(params.limit));
  if (params.offset !== undefined) sp.set('offset', String(params.offset));
  const qs = sp.toString();
  return getJsonAuth<LeaderboardFieldPageResponse>(`/auth/leaderboard/field?${qs}`, accessToken);
}

export type ProvedRankingGoal = {
  goalId: string;
  title: string;
  rankField: LeaderboardField | null;
};

export async function getProvedRankingGoals(
  accessToken: string,
  userId: string
): Promise<{ userId: string; name: string; goals: ProvedRankingGoal[] }> {
  return getJsonAuth(`/auth/leaderboard/users/${encodeURIComponent(userId)}/proved-goals`, accessToken);
}

export async function listGoals(accessToken: string, opts?: { includeDeleted?: boolean; includeFailed?: boolean }): Promise<{ goals: GoalItem[] }> {
  const sp = new URLSearchParams();
  if (opts?.includeDeleted) sp.set('includeDeleted', '1');
  if (opts?.includeFailed) sp.set('includeFailed', '1');
  try {
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    if (timeZone) sp.set('timeZone', timeZone);
  } catch {
    // The server uses its own calendar day when the device zone is unavailable.
  }
  const qs = sp.toString();
  return getJsonAuth<{ goals: GoalItem[] }>(`/auth/goals${qs ? `?${qs}` : ''}`, accessToken);
}

export async function failGoal(accessToken: string, goalId: string, body: { reason: 'EXPIRED' | 'GAVE_UP' }): Promise<any> {
  return postJsonAuth(`/auth/goals/${encodeURIComponent(goalId)}/fail`, body, accessToken);
}

export async function getGoal(accessToken: string, id: string): Promise<{ goal: GoalItem }> {
  const sp = new URLSearchParams();
  try {
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    if (timeZone) sp.set('timeZone', timeZone);
  } catch {
    // The server uses its own calendar day when the device zone is unavailable.
  }
  const qs = sp.toString();
  return getJsonAuth<{ goal: GoalItem }>(`/auth/goals/${encodeURIComponent(id)}${qs ? `?${qs}` : ''}`, accessToken);
}

export async function createGoal(
  accessToken: string,
  body: {
    title: string;
    description?: string | null;
    requirement?: string | null;
    expectation?: string | null;
    rankField?: LeaderboardField;
    progressPct?: number;
    dueAt?: string;
    difficultyScore?: number;
    difficultyConfidence?: number;
    difficultyReason?: string;
    pointsAwarded?: number;
    xpAwarded?: number;
    rankingMode?: boolean;
    suggestionToken?: string;
  }
): Promise<{ goal: GoalItem }> {
  return postJsonAuth<{ goal: GoalItem }>('/auth/goals', body, accessToken);
}

export async function createGoalStep(
  accessToken: string,
  goalId: string,
  body: {
    text: string;
    description?: string | null;
    order?: number;
    dueAt?: string | null;
    repeat?: string | null;
    repeatDay?: number | null;
    repeatMonth?: number | null;
    repeatDays?: number[] | null;
    customDates?: string[] | null;
    durationMinutes?: number | null;
  }
): Promise<{ step: { id: string } }>
{
  return postJsonAuth<{ step: { id: string } }>(`/auth/goals/${encodeURIComponent(goalId)}/steps`, body, accessToken);
}

export type GoalStepItem = {
  id: string;
  goalId: string;
  text: string;
  description: string | null;
  order: number;
  dueAt: string | null;
  repeat: string | null;
  repeatDay: number | null;
  repeatMonth: number | null;
  repeatDays?: number[] | null;
  customDates?: string[] | null;
  durationMinutes?: number | null;
  createdAt?: string | null;
  archivedAt?: string | null;
  effectiveFrom?: string | null;
  effectiveUntil?: string | null;
  replacesStepId?: string | null;
  recoveryMoves?: RecoveryDates[];
};

export type StepHistory = {
  step: GoalStepItem;
  goalEditable: boolean;
  today: string;
  scheduledToday: boolean;
  doneToday: boolean;
  replacementStartsOn: string;
  archiveEffectiveUntil: string;
  effectiveStart: string;
  effectiveEnd: string | null;
  occurrences: Array<{ date: string; status: 'DONE' | 'MISSED' | 'TODO' | 'FUTURE' }>;
  completionDates?: string[];
  movedMisses?: Array<RecoveryDates & { originalStatus: 'MISSED' }>;
};

export type RecoveryDates = { missedDate: string; recoveryDate: string };
export type RecoveryMove = RecoveryDates & { stepId: string };
export type RecoveryOccurrence = RecoveryMove & { text: string; done: boolean; archived: boolean };
export type RecoveryWorkload =
  | { status: 'UNSPECIFIED' | 'UNRESTRICTED' }
  | { status: 'LIMITED'; minutes: number };
export type RecoveryLimits = {
  availability: {
    unavailableWeekdays: number[];
    unavailableDates: string[];
    workload: RecoveryWorkload;
  } | null;
  dailyWorkloadLimitMinutes?: number;
  unrestrictedWorkload?: true;
};
export type RecoveryPlanRequest = RecoveryLimits & { selectedStepIds?: string[] };
type RecoverySchedule =
  | { type: 'none' }
  | { type: 'once'; due: string }
  | { type: 'custom'; dates: string[] }
  | { type: 'repeat'; repeat: 'daily' | 'weekly' | 'monthly' | 'yearly'; repeatDay?: number; repeatDays?: number[]; repeatMonth?: number };
export type RecoveryContext = {
  canPlan: boolean;
  snapshot: {
    asOf: string;
    goal: { deadline: string | null };
    window?: { horizonEnd: string };
    occurrences?: Array<{ stepId: string; date: string; status: 'DONE' | 'MISSED' | 'TODO' | 'FUTURE' }>;
    steps: Array<{
      id: string;
      text: string;
      taskDurationMinutes: number | null;
      schedule: RecoverySchedule;
      occurrenceStatus?: 'scheduled' | 'unscheduled' | 'ambiguous';
      ambiguity?: string | null;
      lifecycle?: 'active' | 'archived';
    }>;
  };
  eligible: Array<{ stepId: string; missedDate: string }>;
  moves: RecoveryMove[];
  scope: { missedWindowDays: number; olderMissesNotAssessed: boolean; maxOccurrences?: number; planningHorizonDays?: number };
};
export type RecoveryCandidate = {
  id: string;
  source: 'A' | 'B' | 'C';
  moves: RecoveryMove[];
  quality: { minRemainingMinutes: number | null; deadlineBufferDays: number | null } | null;
  verification: {
    dateVerdict: 'PASS' | 'UNKNOWN' | 'FAIL';
    violationCodes: string[];
    notEvaluated: string[];
    rawCoverage: { covered: number; required: number };
    verifiedCoverage: { covered: number; required: number };
  };
};
export type VerifiedRecoveryCandidate = RecoveryCandidate & { expiresAt: number; applyToken: string };
export type RecoveryPlans = RecoveryContext & {
  selected?: RecoveryContext['eligible'];
  outcome: string;
  fullRecoveryInfeasible?: boolean;
  partialSearch?: {
    probes: number;
    searchNodes: number;
    budgetReached: boolean;
    excluded: Array<{ stepId: string; missedDate: string; reasons: string[] }>;
  };
  candidates: VerifiedRecoveryCandidate[];
  provisional: RecoveryCandidate[];
  recommendedCandidateId: string | null;
  limits?: { availability?: RecoveryLimits['availability']; dailyWorkloadLimitMinutes?: number | null };
  ruleReasons?: string[];
  dateShortfalls?: Array<{ stepId: string; requiredDates: number; availableDates: number }>;
  diagnostics?: Array<{ status: string; verdict?: 'PASS' | 'FAIL' | 'UNKNOWN' | null; notEvaluated: string[]; violationCodes?: string[] }>;
};

function recoveryPath(goalId: string, action: 'context' | 'plans' | 'apply') {
  return '/auth/goals/' + encodeURIComponent(goalId) + '/recovery/' + action;
}

export function getRecoveryContext(token: string, goalId: string) {
  return getJsonAuth<RecoveryContext>(recoveryPath(goalId, 'context'), token);
}

export function generateRecoveryPlans(token: string, goalId: string, request: RecoveryPlanRequest) {
  return postJsonAuth<RecoveryPlans>(recoveryPath(goalId, 'plans'), request, token);
}

export function applyRecoveryPlan(token: string, goalId: string, applyToken: string) {
  return postJsonAuth<{ moves: RecoveryMove[]; context: RecoveryContext }>(recoveryPath(goalId, 'apply'), { applyToken }, token);
}

function deviceTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  } catch {
    return '';
  }
}

export async function listGoalSteps(accessToken: string, goalId: string): Promise<{ steps: GoalStepItem[] }> {
  return getJsonAuth<{ steps: GoalStepItem[] }>(`/auth/goals/${encodeURIComponent(goalId)}/steps`, accessToken);
}

export async function updateGoalStep(
  accessToken: string,
  params: { goalId: string; stepId: string },
  body: { text?: string; description?: string | null; order?: number; dueAt?: string | null; repeat?: string | null; repeatDay?: number | null; repeatMonth?: number | null }
): Promise<{ step: GoalStepItem }>
{
  return putJsonAuth<{ step: GoalStepItem }>(
    `/auth/goals/${encodeURIComponent(params.goalId)}/steps/${encodeURIComponent(params.stepId)}`,
    body,
    accessToken
  );
}

export async function deleteGoalStep(
  accessToken: string,
  params: { goalId: string; stepId: string }
): Promise<{ ok: true }>
{
  const zone = deviceTimeZone();
  const query = zone ? `?timeZone=${encodeURIComponent(zone)}` : '';
  return deleteJsonAuth<{ ok: true }>(
    `/auth/goals/${encodeURIComponent(params.goalId)}/steps/${encodeURIComponent(params.stepId)}${query}`,
    accessToken
  );
}

export async function replaceGoalStep(
  accessToken: string,
  params: { goalId: string; stepId: string },
  body: {
    text: string;
    description?: string | null;
    order?: number;
    dueAt?: string | null;
    repeat?: string | null;
    repeatDay?: number | null;
    repeatMonth?: number | null;
    repeatDays?: number[] | null;
    customDates?: string[] | null;
    durationMinutes?: number | null;
  }
): Promise<{ step: GoalStepItem; archivedStepId: string }> {
  const zone = deviceTimeZone();
  return postJsonAuth(`/auth/goals/${encodeURIComponent(params.goalId)}/steps/${encodeURIComponent(params.stepId)}/replace`, { ...body, ...(zone ? { timeZone: zone } : null) }, accessToken);
}

export async function getStepHistory(accessToken: string, params: { goalId: string; stepId: string }): Promise<StepHistory> {
  const zone = deviceTimeZone();
  const query = zone ? `?timeZone=${encodeURIComponent(zone)}` : '';
  return getJsonAuth<StepHistory>(`/auth/goals/${encodeURIComponent(params.goalId)}/steps/${encodeURIComponent(params.stepId)}/history${query}`, accessToken);
}

export async function updateGoal(
  accessToken: string,
  id: string,
  body: {
    title?: string;
    description?: string | null;
    requirement?: string | null;
    rankField?: LeaderboardField | null;
    progressPct?: number;
    dueAt?: string | null;
    completed?: boolean;
  }
): Promise<{ goal: GoalItem; rewardsApplied?: { points: number; xp: number } | null }> {
  return putJsonAuth<{ goal: GoalItem; rewardsApplied?: { points: number; xp: number } | null }>(`/auth/goals/${id}`, body, accessToken);
}

export async function deleteGoal(accessToken: string, id: string): Promise<{ ok: true }> {
  return deleteJsonAuth<{ ok: true }>(`/auth/goals/${id}`, accessToken);
}

export async function listEvents(
  accessToken: string,
  params?: { from?: string; to?: string; view?: 'definitions' | 'occurrences' }
): Promise<{ events: EventItem[] }> {
  const sp = new URLSearchParams();
  if (params?.from) sp.set('from', params.from);
  if (params?.to) sp.set('to', params.to);
  if (params?.view) sp.set('view', params.view);
  const qs = sp.toString();
  return getJsonAuth<{ events: EventItem[] }>(`/auth/events${qs ? `?${qs}` : ''}`, accessToken);
}

export async function getEvent(accessToken: string, id: string): Promise<{ event: EventItem }> {
  return getJsonAuth<{ event: EventItem }>(`/auth/events/${id}`, accessToken);
}

export async function createEvent(accessToken: string, body: EventWriteBody): Promise<{ event: EventItem }> {
  return postJsonAuth<{ event: EventItem }>('/auth/events', body, accessToken);
}

export async function updateEvent(accessToken: string, id: string, body: EventWriteBody): Promise<{ event: EventItem }> {
  return putJsonAuth<{ event: EventItem }>(`/auth/events/${id}`, body, accessToken);
}

export type McpTokenRecord = {
  id: string;
  tokenPrefix: string;
  scopes: string[];
  expiresAt: string;
  revokedAt: string | null;
  createdAt: string;
};

export type McpTokenList = {
  serverUrl: string;
  cursorConfig: string;
  activeLimit: number;
  tokens: McpTokenRecord[];
};

export function listMcpTokens(accessToken: string) {
  return getJsonAuth<McpTokenList>('/auth/me/mcp-tokens', accessToken);
}

export function createMcpToken(accessToken: string, body: { includeWrite?: boolean } = {}) {
  return postJsonAuth<McpTokenRecord & { token: string; serverUrl: string; cursorConfig: string }>('/auth/me/mcp-tokens', body, accessToken);
}

export type RecoveryProposal = {
  id: string;
  goalId: string;
  goalTitle: string;
  expiresAt: string;
  readable: boolean;
  fullRecovery: boolean;
  moves: Array<{ stepId: string; stepText: string; missedDate: string; recoveryDate: string }>;
};

export function listRecoveryProposals(accessToken: string) {
  return getJsonAuth<{ proposals: RecoveryProposal[] }>('/auth/me/recovery-confirmations', accessToken);
}

export function applyRecoveryProposal(accessToken: string, id: string) {
  return postJsonAuth<{ moves: RecoveryProposal['moves'] }>(
    '/auth/me/recovery-confirmations/' + encodeURIComponent(id) + '/apply',
    { confirm: true },
    accessToken,
  );
}

export function revokeMcpToken(accessToken: string, id: string) {
  return deleteJsonAuth<{ ok: true }>(`/auth/me/mcp-tokens/${encodeURIComponent(id)}`, accessToken);
}

export async function deleteEvent(
  accessToken: string,
  id: string,
  opts?: { scope?: 'series' | 'single'; date?: string }
): Promise<{ ok: true }> {
  const sp = new URLSearchParams();
  if (opts?.scope) sp.set('scope', opts.scope);
  if (opts?.date) sp.set('date', opts.date);
  const qs = sp.toString();
  return deleteJsonAuth<{ ok: true }>(`/auth/events/${id}${qs ? `?${qs}` : ''}`, accessToken);
}
