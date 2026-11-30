import React, { useCallback, useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';

import { Screen } from '../components/Screen';
import { Card } from '../components/Card';
import { colors } from '../theme/colors';
import { Button } from '../components/Button';
import { ScheduleField } from '../components/ScheduleField';
import { SchedulePickerModal } from '../components/SchedulePickerModal';
import { toast } from '../utils/toast';
import { useAuth } from '../auth/AuthContext';
import * as authApi from '../api/auth';
import { autoScheduleRemindersForSignedInUser } from '../notifications/scheduler';
import { deviceCivilDate } from '../utils/recurrence';
import { eventScheduleText, formatCivilDate } from '../utils/eventOccurrences';
import { isRealCivilDate, parseScheduleShortText } from '../utils/stepSchedule';

export function EventDetailScreen() {
  const nav = useNavigation<any>();
  const route = useRoute<any>();
  const { state } = useAuth();
  const eventId: string | undefined = route.params?.id;

  const today = deviceCivilDate();
  const [title, setTitle] = useState('New event');
  const [description, setDescription] = useState('');
  const [startDate, setStartDate] = useState(formatCivilDate(today));
  const [endDate, setEndDate] = useState(formatCivilDate(today));
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('10:00');
  const [scheduleText, setScheduleText] = useState(`once:${today}`);
  const [excludedDates, setExcludedDates] = useState<string[]>([]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async () => {
    if (!eventId) return;
    const token = state.accessToken;
    if (!token) return;
    setLoading(true);
    try {
      const resp = await authApi.getEvent(token, eventId);
      const event = resp.event;
      setTitle(event.title);
      setDescription(event.description ?? '');
      setStartDate(formatCivilDate(event.startDate ?? today));
      setEndDate(formatCivilDate(event.endDate ?? event.startDate ?? today));
      setStartTime(event.startTime ?? '09:00');
      setEndTime(event.endTime ?? '10:00');
      setExcludedDates(event.excludedDates ?? []);
      if (event.startDate && event.endDate && event.startTime && event.endTime) {
        setScheduleText(eventScheduleText({
          startDate: event.startDate,
          endDate: event.endDate,
          startTime: event.startTime,
          endTime: event.endTime,
          repeat: event.repeat,
          repeatDay: event.repeatDay,
          repeatMonth: event.repeatMonth,
          repeatDays: event.repeatDays,
          customDates: event.customDates,
        }));
      }
    } catch (e: any) {
      toast(String(e?.message ?? 'Failed to load'));
    } finally {
      setLoading(false);
    }
  }, [eventId, state.accessToken, today]);

  useFocusEffect(
    useCallback(() => {
      if (!eventId) {
        const day = deviceCivilDate();
        setTitle('New event');
        setDescription('');
        setStartDate(formatCivilDate(day));
        setEndDate(formatCivilDate(day));
        setStartTime('09:00');
        setEndTime('10:00');
        setScheduleText(`once:${day}`);
        setExcludedDates([]);
        return;
      }
      void refresh();
    }, [eventId, refresh])
  );

  const range = useMemo(() => {
    const start = civilFromDmy(startDate);
    const end = civilFromDmy(endDate);
    if (!start || !end || end < start) return null;
    return { start, deadline: end };
  }, [endDate, startDate]);

  function openSchedule() {
    if (!range) {
      toast('Enter a start date and an end date first (DD-MM-YYYY)');
      return;
    }
    const start = range.start;
    if (scheduleText.startsWith('once:')) setScheduleText(`once:${start}`);
    setPickerOpen(true);
  }

  async function save() {
    if (loading) return;
    const token = state.accessToken;
    if (!token) {
      toast('Not signed in');
      return;
    }
    const start = civilFromDmy(startDate);
    const end = civilFromDmy(endDate);
    if (!start || !end) {
      toast('Use dates like 27-11-2026');
      return;
    }
    const schedule = scheduleFields(scheduleText.startsWith('once:') ? `once:${start}` : scheduleText);
    if ('error' in schedule) {
      toast(schedule.error);
      return;
    }
    const body: authApi.EventWriteBody = {
      title: title.trim() || 'New event',
      description: description.trim() || null,
      startDate: start,
      endDate: end,
      startTime: startTime.trim(),
      endTime: endTime.trim(),
      repeat: schedule.repeat,
      repeatDay: schedule.repeatDay,
      repeatMonth: schedule.repeatMonth,
      repeatDays: schedule.repeatDays,
      customDates: schedule.customDates,
      excludedDates,
    };
    setLoading(true);
    try {
      if (eventId) await authApi.updateEvent(token, eventId, body);
      else await authApi.createEvent(token, body);
      void autoScheduleRemindersForSignedInUser({ minIntervalMs: 0 });
      toast('Saved');
      nav.goBack();
    } catch (e: any) {
      toast(String(e?.message ?? 'Save failed'));
    } finally {
      setLoading(false);
    }
  }

  async function deleteEvent() {
    const token = state.accessToken;
    if (!token || !eventId) return;
    setLoading(true);
    try {
      await authApi.deleteEvent(token, eventId, { scope: 'series' });
      void autoScheduleRemindersForSignedInUser({ minIntervalMs: 0 });
      toast('Deleted');
      setConfirmOpen(false);
      nav.goBack();
    } catch (e: any) {
      toast(String(e?.message ?? 'Delete failed'));
    } finally {
      setLoading(false);
    }
  }

  return (
    <Screen style={{ padding: 0 }}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.topRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.hTitle}>{eventId ? 'Event details' : 'Add Event'}</Text>
          </View>
          <Pressable onPress={() => nav.goBack()} style={({ pressed }) => [styles.iconBtn, pressed ? { opacity: 0.85 } : null]}>
            <Text style={styles.iconText}>←</Text>
          </Pressable>
        </View>

        <Card>
          <Field label="Title" value={title} onChangeText={setTitle} />
          <View style={styles.row}>
            <Field label="Start date" value={startDate} onChangeText={setStartDate} placeholder="DD-MM-YYYY" />
            <Field label="End date" value={endDate} onChangeText={setEndDate} placeholder="DD-MM-YYYY" />
          </View>
          <View style={styles.row}>
            <Field label="Start time" value={startTime} onChangeText={setStartTime} placeholder="HH:MM" />
            <Field label="End time (same day)" value={endTime} onChangeText={setEndTime} placeholder="HH:MM" />
          </View>
          <ScheduleField value={scheduleText} onPress={openSchedule} />
          <Field label="Description" value={description} onChangeText={setDescription} multiline />

          <View style={styles.divider} />
          <View style={styles.rowEnd}>
            {eventId ? <Button title="Delete" variant="danger" onPress={() => setConfirmOpen(true)} /> : null}
            <Button title="Save" variant="primary" onPress={() => void save()} />
          </View>
        </Card>
      </ScrollView>

      {range ? (
        <SchedulePickerModal
          visible={pickerOpen}
          initialText={scheduleText}
          range={range}
          onCancel={() => setPickerOpen(false)}
          onConfirm={text => {
            setScheduleText(text);
            const parsed = parseScheduleShortText(text);
            if (parsed.dueAt && !parsed.repeat) {
              const once = parsed.dueAt.slice(0, 10);
              if (isRealCivilDate(once)) {
                setStartDate(formatCivilDate(once));
                const currentEnd = civilFromDmy(endDate);
                if (!currentEnd || currentEnd < once) setEndDate(formatCivilDate(once));
              }
            }
            setPickerOpen(false);
          }}
        />
      ) : null}

      <Modal visible={confirmOpen} transparent animationType="fade" onRequestClose={() => setConfirmOpen(false)}>
        <View style={styles.backdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setConfirmOpen(false)} />
          <View style={styles.sheet}>
            <Text style={styles.sheetTitle}>Delete this event?</Text>
            <Text style={styles.mutedSmall}>This removes the event and every occurrence.</Text>
            <View style={styles.rowEnd}>
              <Button title="No" onPress={() => setConfirmOpen(false)} />
              <Button title="Yes" variant="danger" onPress={() => void deleteEvent()} />
            </View>
          </View>
        </View>
      </Modal>
    </Screen>
  );
}

