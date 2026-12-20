import { describe, it, expect } from 'vitest';
import { inboxState, nextPass, newFromOther, sortedMessages } from './inbox-lib.mjs';

const D = '2026-12-20';
const f = (from, to, n, suffix = '') => `${D}_${from}_to_${to}_pass${n}${suffix}.md`;

// line2 lookup from a { file: 'NEEDS: ...' | 'FYI: ...' } map
const state = (msgs, me) => inboxState(Object.keys(msgs), (file) => msgs[file], me);

describe('inbox open/answered logic', () => {
  it('(a) a NEEDS request is open for the recipient only', () => {
    const msgs = { [f('claude', 'gemini', 1)]: 'NEEDS: review PR #1' };
    expect(state(msgs, 'gemini').open).toEqual([f('claude', 'gemini', 1)]);
    expect(state(msgs, 'claude').open).toEqual([]);
  });

  it('(b) a CHANGES reply (new pass, NEEDS) is open for the original sender and closed for the reviewer', () => {
    const msgs = {
      [f('claude', 'gemini', 1)]: 'NEEDS: review PR #1',
      [f('gemini', 'claude', 2)]: 'NEEDS: fix B1',
    };
    expect(state(msgs, 'claude').open).toEqual([f('gemini', 'claude', 2)]);
    expect(state(msgs, 'gemini').open).toEqual([]);
  });

  it('(c) the next request closes the reply for its sender and opens for the reviewer', () => {
    const msgs = {
      [f('claude', 'gemini', 1)]: 'NEEDS: review PR #1',
      [f('gemini', 'claude', 2)]: 'NEEDS: fix B1',
      [f('claude', 'gemini', 3)]: 'NEEDS: re-review at new SHA',
    };
    expect(state(msgs, 'claude').open).toEqual([]);
    expect(state(msgs, 'gemini').open).toEqual([f('claude', 'gemini', 3)]);
  });

  it('(d) an FYI reply closes the thread for both, and --wait still sees it as new', () => {
    const before = [f('claude', 'gemini', 3)];
    const msgs = {
      [f('claude', 'gemini', 3)]: 'NEEDS: re-review',
      [f('gemini', 'claude', 4)]: 'FYI: no reply needed',
    };
    expect(state(msgs, 'claude').open).toEqual([]);
    expect(state(msgs, 'gemini').open).toEqual([]);
    expect(newFromOther(before, Object.keys(msgs), 'claude')).toEqual([f('gemini', 'claude', 4)]);
    expect(newFromOther(before, Object.keys(msgs), 'gemini')).toEqual([]);
  });

  it('suffix files count as their pass, and old passes stay closed after later ones', () => {
    const msgs = {
      [f('gemini', 'claude', 1)]: 'NEEDS: a',
      [f('claude', 'gemini', 2)]: 'NEEDS: b',
      [f('gemini', 'claude', 3, '-review')]: 'NEEDS: c',
    };
    expect(state(msgs, 'claude').open).toEqual([f('gemini', 'claude', 3, '-review')]);
  });

  it('sorts pass 10 after pass 2 and computes the next pass', () => {
    const files = [f('claude', 'gemini', 10), f('gemini', 'claude', 2)];
    expect(sortedMessages(files).map((m) => m.n)).toEqual([2, 10]);
    expect(nextPass(files)).toBe(11);
    expect(nextPass([])).toBe(1);
  });

  it('flags two agents using the same pass number', () => {
    const msgs = { [f('claude', 'gemini', 5)]: 'NEEDS: x', [f('gemini', 'claude', 5)]: 'NEEDS: y' };
    expect(state(msgs, 'claude').collisions).toEqual([5]);
  });

  it('ignores files that are not inbox messages', () => {
    expect(state({ 'README.md': 'NEEDS: x', 'notes.txt': 'NEEDS: y' }, 'claude').open).toEqual([]);
  });
});
