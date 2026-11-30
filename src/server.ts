import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import express, { type Express } from 'express';
import rateLimit from 'express-rate-limit';
import { config } from './config';
import { createDb, type Db } from './db';
import { DeepSeekClient } from './llm/deepseek';
import { createPlanner, type Planner } from './planner';
import { createChatRouter } from './routes/chat';
import { TavilyProvider } from './search/tavily';
import type { SearchProvider } from './search/types';
import { createSynthesizer, type Synthesizer } from './synth';

const PUBLIC_DIR = fileURLToPath(new URL('../public', import.meta.url));

export interface AppOptions {
  chunkDelayMs?: number;
  /**
   * Explicit by design: tests must never inherit a real planner just because
   * the developer happens to have a key in `.env`.
   */
  planner?: Planner | null;
  /** Explicit for the same reason: tests use fakes or null. */
  searchProvider?: SearchProvider | null;
  synthesizer?: Synthesizer | null;
  now?: () => Date;
  /** false disables the limiter in tests; numbers tune it. */
  rateLimit?: { windowMs?: number; limit?: number } | false;
}

const SECURITY_HEADERS: Record<string, string> = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy': [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self'",
    "connect-src 'self'",
    "base-uri 'none'",
    "frame-ancestors 'none'",
    "form-action 'self'",
    "object-src 'none'",
  ].join('; '),
};

export function createApp(db: Db, options: AppOptions = {}): Express {
  const app = express();

  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
      res.setHeader(name, value);
    }
    next();
  });
  app.use(express.json({ limit: '1mb' }));
  app.use(express.static(PUBLIC_DIR, { extensions: ['html'] }));

  if (options.rateLimit !== false) {
    app.use(
      '/chat',
      rateLimit({
        windowMs: options.rateLimit?.windowMs ?? 60_000,
        limit: options.rateLimit?.limit ?? 30,
        standardHeaders: 'draft-8',
        legacyHeaders: false,
        handler: (_req, res) => {
          res.status(429).json({
            ok: false,
            error: 'rate_limited',
            message: 'Too many turns. Try again shortly.',
          });
        },
      }),
    );
  }

  app.get('/health', (_req, res) => {
    const up = db.ping();
    res.status(up ? 200 : 503).json({ ok: up, db: up ? 'up' : 'down' });
  });

  app.use(
    createChatRouter({
      db,
      chunkDelayMs: options.chunkDelayMs ?? config.streamTokenDelayMs,
      planner: options.planner ?? null,
      searchProvider: options.searchProvider ?? null,
      synthesizer: options.synthesizer ?? null,
      ...(options.now ? { now: options.now } : {}),
    }),
  );

  return app;
}

export interface Models {
  planner: Planner | null;
  synthesizer: Synthesizer | null;
}

export function buildModels(): Models {
  if (!config.deepseekApiKey) return { planner: null, synthesizer: null };

  // One client, two prompts.
  const client = new DeepSeekClient({
    apiKey: config.deepseekApiKey,
    baseUrl: config.deepseekBaseUrl,
    model: config.deepseekModel,
    timeoutMs: config.llmTimeoutMs,
  });

  return {
    planner: createPlanner(client),
    synthesizer: createSynthesizer(client),
  };
}

export function startServer(): void {
  const db = createDb(config.dbPath);
  db.migrate();

  const { planner, synthesizer } = buildModels();
  const searchProvider = new TavilyProvider({ apiKey: config.tavilyApiKey });
  const app = createApp(db, { planner, synthesizer, searchProvider });

  const server = app.listen(config.port, () => {
    const mode = planner
      ? `planner + synthesizer (${config.deepseekModel})`
      : 'echo (no DEEPSEEK_API_KEY)';
    const search = config.tavilyApiKey ? 'tavily' : 'stub (no TAVILY_API_KEY)';
    console.log(`minimi-agent  http://localhost:${config.port}`);
    console.log(`db: ${path.resolve(config.dbPath)}`);
    console.log(`mode: ${mode}`);
    console.log(`search: ${search}`);
  });

  const shutdown = (signal: string) => {
    console.log(`\n${signal} received, shutting down.`);
    server.close(() => {
      db.close();
      process.exit(0);
    });
  };

  process.once('SIGINT', () => shutdown('SIGINT'));
  process.once('SIGTERM', () => shutdown('SIGTERM'));
}

const entry = process.argv[1];
const isMainModule =
  entry !== undefined && pathToFileURL(entry).href === import.meta.url;

if (isMainModule) {
  startServer();
}