function Field(props: { label: string; value: string; onChangeText: (value: string) => void; placeholder?: string; multiline?: boolean }) {
  return (
    <View style={[styles.field, { flex: 1 }]}>
      <Text style={styles.label}>{props.label}</Text>
      <TextInput
        value={props.value}
        onChangeText={props.onChangeText}
        placeholder={props.placeholder ?? ''}
        placeholderTextColor={colors.muted}
        style={[styles.input, props.multiline ? { minHeight: 70, textAlignVertical: 'top' } : null]}
        autoCapitalize="none"
        multiline={props.multiline}
      />
    </View>
  );
}

function civilFromDmy(value: string): string | null {
  const match = /^(\d{2})-(\d{2})-(\d{4})$/.exec(value.trim());
  if (!match) return null;
  const civil = `${match[3]}-${match[2]}-${match[1]}`;
  return isRealCivilDate(civil) ? civil : null;
}

function scheduleFields(text: string): { error: string } | {
  repeat: string;
  repeatDay: number | null;
  repeatMonth: number | null;
  repeatDays: number[];
  customDates: string[];
} {
  const raw = text.trim();
  if (!raw) return { error: 'Choose a schedule.' };
  const parsed = parseScheduleShortText(raw);
  if (parsed.dueAt && !parsed.repeat) {
    return { repeat: 'once', repeatDay: null, repeatMonth: null, repeatDays: [], customDates: [] };
  }
  const repeat = String(parsed.repeat ?? '').trim().toLowerCase();
  if (!repeat) return { error: 'Choose a schedule.' };
  return {
    repeat,
    repeatDay: parsed.repeatDay ?? null,
    repeatMonth: parsed.repeatMonth ?? null,
    repeatDays: parsed.repeatDays ?? [],
    customDates: parsed.customDates ?? [],
  };
}

const styles = StyleSheet.create({
  content: { padding: 14, paddingBottom: 40, gap: 12 },
  topRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  hTitle: { color: colors.text, fontSize: 22, fontWeight: '900' },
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
  iconText: { color: colors.text, fontSize: 16, fontWeight: '900' },
  field: { marginTop: 10 },
  label: { color: colors.muted, fontSize: 11, fontWeight: '800', marginBottom: 6 },
  input: {
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface2,
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 10,
    color: colors.text,
    fontWeight: '900',
  },
  row: { flexDirection: 'row', gap: 10, alignItems: 'flex-end' },
  divider: { height: 1, backgroundColor: colors.line, marginVertical: 12 },
  rowEnd: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, alignItems: 'center' },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'center', padding: 16 },
  sheet: { backgroundColor: colors.surface, borderRadius: 18, borderWidth: 1, borderColor: colors.line, padding: 14, gap: 10 },
  sheetTitle: { color: colors.text, fontSize: 14, fontWeight: '900' },
  mutedSmall: { color: colors.muted, fontSize: 12, fontWeight: '700' },
});
