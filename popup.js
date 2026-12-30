import { applyAnswers } from "./cli.mjs";
import { request } from "./request.mjs";
import { origins } from "./routing.mjs";
import { resolveQuestions } from "./questions.mjs";
import { duration } from "./experience.mjs";
let features = [],
  currentProfile = null;
const el = (id) => document.getElementById(id);
const show = (s) => (el("status").textContent = s);
let url, connection, tabKey;
const selected = () => {
  const id = el("profile").value;
  if (!id) throw Error("Select a profile");
  return id;
};
async function selectProfile() {
  currentProfile = null;
  el("duration").textContent = "";
  el("question").value = "";
  el("answer").value = "";
  el("feedback").textContent = "";
  const id = el("profile").value;
  el("out").value = "";
  el("experience").value = "";
  if (id) await chrome.storage.session.set({ [tabKey]: id });
  if (id) {
    if (features.includes("profile")) {
      const data = await post("profile", { profile_id: id });
      if (el("profile").value !== id) return;
      currentProfile = data;
      el("duration").textContent =
        "Total experience · " + duration(data.experience);
    }
    const k = "experience:" + id;
    const cache = await chrome.storage.local.get(k);
    if (el("profile").value === id) el("experience").value = cache[k] || "";
  }
}
el("profile").onchange = () => selectProfile().catch((e) => show(e.message));
async function populate({ profiles, default_profile_id, capabilities = [] }) {
  features = capabilities;
  el("tools").hidden = !["check", "answers", "issues"].every((k) =>
    capabilities.includes(k),
  );
  const menu = el("profile");
  menu.replaceChildren(new Option("Choose profile", ""));
  for (const p of profiles)
    menu.add(new Option(p.label + " · " + p.name, p.id));
  const previous = (await chrome.storage.session.get(tabKey))[tabKey];
  // Never silently substitute another identity when a tab loses access.
  menu.value = profiles.some((p) => p.id === previous)
    ? previous
    : previous
      ? ""
      : default_profile_id || "";
  await selectProfile();
  show(
    !profiles.length
      ? "No active profiles assigned"
      : previous && !menu.value
        ? "Profile unavailable. Choose another profile."
        : "Connected",
  );
}
function post(action, body = {}, config = connection) {
  return request(action, body, config);
}
async function handoff(chat, body) {
  const key = "draft:" + crypto.randomUUID();
  await chrome.storage.session.set({
    [key]: { chat, body, connection, created: Date.now() },
  });
  try {
    await chrome.tabs.create({
      url: chrome.runtime.getURL("chat.html") + "#" + key,
    });
  } catch (err) {
    await chrome.storage.session.remove(key);
    throw err;
  }
}
function bind(id, fn) {
  el(id).onclick = () => fn().catch((e) => show(e.message));
}
async function draft(chat, profile_id) {
  if (!chat.id) throw Error("Update the backend for shared CLI mode.");
  show("Your runner is generating a draft… Keep this popup open.");
  const until = Date.now() + 180000;
  while (Date.now() < until) {
    await new Promise((resolve) => setTimeout(resolve, 2200));
    if (profile_id !== selected()) throw Error("Profile changed.");
    const result = await post("cli-result", { profile_id, job_id: chat.id });
    if (result.text) {
      show("Review the draft before submitting.");
      return result.text;
    }
  }
  throw Error("Runner timeout. Check Users → Manage CLI.");
}
el("question").oninput = () => {
  el("answer").value = "";
};
bind("ask", async () => {
  const profile_id = selected(),
    question = el("question").value.trim();
  el("answer").value = "";
  const lines = question
    .split(/\n/)
    .map((q) => q.trim())
    .filter(Boolean);
  if (!lines.length || lines.length > 30)
    throw Error("Enter 1 to 30 questions, one per line.");
  if (features.includes("profile") && !currentProfile)
    throw Error("Wait for the selected profile to load.");
  const askBackend = async (questions) => {
    if (features.includes("batch")) {
      const result = await post("questions/answer", {
        profile_id,
        questions,
        cli_version: 2,
        description: el("description").value,
        experience: el("experience").value,
      });
      if (result.chat && profile_id === selected()) {
        if (result.chat.cli)
          applyAnswers(result.answers, await draft(result.chat, profile_id));
        else {
          await handoff(result.chat, null);
          for (const row of result.answers)
            if (row.answer === null) row.answer = "Review in the chat tab";
        }
      }
      return result;
    }
    if (questions.length > 1)
      throw Error("This service only supports one question.");
    return {
      answers: [
        await post("questions/answer", { profile_id, question: questions[0] }),
      ],
    };
  };
  const results = currentProfile
    ? await resolveQuestions(lines, currentProfile, askBackend)
    : (await askBackend(lines)).answers.map(
        (r) => r.answer ?? "No saved answer. Review manually.",
      );
  if (profile_id === selected() && question === el("question").value.trim())
    el("answer").value = results
      .map((v, i) => (lines.length > 1 ? i + 1 + ". " + v : v))
      .join("\n");
});
bind("check", async () => {
  const profile_id = selected();
  const result = await post("applications/check", {
    profile_id,
    url,
    job_key: el("jobKey").value.trim(),
  });
  if (profile_id === selected())
    el("feedback").textContent = result.exists
      ? "Application status · " + result.status
      : "No matching application.";
});
bind("report", async () => {
  await post("logs", { code: el("issue").value });
  el("feedback").textContent = "Issue reported.";
});
bind("pair", async () => {
  const balanced = el("balance").checked;
  const endpoint = new URL(balanced ? origins[0] : el("server").value);
  if (endpoint.protocol !== "https:" && endpoint.hostname !== "localhost")
    throw Error("Use HTTPS");
  const server = endpoint.origin;
  if (
    !(await chrome.permissions.request({
      origins: (balanced ? origins : [server]).map((o) => o + "/*"),
    }))
  )
    throw Error("Permission required");
  const config = {
    server,
    balanced,
    token: el("token").value.trim() || (balanced ? connection?.token : ""),
  };
  const result = await post("ping", {}, config);
  if (
    connection?.token !== config.token ||
    connection?.server !== config.server
  ) {
    await chrome.storage.local.remove("experience");
    el("experience").value = "";
    el("out").value = "";
  }
  connection = config;
  await chrome.storage.local.set({ connection });
  el("settings").open = false;
  await populate(result);
});
bind("generate", async () => {
  if (!url || !el("company").value.trim() || !el("platform").value.trim())
    throw Error(
      "Open a job page and enter company and platform to save a resume.",
    );
  const experience = el("experience").value;
  const profile_id = selected();
  await chrome.storage.local.set({ ["experience:" + profile_id]: experience });
  const body = {
    url,
    company: el("company").value,
    platform: el("platform").value,
    job_key: el("jobKey").value.trim(),
    profile_id,
    role: el("role").value,
    description: el("description").value,
    experience,
  };
  body.cli_version = 2;
  let { resume, saved, ai_status, chat } = await post("resume", body);
  if (chat?.cli && profile_id === selected()) {
    const text = await draft(chat, profile_id);
    if (profile_id !== selected()) return;
    el("out").value = text;
    ({ resume, saved, ai_status } = await post("resume", {
      ...body,
      manual_resume: text,
    }));
    chat = null;
  }
  if (selected() === profile_id) {
    if (chat) return handoff(chat, body);
    el("out").value = resume;
    show(
      (ai_status === "unavailable"
        ? "AI unavailable. Standard résumé used. "
        : ai_status === "generated" || ai_status === "cli"
          ? "AI draft. Review before use. "
          : "") +
        (saved
          ? "JSON saved privately. Edits below stay local."
          : "Preview only"),
    );
  }
});
bind("download", async () => {
  if (!el("out").value) throw Error("Generate a resume first");
  const link = document.createElement("a");
  link.download = "resume.txt";
  link.href = URL.createObjectURL(
    new Blob([el("out").value], { type: "text/plain" }),
  );
  link.click();
});
bind("log", async () => {
  if (!url) throw Error("Open an HTTPS job page");
  const result = await post("bid", {
    profile_id: selected(),
    job_key: el("jobKey").value.trim(),
    url,
    company: el("company").value,
    role: el("role").value,
    platform: el("platform").value,
  });
  show(
    result.duplicate
      ? "Already recorded for this profile"
      : "Application recorded",
  );
});
el("balance").onchange = () => {
  el("server").disabled = el("balance").checked;
};
async function init() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  tabKey = "tab:" + tab.id;
  connection = (await chrome.storage.local.get("connection")).connection;
  el("settings").open = !connection;
  if (connection) {
    el("balance").checked = !!connection.balanced;
    el("server").value = connection.balanced ? "" : connection.server;
    post("ping")
      .then(populate)
      .catch((e) => show(e.message));
  }
  el("balance").onchange();
  const page = new URL(tab.url);
  if (page.protocol !== "https:") return;
  for (const name of [...page.searchParams.keys()])
    if (!["id", "jobId", "gh_jid", "jk", "job_id"].includes(name))
      page.searchParams.delete(name);
  page.hash = "";
  url = page.href;
  el("platform").value =
    ["Greenhouse", "Jobright", "Ashby", "Dice", "Workable", "HiringCafe"].find(
      (p) => page.hostname.includes(p.toLowerCase()),
    ) || page.hostname;
  el("role").value = tab.title;
  const [info] = await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func: () => ({
      role: document.querySelector("h1")?.innerText,
      text: getSelection().toString(),
    }),
  });
  el("role").value = info.result.role || tab.title;
  el("description").value = info.result.text;
}
init().catch((e) => show(e.message));
