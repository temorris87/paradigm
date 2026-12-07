// The wiki-link index read together with the notes tree: which notes link to a note. Pure.
//
// The server keeps each note's link texts as written (paradigm/db/links_repo.py); which note
// a text reaches is worked out here, with the rules that draw and follow links
// (resolve.js), so the backlinks always match where the links go today.
//
//   wikiTargets(body)                 the link texts in a body, in order ("A/B", no heading)
//   const links = new Links(list);    list: [{ id, targets }] from /api/links
//   links.set(id, targets)            a note was saved with these links
//   linksInto(tree, links, owner)     [{ note, reached: [notes], archived }]: the notes
//                                     outside owner linking to it or to a note under it
//   resolvedLinks(tree, links, id)    [{ text, targetId }]: where note id's links go
//   linksIntoTask(tree, links, tasks, taskId)   [{ note, texts, archived }]: the notes whose
//                                     links reach no note but this task (resolve.js
//                                     resolveTarget), texts the link texts that do (spec 104)
// Most recently changed first; those in archived hubs last.
//
// Both read indexes kept on the Links: where each source's links go and, reversed, which
// sources reach each note. A new tree or a new Links builds them again in full, the first time
// they're asked for; a set re-resolves just that source.
import { renderMarkdown } from "../markdown/index.js";
import { isArchived } from "./hub-groups.js";
import { resolveLink, resolveTarget } from "./resolve.js";

/** The note names in a body's [[wiki links]], in order (footnotes, tables and lists too). */
export function wikiTargets(body) {
  const targets = [];
  // The renderer already finds every link wherever it sits (never in code); it reports each
  // one to the resolver.
  renderMarkdown(body, {
    resolveWikiLink: (link) => {
      if (link.target) targets.push(link.target);
      return null;
    },
  });
  return targets;
}

export class Links {
  constructor(list = []) {
    this.byId = new Map(list.map(({ id, targets }) => [id, targets]));
    // Bumped by every set: what was read from this index before may be out of date.
    this.version = 0;
    this.changed = new Set(); // sources set since the resolved index last caught up
    this.resolved = null; // ResolvedLinks for one tree, built when first asked
  }

  set(id, targets) {
    this.byId.set(id, targets);
    this.version += 1;
    this.changed.add(id);
  }

  targetsOf(id) {
    return this.byId.get(id) ?? [];
  }

  ids() {
    return [...this.byId.keys()];
  }

  /** Where every link goes in this tree (a ResolvedLinks), kept until the tree changes. */
  resolvedIn(tree) {
    if (this.resolved?.tree !== tree) {
      // "Nearest wins": a new tree (a rename, a move, a note made) can retarget any link.
      this.resolved = new ResolvedLinks(tree, this);
      this.changed.clear();
    } else if (this.changed.size) {
      for (const id of this.changed) this.resolved.patch(id);
      this.changed.clear();
    }
    this.resolved.sync(this.version);
    return this.resolved;
  }
}

// The resolved index (source -> [{ text, targetId }]) and the reverse one (target -> sources)
// for one tree and one Links, with linksInto's answers memoised per owner until either changes.
class ResolvedLinks {
  constructor(tree, links) {
    this.tree = tree;
    this.links = links;
    this.bySource = new Map();
    this.byTarget = new Map();
    this.order = new Map(); // source -> its place in links.ids(), the order ties keep
    this.version = links.version;
    this.into = new Map();
    this.byTask = null; // { tasks, sources: Map "task:{id}" -> Map source -> [text] }
    for (const id of links.byId.keys()) this.patch(id);
  }

  sync(version) {
    if (version === this.version) return;
    this.version = version;
    this.into.clear();
    this.byTask = null;
  }

