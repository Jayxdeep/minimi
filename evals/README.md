# Live eval runs

Each directory is a real run of the three canonical queries against DeepSeek and
Tavily, with memory seeded from the Nov 19 CRM shortlist and the Nov 3 Postgres
comparison. The clock is injected (`2026-11-26T12:00:00.000Z`) so the relative
dates in the queries resolve to the seeded snapshots.

```bash
npm run eval
```

Every run writes:

- `01-crm.md`, `02-nov-3.md`, `03-last-tuesday.md` — human-readable transcripts
  (plan, search queries, answer, cited sources, verdict labels)
- `events.jsonl` — every raw SSE event, in order
- `run.json` — metadata: model, injected clock, seeded ids, timings, snapshots
  written, errors

No API keys are written to these files. Runs are evidence, not test fixtures;
`npm test` stays offline and deterministic.

`npm run eval` never touches the app's database: it uses `createDb(':memory:')`.
To put the same canonical memory into the live app for a browser demo, run
`npm run seed:demo` instead.
