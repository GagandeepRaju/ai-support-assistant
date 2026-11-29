/** Settings, read from environment variables. */

function number(name: string, fallback: number): number {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && process.env[name] !== undefined ? value : fallback;
}

export const config = {
  anthropicApiKey: process.env.ANTHROPIC_API_KEY ?? "",
  anthropicModel: process.env.ANTHROPIC_MODEL ?? "claude-haiku-5-5",
  // Only set in tests, to point the SDK at a local stand-in for the API.
  anthropicBaseUrl: process.env.ANTHROPIC_BASE_URL || undefined,
  // An upper bound, not a target. It has to leave room for the model's
  // reasoning as well as the reply: 600 cut live answers off mid-sentence.
  maxAnswerTokens: number("MAX_ANSWER_TOKENS", 2000),

  // Team password for the agent dashboard. Empty turns team sign-in off.
  agentPassword: process.env.AGENT_PASSWORD ?? "",
  basePath: process.env.BASE_PATH ?? "",

  databaseUrl:
    process.env.DATABASE_URL ?? "postgresql://postgres:postgres@localhost:5432/portfolio",
  // The app keeps its tables in its own schema, so the database can be shared.
  dbSchema: process.env.DB_SCHEMA ?? "support",

  // Conversations and visitor-written articles are deleted after this long.
  retentionHours: number("RETENTION_HOURS", 24),

  // Limits that keep a public demo cheap and safe.
  messagesPerHour: number("MESSAGES_PER_HOUR", 30),
  maxMessageChars: 1000,
  maxOwnArticles: 20,
  maxArticleChars: 5000,
  articlesPerAnswer: 4,
};
