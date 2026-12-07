// The notes marker on a task's row (spec 106): a task whose notes aren't blank shows the icon
// set's document glyph after its title, so a done task holding a work log stands out from an
// empty one. Dashboard task rows (hubs/hub-panel.js), Today's Up Next, History's Done rows and
// the Week tray draw it; subtask lines, the task page and the palette don't.
//
//   hasNotes(task)    whether its notes hold more than spaces and newlines (pure)
//   notesMarker()     a new <span class="notes-marker" title="Has notes">: the 14 px glyph
//                     (aria-hidden) and "has notes" for screen readers; not a link or a
//                     button, so it takes no focus (ui.css .notes-marker)
import { icon } from "../ui/icons.js";

export const NOTES_TIP = "Has notes";

export function hasNotes(task) {
  return typeof task?.notes === "string" && task.notes.trim() !== "";
}

export function notesMarker() {
  const marker = document.createElement("span");
  marker.className = "notes-marker";
  marker.title = NOTES_TIP;
  const label = document.createElement("span");
  label.className = "notes-marker__label";
  label.textContent = "has notes";
  marker.append(icon("notes", { size: 14 }), label);
  return marker;
}
