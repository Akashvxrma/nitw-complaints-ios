import { ANONYMOUS_AUTHOR } from '@complaints/shared';
import { describe, expect, it } from 'vitest';
import { testSecrets } from '../test/env';
import { authorDisplay, decryptIdentity, encryptIdentity, issueUpvoteHmac, issueVerifyHmac, issueVoterHmac, reporterHmac } from './escrow';

const key = testSecrets.ESCROW_ENCRYPTION_KEY;
const otherKey = btoa('fedcba9876543210fedcba9876543210');

describe('reporter_hmac', () => {
  it('is stable per user, distinct across users and keys', async () => {
    const a = await reporterHmac('user-a', key);
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(await reporterHmac('user-a', key)).toBe(a);
    expect(await reporterHmac('user-b', key)).not.toBe(a);
    expect(await reporterHmac('user-a', otherKey)).not.toBe(a);
  });
});

describe('reporter_identity_escrow (AES-GCM)', () => {
  it('round-trips and never stores the plaintext', async () => {
    const hmac = await reporterHmac('user-a', key);
    const blob = await encryptIdentity('user-a', hmac, key);
    expect(blob).not.toContain('user-a');
    expect(await encryptIdentity('user-a', hmac, key)).not.toBe(blob); // fresh IV each time
    expect(await decryptIdentity(blob, hmac, key)).toBe('user-a');
  });

  it('fails on a wrong key, a swapped row, or tampering', async () => {
    const hmac = await reporterHmac('user-a', key);
    const blob = await encryptIdentity('user-a', hmac, key);
    const [v, iv, ct = ''] = blob.split('.');
    const flipped = `${v}.${iv}.${(ct[0] === 'A' ? 'B' : 'A') + ct.slice(1)}`;
    await expect(decryptIdentity(blob, hmac, otherKey)).rejects.toThrow();
    await expect(decryptIdentity(blob, await reporterHmac('user-b', key), key)).rejects.toThrow();
    await expect(decryptIdentity(flipped, hmac, key)).rejects.toThrow();
  });
});

describe('authorDisplay', () => {
  it('never shows a name on an anonymous complaint, whatever was joined', () => {
    expect(authorDisplay({ isPseudonymous: true }, 'Real Name')).toBe(ANONYMOUS_AUTHOR);
    expect(authorDisplay({ isPseudonymous: false }, 'Real Name')).toBe('Real Name');
    expect(authorDisplay({ isPseudonymous: false }, null)).toBe('Hostel resident');
  });
});

describe('per-complaint hashes', () => {
  it('differ by complaint, by person and by use', async () => {
    const all = await Promise.all([
      issueUpvoteHmac('user-a', 'issue-1', key), issueUpvoteHmac('user-a', 'issue-2', key), issueUpvoteHmac('user-b', 'issue-1', key),
      issueVerifyHmac('user-a', 'issue-1', key), issueVoterHmac('user-a', 'issue-1', key), reporterHmac('user-a', key),
    ]);
    expect(new Set(all).size).toBe(all.length);
    expect(await issueUpvoteHmac('user-a', 'issue-1', key)).toBe(all[0]);
  });
});
