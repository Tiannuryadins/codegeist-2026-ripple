# Why Ripple costs the developer $0

Verified from the official Forge pricing docs
(developer.atlassian.com/platform/forge/forge-platform-pricing) and the
Forge LLM pricing page, read 18 Nov 2026.

## What the app uses

| Capability | Free allowance (per app, per month) | Ripple's usage |
| --- | --- | --- |
| Forge Functions duration | 200.000 GB-seconds | A few short read-only calls per judge test — far below the allowance |
| KVS / SQL / Object Store | Small free allowances | Not used at all |
| Logs | 1 GB writes | Only error logging |
| **Forge LLM API** | **0 credits — no free allowance** | **Not used, ever** |

## The two AI cost paths (this is the trap)

- **Forge LLM API** (`llm` module): every token is billed to the
  **developer**, including tokens consumed while judges test the app
  in Jan–Feb 2027. There is no free tier. Codegeist provides no
  credits. **Ripple does not call it.**
- **Rovo agent** (`rovo:agent` + actions): Rovo credits are paid from
  the **installing site's** pooled Rovo allowance. The developer is
  only charged for the ordinary Forge compute/storage of the action
  itself, which sits inside the free allowance above. Confirmed in the
  Forge pricing FAQ: "Will I be charged for the Rovo credits used by
  a Rovo agent in my Forge app? No."

## Caveat found during research (needs the user to confirm)

Since 1 Jan 2026 Forge uses consumption-based pricing, and the
official FAQ says billing details may be required to keep using Forge
after the pricing change. Whether a brand-new developer account is
asked for billing details before the first deploy is **not yet
verified** — the user will see it at `forge login` / first deploy
time. If Atlassian asks for a card, that is a blocker to record, not
something to pay: the app itself stays within the free allowance, but
account setup may demand billing details on file.
