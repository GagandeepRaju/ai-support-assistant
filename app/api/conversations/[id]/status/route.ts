import { setStatus, type Status } from "@/lib/db";
import { HttpError, handle, sessionOf, uuidOf } from "@/lib/http";

const STATUSES: Status[] = ["ai", "needs_human", "resolved"];

/** Change who owns a conversation: the assistant, a person, or nobody (resolved). */
export function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const session = sessionOf(request);
    const id = uuidOf((await params).id);
    const body = (await request.json().catch(() => null)) as { status?: Status } | null;
    if (!body?.status || !STATUSES.includes(body.status)) {
      throw new HttpError(400, `"status" must be one of: ${STATUSES.join(", ")}.`);
    }
    if (!(await setStatus(session, id, body.status))) throw new HttpError(404, "Not found.");
    return Response.json({ status: body.status });
  });
}
