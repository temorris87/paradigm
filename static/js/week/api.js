// The Worked On endpoint (paradigm/api/worked.py, spec 107).
import { call } from "../notes/api.js";

export const workedApi = {
  // from, to: "YYYY-MM-DD", from <= to, at most 62 days apart
  // -> [{ day, notes: [note id], tasks: [task id] }]: only days with something, ascending
  worked: async (from, to) => (await call(`/api/worked?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`)).days,
};
