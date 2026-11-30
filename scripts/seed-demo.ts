import path from 'node:path';
import { config } from '../src/config';
import { createDb, type Db } from '../src/db';

/**
 * Seed the local database for the browser demo.
 *
 * This is intentionally separate from `npm run eval` (which uses an in-memory
 * DB). Here we write the same Nov 19 CRM and Nov 3 Postgres memory into the
 * configured DB so a reviewer can open the UI and ask the canonical queries.
 *
 * Idempotent: the dedicated `demo-session` (and its messages/snapshots) is
 * replaced on every run; other sessions are untouched.
 */

const SESSION_ID = 'demo-session';
const CRM_SNAPSHOT_ID = 'snap_demo_crm_nov19';
const PG_SNAPSHOT_ID = 'snap_demo_pg_nov03';
const CRM_AT = '2026-11-19T09:12:00.000Z';
const PG_AT = '2026-11-03T09:00:00.000Z';

function seed(db: Db): void {
  db.raw.prepare('DELETE FROM sessions WHERE id = ?').run(SESSION_ID);

  db.upsertSession(SESSION_ID, 'UTC', CRM_AT);

  db.insertMessage({
    sessionId: SESSION_ID,
    role: 'user',
    content:
      'On Monday we shortlisted 5 CRM tools for a 20-person sales team: HubSpot, Pipedrive, Zoho CRM, Freshsales and Salesforce.',
    createdAt: CRM_AT,
  });

  const crmAssistant = db.insertMessage({
    sessionId: SESSION_ID,
    role: 'assistant',
    content:
      'Shortlist: HubSpot Sales Hub Starter $20/user/mo, Pipedrive Essential $14/user/mo, Zoho CRM Standard $14/user/mo, Freshsales Growth $9/user/mo, Salesforce Starter $25/user/mo.',
    createdAt: '2026-11-19T09:12:04.000Z',
  });

  const crm = db.insertSnapshot({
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
    sessionId: SESSION_ID,
    role: 'user',
    content: 'Can you compare Supabase and Neon for Postgres hosting?',
    createdAt: PG_AT,
  });

  const pgAssistant = db.insertMessage({
    sessionId: SESSION_ID,
    role: 'assistant',
    content: 'Supabase Pro is $25/mo; Neon Scale is $19/mo.',
    createdAt: '2026-11-03T09:00:02.000Z',
  });

  const postgres = db.insertSnapshot({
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

  console.log(`session:     ${SESSION_ID}`);
  console.log(`CRM:         ${crm.id} (${crm.claims.length} claims, ${crm.sources.length} sources)`);
  console.log(`Postgres:    ${postgres.id} (${postgres.claims.length} claims, ${postgres.sources.length} sources)`);
}

function main(): void {
  if (config.dbPath === ':memory:') {
    console.error('seed:demo needs a file-backed DB, not :memory:');
    process.exitCode = 1;
    return;
  }

  const db = createDb(config.dbPath);
  db.migrate();

  try {
    const write = db.raw.transaction(() => seed(db));
    write.immediate();

    const others = db.raw
      .prepare<[string], { count: number }>(
        'SELECT COUNT(*) AS count FROM sessions WHERE id != ?',
      )
      .get(SESSION_ID);

    console.log(`db:          ${path.resolve(config.dbPath)}`);
    console.log(`other sessions left untouched: ${others?.count ?? 0}`);
    console.log('\nOpen the app and ask the three canonical queries.');
  } finally {
    db.close();
  }
}

main();
