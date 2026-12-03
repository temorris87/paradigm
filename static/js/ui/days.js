// Day strings 'YYYY-MM-DD' counted and shown, in UTC so a clock change never shifts a day. Pure.
//
//   dayNumber(day) / dayString(number)   days since 1970-01-01, and back
//   daysBetween(a, b)                    b - a in days
//   addDays(day, n)                      the day n days on (n may be negative)
//   shortDay(day, today?)                "3 Nov" (and the year when it isn't today's year)

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function dayNumber(day) {
  const [y, m, d] = String(day).split("-").map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / 86400000);
}

export function dayString(number) {
  return new Date(number * 86400000).toISOString().slice(0, 10);
}

export function daysBetween(a, b) {
  return dayNumber(b) - dayNumber(a);
}

export function addDays(day, n) {
  return dayString(dayNumber(day) + n);
}

export function shortDay(day, today = null) {
  const [y, m, d] = String(day).split("-").map(Number);
  if (!y) return "";
  const thisYear = today ? Number(String(today).slice(0, 4)) : y;
  return `${d} ${MONTHS[m - 1]}${y === thisYear ? "" : ` ${y}`}`;
}
