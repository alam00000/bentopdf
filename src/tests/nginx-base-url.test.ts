import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import {
  applyBaseUrl,
  normalizeBasePath,
} from '../../scripts/nginx-base-url.mjs';

const conf = fs.readFileSync(
  path.resolve(__dirname, '../../nginx.conf'),
  'utf8'
);

describe('nginx base URL', () => {
  it('normalizes the base path', () => {
    expect(normalizeBasePath('')).toBe('');
    expect(normalizeBasePath('/')).toBe('');
    expect(normalizeBasePath('/pdf/')).toBe('/pdf');
    expect(normalizeBasePath('pdf')).toBe('/pdf');
    expect(normalizeBasePath('/tools/bentopdf/')).toBe('/tools/bentopdf');
  });

  it.each(['/pdf$&/', '/pdf$host/', '/my pdf/', '/pdf;/', '/pdf{x}/'])(
    'rejects %s as base URL',
    (baseUrl) => {
      expect(() => applyBaseUrl(conf, baseUrl)).toThrow(/BASE_URL/);
    }
  );

  it('leaves the config unchanged without a base URL', () => {
    expect(applyBaseUrl(conf, '')).toBe(conf);
    expect(applyBaseUrl(conf, '/')).toBe(conf);
    expect(applyBaseUrl(conf, undefined)).toBe(conf);
  });

  describe('with a base URL', () => {
    const based = applyBaseUrl(conf, '/tools/bentopdf/');

    it('scopes every redirect match and target to the base path', () => {
      const matches = based.match(/\$request_uri ~ \^\S*/g) ?? [];
      const targets = based.match(/return 30[12] \S+/g) ?? [];
      expect(matches.length).toBeGreaterThan(0);
      expect(targets.length).toBe(matches.length);
      for (const m of matches) {
        expect(m.startsWith('$request_uri ~ ^/tools/bentopdf')).toBe(true);
      }
      for (const t of targets) {
        expect(t).toMatch(/^return 30[12] \/tools\/bentopdf[/$]/);
      }
    });

    it('keeps legacy /tools redirects inside the base path', () => {
      expect(based).toContain('^/tools/bentopdf/tools/?(\\?.*)?$');
      expect(based).not.toMatch(/\$request_uri ~ \^\/tools\/\?/);
    });

    it('scopes root-anchored locations, docs and error pages', () => {
      expect(based).toContain('location ^~ /tools/bentopdf/pdfjs-viewer/');
      expect(based).toContain('location ~ ^/tools/bentopdf/(en|');
      expect(based).toContain('location = /tools/bentopdf/docs {');
      expect(based).toContain('location ^~ /tools/bentopdf/docs/ {');
      expect(based).toContain('/tools/bentopdf/docs/index.html =404');
      expect(based).toContain('error_page 404 /tools/bentopdf/404.html');
      expect(based).not.toMatch(/location (\^~|=) \/(?!tools\/bentopdf)/);
      expect(based).not.toMatch(/location ~\*? \^\/(?!tools\/bentopdf)/);
    });

    it('escapes regex characters in the base path', () => {
      expect(applyBaseUrl(conf, '/pdf.tools/')).toContain(
        '$request_uri ~ ^/pdf\\.tools/ua'
      );
    });
  });
});
