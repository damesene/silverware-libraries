// A place in a text taken to the same place in the text it was changed into: the change read as the part between their
// common start and end, a place before it kept, one after it moved by what the change took or put in, one inside it put
// at its start. What a cell's field keeps of its selection as the cell's markdown comes changed from elsewhere (a drag
// taking text out of it, written before the field took it out itself).

/** `at`, a place in `before`, as the same place in `after` */
export function mappedThrough(before: string, after: string, at: number): number {
  const shorter = Math.min(before.length, after.length);
  let start = 0;
  while (start < shorter && before[start] === after[start]) start++;
  let end = 0;
  while (end < shorter - start && before[before.length - 1 - end] === after[after.length - 1 - end]) end++;
  if (at <= start) return at;
  if (at >= before.length - end) return Math.max(start, at + after.length - before.length);
  return start;
}
