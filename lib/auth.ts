/**
 * Team sign-in for the agent dashboard.
 *
 * Without it, the dashboard is a demo: each visitor sees only the
 * conversations from their own browser. With AGENT_PASSWORD set on the
 * server, an agent who signs in sees every customer's conversations, which
 * is how the customer and the agent can be on different browsers.
 *
 * The session cookie holds an HMAC derived from the password, so it cannot be
 * forged without the password and stops working when the password changes.
 */
import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export const AGENT_COOKIE = "support_agent";
const COOKIE_MAX_AGE = 12 * 60 * 60; // seconds

const sha256 = (text: string) => createHash("sha256").update(text).digest();

/** Compare two strings without leaking where they differ through timing. */
export function sameSecret(a: string, b: string): boolean {
  return timingSafeEqual(sha256(a), sha256(b));
}

export function agentToken(password: string): string {
  return createHmac("sha256", password).update("support-agent-session-v1").digest("hex");
}

export function isAgentCookie(cookieHeader: string | null, password: string): boolean {
  if (!password || !cookieHeader) return false;
  for (const part of cookieHeader.split(";")) {
    const [name, ...value] = part.trim().split("=");
    if (name === AGENT_COOKIE) return sameSecret(value.join("="), agentToken(password));
  }
  return false;
}

/** The Set-Cookie value that signs an agent in, or out when `password` is null. */
export function agentCookie(password: string | null, basePath: string, secure: boolean): string {
  const attributes = [
    `${AGENT_COOKIE}=${password ? agentToken(password) : ""}`,
    `Path=${basePath || "/"}`,
    `Max-Age=${password ? COOKIE_MAX_AGE : 0}`,
    "HttpOnly",
    "SameSite=Lax",
  ];
  if (secure) attributes.push("Secure");
  return attributes.join("; ");
}
