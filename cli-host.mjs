import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join, isAbsolute } from "node:path";
import { fileURLToPath } from "node:url";

export function command({ provider, model = "default", task, prompt }) {
  const codex = provider === "openai";
  const allowed = codex
    ? ["default", "gpt-5.4", "gpt-5.3-codex"]
    : ["default", "sonnet", "opus", "haiku"];
  if (
    !["openai", "claude"].includes(provider) ||
    !allowed.includes(model) ||
    !["resume", "answers", "status"].includes(task)
  )
    throw Error("Unsupported CLI request.");
  if (
    task !== "status" &&
    (typeof prompt !== "string" || !prompt.trim() || prompt.length > 350000)
  )
    throw Error("Invalid CLI prompt.");
  const name = codex ? "codex" : "claude";
  const args = codex
    ? [
        "exec",
        "--skip-git-repo-check",
        "--ephemeral",
        "--ignore-user-config",
        "--sandbox",
        "read-only",
        "--disable",
        "shell_tool",
        "--disable",
        "unified_exec",
        "--disable",
        "plugins",
        "--disable",
        "multi_agent",
        "-c",
        'web_search="disabled"',
        "-c",
        'model_reasoning_effort="low"',
        "--color",
        "never",
      ]
    : [
        "-p",
        "--output-format",
        "json",
        "--tools",
        "",
        "--strict-mcp-config",
        "--disable-slash-commands",
        "--no-session-persistence",
        "--setting-sources",
        "project",
        "--no-chrome",
        "--max-turns",
        "1",
      ];
  if (model !== "default") args.push("--model", model);
  if (codex) args.push("-");
  return {
    name,
    args,
    check: codex ? ["login", "status"] : ["auth", "status", "--json"],
  };
}
export function execute(job, run = spawnSync, find = locate) {
  const { name, args, check } = command(job);
  const exe = find(name);
  if (!exe) throw Error("Install " + name + " CLI on this PC first.");
  const cwd = mkdtempSync(join(tmpdir(), "bidbot-cli-"));
  try {
    const env = Object.fromEntries(
      Object.entries(process.env).filter(([k]) =>
        /^(path|home|userprofile|appdata|localappdata|systemroot|windir|temp|tmp|comspec|pathext|programfiles|programfiles\(x86\)|username|homedrive|homepath|lang)$/i.test(
          k,
        ),
      ),
    );
    const options = {
      cwd,
      env,
      windowsHide: true,
      shell: false,
      encoding: "utf8",
      maxBuffer: 4000000,
      timeout: 15000,
    };
    const auth = run(exe, check, options);
    let signedIn = false;
    if (auth.status === 0) {
      if (name === "codex")
        signedIn = /logged in using chatgpt/i.test(auth.stdout + auth.stderr);
      else {
        const account = JSON.parse(auth.stdout);
        signedIn =
          account.loggedIn === true && account.authMethod === "claude.ai";
      }
    }
    if (!signedIn)
      throw Error(
        "Sign in with " +
          (name === "codex"
            ? "codex login using ChatGPT"
            : "claude auth login using Claude") +
          " first.",
      );
    if (job.task === "status") return "Signed in";
    const result = run(exe, args, {
      ...options,
      timeout: 150000,
      input:
        "Only draft the requested text. Never use tools or read files. Return the result alone.\n" +
        job.prompt,
    });
    if (result.status !== 0)
      throw Error(
        name +
          " failed. Check your CLI version, login, model access and remaining usage.",
      );
    let text = result.stdout.trim();
    if (name === "claude") {
      const reply = JSON.parse(text);
      if (reply.is_error)
        throw Error("Claude Code could not generate this draft.");
      text = reply.result;
    }
    if (typeof text !== "string" || !text.trim() || text.length > 60000)
      throw Error("Unexpected CLI output.");
    return text.trim();
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
}
export function locate(name) {
  const dirs = [
    join(homedir(), ".local", "bin"),
    join(homedir(),"AppData","Local","Microsoft","WinGet","Packages","Anthropic.ClaudeCode_Microsoft.Winget.Source_8wekyb3d8bbwe"),
    join(homedir(), "AppData", "Local", "Microsoft", "WinGet", "Links"),
    join(homedir(), "AppData", "Local", "Programs", "OpenAI", "Codex", "bin"),
    ...(process.env.PATH || "").split(";"),
  ];
  return dirs
    .filter((dir) => isAbsolute(dir))
    .map((dir) => join(dir, name + ".exe"))
    .find(existsSync);
}
export function frame(message) {
  const bytes = Buffer.from(JSON.stringify(message));
  const size = Buffer.alloc(4);
  size.writeUInt32LE(bytes.length);
  return Buffer.concat([size, bytes]);
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  let input = Buffer.alloc(0);
  process.stdin.on("data", (chunk) => {
    input = Buffer.concat([input, chunk]);
    if (input.length < 4) return;
    const length = input.readUInt32LE();
    if (length > 1600000) process.exit(1);
    if (input.length < length + 4) return;
    process.stdin.pause();
    let reply;
    try {
      reply = {
        text: execute(JSON.parse(input.subarray(4, 4 + length).toString())),
      };
    } catch (error) {
      reply = {
        error:
          error instanceof SyntaxError
            ? "Invalid CLI response."
            : error.message,
      };
    }
    process.stdout.write(frame(reply), () => process.exit(0));
  });
}
