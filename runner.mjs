import {
  Worker,
  isMainThread,
  parentPort,
  workerData,
} from "node:worker_threads";
import { readFileSync } from "node:fs";
import { execute } from "./cli-host.mjs";
import { setTimeout as sleep } from "node:timers/promises";

function work(job) {
  return new Promise((resolve) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: job });
    worker.once("message", resolve);
    worker.once("error", () => resolve(null));
    worker.once("exit", () => resolve(null));
  });
}
async function main() {
  const { url, secret } = JSON.parse(
    readFileSync(new URL("./bidbot-runner.json", import.meta.url), "utf8"),
  );
  const origin = new URL(url);
  if (
    (origin.protocol !== "https:" &&
      origin.hostname !== "localhost" &&
      origin.hostname !== "127.0.0.1") ||
    !secret
  )
    throw Error("Invalid pairing file");
  let clients = [],
    next = 0,
    active = 0,
    stopped = false;
  const completed = [];
  async function poll(extra = {}) {
    const res = await fetch(new URL("/api/runner-poll", origin), {
      method: "POST",
      redirect: "error",
      headers: {
        authorization: "Bearer " + secret,
        "content-type": "application/json",
      },
      body: JSON.stringify({ clients, ...extra }),
      signal: AbortSignal.timeout(12000),
    });
    if (res.status === 401) {
      stopped = true;
      throw Error("Disconnected or paused. Check Users.");
    }
    if (!res.ok) throw Error("Runner request failed");
    return res.json();
  }
  console.log("Bidbot runner · " + origin.origin);
  while (!stopped) {
    try {
      if (Date.now() >= next) {
        clients = (
          await Promise.all(
            ["openai", "claude"].map(async (provider) =>
              (await work({ provider, task: "status" })) ? provider : null,
            ),
          )
        ).filter(Boolean);
        console.log("Signed in · " + (clients.join(", ") || "none"));
        next = Date.now() + 60000;
      }
      while (completed.length) {
        await poll(completed[0]);
        completed.shift();
      }
      if (active < 3) {
        const job = await poll();
        if (job.id) {
          active++;
          work(job.payload).then((text) => {
            completed.push({ id: job.id, text });
            active--;
          });
          continue;
        }
      } else await poll({ heartbeat: true });
    } catch {
      console.log(
        stopped ? "Runner disconnected." : "Dashboard unavailable. Retrying…",
      );
    }
    if (!stopped) await sleep(active ? 1300 : 4000);
  }
}
if (isMainThread)
  main().catch(() => {
    console.error("Check bidbot-runner.json and Node.js 22+.");
    process.exitCode = 1;
  });
else {
  try {
    parentPort.postMessage(execute(workerData));
  } catch {
    parentPort.postMessage(null);
  }
}
