// Where a list's cursor goes after a redraw that dropped its row (a ticked task leaving an
// open-tasks list): to the next row down that is still there (the one that took its place),
// else the nearest one above; -1 when none is left, so the caller picks its own fallback.
//
//   survivorIndex(beforeIds, activeIndex, afterIds, eligible(index) -> bool) -> index in afterIds | -1
//     eligible: which of the old rows may take the cursor (the same section's task rows, say)

export function survivorIndex(before, active, after, eligible = () => true) {
  // The first of a repeated id wins, as findIndex would (a task listed twice).
  const where = new Map();
  after.forEach((id, index) => where.has(id) || where.set(id, index));
  if (where.has(before[active])) return where.get(before[active]);
  const takes = (index) => eligible(index) && where.has(before[index]);
  for (let index = active + 1; index < before.length; index += 1) if (takes(index)) return where.get(before[index]);
  for (let index = active - 1; index >= 0; index -= 1) if (takes(index)) return where.get(before[index]);
  return -1;
}
