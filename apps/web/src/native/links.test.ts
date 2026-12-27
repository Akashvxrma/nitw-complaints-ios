import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const platform = vi.hoisted(() => ({ isNative: true }));
vi.mock('./platform', () => platform);
import { linkPath, publicUrl } from './links';

beforeEach(() => {
  platform.isNative = true;
  vi.stubGlobal('window', { location: { origin: 'https://localhost' } });
  vi.stubEnv('VITE_PUBLIC_WEB_URL', 'https://hostel.example.org');
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('publicUrl', () => {
  it('names the website in the app, and the page’s own origin in a browser', () => {
    expect(publicUrl('/i/NITW-K18-ABC123')).toBe('https://hostel.example.org/i/NITW-K18-ABC123');
    platform.isNative = false;
    vi.stubGlobal('window', { location: { origin: 'https://site.test' } });
    expect(publicUrl('/report?place=K18-A-03-W1')).toBe('https://site.test/report?place=K18-A-03-W1');
  });
  it('gives nothing, never the app’s internal address, when no website is configured', () => {
    for (const value of ['', 'hostel.example.org', 'capacitor://localhost', 'javascript:alert(1)']) {
      vi.stubEnv('VITE_PUBLIC_WEB_URL', value);
      expect(publicUrl('/i/NITW-K18-ABC123'), value).toBeNull();
    }
  });
});

describe('linkPath', () => {
  it('opens reports and door tags from either kind of link', () => {
    for (const link of ['nitwcomplaints://i/NITW-K18-ABC123', 'nitwcomplaints://i/nitw-k18-abc123', 'https://hostel.example.org/i/NITW-K18-ABC123', 'https://hostel.example.org/i/NITW-K18-ABC123/?x=1#y']) {
      expect(linkPath(link), link).toBe('/i/NITW-K18-ABC123');
    }
    for (const link of ['nitwcomplaints://report?place=K18-A-03-W1', 'https://hostel.example.org/report?place=K18-A-03-W1&next=//evil.example']) {
      expect(linkPath(link), link).toBe('/report?place=K18-A-03-W1');
    }
  });
  it('refuses everything else', () => {
    for (const link of [
      '', 'nonsense', 'javascript:alert(1)', 'nitwcomplaints://', 'nitwcomplaints://admin/roles', 'nitwcomplaints://auth?redirect=/admin', 'nitwcomplaints:/i/NITW-K18-ABC123/../../admin',
      'nitwcomplaints://i/NITW-K18-ABC123/extra', 'nitwcomplaints://i/%E0%A4%A', 'nitwcomplaints://i/..%2F..%2Fadmin', 'nitwcomplaints://user@i/NITW-K18-ABC123', 'nitwcomplaints://report', 'nitwcomplaints://report?place=../../etc',
      'other://i/NITW-K18-ABC123', 'https://evil.example/i/NITW-K18-ABC123', 'https://hostel.example.org.evil.example/i/NITW-K18-ABC123', 'https://hostel.example.org@evil.example/i/NITW-K18-ABC123',
      'https://a:b@hostel.example.org/i/NITW-K18-ABC123', 'http://hostel.example.org/i/NITW-K18-ABC123', 'https://hostel.example.org:8443/i/NITW-K18-ABC123', 'https://localhost/i/NITW-K18-ABC123', 'https://hostel.example.org/admin',
    ]) {
      expect(linkPath(link), link).toBeNull();
    }
  });
  it('accepts no web address when none is configured', () => {
    vi.stubEnv('VITE_PUBLIC_WEB_URL', '');
    expect(linkPath('https://localhost/i/NITW-K18-ABC123')).toBeNull();
    expect(linkPath('nitwcomplaints://i/NITW-K18-ABC123')).toBe('/i/NITW-K18-ABC123');
  });
});
