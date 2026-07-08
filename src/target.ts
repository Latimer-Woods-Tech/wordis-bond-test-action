/**
 * Parse the `target` action input into a Word Is Bond {@link TargetAgent}.
 *
 * The action tests a voice agent **you run**. The target string is resolved to a
 * transport so CI stays on the near-zero-cost `direct` (SIP / WebSocket) tier by
 * default; a real carrier call (`pstn`) is only chosen for an explicit E.164 number.
 *
 * Accepted forms:
 * | input                          | transport | fields                        |
 * |--------------------------------|-----------|-------------------------------|
 * | `sip:agent@host`               | `sip`     | `{ uri }`                     |
 * | `ws://…` / `wss://…`           | `direct`  | `{ uri }`                     |
 * | `+14155550123` (E.164)         | `pstn`    | `{ toNumber }`                |
 * | `peer:wb-demo-dental`          | `direct`  | `{ peerId }`                  |
 * | `wb-demo-dental` (hosted id)   | `direct`  | `{ peerId }`                  |
 * | `direct:…` / `sip:…` prefixes  | explicit  | honoured as written           |
 */
import type { TargetAgent, Transport } from '@latimer-woods-tech/wordis-bond';

const E164 = /^\+[1-9]\d{6,14}$/;
const TRANSPORTS: readonly Transport[] = ['pstn', 'webrtc', 'direct', 'sip'];

/** Parse a `target` input string into a {@link TargetAgent}. Throws on empty input. */
export function parseTarget(raw: string): TargetAgent {
  const target = (raw ?? '').trim();
  if (!target) {
    throw new Error('`target` is required — pass a SIP URI, WebSocket URL, hosted agent id, or (paid) E.164 number.');
  }

  // Explicit `transport:value` prefix (e.g. `pstn:+1415…`, `direct:wss://…`, `peer:wb-x`).
  const prefixMatch = /^([a-z]+):(.+)$/i.exec(target);
  if (prefixMatch) {
    const [, prefixRaw, valueRaw] = prefixMatch;
    const prefix = (prefixRaw ?? '').toLowerCase();
    const value = (valueRaw ?? '').trim();

    if (prefix === 'sip') {
      // Keep the whole `sip:` URI intact — it is a valid SIP URI, not a prefix to strip.
      return { transport: 'sip', uri: target };
    }
    if (prefix === 'peer') {
      return { transport: 'direct', peerId: value };
    }
    if (prefix === 'ws' || prefix === 'wss') {
      return { transport: 'direct', uri: target };
    }
    if ((TRANSPORTS as readonly string[]).includes(prefix)) {
      const transport = prefix as Transport;
      if (transport === 'pstn') return { transport, toNumber: value };
      if (E164.test(value)) return { transport, toNumber: value };
      if (/^wss?:\/\//i.test(value)) return { transport, uri: value };
      return { transport, peerId: value };
    }
    // Unknown scheme that isn't a transport — fall through to heuristics below.
  }

  if (E164.test(target)) {
    return { transport: 'pstn', toNumber: target };
  }
  if (/^wss?:\/\//i.test(target)) {
    return { transport: 'direct', uri: target };
  }
  // Bare token: treat as a hosted / direct peer id on the free direct tier.
  return { transport: 'direct', peerId: target };
}
