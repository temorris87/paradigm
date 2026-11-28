// Whether the key-hint bar at the foot of each window shows (Settings > Key hints). Off unless
// switched on; kept per browser in localStorage "paradigm.keyHints" ("on" / "off"). Storage
// can be off or throw (a locked-down profile): then the bar stays off and the switch still
// works for this window. Pure apart from storage and the one attribute it sets.
//
//   keyHintsOn(storage)                  true only for a stored "on"
//   setKeyHints(on, storage)             stores it and tells this window's listeners
//   applyKeyHints(on, root)              <html data-key-hints="on|off">: the CSS hides the bar
//                                        (key-hints.css) and collapses its row (base.css)
//   followKeyHints({ win, root, storage })   applies it now and on every change: this
//                                        window's setKeyHints, the other window's (its
//                                        "storage" event); returns a function that stops
export const KEY_HINTS_KEY = "paradigm.keyHints";

const listeners = new Set();

export function keyHintsOn(storage = globalThis.localStorage) {
  try {
    return storage?.getItem(KEY_HINTS_KEY) === "on";
  } catch {
    return false;
  }
}

export function setKeyHints(on, storage = globalThis.localStorage) {
  try {
    storage?.setItem(KEY_HINTS_KEY, on ? "on" : "off");
  } catch {
    // Not kept past this page; this window still follows it.
  }
  for (const listener of listeners) listener(Boolean(on));
}

export function applyKeyHints(on, root = globalThis.document?.documentElement) {
  if (root) root.dataset.keyHints = on ? "on" : "off";
}

export function followKeyHints({ win = globalThis.window, root, storage = globalThis.localStorage } = {}) {
  const apply = (on) => applyKeyHints(on, root);
  apply(keyHintsOn(storage));
  listeners.add(apply);
  // The other window's change ("storage" fires only in the windows that didn't make it); a
  // null key is the whole storage cleared, which means off.
  const onStorage = (event) => {
    if (event.key === KEY_HINTS_KEY || event.key === null) apply(keyHintsOn(storage));
  };
  win?.addEventListener?.("storage", onStorage);
  return () => {
    listeners.delete(apply);
    win?.removeEventListener?.("storage", onStorage);
  };
}
