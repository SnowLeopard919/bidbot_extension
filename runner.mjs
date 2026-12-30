import {
  Worker,
  isMainThread,
  parentPort,
  workerData,
} from "node:worker_threads";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { spawn } from "node:child_process";
import { locate, execute } from "./cli-host.mjs";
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
      body: JSON.stringify({ localLogin: true, clients, ...extra }),
      signal: AbortSignal.timeout(12000),
    });
    if (res.status === 401) {
      stopped = true;
      throw Error("Disconnected or paused. Check Users.");
    }
    if (!res.ok) throw Error("Runner request failed");
    const result = await res.json();
    if (["openai", "claude"].includes(result.login)) {
      const codex = result.login === "openai";
      const exe = locate(codex ? "codex" : "claude");
      if (exe) {
        const terminal = join(process.env.SystemRoot,"System32","WindowsPowerShell","v1.0","powershell.exe");
        const loginArgs = codex ? "'login','--device-auth'" : "'auth','login'";
        const child = spawn(terminal,["-NoProfile","-NonInteractive","-Command",
          "Start-Process -FilePath $env:BIDBOT_LOGIN_EXE -ArgumentList " + loginArgs + " -WindowStyle Normal -Wait"
        ],{env:{...process.env,BIDBOT_LOGIN_EXE:exe},stdio:"ignore",windowsHide:true});
        child.on("error", () =>
          console.error("Unable to open provider sign-in."),
        );
        child.on("exit", () => {
          next = 0;
        });
      } else console.error("Install the selected provider CLI on this laptop.");
    }
    return result;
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
