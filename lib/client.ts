/** Browser-side API client shared by the chat widget and the dashboard. */

export const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

export type Status = "ai" | "needs_human" | "resolved";

export interface Source {
  id: string;
  title: string;
}

export interface Message {
  id?: number;
  role: "visitor" | "assistant" | "agent";
  content: string;
  sources: Source[];
  createdAt?: string;
}

export interface Conversation {
  id: string;
  status: Status;
  handoffReason: string | null;
  updatedAt: string;
  preview?: string;
  messages?: Message[];
}

export interface Article {
  id: string;
  title: string;
  body: string;
  builtIn: boolean;
}

export type ChatEvent =
  | { type: "conversation"; id: string }
  | { type: "text"; text: string }
  | { type: "sources"; sources: Source[] }
  | { type: "error"; message: string }
  | { type: "done"; status: Status };

function stored(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function store(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Storage is unavailable: the value lasts for this page view only.
  }
}

let session: string | undefined;

/** A random id that gives each browser its own customer identity. */
export function sessionId(): string {
  session ??= stored("support-session") ?? crypto.randomUUID();
  store("support-session", session);
  return session;
}

/** The conversation the widget is in, shared between pages. */
export const currentConversation = {
  get: () => stored("support-conversation"),
  set: (id: string | null) => store("support-conversation", id),
};

async function request(path: string, init: RequestInit = {}): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(BASE + path, {
      ...init,
      headers: {
        "X-Session-Id": sessionId(),
        ...(init.body ? { "Content-Type": "application/json" } : {}),
        ...init.headers,
      },
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new Error("Can't reach the server. Check your connection and try again.");
  }
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    const error = new Error(body?.error ?? `The server returned an error (${response.status}).`);
    (error as Error & { status?: number }).status = response.status;
    throw error;
  }
  return response;
}

export async function api<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  const response = await request(path, {
    method,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return response.status === 204 ? (undefined as T) : response.json();
}

/** Send a visitor message and yield the events of the streamed reply. */
export async function* chatStream(
  message: string,
  conversationId: string | null,
): AsyncGenerator<ChatEvent> {
  const response = await request("/api/chat", {
    method: "POST",
    body: JSON.stringify({ message, ...(conversationId ? { conversationId } : {}) }),
  });
  const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += value;
    const events = buffer.split("\n\n");
    buffer = events.pop() ?? "";
    for (const event of events) {
      if (event.startsWith("data: ")) yield JSON.parse(event.slice(6)) as ChatEvent;
    }
  }
}
