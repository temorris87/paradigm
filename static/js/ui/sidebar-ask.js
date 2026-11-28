// h past a page's left edge: the page asks for the window's sidebar, and whoever holds one
// (main.js: the main window's links) takes the focus there. A page knows nothing about the
// sidebar; with no one listening (the note window), the key does nothing.
//
//   askForSidebar(node)   from the page's focused part: a "pd-sidebar" event bubbling up
//   SIDEBAR_EVENT         its name, for the listener

export const SIDEBAR_EVENT = "pd-sidebar";

export function askForSidebar(node) {
  node?.dispatchEvent(new CustomEvent(SIDEBAR_EVENT, { bubbles: true }));
}
