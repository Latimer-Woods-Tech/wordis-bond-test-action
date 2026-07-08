import { describe, it, expect } from 'vitest';
import { evaluateGate, scoreOf, outcomeLayer } from './gate.js';
import type { TestRun } from '@latimer-woods-tech/wordis-bond';

function mkRun(over: Partial<TestRun> = {}): TestRun {
  return {
    id: over.id ?? '11111111-1111-4111-8111-111111111111',
    status: 'completed',
    score: 90,
    passed: true,
    ...over,
  };
}

function withOutcome(passed: boolean, score = passed ? 95 : 40): TestRun {
  return mkRun({
    passed,
    score,
    scorecard: {
      score,
      passed,
      layers: [
        { name: 'infra', score: 98, passed: true, rationale: 'ok', assertions: [] },
        { name: 'outcome', score, passed, rationale: passed ? 'appointment booked' : 'no booking made', assertions: [] },
      ],
    },
  });
}

describe('scoreOf', () => {
  it('prefers the scorecard score over the run score', () => {
    expect(scoreOf(mkRun({ score: 80, scorecard: { score: 72, passed: true } }))).toBe(72);
  });
  it('returns null when neither is numeric', () => {
    expect(scoreOf(mkRun({ score: null, scorecard: null }))).toBeNull();
  });
});

describe('outcomeLayer', () => {
  it('finds the outcome layer case-insensitively', () => {
    const l = outcomeLayer(withOutcome(true).scorecard);
    expect(l?.name).toBe('outcome');
  });
  it('returns undefined when there is no outcome layer', () => {
    expect(outcomeLayer({ score: 90, passed: true, layers: [] })).toBeUndefined();
  });
});

describe('threshold gate', () => {
  it('passes when score >= threshold', () => {
    const g = evaluateGate({ failOn: 'threshold', threshold: 80, runs: [mkRun({ score: 90 })] });
    expect(g.passed).toBe(true);
  });
  it('fails when score < threshold', () => {
    const g = evaluateGate({ failOn: 'threshold', threshold: 95, runs: [mkRun({ score: 90 })] });
    expect(g.passed).toBe(false);
    expect(g.failures.join(' ')).toMatch(/below the required threshold/);
  });
  it('falls back to run verdict when no numeric threshold set', () => {
    const g = evaluateGate({ failOn: 'threshold', runs: [mkRun({ passed: false, score: 30 })] });
    expect(g.passed).toBe(false);
  });
});

describe('threshold overlay is always enforced', () => {
  it('fails a regression run that is below threshold even with a good baseline', () => {
    const g = evaluateGate({ failOn: 'regression', threshold: 85, baselineScore: 70, runs: [mkRun({ score: 80 })] });
    expect(g.passed).toBe(false); // 80 >= baseline 70 (no regression) but 80 < 85 threshold
    expect(g.failures.join(' ')).toMatch(/threshold/);
  });
});

describe('regression gate', () => {
  it('fails when the score drops below the baseline', () => {
    const g = evaluateGate({ failOn: 'regression', baselineScore: 90, runs: [mkRun({ score: 82 })] });
    expect(g.passed).toBe(false);
    expect(g.delta).toBe(-8);
    expect(g.failures.join(' ')).toMatch(/Regression/);
  });
  it('passes when the score holds or improves', () => {
    const g = evaluateGate({ failOn: 'regression', baselineScore: 90, runs: [mkRun({ score: 93 })] });
    expect(g.passed).toBe(true);
    expect(g.delta).toBe(3);
  });
  it('falls back to the run verdict when no baseline exists', () => {
    const ok = evaluateGate({ failOn: 'regression', baselineScore: null, runs: [mkRun({ passed: true })] });
    expect(ok.passed).toBe(true);
    expect(ok.notices.join(' ')).toMatch(/No baseline/);
    const bad = evaluateGate({ failOn: 'regression', baselineScore: null, runs: [mkRun({ passed: false })] });
    expect(bad.passed).toBe(false);
  });
  it('uses the worst score across multiple scenario runs', () => {
    const runs = [mkRun({ id: 'a', score: 95 }), mkRun({ id: 'b', score: 70 })];
    const g = evaluateGate({ failOn: 'regression', baselineScore: 90, runs });
    expect(g.score).toBe(70);
    expect(g.passed).toBe(false);
  });
});

describe('outcome gate', () => {
  it('fails when an outcome layer failed', () => {
    const g = evaluateGate({ failOn: 'outcome', runs: [withOutcome(false)] });
    expect(g.passed).toBe(false);
    expect(g.failures.join(' ')).toMatch(/Outcome breach/);
  });
  it('passes when the outcome layer passed', () => {
    const g = evaluateGate({ failOn: 'outcome', runs: [withOutcome(true)] });
    expect(g.passed).toBe(true);
  });
  it('no-ops gracefully when the run carries no outcome data', () => {
    const g = evaluateGate({ failOn: 'outcome', runs: [mkRun({ scorecard: { score: 90, passed: true, layers: [] } })] });
    expect(g.passed).toBe(true);
    expect(g.notices.join(' ')).toMatch(/No Outcome Verification data/);
  });
});

describe('unscored run', () => {
  it('fails when no run produced a score', () => {
    const g = evaluateGate({ failOn: 'regression', baselineScore: 90, runs: [mkRun({ score: null, scorecard: null })] });
    expect(g.passed).toBe(false);
    expect(g.failures.join(' ')).toMatch(/No run produced a score/);
  });
});
