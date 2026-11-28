// Live's context column (spec 049): the headings (levels, fences skipped, the renderer's ids),
// the cursor's heading, the kind, hub and meeting facts (static/js/live/live-context.js); the
// column on the Live page; the navigator switched off while Live shows, and back on leaving.
import { AGREED_KEY, currentEntry, headingsOf, hubLine, kindLabel, liveContext, meetingFacts, tocEntries }
  from "../../static/js/live/live-context.js";
import { LivePage, NO_SIDEBAR } from "../../static/js/live/live-page.js";
import { ContextColumn, FOOT_TEXT } from "../../static/js/live/context-column.js";
import { Navigator } from "../../static/js/layout/navigator.js";
import { Meetings } from "../../static/js/meetings/meetings-model.js";
import { PageViews } from "../../static/js/notes/page-views.js";
import { NoteTree } from "../../static/js/notes/tree-model.js";
import { StatusLogs } from "../../static/js/status/status-model.js";
import { renderMarkdown } from "../../static/js/markdown/index.js";
import { assertEqual, assertTrue, test } from "./harness.js";

const TODAY = "2026-11-28";
const json = (value) => JSON.stringify(value);

test("live context: headings H1 to H3 in order, with their levels and lines", () => {
  const text = "# Plan\n\ntext\n\n## Scope\n\n### Edge cases\n\n#### Too deep\n\nSetext\n------";
  const found = headingsOf(text);
  assertEqual(json(found.map((each) => [each.level, each.text, each.line])),
    json([[1, "Plan", 0], [2, "Scope", 4], [3, "Edge cases", 6], [2, "Setext", 10]]));
});

test("live context: a # line in a code fence is not a heading", () => {
  const found = headingsOf("## Real\n\n```\n# not a heading\n```\n\n## Also real");
  assertEqual(json(found.map((each) => each.text)), json(["Real", "Also real"]));
});

test("live context: the ids are the renderer's, repeats numbered, markup left out", () => {
  const text = "## Actions\n\n## **Bold** step\n\n## Actions";
  const ids = headingsOf(text).map((each) => each.id);
  assertEqual(json(ids), json(["actions", "bold-step", "actions-1"]));
  const html = renderMarkdown(text, { idPrefix: "x-" });
  for (const id of ids) assertTrue(html.includes(`id="x-${id}"`), id);
  assertEqual(headingsOf(text)[1].text, "Bold step");
});

test("live context: a note's headings, H3 indented under H2, shallowest at the top", () => {
  const entries = tocEntries([{ name: "body", label: "Notes", text: "## One\n\n### Inner\n\n## Two" }]);
  assertEqual(json(entries.map((each) => [each.text, each.depth])), json([["One", 0], ["Inner", 1], ["Two", 0]]));
  assertEqual(tocEntries([{ name: "body", label: "Notes", text: "just text" }]).length, 0, "no headings: no list");
});

test("live context: a meeting's Agenda and Notes come first, their headings inside, then Agreed", () => {
  const entries = tocEntries([
    { name: "agenda", label: "Agenda", text: "## Status\n\n### Risks" },
    { name: "body", label: "Notes", text: "notes\n\n## Decisions" },
  ], { meeting: true });
  assertEqual(json(entries.map((each) => [each.text, each.depth])),
    json([["Agenda", 0], ["Status", 1], ["Risks", 2], ["Notes", 0], ["Decisions", 1], ["Agreed in this meeting", 0]]));
  assertEqual(entries.at(-1).key, AGREED_KEY);
});

test("live context: the marked entry is the last heading at or above the cursor's line", () => {
  const entries = tocEntries([
    { name: "agenda", label: "Agenda", text: "intro\n## Status\nline\n## Next" },
    { name: "body", label: "Notes", text: "## Decisions\ntext" },
  ], { meeting: true });
  assertEqual(currentEntry(entries, "agenda", 0), "field:agenda", "above the first heading: the field");
  assertEqual(currentEntry(entries, "agenda", 2), "agenda:status");
  assertEqual(currentEntry(entries, "agenda", 3), "agenda:next");
  assertEqual(currentEntry(entries, "body", 1), "body:decisions");
  const plain = tocEntries([{ name: "body", label: "Notes", text: "intro\n## One" }]);
  assertEqual(currentEntry(plain, "body", 0), null, "a note above its first heading: none");
});

test("live context: the kind's word, a note with none a Note", () => {
  assertEqual(kindLabel("meeting"), "Meeting");
  assertEqual(kindLabel("project"), "Project");
  assertEqual(kindLabel(""), "Note");
  assertEqual(kindLabel(undefined), "Note");
});

