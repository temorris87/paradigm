// A grid cell's hours: two decimals, and an empty cell for none (a column of 0.00s hides the
// hours that count). Pure.
//
//   hoursText(hours)        "1.50", "" for 0
export function hoursText(hours) {
  return hours ? hours.toFixed(2) : "";
}
