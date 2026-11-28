// Settings > Key hints (spec 048): the bar is off unless "on" is stored, storage that throws
// leaves it off, and both windows follow a change at once.
import { KEY_HINTS_KEY, applyKeyHints, followKeyHints, keyHintsOn, setKeyHints } from "../../static/js/ui/key-hints-pref.js";
import { assertEqual, test } from "./harness.js";

function fakeStorage(values = {}) {
  const map = new Map(Object.entries(values));
  return { getItem: (key) => (map.has(key) ? map.get(key) : null), setItem: (key, value) => map.set(key, String(value)), map };
}

const broken = { getItem() { throw new Error("storage off"); }, setItem() { throw new Error("storage off"); } };

test("key hints pref: off unless 'on' is stored", () => {
  assertEqual(KEY_HINTS_KEY, "paradigm.keyHints");
  assertEqual(keyHintsOn(fakeStorage()), false, "missing: off");
  assertEqual(keyHintsOn(fakeStorage({ [KEY_HINTS_KEY]: "off" })), false);
  assertEqual(keyHintsOn(fakeStorage({ [KEY_HINTS_KEY]: "yes" })), false, "anything else: off");
  assertEqual(keyHintsOn(fakeStorage({ [KEY_HINTS_KEY]: "on" })), true);
  assertEqual(keyHintsOn(null), false, "no storage at all");
});

test("key hints pref: set stores 'on' / 'off'; storage that throws is guarded", () => {
  const storage = fakeStorage();
  setKeyHints(true, storage);
  assertEqual(storage.map.get(KEY_HINTS_KEY), "on");
  setKeyHints(false, storage);
  assertEqual(storage.map.get(KEY_HINTS_KEY), "off");
  assertEqual(keyHintsOn(broken), false, "a read that throws: off");
  setKeyHints(true, broken);
});

test("key hints pref: the attribute the CSS reads", () => {
  const root = document.createElement("div");
  applyKeyHints(true, root);
  assertEqual(root.dataset.keyHints, "on");
  applyKeyHints(false, root);
  assertEqual(root.dataset.keyHints, "off");
});

test("key hints pref: this window follows its own change, the other its storage event", () => {
  const storage = fakeStorage();
  const root = document.createElement("div");
  const win = new EventTarget();
  const stop = followKeyHints({ win, root, storage });
  try {
    assertEqual(root.dataset.keyHints, "off", "applied at once: off by default");
    setKeyHints(true, storage);
    assertEqual(root.dataset.keyHints, "on", "the window that changed it");
    storage.map.set(KEY_HINTS_KEY, "off");
    const other = new Event("storage");
    other.key = "paradigm.noteWindow";
    win.dispatchEvent(other);
    assertEqual(root.dataset.keyHints, "on", "another key's change is not this one");
    const change = new Event("storage");
    change.key = KEY_HINTS_KEY;
    win.dispatchEvent(change);
    assertEqual(root.dataset.keyHints, "off", "the other window's change");
  } finally {
    stop();
  }
  setKeyHints(true, storage);
  assertEqual(root.dataset.keyHints, "off", "stopped: no longer follows");
});
