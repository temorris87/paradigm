// The note window's \ menu on screen: its groups of lines (leader-menu.js) just under the
// cursor's line, left-aligned near the cursor, and its keys while it is open.
//
//   const menu = openLeaderMenu(groups, rect, { choose(line), close(), stray?(key) })
//   menu.close()        closes it with nothing done (close() is called)
//   stray               a host's say on a plain key with no line: it closes the menu and is
//                       called in place of close() (a task's notes' \t \q \d \u, 108)
//
// The focus stays in the editor (its cursor stays drawn): the menu takes the keys before
// anyone else, on the window in the capture phase. A line's key runs it at once (choose); j k
// or the arrows move the highlight and Enter runs it; Esc, \ again or a key with no line
// closes it (close). Keys with Ctrl, Alt or Cmd held, and Tab, close it too and are left to the
// browser. A click on a line runs it; a click outside, or the window losing the focus, closes
// it. Only one is open at a time.
import { element } from "../ui/dom.js";
import { uiAction } from "../ui/ui-keys.js";
import { lineForKey, menuLines } from "./leader-menu.js";

const MODIFIERS = new Set(["Shift", "Control", "Alt", "Meta", "CapsLock", "AltGraph", "Fn", "OS"]);
const GAP = 2;
const EDGE = 4;

let current = null;

export function openLeaderMenu(groups, rect, { choose, close, stray = null }) {
  current?.close();
  current = new LeaderMenuView(groups, rect, { choose, close, stray });
  return current;
}

/** The open menu, or null (for tests). */
export function openedLeaderMenu() {
  return current;
}

class LeaderMenuView {
  constructor(groups, rect, { choose, close, stray }) {
    this.groups = groups;
    this.lines = menuLines(groups);
    this.onChoose = choose;
    this.onClose = close;
    this.onStray = stray;
    this.active = 0;
    this.rows = [];
    this.node = this.draw();
    document.body.append(this.node);
    this.place(rect);
    this.mark();
    this.onKey = (event) => this.key(event);
    this.onPointer = (event) => {
      if (!this.node.contains(event.target)) this.close();
    };
    this.onBlur = () => this.close();
    // Only a real move of the mouse takes the highlight: the menu opening under a resting
    // pointer fires pointerenter (and a still pointermove) on whatever line is there, which
    // would start j k Enter from that line instead of the first.
    this.node.addEventListener("pointermove", (event) => this.hover(event));
    window.addEventListener("keydown", this.onKey, true);
    document.addEventListener("pointerdown", this.onPointer, true);
    window.addEventListener("blur", this.onBlur);
  }

  draw() {
    const node = element("div", "leader-menu");
    node.setAttribute("role", "menu");
    node.setAttribute("aria-label", "Commands");
    for (const group of this.groups) {
      const block = element("div", "leader-menu__group");
      block.setAttribute("role", "group");
      const head = element("div", "leader-menu__head", group.label);
      block.setAttribute("aria-label", group.label);
      block.append(head);
      for (const line of group.lines) block.append(this.row(line));
      node.append(block);
    }
    node.append(element("div", "leader-menu__foot", "type a key · j k Enter · Esc closes"));
    return node;
  }

  row(line) {
    const row = element("div", "leader-menu__line");
    row.setAttribute("role", "menuitem");
    row.dataset.key = line.key;
    row.append(element("kbd", "key leader-menu__key", line.key), element("span", "leader-menu__words", line.words),
      element("span", "leader-menu__command", line.command));
    // The editor keeps the focus: a press here must not take it away.
    row.addEventListener("mousedown", (event) => event.preventDefault());
    row.addEventListener("click", () => this.choose(line));
    this.rows.push(row);
    return row;
  }

  hover(event) {
    if (!event.movementX && !event.movementY) return;
    const row = event.target.closest?.(".leader-menu__line");
    const index = this.rows.indexOf(row);
    if (index < 0 || index === this.active) return;
    this.active = index;
    this.mark();
  }

  // Under the cursor's line, at its left; above it when there is no room below. When it fits
  // on neither side it goes on the roomier one, cut to that room (it scrolls), so it never
  // covers the cursor's line.
  place(rect) {
    const box = rect ?? { left: EDGE, top: EDGE, bottom: EDGE };
    const width = this.node.offsetWidth;
    const height = this.node.offsetHeight;
    const left = Math.max(EDGE, Math.min(box.left, window.innerWidth - width - EDGE));
    const below = box.bottom + GAP;
    const roomBelow = window.innerHeight - EDGE - below;
    const roomAbove = box.top - GAP - EDGE;
    let top = below;
    if (height > roomBelow) {
      if (height <= roomAbove) top = box.top - height - GAP;
      else if (roomAbove > roomBelow) {
        top = EDGE;
        this.node.style.setProperty("max-height", `${Math.max(0, roomAbove)}px`);
      } else {
        this.node.style.setProperty("max-height", `${Math.max(0, roomBelow)}px`);
      }
    }
    // CSSOM, not a style="" attribute: the CSP allows this one.
    this.node.style.setProperty("left", `${left}px`);
    this.node.style.setProperty("top", `${top}px`);
  }

  mark() {
    this.rows.forEach((row, index) => row.setAttribute("aria-selected", String(index === this.active)));
  }

  key(event) {
    if (MODIFIERS.has(event.key) || event.isComposing) return;
    event.stopPropagation();
    if (event.ctrlKey || event.altKey || event.metaKey || event.key === "Tab") {
      this.close();
      return;
    }
    event.preventDefault();
    const line = lineForKey(this.groups, event.key);
    if (line) return this.choose(line);
    const action = uiAction(event, "leader");
    switch (action) {
      case "next": return this.move(1);
      case "previous": return this.move(-1);
      case "choose": return this.choose(this.lines[this.active]);
      default: return action || !this.onStray || event.key.length !== 1 ? this.close() : this.strayKey(event.key);
    }
  }

  strayKey(key) {
    if (this.end()) this.onStray(key);
  }

  move(step) {
    this.active = Math.max(0, Math.min(this.lines.length - 1, this.active + step));
    this.mark();
    this.rows[this.active]?.scrollIntoView?.({ block: "nearest" });
  }

  choose(line) {
    if (!line || !this.end()) return;
    this.onChoose(line);
  }

  close() {
    if (this.end()) this.onClose();
  }

  // Takes it off the screen once; false when it was gone already.
  end() {
    if (current !== this) return false;
    current = null;
    window.removeEventListener("keydown", this.onKey, true);
    document.removeEventListener("pointerdown", this.onPointer, true);
    window.removeEventListener("blur", this.onBlur);
    this.node.remove();
    return true;
  }
}
