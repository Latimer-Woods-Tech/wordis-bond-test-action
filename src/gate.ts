/**
 * Pure gate evaluation: given the completed run(s) and a baseline, decide whether
 * the CI check should pass or fail, and produce human-readable annotation lines.
 *
 * Three gate modes (`fail-on`):
 *  - `regression` (default): fail if the aggregate score dropped below the baseline
 *    (a prior run id, or the previous point in the suite's trend series). With no
 *    baseline to compare against, fall back to the run's own pass/fail verdict.
 *  - `threshold`: fail if the aggregate score is below `threshold`.
 *  - `outcome`: fail if any Outcome Verification layer failed. No-op gracefully when
 *    the run carries no outcome data yet.
 *
 * `threshold`, when supplied, is ALWAYS enforced as an overlay regardless of `fail-on`.
 */
import type { TestRun, Scorecard } from '@latimer-woods-tech/wordis-bond';

/** One per-dimension layer of a {@link Scorecard} (e.g. infra, execution, outcome). */
export type ScoreLayer = NonNullable<Scorecard['layers']>[number];

export type FailOn = 'regression' | 'threshold' | 'outcome';

export interface GateInput {
  failOn: FailOn;
  /** Minimum passing score (0–100). Enforced whenever provided. */
  threshold?: number;
  /** The completed runs to evaluate (one per scenario for a suite). */
  runs: TestRun[];
  /** Baseline score to compare against for regression gating, or null if none. */
  baselineScore?: number | null;
  /** Human label describing where the baseline came from. */
  baselineSource?: string;
}

export interface GateResult {
  /** True → the CI check passes; false → the action must exit non-zero. */
  passed: boolean;
  /** Aggregate (worst-case) score used for gating, 0–100. */
  score: number;
  /** True if every run's own verdict passed. */
  allRunsPassed: boolean;
  /** score − baselineScore, or null when no baseline was available. */
  delta: number | null;
  /** Whether any run carried Outcome Verification layer data. */
  hasOutcomeData: boolean;
  /** One-line pass/fail explanations (for the job summary + log). */
  reasons: string[];
  /** Failure detail lines suitable for `core.error` annotations. */
  failures: string[];
  /** Non-fatal notes suitable for `core.notice` annotations. */
  notices: string[];
}

/** The 0–100 score for a single run, preferring the scorecard, else the run field. */
export function scoreOf(run: TestRun): number | null {
  const s = run.scorecard?.score ?? run.score;
  return typeof s === 'number' ? s : null;
}

/** The Outcome Verification layer of a scorecard, if present (case-insensitive). */
export function outcomeLayer(scorecard: Scorecard | null | undefined): ScoreLayer | undefined {
  const layers = scorecard?.layers ?? [];
  return layers.find((l) => l.name?.toLowerCase() === 'outcome');
}

/** The worst (lowest) score across runs — a regression in any scenario should gate. */
function aggregateScore(runs: TestRun[]): number {
  const scores = runs.map(scoreOf).filter((s): s is number => s !== null);
  if (scores.length === 0) return 0;
  return Math.min(...scores);
}

/** Evaluate the gate. Pure — no I/O, no `process.exit`. */
export function evaluateGate(input: GateInput): GateResult {
  const { failOn, threshold, runs, baselineScore, baselineSource } = input;
  const reasons: string[] = [];
  const failures: string[] = [];
  const notices: string[] = [];

  const score = aggregateScore(runs);
  const allRunsPassed = runs.length > 0 && runs.every((r) => r.passed === true);
  const scored = runs.some((r) => scoreOf(r) !== null);

  let failed = false;
  const label = runs.length > 1 ? `worst of ${runs.length} scenarios` : 'run';

  if (!scored) {
    failed = true;
    failures.push('No run produced a score — the target may be unreachable or the run failed to complete.');
  }

  // ── Threshold overlay — enforced whenever a threshold was supplied ──────────
  if (typeof threshold === 'number') {
    if (score < threshold) {
      failed = true;
      failures.push(`Score ${score} is below the required threshold of ${threshold} (${label}).`);
    } else {
      reasons.push(`Score ${score} ≥ threshold ${threshold}.`);
    }
  }

  // ── Primary gate ────────────────────────────────────────────────────────────
  if (failOn === 'threshold') {
    if (typeof threshold !== 'number') {
      // No numeric threshold given: fall back to the run's intrinsic verdict.
      if (!allRunsPassed) {
        failed = true;
        failures.push('One or more scenarios did not pass, and no numeric `threshold` was set.');
      } else {
        reasons.push('All scenarios passed (no numeric threshold set).');
      }
    }
  } else if (failOn === 'regression') {
    if (typeof baselineScore === 'number') {
      const delta = score - baselineScore;
      if (score < baselineScore) {
        failed = true;
        failures.push(
          `Regression: score ${score} dropped ${Math.abs(delta)} point(s) below the baseline ${baselineScore}` +
            (baselineSource ? ` (${baselineSource}).` : '.'),
        );
      } else {
        reasons.push(
          `No regression: score ${score} vs baseline ${baselineScore} (Δ ${delta >= 0 ? '+' : ''}${delta})` +
            (baselineSource ? ` from ${baselineSource}.` : '.'),
        );
      }
    } else {
      // No baseline — cannot regress against nothing. Fall back to the run's verdict.
      notices.push('No baseline available to compare against; gating on the run\'s own pass/fail verdict.');
      if (!allRunsPassed) {
        failed = true;
        failures.push('The run did not pass, and there is no baseline to regress against.');
      } else {
        reasons.push('Run passed; no baseline to regress against.');
      }
    }
  } else if (failOn === 'outcome') {
    const outcomeResults = runs.map((r) => ({ run: r, layer: outcomeLayer(r.scorecard) }));
    const withData = outcomeResults.filter((o) => o.layer);
    if (withData.length === 0) {
      notices.push('No Outcome Verification data on this run yet — outcome gate is a no-op. It will activate once outcome assertions are produced.');
      // Graceful no-op: do not fail purely because outcomes are not wired yet.
    } else {
      const breached = withData.filter((o) => o.layer?.passed === false);
      if (breached.length > 0) {
        failed = true;
        for (const b of breached) {
          const l = b.layer!;
          failures.push(`Outcome breach in run ${b.run.id}: "${l.rationale ?? 'outcome assertion failed'}" (layer score ${l.score}).`);
        }
      } else {
        reasons.push(`All ${withData.length} Outcome Verification checks passed.`);
      }
    }
  }

  // ── Per-scenario failure detail for annotations ─────────────────────────────
  for (const r of runs) {
    if (r.passed === false) {
      const worst = (r.scorecard?.layers ?? [])
        .filter((l) => l.passed === false)
        .sort((a, b) => a.score - b.score)[0];
      const detail = worst ? ` — weakest layer "${worst.name}" (${worst.score}): ${worst.rationale}` : '';
      failures.push(`Scenario run ${r.id} failed with score ${scoreOf(r) ?? 'n/a'}${detail}`);
    }
  }

  const delta = typeof baselineScore === 'number' ? score - baselineScore : null;
  const hasOutcomeData = runs.some((r) => outcomeLayer(r.scorecard));

  return {
    passed: !failed,
    score,
    allRunsPassed,
    delta,
    hasOutcomeData,
    reasons,
    failures,
    notices,
  };
}
