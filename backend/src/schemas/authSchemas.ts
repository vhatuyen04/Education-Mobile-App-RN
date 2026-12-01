import { z } from 'zod';

export const RegisterSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
  name: z.string().min(1).optional(),
});

export const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export const LogoutSchema = z.object({
  refreshToken: z.string().min(1),
});

export const RefreshSchema = z.object({
  refreshToken: z.string().min(1),
});

export const UpdateMeSchema = z.object({
  name: z.string().min(1),
});

export const ChangePasswordSchema = z
  .object({
    oldPassword: z.string().min(1),
    newPassword: z.string().min(6),
    confirmNewPassword: z.string().min(6),
  })
  .superRefine((v, ctx) => {
    if (v.newPassword !== v.confirmNewPassword) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Passwords do not match', path: ['confirmNewPassword'] });
    }
  });

export const CreateGoalSchema = z.object({
  title: z.string().min(1),
  description: z.string().optional().nullable(),
  requirement: z.string().optional().nullable(),
  expectation: z.string().optional().nullable(),
  rankField: z.enum(['Sport', 'Academy', 'Entertainment']).optional(),
  progressPct: z.number().int().min(0).max(100).optional(),
  dueAt: z.string().datetime().optional(),
  difficultyScore: z.number().int().min(1).max(100).optional(),
  difficultyConfidence: z.number().min(0).max(1).optional(),
  difficultyReason: z.string().min(1).max(1000).optional(),
  pointsAwarded: z.number().int().min(0).max(1000).optional(),
  xpAwarded: z.number().int().min(0).max(100000).optional(),
  rankingMode: z.boolean().optional(),
  suggestionToken: z.string().min(1).optional(),
});

export const UpdateGoalSchema = z.object({
  title: z.string().min(1).optional(),
  description: z.string().optional().nullable(),
  requirement: z.string().optional().nullable(),
  rankField: z.enum(['Sport', 'Academy', 'Entertainment']).optional().nullable(),
  progressPct: z.number().int().min(0).max(100).optional(),
  dueAt: z.string().datetime().optional().nullable(),
  completed: z.boolean().optional(),
});

export const CreateEventSchema = z.object({
  title: z.string().min(1),
  description: z.string().optional().nullable(),
  startAt: z.string().datetime(),
  endAt: z.string().datetime().optional(),
  repeat: z.string().min(1).optional(),
  seriesEndAt: z.string().datetime().optional(),
});

export const EventDefinitionSchema = z.object({
  title: z.string().min(1),
  description: z.string().optional().nullable(),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startTime: z.string().regex(/^\d{2}:\d{2}$/),
  endTime: z.string().regex(/^\d{2}:\d{2}$/),
  repeat: z.string().min(1),
  repeatDay: z.number().int().optional().nullable(),
  repeatMonth: z.number().int().optional().nullable(),
  repeatDays: z.array(z.number().int()).optional(),
  customDates: z.array(z.string()).optional(),
  excludedDates: z.array(z.string()).optional(),
});

export const UpdateEventDefinitionSchema = EventDefinitionSchema.partial();

export const ListRangeSchema = z.object({
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
  view: z.enum(['definitions', 'occurrences']).optional(),
});

export const UpdateEventSchema = z.object({
  title: z.string().min(1).optional(),
  description: z.string().optional().nullable(),
  startAt: z.string().datetime().optional(),
  endAt: z.string().datetime().optional().nullable(),
  repeat: z.string().min(1).optional().nullable(),
  seriesEndAt: z.string().datetime().optional().nullable(),
});

export const LeaderboardFieldQuerySchema = z.object({
  field: z.enum(['Sport', 'Academy', 'Entertainment']),
  limit: z.coerce.number().int().min(1).max(100).optional(),
  offset: z.coerce.number().int().min(0).optional(),
});

export const AiGoalSuggestSchema = z.object({
  prompt: z.string().min(1),
  mode: z.enum(['planner', 'recommendation']).optional(),
  rankingMode: z.boolean().optional(),
  deadline: z.string().min(1).optional(),
  deadlineConfirmed: z.boolean().optional(),
  intensity: z.enum(['Light', 'Normal', 'Hard']).optional(),
});

const durationMinutes = z.number().int().positive().optional().nullable();

export const CreateGoalStepSchema = z.object({
  text: z.string().min(1),
  description: z.string().optional().nullable(),
  order: z.coerce.number().int().min(0).optional(),
  dueAt: z.string().datetime().optional().nullable(),
  repeat: z.string().min(1).optional().nullable(),
  repeatDay: z.coerce.number().int().optional().nullable(),
  repeatMonth: z.coerce.number().int().optional().nullable(),
  repeatDays: z.array(z.coerce.number().int()).max(31).optional().nullable(),
  customDates: z.array(z.string()).max(2000).optional().nullable(),
  durationMinutes,
  timeZone: z.string().min(1).max(80).optional(),
});

export const UpdateGoalStepSchema = z.object({
  text: z.string().min(1).optional(),
  description: z.string().optional().nullable(),
  order: z.coerce.number().int().min(0).optional(),
  dueAt: z.string().datetime().optional().nullable(),
  repeat: z.string().min(1).optional().nullable(),
  repeatDay: z.coerce.number().int().optional().nullable(),
  repeatMonth: z.coerce.number().int().optional().nullable(),
  durationMinutes,
});

export const ReplaceGoalStepSchema = CreateGoalStepSchema;

export const ToggleGoalStepCompletionSchema = z.object({
  date: z.string().datetime(),
  done: z.boolean(),
  timeZone: z.string().min(1).max(80).optional(),
});
