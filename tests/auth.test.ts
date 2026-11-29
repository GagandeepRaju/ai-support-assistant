import assert from "node:assert/strict";
import { test } from "node:test";
import { AGENT_COOKIE, agentCookie, agentToken, isAgentCookie, sameSecret } from "../lib/auth.ts";

test("only the cookie derived from the current password signs an agent in", () => {
  const cookie = `theme=dark; ${AGENT_COOKIE}=${agentToken("correct horse")}`;
  assert.equal(isAgentCookie(cookie, "correct horse"), true);
  assert.equal(isAgentCookie(cookie, "a new password"), false); // changing it signs everyone out
  assert.equal(isAgentCookie(`${AGENT_COOKIE}=forged`, "correct horse"), false);
  assert.equal(isAgentCookie(null, "correct horse"), false);
});

test("team sign-in is off when no password is configured", () => {
  assert.equal(isAgentCookie(`${AGENT_COOKIE}=${agentToken("")}`, ""), false);
});

test("the cookie is HttpOnly, scoped to the app path, and cleared on sign-out", () => {
  const signedIn = agentCookie("pw", "/support", true);
  assert.match(signedIn, /HttpOnly/);
  assert.match(signedIn, /Path=\/support/);
  assert.match(signedIn, /Secure/);
  assert.ok(!signedIn.includes("pw"), "the password itself is never stored in the cookie");
  assert.match(agentCookie(null, "", false), /Path=\/; Max-Age=0/);
});

test("secrets are compared by value", () => {
  assert.equal(sameSecret("abc", "abc"), true);
  assert.equal(sameSecret("abc", "abd"), false);
  assert.equal(sameSecret("abc", "abcd"), false);
});
