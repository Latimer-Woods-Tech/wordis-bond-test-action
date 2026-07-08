import { describe, it, expect } from 'vitest';
import { normalizeRuns, isTerminal, describeTarget } from './run.js';
import type { TestRun } from '@latimer-woods-tech/wordis-bond';

const base: TestRun = { id: 'x', status: 'completed', score: 90, passed: true };

describe('normalizeRuns', () => {
  it('wraps a single run in an array', () => {
    expect(normalizeRuns(base)).toEqual([base]);
  });
  it('flattens a batch result', () => {
    const a = { ...base, id: 'a' };
    const b = { ...base, id: 'b' };
    expect(normalizeRuns({ runs: [a, b], concurrency: 2 })).toEqual([a, b]);
  });
});

describe('isTerminal', () => {
  it('is true for completed and failed', () => {
    expect(isTerminal({ ...base, status: 'completed' })).toBe(true);
    expect(isTerminal({ ...base, status: 'failed' })).toBe(true);
  });
  it('is false for queued and running', () => {
    expect(isTerminal({ ...base, status: 'queued' })).toBe(false);
    expect(isTerminal({ ...base, status: 'running' })).toBe(false);
  });
});

describe('describeTarget', () => {
  it('describes a peer, number, and uri target', () => {
    expect(describeTarget({ transport: 'direct', peerId: 'wb-demo-dental' })).toBe('direct:wb-demo-dental');
    expect(describeTarget({ transport: 'pstn', toNumber: '+14155550123' })).toBe('pstn:+14155550123');
    expect(describeTarget({ transport: 'sip', uri: 'sip:a@b' })).toBe('sip:sip:a@b');
  });
});
