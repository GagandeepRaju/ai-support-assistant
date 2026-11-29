/**
 * PostgreSQL access. Everything lives in one schema (default `support`), so
 * the database can be shared with other applications.
 *
 * Rows that belong to a visitor carry a session id. Built-in help articles
 * have none and are visible to everyone.
 */
import pg from "pg";
import { config } from "./config.ts";
import { seedArticles } from "./seed.ts";

export type Status = "ai" | "needs_human" | "resolved";
export type Role = "visitor" | "assistant" | "agent";

export interface Article {
  id: string;
  title: string;
  body: string;
  builtIn: boolean;
  updatedAt: string;
}

export interface Source {
  id: string;
  title: string;
}

export interface Message {
  id: number;
  role: Role;
  content: string;
  sources: Source[];
  createdAt: string;
}

export interface Conversation {
  id: string;
  status: Status;
  handoffReason: string | null;
  createdAt: string;
  updatedAt: string;
  preview?: string;
  messages?: Message[];
}

// A schema name is an identifier, not a value, so it cannot be a query
// parameter. Refuse anything that is not a plain name before using it in SQL.
if (!/^[a-z_][a-z0-9_]*$/.test(config.dbSchema)) {
  throw new Error(`DB_SCHEMA must be a plain lowercase name, got "${config.dbSchema}"`);
}
const S = `"${config.dbSchema}"`;

// One pool and one setup run per server process, also across dev hot reloads.
const globals = globalThis as unknown as { supportDb?: Promise<pg.Pool> };

export function db(): Promise<pg.Pool> {
  // A failed setup (database not up yet) is retried on the next request.
  globals.supportDb ??= setUp().catch((error) => {
    globals.supportDb = undefined;
    throw error;
  });
  return globals.supportDb;
}

