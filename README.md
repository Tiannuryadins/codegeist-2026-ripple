# Ripple — Change Impact Agent for Jira

> "What breaks if I change this?" — a Rovo agent, MCP server, and Jira
> project page that map the blast radius of any Jira work item before you
> touch it. Built for **Atlassian Codegeist 2026**.

## Concept

Every change to a Jira issue ripples outward: linked issues, subtasks,
pull requests, deployments, design docs, goals, and Confluence pages.
Developers discover those links too late — after the deploy breaks
something. Ripple answers the impact question **before** the change,
in three ways:

1. **Rovo agent "Ripple"** — ask in plain language
   ("What breaks if I change PROJ-123?") and get a structured impact
   brief: linked issues by relationship, open subtasks, linked PRs /
   deployments / designs, related goals, and recent discussion.
2. **Jira project page "Ripple Impact"** (UI Kit) — type an issue key,
   see the same impact map as a table inside Jira.
3. **MCP server** — the same three tools exposed over MCP
   (`https://mcp.atlassian.com/forge/<appId>`) so any MCP client
   (Rovo Studio, Claude, Cursor) can ask the same questions.

All actions are **read-only** (`GET`). No data is written anywhere, and
the app never calls the Forge LLM API (which has zero free allowance —
see `docs/COST.md`). All AI runs through the Rovo agent, whose credits
are paid from the installing site's pooled Rovo allowance, not the
developer.

## Category & prizes targeted

- **Category:** Apps for Software Teams
- **Bonus:** Best Agents (Rovo / assignable agents) — `rovo:agent`
- **Bonus:** Best app with Atlassian MCP — `rovo:mcp` (same actions,
  zero extra code)
- **Bonus:** Best Teamwork Graph integration — reads Teamwork Graph via
  curated queries (`atlassianUserAssignedJiraWorkItems`,
  `atlassianUserRecentlyViewed`, `jiraWorkItemLinkedExternalPullRequests`,
  `jiraWorkItemLinkedExternalDeployments`,
  `jiraWorkItemLinkedExternalDesigns`, `jiraWorkItemGoals`,
  `jiraWorkItemComments`, `confluencePageLinkedConfluencePages`,
  `confluencePageContributors`)

## Tools (shared by the Rovo agent, the MCP server, and the UI)

| Tool | Input | What it does |
| --- | --- | --- |
| `get-issue-impact` | `issueKey` (e.g. `PROJ-123`) | Jira REST: issue + issue links + subtasks, summarised by relationship. Teamwork Graph (best-effort, needs the site cloudId): linked PRs, deployments, designs, goals, comments. |
| `get-my-work` | — (runs as the calling user) | Teamwork Graph: items assigned to you + what you recently viewed across Jira and Confluence. |
| `get-page-network` | `pageId`, `cloudId?` | Teamwork Graph: pages linked from a Confluence page + its contributors. Falls back to Confluence REST children/descendants when the graph is unreachable. |

## Project layout

```
ripple/
├── manifest.yml            # rovo:agent + rovo:mcp + jira:projectPage + actions
├── package.json
├── src/
│   ├── index.js            # action handlers + UI resolver (Forge functions)
│   ├── impact.js           # pure impact-summarising logic (unit-tested, no Forge deps)
│   ├── teamwork-graph.js   # Teamwork Graph queries + cloudId resolution
│   └── frontend/index.jsx  # UI Kit project page
├── src/prompts/agent-prompt.txt
├── test/impact.test.js     # node:test tests for src/impact.js
└── docs/COST.md            # why this app costs the developer $0
```

## Local verification (no Atlassian account needed)

```bash
npm install
npm test                    # unit tests for the impact summariser
npx forge lint              # manifest + code lint (needs @forge/cli)
```

## Deploy & install (needs the user — Atlassian account + API token)

```bash
npx forge login             # email + Forge-scoped API token from id.atlassian.com
npx forge register          # replaces the placeholder app.id in manifest.yml
npx forge deploy -e production
npx forge install -e production -s <site>.atlassian.net -p Jira
```

Then create the **installation link** for the judges (Developer Console →
Distribution → Sharing → copy link) and paste it into the Devpost
submission. Do **not** enable `licensing` — licensed apps cannot be
shared via installation link.

## Status

See [`../STATUS.md`](../STATUS.md) for build status, verification
results, and the one step that needs the user.
