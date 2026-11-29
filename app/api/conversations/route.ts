import { listConversations } from "@/lib/db";
import { handle, scopeOf } from "@/lib/http";

export const dynamic = "force-dynamic";

/** Conversations for the dashboard: all of them for a signed-in agent. */
export function GET(request: Request) {
  return handle(async () => Response.json(await listConversations(scopeOf(request))));
}
