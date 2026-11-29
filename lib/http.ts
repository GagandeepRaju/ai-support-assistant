/** Small helpers shared by the API routes. */
import { isAgentCookie } from "./auth.ts";
import { config } from "./config.ts";

const SESSION_ID = /^[A-Za-z0-9_-]{8,64}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export class HttpError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/** The visitor's sandbox id. Every row a visitor creates is scoped by it. */
export function sessionOf(request: Request): string {
  const session = request.headers.get("x-session-id") ?? "";
  if (!SESSION_ID.test(session)) throw new HttpError(400, "Missing or invalid X-Session-Id header.");
  return session;
}

/**
 * True when the request may act as an agent. With no team password set, the
 * app is a public demo and every visitor is a guest agent.
 */
export function isAgent(request: Request): boolean {
  if (!config.agentPassword) return true;
  return isAgentCookie(request.headers.get("cookie"), config.agentPassword);
}

/**
 * Whose conversations a dashboard request may see: every customer's for an
 * agent (null), otherwise only the ones started in the visitor's own browser.
 */
export function scopeOf(request: Request): string | null {
  return isAgent(request) ? null : sessionOf(request);
}

export function uuidOf(value: string): string {
  if (!UUID.test(value)) throw new HttpError(404, "Not found.");
  return value;
}

/** A trimmed string field of at most `max` characters, or a 400. */
export function textField(body: unknown, name: string, max: number): string {
  const value = (body as Record<string, unknown> | null)?.[name];
  if (typeof value !== "string" || !value.trim()) {
    throw new HttpError(400, `"${name}" is required.`);
  }
  if (value.length > max) throw new HttpError(400, `"${name}" can be up to ${max} characters.`);
  return value.trim();
}

/** Run a route handler, turning HttpError into a JSON error response. */
export async function handle(run: () => Promise<Response>): Promise<Response> {
  try {
    return await run();
  } catch (error) {
    if (error instanceof HttpError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    console.error(error);
    return Response.json({ error: "Something went wrong on the server." }, { status: 500 });
  }
}

/** In-memory sliding window per session. Enough for a single-instance demo. */
export class RateLimiter {
  private events = new Map<string, number[]>();
  private limit: number;
  private windowMs: number;

  constructor(limit: number, windowMs = 60 * 60 * 1000) {
    this.limit = limit;
    this.windowMs = windowMs;
  }

  allow(key: string, now = Date.now()): boolean {
    const recent = (this.events.get(key) ?? []).filter((time) => now - time < this.windowMs);
    if (recent.length >= this.limit) {
      this.events.set(key, recent);
      return false;
    }
    recent.push(now);
    this.events.set(key, recent);
    return true;
  }
}

const globals = globalThis as unknown as { supportLimiter?: RateLimiter };
export const messageLimiter = (globals.supportLimiter ??= new RateLimiter(config.messagesPerHour));
// Slows down password guessing on the team sign-in.
export const loginLimiter = ((
  globalThis as unknown as { supportLoginLimiter?: RateLimiter }
).supportLoginLimiter ??= new RateLimiter(10));
