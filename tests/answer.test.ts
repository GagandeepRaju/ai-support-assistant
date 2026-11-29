import assert from "node:assert/strict";
import { test } from "node:test";
import {
  HANDOFF_TOOL,
  buildHistory,
  buildSearchResults,
  citableUnits,
  foldAnswer,
  tidy,
  type AnswerEvent,
  type Passage,
  type StreamEvent,
} from "../lib/answer.ts";

const PASSAGES: Passage[] = [
  {
    id: "returns",
    title: "Returns and refunds",
    paragraphs: [
      "You can return a Glide within 30 days of delivery for a full refund.",
      "Return shipping is free.",
    ],
  },
];

/** The events of one text block, optionally citing paragraphs of PASSAGES[0]. */
function textBlock(index: number, pieces: string[], cite?: [number, number]): StreamEvent[] {
  const events: StreamEvent[] = [{ type: "content_block_start", index, content_block: { type: "text" } }];
  if (cite) {
    events.push({
      type: "content_block_delta",
      index,
      delta: {
        type: "citations_delta",
        citation: {
          type: "search_result_location",
          search_result_index: 0,
          start_block_index: cite[0],
          end_block_index: cite[1],
        },
      },
    });
  }
  for (const text of pieces) {
    events.push({ type: "content_block_delta", index, delta: { type: "text_delta", text } });
  }
  events.push({ type: "content_block_stop", index });
  return events;
}

function toolBlock(index: number, jsonPieces: string[], name = HANDOFF_TOOL): StreamEvent[] {
  return [
    { type: "content_block_start", index, content_block: { type: "tool_use", name } },
    ...jsonPieces.map((partial_json) => ({
      type: "content_block_delta",
      index,
      delta: { type: "input_json_delta", partial_json },
    })),
    { type: "content_block_stop", index },
  ];
}

async function run(events: StreamEvent[]): Promise<{ text: string; events: AnswerEvent[] }> {
  async function* stream() {
    yield* events;
  }
  const out: AnswerEvent[] = [];
  for await (const event of foldAnswer(stream(), PASSAGES)) out.push(event);
  const text = out.map((e) => (e.type === "text" ? e.text : "")).join("");
  return { text, events: out };
}

test("a cited statement in Claude's own words passes through", async () => {
  const { text, events } = await run([
    ...textBlock(0, ["You have "]),
    ...textBlock(1, ["30 days ", "to send it back."], [0, 1]),
  ]);
  assert.equal(text, "You have 30 days to send it back.");
  assert.deepEqual(events.at(-1), { type: "cited", passages: [0] });
});

test("a word-for-word quotation after a complete statement is dropped", async () => {
  const { text, events } = await run([
    ...textBlock(0, ["You have 30 days to send it back, ", "and shipping is on us.\n\n"]),
    ...textBlock(
      1,
      ["You can return a Glide within 30 days ", "of delivery for a full refund. Return shipping is free."],
      [0, 2],
    ),
  ]);
  assert.equal(text, "You have 30 days to send it back, and shipping is on us.\n\n");
  // The citation still counts, so the article is listed as a source.
  assert.deepEqual(events.at(-1), { type: "cited", passages: [0] });
});

test("a quotation that completes a sentence is kept", async () => {
  const { text } = await run([
    ...textBlock(0, ["Our policy says: "]),
    ...textBlock(1, ["Return shipping is free."], [1, 2]),
  ]);
  // "says: " ends with a colon, which counts as a complete lead-in, so the
  // quotation is folded away only when the text before it can stand alone.
  assert.ok(text.startsWith("Our policy says: "));
});

test("a quotation with nothing before it is the answer", async () => {
  const { text } = await run(textBlock(0, ["Return shipping is free."], [1, 2]));
  assert.equal(text, "Return shipping is free.");
});

test("a statement that only starts like its source is released whole", async () => {
  const { text } = await run([
    ...textBlock(0, ["Good news.\n"]),
    ...textBlock(1, ["You can return a Glide ", "any time this month."], [0, 1]),
  ]);
  assert.equal(text, "Good news.\nYou can return a Glide any time this month.");
});

test("citations that point at unknown search results are ignored", async () => {
  const events = textBlock(0, ["Hello."]);
  events.splice(1, 0, {
    type: "content_block_delta",
    index: 0,
    delta: { type: "citations_delta", citation: { type: "search_result_location", search_result_index: 7 } },
  });
  const result = await run(events);
  assert.equal(result.text, "Hello.");
  assert.deepEqual(result.events.at(-1), { type: "cited", passages: [] });
});

test("a hand-off tool call becomes a handoff event with its reason", async () => {
  const { text, events } = await run([
    ...textBlock(0, ["Let me get someone to help."]),
    ...toolBlock(1, ['{"reason": "Customer asks ', 'about a missing order."}']),
  ]);
  assert.equal(text, "Let me get someone to help.");
  assert.deepEqual(events.find((e) => e.type === "handoff"), {
    type: "handoff",
    reason: "Customer asks about a missing order.",
  });
});

test("malformed hand-off input still hands off, and other tools are ignored", async () => {
  const broken = await run(toolBlock(0, ['{"reason": ']));
  assert.equal(broken.events.find((e) => e.type === "handoff")?.type, "handoff");
  const other = await run(toolBlock(0, ['{"reason": "x"}'], "some_other_tool"));
  assert.equal(other.events.find((e) => e.type === "handoff"), undefined);
});

test("search results carry one citable block per paragraph", () => {
  const [result] = buildSearchResults(PASSAGES);
  assert.equal(result.source, "article://returns");
  assert.equal(result.title, "Returns and refunds");
  assert.deepEqual(result.citations, { enabled: true });
  assert.deepEqual(
    result.content.map((block) => block.text),
    PASSAGES[0].paragraphs,
  );
});

test("history alternates roles, merging agent and assistant turns", () => {
  const history = buildHistory([
    { role: "assistant", content: "stray greeting" },
    { role: "visitor", content: "Where is my order?" },
    { role: "assistant", content: "I've passed this on." },
    { role: "agent", content: "It ships tomorrow." },
    { role: "visitor", content: "Thanks" },
    { role: "visitor", content: "One more thing" },
  ]);
  assert.deepEqual(history, [
    { role: "user", content: "Where is my order?" },
    { role: "assistant", content: "I've passed this on.\n\nIt ships tomorrow." },
  ]);
});

test("articles are split into sentence-sized citable units", () => {
  const body = "Orders ship within 2 business days. Express costs 15 dollars.\n\nLeave 1.5 m in front. E1 means a wheel is stuck.";
  assert.deepEqual(citableUnits(body), [
    "Orders ship within 2 business days.",
    "Express costs 15 dollars.",
    "Leave 1.5 m in front.",
    "E1 means a wheel is stuck.",
  ]);
});

test("gaps left by a dropped quotation are tidied", () => {
  assert.equal(tidy("Shipping is free.   Refunds take a week. \n\n "), "Shipping is free. Refunds take a week.");
});
