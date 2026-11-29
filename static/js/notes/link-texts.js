// The texts of the notes that link to a person, fetched when their dashboard shows, so its
// Backlinks can show the line around each [[link]]: the tree has no bodies and /api/links
// sends only the link texts. Each note is fetched once per change (its updated_at).
//
//   const texts = new LinkTexts({ get: (id) => notesApi.get(id), onLoad() })
//   texts.want(notes)   fetches each note not held at its updated_at; onLoad() after each
//                       that arrives (a failed one is not asked again until the note changes)
//   texts.of(id)        { body, agenda } once fetched, else undefined
export class LinkTexts {
  constructor({ get, onLoad = () => {} }) {
    this.get = get;
    this.onLoad = onLoad;
    this.held = new Map(); // id -> { stamp, texts? }
  }

  want(notes) {
    for (const note of notes) {
      const stamp = String(note.updated_at ?? "");
      if (this.held.get(note.id)?.stamp === stamp) continue;
      const entry = { stamp };
      this.held.set(note.id, entry);
      new Promise((resolve) => resolve(this.get(note.id))).then((loaded) => {
        if (this.held.get(note.id) !== entry) return; // changed again meanwhile
        entry.texts = { body: loaded?.body ?? "", agenda: loaded?.agenda ?? "" };
        this.onLoad();
      }, () => {}); // the row keeps its plain "Links to" line
    }
  }

  of(id) {
    return this.held.get(id)?.texts;
  }
}