async function setUp(): Promise<pg.Pool> {
  const pool = new pg.Pool({ connectionString: config.databaseUrl, max: 5 });
  await pool.query(`CREATE SCHEMA IF NOT EXISTS ${S}`);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS ${S}.articles (
      id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      slug        text UNIQUE,            -- set for built-in articles only
      position    integer,                -- order of built-in articles
      session_id  text,                   -- NULL for built-in articles
      title       text NOT NULL,
      body        text NOT NULL,
      updated_at  timestamptz NOT NULL DEFAULT now(),
      search      tsvector GENERATED ALWAYS AS (
        setweight(to_tsvector('english', title), 'A') ||
        setweight(to_tsvector('english', body), 'B')
      ) STORED
    )`);
  // Columns added after the first release. CREATE TABLE IF NOT EXISTS leaves
  // an existing table as it is, so later additions are applied here.
  await pool.query(`ALTER TABLE ${S}.articles ADD COLUMN IF NOT EXISTS position integer`);
  await pool.query(
    `CREATE INDEX IF NOT EXISTS articles_search_idx ON ${S}.articles USING gin (search)`,
  );
  await pool.query(`
    CREATE TABLE IF NOT EXISTS ${S}.conversations (
      id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      session_id     text NOT NULL,
      status         text NOT NULL DEFAULT 'ai'
                     CHECK (status IN ('ai', 'needs_human', 'resolved')),
      handoff_reason text,
      created_at     timestamptz NOT NULL DEFAULT now(),
      updated_at     timestamptz NOT NULL DEFAULT now()
    )`);
  await pool.query(
    `CREATE INDEX IF NOT EXISTS conversations_session_idx ON ${S}.conversations (session_id)`,
  );
  await pool.query(`
    CREATE TABLE IF NOT EXISTS ${S}.messages (
      id              bigserial PRIMARY KEY,
      conversation_id uuid NOT NULL REFERENCES ${S}.conversations (id) ON DELETE CASCADE,
      role            text NOT NULL CHECK (role IN ('visitor', 'assistant', 'agent')),
      content         text NOT NULL,
      sources         jsonb NOT NULL DEFAULT '[]',
      created_at      timestamptz NOT NULL DEFAULT now()
    )`);
  await pool.query(
    `CREATE INDEX IF NOT EXISTS messages_conversation_idx ON ${S}.messages (conversation_id)`,
  );

  // Built-in articles follow the code: edits to seed.ts arrive on deploy.
  for (const [position, article] of seedArticles.entries()) {
    await pool.query(
      `INSERT INTO ${S}.articles (slug, position, title, body) VALUES ($1, $2, $3, $4)
       ON CONFLICT (slug) DO UPDATE
       SET position = EXCLUDED.position, title = EXCLUDED.title, body = EXCLUDED.body`,
      [article.slug, position, article.title, article.body],
    );
  }

  if (config.retentionHours > 0) {
    const purge = () => purgeExpired(pool).catch((error) => console.error("purge failed", error));
    void purge();
    setInterval(purge, 10 * 60 * 1000).unref();
  }
  return pool;
}

/** Delete visitor data older than the retention period. Returns rows removed. */
export async function purgeExpired(pool: pg.Pool, hours = config.retentionHours): Promise<number> {
  const cutoff = [hours * 3600];
  const conversations = await pool.query(
    `DELETE FROM ${S}.conversations WHERE updated_at < now() - make_interval(secs => $1)`,
    cutoff,
  );
  const articles = await pool.query(
    `DELETE FROM ${S}.articles
     WHERE session_id IS NOT NULL AND updated_at < now() - make_interval(secs => $1)`,
    cutoff,
  );
  return (conversations.rowCount ?? 0) + (articles.rowCount ?? 0);
}

// ---- Articles ---------------------------------------------------------------

const ARTICLE_COLUMNS = `id, title, body, session_id IS NULL AS "builtIn", updated_at AS "updatedAt"`;

/** Built-in articles plus the ones this visitor wrote. */
export async function listArticles(session: string): Promise<Article[]> {
  const pool = await db();
  const result = await pool.query(
    `SELECT ${ARTICLE_COLUMNS} FROM ${S}.articles
     WHERE session_id IS NULL OR session_id = $1
     ORDER BY session_id IS NULL, position, updated_at DESC`,
    [session],
  );
  return result.rows;
}

export async function countOwnArticles(session: string): Promise<number> {
  const pool = await db();
  const result = await pool.query(
    `SELECT count(*)::int AS n FROM ${S}.articles WHERE session_id = $1`,
    [session],
  );
  return result.rows[0].n;
}

export async function createArticle(session: string, title: string, body: string): Promise<Article> {
  const pool = await db();
  const result = await pool.query(
    `INSERT INTO ${S}.articles (session_id, title, body) VALUES ($1, $2, $3)
     RETURNING ${ARTICLE_COLUMNS}`,
    [session, title, body],
  );
  return result.rows[0];
}

/** Visitors can change only their own articles; built-in ones are read-only. */
export async function updateArticle(
  session: string,
  id: string,
  title: string,
  body: string,
): Promise<Article | null> {
  const pool = await db();
  const result = await pool.query(
    `UPDATE ${S}.articles SET title = $3, body = $4, updated_at = now()
     WHERE id = $2 AND session_id = $1 RETURNING ${ARTICLE_COLUMNS}`,
    [session, id, title, body],
  );
  return result.rows[0] ?? null;
}

export async function deleteArticle(session: string, id: string): Promise<boolean> {
  const pool = await db();
  const result = await pool.query(
    `DELETE FROM ${S}.articles WHERE id = $2 AND session_id = $1`,
    [session, id],
  );
  return (result.rowCount ?? 0) > 0;
}

/**
 * Full-text search over the articles this visitor can see.
 *
 * `plainto_tsquery` drops stop words and stems the rest but joins the terms
 * with AND, which finds nothing for a wordy question. Rewriting the operators
 * to OR and ranking by cover density finds the articles that match best.
 */
export async function searchArticles(
  session: string,
  question: string,
  limit: number,
): Promise<Article[]> {
  const pool = await db();
  const result = await pool.query(
    `WITH q AS (
       SELECT replace(plainto_tsquery('english', $2)::text, '&', '|') AS text
     )
     SELECT ${ARTICLE_COLUMNS}
     FROM ${S}.articles, q
     WHERE q.text <> ''
       AND (session_id IS NULL OR session_id = $1)
       AND search @@ q.text::tsquery
     ORDER BY ts_rank_cd(search, q.text::tsquery) DESC, updated_at DESC
     LIMIT $3`,
    [session, question, limit],
  );
  return result.rows;
}

// ---- Conversations ----------------------------------------------------------

const CONVERSATION_COLUMNS = `id, status, handoff_reason AS "handoffReason",
  created_at AS "createdAt", updated_at AS "updatedAt"`;
const MESSAGE_COLUMNS = `id::int, role, content, sources, created_at AS "createdAt"`;

export async function createConversation(session: string): Promise<Conversation> {
  const pool = await db();
  const result = await pool.query(
    `INSERT INTO ${S}.conversations (session_id) VALUES ($1) RETURNING ${CONVERSATION_COLUMNS}`,
    [session],
  );
  return result.rows[0];
}

/** `scope` is a visitor's session id, or null for an agent who sees everything. */
export async function getConversation(
  scope: string | null,
  id: string,
): Promise<Conversation | null> {
  const pool = await db();
  const found = await pool.query(
    `SELECT ${CONVERSATION_COLUMNS} FROM ${S}.conversations
     WHERE id = $2 AND ($1::text IS NULL OR session_id = $1)`,
    [scope, id],
  );
  if (!found.rows[0]) return null;
  const messages = await pool.query(
    `SELECT ${MESSAGE_COLUMNS} FROM ${S}.messages WHERE conversation_id = $1 ORDER BY id`,
    [id],
  );
  return { ...found.rows[0], messages: messages.rows };
}

/** Conversations that need a person first, then the most recent. */
export async function listConversations(scope: string | null): Promise<Conversation[]> {
  const pool = await db();
  const result = await pool.query(
    `SELECT ${CONVERSATION_COLUMNS},
       (SELECT content FROM ${S}.messages m
        WHERE m.conversation_id = c.id AND m.role = 'visitor'
        ORDER BY m.id LIMIT 1) AS preview
     FROM ${S}.conversations c
     WHERE ($1::text IS NULL OR session_id = $1)
       AND EXISTS (SELECT 1 FROM ${S}.messages m WHERE m.conversation_id = c.id)
     ORDER BY (status = 'needs_human') DESC, updated_at DESC
     LIMIT 200`,
    [scope],
  );
  return result.rows;
}

export async function addMessage(
  conversationId: string,
  role: Role,
  content: string,
  sources: Source[] = [],
): Promise<Message> {
  const pool = await db();
  const result = await pool.query(
    `INSERT INTO ${S}.messages (conversation_id, role, content, sources)
     VALUES ($1, $2, $3, $4) RETURNING ${MESSAGE_COLUMNS}`,
    [conversationId, role, content, JSON.stringify(sources)],
  );
  await pool.query(`UPDATE ${S}.conversations SET updated_at = now() WHERE id = $1`, [
    conversationId,
  ]);
  return result.rows[0];
}

export async function setStatus(
  scope: string | null,
  id: string,
  status: Status,
  handoffReason?: string,
): Promise<boolean> {
  const pool = await db();
  const result = await pool.query(
    `UPDATE ${S}.conversations
     SET status = $3, handoff_reason = COALESCE($4, handoff_reason), updated_at = now()
     WHERE id = $2 AND ($1::text IS NULL OR session_id = $1)`,
    [scope, id, status, handoffReason ?? null],
  );
  return (result.rowCount ?? 0) > 0;
}
