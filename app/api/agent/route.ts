import { agentCookie, sameSecret } from "@/lib/auth";
import { config } from "@/lib/config";
import { HttpError, handle, isAgent, loginLimiter } from "@/lib/http";

export const dynamic = "force-dynamic";

const secure = process.env.NODE_ENV === "production";

/**
 * `available` is false in the public demo, where no password is set and
 * everyone is a guest agent; `signedIn` is then true for everyone.
 */
export function GET(request: Request) {
  return handle(async () =>
    Response.json({ available: Boolean(config.agentPassword), signedIn: isAgent(request) }),
  );
}

/** Sign in with the team password. */
export function POST(request: Request) {
  return handle(async () => {
    if (!config.agentPassword) throw new HttpError(404, "Team sign-in is not set up on this server.");
    const client = request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
    if (!loginLimiter.allow(client)) {
      throw new HttpError(429, "Too many sign-in attempts. Try again in an hour.");
    }
    const body = (await request.json().catch(() => null)) as { password?: unknown } | null;
    if (typeof body?.password !== "string" || !sameSecret(body.password, config.agentPassword)) {
      throw new HttpError(401, "That password is not correct.");
    }
    return Response.json(
      { signedIn: true },
      { headers: { "Set-Cookie": agentCookie(config.agentPassword, config.basePath, secure) } },
    );
  });
}

/** Sign out. */
export function DELETE() {
  return handle(async () =>
    Response.json(
      { signedIn: false },
      { headers: { "Set-Cookie": agentCookie(null, config.basePath, secure) } },
    ),
  );
}
