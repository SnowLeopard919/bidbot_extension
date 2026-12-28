const el = (id) => document.getElementById(id);
const show = (s) => (el("status").textContent = s);
let url, connection;
async function post(action, body = {}, config = connection) {
  if (!config?.token) throw Error("Connect first");
  const res = await fetch(config.server + "/api/" + action, {
    method: "POST",
    redirect: "error",
    headers: {
      Authorization: "Bearer " + config.token,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  const result = await res.json();
  if (!res.ok) throw Error(result.error);
  return result;
}
function bind(id, fn) {
  el(id).onclick = () => fn().catch((e) => show(e.message));
}
bind("pair", async () => {
  const endpoint = new URL(el("server").value);
  if (endpoint.protocol !== "https:" && endpoint.hostname !== "localhost")
    throw Error("Use HTTPS");
  const server = endpoint.origin;
  if (!(await chrome.permissions.request({ origins: [server + "/*"] })))
    throw Error("Permission required");
  const config = { server, token: el("token").value.trim() };
  const { profile } = await post("ping", {}, config);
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
  show(profile ? "Connected · " + profile : "Connected");
});
bind("generate", async () => {
  const experience = el("experience").value;
  await chrome.storage.local.set({ experience });
  el("out").value = (
    await post("resume", {
      role: el("role").value,
      description: el("description").value,
      experience,
    })
  ).resume;
  show("Review before submitting");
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
  await post("bid", {
    url,
    company: el("company").value,
    role: el("role").value,
    platform: el("platform").value,
  });
  show("Application recorded");
});
async function init() {
  const saved = await chrome.storage.local.get(["connection", "experience"]);
  connection = saved.connection;
  el("experience").value = saved.experience || "";
  el("settings").open = !connection;
  if (connection) {
    el("server").value = connection.server;
    post("ping")
      .then(({ profile }) =>
        show(profile ? "Connected · " + profile : "Connected"),
      )
      .catch((e) => show(e.message));
  }
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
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