  patch(id) {
    if (!this.order.has(id)) this.order.set(id, this.order.size);
    for (const { targetId } of this.bySource.get(id) ?? []) this.byTarget.get(targetId)?.delete(id);
    this.bySource.delete(id);
    if (!this.tree.has(id)) return;
    const resolved = this.links.targetsOf(id).map((text) => ({ text, targetId: resolveLink(this.tree, id, text).note?.id ?? null }));
    this.bySource.set(id, resolved);
    for (const { targetId } of resolved) {
      if (targetId === null) continue;
      if (!this.byTarget.has(targetId)) this.byTarget.set(targetId, new Set());
      this.byTarget.get(targetId).add(id);
    }
  }

  from(id) {
    return this.bySource.get(id) ?? [];
  }

  linksInto(owner) {
    if (!this.into.has(owner.id)) this.into.set(owner.id, this.findInto(owner.id));
    return this.into.get(owner.id);
  }

  /** The reverse index to tasks: only links that reach no note are tried on task titles. */
  taskSources(tasks) {
    if (this.byTask?.tasks !== tasks) {
      const sources = new Map();
      for (const [id, resolved] of this.bySource) {
        for (const { text, targetId } of resolved) {
          if (targetId !== null) continue;
          const task = resolveTarget(this.tree, tasks, id, text).task;
          if (!task) continue;
          const key = `task:${task.id}`;
          if (!sources.has(key)) sources.set(key, new Map());
          const texts = sources.get(key);
          if (!texts.has(id)) texts.set(id, []);
          texts.get(id).push(text);
        }
      }
      this.byTask = { tasks, sources, into: new Map() };
    }
    return this.byTask;
  }

  linksIntoTask(tasks, taskId) {
    const index = this.taskSources(tasks);
    if (!index.into.has(taskId)) index.into.set(taskId, this.findIntoTask(index.sources.get(`task:${taskId}`)));
    return index.into.get(taskId);
  }

  findIntoTask(texts) {
    const tree = this.tree;
    const entries = [...(texts ?? new Map())].sort(([a], [b]) => this.order.get(a) - this.order.get(b))
      .map(([id, list]) => ({ note: tree.get(id), texts: list, archived: isArchived(tree, id) }));
    return entries.sort((a, b) => Number(a.archived) - Number(b.archived)
      || String(b.note.updated_at ?? "").localeCompare(String(a.note.updated_at ?? "")));
  }

  findInto(ownerId) {
    const tree = this.tree;
    if (!tree.has(ownerId)) return [];
    const inOwner = subtree(tree, ownerId);
    const sources = new Set();
    for (const id of inOwner) for (const source of this.byTarget.get(id) ?? []) if (!inOwner.has(source)) sources.add(source);
    const entries = [...sources].sort((a, b) => this.order.get(a) - this.order.get(b)).map((id) => {
      const reached = new Map();
      for (const { targetId } of this.from(id)) if (inOwner.has(targetId)) reached.set(targetId, tree.get(targetId));
      return { note: tree.get(id), reached: [...reached.values()], archived: isArchived(tree, id) };
    });
    return entries.sort((a, b) => Number(a.archived) - Number(b.archived)
      || String(b.note.updated_at ?? "").localeCompare(String(a.note.updated_at ?? "")));
  }
}

/** A note and every note under it. */
function subtree(tree, id) {
  const found = new Set([id]);
  for (const at of found) for (const child of tree.children(at)) found.add(child.id);
  return found;
}

/** The notes outside owner linking to it or to a note under it (memoised per tree, links
 * version and owner: don't change what it returns). */
export function linksInto(tree, links, owner) {
  return links.resolvedIn(tree).linksInto(owner);
}

/** Note id's link texts with the note each reaches in this tree: [{ text, targetId }]
 * (targetId null when it reaches none). */
export function resolvedLinks(tree, links, id) {
  return links.resolvedIn(tree).from(id);
}

/** The notes whose links reach task taskId (memoised per tree, links version and tasks: don't
 * change what it returns). */
export function linksIntoTask(tree, links, tasks, taskId) {
  return links.resolvedIn(tree).linksIntoTask(tasks, taskId);
}
