import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { Screen } from '../components/Screen';
import { Card } from '../components/Card';
import { colors } from '../theme/colors';
import { Button } from '../components/Button';
import { toast } from '../utils/toast';
import { useAuth } from '../auth/AuthContext';
import * as authApi from '../api/auth';
import type { RootStackParamList } from '../navigation/types';
import { eventOccurrences, eventScheduleSummary } from '../utils/eventOccurrences';

type CalendarRecovery = authApi.RecoveryOccurrence & { goalId: string };

type CalendarOccurrence = {
  key: string;
  definitionId: string;
  date: string;
  title: string;
  startAt: string;
  endAt: string;
  summary: string;
};

function pad2(n: number) {
  return n < 10 ? `0${n}` : `${n}`;
}

function daysInMonth(year: number, monthIndex0: number) {
  return new Date(year, monthIndex0 + 1, 0).getDate();
}

function mondayIndexOfFirstDay(year: number, monthIndex0: number) {
  const js = new Date(year, monthIndex0, 1).getDay();
  return (js + 6) % 7;
}

function monthCivilRange(year: number, monthIndex0: number) {
  const last = daysInMonth(year, monthIndex0);
  return {
    from: `${year}-${pad2(monthIndex0 + 1)}-01`,
    to: `${year}-${pad2(monthIndex0 + 1)}-${pad2(last)}`,
  };
}

function isDefinition(event: authApi.EventItem): event is authApi.EventItem & {
  startDate: string;
  endDate: string;
  startTime: string;
  endTime: string;
} {
  return Boolean(event.startDate && event.endDate && event.startTime && event.endTime);
}

