import { test } from "node:test";
import assert from "node:assert/strict";
import { order, origins, send } from "./routing.mjs";
const [cf, railway, vercel] = origins;
const weights = {
  [cf]: 40,
  [railway]: 30,
  [vercel]: 30,
  "https://untrusted.invalid": 100,
};
test("target shares and pinned destinations", () => {
  const counts = {};
  for (let i = 0; i < 100; i++) {
    const choice = order(weights, () => (i + 0.5) / 100)[0];
    counts[choice] = (counts[choice] || 0) + 1;
  }
  assert.deepEqual(counts, { [cf]: 40, [railway]: 30, [vercel]: 30 });
  assert.deepEqual(order({ ...weights, [cf]: 0, [railway]: 0 }), [vercel]);
});
test("failover without replaying writes or retrying rejected keys", async (t) => {
  let calls = 0;
  t.mock.method(globalThis, "fetch", async (url) => {
    if (url.endsWith("/health")) return Response.json({ ok: true });
    calls++;
    return new Response("", { status: calls === 1 ? 503 : 200 });
  });
  assert.equal((await send("ping", {}, weights)).status, 200);
  assert.equal(calls, 2);
  calls = 0;
  await assert.rejects(send("bid", {}, weights), /unknown/);
  assert.equal(calls, 1);
  calls = 0;
  await assert.rejects(send("questions/answer", {}, weights), /unknown/);
  assert.equal(calls, 1);
  t.mock.restoreAll();
  calls = 0;
  t.mock.method(globalThis, "fetch", async () => {
    calls++;
    return new Response("", { status: 401 });
  });
  assert.equal((await send("ping", {}, weights)).status, 401);
  assert.equal(calls, 1);
});
test("skip unhealthy provider before a write", async (t) => {
  let probes = 0,
    writes = 0;
  t.mock.method(globalThis, "fetch", async (url) => {
    if (url.endsWith("/health")) return Response.json({ ok: ++probes > 1 });
    writes++;
    return Response.json({ ok: true });
  });
  await send("resume", {}, weights);
  assert.equal(probes, 2);
  assert.equal(writes, 1);
});
