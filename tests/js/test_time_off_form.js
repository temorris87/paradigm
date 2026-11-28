// Settings' Time off and sick time add row (spec 046): Kind, From, To, Hours and Note drawn
// with the real stylesheets, one height and one bottom edge, each at its width, in either theme
// and in a card narrow enough to wrap.
import { TimeSettings } from "../../static/js/timesheet/time-settings.js";
import { assertTrue, test } from "./harness.js";

const SHEETS = ["tokens.css", "themes/nord-light.css", "themes/nord-dark.css", "settings.css", "timesheet.css"]
  .map((name) => new URL(`../../static/css/${name}`, import.meta.url).href);
const WIDTHS = { "timeoff-kind": 120, "timeoff-first": 130, "timeoff-last": 130, "timeoff-hours": 100, "timeoff-note": 170 };

/** An iframe of the given width holding one Settings card, so :root's tokens and the theme's
 * [data-theme] apply as in the app and never touch the test page. */
async function cardFrame(width) {
  const frame = document.createElement("iframe");
  frame.style.cssText = `width: ${width}px; height: 600px; border: 0;`;
  const links = SHEETS.map((href) => `<link rel="stylesheet" href="${href}">`).join("");
  frame.srcdoc = `<!DOCTYPE html><html lang="en" data-theme="nord-light"><head>${links}</head>`
    + `<body><div class="settings-view"><section class="settings-card"><div class="settings-card__body"></div></section></div></body></html>`;
  const loaded = new Promise((resolve) => frame.addEventListener("load", resolve, { once: true }));
  document.body.append(frame);
  await loaded;
  return frame;
}

async function withForm(width, check) {
  const frame = await cardFrame(width);
  try {
    const parts = new TimeSettings({ api: {}, today: () => new Date(2026, 10, 28, 10, 0), run: () => {} });
    parts.draw({ settings: {}, holidays: [], upcoming: [], time_off: [] });
    const doc = frame.contentDocument;
    doc.querySelector(".settings-card__body").append(doc.adoptNode(parts.nodes.timeOff));
    const controls = Object.keys(WIDTHS).map((key) => doc.querySelector(`[data-focus-key="${key}"]`));
    assertTrue(controls.every(Boolean), "every field is drawn");
    await check({ doc, controls, frame });
  } finally {
    frame.remove();
  }
}

function sameHeightAndWidths(controls, label) {
  const boxes = controls.map((control) => control.getBoundingClientRect());
  const heights = boxes.map((box) => box.height);
  assertTrue(Math.max(...heights) - Math.min(...heights) <= 1, `${label}: one height, got ${heights.join()}`);
  assertTrue(Math.abs(heights[0] - 33) <= 1, `${label}: 33 px high, got ${heights[0]}`);
  controls.forEach((control, at) => {
    const want = WIDTHS[control.dataset.focusKey];
    assertTrue(Math.abs(boxes[at].width - want) <= 1, `${label}: ${control.dataset.focusKey} ${want} px wide, got ${boxes[at].width}`);
  });
  // Fields on one line share their bottom edge: a line's bottoms are within 1 px of each other.
  const lines = [];
  for (const box of boxes) {
    const line = lines.find((bottoms) => Math.abs(bottoms[0] - box.bottom) <= 1);
    if (line) line.push(box.bottom);
    else lines.push([box.bottom]);
  }
  const lineGap = Math.min(...lines.map((line) => line[0])) + 30;
  assertTrue(lines.length === 1 || lines.slice(1).every((line) => line[0] > lineGap), `${label}: bottoms line up, got ${boxes.map((box) => box.bottom).join()}`);
  return lines.length;
}

test("time off form: every field one height, its width, one bottom edge, in both themes", () => withForm(960, ({ doc, controls }) => {
  assertTrue(sameHeightAndWidths(controls, "light") === 1, "a wide card holds the row on one line");
  doc.documentElement.dataset.theme = "nord-dark";
  sameHeightAndWidths(controls, "dark");
  const styles = controls.map((control) => doc.defaultView.getComputedStyle(control));
  for (const property of ["fontFamily", "fontSize", "borderTopWidth", "borderTopColor", "borderTopLeftRadius", "paddingLeft", "backgroundColor"]) {
    assertTrue(new Set(styles.map((style) => style[property])).size === 1, `one ${property}: ${styles.map((style) => style[property]).join(" | ")}`);
  }
}));

test("time off form: a narrow card wraps whole fields, none squashed", () => withForm(560, ({ controls }) => {
  assertTrue(sameHeightAndWidths(controls, "narrow") > 1, "the row wraps");
}));

test("time off form: Kind keeps its native arrow and its text whole", () => withForm(960, ({ doc, controls }) => {
  const kind = controls[0];
  const style = doc.defaultView.getComputedStyle(kind);
  assertTrue(style.appearance !== "none", `the native arrow stays: appearance ${style.appearance}`);
  const context = document.createElement("canvas").getContext("2d");
  context.font = `${style.fontSize} ${style.fontFamily}`;
  const longest = Math.max(...[...kind.options].map((option) => context.measureText(option.text).width));
  // Room for the text: the box less its padding and about 24 px for the arrow.
  const room = kind.getBoundingClientRect().width - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) - 24;
  assertTrue(longest <= room, `"Time off" fits: ${longest} px in ${room} px`);
}));
