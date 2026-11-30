// Paste Stories (spec 082): the words of the Paste dialog, its Preview and the AI Prompt. Only
// the server parses a paste (POST /api/plan/story/paste); every count, problem and preview line
// here is read from its answer (PASTE: stories, steps, problems, new, changed, missing, removed,
// plan_end_before, plan_end, end_shift). Pure.
//
//   PROBLEMS_SHOWN                       5: the problem lines listed before "and n more"
//   pasteIntro(steps, who, phase)        the dialog's two lines: "One block per story, most
//                                        important first. Steps: Build → Test (Plan Settings). Who:
//                                        You, Ben Ortiz, QA, or a new role." and "New stories go
//                                        into Build."
//   pasteCounts(answer)                  the chips under the box: [{ text: "8 stories · 16 steps",
//                                        tone: "success" }, { text: "1 problem", tone: "danger" }];
//                                        [] with no answer (nothing pasted yet)
//   problemLines(answer)                 one line per problem, the first 5, then "and n more"; the
//                                        first ends "Fix it here, or add the rest and fix US6 after."
//   leftOutLines(problems)               why no block survived (a 400 "Nothing to add" with
//                                        problems): the first 5 messages, then "and n more"
//   submitText(answer, hasStories)       { text, disabled }: "Add 8 Stories" / "Add 1 Story" on a
//                                        plan with no live stories, "Preview…" on one with some;
//                                        disabled while the paste has 0 stories
//   previewSections(answer, { removeMissing })   the Preview's parts: chips ("2 new" green, "3
//                                        changed" blue, "3 not in the paste" grey), the New, Changed
//                                        and Not in the Paste lists, the remove box's label, and
//                                        nothing: "Nothing changes: …" when the paste matches
//   endText(answer, today)               { text, tone: "later" | "earlier" | "same" }: "Ends Thu 24
//                                        Dec → Tue 5 Jan (+7 working days)"; null with no end
//   addedText(answer, phase)             the first paste's status line: "8 stories added to Build"
//   appliedText(answer, removeMissing)   Apply's: "2 added, 3 changed" (", 3 removed" when ticked)
//   nextNumber(codes)                    one past the highest US<number> of the codes (1: none)
//   promptNumber(nextCode, codes)        the AI Prompt's first number: the server's next ID
//                                        ("US8": 8; trashed phases' stories counted), else
//                                        nextNumber(codes)
//   aiPrompt(project, steps, who, n)     the AI Prompt's text, its step lines in the list's order
import { dayText } from "../ui/dates.js";

export const PROBLEMS_SHOWN = 5;
export const NOTHING_CHANGES = "Nothing changes: the plan already matches the paste.";

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function pasteIntro(steps, who, phase) {
  return [
    `One block per story, most important first. Steps: ${steps.join(" → ")} (Plan Settings). Who: ${[...who, "or a new role"].join(", ")}.`,
    `New stories go into ${phase}.`,
  ];
}

export function pasteCounts(answer) {
  if (!answer) return [];
  const chips = [{ text: `${plural(answer.stories ?? 0, "story", "stories")} · ${plural(answer.steps ?? 0, "step")}`, tone: "success" }];
  const problems = answer.problems?.length ?? 0;
  if (problems) chips.push({ text: plural(problems, "problem"), tone: "danger" });
  return chips;
}

export function problemLines(answer) {
  const problems = answer?.problems ?? [];
  const lines = leftOutLines(problems);
  if (lines.length) {
    const first = problems[0];
    const stop = /[.!?]$/.test(lines[0]) ? "" : ".";
    lines[0] = `${lines[0]}${stop} Fix it here, or add the rest and fix ${first.code || "it"} after.`;
  }
  return lines;
}

export function leftOutLines(problems = []) {
  const lines = problems.slice(0, PROBLEMS_SHOWN).map((problem) => problem.message);
  if (problems.length > PROBLEMS_SHOWN) lines.push(`and ${problems.length - PROBLEMS_SHOWN} more`);
  return lines;
}

