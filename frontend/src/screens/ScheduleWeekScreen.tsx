import React, { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';

import { Screen } from '../components/Screen';
import { Card } from '../components/Card';
import { colors } from '../theme/colors';
import { Button } from '../components/Button';
import { toast } from '../utils/toast';
import { useAuth } from '../auth/AuthContext';
import * as authApi from '../api/auth';
import { eventScheduleSummary, formatCivilDate } from '../utils/eventOccurrences';

export function ScheduleWeekScreen() {
  const nav = useNavigation<any>();
  const { state } = useAuth();
  const [events, setEvents] = useState<authApi.EventItem[]>([]);
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async () => {
    const token = state.accessToken;
    if (!token) return;
    setLoading(true);
    try {
      const resp = await authApi.listEvents(token, { view: 'definitions' });
      const unique = new Map<string, authApi.EventItem>();
      for (const event of resp.events) {
        if (!event.startDate || !event.endDate) continue;
        unique.set(event.id, event);
      }
      setEvents(Array.from(unique.values()));
    } catch (e: any) {
      toast(String(e?.message ?? 'Failed to load'));
    } finally {
      setLoading(false);
    }
  }, [state.accessToken]);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh])
  );

  return (
    <Screen style={{ padding: 0 }}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.topRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.hTitle}>Modify schedule</Text>
          </View>
          <Pressable onPress={() => nav.goBack()} style={({ pressed }) => [styles.iconBtn, pressed ? { opacity: 0.85 } : null]}>
            <Text style={styles.iconText}>←</Text>
          </Pressable>
        </View>

        <Card>
          <View style={{ gap: 10 }}>
            {events.length === 0 ? (
              <Text style={styles.mutedSmall}>{loading ? 'Loading…' : 'No events'}</Text>
            ) : (
              events.map(event => (
                <View key={event.id} style={styles.item}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.name}>{event.title}</Text>
                    <Text style={styles.meta}>
                      {event.startTime} – {event.endTime}
                    </Text>
                    <Text style={styles.meta}>{eventScheduleSummary(definitionOf(event))}</Text>
                    <Text style={styles.meta}>
                      {formatCivilDate(event.startDate ?? '')} – {formatCivilDate(event.endDate ?? '')}
                    </Text>
                  </View>
                  <Button title="Edit" small onPress={() => nav.navigate('EventDetail', { id: event.id })} />
                </View>
              ))
            )}
          </View>

          <View style={{ height: 12 }} />
          <Button title="Add Event" variant="primary" full onPress={() => nav.navigate('EventDetail', {})} />
        </Card>
      </ScrollView>
    </Screen>
  );
}

function definitionOf(event: authApi.EventItem) {
  return {
    id: event.id,
    title: event.title,
    startDate: event.startDate ?? '',
    endDate: event.endDate ?? '',
    startTime: event.startTime ?? '',
    endTime: event.endTime ?? '',
    repeat: event.repeat,
    repeatDay: event.repeatDay,
    repeatMonth: event.repeatMonth,
    repeatDays: event.repeatDays,
    customDates: event.customDates,
    excludedDates: event.excludedDates,
  };
}

const styles = StyleSheet.create({
  content: {
    padding: 14,
    paddingBottom: 30,
    gap: 12,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  hTitle: {
    color: colors.text,
    fontSize: 22,
    fontWeight: '900',
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconText: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '900',
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface2,
    padding: 10,
    borderRadius: 14,
  },
  name: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '900',
  },
  meta: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: '700',
    marginTop: 2,
  },
  mutedSmall: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: '700',
  },
});
