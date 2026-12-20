import { describe, expect, it } from 'vitest';
import { hashPassword, verifyPassword } from '../src/shared/password';
import { normalizeUsername } from '../src/shared/username';

describe('password hashing', () => {
  it('verifies the right password and rejects others', async () => {
    const record = await hashPassword('K7QF-M2XA-9TRD-HW4C', 1000);
    expect(await verifyPassword('K7QF-M2XA-9TRD-HW4C', record)).toBe(true);
    expect(await verifyPassword('K7QF-M2XA-9TRD-HW4D', record)).toBe(false);
    expect(await verifyPassword('', record)).toBe(false);
  });

  it('uses a new random salt each time, so equal passwords get different hashes', async () => {
    const first = await hashPassword('same-password', 1000);
    const second = await hashPassword('same-password', 1000);
    expect(first.salt).not.toBe(second.salt);
    expect(first.hash).not.toBe(second.hash);
    expect(first.hash).not.toContain('same-password');
  });

  it('depends on the iteration count', async () => {
    const record = await hashPassword('same-password', 1000);
    expect(await verifyPassword('same-password', { ...record, iterations: 1001 })).toBe(false);
  });
});

describe('usernames', () => {
  it('are lowercased and trimmed', () => {
    expect(normalizeUsername('  Tim.K ')).toBe('tim.k');
  });

  it('accept a full name, ignoring capitals and extra spaces', () => {
    expect(normalizeUsername('  Pat   Sample ')).toBe('pat sample');
  });

  it('accept an email address', () => {
    expect(normalizeUsername(' Pat.Sample+site@Example.com ')).toBe('pat.sample+site@example.com');
  });

  it.each(['', 'a', "o'brien", '-lead', '@lead', 'lead-', 'x'.repeat(65), 'né', 'semi;colon'])('rejects %j', (input) => {
    expect(normalizeUsername(input)).toBeNull();
  });
});
