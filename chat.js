import { request } from "./request.mjs";
const el = (id) => document.getElementById(id);
const services = new Map([
  ["openai", ["ChatGPT", "https://chatgpt.com/"]],
  ["claude", ["Claude", "https://claude.ai/new"]],
  ["deepseek", ["DeepSeek", "https://chat.deepseek.com/"]],
]);
async function init() {
  const key = location.hash.slice(1);
  if (!/^draft:[a-f0-9-]{36}$/.test(key)) throw Error("Invalid draft.");
  const draft = (await chrome.storage.session.get(key))[key];
  await chrome.storage.session.remove(key);
  history.replaceState(null, "", location.pathname);
  if (!draft || Date.now() - draft.created > 120000)
    throw Error("Draft expired. Generate another prompt in the extension.");
  const { chat, body, connection } = draft;
  const [name, url] = services.get(chat.provider);
  el("title").textContent = body
    ? "Résumé · " + body.role + " at " + body.company
    : "Application questions";
  el("chat").href = url;
  el("chat").textContent = "Open " + name;
  el("prompt").value = chat.prompt;
  el("editor").hidden = false;
  el("save").hidden = !body;
  const message = (text) => (el("status").textContent = text);
  function bind(id, fn) {
    el(id).onclick = async () => {
      try {
        const text = el(id === "copy" ? "prompt" : "result").value.trim();
        if (!text) throw Error("Enter text first.");
        await fn(text);
      } catch (e) {
        message(e.message);
      }
    };
  }
  for (const id of ["copy", "copyReply"])
    bind(id, async (text) => {
      await navigator.clipboard.writeText(text);
      message("Copied to clipboard.");
    });
  bind("download", (text) => {
    const a = document.createElement("a");
    a.download = body ? "resume.txt" : "answers.txt";
    a.href = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });
  bind("save", async (text) => {
    if (!body) return;
    el("save").disabled = true;
    message("Saving…");
    try {
      const result = await request(
        "resume",
        { ...body, manual_resume: text },
        connection,
      );
      if (!result.saved || result.ai_status !== "subscription")
        throw Error("Could not verify the saved draft.");
      message("Résumé saved privately in Bidbot.");
    } finally {
      el("save").disabled = false;
    }
  });
}
init().catch((e) => (el("info").textContent = e.message));
