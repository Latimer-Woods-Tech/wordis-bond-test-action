/**
 * Pure formatting helpers for the GitHub job summary and log output. No I/O.
 */
import type { TestRun } from '@latimer-woods-tech/wordis-bond';
import type { GateResult } from './gate.js';
import { scoreOf } from './gate.js';

/** Render a one-line-per-run Markdown table for the job summary. */
export function runsTable(runs: TestRun[]): string {
  const header = '| Run | Status | Score | Passed | WER | p95 latency |\n|---|---|---|---|---|---|';
  const rows = runs.map((r) => {
    const wer = r.metrics?.wer;
    const p95 = r.metrics?.latencyMs?.p95;
    return `| \`${r.id.slice(0, 8)}\` | ${r.status} | ${scoreOf(r) ?? '—'} | ${r.passed ? '✅' : '❌'} | ${
      typeof wer === 'number' ? wer.toFixed(3) : '—'
    } | ${typeof p95 === 'number' ? `${p95}ms` : '—'} |`;
  });
  return [header, ...rows].join('\n');
}

/** Build the full Markdown job summary for a completed gate evaluation. */
export function buildSummary(args: {
  gate: GateResult;
  runs: TestRun[];
  failOn: string;
  targetLabel: string;
  suiteId: string;
  reportUrl?: string;
}): string {
  const { gate, runs, failOn, targetLabel, suiteId, reportUrl } = args;
  const verdict = gate.passed ? '✅ **Passed**' : '❌ **Failed**';
  const deltaStr = gate.delta === null ? 'n/a (no baseline)' : `${gate.delta >= 0 ? '+' : ''}${gate.delta}`;

  const lines: string[] = [
    '## Word Is Bond — voice agent test',
    '',
    `${verdict} · gate: \`${failOn}\` · score: **${gate.score}** · Δ vs baseline: **${deltaStr}**`,
    '',
    `- **Suite:** \`${suiteId}\``,
    `- **Target:** \`${targetLabel}\``,
    `- **Scenarios:** ${runs.length}`,
  ];
  if (reportUrl) lines.push(`- **Report:** ${reportUrl}`);
  lines.push('', runsTable(runs), '');

  if (gate.reasons.length) {
    lines.push('### Verdict', ...gate.reasons.map((r) => `- ${r}`), '');
  }
  if (gate.failures.length) {
    lines.push('### Failures', ...gate.failures.map((f) => `- ${f}`), '');
  }
  if (gate.notices.length) {
    lines.push('### Notes', ...gate.notices.map((n) => `- ${n}`), '');
  }
  return lines.join('\n');
}