export function submitText(answer, hasStories) {
  const n = answer?.stories ?? 0;
  const text = hasStories ? "Preview…" : n ? `Add ${plural(n, "Story", "Stories")}` : "Add Stories";
  return { text, disabled: n === 0 };
}

export function previewSections(answer, { removeMissing = false } = {}) {
  const added = answer?.new ?? [];
  const changed = answer?.changed ?? [];
  const missing = answer?.missing ?? [];
  const chips = [[added.length, `${added.length} new`, "success"], [changed.length, `${changed.length} changed`, "info"],
    [missing.length, `${missing.length} not in the paste`, "neutral"]]
    .filter(([n]) => n).map(([, text, tone]) => ({ text, tone }));
  const steps = missing.reduce((sum, story) => sum + (story.steps ?? 0), 0);
  return {
    chips,
    added: added.map((story) => ({ head: `${story.code} ${story.title}`, detail: story.summary ?? "" })),
    changed: changed.map((story) => ({ head: `${story.code} ${story.title}`, detail: (story.changes ?? []).join(" · ") })),
    missing: missing.map((story) => ({ head: `${story.code} ${story.title}`, detail: "" })),
    missingHeading: removeMissing ? "Not in the Paste (removed)" : "Not in the Paste (kept)",
    removeLabel: missing.length
      ? `Remove them (${plural(missing.length, "story", "stories")}, ${plural(steps, "step")}; their tasks are removed)` : "",
    nothing: added.length || changed.length || missing.length ? "" : NOTHING_CHANGES,
  };
}

export function endText(answer, today = null) {
  const before = answer?.plan_end_before ?? "";
  const after = answer?.plan_end ?? "";
  if (!before && !after) return null;
  const day = (value) => dayText(value, { today });
  if (!before) return { text: `Ends ${day(after)}`, tone: "same" };
  if (!after) return { text: `Ends ${day(before)} → no open steps`, tone: "earlier" };
  if (before === after) return { text: `Ends ${day(before)} (no change)`, tone: "same" };
  const shift = answer.end_shift ?? 0;
  const words = shift ? ` (${shift > 0 ? "+" : "−"}${plural(Math.abs(shift), "working day")})` : "";
  return { text: `Ends ${day(before)} → ${day(after)}${words}`, tone: shift > 0 ? "later" : shift < 0 ? "earlier" : "same" };
}

export function addedText(answer, phase) {
  return `${plural(answer?.new?.length ?? answer?.stories ?? 0, "story", "stories")} added to ${phase}`;
}

export function appliedText(answer, removeMissing) {
  const parts = [`${answer?.new?.length ?? 0} added`, `${answer?.changed?.length ?? 0} changed`];
  if (removeMissing) parts.push(`${answer?.removed ?? 0} removed`);
  return parts.join(", ");
}

export function nextNumber(codes) {
  const numbers = codes.map((code) => /^US(\d+)$/i.exec(String(code ?? "").trim())?.[1]).filter(Boolean).map(Number);
  return Math.max(0, ...numbers) + 1;
}

export function promptNumber(nextCode, codes) {
  const given = /^US(\d+)$/i.exec(String(nextCode ?? "").trim())?.[1];
  return given ? Number(given) : nextNumber(codes);
}

export function aiPrompt(project, steps, who, n = 1) {
  const title = typeof project === "string" ? project : project?.title ?? "";
  return [
    `Write the user stories for "${title}".`,
    "",
    "Give them in priority order, most important first, in exactly this format, one",
    "block per story and nothing else:",
    "",
    "## US1 · <short title>",
    "As a <who>, I want <what>, so that <why>.",
    "Criteria:",
    "- <a testable acceptance criterion>",
    ...steps.map((step) => `${step}: <whole working days> d · <who>`),
    "Waits for: <story IDs, comma-separated, or —>",
    "",
    `Steps, in this order: ${steps.join(", ")}.`,
    `Who is one of: ${who.join(", ")}.`,
    `Number the stories US${n}, US${n + 1}, … and use each ID once.`,
    "Keep stories small: no step longer than 10 days.",
    "",
    "The build:",
    "<describe it here>",
  ].join("\n");
}
