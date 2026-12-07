// The texts of the notes that link to a person, fetched when they show (their dashboard, or
// the note window's sections), so their Backlinks can show the line around each [[link]] and
// open the note at it: the tree has no bodies and /api/links sends only the link texts. Each
// note is fetched once per change (its updated_at).
//
//   const texts = new LinkTexts({ get: (id) => notesApi.get(id), onLoad() })
//   texts.want(notes)   fetches each note not held at its updated_at; onLoad() after each
//                       that arrives (a failed one is not asked again until the note changes)
//   texts.of(id)        { body, agenda } once fetched (the last ones while a change is
//                       fetched again), else undefined
//   oncePerFrame(fn)    a function that, called any number of times, runs fn once on the next
//                       frame (schedule: requestAnimationFrame unless given)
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
      // The last texts stay until the new ones arrive, so a redraw meanwhile keeps the row's line.
      const entry = { stamp, texts: this.held.get(note.id)?.texts };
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

export function oncePerFrame(fn, schedule = (run) => requestAnimationFrame(run)) {
  let waiting = false;
  return () => {
    if (waiting) return;
    waiting = true;
    schedule(() => {
      waiting = false;
      fn();
    });
  };
}
