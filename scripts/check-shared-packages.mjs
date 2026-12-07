#!/usr/bin/env node
// MOB-03 (ADR 0025 D2, D6): `@sofiapp/core` and `@sofiapp/api-client` run on the web and on React
// Native, and never carry billing to the mobile bundle. Fails if their source uses a platform API
// or imports billing or the root of `@sofiapp/shared` (which exports billing).
//
// Usage (from the package): node ../../scripts/check-shared-packages.mjs src
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

const RULES = [
  { pattern: /\bdocument\s*\./, reason: 'DOM (`document`)' },
  { pattern: /\bwindow\s*\./, reason: 'DOM (`window`)' },
  { pattern: /\blocalStorage\b|\bsessionStorage\b/, reason: 'browser storage' },
  { pattern: /from\s+['"]react-native/, reason: 'React Native import' },
  { pattern: /from\s+['"]expo/, reason: 'Expo import' },
  { pattern: /from\s+['"][^'"]*billing[^'"]*['"]/i, reason: 'billing import (D6)' },
  { pattern: /from\s+['"]@sofiapp\/shared['"]/, reason: 'root of @sofiapp/shared (exports billing): use a subpath' },
];

/** Tests and test helpers run only in Node with vitest; they are not shipped. */
function isShipped(file) {
  return /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file) && !file.endsWith('test-helpers.ts');
}

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

const root = process.argv[2] ?? 'src';
const problems = [];
for (const file of walk(root).filter(isShipped)) {
  const lines = readFileSync(file, 'utf8').split(/\r?\n/);
  lines.forEach((line, i) => {
    // Comments may mention what is forbidden (that is how we document it).
    const code = line.replace(/\/\*.*?\*\//g, '').replace(/\/\/.*$/, '');
    if (/^\s*(\/\*|\*)/.test(code)) return;
    for (const rule of RULES) {
      if (rule.pattern.test(code)) problems.push(`${file}:${i + 1}  ${rule.reason}`);
    }
  });
}

if (problems.length > 0) {
  console.error('Shared package check failed:\n' + problems.join('\n'));
  process.exit(1);
}
console.log(`Shared package check passed (${root}).`);
