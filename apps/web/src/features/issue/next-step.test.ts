import { ISSUE_STATUSES } from '@complaints/shared';
import { describe, expect, it } from 'vitest';
import { nextStep } from './next-step';

const facts = { verifiedResolved: false, waitingPartsEta: null, mergedIntoPublicId: null, pendingPhotoProof: false };

describe('nextStep', () => {
  it('has a sentence for every status', () => {
    for (const status of ISSUE_STATUSES) expect(nextStep({ ...facts, status }), status).toMatch(/^[A-Z].+\.$/);
  });

  it('asks for a check only while a fix is unconfirmed', () => {
    expect(nextStep({ ...facts, status: 'Resolved' })).toContain('confirm or dispute');
    expect(nextStep({ ...facts, status: 'Resolved', verifiedResolved: true })).not.toContain('Next');
    expect(nextStep({ ...facts, status: 'Resolved', pendingPhotoProof: true })).toContain('photo');
  });

  it('says parts are awaited, and that a merged report has moved', () => {
    expect(nextStep({ ...facts, status: 'In progress', waitingPartsEta: 1 })).toContain('waiting for parts');
    expect(nextStep({ ...facts, status: 'Archived', mergedIntoPublicId: 'NITW-K18-ABC123' })).toContain('joined to another report');
  });
});
