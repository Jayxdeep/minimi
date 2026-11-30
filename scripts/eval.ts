import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { config } from '../src/config';
import { createDb, type Db } from '../src/db';
import { DeepSeekClient } from '../src/llm/deepseek';
import { createPlanner } from '../src/planner';
import { TavilyProvider } from '../src/search/tavily';
import type { SearchGroup } from '../src/search/types';
import { createApp } from '../src/server';
import { createSynthesizer } from '../src/synth';
import type { PlannerOutput, SseEvent } from '../src/types';

/**
 * Live eval: real DeepSeek + Tavily, seeded memory, the three canonical queries.
 *
 * The clock is frozen so "on Monday", "3 November" and "last Tuesday" resolve to
 * the dates the seeded snapshots actually cover. Transcripts under evals/runs/
 * are evidence, not fixtures: npm test stays offline and deterministic.
 */

const EVAL_NOW = new Date('2026-11-26T12:00:00.000Z'); // Thursday
const CRM_SNAPSHOT_ID = 'snap_eval_crm_nov19';
const PG_SNAPSHOT_ID = 'snap_eval_pg_nov03';

interface QueryCase {
  id: string;
  label: string;
  message: string;
}

const QUERIES: QueryCase[] = [
  {
    id: '01-crm',
    label: 'CRM shortlist: pricing and launches since Monday',
    message:
      'On Monday we shortlisted 5 CRM tools for a 20-person sales team. Has any of them changed pricing or shipped something big since?',
  },
  {
    id: '02-nov-3',
    label: '3 November recall and correctness re-check',
    message:
      'What did I ask you on 3 November? Is your answer still correct today?',
  },
  {
    id: '03-last-tuesday',
    label: 'Last Tuesday: Postgres hosting pricing re-check',
    message:
      'Last Tuesday I asked you about Postgres hosting. Has any pricing changed since then?',
  },
];

/* -------------------------------------------------------------------------- */
/* Seed                                                                        */
/* -------------------------------------------------------------------------- */

const CRM_AT = '2026-11-19T09:12:00.000Z';
const PG_AT = '2026-11-03T09:00:00.000Z';

function seed(db: Db): { crm: string; postgres: string } {
  db.upsertSession('eval');

  db.insertMessage({
    sessionId: 'eval',
    role: 'user',
    content:
      'On Monday we shortlisted 5 CRM tools for a 20-person sales team: HubSpot, Pipedrive, Zoho CRM, Freshsales and Salesforce.',
    createdAt: CRM_AT,
  });
  const crmAssistant = db.insertMessage({
    sessionId: 'eval',
    role: 'assistant',
    content:
      'Shortlist: HubSpot Sales Hub Starter $20/user/mo, Pipedrive Essential $14/user/mo, Zoho CRM Standard $14/user/mo, Freshsales Growth $9/user/mo, Salesforce Starter $25/user/mo.',
    createdAt: '2026-11-19T09:12:04.000Z',
  });

  db.insertSnapshot({
    id: CRM_SNAPSHOT_ID,
    messageId: crmAssistant.id,
    label: 'CRM shortlist (5 tools)',
    entities: ['HubSpot', 'Pipedrive', 'Zoho CRM', 'Freshsales', 'Salesforce'],
    claims: [
      { subject: 'HubSpot', attribute: 'pricing', value: 'Sales Hub Starter $20/user/mo', as_of: '2026-11-18', source_ids: [0], confidence: 0.8 },
      { subject: 'Pipedrive', attribute: 'pricing', value: 'Essential $14/user/mo', as_of: '2026-11-18', source_ids: [1], confidence: 0.8 },
      { subject: 'Zoho CRM', attribute: 'pricing', value: 'Standard $14/user/mo', as_of: '2026-11-18', source_ids: [2], confidence: 0.8 },
      { subject: 'Freshsales', attribute: 'pricing', value: 'Growth $9/user/mo', as_of: '2026-11-18', source_ids: [3], confidence: 0.8 },
      { subject: 'Salesforce', attribute: 'pricing', value: 'Starter $25/user/mo', as_of: '2026-11-18', source_ids: [4], confidence: 0.8 },
    ],
    sources: [
      ['https://www.hubspot.com/pricing/sales', 'HubSpot Sales Hub pricing'],
      ['https://www.pipedrive.com/en/pricing', 'Pipedrive pricing'],
      ['https://www.zoho.com/crm/zohocrm-pricing.html', 'Zoho CRM pricing'],
      ['https://www.freshworks.com/crm/pricing/', 'Freshsales pricing'],
      ['https://www.salesforce.com/sales/pricing/', 'Salesforce pricing'],
    ].map(([url, title]) => ({
      url: url as string,
      title: title as string,
      published_date: null,
      retrieved_at: '2026-11-19T09:12:04.000Z',
    })),
    observedAt: '2026-11-19T09:12:04.000Z',
  });

  db.insertMessage({
    sessionId: 'eval',
    role: 'user',
    content: 'Can you compare Supabase and Neon for Postgres hosting?',
    createdAt: PG_AT,
  });
  const pgAssistant = db.insertMessage({
    sessionId: 'eval',
    role: 'assistant',
    content: 'Supabase Pro is $25/mo; Neon Scale is $19/mo.',
    createdAt: '2026-11-03T09:00:02.000Z',
  });

  db.insertSnapshot({
    id: PG_SNAPSHOT_ID,
    messageId: pgAssistant.id,
    label: 'Postgres hosting pricing',
    entities: ['Supabase', 'Neon'],
    claims: [
      { subject: 'Supabase', attribute: 'pricing', value: 'Pro $25/mo', as_of: '2026-11-02', source_ids: [0], confidence: 0.8 },
      { subject: 'Neon', attribute: 'pricing', value: 'Scale $19/mo', as_of: '2026-11-02', source_ids: [1], confidence: 0.8 },
    ],
    sources: [
      {
        url: 'https://supabase.com/pricing',
        title: 'Supabase pricing',
        published_date: '2026-11-02',
        retrieved_at: '2026-11-03T09:00:02.000Z',
      },
      {
        url: 'https://neon.com/pricing',
        title: 'Neon pricing',
        published_date: '2026-11-02',
        retrieved_at: '2026-11-03T09:00:02.000Z',
      },
    ],
    observedAt: '2026-11-03T09:00:02.000Z',
  });

  return { crm: CRM_SNAPSHOT_ID, postgres: PG_SNAPSHOT_ID };
}

