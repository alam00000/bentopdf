#!/usr/bin/env node
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export function normalizeBasePath(baseUrl = '') {
  const trimmed = baseUrl.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  const base = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  if (!/^[A-Za-z0-9._~/-]+$/.test(base)) {
    throw new Error(
      `BASE_URL may only contain letters, digits and . _ ~ / -, got "${baseUrl}"`
    );
  }
  return base;
}

export function applyBaseUrl(conf, baseUrl) {
  const base = normalizeBasePath(baseUrl);
  if (!base) return conf;
  const pattern = base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  return conf
    .replace(/(\$request_uri ~ \^)/g, `$1${pattern}`)
    .replace(/(location ~\*? \^)\//g, `$1${pattern}/`)
    .replace(/(location (?:\^~|=) )\//g, `$1${base}/`)
    .replace(/(return 30[12] )(?=[/$])/g, `$1${base}`)
    .replace(/(error_page [\d ]+)\//g, `$1${base}/`)
    .replace(/( )(\/docs\/index\.html)/g, `$1${base}$2`);
}

function main() {
  const file = process.argv[2] ?? 'nginx.conf';
  const conf = readFileSync(file, 'utf8');
  writeFileSync(file, applyBaseUrl(conf, process.env.BASE_URL));
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  main();
}
