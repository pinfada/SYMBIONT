/**
 * Validation des messages P2P entrants.
 *
 * Un pair distant est une entrée NON FIABLE : sans validation, un pair
 * malveillant pouvait farmer notre XP en spammant energy_share, pousser nos
 * traits à 1 via mutation_exchange, ou stocker des chaînes non bornées.
 */
import {
  parsePeerMessage,
  sanitizeAnnounceProfile,
  clampShareAmount,
  PeerRateLimiter,
  MAX_CHAT_LENGTH,
} from '../messageValidation';

const valid = (over: Record<string, unknown> = {}): string =>
  JSON.stringify({ type: 'chat', from: 'peer-1', data: { text: 'salut' }, timestamp: Date.now(), ...over });

describe('parsePeerMessage', () => {
  it('accepts a well-formed message', () => {
    const msg = parsePeerMessage(valid());
    expect(msg).not.toBeNull();
    expect(msg!.type).toBe('chat');
  });

  it('rejects unknown types, malformed JSON and non-objects', () => {
    expect(parsePeerMessage(valid({ type: 'evil_type' }))).toBeNull();
    expect(parsePeerMessage('{pas du json')).toBeNull();
    expect(parsePeerMessage('"une chaîne"')).toBeNull();
    expect(parsePeerMessage(JSON.stringify(['tableau']))).toBeNull();
  });

  it('rejects messages missing from/timestamp', () => {
    expect(parsePeerMessage(JSON.stringify({ type: 'chat', data: {} }))).toBeNull();
  });

  it('rejects oversized payloads', () => {
    const big = valid({ data: { text: 'x'.repeat(70000) } });
    expect(parsePeerMessage(big)).toBeNull();
  });

  it('truncates chat text to MAX_CHAT_LENGTH', () => {
    const msg = parsePeerMessage(valid({ data: { text: 'y'.repeat(MAX_CHAT_LENGTH + 500) } }));
    expect(msg).not.toBeNull();
    expect((msg!.data as { text: string }).text.length).toBe(MAX_CHAT_LENGTH);
  });

  it('rejects chat without string text', () => {
    expect(parsePeerMessage(valid({ data: { text: 42 } }))).toBeNull();
  });
});

describe('clampShareAmount', () => {
  it('bounds the amount into [0, 0.5]', () => {
    expect(clampShareAmount(1e9)).toBe(0.5);
    expect(clampShareAmount(-5)).toBe(0);
    expect(clampShareAmount(0.2)).toBe(0.2);
    expect(clampShareAmount(Number.NaN)).toBe(0.1);
    expect(clampShareAmount(undefined)).toBe(0.1);
  });
});

describe('sanitizeAnnounceProfile', () => {
  it('keeps only the public fields, bounded', () => {
    const profile = sanitizeAnnounceProfile({
      id: 'x',
      name: 'M'.repeat(100),
      generation: 9999,
      energy: 42,
      consciousness: -3,
      dna: 'ATGC'.repeat(16),
      traits: { curiosity: 0.9 },
      createdAt: 123,
      mutations: 7,
      health: 1,
    });
    expect(profile).toEqual({
      name: 'M'.repeat(32),
      generation: 100,
      energy: 1,
      consciousness: 0,
    });
    // Surtout pas d'ADN ni de traits vers le serveur de signaling
    expect(JSON.stringify(profile)).not.toContain('ATGC');
  });

  it('tolerates a missing organism', () => {
    expect(sanitizeAnnounceProfile(undefined)).toEqual({
      name: 'Organisme',
      generation: 1,
      energy: 0.5,
      consciousness: 0.5,
    });
  });
});

describe('PeerRateLimiter', () => {
  it('allows up to the configured budget then blocks within the window', () => {
    let now = 1_000_000;
    const limiter = new PeerRateLimiter(() => now);
    // energy_share : 3 par minute
    expect(limiter.allow('p1', 'energy_share')).toBe(true);
    expect(limiter.allow('p1', 'energy_share')).toBe(true);
    expect(limiter.allow('p1', 'energy_share')).toBe(true);
    expect(limiter.allow('p1', 'energy_share')).toBe(false);
    // La fenêtre glisse
    now += 61_000;
    expect(limiter.allow('p1', 'energy_share')).toBe(true);
  });

  it('tracks peers independently', () => {
    const now = 0;
    const limiter = new PeerRateLimiter(() => now);
    expect(limiter.allow('p1', 'mutation_exchange')).toBe(true);
    expect(limiter.allow('p1', 'mutation_exchange')).toBe(false);
    expect(limiter.allow('p2', 'mutation_exchange')).toBe(true);
  });

  it('forgets a peer on forget()', () => {
    const now = 0;
    const limiter = new PeerRateLimiter(() => now);
    limiter.allow('p1', 'mutation_exchange');
    limiter.forget('p1');
    expect(limiter.allow('p1', 'mutation_exchange')).toBe(true);
  });
});
