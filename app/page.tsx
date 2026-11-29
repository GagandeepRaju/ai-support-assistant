"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ChatWidget } from "@/components/ChatWidget";
import { api, type Article } from "@/lib/client";

/** The customer-facing side: a help center with the chat widget. */
export default function HelpCenter() {
  const [articles, setArticles] = useState<Article[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<Article[]>("/api/articles")
      .then(setArticles)
      .catch((cause: Error) => setError(cause.message));
  }, []);

  // A source link in the chat ("#a-<id>") opens that article.
  useEffect(() => {
    function fromHash() {
      const id = window.location.hash.replace(/^#a-/, "");
      if (!id || id === window.location.hash) return;
      setOpenId(id);
      document.getElementById(`a-${id}`)?.scrollIntoView({ block: "start" });
    }
    fromHash();
    window.addEventListener("hashchange", fromHash);
    return () => window.removeEventListener("hashchange", fromHash);
  }, [articles]);

  return (
    <>
      <header className="site-head">
        <p className="brand">
          Larkspur Robotics <span>Help Center</span>
        </p>
        <Link href="/dashboard">Agent dashboard</Link>
      </header>

      <main className="help">
        <h1>Help with your Glide robot vacuum</h1>
        <p className="lead">
          Ask the assistant in the chat, or browse the articles it answers from. When it can't
          help, it hands the conversation to a person.
        </p>
        <p className="demo-note">
          This is a public portfolio demo for a fictional company. Ask a question here as a
          customer, then open the <Link href="/dashboard">agent dashboard</Link> in any browser
          or on any device to answer as a guest agent. Chats can be read by other visitors in
          that dashboard, so don't share personal information. Everything is deleted after 24
          hours.
        </p>

        <h2>Help articles</h2>
        {error && (
          <p className="page-error" role="alert">
            {error}
          </p>
        )}
        <ul className="articles">
          {articles.map((article) => (
            <li key={article.id}>
              <details
                id={`a-${article.id}`}
                open={openId === article.id}
                onToggle={(event) => {
                  if (event.currentTarget.open) setOpenId(article.id);
                  else if (openId === article.id) setOpenId(null);
                }}
              >
                <summary>
                  {article.title}
                  {!article.builtIn && <span className="tag">Added by you</span>}
                </summary>
                {article.body.split(/\n\s*\n/).map((paragraph, i) => (
                  <p key={i}>{paragraph}</p>
                ))}
              </details>
            </li>
          ))}
        </ul>
      </main>

      <ChatWidget />
    </>
  );
}
