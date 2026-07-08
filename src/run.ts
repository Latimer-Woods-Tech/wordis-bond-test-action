/**
 * Run orchestration against the live Word Is Bond API: kick off a suite run, poll
 * every run to a terminal state, and resolve the regression baseline.
 *
 * A `direct`/`sip` run on the free tier usually completes synchronously, but a live
 * `pstn`/`webrtc` call returns `queued`/`running` and must be polled — so this module
 * always drives every run to `completed`/`failed` with a bounded timeout.
 */
import type { WordIsBond, TestRun, RunTestResult, TargetAgent } from '@latimer-woods-tech/wordis-bond';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Terminal statuses — polling stops here. */
export function isTerminal(run: TestRun): boolean {
  return run.status === 'completed' || run.status === 'failed';
}

/** Flatten a {@link RunTestResult} (single run or batch) into a run array. */
export function normalizeRuns(result: RunTestResult): TestRun[] {
  if (result && typeof result === 'object' && 'runs' in result && Array.isArray(result.runs)) {
    return result.runs;
  }
  return [result as TestRun];
}

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

export interface PollOptions {
  /** Overall timeout in milliseconds. */
  timeoutMs: number;
  /** Delay between polls in milliseconds. */
  intervalMs: number;
  /** Optional progress callback (e.g. core.info). */
  onPoll?: (run: TestRun) => void;
}

/** Poll a single run to a terminal state, or throw on timeout. */
export async function pollRun(wb: WordIsBond, id: string, opts: PollOptions): Promise<TestRun> {
  const deadline = Date.now() + opts.timeoutMs;
  let run = await wb.getRun(id);
  while (!isTerminal(run)) {
    if (Date.now() > deadline) {
      throw new Error(
        `Timed out after ${Math.round(opts.timeoutMs / 1000)}s waiting for run ${id} to complete (last status: ${run.status}).`,
      );
    }
    opts.onPoll?.(run);
    await sleep(opts.intervalMs);
    run = await wb.getRun(id);
  }
  return run;
}

/** Drive every run in a result to a terminal state, polling those still in flight. */
export async function resolveRuns(wb: WordIsBond, result: RunTestResult, opts: PollOptions): Promise<TestRun[]> {
  const runs = normalizeRuns(result);
  return Promise.all(runs.map((r) => (isTerminal(r) ? Promise.resolve(r) : pollRun(wb, r.id, opts))));
}

export interface BaselineResult {
  score: number | null;
  source?: string;
}

/**
 * Resolve the regression baseline score.
 *  - An explicit `baseline` run id is fetched directly.
 *  - Otherwise the most recent *prior* completed point in the suite's trend series is used.
 */
export async function resolveBaseline(
  wb: WordIsBond,
  args: { baseline?: string; suiteId: string; excludeRunIds: Set<string> },
): Promise<BaselineResult> {
  const { baseline, suiteId, excludeRunIds } = args;

  if (baseline && baseline.trim()) {
    const ref = baseline.trim();
    if (!UUID.test(ref)) {
      // Non-uuid refs (branch/tag names) aren't run ids; the API keys on run/suite ids.
      return { score: null, source: `baseline "${ref}" is not a run id — falling back to suite trend history` };
    }
    try {
      const run = await wb.getRun(ref);
      const s = run.scorecard?.score ?? run.score;
      return { score: typeof s === 'number' ? s : null, source: `baseline run ${ref}` };
    } catch {
      return { score: null, source: `baseline run ${ref} could not be fetched` };
    }
  }

  try {
    const trends = await wb.getSuiteTrends(suiteId);
    const prior = (trends.points ?? [])
      .filter((p) => p.runId && !excludeRunIds.has(p.runId) && typeof p.score === 'number' && p.at)
      .sort((a, b) => (a.at! < b.at! ? 1 : -1)); // newest first
    const point = prior[0];
    if (point && typeof point.score === 'number') {
      return { score: point.score, source: `previous run ${point.runId}` };
    }
  } catch {
    // Trends unavailable (e.g. first run) — no baseline.
  }
  return { score: null };
}

/** A concise, log-safe description of the target agent. */
export function describeTarget(t: TargetAgent): string {
  if (t.peerId) return `${t.transport}:${t.peerId}`;
  if (typeof t.toNumber === 'string') return `${t.transport}:${t.toNumber}`;
  if (typeof t.uri === 'string') return `${t.transport}:${t.uri}`;
  return t.transport;
}
