// Ripple — Forge function handlers.
// Every handler is read-only (GET). No Forge LLM API is used anywhere:
// all AI runs through the Rovo agent, whose credits are paid from the
// installing site's pooled Rovo allowance.

import api, { route } from '@forge/api';
import Resolver from '@forge/resolver';
import { summarizeIssueImpact, renderImpactText } from './impact.js';
import {
  resolveCloudId,
  getCurrentUserAri,
  getMyWorkFromGraph,
  getIssueGraphEnrichment,
  getPageNetworkFromGraph,
} from './teamwork-graph.js';

async function fetchIssue(issueKey) {
  const res = await api
    .asUser()
    .requestJira(
      route`/rest/api/3/issue/${issueKey}?fields=summary,status,assignee,priority,issuelinks,subtasks`
    );
  if (res.status === 404) return { error: `Issue ${issueKey} was not found, or you do not have permission to view it.` };
  if (!res.ok) return { error: `Jira returned HTTP ${res.status} while fetching ${issueKey}.` };
  return { issue: await res.json() };
}

async function buildImpactBrief(issueKey, cloudId) {
  const { issue, error } = await fetchIssue(issueKey);
  if (error) return { error };

  let graph = {};
  let graphNote = '';
  if (cloudId) {
    const issueAri = `ari:cloud:jira:${cloudId}:issue/${issue.id}`;
    const enrichment = await getIssueGraphEnrichment(issueAri);
    if (enrichment) {
      graph = enrichment;
    } else {
      graphNote = 'Teamwork Graph enrichment was unavailable (check granted scopes) — showing Jira links only.';
    }
  } else {
    graphNote = 'Site cloudId could not be resolved — showing Jira links only (no Teamwork Graph enrichment).';
  }

  const brief = summarizeIssueImpact(issue, graph);
  if (graphNote) brief.graphNote = graphNote;
  return { brief };
}

/** Rovo action + MCP tool: get-issue-impact */
export async function getIssueImpact(payload) {
  const issueKey = String((payload && payload.issueKey) || '').trim().toUpperCase();
  if (!issueKey) return 'Please provide a Jira issue key, for example PROJ-123.';
  const cloudId = await resolveCloudId();
  const { brief, error } = await buildImpactBrief(issueKey, cloudId);
  if (error) return error;
  const text = renderImpactText(brief);
  return brief.graphNote ? `${text}\nNote: ${brief.graphNote}` : text;
}

/** Rovo action + MCP tool: get-my-work */
export async function getMyWork() {
  const userAri = await getCurrentUserAri();
  if (!userAri) return 'Could not identify the calling user.';
  const work = await getMyWorkFromGraph(userAri);
  if (!work) {
    return 'Teamwork Graph returned no data. This can mean there is genuinely no assigned or recently viewed work, or that the required graph scopes were not granted on this site.';
  }
  const lines = [];
  if (work.assigned.length > 0) {
    lines.push(`Assigned to you (${work.assigned.length}):`);
    for (const item of work.assigned) {
      lines.push(`- ${item.title} [${item.status || 'unknown status'}]`);
    }
  } else {
    lines.push('Assigned to you: none found.');
  }
  if (work.recentlyViewed.length > 0) {
    lines.push(`Recently viewed (last 7 days, ${work.recentlyViewed.length}):`);
    for (const item of work.recentlyViewed) {
      lines.push(`- [${item.type}] ${item.title}`);
    }
  } else {
    lines.push('Recently viewed: none found in the last 7 days.');
  }
  return lines.join('\n');
}

/** Rovo action + MCP tool: get-page-network */
export async function getPageNetwork(payload) {
  const pageId = String((payload && payload.pageId) || '').trim();
  if (!pageId) return 'Please provide a numeric Confluence page id.';
  let cloudId = (payload && payload.cloudId) || null;
  if (!cloudId) cloudId = await resolveCloudId();

  if (cloudId) {
    const pageAri = `ari:cloud:confluence:${cloudId}:page/${pageId}`;
    const network = await getPageNetworkFromGraph(pageAri);
    if (network) {
      const lines = [];
      lines.push(
        network.linkedPages.length > 0
          ? `Pages linked from this page (${network.linkedPages.length}): ${network.linkedPages.map((p) => p.title).join(', ')}`
          : 'Pages linked from this page: none found.'
      );
      lines.push(
        network.contributors.length > 0
          ? `Contributors (${network.contributors.length}): ${network.contributors.map((c) => c.displayName).join(', ')}`
          : 'Contributors: none found.'
      );
      return lines.join('\n');
    }
  }

  // Fallback: Confluence REST children (no graph needed).
  const res = await api
    .asUser()
    .requestConfluence(route`/wiki/rest/api/content/${pageId}/child/page?limit=25`);
  if (!res.ok) return `Could not read page ${pageId} (Confluence returned HTTP ${res.status}).`;
  const body = await res.json();
  const children = (body.results || []).map((c) => c.title);
  return children.length > 0
    ? `Child pages of ${pageId} (${children.length}): ${children.join(', ')}`
    : `No child pages found for ${pageId}, and the Teamwork Graph was unreachable.`;
}

// ---- UI Kit resolver (jira:projectPage) ----
const ResolverClass = Resolver.default ?? Resolver;
const resolver = new ResolverClass();

resolver.define('getImpact', async (req) => {
  const issueKey = String((req.payload && req.payload.issueKey) || '').trim().toUpperCase();
  if (!issueKey) return { error: 'Enter a Jira issue key, for example PROJ-123.' };
  const cloudId = (req.payload && req.payload.cloudId) || (await resolveCloudId());
  return buildImpactBrief(issueKey, cloudId);
});

resolver.define('getMyWork', async () => {
  const userAri = await getCurrentUserAri();
  if (!userAri) return { error: 'Could not identify the calling user.' };
  const work = await getMyWorkFromGraph(userAri);
  if (!work) return { error: 'Teamwork Graph returned no data (no work, or graph scopes not granted).' };
  return { work };
});

export const handler = resolver.getDefinitions();
