import { test } from "node:test";
import assert from "node:assert/strict";
import { resolveQuestions } from "./questions.mjs";
test("only complex questions go to one batch", async () => {
  const profile = {
    email: "me@example.org",
    experience: [
      { company: "A", start: "2020-01", end: "2021-12" },
      { company: "B", start: "2021-12", end: "2022-12" },
    ],
  };
  let calls = 0;
  const results = await resolveQuestions(
    [
      "Email",
      "How many years of experience do you have?",
      "Why us?",
      "How many years of React experience?",
      "Do you require sponsorship?",
      "Describe your work.",
    ],
    profile,
    async (qs) => {
      calls++;
      assert.deepEqual(qs, ["Why us?", "Describe your work."]);
      return { answers: [{ answer: "A" }, { answer: null }] };
    },
  );
  assert.equal(calls, 1);
  assert.deepEqual(results.slice(0, 3), [profile.email, "3", "A"]);
  assert.match(results[3], /manually/);
  assert.match(results[4], /manually/);
  assert.match(results[5], /manual/);
});