test("live context: the hub with its health word; no hub, none", () => {
  const tree = new NoteTree([
    { id: 1, parent_id: null, title: "Customer portal v2", kind: "project" },
    { id: 2, parent_id: 1, title: "Kickoff", kind: "meeting" },
    { id: 3, parent_id: null, title: "Loose", kind: "" },
  ]);
  const logs = new StatusLogs([{ id: 1, note_id: 1, day: TODAY, health: "on_track", text: "fine" }]);
  assertEqual(json(hubLine(tree, logs, 2, TODAY)), json({ id: 1, title: "Customer portal v2", key: "on_track", word: "on track" }));
  assertEqual(hubLine(tree, new StatusLogs(), 2, TODAY).word, "no status yet");
  assertEqual(hubLine(tree, logs, 3, TODAY), null);
});

test("live context: a meeting's day and time, then who is in it", () => {
  assertEqual(json(meetingFacts({ day: "2026-12-02", time: "13:00", end_time: "14:00" }, ["Ann Example", "Bo Sample"])),
    json([{ text: "Wed 2 Dec · 13:00–14:00" }, { label: "With", text: "Ann Example, Bo Sample" }]));
  assertEqual(json(meetingFacts({ day: "", time: "", end_time: "" }, [])), json([]));
});

test("live context: the whole model for a meeting and for a plain note", () => {
  const tree = new NoteTree([
    { id: 1, parent_id: null, title: "Acme", kind: "project" },
    { id: 2, parent_id: 1, title: "Kickoff", kind: "meeting" },
    { id: 5, parent_id: null, title: "Ann Example", kind: "person" },
    { id: 6, parent_id: 1, title: "Plain", kind: "" },
  ]);
  const meetings = new Meetings([{ id: 2, day: "2026-12-02", time: "13:00", end_time: "14:00", attendees: [5] }]);
  const state = { id: 2, title: "Kickoff", kind: "meeting", fields: [{ name: "body", label: "Notes", text: "## A" }] };
  const context = liveContext(state, { tree, meetings, statusLogs: new StatusLogs(), today: TODAY });
  assertEqual(context.kind, "Meeting");
  assertEqual(context.hub.title, "Acme");
  assertEqual(context.facts.at(-1).text, "Ann Example");
  assertEqual(context.toc.length, 3);
  const plain = liveContext({ id: 6, title: "Plain", kind: "", fields: [{ name: "body", label: "Notes", text: "words" }] },
    { tree, meetings, today: TODAY });
  assertEqual(json([plain.kind, plain.title, plain.hub.title, plain.facts.length, plain.toc.length]), json(["Note", "Plain", "Acme", 0, 0]));
});

function withNavigatorOn(body) {
  const root = document.createElement("div");
  root.innerHTML = `<button class="b">☰</button><div class="bd"></div><nav class="p"></nav>`;
  document.body.append(root);
  const media = Object.assign(new EventTarget(), { matches: true });
  const shown = [];
  const nav = new Navigator({ panel: root.querySelector(".p"), button: root.querySelector(".b"), backdrop: root.querySelector(".bd"),
    onShow: () => shown.push("show"), media });
  try {
    body({ nav, shown, panel: root.querySelector(".p") });
  } finally {
    root.remove();
  }
}

test("navigator: switched off it closes, stays inert and refuses to show; back on it shows", () => withNavigatorOn(({ nav, shown, panel }) => {
  nav.show();
  nav.setOff(NO_SIDEBAR);
  assertTrue(!nav.isOpen, "closed");
  assertTrue(panel.inert, "inert");
  assertEqual(nav.show(), false);
  assertEqual(nav.off, NO_SIDEBAR);
  nav.setOff(null);
  assertEqual(nav.show(), true);
  assertEqual(shown.join(" "), "show show");
}));

test("page views: the page left is told, so Live can give the sidebar back", () => {
  const main = document.createElement("main");
  const calls = [];
  const page = (name) => ({ section: document.createElement("section"), focus() {}, show() {},
    enter: () => calls.push(`enter ${name}`), leave: () => calls.push(`leave ${name}`) });
  const history = { state: null, pushState() {}, replaceState() {}, go: () => false };
  const views = new PageViews({ main, pages: { live: page("live"), home: page("home") }, history, noteUrl: () => "/?note=1" });
  views.show("live", "push");
  views.show("live", "push");
  views.show("home", "push");
  views.hide();
  assertEqual(calls.join(", "), "enter live, leave live, enter home, leave home");
});

