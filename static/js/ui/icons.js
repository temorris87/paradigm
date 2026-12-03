// THE small line icons drawn from code (spec 074): the top bar's style (24 viewBox, no fill,
// currentColor strokes 2 wide, round caps and joins), inline, so no file or font is fetched.
// The task tabs use them, and so do a dashboard's tabbed cards (spec 078): meeting, decision,
// question, people, notes, files, projects, portfolio, status; a person's page (spec 088): all
// (the All task tab), backlinks.
//
//   ICONS                           { late, follow, week, later, undated, question, meeting,
//                                   decision, people, notes, files, projects, portfolio,
//                                   status, all, backlinks }: each a whole <svg> string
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
  // A speech bubble.
  meeting: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  // A signpost.
  decision: '<line x1="12" y1="3" x2="12" y2="21"/><path d="M5 6h12l3 3-3 3H5z"/>',
  people: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/>'
    + '<path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  // The top bar's page and folder.
  notes: '<path d="M6 2.5h8l4.5 4.5v14.5h-12.5z"/><path d="M14 2.5v4.5h4.5M9 12.5h6M9 16.5h6"/>',
  // A paper clip.
  files: '<path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"/>',
  projects: '<path d="M3 7.5a1.5 1.5 0 0 1 1.5-1.5h4.5l2 2h8.5a1.5 1.5 0 0 1 1.5 1.5v9a1.5 1.5 0 0 1-1.5 1.5h-15a1.5 1.5 0 0 1-1.5-1.5z"/>',
  // Bars across time.
  portfolio: '<line x1="4" y1="6" x2="14" y2="6"/><line x1="8" y1="12" x2="20" y2="12"/><line x1="6" y1="18" x2="16" y2="18"/>',
  // A pulse line.
  status: '<polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>',
  // A list: every task, whatever its group.
  all: '<line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/>'
    + '<line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/>',
  // Two chain links: the notes that link here.
  backlinks: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/>'
    + '<path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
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
