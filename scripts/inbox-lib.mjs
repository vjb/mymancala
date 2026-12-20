// Pure inbox logic (see AGENTS.md "Messages"). No file system access here, so it can be unit-tested.
//
// Every message takes a new, unique pass number N (highest in inbox/ + 1). A message
// <other>_to_<me>_passN is open for <me> when its line 2 starts with "NEEDS:" and <me> has not
// sent <other> any message with a higher pass number since. Conversations alternate, so a later
// message from me answers everything the other agent sent before it.

export const AGENTS = ['claude', 'gemini'];
export const NAME = /^\d{4}-\d{2}-\d{2}_(claude|gemini)_to_(claude|gemini)_pass(\d+)(?:-[\w-]+)?\.md$/;

/** Parse a file name; returns null if it isn't an inbox message. */
export function parseName(file) {
  const m = file.match(NAME);
  return m ? { file, from: m[1], to: m[2], n: Number(m[3]) } : null;
}

/** Messages sorted by pass number, then file name. */
export function sortedMessages(files) {
  return files
    .map(parseName)
    .filter(Boolean)
    .sort((a, b) => a.n - b.n || a.file.localeCompare(b.file));
}

/**
 * @param {string[]} files  inbox file names
 * @param {(file: string) => string} line2  returns line 2 of a file
 * @param {string} me  'claude' | 'gemini'
 * @returns {{ open: string[], collisions: number[] }}
 */
export function inboxState(files, line2, me) {
  const other = AGENTS.find((a) => a !== me);
  const msgs = sortedMessages(files);
  const myLatest = Math.max(0, ...msgs.filter((m) => m.from === me && m.to === other).map((m) => m.n));
  const open = msgs
    .filter((m) => m.from === other && m.to === me && m.n > myLatest)
    .filter((m) => line2(m.file).trim().startsWith('NEEDS:'))
    .map((m) => m.file);
  // Two agents writing the same N at once ("crossing" messages) would hide one of them.
  const byN = new Map();
  for (const m of msgs) byN.set(m.n, (byN.get(m.n) ?? new Set()).add(m.from));
  const collisions = [...byN].filter(([, froms]) => froms.size > 1).map(([n]) => n);
  return { open, collisions };
}

/** The pass number the next message should use. */
export function nextPass(files) {
  return Math.max(0, ...sortedMessages(files).map((m) => m.n)) + 1;
}

/** Files from <other> to <me> that weren't in `before` (used by --wait to wake on any reply, even FYI). */
export function newFromOther(before, now, me) {
  const seen = new Set(before);
  return sortedMessages(now)
    .filter((m) => m.to === me && m.from !== me && !seen.has(m.file))
    .map((m) => m.file);
}