/* -------------------------------------------------------------------------- */
/* SSE                                                                         */
/* -------------------------------------------------------------------------- */

interface QueryRun {
  events: SseEvent[];
  answer: string;
  durationMs: number;
  error: string | null;
}

async function runQuery(port: number, sessionId: string, message: string): Promise<QueryRun> {
  const started = Date.now();
  const response = await fetch(`http://127.0.0.1:${port}/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sessionId, message, userTz: 'Europe/London' }),
    signal: AbortSignal.timeout(180_000),
  });

  if (!response.ok || !response.body) {
    return {
      events: [],
      answer: '',
      durationMs: Date.now() - started,
      error: `HTTP ${response.status}`,
    };
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  const events: SseEvent[] = [];
  let buffer = '';

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    let boundary;
    while ((boundary = buffer.indexOf('\n\n')) !== -1) {
      const frame = buffer.slice(0, boundary);
      buffer = buffer.slice(boundary + 2);
      const line = frame.split('\n').find((entry) => entry.startsWith('data: '));
      if (line) {
        events.push(JSON.parse(line.slice(6)) as SseEvent);
      }
    }
  }

  const errorEvent = events.find((event) => event.type === 'error');
  return {
    events,
    answer: events
      .flatMap((event) => (event.type === 'token' ? [event.text] : []))
      .join(''),
    durationMs: Date.now() - started,
    error: errorEvent?.type === 'error' ? errorEvent.message : null,
  };
}

/* -------------------------------------------------------------------------- */
/* Transcript formatting                                                       */
/* -------------------------------------------------------------------------- */

function flattenSources(groups: SearchGroup[]) {
  const sources: Array<{ index: number; title: string; url: string }> = [];
  for (const group of groups) {
    for (const result of group.results) {
      sources.push({
        index: sources.length + 1,
        title: result.title,
        url: result.url,
      });
    }
  }
  return sources;
}

function citedIndexes(answer: string): number[] {
  return [...new Set([...answer.matchAll(/\[(\d+)\]/g)].map((m) => Number(m[1])))].sort(
    (a, b) => a - b,
  );
}

function planJson(events: SseEvent[]): PlannerOutput | null {
  const event = events.find((entry) => entry.type === 'plan');
  return event?.type === 'plan' ? event.plan : null;
}

function groupsFrom(events: SseEvent[]): SearchGroup[] {
  const event = events.find((entry) => entry.type === 'search_results');
  return event?.type === 'search_results' ? event.data : [];
}

function markdownFor(
  query: QueryCase,
  run: QueryRun,
  sources: Array<{ index: number; title: string; url: string }>,
): string {
  const plan = planJson(run.events);
  const groups = groupsFrom(run.events);
  const cited = citedIndexes(run.answer);
  const buckets = {
    changed: run.answer.includes('**Changed**'),
    unchanged: run.answer.includes('**Unchanged**'),
    couldnt: run.answer.includes("**Couldn't verify**"),
  };

  const lines = [
    `# ${query.id} — ${query.label}`,
    '',
    `- **Query:** ${query.message}`,
    `- **Injected clock:** ${EVAL_NOW.toISOString()}`,
    `- **Duration:** ${run.durationMs} ms`,
    `- **Events:** ${[...new Set(run.events.map((event) => event.type))].join(', ')}`,
    `- **Verdict labels:** Changed=${buckets.changed}, Unchanged=${buckets.unchanged}, Couldn't verify=${buckets.couldnt}`,
    `- **Error:** ${run.error ?? 'none'}`,
    '',
    '## Plan',
    '',
    '```json',
    JSON.stringify(plan, null, 2),
    '```',
    '',
    '## Search',
    '',
    ...(groups.length > 0
      ? groups.flatMap((group) => [
          `- \`${group.query}\` (${group.results.length} results)`,
        ])
      : ['- no searches']),
    '',
    '## Answer',
    '',
    run.answer.trim() || '(empty)',
    '',
    '## Cited sources',
    '',
    ...(cited.length > 0
      ? cited.map((index) => {
          const source = sources.find((entry) => entry.index === index);
          return source
            ? `- [${index}] ${source.title} — ${source.url}`
            : `- [${index}] (unknown source)`;
        })
      : ['- none']),
    '',
  ];

  return lines.join('\n');
}

