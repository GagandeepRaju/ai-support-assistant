import { listConversations } from "@/lib/db";
import { handle, sessionOf } from "@/lib/http";

export const dynamic = "force-dynamic";

/** The visitor's conversations, for the agent dashboard. */
export function GET(request: Request) {
  return handle(async () => Response.json(await listConversations(sessionOf(request))));
}
