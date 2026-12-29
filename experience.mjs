export const currentMonth = () => new Date().toISOString().slice(0, 7);
function month(s) {
  if (typeof s !== "string" || !/^(19|20)\d\d-(0[1-9]|1[0-2])$/.test(s))
    return NaN;
  return Number(s.slice(0, 4)) * 12 + Number(s.slice(-2));
}
export function months(jobs, now = currentMonth()) {
  if (!Array.isArray(jobs) || !jobs.length) return null;
  const covered = new Set();
  for (const j of jobs) {
    const first = month(j?.start),
      last = month(j?.end === null ? now : j?.end);
    if (
      !Number.isFinite(first) ||
      !Number.isFinite(last) ||
      last < first ||
      last > month(now)
    )
      return null;
    for (let i = first; i <= last; i++) covered.add(i);
  }
  return covered.size;
}
export function duration(jobs) {
  const n = months(jobs);
  return n === null
    ? "—"
    : [
        n >= 12 ? Math.floor(n / 12) + " yr" : "",
        n % 12 ? (n % 12) + " mo" : "",
      ]
        .filter(Boolean)
        .join(" ");
}
