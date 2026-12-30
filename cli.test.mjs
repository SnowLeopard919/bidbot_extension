import test from "node:test";
import assert from "node:assert/strict";
import { command, execute, frame } from "./cli-host.mjs";
import { applyAnswers } from "./cli.mjs";
test("CLI allowlist, no shell or API keys and prompts only on stdin", () => {
  for (const provider of ["openai", "claude"]) {
    const job = { task: "resume", provider, prompt: "example & whoami" };
    const runs = [];
    const text = execute(
      job,
      (_exe, args, opts) => {
        runs.push({ args, opts });
        const stdout =
          runs.length === 1
            ? provider === "openai"
              ? "Logged in using ChatGPT"
              : '{"loggedIn":true,"authMethod":"claude.ai"}'
            : provider === "openai"
              ? "draft"
              : '{"result":"draft"}';
        return { status: 0, stdout, stderr: "" };
      },
      (name) => name,
    );
    assert.equal(text, "draft");
    assert.equal(runs[1].opts.shell, false);
    assert.equal(runs[1].opts.env.OPENAI_API_KEY, undefined);
    assert.ok(runs[1].opts.input.includes(job.prompt));
    assert.ok(!runs[1].args.join(" ").includes(job.prompt));
    assert.throws(() => command({ ...job, model: "--help" }));
  }
  const message = frame({ text: "résumé" });
  assert.equal(message.readUInt32LE(), message.length - 4);
});
test("CLI only fills unresolved questions and validates order", () => {
  const rows = [{ answer: "saved" }, { answer: null }, { answer: null }];
  assert.throws(() => applyAnswers(rows, '{"answers":["one"]}'));
  applyAnswers(rows, '{"answers":["first",null]}');
  assert.deepEqual(
    rows.map((r) => r.answer),
    ["saved", "first", null],
  );
});
