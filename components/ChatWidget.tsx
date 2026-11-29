"use client";

import { useEffect, useRef, useState } from "react";
import {
  BASE,
  api,
  chatStream,
  currentConversation,
  type Conversation,
  type Message,
  type Status,
} from "@/lib/client";

const SUGGESTIONS = [
  "How do I connect to Wi-Fi?",
  "What does error E2 mean?",
  "Can I return my Glide?",
  "I'd like to talk to a person",
];

const SPEAKER = { visitor: "You", assistant: "Assistant", agent: "Support team" };

export function ChatWidget() {
  const [open, setOpen] = useState(false);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [status, setStatus] = useState<Status>("ai");
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const busyRef = useRef(false);
  busyRef.current = busy;

  // Open by default where there is room, and pick up an earlier conversation.
  useEffect(() => {
    setOpen(window.matchMedia("(min-width: 900px)").matches);
    setConversationId(currentConversation.get());
  }, []);

  // Keep in step with the server, so replies from the support team show up.
  useEffect(() => {
    if (!conversationId) return;
    let stopped = false;
    async function refresh() {
      if (busyRef.current) return;
      try {
        const conversation = await api<Conversation>(`/api/conversations/${conversationId}`);
        if (stopped || busyRef.current) return;
        setMessages(conversation.messages ?? []);
        setStatus(conversation.status);
      } catch (cause) {
        // The conversation is gone (deleted after 24 hours): start fresh.
        if ((cause as { status?: number }).status === 404 && !stopped) reset();
      }
    }
    void refresh();
    const timer = setInterval(refresh, 4000);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [conversationId]);

  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [messages, open]);

  function reset() {
    currentConversation.set(null);
    setConversationId(null);
    setMessages([]);
    setStatus("ai");
    setError(null);
  }

  async function send(text: string) {
    const message = text.trim();
    if (!message || busy) return;
    setBusy(true);
    setError(null);
    setDraft("");
    setMessages((current) => [
      ...current,
      { role: "visitor", content: message, sources: [] },
      { role: "assistant", content: "", sources: [] },
    ]);
    const updateReply = (change: (reply: Message) => Message) =>
      setMessages((current) => [...current.slice(0, -1), change(current[current.length - 1])]);
    try {
      for await (const event of chatStream(message, conversationId)) {
        if (event.type === "conversation") {
          currentConversation.set(event.id);
          setConversationId(event.id);
        } else if (event.type === "text") {
          updateReply((reply) => ({ ...reply, content: reply.content + event.text }));
        } else if (event.type === "sources") {
          updateReply((reply) => ({ ...reply, sources: event.sources }));
        } else if (event.type === "error") {
          setError(event.message);
        } else if (event.type === "done") {
          setStatus(event.status);
        }
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Something went wrong. Try again.");
    }
    // Drop the placeholder if no reply arrived.
    setMessages((current) =>
      current[current.length - 1]?.content ? current : current.slice(0, -1),
    );
    setBusy(false);
  }

  if (!open) {
    return (
      <button type="button" className="chat-launcher" onClick={() => setOpen(true)}>
        Chat with support
      </button>
    );
  }

  return (
    <section className="chat" aria-label="Chat with support">
      <header className="chat-head">
        <div>
          <h2>Larkspur support</h2>
          <p>
            {status === "needs_human"
              ? "With the support team"
              : "Answers from our help articles"}
          </p>
        </div>
        <div className="chat-head-actions">
          {messages.length > 0 && (
            <button type="button" onClick={reset} disabled={busy}>
              New chat
            </button>
          )}
          <button type="button" onClick={() => setOpen(false)} aria-label="Close chat">
            Close
          </button>
        </div>
      </header>

      <div className="chat-thread" aria-live="polite">
        {messages.length === 0 && (
          <div className="chat-empty">
            <p>Ask about setup, error codes, shipping or returns.</p>
            <ul>
              {SUGGESTIONS.map((suggestion) => (
                <li key={suggestion}>
                  <button type="button" onClick={() => void send(suggestion)}>
                    {suggestion}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
        {messages.map((message, index) => (
          <article key={message.id ?? `new-${index}`} className={`bubble bubble-${message.role}`}>
            <p className="bubble-who">{SPEAKER[message.role]}</p>
            <p className="bubble-text">
              {message.content.replace(/[ \t]{2,}/g, " ").trimEnd() || (
                <span className="typing">Writing a reply…</span>
              )}
            </p>
            {message.sources.length > 0 && (
              <p className="bubble-sources">
                From:{" "}
                {message.sources.map((source, i) => (
                  <span key={source.id}>
                    {i > 0 && ", "}
                    <a href={`${BASE}/#a-${source.id}`}>{source.title}</a>
                  </span>
                ))}
              </p>
            )}
          </article>
        ))}
        {status === "needs_human" && !busy && (
          <p className="chat-handoff">
            This conversation is with the support team. In this demo, you play the team: open
            the <a href={`${BASE}/dashboard`}>agent dashboard</a> to reply.
          </p>
        )}
        {error && (
          <p className="chat-error" role="alert">
            {error}
          </p>
        )}
        <div ref={end} />
      </div>

      <form
        className="chat-form"
        onSubmit={(event) => {
          event.preventDefault();
          void send(draft);
        }}
      >
        <label className="visually-hidden" htmlFor="chat-input">
          Your message
        </label>
        <input
          id="chat-input"
          value={draft}
          maxLength={1000}
          placeholder={status === "needs_human" ? "Add a message for the team" : "Type your question"}
          onChange={(event) => setDraft(event.target.value)}
        />
        <button type="submit" disabled={busy || !draft.trim()}>
          Send
        </button>
      </form>
    </section>
  );
}
