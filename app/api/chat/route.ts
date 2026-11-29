import Anthropic from "@anthropic-ai/sdk";
import {
  SYSTEM_PROMPT,
  buildHistory,
  buildSearchResults,
  foldAnswer,
  handoffTool,
  type Passage,
  type StreamEvent,
} from "@/lib/answer";
import { config } from "@/lib/config";
import {
  addMessage,
  createConversation,
  getConversation,
  searchArticles,
  setStatus,
  type Source,
  type Status,
} from "@/lib/db";
import { HttpError, handle, messageLimiter, sessionOf, textField, uuidOf } from "@/lib/http";

export const dynamic = "force-dynamic";

const HANDOFF_MESSAGE =
  "I've passed this conversation to our support team. A team member will reply here.";
const WAITING_MESSAGE = "Thanks. Your message has been added for the support team.";

/**
 * Add a visitor message and stream the reply as server-sent events:
 *   conversation {id}  -> text {text}* -> sources {sources} -> done {status}
 * A conversation that has been handed to a person gets no AI reply.
 */
export function POST(request: Request) {
  return handle(async () => {
    const session = sessionOf(request);
    const body = await request.json().catch(() => null);
    const text = textField(body, "message", config.maxMessageChars);
    if (!messageLimiter.allow(session)) {
      throw new HttpError(429, "You have reached the hourly message limit for this demo.");
    }

    const requestedId = (body as { conversationId?: unknown }).conversationId;
    const existing =
      typeof requestedId === "string"
        ? await getConversation(session, uuidOf(requestedId))
        : null;
    if (typeof requestedId === "string" && !existing) throw new HttpError(404, "Not found.");
    const conversation = existing ?? (await createConversation(session));
    const history = (existing?.messages ?? []).map((m) => ({ role: m.role, content: m.content }));
    await addMessage(conversation.id, "visitor", text);

    const encoder = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        const send = (event: object) =>
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
        send({ type: "conversation", id: conversation.id });
        let status: Status = conversation.status;
        try {
          if (status === "resolved") {
            // A new message reopens a closed conversation for the assistant.
            status = "ai";
            await setStatus(session, conversation.id, status);
          }
          if (status === "needs_human") {
            send({ type: "text", text: WAITING_MESSAGE });
          } else {
            status = await answer(session, conversation.id, text, history, send);
          }
        } catch (error) {
          console.error(error);
          send({ type: "error", message: errorMessage(error) });
        }
        send({ type: "done", status });
        controller.close();
      },
    });
    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        "X-Accel-Buffering": "no",
      },
    });
  });
}

async function answer(
  session: string,
  conversationId: string,
  question: string,
  history: Parameters<typeof buildHistory>[0],
  send: (event: object) => void,
): Promise<Status> {
  if (!config.anthropicApiKey) {
    throw new HttpError(503, "The server has no ANTHROPIC_API_KEY configured, so chat is off.");
  }
  const articles = await searchArticles(session, question, config.articlesPerAnswer);
  const passages: Passage[] = articles.map((article) => ({
    id: article.id,
    title: article.title,
    paragraphs: article.body.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean),
  }));

  const client = new Anthropic({
    apiKey: config.anthropicApiKey,
    baseURL: config.anthropicBaseUrl,
  });
  const stream = client.messages.stream({
    model: config.anthropicModel,
    max_tokens: config.maxAnswerTokens,
    system: SYSTEM_PROMPT,
    tools: [handoffTool],
    messages: [
      ...buildHistory(history),
      {
        role: "user",
        content: [...buildSearchResults(passages), { type: "text", text: question }],
      },
    ],
  });

  let reply = "";
  let handoffReason: string | null = null;
  let sources: Source[] = [];
  for await (const event of foldAnswer(stream as AsyncIterable<StreamEvent>, passages)) {
    if (event.type === "text") {
      reply += event.text;
      send(event);
    } else if (event.type === "handoff") {
      handoffReason = event.reason;
    } else {
      sources = event.passages.map((i) => ({ id: passages[i].id, title: passages[i].title }));
    }
  }

  if (handoffReason) {
    const separator = reply.trim() ? "\n\n" : "";
    send({ type: "text", text: separator + HANDOFF_MESSAGE });
    reply = reply.trim() + separator + HANDOFF_MESSAGE;
  }
  if (!reply.trim()) {
    // Claude returned no text, for example when it ran out of tokens.
    reply = "Sorry, I couldn't write a reply to that. Please try asking again.";
    send({ type: "text", text: reply });
  }
  reply = reply.trim();
  if (sources.length) send({ type: "sources", sources });
  await addMessage(conversationId, "assistant", reply, sources);
  if (handoffReason) {
    await setStatus(session, conversationId, "needs_human", handoffReason);
    return "needs_human";
  }
  return "ai";
}

function errorMessage(error: unknown): string {
  if (error instanceof HttpError) return error.message;
  if (error instanceof Anthropic.APIError) {
    if (error.status === 401) return "The server's Anthropic API key was rejected.";
    if (error.status === 429) return "The AI service is rate limited right now. Try again shortly.";
    if (error.status === 529) return "The AI service is overloaded right now. Try again shortly.";
    return "The AI service returned an error.";
  }
  return "Something went wrong while writing the reply.";
}
