// THE small line icons drawn from code (spec 074): the top bar's style (24 viewBox, no fill,
// currentColor strokes 2 wide, round caps and joins), inline, so no file or font is fetched.
// The task tabs use them; the decisions and questions tabs will too.
//
//   ICONS                           { late, follow, week, later, undated, question }: each a
//                                   whole <svg> string
//   icon(name, { size }?)           a new <svg class="icon icon--NAME"> element, size px square
//                                   (16 by default), hidden from screen readers (its control
//                                   names itself); null for an unknown name
const WEEK = '<rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/>'
  + '<line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>';

const SHAPES = Object.freeze({
  late: '<circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>',
  follow: '<polyline points="9 17 4 12 9 7"/><path d="M20 18v-2a4 4 0 0 0-4-4H4"/>',
  week: WEEK,
  later: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
  undated: `${WEEK}<line x1="9" y1="15" x2="15" y2="15"/>`,
  question: '<circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
});

const SVG_NS = "http://www.w3.org/2000/svg";

export const ICONS = Object.freeze(Object.fromEntries(Object.entries(SHAPES).map(([name, shapes]) => [name,
  `<svg xmlns="${SVG_NS}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" `
  + `stroke-linecap="round" stroke-linejoin="round">${shapes}</svg>`])));

export function icon(name, { size = 16 } = {}) {
  if (!Object.hasOwn(ICONS, name)) return null;
  // The strings are this module's own constants, never user text: parsing them is safe.
  const doc = new DOMParser().parseFromString(ICONS[name], "image/svg+xml");
  const svg = document.importNode(doc.documentElement, true);
  svg.setAttribute("class", `icon icon--${name}`);
  svg.setAttribute("width", String(size));
  svg.setAttribute("height", String(size));
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  return svg;
}
