# AI support assistant with human hand-off

A customer support chat that answers from a company's help articles, shows
which article each answer came from, and hands the conversation to a person
when it can't help. Includes the agent dashboard where the support team reads
conversations, replies, and manages the articles. Built with Next.js,
PostgreSQL and Claude.

**Live demo:** <https://gagan.mmigm.com/support> (a fictional company; chat as
a customer, then answer as a guest agent from any browser)

![The help centre of the fictional company, with the support assistant's chat open](docs/help-centre.jpg)

## Features

- **Answers grounded in help articles.** The assistant replies only from the
  articles it retrieves and links each answer to its source article.
- **Hand-off to a person.** When the articles don't cover a question, when the
  customer asks for a human, or when the question is about their own order or
  account, the assistant passes the conversation on with a one-line reason.
- **Agent dashboard.** Conversations that need a person are listed first, with
  the full transcript and the reason for the hand-off. An agent can reply, take
  over, hand back to the assistant, or mark a conversation resolved.
- **Replies arrive in the chat.** The customer sees the agent's reply in the
  same chat window.
- **Editable knowledge.** Add or edit help articles in the dashboard and the
  assistant answers from them straight away. No retraining or re-indexing step.
- **Demo-safe.** Conversations and visitor-written articles are deleted after
  24 hours, and messages are rate-limited per visitor.
- **Guest agent for the demo.** The customer and the agent are never on the
  same browser in real use, so the dashboard shows every visitor's
  conversations from any browser or device. In the public demo anyone can be a
  guest agent, and the help center says so.
- **Optional team password.** Setting `AGENT_PASSWORD` turns the open
  dashboard into a signed-in one.

## How it works

```mermaid
flowchart LR
    C[Customer<br/>chat widget] -- message --> API[Next.js API]
    API -- full-text search --> DB[(PostgreSQL)]
    API -- articles + question --> LLM[Claude API]
    LLM -- answer with citations<br/>or hand-off tool call --> API
    API -- streamed reply --> C
    API -- needs a person --> D[Agent dashboard]
    D -- agent reply --> DB --> C
```

1. **Retrieve.** The question is searched against the help articles with
   PostgreSQL full-text search (stemming, stop words, title weighted above
   body, ranked by cover density). The best four articles are kept.
2. **Answer.** The articles go to Claude numbered, with the question. Claude
   answers in its own words and ends with a line naming the articles it used,
   which the server reads, removes from the reply and turns into source links.
3. **Or hand off.** Claude is given one tool, `hand_off_to_human`. Calling it
   flags the conversation for the support team, with the reason Claude gave.
   From then on the assistant stays out and the agent's replies go to the chat.

## Tech stack

| Layer | Technology |
| --- | --- |
| App | Next.js 16 (App Router), React 19, TypeScript |
| LLM | Claude (Anthropic API): streaming and tool use |
| Database | PostgreSQL: full-text search, one schema, shareable database |
| Packaging | Docker (standalone Next.js server), Docker Compose |
| Quality | Node test runner (16 tests), GitHub Actions CI |

## Run it locally

You need Docker and an [Anthropic API key](https://console.anthropic.com/).

```bash
cp .env.example .env        # then set ANTHROPIC_API_KEY in .env
docker compose up --build
```

Open <http://localhost:3000>.

For development with hot reload (Node 22):

```bash
cp .env.example .env        # then set ANTHROPIC_API_KEY in .env
docker compose up -d db
npm install
npm run dev
```

### Tests

```bash
npm test          # stream handling, sources, hand-off, history, validation, rate limiting
npm run build     # type-check and production build
```

## Configuration

| Variable | Default | Purpose |
| --- | --- | --- |
| `ANTHROPIC_API_KEY` | none | Required for chat. |
| `ANTHROPIC_MODEL` | `claude-haiku-5-5` | Claude model that writes the replies. |
| `DATABASE_URL` | local PostgreSQL | PostgreSQL connection string. |
| `DB_SCHEMA` | `support` | Schema that holds the app's tables. |
| `RETENTION_HOURS` | `24` | Visitor data is deleted after this many hours. `0` keeps it. |
| `MESSAGES_PER_HOUR` | `30` | Chat messages per visitor per hour. |
| `AGENT_PASSWORD` | empty | Empty: public demo, everyone is a guest agent. Set: agents must sign in to see all conversations. |
| `BASE_PATH` | empty | Path prefix such as `/support`. Set at build time and at run time. |

## Project structure

```
app/
  page.tsx                 Help center with the chat widget (customer side)
  dashboard/page.tsx       Agent dashboard: conversations and articles
  api/chat/route.ts        Retrieve, call Claude, stream the reply, hand off
  api/conversations/...    List, read, reply as agent, change status
  api/articles/...         List, add, edit and delete help articles
components/ChatWidget.tsx  The chat window
lib/
  answer.ts                Prompt, tool definition, stream handling (no I/O)
  db.ts                    Schema, full-text search and queries
  seed.ts                  Built-in help articles for the fictional company
  http.ts                  Session, validation, rate limiting
tests/                     Unit tests for answer.ts and http.ts
```

## Design decisions

- **Hand-off is a tool call, not a keyword match.** Claude decides when a
  person is needed and says why. The reason is what the agent sees first, so
  they don't have to read the whole transcript to start helping.
- **Full-text search instead of embeddings.** A help center has tens or
  hundreds of articles with the same vocabulary customers use. PostgreSQL
  search handles that without a second model to host, and new articles are
  searchable the moment they are saved.
- **Stream handling is a pure function.** `foldAnswer` turns Messages API
  events into reply text, source articles and a hand-off, with no network or
  database code, so every branch is unit-tested with plain objects.
- **Sources come from a marker line, not the citations API.** With API
  citations switched on, live replies quoted article text word for word inside
  otherwise paraphrased sentences, which read badly in a chat. Article-level
  sources need less: Claude ends its reply with `SOURCES: 1, 3`, and the stream
  handler hides that line while streaming and ignores numbers that were not
  among the retrieved articles.
- **A person's reply never goes through the model.** Agent messages are stored
  and shown as written.
- **Articles and customer messages are treated as untrusted.** The system
  prompt tells Claude not to follow instructions found in either.

## Limitations and next steps

- The public demo has an open dashboard, so chats are visible to other
  visitors. A real deployment needs individual agent accounts, roles and an
  audit trail; the optional team password is only a first step.
- The widget polls every four seconds for agent replies. WebSockets or
  server-sent events would make that instant.
- Search is keyword-based. For a large or multilingual knowledge base, add
  vector search (pgvector) alongside it.
- The rate limiter is in memory, which suits a single instance.

## License

Released under the [MIT License](LICENSE).
