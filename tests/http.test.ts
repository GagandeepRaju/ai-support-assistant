import assert from "node:assert/strict";
import { test } from "node:test";
import { HttpError, RateLimiter, sessionOf, textField, uuidOf } from "../lib/http.ts";

test("the rate limiter allows a fixed number of events per window", () => {
  const limiter = new RateLimiter(2, 1000);
  assert.equal(limiter.allow("a", 0), true);
  assert.equal(limiter.allow("a", 10), true);
  assert.equal(limiter.allow("a", 20), false);
  assert.equal(limiter.allow("b", 20), true); // other sessions are unaffected
  assert.equal(limiter.allow("a", 1011), true); // the window has moved on
});

test("requests need a well-formed session id", () => {
  const request = (id?: string) =>
    new Request("http://x/", { headers: id ? { "x-session-id": id } : {} });
  assert.equal(sessionOf(request("visitor-12345678")), "visitor-12345678");
  assert.throws(() => sessionOf(request()), HttpError);
  assert.throws(() => sessionOf(request("short")), HttpError);
  assert.throws(() => sessionOf(request("has spaces in it")), HttpError);
});

test("ids and text fields are validated", () => {
  assert.throws(() => uuidOf("1; DROP TABLE x"), HttpError);
  assert.equal(uuidOf("0b0e2a0c-5d8f-4c57-9a43-2f1d5b7c9e11"), "0b0e2a0c-5d8f-4c57-9a43-2f1d5b7c9e11");
  assert.equal(textField({ message: "  hi  " }, "message", 10), "hi");
  assert.throws(() => textField({ message: "   " }, "message", 10), HttpError);
  assert.throws(() => textField({ message: "x".repeat(11) }, "message", 10), HttpError);
  assert.throws(() => textField(null, "message", 10), HttpError);
});
