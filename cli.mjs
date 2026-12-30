export async function runCli({ provider, model, task, prompt }) {
  let result;
  try {
    result = await chrome.runtime.sendNativeMessage("com.bidbot.cli", {
      provider,
      model,
      task,
      prompt,
    });
  } catch {
    throw Error("CLI bridge unavailable. See Connection → Local CLI setup.");
  }
  if (result?.error) throw Error(result.error);
  if (!result?.text) throw Error("Empty CLI result.");
  return result.text;
}
export function applyAnswers(rows, text) {
  const pending = rows.filter((row) => row.answer === null);
  let answers;
  try {
    answers = JSON.parse(
      text
        .trim()
        .replace(/^\x60{3}(?:json)?\s*/i, "")
        .replace(/\x60{3}$/, ""),
    ).answers;
  } catch {}
  if (
    !Array.isArray(answers) ||
    answers.length !== pending.length ||
    answers.some(
      (a) => a !== null && (typeof a !== "string" || a.length > 4000),
    )
  )
    throw Error("CLI returned an invalid answer list. Try again.");
  pending.forEach((row, i) => {
    row.answer = answers[i];
  });
}
