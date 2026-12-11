#!/usr/bin/env node
// MOB-04 (D12): the mobile app never sells nor invites to pay (docs/plans/02-movil.md §5.1,
// ADR 0027 D6). Fails (exit 1) when apps/mobile source mentions billing, Wompi, the billing API,
// the root of @sofiapp/shared (which exports billing) or price wording. Comments count too: the
// rule is "it does not appear". Runs in the mobile `lint`.
//
// Allowed on purpose: SUBSCRIPTION_REQUIRED / SUBSCRIPTION_REQUIRED_CODE from @sofiapp/shared/auth.
// It is the "access unavailable" signal (ADR 0025 §4, ADR 0027 D7), not a charge.
//
// MOB-08: API errors reach the screen only through `mobileErrorMessage` (src/lib/errors.ts), which
// hides the plan wording of the `429 USAGE_LIMIT`. `apiErrorMessage` may appear only in that file.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, extname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DEFAULT_DIRS = ['apps/mobile/src', 'apps/mobile/app'];
const EXTENSIONS = new Set(['.ts', '.tsx', '.js', '.jsx', '.json']);
const ALLOWED = /\bSUBSCRIPTION_REQUIRED(?:_CODE)?\b/g;

// `\p{L}` instead of `\b`: `\b` does not treat accented letters (ó, ñ) as word characters.
const word = (body) => new RegExp(`(?<!\\p{L})(?:${body})(?!\\p{L})`, 'iu');

/** Each rule: a name for the report and the pattern that breaks it. */
export const RULES = [
  { name: 'billing API route', pattern: /\/api\/billing/i },
  { name: 'billing', pattern: /billing/i },
  { name: 'Wompi', pattern: /wompi/i },
  {
    name: 'root of @sofiapp/shared (use a subpath)',
    pattern: /(?:from\s+|require\(\s*|import\(\s*)['"]@sofiapp\/shared['"]/,
  },
  {
    name: 'payment wording',
    pattern: word(
      'precios?|suscripci[oó]n(?:es)?|suscrib\\p{L}*|pag(?:ar|o|os|ue)|factura\\p{L}*|checkout|renov(?:ar|aci[oó]n)|cobro\\p{L}*',
    ),
  },
  {
    name: 'amount or price period',
    pattern: /\$\s?\d|(?<!\p{L})COP(?!\p{L})|\/\s?mes(?!\p{L})|\d\s*(?:al mes|al año|mensual(?:es)?|anual(?:es)?)(?!\p{L})/iu,
  },
  {
    name: 'raw API error text (use mobileErrorMessage from @/lib/errors)',
    pattern: /\bapiErrorMessage\b/,
    allowedIn: /[\\/]src[\\/]lib[\\/]errors\.ts$/,
  },
];

/** Broken rules per line of one file's text: `[{ line, rule }]`. */
export function scanText(text, file = '') {
  const findings = [];
  const rules = RULES.filter((rule) => !rule.allowedIn || !rule.allowedIn.test(file));
  text.split(/\r?\n/).forEach((raw, index) => {
    const line = raw.replace(ALLOWED, '');
    const matched = rules.filter((rule) => rule.pattern.test(line));
    // The billing route also contains "billing": report it once, with the clearer name.
    const names = matched.map((rule) => rule.name);
    for (const name of names) {
      if (name === 'billing' && names.includes('billing API route')) continue;
      findings.push({ line: index + 1, rule: name });
    }
  });
  return findings;
}

function isScanned(path) {
  return EXTENSIONS.has(extname(path)) && !/\.test\.[jt]sx?$/.test(path);
}

function* walk(dir) {
  for (const entry of readdirSync(dir)) {
    if (entry === 'node_modules' || entry === '__fixtures__') continue;
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) yield* walk(path);
    else if (isScanned(path)) yield path;
  }
}

/** Findings across every scanned file of `dirs` (missing dirs are skipped). */
export function scan(dirs) {
  const findings = [];
  for (const dir of dirs) {
    let isDir = false;
    try {
      isDir = statSync(dir).isDirectory();
    } catch {
      isDir = false;
    }
    if (!isDir) continue;
    for (const file of walk(dir)) {
      for (const finding of scanText(readFileSync(file, 'utf8'), file)) findings.push({ file, ...finding });
    }
  }
  return findings;
}

function main() {
  const args = process.argv.slice(2);
  const dirs = (args.length > 0 ? args : DEFAULT_DIRS).map((dir) => resolve(ROOT, dir));
  const findings = scan(dirs);
  if (findings.length > 0) {
    console.error('Billing is not allowed in the mobile app (docs/plans/02-movil.md §5.1):');
    for (const f of findings) console.error(`  ${relative(ROOT, f.file)}:${f.line}  ${f.rule}`);
    process.exit(1);
  }
  console.log('Mobile billing check passed.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main();
