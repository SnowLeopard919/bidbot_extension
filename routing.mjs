export const origins = [
  "https://bidbot-backend.duclongvn2k.workers.dev",
  "https://bidbotbackend-production.up.railway.app",
  "https://bidbot-backend.vercel.app",
];
const reads = new Set([
  "profile",
  "ping",
  "applications/check",
  // AI requests can incur charges. Never replay them on another backend.
]);
export function order(weights, random = Math.random) {
  const pool = origins.filter(
    (o) => Number.isInteger(weights[o]) && weights[o] > 0 && weights[o] <= 100,
  );
  const result = [];
  while (pool.length) {
    let pick = random() * pool.reduce((n, o) => n + weights[o], 0);
    const i = pool.findIndex((o) => (pick -= weights[o]) < 0);
    result.push(...pool.splice(i, 1));
  }
  return result;
}
async function config() {
  const cache = (await chrome.storage.session.get("routing")).routing;
  if (cache?.until > Date.now()) return cache.weights;
  const shuffled = order(Object.fromEntries(origins.map((o) => [o, 1])));
  for (const o of shuffled) {
    try {
      const r = await fetch(o + "/api/routing", {
        redirect: "error",
        credentials: "omit",
        signal: AbortSignal.timeout(4000),
      });
      if (!r.ok) continue;
      const weights = await r.json();
      if (
        !origins.every(
          (k) =>
            Number.isInteger(weights[k]) &&
            weights[k] >= 0 &&
            weights[k] <= 100,
        )
      )
        continue;
      await chrome.storage.session.set({
        routing: { weights, until: Date.now() + 30000 },
      });
      return weights;
    } catch {}
  }
  throw Error("Cannot load routing settings. Check the backend deployments.");
}
export async function send(action, options, weights) {
  const candidates = order(weights ?? (await config()));
  if (!candidates.length) throw Error("Routing paused by admin");
  const safe = reads.has(action);
  for (const o of candidates) {
    if (!safe) {
      try {
        const health = await fetch(o + "/api/health", {
          credentials: "omit",
          redirect: "error",
          signal: AbortSignal.timeout(3000),
        });
        if (!health.ok || !(await health.json()).ok) continue;
      } catch {
        continue;
      }
    }
    try {
      const r = await fetch(o + "/api/" + action, {
        ...options,
        credentials: "omit",
        redirect: "error",
        signal: AbortSignal.timeout(safe ? 10000 : 60000),
      });
      if (safe && r.status >= 500) continue;
      if (!safe && r.status >= 500) throw Error();
      return r;
    } catch {
      if (!safe)
        throw Error("Result unknown. Check the dashboard before retrying.");
    }
  }
  throw Error("No healthy backend available");
}
