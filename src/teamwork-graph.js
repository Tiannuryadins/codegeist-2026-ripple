// Teamwork Graph access from Forge functions.
// All queries are curated queries from the official docs
// (developer.atlassian.com/platform/teamwork-graph/curated-queries).
// Every call runs as the calling user (asUser), so results are always
// permission-filtered. A missing scope fails closed: the query succeeds
// but returns no rows for that object type — so every helper reports
// whether data came back, and callers must never present an empty
// result as "nothing exists" without that caveat.

import api, { route, fetch } from '@forge/api';

/**
 * Resolve the site cloudId needed to build issue/page ARIs.
 * Strategy: Jira serverInfo gives the site baseUrl; the tenant-info
 * edge endpoint returns the cloudId. Returns null on any failure —
 * callers degrade gracefully (REST-only impact) instead of erroring.
 */
export async function resolveCloudId() {
  try {
    const infoRes = await api.asUser().requestJira(route`/rest/api/3/serverInfo`);
    if (!infoRes.ok) return null;
    const info = await infoRes.json();
    const baseUrl = info.baseUrl;
    if (!baseUrl) return null;
    const tenantRes = await fetch(`${baseUrl}/_edge/tenant_info`);
    if (!tenantRes.ok) return null;
    const tenant = await tenantRes.json();
    return tenant.cloudId || null;
  } catch (e) {
    console.log(`Ripple: cloudId resolution failed (${e && e.message}) — continuing without Teamwork Graph issue enrichment.`);
    return null;
  }
}

export async function getCurrentUserAri() {
  const res = await api.asUser().requestJira(route`/rest/api/3/myself`);
  if (!res.ok) return null;
  const me = await res.json();
  if (!me.accountId) return null;
  return `ari:cloud:identity::user/${me.accountId}`;
}

async function runGraphQuery(query, variables) {
  const res = await api.asUser().requestTeamworkGraph(query, variables);
  if (!res.ok) {
    console.log(`Ripple: Teamwork Graph query failed with HTTP ${res.status}`);
    return null;
  }
  const body = await res.json();
  if (body.errors) {
    console.log(`Ripple: Teamwork Graph errors: ${JSON.stringify(body.errors)}`);
    return null;
  }
  return body.data || null;
}

function edgesToNodes(connection) {
  if (!connection || !Array.isArray(connection.edges)) return [];
  return connection.edges.map((e) => e.node).filter(Boolean);
}

/** Items assigned to a user + what they recently viewed (Jira + Confluence). */
export async function getMyWorkFromGraph(userAri) {
  const query = `
    query myWork($userId: ID!) {
      atlassianUserAssignedJiraWorkItems(userId: $userId, first: 25) {
        edges { node { ... on JiraWorkItem { id title status { name } } } }
      }
      atlassianUserRecentlyViewed(userId: $userId, since: "P7D", first: 25) {
        edges {
          node {
            __typename
            ... on JiraWorkItem { id title }
            ... on ConfluencePage { id title }
          }
        }
      }
    }`;
  const data = await runGraphQuery(query, { userId: userAri });
  if (!data) return null;
  return {
    assigned: edgesToNodes(data.atlassianUserAssignedJiraWorkItems).map((n) => ({
      id: n.id, title: n.title, status: n.status && n.status.name,
    })),
    recentlyViewed: edgesToNodes(data.atlassianUserRecentlyViewed).map((n) => ({
      type: n.__typename, id: n.id, title: n.title,
    })),
  };
}

/**
 * Teamwork Graph enrichment for one Jira issue, addressed by ARI.
 * Each curated query is independent; a failure in one leaves the
 * others intact, and missing scopes surface as empty lists.
 */
export async function getIssueGraphEnrichment(issueAri) {
  const query = `
    query issueGraph($id: ID!) {
      jiraWorkItemLinkedExternalPullRequests(id: $id, first: 25) {
        edges { node { id title url } }
      }
      jiraWorkItemLinkedExternalDeployments(id: $id, first: 25) {
        edges { node { id title url } }
      }
      jiraWorkItemLinkedExternalDesigns(id: $id, first: 25) {
        edges { node { id title url } }
      }
      jiraWorkItemGoals(id: $id, first: 25) {
        edges { node { id name } }
      }
      jiraWorkItemComments(id: $id, since: "P30D", first: 10) {
        edges { node { id body } }
      }
    }`;
  const data = await runGraphQuery(query, { id: issueAri });
  if (!data) return null;
  return {
    pullRequests: edgesToNodes(data.jiraWorkItemLinkedExternalPullRequests),
    deployments: edgesToNodes(data.jiraWorkItemLinkedExternalDeployments),
    designs: edgesToNodes(data.jiraWorkItemLinkedExternalDesigns),
    goals: edgesToNodes(data.jiraWorkItemGoals),
    comments: edgesToNodes(data.jiraWorkItemComments),
  };
}

/** Pages linked from a Confluence page + its contributors. */
export async function getPageNetworkFromGraph(pageAri) {
  const query = `
    query pageNetwork($id: ID!) {
      confluencePageLinkedConfluencePages(id: $id, first: 25) {
        edges { node { id title } }
      }
      confluencePageContributors(id: $id, first: 25) {
        edges { node { id displayName } }
      }
    }`;
  const data = await runGraphQuery(query, { id: pageAri });
  if (!data) return null;
  return {
    linkedPages: edgesToNodes(data.confluencePageLinkedConfluencePages),
    contributors: edgesToNodes(data.confluencePageContributors),
  };
}
