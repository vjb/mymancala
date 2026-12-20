/**
 * Opening report for kalah-match: South's first moves and North's best replies.
 *   npx vite-node scripts/opening-report.ts [timeMs=3000]
 * Every number is an ESTIMATE of the final stone margin for the player to move, at the depth reached.
 */
import { kalahMatchRuleSet as rs, formatPitLabel } from '../src/rules/kalah';
import { searchPosition } from '../src/search/stoneSearch';
import { GameState } from '../src/rules/types';

const T = Number(process.argv[2] ?? 3000);
const fmt = (x: number) => (x > 0 ? '+' : '') + x.toFixed(1);

/** Plays the free-turn moves of the principal line so the report shows whole turns. */
function wholeTurn(s: GameState, first: number): { moves: number[]; after: GameState } {
  const moves = [first];
  let cur = rs.apply(s, first).state;
  while (!rs.isTerminal(cur) && cur.turn === s.turn) {
    const best = searchPosition(rs, cur, { maxDepth: 40, timeMs: T }).moves[0];
    moves.push(best.pit);
    cur = rs.apply(cur, best.pit).state;
  }
  return { moves, after: cur };
}

const root = rs.initial();
const res = searchPosition(rs, root, { maxDepth: 40, timeMs: T });
console.log(`South to move (start). Depth reached ${res.depthReached}, ${res.nodes} nodes, ${T} ms. Estimates.`);
for (const m of res.moves) {
  console.log(`  ${formatPitLabel(m.pit).padEnd(6)} ${fmt(m.score).padStart(6)}  ${m.freeTurn ? '(free turn: ' + m.freeTurn + ')' : ''}`);
}

const best = res.moves[0];
const turn = wholeTurn(root, best.pit);
console.log(`\nSouth's best whole turn: ${turn.moves.map(formatPitLabel).join(' -> ')}`);
if (!rs.isTerminal(turn.after)) {
  const reply = searchPosition(rs, turn.after, { maxDepth: 40, timeMs: T });
  console.log(`North replies (depth ${reply.depthReached}):`);
  for (const m of reply.moves.slice(0, 3)) {
    console.log(`  ${formatPitLabel(m.pit).padEnd(6)} ${fmt(m.score).padStart(6)}  ${m.freeTurn ? '(free turn: ' + m.freeTurn + ')' : ''}`);
  }
}
