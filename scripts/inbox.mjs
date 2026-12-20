#!/usr/bin/env node
// List open inbox messages for an agent (see AGENTS.md "Messages").
// Usage: node scripts/inbox.mjs <claude|gemini> [--wait]
// A message <other>_to_<me>_passN whose line 2 starts with "NEEDS:" is open until a
// <me>_to_<other>_passN* file exists. --wait polls every 5 min, exits when one is open
// (code 0) or after 2 hours (code 2).
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const AGENTS = ['claude', 'gemini'];
const me = process.argv[2];
const wait = process.argv.includes('--wait');
if (!AGENTS.includes(me)) {
  console.error('usage: node scripts/inbox.mjs <claude|gemini> [--wait]');
  process.exit(1);
}
const other = AGENTS.find((a) => a !== me);
const inbox = join(dirname(fileURLToPath(import.meta.url)), '..', 'inbox');
const NAME = /^\d{4}-\d{2}-\d{2}_(claude|gemini)_to_(claude|gemini)_pass(\d+)(?:-[\w-]+)?\.md$/;

function openMessages() {
  if (!existsSync(inbox)) return [];
  const files = readdirSync(inbox).filter((f) => NAME.test(f)).sort();
  const answered = new Set(
    files.map((f) => f.match(NAME)).filter((m) => m[1] === me && m[2] === other).map((m) => m[3]),
  );
  return files.filter((f) => {
    const m = f.match(NAME);
    if (m[1] !== other || m[2] !== me || answered.has(m[3])) return false;
    const line2 = readFileSync(join(inbox, f), 'utf8').split(/\r?\n/)[1] ?? '';
    return line2.trim().startsWith('NEEDS:');
  });
}

function report(open) {
  for (const f of open) {
    console.log(`=== inbox/${f} ===`);
    console.log(readFileSync(join(inbox, f), 'utf8'));
  }
}

let open = openMessages();
if (!wait) {
  if (open.length) report(open);
  else console.log(`No open messages for ${me}.`);
  process.exit(0);
}
const deadline = Date.now() + 2 * 60 * 60 * 1000;
while (!open.length && Date.now() < deadline) {
  await new Promise((r) => setTimeout(r, 5 * 60 * 1000));
  open = openMessages();
}
if (open.length) {
  report(open);
  process.exit(0);
}
console.log(`No open messages for ${me} after 2 hours; stopping.`);
process.exit(2);
