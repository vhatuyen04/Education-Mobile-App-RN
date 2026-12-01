import React, { useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import * as api from '../api/auth';
import { colors } from '../theme/colors';
import { recoveryChoices, recoveryDays, recoveryLimits, recoveryWasApplied, type AvailabilityMode } from '../utils/recoveryPlans';
import { formatStepDate } from '../utils/stepLifecycle';
import { Button } from './Button';
import { Card } from './Card';

const sources = { A: 'Rule-based', B: 'Direct AI', C: 'Consolidated AI' };
const availabilityOptions = { UNSPECIFIED: 'Unspecified', UNRESTRICTED: 'All dates available', RESTRICTED: 'Some dates unavailable' };
const workloadOptions = { UNSPECIFIED: 'Unspecified', UNRESTRICTED: 'No limit', LIMITED: 'Daily limit' };
const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const diagnostics: Record<string, string> = {
  AVAILABILITY: 'Availability is unspecified or could not be checked.',
  WORKLOAD: 'Daily workload could not be verified. Check the limit and known durations.',
  STEP_DURATION: 'An activity duration could not be checked.',
  GOAL_DEADLINE: 'The goal deadline is missing or could not be checked.',
  DEADLINE: 'The goal deadline is missing or could not be checked.',
};

function errorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

function Options<T extends string>({ choices, value, onChange }: { choices: Record<T, string>; value: T; onChange: (choice: T) => void }) {
  return (
    <View style={styles.row}>
      {(Object.keys(choices) as T[]).map(choice => (
        <Pressable key={choice} accessibilityRole="radio" accessibilityState={{ checked: value === choice }}
          onPress={() => onChange(choice)} style={[styles.option, value === choice && styles.highlight]}>
          <Text style={styles.label}>{choices[choice]}</Text>
        </Pressable>
      ))}
    </View>
  );
}

function PlanCard({ candidate, names, recommended, selected, onSelect }: {
  candidate: api.RecoveryCandidate;
  names: Map<string, string>;
  recommended?: boolean;
  selected?: boolean;
  onSelect?: () => void;
}) {
  const { quality, verification } = candidate;
  return (
    <Card style={selected ? styles.highlight : undefined}>
      <Text style={styles.label}>{sources[candidate.source]}{recommended ? ' · Recommended' : ''}</Text>
      <Text style={styles.meta}>{verification.verifiedCoverage.covered}/{verification.rawCoverage.required} occurrences verified</Text>
      <Text style={styles.meta}>Minimum daily capacity left: {quality?.minRemainingMinutes == null ? '—' : quality.minRemainingMinutes + ' min'}</Text>
      <Text style={styles.meta}>Days before deadline: {quality?.deadlineBufferDays ?? '—'}</Text>
      {recoveryDays(candidate.moves).map(([date, moves]) => (
        <View key={date} style={styles.day}>
          <Text style={styles.label}>{formatStepDate(date)} · {moves.length} {moves.length === 1 ? 'activity' : 'activities'}</Text>
          {moves.map(move => (
            <Text key={move.stepId + '@' + move.missedDate} style={styles.meta}>
              {names.get(move.stepId) ?? 'Step'} · missed {formatStepDate(move.missedDate)}
            </Text>
          ))}
        </View>
      ))}
      {verification.notEvaluated.map(code => (
        <Text key={code} style={styles.meta}>{diagnostics[code] ?? 'Could not verify ' + code.toLowerCase().replace(/_/g, ' ') + '.'}</Text>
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
  const [availability, setAvailability] = useState<AvailabilityMode>('UNSPECIFIED');
  const [workload, setWorkload] = useState<api.RecoveryWorkload['status']>('UNSPECIFIED');
  const [days, setDays] = useState<number[]>([]);
  const [dates, setDates] = useState('');
  const [minutes, setMinutes] = useState('');
  const [result, setResult] = useState<api.RecoveryPlans | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [uncertain, setUncertain] = useState<api.VerifiedRecoveryCandidate | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const lock = useRef(false);
  const choices = result ? recoveryChoices(result) : { verified: [], provisional: [] };
  const names = new Map(context?.snapshot.steps.map(step => [step.id, step.text]));
  const chosen = choices.verified.find(candidate => candidate.id === selected);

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
    setSelected(null);
    setConfirm(false);
  }

  async function checkApplication(candidate: api.VerifiedRecoveryCandidate) {
    const current = await api.getRecoveryContext(token, goalId);
    if (recoveryWasApplied(candidate.moves, current.moves)) {
      onApplied(current);
      return;
    }
    setContext(current);
    setUncertain(null);
    clearPlans();
    setError('The selected moves are absent from the current schedule. Generate fresh plans before trying again.');
  }

  function generate() {
    void run(async () => {
      clearPlans();
      const next = await api.generateRecoveryPlans(token, goalId, recoveryLimits(availability, days, dates, workload, minutes));
      setResult(next);
      setContext(next);
    }, 'Could not generate recovery plans.');
  }

  function apply(candidate: api.VerifiedRecoveryCandidate) {
    void run(async () => {
      if (candidate.expiresAt <= Date.now()) {
        clearPlans();
        setContext(await api.getRecoveryContext(token, goalId));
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
            setContext(await api.getRecoveryContext(token, goalId));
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
            <Text style={styles.title}>Recover missed steps</Text>
            <Button title="Close" small disabled={busy} onPress={() => { if (!lock.current) onClose(context); }} />
          </View>
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
            {uncertain ? <Button title="Check application status" disabled={busy}
              onPress={() => void run(() => checkApplication(uncertain), 'Could not check the schedule.')} /> : null}
            {context ? (
              <>
                <Text style={styles.meta}>This checks the last {context.scope.missedWindowDays} days of misses and the workload of this goal only. Older misses are outside this review. A rescheduled occurrence can be moved once.</Text>
                <Text style={styles.label}>{context.eligible.length} eligible {context.eligible.length === 1 ? 'miss' : 'misses'} · Deadline {context.snapshot.goal.deadline ? formatStepDate(context.snapshot.goal.deadline) : 'unspecified'}</Text>
                {!result && !uncertain && context.canPlan ? (
                  <View style={styles.content}>
                    {context.eligible.map(item => {
                      const step = context.snapshot.steps.find(row => row.id === item.stepId);
                      return <Text key={item.stepId + '@' + item.missedDate} style={styles.meta}>{step?.text ?? 'Step'} · {formatStepDate(item.missedDate)} · {step?.taskDurationMinutes == null ? 'Duration unknown' : step.taskDurationMinutes + ' min'}</Text>;
                    })}
                    <Text style={styles.label}>Availability</Text>
                    <Options choices={availabilityOptions} value={availability} onChange={setAvailability} />
                    {availability === 'RESTRICTED' ? (
                      <>
                        <Text style={styles.meta}>Unavailable weekdays and dates</Text>
                        <View style={styles.row}>
                          {weekdays.map((day, index) => (
                            <Pressable key={day} accessibilityRole="checkbox" accessibilityState={{ checked: days.includes(index) }}
                              onPress={() => setDays(current => current.includes(index) ? current.filter(value => value !== index) : [...current, index])}
                              style={[styles.option, days.includes(index) && styles.highlight]}>
                              <Text style={styles.label}>{day}</Text>
                            </Pressable>
                          ))}
                        </View>
                        <TextInput accessibilityLabel="Unavailable dates" value={dates} onChangeText={setDates} style={styles.input}
                          placeholder="YYYY-MM-DD, YYYY-MM-DD" placeholderTextColor={colors.muted} />
                      </>
                    ) : null}
                    <Text style={styles.label}>Daily workload for this goal</Text>
                    <Options choices={workloadOptions} value={workload} onChange={setWorkload} />
                    {workload === 'LIMITED' ? <TextInput accessibilityLabel="Daily limit in minutes" value={minutes} onChangeText={setMinutes} style={styles.input}
                      keyboardType="number-pad" placeholder="Minutes per day" placeholderTextColor={colors.muted} /> : null}
                    <Button title={busy ? 'Generating…' : 'Generate plans'} variant="primary" disabled={busy} onPress={generate} />
                  </View>
                ) : null}
              </>
            ) : null}
            {result && !uncertain ? (
              <>
                <Text style={styles.title}>Verified plans</Text>
                {!choices.verified.length ? <Text style={styles.meta}>No verified plan covers all eligible misses.</Text> : null}
                {choices.verified.map(candidate => <PlanCard key={candidate.id} candidate={candidate} names={names}
                  recommended={result.recommendedCandidateId === candidate.id} selected={chosen?.id === candidate.id}
                  onSelect={() => { if (!lock.current) { setSelected(candidate.id); setConfirm(false); } }} />)}
                {chosen && !confirm ? <Button title="Review application" variant="primary" disabled={busy} onPress={() => setConfirm(true)} /> : null}
                {chosen && confirm ? (
                  <Card>
                    <Text style={styles.label}>Apply the {sources[chosen.source].toLowerCase()} plan and move {chosen.moves.length} {chosen.moves.length === 1 ? 'occurrence' : 'occurrences'}?</Text>
                    <Button title={busy ? 'Applying…' : 'Apply verified plan'} variant="primary" disabled={busy} onPress={() => apply(chosen)} />
                    <Button title="Cancel" disabled={busy} onPress={() => setConfirm(false)} />
                  </Card>
                ) : null}
                {choices.provisional.length ? <Text style={styles.title}>Provisional proposals</Text> : null}
                {choices.provisional.map(candidate => <PlanCard key={candidate.id} candidate={candidate} names={names} />)}
                {!choices.verified.length && !choices.provisional.length ? Array.from(new Set(result.diagnostics?.flatMap(row => row.notEvaluated))).map(code => (
                  <Text key={code} style={styles.meta}>{diagnostics[code] ?? 'Could not verify ' + code.toLowerCase().replace(/_/g, ' ') + '.'}</Text>
                )) : null}
                <Button title="Edit constraints" disabled={busy} onPress={clearPlans} />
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
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8, gap: 8 },
  content: { gap: 10, paddingBottom: 4 },
  title: { color: colors.text, fontSize: 16, fontWeight: '900' },
  label: { color: colors.text, fontSize: 13, fontWeight: '800' },
  meta: { color: colors.muted, fontSize: 13 },
  error: { color: colors.danger, fontSize: 13 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  highlight: { borderColor: colors.primary, backgroundColor: colors.surface2 },
  option: { borderWidth: 1, borderColor: colors.line, borderRadius: 12, padding: 8 },
  input: { borderWidth: 1, borderColor: colors.line, borderRadius: 12, padding: 10, color: colors.text },
  day: { marginVertical: 5 },
});
