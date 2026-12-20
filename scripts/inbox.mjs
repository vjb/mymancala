#!/usr/bin/env node
// Inbox helper (see AGENTS.md "Messages" and "Waiting").
//   node scripts/inbox.mjs <claude|gemini>          list open messages for you, and the next pass number
//   node scripts/inbox.mjs <claude|gemini> --wait   poll every 5 min; exit 0 as soon as an open message OR any
//                                                   new message to you appears (e.g. an FYI "merged"); exit 2
//                                                   after 2 hours with nothing (then start it again).
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AGENTS, inboxState, nextPass, newFromOther } from './inbox-lib.mjs';

const me = process.argv[2];
const wait = process.argv.includes('--wait');
if (!AGENTS.includes(me)) {
  console.error('usage: node scripts/inbox.mjs <claude|gemini> [--wait]');
  process.exit(1);
}
const inbox = join(dirname(fileURLToPath(import.meta.url)), '..', 'inbox');
const list = () => (existsSync(inbox) ? readdirSync(inbox) : []);
const read = (f) => readFileSync(join(inbox, f), 'utf8');
const line2 = (f) => read(f).split(/\r?\n/)[1] ?? '';

function show(files) {
  for (const f of files) console.log(`=== inbox/${f} ===\n${read(f)}`);
}
function footer(files) {
  const { collisions } = inboxState(files, line2, me);
  if (collisions.length) console.log(`WARNING: both agents used pass ${collisions.join(', ')}; renumber your copy.`);
  console.log(`Next pass number: ${nextPass(files)}`);
}

const start = list();
let { open } = inboxState(start, line2, me);
if (!wait) {
  if (open.length) show(open);
  else console.log(`No open messages for ${me}.`);
  footer(start);
  process.exit(0);
}

const deadline = Date.now() + 2 * 60 * 60 * 1000;
let fresh = [];
while (!open.length && !fresh.length && Date.now() < deadline) {
  await new Promise((r) => setTimeout(r, 5 * 60 * 1000));
  const now = list();
  open = inboxState(now, line2, me).open;
  fresh = newFromOther(start, now, me);
}
const wake = [...new Set([...open, ...fresh])];
if (wake.length) {
  show(wake);
  footer(list());
  process.exit(0);
}
console.log(`No messages for ${me} after 2 hours. Start the watcher again.`);
process.exit(2);
