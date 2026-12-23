import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { after, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { scanText } from './check-mobile-billing.mjs';

const SCRIPT = fileURLToPath(new URL('./check-mobile-billing.mjs', import.meta.url));
const temp = mkdtempSync(join(tmpdir(), 'mobile-billing-'));
after(() => rmSync(temp, { recursive: true, force: true }));

/** Runs the real script over a temporary app holding one file with `content`. */
function runOn(name, content) {
  const dir = mkdtempSync(join(temp, 'case-'));
  mkdirSync(join(dir, 'src'), { recursive: true });
  writeFileSync(join(dir, 'src', name), content);
  return spawnSync(process.execPath, [SCRIPT, join(dir, 'src')], { encoding: 'utf8' });
}

describe('check-mobile-billing', () => {
  const failing = [
    ['billing', "import { x } from '../billing/api';", 'billing'],
    ['Wompi', 'const widget = "Wompi";', 'Wompi'],
    ['billing route', "transport.request({ path: '/api/billing/subscription' });", 'billing API route'],
    ['shared root', "import { USER_ROLES } from '@sofiapp/shared';", 'root of @sofiapp/shared'],
    ['price word', "<Text>Ver precios</Text>", 'payment wording'],
    ['subscription word', "<Text>Tu suscripción venció</Text>", 'payment wording'],
    ['pay word', "<Text>Pagar ahora</Text>", 'payment wording'],
    ['invoice word', "const title = 'Facturas';", 'payment wording'],
    ['renew word', "<Button>Renovar</Button>", 'payment wording'],
    ['peso amount', "const label = '$ 99.000';", 'amount or price period'],
    ['currency code', "const label = '99.000 COP';", 'amount or price period'],
    ['per month', "const label = '99.000/mes';", 'amount or price period'],
    ['yearly amount', "const label = '1 anual';", 'amount or price period'],
  ];

  for (const [title, line, rule] of failing) {
    it(`fails on ${title}`, () => {
      const result = runOn('screen.tsx', `${line}\n`);
      assert.equal(result.status, 1, result.stdout);
      assert.match(result.stderr, new RegExp(`screen\\.tsx:1\\s+${rule.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}`));
    });
  }

  it('fails on apiErrorMessage outside src/lib/errors.ts (MOB-08)', () => {
    const result = runOn('screen.tsx', "import { apiErrorMessage } from '@sofiapp/api-client';\n");
    assert.equal(result.status, 1, result.stdout);
    assert.match(result.stderr, /raw API error text/);
  });

  it('allows apiErrorMessage only inside src/lib/errors.ts (MOB-08)', () => {
    const line = "import { apiErrorMessage } from '@sofiapp/api-client';";
    assert.deepEqual(scanText(line, '/app/src/lib/errors.ts'), []);
    assert.deepEqual(scanText(line, 'C:\\app\\src\\lib\\errors.ts'), []);
    assert.equal(scanText(line, '/app/src/inbox/errors.ts').length, 1);
  });

  it('fails on a comment too', () => {
    assert.equal(runOn('a.ts', '// TODO: link to billing\n').status, 1);
  });

  it('passes the access-unavailable code from @sofiapp/shared/auth', () => {
    const source = [
      "import { SUBSCRIPTION_REQUIRED_CODE } from '@sofiapp/shared/auth';",
      "if (error.code === SUBSCRIPTION_REQUIRED_CODE) showAccessUnavailable();",
      "const code = 'SUBSCRIPTION_REQUIRED';",
    ].join('\n');
    const result = runOn('access.ts', source);
    assert.equal(result.status, 0, result.stderr);
  });

  it('passes legitimate copy', () => {
    const source = [
      "<Text>Plan de trabajo del asesor</Text>",
      "<Text>Asesor</Text>",
      "<Text>Tu acceso no está disponible. Contacta al administrador de tu empresa.</Text>",
      'const total = `${count} mensajes`;',
      "<Text>Cerrar sesión</Text>",
      "<Text>Página siguiente</Text>",
      "import { roleLabel } from '@sofiapp/core';",
      "import { loginBodySchema } from '@sofiapp/shared/auth';",
    ].join('\n');
    assert.deepEqual(scanText(source), []);
    assert.equal(runOn('ok.tsx', source).status, 0);
  });

  it('ignores test files', () => {
    assert.equal(runOn('screen.test.tsx', "it('never shows billing', () => {});\n").status, 0);
  });

  it('reports a line once for the billing route', () => {
    assert.deepEqual(scanText("fetch('/api/billing')"), [{ line: 1, rule: 'billing API route' }]);
  });
});
