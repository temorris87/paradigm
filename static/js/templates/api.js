// The note templates endpoints (paradigm/api/templates.py). A template's title and text are
// its note's: notesApi renames and saves them. Every template lives under the Templates area.
import { call } from "../notes/api.js";

export const templatesApi = {
  // -> { note }, made under the Templates area
  create: (title, body = "") => call("/api/template/create", { payload: { title, body } }),
  // -> { id, title }: the area that holds every text and plan template
  area: () => call("/api/template/area"),
};
