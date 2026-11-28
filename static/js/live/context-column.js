// The Live page's context column (spec 049), in the sidebar's place while Live shows: drawn
// from live-context.js's model. Its ON THIS NOTE entries are buttons: a click hands the entry
// to onPick (the page scrolls to it).
//
//   const column = new ContextColumn(aside, { onPick(entry) })
//   column.show(context, currentKey)   context: liveContext(); currentKey: the marked entry
//   column.clear()                     nothing (no note in the note window)
export const FOOT_TEXT = "The marked heading follows the caret in the note window.";

export class ContextColumn {
  constructor(root, { onPick = () => {} } = {}) {
    this.root = root;
    this.onPick = onPick;
    this.root.setAttribute("aria-label", "This note");
    this.kind = element("p", "live-context__kind");
    this.title = element("h2", "live-context__title");
    this.hub = element("p", "live-context__hub");
    this.facts = element("div", "live-context__facts");
    this.tocHead = element("h3", "live-context__toc-head", "On this note");
    this.toc = element("ul", "live-context__toc");
    this.tocHead.id = "live-context-toc";
    this.toc.setAttribute("aria-labelledby", this.tocHead.id);
    // Only under a list: with no headings there is no mark to follow the caret (check 5).
    this.foot = element("p", "live-context__foot", FOOT_TEXT);
    this.foot.hidden = true;
    this.root.replaceChildren(this.kind, this.title, this.hub, this.facts, this.tocHead, this.toc, this.foot);
    this.drawn = "";
    this.buttons = new Map(); // entry key -> its button
  }

  show(context, currentKey) {
    // A keystroke mostly moves the mark only: the rest is drawn again when it changes.
    const key = JSON.stringify({ ...context, toc: context.toc.map(({ key: each, depth, text }) => [each, depth, text]) });
    if (key !== this.drawn) {
      this.drawn = key;
      this.draw(context);
    }
    for (const [each, button] of this.buttons) {
      if (each === currentKey) button.setAttribute("aria-current", "location");
      else button.removeAttribute("aria-current");
    }
  }

  clear() {
    this.drawn = "";
    this.buttons.clear();
    for (const node of [this.kind, this.title, this.hub, this.facts, this.toc]) node.replaceChildren();
    this.foot.hidden = true;
  }

  draw(context) {
    this.kind.textContent = context.kind;
    this.title.textContent = context.title;
    this.hub.hidden = !context.hub;
    if (context.hub) {
      const dot = element("span", `live-context__dot health--${context.hub.key}`);
      dot.setAttribute("aria-hidden", "true");
      this.hub.replaceChildren(dot, element("span", "live-context__hub-name", context.hub.title),
        element("span", "live-context__hub-word", ` · ${context.hub.word}`));
    }
    this.facts.hidden = !context.facts.length;
    this.facts.replaceChildren(...context.facts.map((fact) => {
      const line = element("p", "live-context__fact");
      if (fact.label) line.append(element("span", "live-context__fact-label", fact.label), " ");
      line.append(fact.text);
      return line;
    }));
    const entries = context.toc;
    this.tocHead.hidden = !entries.length;
    this.toc.hidden = !entries.length;
    this.foot.hidden = !entries.length;
    this.buttons.clear();
    this.toc.replaceChildren(...entries.map((entry) => {
      const item = element("li", "live-context__item");
      const button = element("button", `live-context__entry live-context__entry--depth-${Math.min(entry.depth, 3)}`, entry.text);
      button.type = "button";
      button.addEventListener("click", () => this.onPick(entry));
      this.buttons.set(entry.key, button);
      item.append(button);
      return item;
    }));
  }
}

function element(tag, className, text = "") {
  const node = document.createElement(tag);
  node.className = className;
  if (text) node.textContent = text;
  return node;
}
