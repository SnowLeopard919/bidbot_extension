import { months } from "./experience.mjs";
export async function resolveQuestions(lines, profile, batch) {
  const pending = [],
    indices = [];
  const answers = lines.map((line, index) => {
    const q = line
      .toLowerCase()
      .trim()
      .replace(/[?*:.\s]+$/, "")
      .replace(/\s+/g, " ");
    const fields = new Map([
      ["name", "name"],
      ["full name", "name"],
      ["address", "address"],
      ["mailing address", "address"],
      ["email", "email"],
      ["email address", "email"],
      ["phone", "phone"],
      ["phone number", "phone"],
      ["linkedin", "linkedin"],
      ["linkedin url", "linkedin"],
      ["linkedin profile", "linkedin"],
    ]);
    const field = fields.get(q.replace(/^what is your /, ""));
    if (field) return profile[field] || "Missing from profile";
    if (
      /^(?:how many )?(?:total )?years of (?:(?:professional|work|working|overall|total) )?experience(?: do you have)?(?: in total)?$/.test(
        q,
      )
    ) {
      const n = months(profile.experience);
      return n === null ? "Add employment dates" : String(Math.floor(n / 12));
    }
    if (/^(?:how many (?:full )?years|years of )/.test(q))
      return "Confirm the specific experience manually";
    if (
      /^(?:are|is|do|does|can|will|have|would|did|checkbox|radio|yes\/no)\b/.test(
        q,
      )
    )
      return "Choose manually";
    indices.push(index);
    pending.push(line);
    return "";
  });
  if (pending.length) {
    const result = await batch(pending);
    for (const [i, index] of indices.entries())
      answers[index] =
        result.answers?.[i]?.answer ?? "No saved answer. Review manually.";
  }
  return answers;
}
