// Pure change-impact logic — no Forge imports, so it can be unit-tested
// with plain Node. Takes raw Jira REST payloads and returns a structured
// impact brief. Nothing here is invented: every entry comes from the
// issue's own issuelinks / subtasks arrays.

/**
 * Summarise one Jira issue (REST /rest/api/3/issue payload) into an
 * impact brief.
 * @param {object} issue - Jira issue JSON (fields.summary, fields.status,
 *   fields.issuelinks, fields.subtasks, fields.assignee, fields.priority)
 * @param {object} [graph] - optional Teamwork Graph enrichment:
 *   { pullRequests, deployments, designs, goals, comments }
 * @returns {object} impact brief
 */
export function summarizeIssueImpact(issue, graph = {}) {
  const fields = issue.fields || {};
  const links = Array.isArray(fields.issuelinks) ? fields.issuelinks : [];
  const subtasks = Array.isArray(fields.subtasks) ? fields.subtasks : [];

  const byType = {};
  const blocks = [];
  const blockedBy = [];
  for (const link of links) {
    const typeName = (link.type && link.type.name) || 'relates to';
    const other = link.outwardIssue || link.inwardIssue || null;
    if (!other) continue;
    const entry = {
      key: other.key,
      summary: (other.fields && other.fields.summary) || '',
      status: (other.fields && other.fields.status && other.fields.status.name) || 'unknown',
      direction: link.outwardIssue ? 'outward' : 'inward',
    };
    byType[typeName] = byType[typeName] || [];
    byType[typeName].push(entry);
    const lower = typeName.toLowerCase();
    if (lower.includes('block') && link.outwardIssue) blocks.push(entry);
    if (lower.includes('block') && link.inwardIssue) blockedBy.push(entry);
  }

  const openSubtasks = subtasks.filter(
    (s) => !isDoneStatus(s.fields && s.fields.status && s.fields.status.name)
  );
  const doneSubtasks = subtasks.filter(
    (s) => isDoneStatus(s.fields && s.fields.status && s.fields.status.name)
  );

  const prs = graph.pullRequests || [];
  const deployments = graph.deployments || [];
  const designs = graph.designs || [];
  const goals = graph.goals || [];
  const comments = graph.comments || [];

  // Risk verdict from observed facts only.
  let risk = 'LOW';
  let reason = 'No blockers, no linked pull requests or deployments found.';
  if (blockedBy.length > 0) {
    risk = 'HIGH';
    reason = `Blocked by ${blockedBy.map((b) => b.key).join(', ')} — resolve those first.`;
  } else if (blocks.length > 0 && (prs.length > 0 || deployments.length > 0)) {
    risk = 'HIGH';
    reason = `Blocks ${blocks.map((b) => b.key).join(', ')} and has linked ${prs.length > 0 ? 'pull requests' : 'deployments'} in flight.`;
  } else if (blocks.length > 0 || prs.length > 0 || deployments.length > 0) {
    risk = 'MEDIUM';
    reason = 'Linked work exists — check the linked items before changing this issue.';
  } else if (openSubtasks.length > 0) {
    risk = 'MEDIUM';
    reason = `${openSubtasks.length} open subtask(s) still in progress.`;
  }

  return {
    key: issue.key,
    summary: fields.summary || '',
    status: (fields.status && fields.status.name) || 'unknown',
    assignee: (fields.assignee && fields.assignee.displayName) || 'unassigned',
    priority: (fields.priority && fields.priority.name) || 'none',
    linkedByType: byType,
    blocks,
    blockedBy,
    subtasks: {
      open: openSubtasks.map((s) => ({ key: s.key, summary: (s.fields && s.fields.summary) || '' })),
      done: doneSubtasks.map((s) => ({ key: s.key, summary: (s.fields && s.fields.summary) || '' })),
    },
    pullRequests: prs,
    deployments,
    designs,
    goals,
    recentComments: comments,
    counts: {
      linkedIssues: links.length,
      openSubtasks: openSubtasks.length,
      doneSubtasks: doneSubtasks.length,
      pullRequests: prs.length,
      deployments: deployments.length,
      designs: designs.length,
      goals: goals.length,
    },
    risk,
    riskReason: reason,
  };
}

function isDoneStatus(name) {
  if (!name) return false;
  const n = String(name).toLowerCase();
  return n === 'done' || n === 'closed' || n === 'resolved' || n === 'complete' || n === 'completed';
}

/**
 * Render an impact brief as plain text (what the Rovo agent returns).
 * Only sections with data are shown; empty sections say so explicitly.
 */
export function renderImpactText(brief) {
  const lines = [];
  lines.push(`Impact brief for ${brief.key}: "${brief.summary}" — status: ${brief.status}, assignee: ${brief.assignee}, priority: ${brief.priority}.`);
  lines.push('');
  if (brief.blockedBy.length > 0) {
    lines.push(`Blocked by: ${brief.blockedBy.map((b) => `${b.key} (${b.status})`).join(', ')}`);
  } else {
    lines.push('Blocked by: nothing.');
  }
  if (brief.blocks.length > 0) {
    lines.push(`Blocks: ${brief.blocks.map((b) => `${b.key} (${b.status})`).join(', ')}`);
  } else {
    lines.push('Blocks: nothing.');
  }
  const otherTypes = Object.keys(brief.linkedByType).filter(
    (t) => !t.toLowerCase().includes('block')
  );
  if (otherTypes.length > 0) {
    for (const t of otherTypes) {
      lines.push(`Linked (${t}): ${brief.linkedByType[t].map((e) => `${e.key} (${e.status})`).join(', ')}`);
    }
  } else {
    lines.push('Other linked issues: none.');
  }
  lines.push(`Subtasks: ${brief.counts.openSubtasks} open, ${brief.counts.doneSubtasks} done.`);
  lines.push(`Pull requests: ${brief.counts.pullRequests === 0 ? 'none.' : brief.pullRequests.map((p) => p.title || p.url || p.id).join('; ')}`);
  lines.push(`Deployments: ${brief.counts.deployments === 0 ? 'none.' : brief.deployments.map((d) => d.title || d.url || d.id).join('; ')}`);
  lines.push(`Designs: ${brief.counts.designs === 0 ? 'none.' : brief.designs.map((d) => d.title || d.url || d.id).join('; ')}`);
  lines.push(`Goals: ${brief.counts.goals === 0 ? 'none.' : brief.goals.map((g) => g.name || g.id).join('; ')}`);
  if (brief.recentComments.length > 0) {
    lines.push(`Recent comments: ${brief.recentComments.map((c) => c.body || c.id).join(' | ')}`);
  } else {
    lines.push('Recent comments: none found.');
  }
  lines.push('');
  lines.push(`Risk verdict: ${brief.risk} — ${brief.riskReason}`);
  return lines.join('\n');
}