function withLive(body) {
  const section = document.createElement("section");
  const aside = document.createElement("aside");
  aside.hidden = true;
  document.body.append(section, aside);
  const offs = [];
  const tree = new NoteTree([
    { id: 1, parent_id: null, title: "Acme", kind: "project" },
    { id: 2, parent_id: 1, title: "Kickoff", kind: "meeting" },
  ]);
  const app = { tree, meetings: new Meetings([{ id: 2, day: "2026-12-02", time: "13:00", end_time: "14:00", attendees: [] }]),
    statusLogs: new StatusLogs(), today: () => TODAY, markdownOptions: () => ({}), guard: () => {},
    navigator: { setOff: (reason) => offs.push(reason) } };
  const page = new LivePage(section, { app: () => app, context: aside });
  try {
    body({ page, section, aside, offs });
  } finally {
    section.remove();
    aside.remove();
  }
}

const meetingLive = (extra = {}) => ({ type: "live", id: 2, title: "Kickoff", kind: "meeting", crumbs: ["Projects", "Acme"],
  fields: [{ name: "agenda", label: "Agenda", text: "## Status\n\n### Risks", highlights: [] },
    { name: "body", label: "Notes", text: "## Decisions\n\ntext", highlights: [] }],
  active: "agenda", line: 2, col: 0, mode: "insert", trashed: false, captures: [], ...extra });

test("live page: the context column shows the kind, title, hub, facts and the headings", () => withLive(({ page, aside }) => {
  page.receive(meetingLive());
  assertTrue(!aside.hidden, "shown with a note");
  assertEqual(aside.querySelector(".live-context__kind").textContent, "Meeting");
  assertEqual(aside.querySelector(".live-context__title").textContent, "Kickoff");
  assertTrue(aside.querySelector(".live-context__hub").textContent.startsWith("Acme"));
  assertTrue(aside.querySelector(".live-context__facts").textContent.includes("Wed 2 Dec · 13:00–14:00"));
  const entries = [...aside.querySelectorAll(".live-context__entry")].map((each) => each.textContent);
  assertEqual(json(entries), json(["Agenda", "Status", "Risks", "Notes", "Decisions", "Agreed in this meeting"]));
  assertEqual(aside.querySelector("[aria-current]").textContent, "Risks");
}));

test("live page: the mark follows the cursor into another field", () => withLive(({ page, aside }) => {
  page.receive(meetingLive());
  page.receive(meetingLive({ active: "body", line: 2 }));
  const marked = aside.querySelectorAll("[aria-current]");
  assertEqual(marked.length, 1);
  assertEqual(marked[0].textContent, "Decisions");
}));

test("live page: a click on a heading scrolls Live to it", () => withLive(({ page, section, aside }) => {
  page.receive(meetingLive());
  const heading = section.querySelector("#live-body-decisions");
  assertTrue(heading !== null, "the heading has the id the entry looks for");
  let scrolled = null;
  heading.scrollIntoView = () => { scrolled = heading; };
  [...aside.querySelectorAll(".live-context__entry")].find((each) => each.textContent === "Decisions").click();
  assertEqual(scrolled, heading);
}));

test("live page: entering switches the sidebar off, leaving gives it back and hides the column", () => withLive(({ page, aside, offs }) => {
  page.enter();
  page.receive(meetingLive());
  page.leave();
  assertEqual(json(offs), json([NO_SIDEBAR, null]));
  assertTrue(aside.hidden, "the column goes with Live");
}));

test("context column: the foot line shows under ON THIS NOTE only, never on a note with no headings", () => {
  const aside = document.createElement("aside");
  document.body.append(aside);
  try {
    const column = new ContextColumn(aside);
    const foot = aside.querySelector(".live-context__foot");
    assertEqual(foot.textContent, FOOT_TEXT);
    assertTrue(foot.hidden, "nothing drawn yet");
    const plain = { kind: "Note", title: "Plain", hub: null, facts: [], toc: [] };
    column.show(plain, null);
    assertTrue(foot.hidden, "kind, title and hub only (check 5)");
    column.show({ ...plain, toc: [{ key: "body:a", depth: 1, text: "A" }] }, "body:a");
    assertTrue(!foot.hidden, "a list of headings: the mark follows the caret");
    column.clear();
    assertTrue(foot.hidden, "cleared");
  } finally {
    aside.remove();
  }
});