export function CalendarScreen() {
  const nav = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const route = useRoute<RouteProp<{ Calendar: { openEventId?: string; openEventStartAt?: string } | undefined }, 'Calendar'>>();
  const { state } = useAuth();

  const [viewDate, setViewDate] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [definitions, setDefinitions] = useState<authApi.EventItem[]>([]);
  const [recovery, setRecovery] = useState<CalendarRecovery[]>([]);
  const [dayChoices, setDayChoices] = useState<{ events: CalendarOccurrence[]; recovery: CalendarRecovery[] } | null>(null);
  const [gridWidth, setGridWidth] = useState<number | null>(null);
  const lastAutoOpenedEventId = useRef<string | null>(null);

  const year = viewDate.getFullYear();
  const monthIndex0 = viewDate.getMonth();
  const monthLabel = useMemo(() => viewDate.toLocaleDateString(undefined, { month: 'long', year: 'numeric' }), [viewDate]);
  const monthDays = useMemo(() => daysInMonth(year, monthIndex0), [year, monthIndex0]);
  const firstOffset = useMemo(() => mondayIndexOfFirstDay(year, monthIndex0), [year, monthIndex0]);
  const cellSize = useMemo(() => {
    if (!gridWidth) return null;
    const size = Math.floor(gridWidth / 7);
    return size > 0 ? size : null;
  }, [gridWidth]);

  const gridCells = useMemo(() => {
    const cells: Array<{ key: string; day: number | null }> = [];
    for (let i = 0; i < firstOffset; i++) cells.push({ key: `e_${i}`, day: null });
    for (let d = 1; d <= monthDays; d++) cells.push({ key: `d_${d}`, day: d });
    while (cells.length % 7 !== 0) cells.push({ key: `t_${cells.length}`, day: null });
    return cells;
  }, [firstOffset, monthDays]);

  const calendarEvents = useMemo(() => {
    const range = monthCivilRange(year, monthIndex0);
    const seen = new Set<string>();
    const items: CalendarOccurrence[] = [];
    for (const definition of definitions) {
      if (!isDefinition(definition)) continue;
      for (const occurrence of eventOccurrences(definition, range.from, range.to)) {
        const key = `${definition.id}@${occurrence.date}`;
        if (seen.has(key)) continue;
        seen.add(key);
        items.push({
          key,
          definitionId: definition.id,
          date: occurrence.date,
          title: definition.title,
          startAt: occurrence.startAt,
          endAt: occurrence.endAt,
          summary: eventScheduleSummary(definition),
        });
      }
    }
    return items;
  }, [definitions, monthIndex0, year]);

  const refresh = useCallback(async () => {
    const token = state.accessToken;
    if (!token) return;
    const [events, goals] = await Promise.allSettled([
      authApi.listEvents(token, { view: 'definitions' }),
      authApi.listGoals(token, { includeFailed: true }),
    ]);
    if (goals.status === 'fulfilled') {
      setRecovery(goals.value.goals.flatMap(goal => (goal.recoveryOccurrences ?? []).map(row => ({ ...row, goalId: goal.id }))));
    } else {
      toast('Failed to load recovery dates');
    }
    try {
      if (events.status === 'rejected') throw events.reason;
      const resp = events.value;
      const unique = new Map<string, authApi.EventItem>();
      for (const event of resp.events) unique.set(event.id, event);
      setDefinitions(Array.from(unique.values()));
    } catch (e: any) {
      toast(String(e?.message ?? 'Failed to load'));
    }
  }, [state.accessToken]);

  useEffect(() => {
    const startAt = route.params?.openEventStartAt;
    if (!startAt) return;
    const d = new Date(startAt);
    if (Number.isNaN(d.getTime())) return;
    const target = new Date(d.getFullYear(), d.getMonth(), 1);
    if (target.getFullYear() === viewDate.getFullYear() && target.getMonth() === viewDate.getMonth()) return;
    setViewDate(target);
  }, [route.params?.openEventStartAt, viewDate]);

  useEffect(() => {
    const eventId = route.params?.openEventId;
    if (!eventId || lastAutoOpenedEventId.current === eventId) return;
    lastAutoOpenedEventId.current = eventId;
    nav.navigate('EventDetail', { id: eventId });
    nav.setParams?.({ openEventId: undefined, openEventStartAt: undefined });
  }, [nav, route.params?.openEventId]);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh])
  );

  function formatTimeRange(startAt: string, endAt: string) {
    const start = new Date(startAt);
    const end = new Date(endAt);
    const startTxt = start.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
    const endTxt = end.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
    return `${startTxt} – ${endTxt}`;
  }

  function openEvent(definitionId: string) {
    setDayChoices(null);
    nav.navigate('EventDetail', { id: definitionId });
  }

  function openDay(day: number) {
    const date = `${year}-${pad2(monthIndex0 + 1)}-${pad2(day)}`;
    const unique = new Map<string, CalendarOccurrence>();
    for (const event of calendarEvents) {
      if (event.date === date) unique.set(event.definitionId, event);
    }
    const events = Array.from(unique.values());
    const moves = recovery.filter(row => row.recoveryDate === date);
    if (events.length + moves.length === 0) return;
    if (events.length === 1 && !moves.length) {
      openEvent(events[0].definitionId);
      return;
    }
    setDayChoices({ events, recovery: moves });
  }

  return (
    <Screen style={{ padding: 0 }}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.topRow}>
          <View>
            <Text style={styles.hTitle}>Calendar</Text>
          </View>
        </View>

        <Card>
          <View style={styles.calHeader}>
            <Button title="◀" small onPress={() => setViewDate(d => new Date(d.getFullYear(), d.getMonth() - 1, 1))} />
            <Text style={styles.calMonth}>{monthLabel}</Text>
            <Button title="▶" small onPress={() => setViewDate(d => new Date(d.getFullYear(), d.getMonth() + 1, 1))} />
          </View>

          <View style={styles.weekdayRow}>
            {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => (
              <Text key={d} style={styles.weekday}>{d}</Text>
            ))}
          </View>

          <View
            style={[styles.grid, cellSize ? { width: cellSize * 7 } : null]}
            onLayout={e => setGridWidth(e.nativeEvent.layout.width)}
          >
            {gridCells.map(cell => {
              if (!cell.day) {
                return (
                  <View
                    key={cell.key}
                    style={[styles.cell, !cellSize ? styles.cellFallback : null, cellSize ? { width: cellSize, height: cellSize } : null, styles.cellEmpty]}
                  />
                );
              }
              const date = `${year}-${pad2(monthIndex0 + 1)}-${pad2(cell.day)}`;
              const count = calendarEvents.filter(event => event.date === date).length + recovery.filter(row => row.recoveryDate === date).length;
              const has = count > 0;
              const dotOpacity = 0.25 + Math.min(4, count) * 0.18;
              return (
                <Pressable
                  key={cell.key}
                  onPress={() => openDay(cell.day as number)}
                  style={({ pressed }) => [
                    styles.cell,
                    !cellSize ? styles.cellFallback : null,
                    cellSize ? { width: cellSize, height: cellSize } : null,
                    has ? styles.cellHas : null,
                    pressed ? { opacity: 0.85 } : null,
                  ]}
                >
                  <Text style={styles.dayText}>{cell.day}</Text>
                  {has ? (
                    <View style={styles.dotRow}>
                      <View style={[styles.dot, { opacity: dotOpacity }]} />
                    </View>
                  ) : null}
                </Pressable>
              );
            })}
          </View>

          <View style={{ height: 10 }} />
          <Button title="Modify schedule" full onPress={() => nav.navigate('ScheduleWeek')} />
        </Card>
      </ScrollView>

      <Modal visible={dayChoices != null} transparent animationType="fade" onRequestClose={() => setDayChoices(null)}>
        <View style={styles.backdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setDayChoices(null)} />
          <View style={styles.sheet}>
            <View style={styles.sheetHead}>
              <Text style={styles.sheetTitle}>{dayChoices?.recovery.length ? 'Day schedule' : 'Events'}</Text>
              <Pressable onPress={() => setDayChoices(null)} hitSlop={10}>
                <Text style={styles.close}>✕</Text>
              </Pressable>
            </View>
            {!dayChoices?.recovery.length ? <Text style={styles.mutedSmall}>Choose an event to edit or delete</Text> : null}
            <View style={styles.divider} />
            <ScrollView style={styles.choiceList}>
              {dayChoices?.events.map(event => (
                <Pressable key={event.definitionId} onPress={() => openEvent(event.definitionId)} style={styles.choiceRow}>
                  <Text style={styles.modalName}>{event.title}</Text>
                  <Text style={styles.modalMeta}>
                    {formatTimeRange(event.startAt, event.endAt)} · {event.summary}
                  </Text>
                </Pressable>
              ))}
              {dayChoices?.recovery.map(row => (
                <Pressable key={row.stepId + '@' + row.recoveryDate} style={styles.choiceRow} onPress={() => {
                  setDayChoices(null);
                  nav.navigate('StepDetail', { goalId: row.goalId, stepId: row.stepId, occurrenceDate: row.recoveryDate });
                }}>
                  <Text style={styles.modalName}>{row.text}</Text>
                  <Text style={styles.modalMeta}>Recovery · moved from {row.missedDate}{row.done ? ' · Done' : ''}</Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: 14, paddingBottom: 30, gap: 12 },
  topRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  hTitle: { color: colors.text, fontSize: 26, fontWeight: '900' },
  calHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  calMonth: { color: colors.text, fontSize: 14, fontWeight: '900' },
  weekdayRow: { flexDirection: 'row', marginTop: 12, paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: colors.line },
  weekday: { flex: 1, textAlign: 'center', color: colors.muted, fontSize: 11, fontWeight: '900' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 10, alignSelf: 'center' },
  cell: { borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface2, padding: 6, justifyContent: 'space-between' },
  cellFallback: { width: `${100 / 7}%`, aspectRatio: 1 },
  cellEmpty: { backgroundColor: 'rgba(255,255,255,0.02)', borderColor: colors.line },
  cellHas: { backgroundColor: 'rgba(139, 203, 255, 0.08)' },
  dayText: { color: colors.text, fontWeight: '900', fontSize: 12 },
  dotRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 6 },
  dot: { width: 10, height: 10, borderRadius: 99, backgroundColor: colors.primary },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'center', padding: 16 },
  sheet: { backgroundColor: colors.surface, borderRadius: 18, borderWidth: 1, borderColor: colors.line, padding: 14 },
  sheetHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingBottom: 8 },
  sheetTitle: { color: colors.text, fontSize: 14, fontWeight: '900' },
  close: { color: colors.text, fontSize: 16, fontWeight: '900' },
  mutedSmall: { color: colors.muted, fontSize: 12, fontWeight: '700' },
  divider: { height: 1, backgroundColor: colors.line, marginVertical: 12 },
  choiceList: { maxHeight: 320 },
  choiceRow: {
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface2,
    borderRadius: 14,
    padding: 12,
    marginBottom: 10,
  },
  modalName: { color: colors.text, fontSize: 15, fontWeight: '900' },
  modalMeta: { color: colors.muted, fontSize: 12, fontWeight: '700', marginTop: 4 },
});
