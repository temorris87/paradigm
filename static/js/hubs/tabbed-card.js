// A dashboard's tabbed card (spec 078): one card holding several sections behind a row of tabs
// (hub-sections.js DASHBOARD_LAYOUT { card, tabs }), only the chosen one drawn. Each tab is an
// icon with its count (tasks/task-tabs.js draws them). Pure.
//
//   tabCount(section, rows, ctx, owner)      the tab's count: section.count, else its rows; null:
//                                            no count (Status, Portfolio)
//   cardTabs(sections, rowsOf, ctx, owner)   [{ key, label, icon, count, tone, kind }]: kind, the
//                                            section it adds as ("questions", "decisions", ...)
//   openingCardTab(stored, tabs)             the tab the card shows: the remembered one when it is
//                                            one of the tabs (a stale key counts as none); else, on
//                                            a card with both, Questions while any question is open,
//                                            else Decisions (worked out at each draw); else the first
export function tabCount(section, rows, ctx, owner) {
  return section.count ? section.count(rows, ctx, owner) : rows.length;
}

export function cardTabs(sections, rowsOf, ctx, owner) {
  return sections.map((section) => ({
    key: section.key,
    label: section.tabLabel ?? (typeof section.label === "function" ? section.label(owner) : section.label),
    icon: section.icon ?? null,
    count: tabCount(section, rowsOf(section), ctx, owner),
    tone: section.tone ?? null,
    kind: section.base ?? section.key,
  }));
}

export function openingCardTab(stored, tabs) {
  if (tabs.some((tab) => tab.key === stored)) return stored;
  const questions = tabs.find((tab) => tab.kind === "questions");
  const decisions = tabs.find((tab) => tab.kind === "decisions");
  if (questions && decisions) return (questions.count ?? 0) > 0 ? questions.key : decisions.key;
  return tabs[0]?.key ?? null;
}
