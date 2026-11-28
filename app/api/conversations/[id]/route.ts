import { getConversation } from "@/lib/db";
import { HttpError, handle, sessionOf, uuidOf } from "@/lib/http";

export const dynamic = "force-dynamic";

/** One conversation with its messages. The widget polls this for agent replies. */
export function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const conversation = await getConversation(sessionOf(request), uuidOf((await params).id));
    if (!conversation) throw new HttpError(404, "Not found.");
    return Response.json(conversation);
  });
}
