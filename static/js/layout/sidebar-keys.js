// THE key table of the main window's sidebar links (layout/sidebar-links.js). Their key
// handling and any help listing both read it; nothing else binds keys there. h does nothing
// there: it is how the focus came in. Keys with Ctrl, Alt or Cmd held are left to the browser,
// and Tab moves the focus on, as everywhere. (The note window's sidebar is the tree:
// notes/tree-keys.js.)
import { keyReader } from "../ui/key-sequence.js";

export const SIDEBAR_KEYS = [
  { keys: ["j", "ArrowDown"], action: "next", help: "next link", hint: "move", label: "j k" },
  { keys: ["k", "ArrowUp"], action: "previous", help: "previous link" },
  { keys: ["gg", "Home"], action: "first", help: "first link (Today)" },
  { keys: ["G", "End"], action: "last", help: "last link (Trash)" },
  { keys: ["Enter"], action: "open", help: "open the link's page", hint: "open" },
  { keys: ["l"], action: "back", help: "back to the page, on the row it had, without opening anything", hint: "back to the page" },
  { keys: ["Escape"], action: "leave", help: "leave the sidebar (to the page shown)" },
];

const read = keyReader(SIDEBAR_KEYS);

/** The action a keydown means on the links ("pending" partway through gg), or null. */
export function sidebarAction(event) {
  return read(event);
}
