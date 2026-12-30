import { send } from "./routing.mjs";
export async function request(action, body, config) {
  if (!config?.token) throw Error("Connect first");
  const options = {
    method: "POST",
    redirect: "error",
    headers: {
      Authorization: "Bearer " + config.token,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  };
  const res = config.balanced
    ? await send(action, options)
    : await fetch(config.server + "/api/" + action, options);
  const result = await res.json();
  if (!res.ok) throw Error(result.error);
  return result;
}
