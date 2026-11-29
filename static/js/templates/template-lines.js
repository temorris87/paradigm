// The text templates' first lines, for the Templates dashboard: the tree has no text, so each
// template's is read once (again when its version changes), and the page drawn again once
// they are in.
//
//   const lines = new TemplateLines({ get: (id) => notesApi.get(id), onLoaded() });
//   lines.load(tree)     -> Map id -> its first lines (templates-model.js previewLines);
//                           asks for the missing ones, onLoaded() when they arrive
import { previewLines, textTemplatesIn } from "./templates-model.js";

export class TemplateLines {
  constructor({ get, onLoaded }) {
    this.get = get;
    this.onLoaded = onLoaded;
    this.lines = new Map();
    this.loaded = new Map();
    this.loading = false;
  }

  load(tree) {
    const wanted = textTemplatesIn(tree).filter((note) => this.loaded.get(note.id) !== note.version);
    if (!wanted.length || this.loading) return this.lines;
    this.loading = true;
    // Marked first: one that fails to load isn't asked for again on every draw.
    for (const note of wanted) this.loaded.set(note.id, note.version);
    Promise.all(wanted.map(async (note) => {
      const full = await this.get(note.id);
      this.lines.set(note.id, previewLines(full.body));
    })).catch(() => {}).finally(() => {
      this.loading = false;
      this.onLoaded();
    });
    return this.lines;
  }
}
