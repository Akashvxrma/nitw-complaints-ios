import { describe, expect, it } from 'vitest';
import { headersFile, nativeCsp, securityHeaders, withNativeCsp } from './security-headers.ts';

const directive = (apiUrl: string | undefined, name: string) =>
  securityHeaders(apiUrl)['Content-Security-Policy']!.split('; ').find((d) => d.startsWith(`${name} `))!.split(' ').slice(1);

describe('static host security headers', () => {
  it('allows the API origin, without its path, only where the app loads data and evidence', () => {
    const origin = 'https://api.civic.example';
    for (const name of ['connect-src', 'img-src', 'media-src']) expect(directive(`${origin}/v1/`, name)).toContain(origin);
    for (const name of ['script-src', 'frame-src', 'default-src']) expect(directive(`${origin}/v1/`, name)).not.toContain(origin);
  });

  it('never allows inline script, eval, wildcards or framing', () => {
    const script = directive(undefined, 'script-src');
    expect(script).not.toContain("'unsafe-inline'");
    expect(script).not.toContain("'unsafe-eval'");
    expect(securityHeaders(undefined)['Content-Security-Policy']).not.toContain('*');
    expect(directive(undefined, 'frame-ancestors')).toEqual(["'none'"]);
  });

  it('blocks the usage figures MediaPipe sends to Google', () => {
    expect(securityHeaders(undefined)['Content-Security-Policy']).not.toContain('googleapis.com');
  });

  it('writes one rule for every path, one header per line', () => {
    const lines = headersFile(securityHeaders('https://api.civic.example')).trimEnd().split('\n');
    expect(lines[0]).toBe('/*');
    expect(lines.slice(1).every((line) => /^ {2}[A-Z][\w-]+: \S/.test(line))).toBe(true);
    expect(Math.max(...lines.map((l) => l.length))).toBeLessThan(2000); // Cloudflare's per-line limit
  });
});

describe('policy inside the app', () => {
  it('is no looser than the website, and leaves out what a meta tag cannot carry', () => {
    const web = new Map(securityHeaders(undefined)['Content-Security-Policy']!.split('; ').map((d) => [d.split(' ')[0]!, d.split(' ').slice(1)]));
    for (const rule of nativeCsp().split('; ')) {
      const [name, ...sources] = rule.split(' ');
      expect(web.get(name!), name).toEqual(expect.arrayContaining(sources));
    }
    expect(nativeCsp()).not.toContain('frame-ancestors');
  });

  it('comes before any script or style of the page', () => {
    const html = withNativeCsp('<head>\n    <meta charset="UTF-8" />\n    <script type="module" src="/a.js"></script></head>');
    expect(html.indexOf('Content-Security-Policy')).toBeLessThan(html.indexOf('<script'));
    expect(() => withNativeCsp('<head></head>')).toThrow();
  });
});
