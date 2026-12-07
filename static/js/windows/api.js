// The windows' one route (paradigm/api/windows.py, spec 110).
import { call } from "../notes/api.js";

export const windowsApi = {
  // The server finds or makes the Inbox's "Notepad" note and opens it in a second app window.
  // -> { id, opened } (opened false in --tab mode or when no app-window browser started);
  // 429 { error: "already opening" } within 10 s of the last call.
  notepad: () => call("/api/window/notepad", { payload: {} }),
};
