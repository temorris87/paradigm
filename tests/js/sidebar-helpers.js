// The main window's sidebar as main.js wires it, for tests of h and l between a page and the
// links: a page's h (ui/sidebar-ask.js) shows the navigator, whose onShow focuses the links;
// Enter opens a link (openLink), l goes back (backFromSidebar). notes is a fake NotesApp that
// records what it was asked.
//
//   withSidebar(pageRoot, body, { drawer })   body({ links, nav, panel, calls, asked, press })
//     pageRoot: the stand-in for .app__note (where l may give the focus back); drawer: under
//     1400 px; press(key): a keydown on the focused element
import { Navigator } from "../../static/js/layout/navigator.js";
import { SidebarLinks, backFromSidebar, openLink } from "../../static/js/layout/sidebar-links.js";
import { SIDEBAR_EVENT } from "../../static/js/ui/sidebar-ask.js";

export function withSidebar(pageRoot, body, { drawer = false, lit = "today" } = {}) {
  const shell = document.createElement("div");
  shell.innerHTML = `<button class="b">☰</button><div class="bd"></div><nav class="p"></nav>`;
  document.body.append(shell);
  const panel = shell.querySelector(".p");
  const calls = [];
  const asked = [];
  const media = Object.assign(new EventTarget(), { matches: drawer });
  let links = null;
  const nav = new Navigator({ panel, button: shell.querySelector(".b"), backdrop: shell.querySelector(".bd"), media,
    onShow: () => links.focus(), onHide: () => calls.push("refocus") });
  const notes = {
    navigator: { hide: (options) => nav.hide(options) },
    showView: (key, history) => calls.push(`${key}:${history}`),
    calendarCommand: () => calls.push("week"),
  };
  links = new SidebarLinks(panel, { onOpen: (key) => openLink(notes, key), onBack: (to) => backFromSidebar(notes, to, pageRoot),
    onLeave: () => nav.hide() });
  links.draw({ lit });
  // main.js: window.addEventListener(SIDEBAR_EVENT, () => app.navigator.show()).
  const listen = () => {
    asked.push(SIDEBAR_EVENT);
    nav.show();
  };
  window.addEventListener(SIDEBAR_EVENT, listen);
  const press = (key) => document.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
  try {
    return body({ links, nav, panel, calls, asked, press });
  } finally {
    window.removeEventListener(SIDEBAR_EVENT, listen);
    shell.remove();
  }
}
