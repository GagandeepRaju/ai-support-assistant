"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { api, type Article, type Conversation, type Status } from "@/lib/client";

const STATUS_LABEL: Record<Status, string> = {
  ai: "Assistant",
  needs_human: "Needs a person",
  resolved: "Resolved",
};
const SPEAKER = { visitor: "Customer", assistant: "Assistant", agent: "You (support team)" };

const message = (cause: unknown) =>
  cause instanceof Error ? cause.message : "Something went wrong. Try again.";

/** The support team's side: read conversations, reply, and manage articles. */
export default function Dashboard() {
  const [tab, setTab] = useState<"conversations" | "articles">("conversations");

  return (
    <>
      <header className="site-head">
        <p className="brand">
          Larkspur Robotics <span>Agent dashboard</span>
        </p>
        <Link href="/">Help center</Link>
      </header>
      <main className="dash">
        <div className="tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "conversations"}
            onClick={() => setTab("conversations")}
          >
            Conversations
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "articles"}
            onClick={() => setTab("articles")}
          >
            Help articles
          </button>
        </div>
        {tab === "conversations" ? <Conversations /> : <Articles />}
      </main>
    </>
  );
}

function Conversations() {
  const [list, setList] = useState<Conversation[] | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selected, setSelected] = useState<Conversation | null>(null);
  const [reply, setReply] = useState("");
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const conversations = await api<Conversation[]>("/api/conversations");
      setList(conversations);
      const id = selectedId ?? conversations[0]?.id ?? null;
      if (id && !selectedId) setSelectedId(id);
      if (id) setSelected(await api<Conversation>(`/api/conversations/${id}`));
    } catch (cause) {
      setError(message(cause));
    }
  }, [selectedId]);

  // Poll, so new customer messages appear without a reload.
  useEffect(() => {
    void refresh();
    const timer = setInterval(refresh, 4000);
    return () => clearInterval(timer);
  }, [refresh]);

  async function act(run: () => Promise<unknown>) {
    setError(null);
    try {
      await run();
      await refresh();
    } catch (cause) {
      setError(message(cause));
    }
  }

  function sendReply(event: FormEvent) {
    event.preventDefault();
    const content = reply.trim();
    if (!content || !selected) return;
    setReply("");
    void act(() => api(`/api/conversations/${selected.id}/reply`, "POST", { content }));
  }

  const setStatus = (status: Status) =>
    selected && act(() => api(`/api/conversations/${selected.id}/status`, "POST", { status }));

  if (list === null) return error ? <p className="page-error">{error}</p> : null;
  if (list.length === 0) {
    return (
      <div className="empty">
        <h1>No conversations yet</h1>
        <p>
          Open the <Link href="/">help center</Link> and ask the assistant something. Try "I'd
          like to talk to a person" to see a hand-off arrive here.
        </p>
      </div>
    );
  }

  return (
    <div className="inbox">
      <ul className="inbox-list" aria-label="Conversations">
        {list.map((conversation) => (
          <li key={conversation.id}>
            <button
              type="button"
              aria-current={conversation.id === selectedId}
              onClick={() => {
                setSelectedId(conversation.id);
                setSelected(null);
              }}
            >
              <span className={`status status-${conversation.status}`}>
                {STATUS_LABEL[conversation.status]}
              </span>
              <span className="inbox-preview">{conversation.preview}</span>
            </button>
          </li>
        ))}
      </ul>

      {selected && (
        <section className="transcript" aria-label="Conversation">
          <div className="transcript-head">
            <span className={`status status-${selected.status}`}>
              {STATUS_LABEL[selected.status]}
            </span>
            <div className="transcript-actions">
              {selected.status !== "ai" && (
                <button type="button" onClick={() => setStatus("ai")}>
                  Return to assistant
                </button>
              )}
              {selected.status !== "needs_human" && (
                <button type="button" onClick={() => setStatus("needs_human")}>
                  Take over
                </button>
              )}
              {selected.status !== "resolved" && (
                <button type="button" onClick={() => setStatus("resolved")}>
                  Mark resolved
                </button>
              )}
            </div>
          </div>
          {selected.handoffReason && selected.status === "needs_human" && (
            <p className="handoff-reason">
              <strong>Why the assistant handed off:</strong> {selected.handoffReason}
            </p>
          )}
          <ol className="transcript-messages">
            {selected.messages?.map((m) => (
              <li key={m.id} className={`line line-${m.role}`}>
                <p className="line-who">{SPEAKER[m.role]}</p>
                <p className="line-text">{m.content}</p>
                {m.sources.length > 0 && (
                  <p className="line-sources">
                    Cited: {m.sources.map((source) => source.title).join(", ")}
                  </p>
                )}
              </li>
            ))}
          </ol>
          {error && (
            <p className="page-error" role="alert">
              {error}
            </p>
          )}
          <form className="reply" onSubmit={sendReply}>
            <label htmlFor="reply">Reply as the support team</label>
            <textarea
              id="reply"
              rows={3}
              maxLength={1000}
              value={reply}
              onChange={(event) => setReply(event.target.value)}
            />
            <button type="submit" disabled={!reply.trim()}>
              Send reply
            </button>
          </form>
        </section>
      )}
    </div>
  );
}

function Articles() {
  const [articles, setArticles] = useState<Article[]>([]);
  const [editing, setEditing] = useState<Article | null>(null);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    () =>
      api<Article[]>("/api/articles")
        .then(setArticles)
        .catch((cause) => setError(message(cause))),
    [],
  );
  useEffect(() => void load(), [load]);

  function edit(article: Article | null) {
    setEditing(article);
    setTitle(article?.title ?? "");
    setBody(article?.body ?? "");
    setError(null);
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    try {
      if (editing) await api(`/api/articles/${editing.id}`, "PUT", { title, body });
      else await api("/api/articles", "POST", { title, body });
      edit(null);
      await load();
    } catch (cause) {
      setError(message(cause));
    }
  }

  async function remove(article: Article) {
    try {
      await api(`/api/articles/${article.id}`, "DELETE");
      if (editing?.id === article.id) edit(null);
      await load();
    } catch (cause) {
      setError(message(cause));
    }
  }

  return (
    <div className="articles-admin">
      <form className="article-form" onSubmit={save}>
        <h1>{editing ? "Edit article" : "Add a help article"}</h1>
        <p>
          The assistant can answer from a new article straight away. Separate paragraphs with a
          blank line.
        </p>
        <label htmlFor="article-title">Title</label>
        <input
          id="article-title"
          value={title}
          maxLength={120}
          required
          onChange={(event) => setTitle(event.target.value)}
        />
        <label htmlFor="article-body">Text</label>
        <textarea
          id="article-body"
          rows={8}
          value={body}
          maxLength={5000}
          required
          onChange={(event) => setBody(event.target.value)}
        />
        {error && (
          <p className="page-error" role="alert">
            {error}
          </p>
        )}
        <div className="form-actions">
          <button type="submit">{editing ? "Save changes" : "Add article"}</button>
          {editing && (
            <button type="button" className="quiet" onClick={() => edit(null)}>
              Cancel
            </button>
          )}
        </div>
      </form>

      <ul className="article-list">
        {articles.map((article) => (
          <li key={article.id}>
            <span>{article.title}</span>
            {article.builtIn ? (
              <span className="tag">Built in</span>
            ) : (
              <span className="row-actions">
                <button type="button" className="quiet" onClick={() => edit(article)}>
                  Edit
                </button>
                <button type="button" className="quiet" onClick={() => void remove(article)}>
                  Delete
                </button>
              </span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
