/**
 * Entry logic for the Word Is Bond test action. Reads inputs, drives a suite run
 * against the target agent, evaluates the gate, emits annotations + outputs, and
 * fails the check (non-zero exit) on a score/outcome regression or threshold breach.
 */
import * as core from '@actions/core';
import { WordIsBond, WordIsBondError, DEFAULT_BASE_URL } from '@latimer-woods-tech/wordis-bond';
import type { LiveRunInput, TestRun } from '@latimer-woods-tech/wordis-bond';
import { parseTarget } from './target.js';
import { evaluateGate, type FailOn } from './gate.js';
import { resolveRuns, resolveBaseline, describeTarget } from './run.js';
import { buildSummary } from './report.js';

const FAIL_ON_VALUES: readonly FailOn[] = ['regression', 'threshold', 'outcome'];

/** Parse an optional numeric input; returns undefined when blank. */
function optionalNumber(name: string): number | undefined {
  const raw = core.getInput(name);
  if (!raw || !raw.trim()) return undefined;
  const n = Number(raw);
  if (!Number.isFinite(n)) throw new Error(`Input \`${name}\` must be a number; got "${raw}".`);
  return n;
}

/** The best available shareable report URL for a run. */
async function reportUrlFor(wb: WordIsBond, run: TestRun): Promise<string | undefined> {
  if (typeof run.reportUrl === 'string' && run.reportUrl) return run.reportUrl;
  try {
    const { url } = await wb.getReportLink(run.id);
    return url;
  } catch {
    return undefined;
  }
}

export async function run(): Promise<void> {
  try {
    const apiKey = core.getInput('api-key', { required: true });
    const suiteId = core.getInput('suite-id', { required: true });
    const targetInput = core.getInput('target', { required: true });
    const baseUrl = core.getInput('api-url') || DEFAULT_BASE_URL;
    const threshold = optionalNumber('threshold');
    const baseline = core.getInput('baseline');
    const failOnRaw = (core.getInput('fail-on') || 'regression').trim().toLowerCase();
    const goal = core.getInput('goal');
    const language = core.getInput('language');
    const timeoutSec = optionalNumber('timeout') ?? 600;
    const pollSec = optionalNumber('poll-interval') ?? 5;

    if (!(FAIL_ON_VALUES as readonly string[]).includes(failOnRaw)) {
      throw new Error(`Input \`fail-on\` must be one of ${FAIL_ON_VALUES.join(', ')}; got "${failOnRaw}".`);
    }
    const failOn = failOnRaw as FailOn;

    const targetAgent = parseTarget(targetInput);
    const targetLabel = describeTarget(targetAgent);
    core.info(`Word Is Bond: running suite ${suiteId} against ${targetLabel} (gate: ${failOn}).`);

    const wb = new WordIsBond({ apiKey, baseUrl });

    // ── Kick off the suite run ────────────────────────────────────────────────
    const body: LiveRunInput = { targetAgent, suiteId };
    if (goal.trim()) body.goal = goal.trim();
    if (language.trim()) body.language = language.trim();

    let result;
    try {
      result = await wb.runTest(body);
    } catch (err) {
      if (err instanceof WordIsBondError) {
        throw new Error(`Failed to start the run (HTTP ${err.status}): ${err.message}`);
      }
      throw err;
    }

    // ── Drive every run to a terminal state ───────────────────────────────────
    const runs = await resolveRuns(wb, result, {
      timeoutMs: timeoutSec * 1000,
      intervalMs: pollSec * 1000,
      onPoll: (r) => core.info(`  run ${r.id.slice(0, 8)}: ${r.status}…`),
    });
    const runIds = new Set(runs.map((r) => r.id));
    core.info(`Completed ${runs.length} run(s): ${runs.map((r) => `${r.id.slice(0, 8)}=${r.score ?? '—'}`).join(', ')}`);

    // ── Resolve baseline (regression gate) ────────────────────────────────────
    const baselineResult =
      failOn === 'regression'
        ? await resolveBaseline(wb, { baseline, suiteId, excludeRunIds: runIds })
        : { score: null as number | null, source: undefined };

    // ── Evaluate the gate ─────────────────────────────────────────────────────
    const gate = evaluateGate({
      failOn,
      threshold,
      runs,
      baselineScore: baselineResult.score,
      baselineSource: baselineResult.source,
    });

    // ── Outputs ───────────────────────────────────────────────────────────────
    const primary = runs[0];
    const reportUrl = primary ? await reportUrlFor(wb, primary) : undefined;
    core.setOutput('score', String(gate.score));
    core.setOutput('passed', String(gate.passed));
    core.setOutput('run-id', primary?.id ?? '');
    core.setOutput('report-url', reportUrl ?? '');
    if (gate.delta !== null) core.setOutput('delta', String(gate.delta));

    // ── Annotations ───────────────────────────────────────────────────────────
    for (const note of gate.notices) core.notice(note, { title: 'Word Is Bond' });
    for (const fail of gate.failures) core.error(fail, { title: 'Word Is Bond regression' });
    if (reportUrl) core.info(`Report: ${reportUrl}`);

    // ── Job summary ───────────────────────────────────────────────────────────
    const summary = buildSummary({ gate, runs, failOn, targetLabel, suiteId, reportUrl });
    try {
      await core.summary.addRaw(summary).write();
    } catch {
      core.info(summary);
    }

    // ── Verdict ───────────────────────────────────────────────────────────────
    if (!gate.passed) {
      core.setFailed(
        `Word Is Bond gate failed (${failOn}): score ${gate.score}. ${gate.failures.join(' ')}`.trim(),
      );
      return;
    }
    core.info(`Word Is Bond gate passed (${failOn}): score ${gate.score}.`);
  } catch (err) {
    core.setFailed(err instanceof Error ? err.message : String(err));
  }
}
