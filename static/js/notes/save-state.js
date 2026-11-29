// The note window's save state, on its top bar (spec 054): Saved · Saving… · Unsaved ·
// Offline · Not saved · Changed elsewhere.
//
//   saveStateOf({ dirty, saving, failed, offline, conflict })   -> { key, text } (pure)
//   drawSaveState(node, state)

export function saveStateOf({ dirty = false, saving = false, failed = false, offline = false, conflict = false }) {
  if (conflict) return { key: "failed", text: "Changed elsewhere" };
  if (saving) return { key: "saving", text: "Saving…" };
  if (offline && dirty) return { key: "offline", text: "Offline · kept here" };
  if (offline) return { key: "offline", text: "Offline" };
  if (failed && dirty) return { key: "failed", text: "Not saved" };
  if (dirty) return { key: "unsaved", text: "Unsaved" };
  return { key: "saved", text: "Saved" };
}

export function drawSaveState(node, state) {
  if (!node) return;
  node.className = `topbar__save topbar__save--${state.key}`;
  node.textContent = `● ${state.text}`;
}
