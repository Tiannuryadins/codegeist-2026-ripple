// Unit tests for the pure impact logic (src/impact.js).
// Run: npm test   (plain node:test, no Forge account needed)
import test from 'node:test';
import assert from 'node:assert/strict';
import { summarizeIssueImpact, renderImpactText } from '../src/impact.js';

const baseIssue = {
  key: 'PROJ-123',
  id: '10001',
  fields: {
    summary: 'Migrate auth to new provider',
    status: { name: 'In Progress' },
    assignee: { displayName: 'Januar' },
    priority: { name: 'High' },
    issuelinks: [
      {
        type: { name: 'Blocks' },
        outwardIssue: { key: 'PROJ-124', fields: { summary: 'Update login page', status: { name: 'To Do' } } },
      },
      {
        type: { name: 'Relates to' },
        outwardIssue: { key: 'PROJ-99', fields: { summary: 'Docs refresh', status: { name: 'Done' } } },
      },
    ],
    subtasks: [
      { key: 'PROJ-125', fields: { summary: 'Rotate keys', status: { name: 'To Do' } } },
      { key: 'PROJ-126', fields: { summary: 'Update tests', status: { name: 'Done' } } },
    ],
  },
};

test('groups links by type and counts subtasks', () => {
  const brief = summarizeIssueImpact(baseIssue);
  assert.equal(brief.key, 'PROJ-123');
  assert.equal(brief.counts.linkedIssues, 2);
  assert.equal(brief.blocks.length, 1);
  assert.equal(brief.blocks[0].key, 'PROJ-124');
  assert.equal(brief.blockedBy.length, 0);
  assert.equal(brief.counts.openSubtasks, 1);
  assert.equal(brief.counts.doneSubtasks, 1);
  assert.equal(brief.linkedByType['Blocks'].length, 1);
  assert.equal(brief.linkedByType['Relates to'].length, 1);
});

test('HIGH risk when blocked by another issue', () => {
  const blocked = structuredClone(baseIssue);
  blocked.fields.issuelinks.push({
    type: { name: 'Blocked by' },
    inwardIssue: { key: 'PROJ-50', fields: { summary: 'Vendor approval', status: { name: 'In Progress' } } },
  });
  const brief = summarizeIssueImpact(blocked);
  assert.equal(brief.risk, 'HIGH');
  assert.match(brief.riskReason, /PROJ-50/);
});

test('HIGH risk when it blocks something and has a PR in flight', () => {
  const brief = summarizeIssueImpact(baseIssue, {
    pullRequests: [{ id: 'pr-1', title: 'feat: new auth flow', url: 'https://example.invalid/pr/1' }],
  });
  assert.equal(brief.risk, 'HIGH');
  assert.equal(brief.counts.pullRequests, 1);
});

test('LOW risk for a standalone issue with no links', () => {
  const solo = structuredClone(baseIssue);
  solo.fields.issuelinks = [];
  solo.fields.subtasks = [];
  const brief = summarizeIssueImpact(solo);
  assert.equal(brief.risk, 'LOW');
  assert.equal(brief.counts.linkedIssues, 0);
});

test('MEDIUM risk for open subtasks only', () => {
  const withSub = structuredClone(baseIssue);
  withSub.fields.issuelinks = [];
  const brief = summarizeIssueImpact(withSub);
  assert.equal(brief.risk, 'MEDIUM');
  assert.match(brief.riskReason, /1 open subtask/);
});

test('renderImpactText states empty sections explicitly, never invents', () => {
  const solo = structuredClone(baseIssue);
  solo.fields.issuelinks = [];
  solo.fields.subtasks = [];
  const text = renderImpactText(summarizeIssueImpact(solo));
  assert.match(text, /Blocked by: nothing\./);
  assert.match(text, /Pull requests: none\./);
  assert.match(text, /Risk verdict: LOW/);
  assert.doesNotMatch(text, /PROJ-124/);
});

test('handles missing fields without throwing', () => {
  const brief = summarizeIssueImpact({ key: 'X-1', fields: {} });
  assert.equal(brief.risk, 'LOW');
  assert.equal(brief.status, 'unknown');
});
