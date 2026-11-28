import { config } from "@/lib/config";
import { addMessage, getConversation } from "@/lib/db";
import { HttpError, handle, sessionOf, textField, uuidOf } from "@/lib/http";

/** A reply written by a human agent in the dashboard. */
export function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const session = sessionOf(request);
    const id = uuidOf((await params).id);
    const content = textField(await request.json().catch(() => null), "content", config.maxMessageChars);
    if (!(await getConversation(session, id))) throw new HttpError(404, "Not found.");
    return Response.json(await addMessage(id, "agent", content), { status: 201 });
  });
}
