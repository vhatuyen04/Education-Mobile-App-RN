export type RootStackParamList = {
  Auth: undefined;
  Tabs: undefined;
  GoalDetail: { id?: string; title?: string } | undefined;
  StepDetail: { goalId: string; stepId: string; occurrenceDate?: string };
  TodayDetails: undefined;
  GoalsDetails: undefined;
  ScheduleWeek: undefined;
  EventDetail: { id?: string } | undefined;
  NotificationList: undefined;
  NotificationSettings: undefined;
  ExternalAi: undefined;
  AiGoalRecommendation: { id: string };
  Progress: { focusProofs?: boolean } | undefined;
  SmartGoalProof: { goalId: string; goalTitle: string; requirementText?: string | null };
  AdminProofReview: undefined;
};

export type TabsParamList = {
  Home: undefined;
  Calendar: { openEventId?: string; openEventStartAt?: string } | undefined;
  Goals: undefined;
  Ranking: undefined;
  Profile: undefined;
};
