import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import type { RootStackParamList } from './types';
import { BottomTabs } from './BottomTabs';
import { AuthStack } from './AuthStack';
import { GoalDetailScreen } from '../screens/GoalDetailScreen';
import { StepDetailScreen } from '../screens/StepDetailScreen';
import { TodayDetailsScreen } from '../screens/TodayDetailsScreen';
import { ScheduleWeekScreen } from '../screens/ScheduleWeekScreen';
import { EventDetailScreen } from '../screens/EventDetailScreen';
import { AiGoalRecommendationScreen } from '../screens/AiGoalRecommendationScreen';
import { NotificationListScreen } from '../screens/NotificationListScreen';
import { NotificationSettingsScreen } from '../screens/NotificationSettingsScreen';
import { ExternalAiScreen } from '../screens/ExternalAiScreen';
import { SmartGoalProofScreen } from '../screens/SmartGoalProofScreen';
import { ProgressScreen } from '../screens/ProgressScreen';
import { GoalsDetailsScreen } from '../screens/GoalsDetailsScreen';
import { AdminProofReviewScreen } from '../screens/AdminProofReviewScreen';
import { colors } from '../theme/colors';
import { useAuth } from '../auth/AuthContext';

const Stack = createNativeStackNavigator<RootStackParamList>();

export function RootStack() {
  const { state } = useAuth();

  if (state.isRestoring) {
    return null;
  }

  return (
    <Stack.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: colors.surface },
        headerTintColor: colors.text,
        contentStyle: { backgroundColor: colors.bg },
      }}
    >
      {state.accessToken ? (
        <>
          <Stack.Screen name="Tabs" component={BottomTabs} options={{ headerShown: false }} />
          <Stack.Screen name="GoalDetail" component={GoalDetailScreen} options={{ title: 'Goal detail', headerShown: false }} />
          <Stack.Screen name="StepDetail" component={StepDetailScreen} options={{ title: 'Step', headerShown: false }} />
          <Stack.Screen name="TodayDetails" component={TodayDetailsScreen} options={{ title: 'Details', headerShown: false }} />
          <Stack.Screen name="ScheduleWeek" component={ScheduleWeekScreen} options={{ title: 'Modify schedule', headerShown: false }} />
          <Stack.Screen name="EventDetail" component={EventDetailScreen} options={{ title: 'Event details', headerShown: false }} />
          <Stack.Screen name="NotificationList" component={NotificationListScreen} options={{ title: 'Notifications', headerShown: false }} />
          <Stack.Screen name="NotificationSettings" component={NotificationSettingsScreen} options={{ title: 'Notification settings' }} />
          <Stack.Screen name="ExternalAi" component={ExternalAiScreen} options={{ title: 'External AI' }} />
          <Stack.Screen name="GoalsDetails" component={GoalsDetailsScreen} options={{ title: 'Goals details' }} />
          <Stack.Screen name="SmartGoalProof" component={SmartGoalProofScreen} options={{ title: 'Ranking proof' }} />
          <Stack.Screen name="AiGoalRecommendation" component={AiGoalRecommendationScreen} options={{ title: 'AI recommendation', headerShown: false }} />
          <Stack.Screen name="Progress" component={ProgressScreen} options={{ title: 'Progress', headerShown: false }} />
          <Stack.Screen name="AdminProofReview" component={AdminProofReviewScreen} options={{ title: 'Admin', headerShown: false }} />
        </>
      ) : (
        <Stack.Screen name="Auth" component={AuthStack} options={{ headerShown: false }} />
      )}
    </Stack.Navigator>
  );
}
