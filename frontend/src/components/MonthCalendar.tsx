import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors } from '../theme/colors';
import { dateEligible, type ScheduleRange } from '../utils/schedulePicker';
import { shiftMonth } from '../utils/stepOccurrences';
import { formatStepDate } from '../utils/stepLifecycle';

type Month = { year: number; month: number };
type DayState = { selected?: boolean; disabled?: boolean; end?: boolean; blockedWeekday?: boolean; hint?: string };
const HEADS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function monthOf(date: string): Month {
  const [year, month] = date.split('-').map(Number);
  return year && month ? { year, month } : { year: 2026, month: 1 };
}

function monthIndex({ year, month }: Month) {
  return year * 12 + month;
}

function monthCells({ year, month }: Month): Array<string | null> {
  const first = (new Date(Date.UTC(year, month - 1, 1)).getUTCDay() + 6) % 7;
  const count = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const prefix = `${year}-${String(month).padStart(2, '0')}-`;
  return [...Array<null>(first).fill(null), ...Array.from({ length: count }, (_, day) => prefix + String(day + 1).padStart(2, '0'))];
}

export function MonthCalendar({ cursor, onMonthChange, getDayState, onDay, range, disabled = false }: {
  cursor: Month;
  onMonthChange: (month: Month) => void;
  getDayState: (date: string) => DayState;
  onDay: (date: string) => void;
  range?: ScheduleRange;
  disabled?: boolean;
}) {
  const start = range ? monthOf(range.start) : null;
  const end = range?.deadline ? monthOf(range.deadline) : null;
  const visible = start && monthIndex(cursor) < monthIndex(start) ? start
    : end && monthIndex(cursor) > monthIndex(end) ? end : cursor;
  const previousDisabled = disabled || !!start && monthIndex(visible) <= monthIndex(start);
  const nextDisabled = disabled || !!end && monthIndex(visible) >= monthIndex(end);
  return (
    <View>
      <View style={styles.monthHeader}>
        <Pressable accessibilityRole="button" accessibilityLabel="Previous month" disabled={previousDisabled}
          onPress={() => onMonthChange(shiftMonth(visible.year, visible.month, -1))} hitSlop={8} style={styles.nav}>
          <Text style={[styles.navText, previousDisabled && styles.dayOff]}>‹</Text>
        </Pressable>
        <Text style={styles.month}>{MONTHS[visible.month - 1]} {visible.year}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Next month" disabled={nextDisabled}
          onPress={() => onMonthChange(shiftMonth(visible.year, visible.month, 1))} hitSlop={8} style={styles.nav}>
          <Text style={[styles.navText, nextDisabled && styles.dayOff]}>›</Text>
        </Pressable>
      </View>
      <View style={styles.weekRow}>{HEADS.map(label => <Text key={label} style={styles.head}>{label}</Text>)}</View>
      <View style={styles.grid}>
        {monthCells(visible).map((date, index) => {
          if (!date) return <View key={`empty-${index}`} style={styles.cell} />;
          const state = getDayState(date);
          const outsideRange = state.disabled || (range && !dateEligible(date, range));
          const dayDisabled = disabled || !!outsideRange;
          return (
            <Pressable key={date} accessibilityRole="button" accessibilityLabel={formatStepDate(date)} accessibilityHint={state.hint}
              accessibilityState={{ disabled: dayDisabled, selected: !!state.selected }} disabled={dayDisabled}
              onPress={() => onDay(date)} style={styles.cell}>
              <View style={[styles.day, state.selected && styles.dayOn, outsideRange && styles.dayOff,
                state.end && styles.dayEnd, state.blockedWeekday && styles.blockedWeekday]}>
                <Text style={[styles.dayText, state.selected && styles.dayTextOn]}>{Number(date.slice(8))}</Text>
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  monthHeader: { marginTop: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  month: { color: colors.text, fontSize: 16, fontWeight: '800' },
  nav: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  navText: { color: colors.text, fontSize: 28, fontWeight: '700' },
  weekRow: { flexDirection: 'row' },
  head: { width: '14.285%', textAlign: 'center', color: colors.muted, fontWeight: '700', fontSize: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: '14.285%', height: 44, alignItems: 'center', justifyContent: 'center' },
  day: { width: '100%', maxWidth: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  dayOn: { backgroundColor: colors.primary },
  dayOff: { opacity: 0.35 },
  dayEnd: { borderWidth: 1, borderColor: colors.warning },
  blockedWeekday: { borderWidth: 2, borderStyle: 'dashed', borderColor: colors.warning },
  dayText: { color: colors.text, fontWeight: '700' },
  dayTextOn: { color: '#04101F' },
});