/* -------------------------------------------------------------------------- */
/* Main                                                                        */
/* -------------------------------------------------------------------------- */

async function main() {
  if (!config.deepseekApiKey || !config.tavilyApiKey) {
    console.error('npm run eval needs both DEEPSEEK_API_KEY and TAVILY_API_KEY in .env');
    process.exitCode = 1;
    return;
  }

  const runAt = new Date();
  const runId = runAt.toISOString().replace(/[:.]/g, '-');
  const outDir = path.join('evals', 'runs', runId);
  await mkdir(outDir, { recursive: true });

  const db = createDb(':memory:');
  db.migrate();
  const seeded = seed(db);

  const client = new DeepSeekClient({
    apiKey: config.deepseekApiKey,
    baseUrl: config.deepseekBaseUrl,
    model: config.deepseekModel,
    timeoutMs: config.llmTimeoutMs,
  });

  const app = createApp(db, {
    planner: createPlanner(client),
    synthesizer: createSynthesizer(client),
    searchProvider: new TavilyProvider({ apiKey: config.tavilyApiKey }),
    now: () => EVAL_NOW,
    chunkDelayMs: 0,
    rateLimit: false,
  });

  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', resolve));
  const { port } = server.address() as AddressInfo;

  const metadata = {
    runAt: runAt.toISOString(),
    runId,
    engine: { model: config.deepseekModel, search: 'tavily' },
    injectedClock: EVAL_NOW.toISOString(),
    seeded,
    queries: [] as Array<Record<string, unknown>>,
  };

  const eventLines: string[] = [];

  try {
    for (const query of QUERIES) {
      const beforeSnapshots = db.listRecentSnapshots('1970-01-01T00:00:00.000Z', 1_000).length;

      console.log(`\n[${query.id}] ${query.label}`);
      const run = await runQuery(port, query.id, query.message);
      const allSnapshots = db.listRecentSnapshots('1970-01-01T00:00:00.000Z', 1_000);
      const newSnapshots = allSnapshots.slice(beforeSnapshots);
      const sources = flattenSources(groupsFrom(run.events));

      for (const event of run.events) {
        eventLines.push(
          JSON.stringify({ query: query.id, at: new Date().toISOString(), event }),
        );
      }

      await writeFile(
        path.join(outDir, `${query.id}.md`),
        markdownFor(query, run, sources),
        'utf8',
      );

      metadata.queries.push({
        id: query.id,
        label: query.label,
        durationMs: run.durationMs,
        events: [...new Set(run.events.map((event) => event.type))],
        answerChars: run.answer.length,
        citedSources: citedIndexes(run.answer),
        snapshots: newSnapshots.map((snapshot) => ({
          id: snapshot.id,
          label: snapshot.label,
          observedAt: snapshot.observedAt,
          claims: snapshot.claims.length,
          sources: snapshot.sources.length,
        })),
        error: run.error,
      });

      console.log(
        `  ${run.durationMs} ms · ${run.answer.length} chars · ${newSnapshots.length} snapshot(s)${run.error ? ` · ERROR: ${run.error}` : ''}`,
      );
      if (run.answer.trim()) {
        console.log(`  ${run.answer.replace(/\s+/g, ' ').slice(0, 180)}…`);
      }
    }
  } finally {
    server.close();
    db.close();
  }

  await writeFile(
    path.join(outDir, 'events.jsonl'),
    `${eventLines.join('\n')}\n`,
    'utf8',
  );
  await writeFile(
    path.join(outDir, 'run.json'),
    `${JSON.stringify(metadata, null, 2)}\n`,
    'utf8',
  );

  console.log(`\nTranscripts written to ${outDir}`);

  if (metadata.queries.some((query) => query.error)) {
    process.exitCode = 1;
  }
}

await main();
