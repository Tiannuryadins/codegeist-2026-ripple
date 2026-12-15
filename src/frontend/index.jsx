import React, { useState } from 'react';
import ForgeReconciler, {
  Text,
  Button,
  Textfield,
  SectionMessage,
  Stack,
  Box,
  useProductContext,
} from '@forge/react';
import { invoke } from '@forge/bridge';

function LinkedList({ title, items }) {
  if (!items || items.length === 0) return <Text>{title}: none.</Text>;
  return (
    <Box>
      <Text>
        {title} ({items.length}):
      </Text>
      {items.map((item) => (
        <Text key={item.key || item.id}>
          - {item.key || ''} {item.summary || item.title || ''} ({item.status || ''})
        </Text>
      ))}
    </Box>
  );
}

function App() {
  const context = useProductContext();
  const [issueKey, setIssueKey] = useState('');
  const [loading, setLoading] = useState(false);
  const [brief, setBrief] = useState(null);
  const [error, setError] = useState('');

  const runImpact = async () => {
    const key = issueKey.trim().toUpperCase();
    if (!key) {
      setError('Enter a Jira issue key, for example PROJ-123.');
      return;
    }
    setLoading(true);
    setError('');
    setBrief(null);
    try {
      const result = await invoke('getImpact', {
        issueKey: key,
        cloudId: context && context.cloudId ? context.cloudId : undefined,
      });
      if (result.error) setError(result.error);
      else setBrief(result.brief);
    } catch (e) {
      setError(`Could not load the impact brief (${e && e.message ? e.message : 'unknown error'}).`);
    } finally {
      setLoading(false);
    }
  };

  const linkedEntries = brief
    ? Object.entries(brief.linkedByType || {}).flatMap(([type, items]) =>
        items.map((item) => ({ ...item, summary: `${type}: ${item.summary}` }))
      )
    : [];

  return (
    <Stack space="space.200">
      <Text>
        Ripple — what breaks if you change this issue? Type an issue key to
        see its linked issues, subtasks, pull requests, deployments, designs
        and goals, with a risk verdict.
      </Text>
      <Text>Issue key</Text>
      <Textfield
        value={issueKey}
        onChange={(e) => setIssueKey(e.target.value)}
        placeholder="PROJ-123"
      />
      <Button appearance="primary" onClick={runImpact} isDisabled={loading}>
        {loading ? 'Checking impact…' : 'Check impact'}
      </Button>
      {error ? (
        <SectionMessage title="Could not load impact" appearance="warning">
          <Text>{error}</Text>
        </SectionMessage>
      ) : null}
      {brief ? (
        <Stack space="space.100">
          <Text>
            {brief.key}: {brief.summary} — {brief.status} · assignee:{' '}
            {brief.assignee} · priority: {brief.priority}
          </Text>
          <SectionMessage
            title={`Risk verdict: ${brief.risk}`}
            appearance={brief.risk === 'HIGH' ? 'error' : brief.risk === 'MEDIUM' ? 'warning' : 'information'}
          >
            <Text>{brief.riskReason}</Text>
          </SectionMessage>
          {brief.graphNote ? <Text>{brief.graphNote}</Text> : null}
          <LinkedList title="Linked issues" items={linkedEntries} />
          <Text>
            Subtasks: {brief.counts.openSubtasks} open,{' '}
            {brief.counts.doneSubtasks} done.
          </Text>
          <Text>
            Pull requests: {brief.counts.pullRequests} · Deployments:{' '}
            {brief.counts.deployments} · Designs: {brief.counts.designs} ·
            Goals: {brief.counts.goals}
          </Text>
        </Stack>
      ) : null}
    </Stack>
  );
}

ForgeReconciler.render(<App />);
