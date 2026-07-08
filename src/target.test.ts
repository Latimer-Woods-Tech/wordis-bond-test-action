import { describe, it, expect } from 'vitest';
import { parseTarget } from './target.js';

describe('parseTarget', () => {
  it('parses a bare hosted agent id as a direct peer', () => {
    expect(parseTarget('wb-demo-dental')).toEqual({ transport: 'direct', peerId: 'wb-demo-dental' });
  });

  it('parses an explicit peer: prefix', () => {
    expect(parseTarget('peer:wb-demo-dental')).toEqual({ transport: 'direct', peerId: 'wb-demo-dental' });
  });

  it('keeps a SIP URI intact', () => {
    expect(parseTarget('sip:agent@pbx.example.com')).toEqual({
      transport: 'sip',
      uri: 'sip:agent@pbx.example.com',
    });
  });

  it('parses a wss WebSocket URL as direct', () => {
    expect(parseTarget('wss://media.example.com/agent')).toEqual({
      transport: 'direct',
      uri: 'wss://media.example.com/agent',
    });
  });

  it('parses an E.164 number as pstn', () => {
    expect(parseTarget('+14155550123')).toEqual({ transport: 'pstn', toNumber: '+14155550123' });
  });

  it('honours an explicit pstn: prefix', () => {
    expect(parseTarget('pstn:+14155550123')).toEqual({ transport: 'pstn', toNumber: '+14155550123' });
  });

  it('trims surrounding whitespace', () => {
    expect(parseTarget('  wb-demo-dental  ')).toEqual({ transport: 'direct', peerId: 'wb-demo-dental' });
  });

  it('throws on empty input', () => {
    expect(() => parseTarget('')).toThrow(/required/);
    expect(() => parseTarget('   ')).toThrow(/required/);
  });
});
