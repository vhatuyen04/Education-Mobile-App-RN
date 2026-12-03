import React, { useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import * as api from '../api/auth';
import { colors } from '../theme/colors';
import {
  recoveryChoices, recoveryDateRange, recoveryDays, recoveryLimits, recoveryPlanSteps, recoveryResultSummary, recoverySelection, recoveryStepGroups,
  recoveryWasApplied, type AvailabilityMode, type WorkloadMode,
} from '../utils/recoveryPlans';
import { formatStepDate } from '../utils/stepLifecycle';
import { dateEligible } from '../utils/schedulePicker';
import { toast } from '../utils/toast';
import { Button } from './Button';
import { Card } from './Card';
import { MonthCalendar, monthOf } from './MonthCalendar';

const availabilityOptions = { UNRESTRICTED: 'All dates available', RESTRICTED: 'Some dates unavailable' };
const workloadOptions = { UNRESTRICTED: 'No limit', LIMITED: 'Set limit' };
const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function errorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

function Options<T extends string>({ choices, value, disabled, onChange }: {
  choices: Record<T, string>;
  value: T;
  disabled: boolean;
  onChange: (choice: T) => void;
}) {
  return (
    <View style={styles.row}>
      {(Object.keys(choices) as T[]).map(choice => (
        <Pressable key={choice} accessibilityRole="radio" accessibilityState={{ checked: value === choice, disabled }}
          disabled={disabled} onPress={() => { if (choice !== value) onChange(choice); }}
          style={[styles.option, value === choice && styles.highlight]}>
          <Text style={styles.label}>{choices[choice]}</Text>
        </Pressable>
      ))}
    </View>
  );
}

function StepPlanDetails({ step, name }: { step: ReturnType<typeof recoveryPlanSteps>[number]; name: string }) {
  const [expanded, setExpanded] = useState(false);
  const { moves, remaining, availableDates } = step;
  const expandable = moves.length > 2 || remaining.length > 0;
  return (
    <View style={styles.day}>
      <Text accessibilityRole="header" style={styles.label}>{name} {moves.length}/{moves.length + remaining.length}</Text>
      {(expanded ? moves : moves.slice(0, 2)).map(move => (
        <Text key={move.missedDate} style={styles.meta}>{formatStepDate(move.recoveryDate)} · missed {formatStepDate(move.missedDate)}</Text>
      ))}
      {expanded && remaining.length > 0 ? (
        <>
          {availableDates != null ? <Text style={styles.meta}>At most {availableDates} free recovery dates through the deadline for this step.</Text> : null}
          {remaining.map(item => (
            <Text key={item.date} style={styles.meta}>
              {formatStepDate(item.date)} · {item.reasons.length ? item.reasons.join(' ') : 'Remains missed in this plan'}
            </Text>
          ))}
        </>
      ) : null}
      {expandable ? <Pressable accessibilityRole="button" accessibilityLabel={(expanded ? 'Show less' : 'View all') + ' for ' + name}
        accessibilityState={{ expanded }} onPress={() => setExpanded(value => !value)}>
        <Text style={styles.action}>{expanded ? 'Show less' : 'View all'}</Text>
      </Pressable> : null}
    </View>
  );
}

function PlanCard({ candidate, result, names, number, recommended, showDailyCapacity, selected, onSelect }: {
  candidate: api.RecoveryCandidate;
  result?: api.RecoveryPlans;
  names: Map<string, string>;
  number?: number;
  recommended?: boolean;
  showDailyCapacity?: boolean;
  selected?: boolean;
  onSelect?: () => void;
}) {
  const { quality, verification } = candidate;
  const verified = verification.dateVerdict === 'PASS';
  const daysBeforeDeadline = quality?.deadlineBufferDays;
  const requested = result ? (result.selected ?? result.eligible).length : verification.verifiedCoverage.required;
  return (
    <Card style={selected ? styles.highlight : undefined}>
      {number !== undefined ? <Text style={styles.label}>Plan {number}{recommended ? ' · Recommended' : ''}</Text> : null}
      {verified ? <>
        <Text style={styles.label}>{candidate.moves.length}/{requested} activities recoverable</Text>
        <Text style={styles.meta}>{candidate.moves.length} recoverable · {requested - candidate.moves.length} remain missed</Text>
        <Text style={styles.meta}>Date and workload constraints verified.</Text>
        {showDailyCapacity && quality?.minRemainingMinutes != null ? (
          <Text style={styles.meta}>Minimum daily capacity left: {quality.minRemainingMinutes} min</Text>
        ) : null}
        {daysBeforeDeadline != null ? (
          <Text style={styles.meta}>{daysBeforeDeadline === 0 ? 'Recovery finishes on the deadline'
            : `Recovery finishes ${daysBeforeDeadline} ${daysBeforeDeadline === 1 ? 'day' : 'days'} before deadline`}</Text>
        ) : null}
      </> : null}
      {verified && result ? recoveryPlanSteps(result, candidate).map(step => (
        <StepPlanDetails key={step.stepId} step={step} name={names.get(step.stepId) ?? 'Step'} />
      )) : recoveryDays(candidate.moves).map(([date, moves]) => (
        <View key={date} style={styles.day}>
          <Text style={styles.label}>{formatStepDate(date)} · {moves.length} {moves.length === 1 ? 'activity' : 'activities'}</Text>
          {moves.map(move => (
            <Text key={move.stepId + '@' + move.missedDate} style={styles.meta}>
              {names.get(move.stepId) ?? 'Step'} · missed {formatStepDate(move.missedDate)}
            </Text>
          ))}
        </View>
      ))}
      {onSelect ? <Button title={selected ? 'Selected' : 'Select plan'} onPress={onSelect} disabled={selected} /> : null}
    </Card>
  );
}

export function RecoveryPlansModal({ token, goalId, initialContext, onClose, onApplied }: {
  token: string;
  goalId: string;
  initialContext: api.RecoveryContext;
  onClose: (context: api.RecoveryContext) => void;
  onApplied: (context: api.RecoveryContext) => void;
}) {
  const [context, setContext] = useState(initialContext);
  const [checked, setChecked] = useState(() => new Set(initialContext.eligible.map(item => item.stepId)));
  const [availability, setAvailability] = useState<AvailabilityMode>('UNRESTRICTED');
  const [workload, setWorkload] = useState<WorkloadMode>('UNRESTRICTED');
  const [days, setDays] = useState<number[]>([]);
  const [dates, setDates] = useState<string[]>([]);
  const [calendarMonth, setCalendarMonth] = useState(() => monthOf(initialContext.snapshot.asOf));
  const [minutes, setMinutes] = useState('');
  const [result, setResult] = useState<api.RecoveryPlans | null>(null);
  const [generationFailure, setGenerationFailure] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [uncertain, setUncertain] = useState<api.VerifiedRecoveryCandidate | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const lock = useRef(false);
  const choices = result ? recoveryChoices(result) : { verified: [], provisional: [] };
  const summary = result ? recoveryResultSummary(result, choices.verified.length > 0) : null;
  const names = new Map(context.snapshot.steps.map(step => [step.id, step.text]));
  const chosen = choices.verified.find(candidate => candidate.id === selected);
  const remainingAfterApply = (result?.selected ?? result?.eligible ?? []).length - (chosen?.moves.length ?? 0);
  const groups = recoveryStepGroups(context);
  const selection = recoverySelection(groups, checked, context.scope.maxOccurrences ?? 100);
  const dateRange = recoveryDateRange(context);

  async function run(action: () => Promise<void>, fallback: string) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (reason) {
      setError(errorMessage(reason, fallback));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  function clearPlans() {
    setResult(null);
    setGenerationFailure(null);
    setSelected(null);
    setConfirm(false);
  }

  function edit(update: () => void) {
    if (lock.current || uncertain) return;
    clearPlans();
    setError('');
    update();
  }

  function updateContext(current: api.RecoveryContext) {
    const stillEligible = new Set(current.eligible.map(item => item.stepId));
    const range = recoveryDateRange(current);
    const remainingDates = dates.filter(date => dateEligible(date, range));
    setChecked(ids => new Set([...ids].filter(id => stillEligible.has(id))));
    if (remainingDates.length !== dates.length) {
      setDates(remainingDates);
      clearPlans();
    }
    setContext(current);
  }

  function toggleUnavailableDate(date: string) {
    if (!dateEligible(date, dateRange)) return;
    edit(() => setDates(current => current.includes(date) ? current.filter(value => value !== date) : [...current, date]));
  }

  async function checkApplication(candidate: api.VerifiedRecoveryCandidate) {
    const current = await api.getRecoveryContext(token, goalId);
    if (recoveryWasApplied(candidate.moves, current.moves)) {
      onApplied(current);
      return;
    }
    updateContext(current);
    setUncertain(null);
    clearPlans();
    setError('The selected moves are absent from the current schedule. Generate fresh plans before trying again.');
  }

  function generate() {
    if (lock.current || selection.error || !context.canPlan) return;
    if (workload === 'LIMITED' && !minutes.trim()) {
      toast('Enter the daily time limit in minutes.');
      return;
    }
    void run(async () => {
      clearPlans();
      const limits = recoveryLimits(availability, days, dates, workload, minutes);
      try {
        const request = { ...limits, selectedStepIds: [...checked] };
        const next = await api.generateRecoveryPlans(token, goalId, request);
        setResult(next);
        updateContext(next);
      } catch (reason) {
        if (reason instanceof api.RequestError && [400, 409].includes(reason.status)) {
          const current = await api.getRecoveryContext(token, goalId).catch(() => null);
          if (current) {
            updateContext(current);
            if (reason.status === 400) {
              setError('Review the checked steps and dates, then try again.');
              return;
            }
          }
        }
        setGenerationFailure(reason instanceof api.RequestError
          ? reason.message
          : 'The recovery request could not be completed. Try again.');
      }
    }, 'Could not generate recovery plans.');
  }

  function apply(candidate: api.VerifiedRecoveryCandidate) {
    void run(async () => {
      if (candidate.expiresAt <= Date.now()) {
        clearPlans();
        updateContext(await api.getRecoveryContext(token, goalId));
        setError('This plan expired. Generate fresh plans.');
        return;
      }
      let applied: Awaited<ReturnType<typeof api.applyRecoveryPlan>>;
      try {
        applied = await api.applyRecoveryPlan(token, goalId, candidate.applyToken);
        if (!Array.isArray(applied?.context?.moves)) throw new Error('Invalid application response');
      } catch (reason) {
        setConfirm(false);
        if (reason instanceof api.RequestError && [400, 401, 403, 404, 409].includes(reason.status)) {
          clearPlans();
          if (reason.status === 409) {
            updateContext(await api.getRecoveryContext(token, goalId));
            setError('The plan expired or the goal changed. Generate fresh plans.');
            return;
          }
          throw reason;
        }
        setUncertain(candidate);
        await checkApplication(candidate);
        return;
      }
      onApplied(applied.context);
    }, 'Could not confirm application. Check the schedule before trying again.');
  }

  return (
    <Modal visible transparent animationType="fade" onRequestClose={() => { if (!lock.current) onClose(context); }}>
      <View style={styles.backdrop}>
        <Card style={styles.sheet}>
          <View style={styles.header}>
            <Text style={styles.title}>Recovery Plan</Text>
            <Button title="Close" small disabled={busy} onPress={() => { if (!lock.current) onClose(context); }} />
          </View>
          <ScrollView style={styles.scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator>
            {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
            {uncertain ? <Button title="Check application status" disabled={busy}
              onPress={() => void run(() => checkApplication(uncertain), 'Could not check the schedule.')} /> : null}
            {context ? (
              <>
                <Text style={styles.meta}>Recover missed activities from the last {context.scope.missedWindowDays} days. The daily time limit applies to this goal. Each activity can be moved once.</Text>
                <Text style={styles.label}>{context.snapshot.goal.deadline ? 'Deadline ' + formatStepDate(context.snapshot.goal.deadline) : 'No deadline set'}</Text>
                {!uncertain && context.canPlan ? (
                  <>
                    <View style={styles.section}>
                      <Text style={styles.sectionTitle}>Steps available for recovery</Text>
                      <View style={styles.bulkRow}>
                        <Pressable accessibilityRole="button" disabled={busy || checked.size === groups.length}
                          onPress={() => edit(() => setChecked(new Set(groups.map(step => step.stepId))))}>
                          <Text style={[styles.action, checked.size === groups.length && styles.meta]}>Select all</Text>
                        </Pressable>
                        <Pressable accessibilityRole="button" disabled={busy || checked.size === 0} onPress={() => edit(() => setChecked(new Set()))}>
                          <Text style={[styles.action, checked.size === 0 && styles.meta]}>Clear all</Text>
                        </Pressable>
                    </View>
                    <Text style={styles.summary}>
                      {selection.count} {selection.count === 1 ? 'activity' : 'activities'} selected
                      {selection.duration != null ? ` · ${selection.duration} min total` : ''}
                    </Text>
                    {selection.error ? <Text style={styles.meta}>{selection.error}</Text> : null}
                    {groups.map(({ stepId, text, count, recurrence, duration }) => {
                      const detail = `${recurrence} · ${count} missed · ${duration == null ? 'Duration unknown' : duration + ' min each'}`;
                      const isChecked = checked.has(stepId);
                      return (
                        <Pressable key={stepId} accessibilityRole="checkbox" accessibilityLabel={`${text}, ${detail}`}
                          accessibilityState={{ checked: isChecked, disabled: busy }}
                          disabled={busy} style={[styles.stepRow, isChecked && styles.highlight]}
                          onPress={() => edit(() => setChecked(ids => {
                            const next = new Set(ids);
                            if (next.has(stepId)) next.delete(stepId);
                            else next.add(stepId);
                            return next;
                          }))}>
                          <View style={[styles.checkbox, isChecked && styles.checkboxChecked]}>
                            {isChecked ? <Text style={styles.tick}>✓</Text> : null}
                          </View>
                          <View style={styles.stepText}>
                            <Text style={styles.label}>{text}</Text>
                            <Text style={styles.meta}>{detail}</Text>
                          </View>
                        </Pressable>
                      );
                    })}
                    </View>
                    <View style={styles.section}>
                      <Text style={styles.sectionTitle}>Availability</Text>
                      <Options choices={availabilityOptions} value={availability} disabled={busy} onChange={value => edit(() => setAvailability(value))} />
                      {availability === 'RESTRICTED' ? (
                        <>
                          <Text style={styles.meta}>Unavailable weekdays</Text>
                          <View style={styles.row}>
                            {weekdays.map((day, index) => (
                              <Pressable key={day} accessibilityRole="checkbox" accessibilityState={{ checked: days.includes(index), disabled: busy }} disabled={busy}
                                onPress={() => edit(() => setDays(current => current.includes(index) ? current.filter(value => value !== index) : [...current, index]))}
                                style={[styles.option, days.includes(index) && styles.highlight]}>
                                <Text style={styles.label}>{day}</Text>
                              </Pressable>
                            ))}
                          </View>
                          <Text style={styles.label}>Unavailable dates</Text>
                          <MonthCalendar cursor={calendarMonth} onMonthChange={setCalendarMonth} range={dateRange} disabled={busy}
                            onDay={toggleUnavailableDate} getDayState={date => {
                              if (!dateEligible(date, dateRange)) return {};
                              const selected = dates.includes(date);
                              const blockedWeekday = days.includes(new Date(date + 'T00:00:00Z').getUTCDay());
                              const hint = selected && blockedWeekday ? 'Individually unavailable and blocked by weekday'
                                : selected ? 'Individually unavailable'
                                : blockedWeekday ? 'Blocked by weekday' : undefined;
                              return { selected, blockedWeekday, hint };
                            }} />
                          <Text style={styles.meta}>Tap dates to mark or unmark them. Filled dates are individually unavailable. Outlined dates are blocked by weekday.</Text>
                        </>
                      ) : null}
                    </View>
                    <View style={styles.section}>
                      <Text style={styles.sectionTitle}>Daily time limit</Text>
                      <Options choices={workloadOptions} value={workload} disabled={busy} onChange={value => edit(() => setWorkload(value))} />
                      {workload === 'LIMITED' ? <TextInput accessibilityLabel="Daily time limit in minutes" editable={!busy} value={minutes} onChangeText={value => edit(() => setMinutes(value))} style={styles.input}
                        keyboardType="number-pad" placeholder="Minutes per day" placeholderTextColor={colors.muted} /> : null}
                    </View>
                    <Button title="Generate plans" variant="primary" disabled={busy || !!selection.error} onPress={generate} />
                    {busy && !result ? <Text style={styles.meta}>Working on recovery…</Text> : null}
                  </>
                ) : null}
              </>
            ) : null}
            {(summary || generationFailure) && !uncertain ? (
              <>
                <Text style={styles.title}>Recovery results</Text>
                <Text accessibilityRole="header" style={styles.label}>{summary?.label ?? 'SEARCH FAILED'}</Text>
                {(summary?.messages ?? [generationFailure]).map(message => <Text key={message} style={styles.meta}>{message}</Text>)}
                {summary?.stepFailures?.length ? (
                  <View style={styles.section}>
                    <Text accessibilityRole="header" style={styles.sectionTitle}>Affected steps</Text>
                    {summary.stepFailures.map(step => (
                      <View key={step.stepId} style={styles.diagnosticStep}>
                        <Text accessibilityRole="header" style={styles.label}>{step.name}</Text>
                        {step.requiredDates != null ? <Text style={styles.meta}>Required recovery dates · {step.requiredDates}</Text> : null}
                        {step.availableDates != null ? (
                          <Text style={styles.meta}>Available dates · {step.availableDates > 0 ? 'at most ' : ''}{step.availableDates}</Text>
                        ) : null}
                        {step.details.map(detail => <Text key={detail} style={styles.meta}>{detail}</Text>)}
                      </View>
                    ))}
                  </View>
                ) : null}
                {summary?.rejectedProposalDetails?.length ? (
                  <View style={styles.section}>
                    <Text accessibilityRole="header" style={styles.sectionTitle}>Why proposals were rejected</Text>
                    <Text style={styles.meta}>These failures apply to generated schedules. Other schedules may still be possible.</Text>
                    {summary.rejectedProposalDetails.map(detail => <Text key={detail} style={styles.meta}>{detail}</Text>)}
                  </View>
                ) : null}
                {result && choices.verified.map((candidate, index) => <PlanCard key={candidate.id} candidate={candidate} result={result} names={names}
                  number={choices.verified.length > 1 ? index + 1 : undefined}
                  recommended={result?.recommendedCandidateId === candidate.id} selected={chosen?.id === candidate.id}
                  showDailyCapacity={workload === 'LIMITED'}
                  onSelect={() => { if (!lock.current) { setSelected(candidate.id); setConfirm(false); } }} />)}
                {chosen && !confirm ? <Button title="Review application" variant="primary" disabled={busy} onPress={() => setConfirm(true)} /> : null}
                {chosen && confirm ? (
                  <Card>
                    <Text style={styles.label}>Apply this plan and move {chosen.moves.length} {chosen.moves.length === 1 ? 'activity' : 'activities'}?</Text>
                    <Text style={styles.meta}>{remainingAfterApply} {remainingAfterApply === 1 ? 'activity remains' : 'activities remain'} missed.</Text>
                    <Button title={busy ? 'Applying…' : 'Apply verified plan'} variant="primary" disabled={busy} onPress={() => apply(chosen)} />
                    <Button title="Cancel" disabled={busy} onPress={() => setConfirm(false)} />
                  </Card>
                ) : null}
                {choices.provisional.length ? <Text style={styles.sectionTitle}>Proposals awaiting verification</Text> : null}
                {choices.provisional.map(candidate => <PlanCard key={candidate.id} candidate={candidate} names={names} />)}
              </>
            ) : null}
          </ScrollView>
        </Card>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'center', padding: 16 },
  sheet: { maxHeight: '90%' },
  scroll: { flexShrink: 1, minHeight: 0 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8, gap: 8 },
  content: { gap: 14, paddingBottom: 6 },
  section: { gap: 8, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  diagnosticStep: { gap: 3, paddingVertical: 5 },
  title: { color: colors.text, fontSize: 18, fontWeight: '900' },
  sectionTitle: { color: colors.text, fontSize: 15, fontWeight: '800' },
  label: { color: colors.text, fontSize: 13, fontWeight: '800' },
  meta: { color: colors.muted, fontSize: 13, lineHeight: 18 },
  summary: { color: colors.text, fontSize: 13 },
  error: { color: colors.danger, fontSize: 13 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  bulkRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 },
  action: { color: colors.primary, fontSize: 13, fontWeight: '700', paddingVertical: 4 },
  highlight: { borderColor: colors.primary, backgroundColor: colors.surface2 },
  option: { borderWidth: 1, borderColor: colors.line, borderRadius: 12, padding: 8 },
  stepRow: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderColor: colors.line, borderRadius: 12, padding: 10 },
  stepText: { flex: 1, gap: 3 },
  checkbox: { width: 20, height: 20, borderRadius: 5, borderWidth: 1, borderColor: colors.muted, alignItems: 'center', justifyContent: 'center' },
  checkboxChecked: { backgroundColor: colors.primary, borderColor: colors.primary },
  tick: { color: colors.bg, fontSize: 14, fontWeight: '900' },
  input: { borderWidth: 1, borderColor: colors.line, borderRadius: 12, padding: 10, color: colors.text },
  day: { marginVertical: 5 },
});
