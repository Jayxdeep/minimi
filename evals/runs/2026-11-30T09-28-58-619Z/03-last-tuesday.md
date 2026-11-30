# 03-last-tuesday — Last Tuesday: Postgres hosting pricing re-check

- **Query:** Last Tuesday I asked you about Postgres hosting. Has any pricing changed since then?
- **Injected clock:** 2026-11-26T12:00:00.000Z
- **Duration:** 7602 ms
- **Events:** status, plan, searching, search_results, token, done
- **Verdict labels:** Changed=false, Unchanged=false, Couldn't verify=false
- **Error:** none

## Plan

```json
{
  "intent": "change",
  "now_iso": "2026-11-26T12:00:00.000Z",
  "temporal_refs": [
    {
      "expression": "Last Tuesday",
      "resolved_range": [
        "2026-11-17T00:00:00.000Z",
        "2026-11-17T23:59:59.999Z"
      ]
    }
  ],
  "memory": {
    "window": [
      "2026-11-17T00:00:00.000Z",
      "2026-11-17T23:59:59.999Z"
    ],
    "keywords": [
      "postgres",
      "supabase",
      "neon",
      "pricing",
      "hosting"
    ]
  },
  "search_plan": [
    {
      "query": "Supabase pricing plans 2026",
      "mode": "quick"
    },
    {
      "query": "Neon Postgres pricing plans 2026",
      "mode": "quick"
    },
    {
      "query": "Supabase Neon pricing change announcement",
      "mode": "news",
      "since": "2026-11-17"
    }
  ],
  "verify_snapshot_ids": [
    "fcdbc729-1f2a-4534-886e-53d728ab70af"
  ]
}
```

## Search

- `Supabase pricing plans 2026` (5 results)
- `Neon Postgres pricing plans 2026` (5 results)
- `Supabase Neon pricing change announcement` (3 results)

## Answer

**No pricing change since last Tuesday — both figures hold.**

Against the 17 Nov snapshot (Supabase Pro $25/mo, Neon Scale $19/mo), nothing in the current sources contradicts either number:

- **Supabase — Unchanged.** Pro is still **$25/month** per organization, with Team at $599/mo and Enterprise custom [1][2][3][4][5]. The most recent check (19 Nov 2026) confirms the same structure [3].
- **Neon — Unchanged (but the $19 figure was always shaky).** Current sources still describe Scale as usage-based at **$0.222/CU-hour** and Launch at **$0.106/CU-hour**, with no flat plan fee [6][7][11]. A 19 Nov 2026 source repeats those exact per-CU-hour rates [11], and Neon's own docs describe usage-based pricing with no provisioning [12]. So the $19/mo "Scale" price in the original comparison doesn't match what any source says — it looks like it was never a flat tier price, rather than something that changed this week.

**Verdict: Unchanged** — no change observed since 17 Nov 2026. Note that the Neon figure is a correction of a long-standing discrepancy, not a new price movement.

## Cited sources

- [1] Supabase Pricing 2026: 4 Plans, Free–$599/mo — https://costbench.com/software/database-as-service/supabase
- [2] Supabase Pricing 2026: Free, Pro & Team Plans from $25/mo — https://comparedge.com/tools/supabase/pricing
- [3] Supabase Pricing 2026: Free Tier Limits & Costs - CatDoes — https://catdoes.com/blog/supabase-pricing
- [4] Supabase Pricing 2026: Plans, Compute and Connection Limits — https://www.growthcab.com/supabase-pricing
- [5] Supabase Pricing: 2026 Guide to Plans, Limits, and Real-World Costs — https://www.jetadmin.io/blog/supabase-pricing-2026-guide-to-plans-limits-and-real-world-costs
- [6] Neon Postgres Pricing 2026: Serverless Cost — https://tutorsbot.com/blog/neon-postgres-pricing-2026-serverless-cost
- [7] Neon Pricing 2026: Plans & Costs Compared — https://costbench.com/software/database-as-service/neon
- [11] Black Friday Deals and Free Plans for Front End Developers in 2026 | Blog — https://www.greatfrontend.com/blog/black-friday-deals-for-front-end-developers-2026
- [12] Why Neon? - Neon Docs — https://neon.com/docs/get-started/why-neon
