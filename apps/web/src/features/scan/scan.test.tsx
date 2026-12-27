import type { IssueDetail } from '@complaints/shared';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { StatusBand } from '../../components/StatusBand';
import { Facts } from '../issue/Facts';
import { scanTarget } from './target';
import { cameraProblem } from './useCamera';

describe('scanTarget', () => {
  it('reads bare IDs, any-case IDs and issue links', () => {
    expect(scanTarget('NITW-MEGA-7K4Q9M')).toEqual({ kind: 'issue', publicId: 'NITW-MEGA-7K4Q9M' });
    expect(scanTarget('  nitw-mega-7k4q9m ')).toEqual({ kind: 'issue', publicId: 'NITW-MEGA-7K4Q9M' });
    expect(scanTarget('https://hostel.nitw.ac.in/i/NITW-K18-ABC123')).toEqual({ kind: 'issue', publicId: 'NITW-K18-ABC123' });
  });

  it('turns a door tag into a pre-filled /report', () => {
    expect(scanTarget('https://hostel.nitw.ac.in/report?place=K18-A-03-W1')).toEqual({
      kind: 'report',
      search: { place: 'K18-A-03-W1' },
    });
  });

  it('refuses anything that is not ours: other paths, schemes, bad IDs (no open redirect)', () => {
    for (const text of [
      'https://evil.example/login', 'javascript:alert(1)', 'https://hostel.nitw.ac.in/i/NITW-XXXX-ILOU00',
      'https://hostel.nitw.ac.in/report?place=../../etc', 'NITW-MEGA', 'hello', 'https://hostel.nitw.ac.in/i/%E0%A4%A',
    ]) {
      expect(scanTarget(text), text).toBeNull();
    }
  });
});

describe('cameraProblem', () => {
  it('tells a refusal, a busy camera and no camera apart', () => {
    expect(cameraProblem(new DOMException('', 'NotAllowedError'))).toBe('denied');
    expect(cameraProblem(new DOMException('', 'NotReadableError'))).toBe('in-use');
    expect(cameraProblem(new DOMException('', 'NotFoundError'))).toBe('unavailable');
    expect(cameraProblem(new Error('other'))).toBe('unavailable');
  });
});

const issue = (patch: Partial<IssueDetail>) =>
  ({ status: 'Open', severity: 'high', category: 'WATER_SUPPLY', verifiedResolved: false, pendingPhotoProof: false, chronicReopen: false,
    escalationTier: 1, slaDueAt: null, sla: null, waitingPartsEta: null, externalTicketRef: null, ...patch }) as IssueDetail;

describe('status band and facts (NFR-05: never colour alone)', () => {
  it('pairs every state with words', () => {
    const done = issue({ status: 'Resolved', verifiedResolved: true, chronicReopen: true, escalationTier: 3 });
    const html = renderToStaticMarkup(<><StatusBand status={done.status} sla={done.sla} /><Facts issue={done} /></>);
    expect(html).toContain('Fixed');
    expect(html).toContain('High severity');
    expect(html).toContain('Fix confirmed');
    expect(html).toContain('Keeps breaking');
  });
});
