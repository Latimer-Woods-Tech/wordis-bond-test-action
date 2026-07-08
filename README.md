# Word Is Bond — Voice Agent Test (GitHub Action)

Test a voice agent **you run** against a scenario suite on every push or pull request, and
fail the build when its score or verified outcomes regress.

Point a synthetic caller at an agent you control — on Vapi, Retell, ElevenLabs, LiveKit,
Pipecat, Bland, or any SIP / WebSocket / PSTN endpoint — and get back a scored transcript, a
pass/fail verdict, and per-turn latency, word-error-rate, and barge-in metrics. This Action
wraps the [Word Is Bond](https://wordis-bond.com) testing API so that verdict becomes a
required check in CI.

You only ever test systems you control. There is no outbound-to-strangers surface.

## Quickstart

```yaml
# .github/workflows/voice-agent-test.yml
name: Voice agent test
on: [pull_request]

jobs:
  voice-test:
    runs-on: ubuntu-latest
    steps:
      - uses: Latimer-Woods-Tech/wordis-bond-test-action@v1
        with:
          api-key: ${{ secrets.WORDIS_BOND_API_KEY }}
          suite-id: 'your-suite-id'
          target: 'wss://media.your-agent.example.com/session'
```

That's the whole integration: if the suite score drops below its prior run, the check goes
red and the PR is blocked.

## Get a key (free, self-serve)

1. Sign up at the Studio: **https://studio.wordis-bond.com** — the free Starter plan needs
   no card.
2. Create a key (`Settings → API keys`, or `POST https://api.wordis-bond.com/api/api-keys`
   with `{"name": "ci"}` while signed in). The `wb_live_…` token is shown exactly once.
3. Add it to your repository as a secret named `WORDIS_BOND_API_KEY`
   (`Settings → Secrets and variables → Actions`).
4. Create a scenario suite (in the Studio, or `POST /api/tests/suites`) and copy its id into
   `suite-id`.

## SIP-direct is the free CI tier

The Action runs on the **`direct`** transport by default — a SIP / WebSocket call that
carries near-zero carrier cost and is included on every plan (the free Starter plan includes
60 test-call minutes/month). CI minutes stay effectively free. A real carrier (PSTN) call is
only used when you pass an explicit E.164 number as the `target`, and requires a paid plan.

## Inputs

| Input | Required | Default | Description |
|---|---|---|---|
| `api-key` | yes | — | Your `wb_live_…` key, from a repository secret. |
| `suite-id` | yes | — | The scenario suite to run. |
| `target` | yes | — | The agent under test (see below). |
| `threshold` | no | — | Minimum passing score (0–100). Below it → fail. Enforced regardless of `fail-on`. |
| `baseline` | no | previous run | A prior run id to compare against for regression gating. |
| `fail-on` | no | `regression` | `regression` · `threshold` · `outcome` (see below). |
| `goal` | no | — | Optional goal override for the synthetic caller. |
| `language` | no | `en` | Optional language override. |
| `api-url` | no | `https://api.wordis-bond.com` | Override the API origin (staging). |
| `timeout` | no | `600` | Max seconds to wait for a live run to complete. |
| `poll-interval` | no | `5` | Seconds between run-status polls. |

### `target` forms

| `target` value | Transport | Cost |
|---|---|---|
| `wss://host/session` (WebSocket) | `direct` | free tier |
| `sip:agent@host` (SIP URI) | `sip` | free tier |
| `wb-demo-dental` (hosted agent id) | `direct` | free tier |
| `+14155550123` (E.164 number) | `pstn` | paid (pro+) |

### `fail-on` modes

- **`regression`** (default) — fail if the score drops below the baseline. The baseline is
  the `baseline` run id if given, otherwise the previous run in the suite's trend history. On
  the very first run (no baseline), the Action gates on the run's own pass/fail verdict.
- **`threshold`** — fail if the score is below `threshold`.
- **`outcome`** — fail if an Outcome Verification assertion failed (did the agent actually
  book the appointment / capture the callback / complete the task?). If the run carries no
  outcome data yet, this mode is a graceful no-op.

## Outputs

| Output | Description |
|---|---|
| `score` | Aggregate (worst-case) score of the run, 0–100. |
| `passed` | `"true"` if the gate passed, `"false"` otherwise. |
| `delta` | Score change vs baseline (regression gate), or empty. |
| `run-id` | The id of the primary run. |
| `report-url` | The shareable, tokenized public report URL. |

## A fuller example — gate a PR on a threshold and publish the report link

```yaml
name: Voice agent test
on:
  pull_request:
  workflow_dispatch:

jobs:
  voice-test:
    runs-on: ubuntu-latest
    steps:
      - id: wb
        uses: Latimer-Woods-Tech/wordis-bond-test-action@v1
        with:
          api-key: ${{ secrets.WORDIS_BOND_API_KEY }}
          suite-id: ${{ vars.WB_SUITE_ID }}
          target: 'sip:support@pbx.example.com'
          fail-on: threshold
          threshold: '85'

      - if: always()
        run: echo "Score ${{ steps.wb.outputs.score }} — report ${{ steps.wb.outputs.report-url }}"
```

Failures surface as inline check annotations (score delta + the weakest failing scenario),
and a job summary table lists every scenario with its score, WER, and p95 latency.

## Links

- Product: https://wordis-bond.com · Studio: https://studio.wordis-bond.com
- API: https://api.wordis-bond.com · OpenAPI: https://api.wordis-bond.com/openapi.json
- Agent overview: https://wordis-bond.com/llms.txt
- Typed SDK this Action is built on: [`@latimer-woods-tech/wordis-bond`](https://www.npmjs.com/package/@latimer-woods-tech/wordis-bond)

## License

MIT © Latimer Woods Technologies
