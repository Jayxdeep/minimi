# 01-crm — CRM shortlist: pricing and launches since Monday

- **Query:** On Monday we shortlisted 5 CRM tools for a 20-person sales team. Has any of them changed pricing or shipped something big since?
- **Injected clock:** 2026-11-26T12:00:00.000Z
- **Duration:** 9674 ms
- **Events:** status, plan, searching, search_results, token, done
- **Verdict labels:** Changed=true, Unchanged=false, Couldn't verify=false
- **Error:** none

## Plan

```json
{
  "intent": "change",
  "now_iso": "2026-11-26T12:00:00.000Z",
  "temporal_refs": [
    {
      "expression": "Monday",
      "resolved_range": [
        "2026-11-23T00:00:00.000Z",
        "2026-11-23T23:59:59.999Z"
      ]
    },
    {
      "expression": "since",
      "resolved_range": [
        "2026-11-19T09:12:04.000Z",
        "2026-11-26T12:00:00.000Z"
      ]
    }
  ],
  "memory": {
    "window": [
      "2026-11-19T09:12:04.000Z",
      "2026-11-26T12:00:00.000Z"
    ],
    "keywords": [
      "crm",
      "hubspot",
      "pipedrive",
      "zoho",
      "freshsales",
      "salesforce"
    ]
  },
  "search_plan": [
    {
      "query": "HubSpot Sales Hub pricing changes November 2026",
      "mode": "news",
      "since": "2026-11-19"
    },
    {
      "query": "Pipedrive pricing update new feature launch November 2026",
      "mode": "news",
      "since": "2026-11-19"
    },
    {
      "query": "Zoho CRM pricing change announcement November 2026",
      "mode": "news",
      "since": "2026-11-19"
    },
    {
      "query": "Freshsales pricing update product launch November 2026",
      "mode": "news",
      "since": "2026-11-19"
    },
    {
      "query": "Salesforce Starter pricing change announcement November 2026",
      "mode": "news",
      "since": "2026-11-19"
    }
  ],
  "verify_snapshot_ids": [
    "snap_eval_crm_nov19"
  ]
}
```

## Search

- `HubSpot Sales Hub pricing changes November 2026` (1 results)
- `Pipedrive pricing update new feature launch November 2026` (5 results)
- `Zoho CRM pricing change announcement November 2026` (2 results)
- `Freshsales pricing update product launch November 2026` (3 results)
- `Salesforce Starter pricing change announcement November 2026` (2 results)

## Answer

**Mostly couldn't verify — one real product announcement, no confirmed pricing changes.**

Against the 19 Nov snapshot (HubSpot Sales Hub Starter $20, Pipedrive Essential $14, Zoho CRM Standard $14, Freshsales Growth $9, Salesforce Starter $25 — all per user/mo, as of 18 Nov), here's what the sources actually show:

- **Salesforce — shipped something big (not pricing).** On 19 Nov 2026 Salesforce and Microsoft announced "Copilotforce," bringing Salesforce customer context and sales workflows into Microsoft Copilot [12]. The release explicitly notes pricing and packaging are "subject to change" but announces no new price [12]. So: a notable product move, no pricing change confirmed.
- **HubSpot, Pipedrive, Zoho CRM, Freshsales — Couldn't verify.** The results for these are company-profile pages and unrelated items (an eSIM reseller launch, a Chainlink price update, a Tesla interface story, a Freshsales partner listing) — nothing dated in the 19–26 Nov window that reports a price change or launch [1][7][9][10]. A 24 Nov CX Today piece discusses CRM data and AI generally but names no vendor pricing or release [8].

**Verdict per tool:**
| Tool | Pricing | Shipped something big |
|---|---|---|
| HubSpot | Couldn't verify | Couldn't verify |
| Pipedrive | Couldn't verify | Couldn't verify |
| Zoho CRM | Couldn't verify | Couldn't verify |
| Freshsales | Couldn't verify | Couldn't verify |
| Salesforce | Unchanged (no new price announced) | **Changed** — Copilotforce, 19 Nov [12] |

Practical read: nothing in this window forces a re-quote on the five shortlisted prices, but Salesforce's Copilot integration is worth flagging if Microsoft 365 is part of your stack. For the other four, the honest answer is that I found no dated evidence either way — a direct check of each vendor's pricing page would settle it.

## Cited sources

- [1] HubSpot — https://tavily.com/knowledge/company/7hyujTAby2IJ
- [7] Zoho — https://tavily.com/knowledge/company/mcn75dwExaih
- [8] Can Businesses Close the CRM Data Gap Before AI Scales? — CX Today — https://cxtoday.com/the-crm-data-gap-that-could-hold-back-enterprise-ai
- [9] HNP - TaskNavigator for FreshSales — https://tavily.com/knowledge/company/tZGLjKJo4Wnn
- [10] Testing Freshsales — https://tavily.com/knowledge/company/WsSXDx7yIE0y
- [12] Salesforce and Microsoft Announce Copilotforce, Bringing Salesforce Customer Context and Sales Workflows to Microsoft Copilot - Salesforce — https://www.salesforce.com/ap/news/press-releases/2026/11/19/ph-salesforce-and-microsoft-announce-copilotforce-bringing-salesforce-customer-context-and-sales-workflows-to-microsoft-copilot
