import * as Clipboard from 'expo-clipboard';
import React, { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';

import {
  applyRecoveryProposal, createMcpToken, listMcpTokens, listRecoveryProposals, revokeMcpToken,
  type McpTokenRecord, type RecoveryProposal,
} from '../api/auth';
import { useAuth } from '../auth/AuthContext';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { Screen } from '../components/Screen';
import { colors } from '../theme/colors';
import { toast } from '../utils/toast';

export function ExternalAiScreen() {
  const { state } = useAuth();
  const token = state.accessToken ?? '';
  const [rows, setRows] = useState<McpTokenRecord[]>([]);
  const [serverUrl, setServerUrl] = useState('');
  const [cursorConfig, setCursorConfig] = useState('');
  const [issuedToken, setIssuedToken] = useState<string | null>(null);
  const [proposals, setProposals] = useState<RecoveryProposal[]>([]);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!token) return;
    try {
      const [data, pending] = await Promise.all([listMcpTokens(token), listRecoveryProposals(token)]);
      setRows(data.tokens);
      setServerUrl(data.serverUrl);
      setCursorConfig(data.cursorConfig);
      setProposals(pending.proposals);
    } catch (error: unknown) {
      toast(error instanceof Error ? error.message : 'Could not load MCP tokens');
    }
  }, [token]);

  useFocusEffect(useCallback(() => {
    void load();
  }, [load]));

  async function generate(includeWrite = false) {
    if (!token || busy) return;
    setBusy(true);
    try {
      const issued = await createMcpToken(token, includeWrite ? { includeWrite: true } : {});
      setIssuedToken(issued.token);
      setServerUrl(issued.serverUrl);
      setCursorConfig(issued.cursorConfig);
      await load();
      toast(includeWrite ? 'Write token created. It is shown once.' : 'Token created. It is shown once on this screen.');
    } catch (error: unknown) {
      toast(error instanceof Error ? error.message : 'Could not create a token');
    } finally {
      setBusy(false);
    }
  }

  async function applyProposal(id: string) {
    if (!token || busy) return;
    setBusy(true);
    try {
      await applyRecoveryProposal(token, id);
      await load();
      toast('Recovery proposal applied');
    } catch (error: unknown) {
      toast(error instanceof Error ? error.message : 'Could not apply the proposal');
    } finally {
      setBusy(false);
    }
  }

  async function copyText(value: string, message: string) {
    if (!value) return;
    try {
      await Clipboard.setStringAsync(value);
      toast(message);
    } catch (error: unknown) {
      toast(error instanceof Error ? error.message : 'Could not copy');
    }
  }

  async function revoke(id: string) {
    if (!token || busy) return;
    setBusy(true);
    try {
      await revokeMcpToken(token, id);
      if (issuedToken) setIssuedToken(null);
      await load();
      toast('Token revoked');
    } catch (error: unknown) {
      toast(error instanceof Error ? error.message : 'Could not revoke the token');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen style={{ padding: 0 }}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>External AI</Text>
        <Text style={styles.lead}>
          An external assistant can read your goals and compute recovery plans. SmartGoal does not apply those plans, and creating a token does not mean an assistant is connected.
        </Text>

        <Card>
          <Text style={styles.section}>SmartGoal MCP access token</Text>
          <Text style={styles.body}>
            This token lets a local MCP client call four read-only tools: list goals, read recovery context, generate a rule recovery plan, and verify a proposed plan. It expires in 30 days and can be revoked here. Changing your password revokes every token. Logging out does not.
          </Text>
          <Button title={busy ? 'Working…' : 'Generate access token'} variant="primary" onPress={() => void generate(false)} />
          <Button title="Generate write token" onPress={() => void generate(true)} disabled={busy} />
          <Text style={styles.body}>
            A write token can prepare a recovery proposal. It still cannot apply one. Applying happens on this screen, or on the SmartGoal confirmation page, after you review the exact plan.
          </Text>
          {issuedToken ? (
            <View style={styles.block}>
              <Text style={styles.label}>New token, shown once</Text>
              <TextInput value={issuedToken} editable={false} selectTextOnFocus multiline style={styles.input} />
              <Button title="Copy token" small onPress={() => void copyText(issuedToken, 'Token copied')} />
              <Text style={styles.body}>Copy it into SMARTGOAL_MCP_TOKEN. SmartGoal will not show it again.</Text>
            </View>
          ) : null}
        </Card>

        <Card>
          <Text style={styles.section}>AI provider API key</Text>
          <Text style={styles.body}>
            Do not enter an OpenAI, Anthropic, or other provider key into SmartGoal. The assistant uses its own account. This screen only creates a SmartGoal access token.
          </Text>
        </Card>

        <Card>
          <Text style={styles.section}>Local MCP server URL</Text>
          <Text style={styles.body}>
            Cursor on this computer uses the loopback URL below. The Android app keeps using its REST API address, which is a different URL. A cloud-hosted assistant cannot reach 127.0.0.1. Public MCP access stays off unless the server is explicitly configured for HTTPS.
          </Text>
          <View style={styles.copyRow}>
            <TextInput value={serverUrl} editable={false} selectTextOnFocus style={[styles.input, styles.flex]} />
            <Button title="Copy URL" small disabled={!serverUrl} onPress={() => void copyText(serverUrl, 'Server URL copied')} />
          </View>
          <Text style={styles.label}>Cursor user configuration</Text>
          <Text style={styles.body}>
            Save this in your personal Cursor MCP config, not in the project. Set SMARTGOAL_MCP_TOKEN in the environment Cursor launches with, then restart Cursor. The config names that variable and does not contain the token.
          </Text>
          <TextInput value={cursorConfig} editable={false} selectTextOnFocus multiline style={styles.input} />
          <Button title="Copy config" small disabled={!cursorConfig} onPress={() => void copyText(cursorConfig, 'Configuration copied')} />
          <Text style={styles.body}>
            On Windows, set the user variable SMARTGOAL_MCP_TOKEN, fully quit Cursor, and open it again. In Cursor Settings, open Tools & MCP and confirm the smartgoal server. Ask it to list your goals. A successful tool call is the connection. The token list here never changes to Connected.
          </Text>
        </Card>

        <Card>
          <Text style={styles.section}>Pending recovery proposals</Text>
          <Text style={styles.body}>Signing in is not the same as applying. Apply only after you recognise the assignments below.</Text>
          {proposals.length ? proposals.map(proposal => (
            <View key={proposal.id} style={styles.block}>
              <Text style={styles.name}>{proposal.readable ? proposal.goalTitle : 'Unreadable proposal'}</Text>
              <Text style={styles.meta}>
                {proposal.fullRecovery ? 'Covers every current eligible miss' : 'Partial proposal'}
                {' · '}
                {proposal.moves.length} assignments
                {' · '}
                Expires {proposal.expiresAt.slice(0, 10)}
              </Text>
              {proposal.moves.map(move => (
                <Text key={move.stepId + move.missedDate} style={styles.meta}>
                  {move.stepText}: missed {move.missedDate}, recovery {move.recoveryDate}
                </Text>
              ))}
              <Button title="Apply to SmartGoal" small disabled={!proposal.readable || busy} onPress={() => void applyProposal(proposal.id)} />
            </View>
          )) : <Text style={styles.body}>No proposals waiting.</Text>}
        </Card>

        <Card>
          <Text style={styles.section}>Issued tokens</Text>
          {rows.length ? rows.map(row => (
            <View key={row.id} style={styles.tokenRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.name}>{row.tokenPrefix}…</Text>
                <Text style={styles.meta}>
                  {row.revokedAt ? 'Revoked' : 'Expires ' + row.expiresAt.slice(0, 10)}
                  {' · '}
                  {row.scopes.join(', ')}
                </Text>
              </View>
              {row.revokedAt ? null : <Button title="Revoke" small onPress={() => void revoke(row.id)} />}
            </View>
          )) : <Text style={styles.body}>No tokens yet.</Text>}
        </Card>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: 14, paddingBottom: 30, gap: 12 },
  title: { color: colors.text, fontSize: 26, fontWeight: '900' },
  lead: { color: colors.muted, fontSize: 13, fontWeight: '700', lineHeight: 18 },
  section: { color: colors.text, fontSize: 16, fontWeight: '900' },
  body: { color: colors.muted, fontSize: 13, fontWeight: '700', lineHeight: 18 },
  label: { color: colors.text, fontSize: 13, fontWeight: '900' },
  block: { gap: 8 },
  copyRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
  input: {
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface2,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
    color: colors.text,
    fontWeight: '700',
  },
  tokenRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  name: { color: colors.text, fontSize: 14, fontWeight: '900' },
  meta: { color: colors.muted, fontSize: 12, fontWeight: '700' },
});
